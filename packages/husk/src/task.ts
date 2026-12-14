import { batch, createReactive, type SymbolDisposable } from "@supergrain/kernel";
import { Cause, Effect, Exit, Fiber, Option } from "effect";

import { registerDisposer, withUntracked } from "./resource";

/**
 * `idle` until the first `run()`, `pending` while that first run is in
 * flight, then the outcome of the latest run that settled. A re-run keeps the
 * previous outcome until it settles; `isRunning` says one is in flight.
 */
export type TaskStatus = "idle" | "pending" | "success" | "error";

export type TaskOutcome<A, E> =
  | { readonly status: "idle"; readonly value: undefined; readonly error: undefined }
  | { readonly status: "pending"; readonly value: undefined; readonly error: undefined }
  | { readonly status: "success"; readonly value: A; readonly error: undefined }
  | { readonly status: "error"; readonly value: undefined; readonly error: E };

/**
 * Imperative Effect command, shaped like a `@supergrain/silo` handle:
 * `status`, `value`, a typed `error`. Call `run(...)` to start it; a new run
 * interrupts the one in flight, and disposing interrupts it too. `run`
 * resolves with the run's `Exit`, never rejects.
 */
export type ReactiveTask<Args extends unknown[], A, E> = TaskOutcome<A, E> & {
  readonly isRunning: boolean;
  run(...args: Args): Promise<Exit.Exit<A, E>>;
};

interface TaskState<Args extends unknown[], A, E> {
  status: TaskStatus;
  value: A | undefined;
  error: E | undefined;
  isRunning: boolean;
  run: (...args: Args) => Promise<Exit.Exit<A, E>>;
}

/**
 * @example
 * ```ts
 * const save = reactiveTask((id: string, name: string) => client.call(rpcs.renameUser, { id, name }));
 *
 * <button onClick={() => save.run(id, name)} disabled={save.isRunning}>Save</button>
 * {save.status === "error" && <FieldErrors error={save.error} />}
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
    if (current !== owner) return;
    current = undefined;
    const failure = Exit.isFailure(exit) ? Cause.failureOption(exit.cause) : Option.none();
    batch(() => {
      state.isRunning = false;
      if (Exit.isSuccess(exit)) {
        state.status = "success";
        state.value = exit.value;
        state.error = undefined;
      } else if (Option.isSome(failure)) {
        state.status = "error";
        state.value = undefined;
        state.error = failure.value;
      } else if (state.status === "pending") {
        state.status = "idle";
      }
    });
    const defect = Exit.isFailure(exit) ? Cause.dieOption(exit.cause) : Option.none();
    if (Option.isSome(defect)) {
      globalThis.reportError?.(defect.value);
    }
  };

  const state = createReactive<TaskState<Args, A, E>>({
    status: "idle",
    value: undefined,
    error: undefined,
    isRunning: false,
    run: (...args: Args) =>
      withUntracked(() => {
        if (disposed) {
          return Promise.resolve(
            Exit.die(new Error("@supergrain/husk: reactiveTask has been disposed")),
          );
        }
        if (current?.fiber) Effect.runFork(Fiber.interrupt(current.fiber));
        const owner: Run = {};
        current = owner;
        // The effect's synchronous part runs inside runFork and may start another run.
        const fiber = Effect.runFork(Effect.suspend(() => effectFn(...args)));
        owner.fiber = fiber;
        if (current !== owner) {
          Effect.runFork(Fiber.interrupt(fiber));
          return Effect.runPromise(Fiber.await(fiber));
        }
        batch(() => {
          state.isRunning = true;
          if (state.status === "idle") state.status = "pending";
        });
        return Effect.runPromise(Fiber.await(fiber)).then((exit) => {
          settle(owner, exit);
          return exit;
        });
      }),
  }) as TaskState<Args, A, E>;

  return registerDisposer(state, () => {
    disposed = true;
    const fiber = current?.fiber;
    current = undefined;
    batch(() => {
      state.isRunning = false;
      if (state.status === "pending") state.status = "idle";
    });
    if (fiber) Effect.runFork(Fiber.interrupt(fiber));
  }) as unknown as ReactiveTask<Args, A, E> & SymbolDisposable;
}
