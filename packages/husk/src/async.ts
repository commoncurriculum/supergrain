import { batch, type SymbolDisposable } from "@supergrain/kernel";

import { resource } from "./resource";

/**
 * A reactive async value with a `@supergrain/silo` handle's fields and
 * lifecycle, read per-field inside a `tracked()` component or an `effect()`:
 * - `success` — a run has resolved; `value` is the latest result, kept when a
 *   later run rejects (that rejection is in `error`).
 * - `error`   — no run has resolved and the latest settled run rejected.
 * - `pending` — no run has settled yet.
 *
 * Unlike a silo handle, a rerun can be for different inputs, so while it is
 * in flight, or after it rejects, `value` is the previous inputs' result.
 *
 * `isFetching` says a run is in flight. `promise` (for React 19's `use()`)
 * resolves on the first success and is reused across reruns; it rejects if the
 * first run rejects, and a later success hands out a new resolved one.
 *
 * Inline sugar over `resource`. Reactive reads in the sync prefix of
 * `asyncFn` (before the first `await`) are tracked — when they change, the
 * current run is aborted via `abortSignal` and a fresh run starts.
 */
export type ReactivePromise<T> = (
  | { readonly status: "pending"; readonly value: undefined; readonly error: undefined }
  | { readonly status: "success"; readonly value: T; readonly error: unknown }
  | { readonly status: "error"; readonly value: undefined; readonly error: unknown }
) & {
  readonly isFetching: boolean;
  readonly promise: Promise<T>;
};

interface PromiseState<T> {
  status: "pending" | "success" | "error";
  value: T | undefined;
  error: unknown;
  isFetching: boolean;
  promise: Promise<T>;
}

function silenced<T>(promise: Promise<T>): Promise<T> {
  promise.catch(() => {});
  return promise;
}

/**
 * @example
 * ```ts
 * const userId = signal(1);
 * const user = reactivePromise(async (signal) => {
 *   const res = await fetch(`/users/${userId()}`, { signal });
 *   return res.json();
 * });
 *
 * user.status;      // "pending" | "success" | "error"
 * user.value;       // T once status is "success"
 * user.isFetching;  // boolean
 * await user.promise;
 *
 * userId(2); // old fetch aborted, new one starts
 * ```
 */
export function reactivePromise<T>(
  asyncFn: (abortSignal: AbortSignal) => Promise<T>,
): ReactivePromise<T> & SymbolDisposable {
  let settleFirst: { resolve: (v: T) => void; reject: (e: unknown) => void } | undefined =
    undefined;
  const first = silenced(
    new Promise<T>((resolve, reject) => {
      settleFirst = { resolve, reject };
    }),
  );

  return resource<PromiseState<T>>(
    { status: "pending", value: undefined, error: undefined, isFetching: false, promise: first },
    (state, { abortSignal, onCleanup }) => {
      state.isFetching = true;
      onCleanup(() => {
        state.isFetching = false;
      });

      const p: Promise<T> = (() => {
        try {
          return Promise.resolve(asyncFn(abortSignal));
        } catch (error) {
          return Promise.reject<T>(error);
        }
      })();

      p.then(
        (v) => {
          if (abortSignal.aborted) return;
          batch(() => {
            if (state.status === "error") state.promise = Promise.resolve(v);
            state.status = "success";
            state.value = v;
            state.error = undefined;
            state.isFetching = false;
          });
          settleFirst?.resolve(v);
          settleFirst = undefined;
        },
        (error: unknown) => {
          if (abortSignal.aborted) return;
          batch(() => {
            if (state.status !== "success") state.status = "error";
            state.error = error;
            state.isFetching = false;
          });
          settleFirst?.reject(error);
          settleFirst = undefined;
        },
      );
    },
  ) as ReactivePromise<T> & SymbolDisposable;
}
