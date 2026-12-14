import type { Effect } from "effect";

import { useDisposeOnUnmount } from "@supergrain/kernel/react";
import { useMemo, useRef } from "react";

import { dispose } from "../resource";
import { reactiveTask, type ReactiveTask } from "../task";

/**
 * Component-scoped `reactiveTask`. Task identity is stable across
 * renders (safe to pass to children or effect deps). The `effectFn`
 * closure is refreshed on each render via a ref, so closed-over
 * React values stay current. Unmounting interrupts a run in flight.
 *
 * @example
 * ```tsx
 * const EditForm = tracked(({ id }: { id: string }) => {
 *   const save = useReactiveTask((name: string) => client.call(rpcs.renameUser, { id, name }));
 *   return (
 *     <button onClick={() => save.run(draftName)} disabled={save.isRunning}>
 *       Save
 *     </button>
 *   );
 * });
 * ```
 */
export function useReactiveTask<Args extends unknown[], A, E>(
  effectFn: (...args: Args) => Effect.Effect<A, E>,
): ReactiveTask<Args, A, E> {
  const fnRef = useRef(effectFn);
  fnRef.current = effectFn;
  const task = useMemo(
    () => reactiveTask<Args, A, E>((...args: Args) => fnRef.current(...args)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useDisposeOnUnmount(() => dispose(task));
  return task;
}
