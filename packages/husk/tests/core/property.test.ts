// =============================================================================
// property.test.ts
// =============================================================================
//
// Property-based tests for `reactiveTask` lifecycle invariants:
//
//   - run() resolves with the Exit of exactly what the effect produced.
//   - The latest run wins: the outcome is the SECOND run's, whichever
//     finishes first, because starting it interrupts the first.
//   - Dispose is terminal: a run() after dispose never runs or mutates state.
// =============================================================================
import { dispose, reactiveTask } from "@supergrain/husk";
import { Data, Deferred, Effect, Exit } from "effect";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

class Refused extends Data.TaggedError("Refused")<{ readonly message: string }> {}

const valueArbitrary = fc.integer({ min: -1000, max: 1000 });
const errorMessageArbitrary = fc.string({ minLength: 1, maxLength: 20 });

describe("reactiveTask — lifecycle invariants", () => {
  it("run() resolves with a success Exit of exactly the effect's value", async () => {
    await fc.assert(
      fc.asyncProperty(valueArbitrary, async (value) => {
        const task = reactiveTask(() => Effect.succeed(value));
        expect(await task.run()).toEqual(Exit.succeed(value));
        expect(task.status).toBe("success");
        expect(task.value).toBe(value);
        expect(task.error).toBeUndefined();
        expect(task.isFetching).toBe(false);
        dispose(task);
      }),
      { numRuns: 50 },
    );
  });

  it("run() resolves with a failure Exit of exactly the effect's error", async () => {
    await fc.assert(
      fc.asyncProperty(errorMessageArbitrary, async (message) => {
        const error = new Refused({ message });
        const task = reactiveTask(() => Effect.fail(error));
        expect(await task.run()).toEqual(Exit.fail(error));
        expect(task.status).toBe("error");
        expect(task.error).toBe(error);
        expect(task.value).toBeUndefined();
        expect(task.isFetching).toBe(false);
        dispose(task);
      }),
      { numRuns: 50 },
    );
  });

  it("the outcome is the latest run's when an in-flight run is superseded", async () => {
    await fc.assert(
      fc.asyncProperty(valueArbitrary, valueArbitrary, async (firstValue, secondValue) => {
        const gates = [
          Effect.runSync(Deferred.make<number>()),
          Effect.runSync(Deferred.make<number>()),
        ];
        let call = 0;
        const task = reactiveTask(() => Deferred.await(gates[call++]!));

        const first = task.run();
        const second = task.run();
        Effect.runSync(Deferred.succeed(gates[1]!, secondValue));
        await second;
        Effect.runSync(Deferred.succeed(gates[0]!, firstValue));
        expect(Exit.isInterrupted(await first)).toBe(true);

        expect(task.value).toBe(secondValue);
        expect(task.status).toBe("success");
        dispose(task);
      }),
      { numRuns: 30 },
    );
  });

  it("post-dispose run() does not mutate the state", async () => {
    await fc.assert(
      fc.asyncProperty(valueArbitrary, async (value) => {
        const task = reactiveTask(() => Effect.succeed(value));
        dispose(task);
        const snapshot = () => ({
          status: task.status,
          value: task.value,
          error: task.error,
          isFetching: task.isFetching,
        });
        const before = snapshot();
        expect(Exit.isFailure(await task.run())).toBe(true);
        expect(snapshot()).toEqual(before);
      }),
      { numRuns: 30 },
    );
  });

  it("isFetching is true exactly while a run is in flight", async () => {
    await fc.assert(
      fc.asyncProperty(valueArbitrary, async (value) => {
        const gate = Effect.runSync(Deferred.make<number>());
        const task = reactiveTask(() => Deferred.await(gate));

        expect(task.isFetching).toBe(false);
        const run = task.run();
        expect(task.isFetching).toBe(true);

        Effect.runSync(Deferred.succeed(gate, value));
        await run;

        expect(task.isFetching).toBe(false);
        expect(task.value).toBe(value);
        dispose(task);
      }),
      { numRuns: 30 },
    );
  });
});
