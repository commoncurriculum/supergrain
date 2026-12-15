import { batch, type Handle, type OutcomeStatus, type SymbolDisposable } from "@supergrain/kernel";

import { resource } from "./resource";

/**
 * A reactive async value as a kernel `Handle`, read per-field inside a
 * `tracked()` component or an `effect()`: `status` is how the last finished
 * run ended (`"none"` before one has), `value` the last resolved result (kept
 * when a later run rejects), `error` the last run's rejection, and
 * `isPending` whether a run is in flight.
 *
 * A rerun can be for different inputs, so while it is in flight, or after it
 * rejects, `value` is the previous inputs' result.
 *
 * `promise` (for React 19's `use()`) resolves on the first success and is
 * reused across reruns; it rejects if the first run rejects, and a later
 * success hands out a new resolved one.
 *
 * Inline sugar over `resource`. Reactive reads in the sync prefix of
 * `asyncFn` (before the first `await`) are tracked — when they change, the
 * current run is aborted via `abortSignal` and a fresh run starts.
 */
export type ReactivePromise<T> = Handle<T, unknown> & { readonly promise: Promise<T> };

interface PromiseState<T> {
  status: OutcomeStatus;
  value: T | undefined;
  error: unknown;
  isPending: boolean;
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
 * user.status;      // "none" | "success" | "error"
 * user.value;       // T once status is "success"
 * user.isPending;   // boolean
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
  let promiseRejected = false;

  return resource<PromiseState<T>>(
    { status: "none", value: undefined, error: undefined, isPending: false, promise: first },
    (state, { abortSignal, onCleanup }) => {
      state.isPending = true;
      onCleanup(() => {
        state.isPending = false;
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
            if (promiseRejected) state.promise = Promise.resolve(v);
            promiseRejected = false;
            state.status = "success";
            state.value = v;
            state.error = undefined;
            state.isPending = false;
          });
          settleFirst?.resolve(v);
          settleFirst = undefined;
        },
        (error: unknown) => {
          if (abortSignal.aborted) return;
          batch(() => {
            state.status = "error";
            state.error = error;
            state.isPending = false;
          });
          if (settleFirst) promiseRejected = true;
          settleFirst?.reject(error);
          settleFirst = undefined;
        },
      );
    },
  ) as ReactivePromise<T> & SymbolDisposable;
}
