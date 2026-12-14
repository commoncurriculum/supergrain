import { dispose } from "@supergrain/kernel";
import { useDisposeOnUnmount } from "@supergrain/kernel/react";
import { useMemo } from "react";

import { reactivePromise, type ReactivePromise } from "../async";

/**
 * Component-scoped `reactivePromise`. Reactive reads in `asyncFn`'s
 * sync prefix drive reruns; `abortSignal` cancels the previous run on
 * rerun or unmount.
 *
 * @example
 * ```tsx
 * const UserCard = tracked(() => {
 *   const store = useStore();
 *   const user = useReactivePromise(async (signal) => {
 *     const res = await fetch(`/users/${store.selectedUserId}`, { signal });
 *     return res.json() as Promise<User>;
 *   });
 *   if (user.status === "pending") return <Spinner />;
 *   if (user.status === "error") return <ErrorMessage error={user.error} />;
 *   return <div>{user.value.name}</div>;
 * });
 * ```
 */
export function useReactivePromise<T>(
  asyncFn: (abortSignal: AbortSignal) => Promise<T>,
): ReactivePromise<T> {
  const rp = useMemo(
    () => reactivePromise(asyncFn),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useDisposeOnUnmount(() => dispose(rp));
  return rp;
}
