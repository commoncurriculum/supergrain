import type { SymbolDisposable } from "@supergrain/kernel";

import { resource } from "./resource";

/**
 * A reactive async value. The envelope fields (`data`, `error`,
 * `isPending`, etc.) live on a reactive object — read them inside a
 * `tracked()` component or an `effect()` and you subscribe per-field.
 *
 * Inline sugar over `resource` for the async-envelope case. Reactive
 * reads in the sync prefix of `asyncFn` (before the first `await`) are
 * tracked — when they change, the current run is aborted via
 * `abortSignal` and a fresh run starts.
 *
 * `.data` holds the resolved value and `.promise` is the stable thenable
 * handle.
 */
export interface ReactivePromise<T> {
  readonly data: T | null;
  readonly error: unknown;
  readonly isPending: boolean;
  readonly isResolved: boolean;
  readonly isRejected: boolean;
  readonly isSettled: boolean;
  readonly isReady: boolean;
  readonly promise: Promise<T>;
}

interface PromiseEnvelope<T> {
  data: T | null;
  error: unknown;
  isPending: boolean;
  isResolved: boolean;
  isRejected: boolean;
  isSettled: boolean;
  isReady: boolean;
  promise: Promise<T>;
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (v: T) => void;
  reject: (e: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  // eslint-disable-next-line unicorn/no-null -- Promise ctor synchronously overwrites these
  let resolve = null as unknown as (v: T) => void;
  // eslint-disable-next-line unicorn/no-null -- Promise ctor synchronously overwrites these
  let reject = null as unknown as (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  // Suppress unhandled-rejection warnings. Users observe rejections via
  // `await rp.promise` / `rp.promise.catch(...)` — attaching a catch
  // here creates a new branch, it doesn't swallow the rejection.
  promise.catch(() => {});
  return { promise, resolve, reject };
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
 * user.data;        // T | null
 * user.isPending;   // boolean
 * await user.promise;
 *
 * userId(2); // old fetch aborted, new one starts
 * ```
 */
export function reactivePromise<T>(
  asyncFn: (abortSignal: AbortSignal) => Promise<T>,
): ReactivePromise<T> & SymbolDisposable {
  return resource<PromiseEnvelope<T>>(
    {
      data: null,
      error: null,
      isPending: true,
      isResolved: false,
      isRejected: false,
      isSettled: false,
      isReady: false,
      promise: deferred<T>().promise,
    },
    (state, { abortSignal }) => {
      const d = deferred<T>();
      state.promise = d.promise;
      state.isPending = true;
      state.isResolved = false;
      state.isRejected = false;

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
          state.data = v;
          state.error = null;
          state.isResolved = true;
          state.isRejected = false;
          state.isSettled = true;
          state.isReady = true;
          state.isPending = false;
          d.resolve(v);
        },
        (error) => {
          if (abortSignal.aborted) return;
          state.error = error;
          state.isResolved = false;
          state.isRejected = true;
          state.isSettled = true;
          state.isPending = false;
          d.reject(error);
        },
      );
    },
  ) as ReactivePromise<T> & SymbolDisposable;
}
