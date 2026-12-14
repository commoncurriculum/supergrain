import { createReactive, effect, type SymbolDisposable } from "@supergrain/kernel";
import { getActiveSub, makeDisposable, setActiveSub } from "@supergrain/kernel/internal";

/**
 * A resource is a reactive function with cleanup logic — one of two
 * shapes, depending on how you instantiate it.
 *
 * - `resource(initial, setup)` — inline, one-off. Reactive reads inside
 *   `setup` drive reruns. Simplest shape; use when the work IS the
 *   reactive read (async fetches with tracked inputs, subscriptions).
 *
 * - `defineResource(initialFactory, setup)` — returns a reusable
 *   factory. Callers pass an `argsFn` thunk; the thunk's reactive reads
 *   drive reruns, `setup` reads are NOT tracked. Use when you want a
 *   primitive with a clear "what triggers reruns" surface at call
 *   sites.
 *
 * Both share the same lifecycle contract: setup runs on create, reruns
 * on tracked change (with cleanup first), and tears down on `dispose` —
 * or at the end of the block when bound with `using` (resources are
 * `Disposable`).
 *
 * Sync setups return cleanup (`return () => teardown()`). Async setups
 * register via `ctx.onCleanup(...)` — `return` would resolve a Promise.
 * `ctx.abortSignal` trips on every rerun and on `dispose`.
 */
export interface ResourceContext {
  readonly abortSignal: AbortSignal;
  onCleanup(fn: () => void): void;
}

/**
 * Factory type returned by `defineResource`. If `Args` is `void`, the
 * factory takes no arguments; otherwise it takes an `argsFn` thunk.
 */
export type ResourceFactory<Args, T extends object> = [Args] extends [void]
  ? () => T & SymbolDisposable
  : (argsFn: () => Args) => T & SymbolDisposable;

const disposers = new WeakMap<object, () => void>();

/**
 * Internal plumbing: register a teardown function for `target` that
 * `dispose(target)` will invoke, and make `target` `Disposable` so
 * `using` reaches the same teardown. Used by `husk` async primitives to
 * opt into the same dispose machinery as `resource()`. Not part of
 * husk's public API; deep-import only and may change without notice.
 *
 * @internal
 */
export function registerDisposer<T extends object>(
  target: T,
  fn: () => void,
): T & SymbolDisposable {
  disposers.set(target, fn);
  return makeDisposable(target, () => dispose(target));
}

type SetupResult = void | (() => void) | Promise<void>;

/** @internal */
export function withUntracked<R>(run: () => R): R {
  const prev = getActiveSub();
  setActiveSub(undefined);
  try {
    return run();
  } finally {
    setActiveSub(prev);
  }
}

function isPromiseLike(value: unknown): value is PromiseLike<void> {
  return (
    !!value && typeof value === "object" && typeof (value as { then?: unknown }).then === "function"
  );
}

interface RunSpec<Args, T extends object> {
  state: T;
  getArgs: () => Args;
  invokeSetup: (state: T, args: Args, ctx: ResourceContext) => SetupResult;
  trackSetup: boolean;
}

function runResource<Args, T extends object>(spec: RunSpec<Args, T>): T & SymbolDisposable {
  const { state, getArgs, invokeSetup, trackSetup } = spec;
  let cleanups: Array<() => void> = [];
  let controller: AbortController | undefined = undefined;
  let disposed = false;
  let generation = 0;

  function runCleanups(): void {
    controller?.abort();
    controller = undefined;
    const pending = cleanups;
    cleanups = [];
    for (const fn of pending) {
      try {
        fn();
      } catch (error) {
        console.error("[supergrain/resource] cleanup threw:", error);
      }
    }
  }

  // Create the effect outside any ambient subscriber. alien-signals' `effect`
  // links the new effect as a dep of `activeSub` when one exists — so without
  // this, a resource created inside a `tracked()` render (or another effect)
  // becomes nested and doesn't propagate its own deps independently.
  const stopEffect = withUntracked(() =>
    effect(() => {
      const gen = ++generation;
      runCleanups();
      controller = new AbortController();

      const args = getArgs();

      const ctx: ResourceContext = {
        abortSignal: controller.signal,
        // If the resource has been disposed (or superseded) by the time
        // this fires — e.g. `dispose()` ran while an async setup was
        // awaiting — run the cleanup immediately instead of pushing it
        // into a list that will never drain. This is the dispose-race
        // safeguard; don't remove without reworking the async contract.
        onCleanup: (fn) => {
          if (gen !== generation || disposed) {
            try {
              fn();
            } catch (error) {
              console.error("[supergrain/resource] late cleanup threw:", error);
            }
            return;
          }
          cleanups.push(fn);
        },
      };

      const result: SetupResult = trackSetup
        ? invokeSetup(state, args, ctx)
        : withUntracked(() => invokeSetup(state, args, ctx));

      if (typeof result === "function") {
        cleanups.push(result);
      } else if (isPromiseLike(result)) {
        // Promise-resolved values are intentionally ignored — async setups
        // register cleanup via `ctx.onCleanup(...)`, which is `disposed`-safe
        // (runs immediately if the resource was torn down mid-await). Check
        // `error.name` rather than `instanceof DOMException` so this works
        // in runtimes where DOMException isn't a global.
        //
        // Wrap with `Promise.resolve` because `isPromiseLike` only guarantees
        // `.then`; non-Promise thenables (Bluebird-style, hand-rolled) would
        // crash on `.catch`.
        Promise.resolve(result).catch((error: unknown) => {
          if (error instanceof Error && error.name === "AbortError") return;
          if (gen === generation) {
            console.error("[supergrain/resource] async setup rejected:", error);
          }
        });
      }
    }),
  );

  return registerDisposer(state, () => {
    disposed = true;
    stopEffect();
    runCleanups();
  });
}

/**
 * Inline resource — one-off, reactive reads in `setup` drive reruns.
 *
 * @example
 * ```ts
 * const userId = signal(1);
 * const user = resource(
 *   { data: null as User | null, isLoading: true },
 *   async (state, { abortSignal }) => {
 *     const res = await fetch(`/users/${userId()}`, { signal: abortSignal });
 *     state.data = await res.json();
 *     state.isLoading = false;
 *   },
 * );
 * ```
 */
export function resource<T extends object>(
  initial: T,
  setup: (state: T, ctx: ResourceContext) => SetupResult,
): T & SymbolDisposable {
  return runResource<void, T>({
    // createReactive returns Branded<T>, which is structurally assignable to T.
    // The cast is needed because TypeScript can't reduce the Branded<T> conditional type.
    state: createReactive(initial) as T,
    getArgs: (): void => {},
    invokeSetup: (s, _args, ctx) => setup(s, ctx),
    trackSetup: true,
  });
}

/**
 * Define a reusable resource factory. The `initial` argument is a
 * factory (called once per instance) so each consumer gets fresh
 * state. `setup` receives the args produced by the caller's thunk;
 * reactive reads inside the thunk drive reruns, reads inside `setup`
 * do not.
 *
 * @example
 * ```ts
 * const fetchJson = defineResource<string, { data: unknown | null; error: Error | null }>(
 *   () => ({ data: null, error: null }),
 *   async (state, url, { abortSignal }) => {
 *     const res = await fetch(url, { signal: abortSignal });
 *     state.data = await res.json();
 *   },
 * );
 *
 * const store = createReactive({ userId: 1 });
 * const user = fetchJson(() => `/users/${store.userId}`);
 * store.userId = 2; // old fetch aborted, new one starts
 * ```
 */
export function defineResource<Args, T extends object>(
  initial: () => T,
  setup: (state: T, args: Args, ctx: ResourceContext) => SetupResult,
): ResourceFactory<Args, T> {
  function instantiate(argsFn?: () => Args): T & SymbolDisposable {
    return runResource<Args, T>({
      // createReactive returns Branded<T>, which is structurally assignable to T.
      // The cast is needed because TypeScript can't reduce the Branded<T> conditional type.
      state: createReactive(initial()) as T,
      // When argsFn is absent the factory is called as ResourceFactory<void, T>
      // (Args = void), so returning undefined satisfies the void constraint.
      getArgs: () => (argsFn ? argsFn() : (undefined as unknown as Args)),
      invokeSetup: setup,
      trackSetup: false,
    });
  }
  return instantiate as ResourceFactory<Args, T>;
}

/**
 * Stop a resource permanently: aborts in-flight work, runs cleanups,
 * halts the reactive effect. Idempotent and safe on any object — no-op
 * if not a resource or already disposed. In React, `useResource`
 * disposes automatically on unmount.
 *
 * Resources are also `Disposable`: `using user = reactivePromise(...)`
 * calls this at the end of the enclosing block.
 */
export function dispose(resource: object): void {
  const fn = disposers.get(resource);
  if (!fn) return;
  disposers.delete(resource);
  fn();
}
