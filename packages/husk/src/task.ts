import {
  batch,
  createReactive,
  type Handle,
  type OutcomeStatus,
  type SymbolDisposable,
} from "@supergrain/kernel";
import { makeDisposable } from "@supergrain/kernel/internal";
import { Cause, Effect, Exit, Fiber, Option } from "effect";

import { withUntracked } from "./resource";

/**
 * Imperative Effect command, as a kernel `Handle`: `status` is how the last
 * finished run ended (`"none"` before one has), `value` the last success
 * (kept when a later run fails), `error` the last run's typed failure, and
 * `isPending` whether a run is in flight. Call `run(...)` to start one; a new
 * run interrupts the one in flight, and disposing interrupts it too. `run`
 * resolves with the run's `Exit`, never rejects.
 */
export type ReactiveTask<Args extends unknown[], A, E> = Handle<A, E> & {
  run(...args: Args): Promise<Exit.Exit<A, E>>;
};

interface TaskState<Args extends unknown[], A, E> {
  status: OutcomeStatus;
  value: A | undefined;
  error: E | undefined;
  isPending: boolean;
  run: (...args: Args) => Promise<Exit.Exit<A, E>>;
}

/**
 * @example
 * ```ts
 * const save = reactiveTask((id: string, name: string) => renameUser(id, name));
 *
 * <button onClick={() => save.run(id, name)} disabled={save.isPending}>Save</button>
 * {save.error && <FieldErrors error={save.error} />}
 * ```
 */
export function reactiveTask<Args extends unknown[], A, E>(
  effectFn: (...args: Args) => Effect.Effect<A, E>,
): ReactiveTask<Args, A, E> & SymbolDisposable {
  interface Run {
    fiber?: Fiber.RuntimeFiber<A, E>;
  }
  let current: Run | undefined = undefined;
  let disposed = false;

  const settle = (owner: Run, exit: Exit.Exit<A, E>) => {
    const defect = Exit.isFailure(exit) ? Cause.dieOption(exit.cause) : Option.none();
    if (Option.isSome(defect)) globalThis.reportError?.(defect.value);
    if (current !== owner) return;
    current = undefined;
    const failure = Exit.isFailure(exit) ? Cause.failureOption(exit.cause) : Option.none();
    batch(() => {
      state.isPending = false;
      if (Exit.isSuccess(exit)) {
        state.status = "success";
        state.value = exit.value;
        state.error = undefined;
      } else if (Option.isSome(failure)) {
        state.error = failure.value;
        state.status = "error";
      }
    });
  };

  const state = createReactive<TaskState<Args, A, E>>({
    status: "none",
    value: undefined,
    error: undefined,
    isPending: false,
    run: (...args: Args) =>
      withUntracked(() => {
        if (disposed) {
          return Promise.resolve(
            Exit.die(new Error("@supergrain/husk: reactiveTask has been disposed")),
          );
        }
        const previous = current?.fiber;
        const owner: Run = {};
        current = owner;
        if (previous) Effect.runFork(Fiber.interrupt(previous));
        // The effect's synchronous part runs inside runFork and may start another run.
        const fiber = Effect.runFork(Effect.suspend(() => effectFn(...args)));
        owner.fiber = fiber;
        if (current === owner) {
          state.isPending = true;
        } else {
          Effect.runFork(Fiber.interrupt(fiber));
        }
        return Effect.runPromise(Fiber.await(fiber)).then((exit) => {
          settle(owner, exit);
          return exit;
        });
      }),
  }) as TaskState<Args, A, E>;

  return makeDisposable(state, () => {
    disposed = true;
    const fiber = current?.fiber;
    current = undefined;
    state.isPending = false;
    if (fiber) Effect.runFork(Fiber.interrupt(fiber));
  }) as unknown as ReactiveTask<Args, A, E> & SymbolDisposable;
}
