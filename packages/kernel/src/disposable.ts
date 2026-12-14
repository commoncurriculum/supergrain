// `SymbolConstructor["dispose"]` only exists when the consumer's TypeScript
// `lib` includes `esnext.disposable` (or `@types/node` declares it). Resolve
// to `never` otherwise so `SymbolDisposable` collapses to `{}` instead of
// failing to compile — the package ships `.ts` sources as its types, so this
// file is type-checked under the consumer's `lib`, not ours.
type DisposeSymbol = SymbolConstructor extends { readonly dispose: infer S extends symbol }
  ? S
  : never;

/**
 * The TC39 `Disposable` protocol — `{ [Symbol.dispose](): void }` — so the
 * value works with a `using` declaration. Resolves to `{}` when the
 * TypeScript `lib` in use doesn't declare `Symbol.dispose`.
 */
export type SymbolDisposable = { readonly [K in DisposeSymbol]: () => void };

/**
 * A stop function that is also `Disposable`: call it directly, or bind it
 * with `using` to stop at the end of the enclosing block.
 */
export type Disposer = (() => void) & SymbolDisposable;

const teardowns = new WeakMap<object, () => void>();
const disposed = (): void => {};

/**
 * Register `teardown` as what `dispose(target)` runs, attach it as
 * `target`'s non-enumerable `[Symbol.dispose]` method, and return `target`
 * typed as `Disposable`. The teardown runs at most once, however it is reached.
 *
 * Runtimes without `Symbol.dispose` (and frozen targets) get no
 * `[Symbol.dispose]`: `using` can't work there anyway, and `dispose(target)`
 * still does. `Symbol.dispose` is looked up per call rather than cached at
 * module load so a polyfill installed after this module evaluates still takes.
 */
export function makeDisposable<T extends object>(
  target: T,
  teardown: () => void,
): T & SymbolDisposable {
  teardowns.set(target, teardown);
  const key = (Symbol as { dispose?: symbol }).dispose;
  /* c8 ignore start -- every runtime the suite runs on (Node 22, Chromium) defines Symbol.dispose */
  if (typeof key !== "symbol") return target as T & SymbolDisposable;
  /* c8 ignore stop */
  try {
    Object.defineProperty(target, key, {
      value: () => dispose(target),
      configurable: true,
      writable: true,
    });
  } catch {
    // Frozen target — e.g. a husk resource built on a frozen `initial` object,
    // which `createReactive` passes through unwrapped. No `using` support
    // there; `dispose(x)` still works.
  }
  return target as T & SymbolDisposable;
}

/**
 * Stop anything Supergrain hands back as `Disposable` — an `effect()` stop
 * function, a husk resource / promise / task, a `createQuery` handle, an
 * `ActivityTracker` — the same as leaving a `using` block. Idempotent, and a
 * no-op on anything that isn't disposable.
 */
export function dispose(target: object): void {
  const teardown = teardowns.get(target);
  if (teardown) {
    // Kept registered as a no-op: its [Symbol.dispose] calls back in here.
    teardowns.set(target, disposed);
    teardown();
    return;
  }
  const key = (Symbol as { dispose?: symbol }).dispose;
  /* c8 ignore start -- every runtime the suite runs on (Node 22, Chromium) defines Symbol.dispose */
  if (typeof key !== "symbol") return;
  /* c8 ignore stop */
  const method = (target as Partial<Record<symbol, unknown>>)[key];
  if (typeof method === "function") (method as () => void).call(target);
}

let disposerPrototype: object | null = null;

/**
 * Make a stop function `Disposable` by giving it a prototype that carries
 * `[Symbol.dispose]`, rather than a property of its own.
 *
 * `effect()` makes one stop function per effect — one per `tracked()`
 * component. An own property costs each function its own property store
 * (about 45 bytes, measured on a 1,000-row list); the shared prototype costs
 * nothing per function. The prototype extends `Function.prototype`, so `call`,
 * `bind` and `instanceof Function` work as before.
 */
export function toDisposer(stop: () => void): Disposer {
  const key = (Symbol as { dispose?: symbol }).dispose;
  /* c8 ignore start -- every runtime the suite runs on (Node 22, Chromium) defines Symbol.dispose */
  if (typeof key !== "symbol") {
    teardowns.set(stop, stop);
    return stop as Disposer;
  }
  /* c8 ignore stop */
  disposerPrototype ??= Object.create(Function.prototype, {
    [key]: {
      value(this: () => void) {
        this();
      },
      configurable: true,
      writable: true,
    },
  }) as object;
  return Object.setPrototypeOf(stop, disposerPrototype) as Disposer;
}
