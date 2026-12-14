import { effect } from "@supergrain/kernel";
import { Cause, Data, Deferred, Effect, Exit } from "effect";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { dispose, reactiveTask, type ReactiveTask } from "../../src";

class Refused extends Data.TaggedError("Refused")<{ readonly reason: string }> {}

const gate = <A>() => Effect.runSync(Deferred.make<A, Refused>());

describe("reactiveTask", () => {
  it("is pending, not fetching, until run; fetching through its run; then success with the value", async () => {
    const d = gate<number>();
    const task = reactiveTask((x: number) => Effect.map(Deferred.await(d), (y) => x * y));
    expect(task.status).toBe("pending");
    expect(task.isFetching).toBe(false);

    const run = task.run(5);
    expect(task.status).toBe("pending");
    expect(task.isFetching).toBe(true);

    Effect.runSync(Deferred.succeed(d, 2));
    expect(await run).toEqual(Exit.succeed(10));
    expect(task.status).toBe("success");
    expect(task.value).toBe(10);
    expect(task.error).toBeUndefined();
    expect(task.isFetching).toBe(false);
  });

  it("types the outcome: narrowing on status gives the value or the typed error", () => {
    const task = reactiveTask((reason: string) =>
      reason === "" ? Effect.succeed(1) : Effect.fail(new Refused({ reason })),
    );
    expectTypeOf(task).toMatchTypeOf<ReactiveTask<[string], number, Refused>>();
    if (task.status === "success") expectTypeOf(task.value).toEqualTypeOf<number>();
    if (task.status === "error") expectTypeOf(task.error).toEqualTypeOf<Refused>();
    expectTypeOf(task.run).returns.toEqualTypeOf<Promise<Exit.Exit<number, Refused>>>();
  });

  it("does not run until run() is called", async () => {
    const fn = vi.fn(() => Effect.succeed("nope"));
    reactiveTask(fn);
    await Promise.resolve();
    expect(fn).not.toHaveBeenCalled();
  });

  it("a failure is status error with the typed error, and run resolves its Exit", async () => {
    const task = reactiveTask((reason: string) => Effect.fail(new Refused({ reason })));
    const exit = await task.run("no");
    expect(exit).toEqual(Exit.fail(new Refused({ reason: "no" })));
    expect(task.status).toBe("error");
    expect(task.error).toEqual(new Refused({ reason: "no" }));
    expect(task.value).toBeUndefined();
  });

  it("a failed re-run keeps the last value and sets the error; a success clears it", async () => {
    const task = reactiveTask((mode: "ok" | "fail") =>
      mode === "ok" ? Effect.succeed("yes") : Effect.fail(new Refused({ reason: "no" })),
    );
    await task.run("ok");
    expect(task.value).toBe("yes");
    await task.run("fail");
    expect(task.status).toBe("success");
    expect(task.value).toBe("yes");
    expect(task.error).toEqual(new Refused({ reason: "no" }));
    await task.run("ok");
    expect(task.status).toBe("success");
    expect(task.error).toBeUndefined();
  });

  it("a failed run after a failure stays error with the latest error", async () => {
    const task = reactiveTask((reason: string) => Effect.fail(new Refused({ reason })));
    await task.run("first");
    await task.run("second");
    expect(task.status).toBe("error");
    expect(task.error).toEqual(new Refused({ reason: "second" }));
  });

  it("a re-run keeps the previous outcome until it settles", async () => {
    const d = gate<string>();
    const task = reactiveTask((first: boolean) =>
      first ? Effect.succeed("first") : Deferred.await(d),
    );
    await task.run(true);
    const second = task.run(false);
    expect(task.status).toBe("success");
    expect(task.value).toBe("first");
    expect(task.isFetching).toBe(true);
    Effect.runSync(Deferred.succeed(d, "second"));
    await second;
    expect(task.value).toBe("second");
  });

  it("a new run interrupts the one in flight, whose Exit is an interruption", async () => {
    const interrupted = vi.fn();
    const d = gate<string>();
    const task = reactiveTask((n: number) =>
      n === 1
        ? Effect.onInterrupt(Effect.never, () => Effect.sync(interrupted))
        : Deferred.await(d),
    );
    const first = task.run(1);
    const second = task.run(2);
    const firstExit = await first;
    expect(Exit.isInterrupted(firstExit)).toBe(true);
    expect(interrupted).toHaveBeenCalledOnce();
    expect(task.status).toBe("pending");
    expect(task.isFetching).toBe(true);

    Effect.runSync(Deferred.succeed(d, "fresh"));
    await second;
    expect(task.value).toBe("fresh");
  });

  it("a run started while another run starts synchronously wins and interrupts it", async () => {
    const d = gate<string>();
    let second: Promise<Exit.Exit<string, Refused>> | undefined = undefined;
    const task: ReactiveTask<[number], string, Refused> = reactiveTask((n: number) =>
      n === 1
        ? Effect.zipRight(
            Effect.sync(() => {
              second = task.run(2);
            }),
            Effect.never,
          )
        : Deferred.await(d),
    );

    const firstExit = await task.run(1);
    expect(Exit.isInterrupted(firstExit)).toBe(true);
    expect(task.isFetching).toBe(true);

    Effect.runSync(Deferred.succeed(d, "latest"));
    await second;
    expect(task.status).toBe("success");
    expect(task.value).toBe("latest");
    expect(task.isFetching).toBe(false);
  });

  it("a defect leaves the outcome, reports the error, and resolves a die Exit", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const boom = new Error("boom");
    const task = reactiveTask((): Effect.Effect<number> => Effect.die(boom));
    const exit = await task.run();
    expect(Exit.isFailure(exit) && Cause.squash(exit.cause)).toBe(boom);
    expect(task.status).toBe("pending");
    expect(task.isFetching).toBe(false);
    expect(reportError).toHaveBeenCalledWith(boom);
    vi.unstubAllGlobals();
  });

  it("a defect after a success keeps the success", async () => {
    vi.stubGlobal("reportError", vi.fn());
    const task = reactiveTask((die: boolean) =>
      die ? Effect.die(new Error("boom")) : Effect.succeed(1),
    );
    await task.run(false);
    await task.run(true);
    expect(task.status).toBe("success");
    expect(task.value).toBe(1);
    vi.unstubAllGlobals();
  });

  it("a run started by an interrupted run's finalizer wins", async () => {
    const d = gate<string>();
    let third: Promise<Exit.Exit<string, Refused>> | undefined = undefined;
    const task: ReactiveTask<[number], string, Refused> = reactiveTask((n: number) =>
      n === 1
        ? Effect.never.pipe(
            Effect.ensuring(
              Effect.sync(() => {
                third = task.run(3);
              }),
            ),
          )
        : n === 2
          ? Effect.succeed("stale")
          : Deferred.await(d),
    );

    const first = task.run(1);
    await task.run(2);
    await first;
    expect(task.isFetching).toBe(true);

    Effect.runSync(Deferred.succeed(d, "latest"));
    await third;
    expect(task.value).toBe("latest");
    expect(task.isFetching).toBe(false);
  });

  it("a defect alongside a typed failure is still reported", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const boom = new Error("cleanup");
    const task = reactiveTask(() =>
      Effect.fail(new Refused({ reason: "no" })).pipe(Effect.ensuring(Effect.die(boom))),
    );
    await task.run();
    expect(task.status).toBe("error");
    expect(reportError).toHaveBeenCalledWith(boom);
    vi.unstubAllGlobals();
  });

  it("a defect in an interrupted run's cleanup is still reported", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const boom = new Error("cleanup");
    const task = reactiveTask((n: number) =>
      n === 1 ? Effect.never.pipe(Effect.ensuring(Effect.die(boom))) : Effect.succeed(n),
    );
    const first = task.run(1);
    await task.run(2);
    await first;
    expect(task.value).toBe(2);
    expect(reportError).toHaveBeenCalledWith(boom);
    vi.unstubAllGlobals();
  });

  it("a throw inside the effect function is a defect", async () => {
    vi.stubGlobal("reportError", vi.fn());
    const task = reactiveTask((): Effect.Effect<number> => {
      throw new Error("sync-boom");
    });
    const exit = await task.run();
    expect(Exit.isFailure(exit) && (Cause.squash(exit.cause) as Error).message).toBe("sync-boom");
    vi.unstubAllGlobals();
  });

  it("dispose interrupts the run in flight and leaves no outcome", async () => {
    const interrupted = vi.fn();
    const task = reactiveTask(() =>
      Effect.onInterrupt(Effect.never, () => Effect.sync(interrupted)),
    );
    const run = task.run();
    dispose(task);
    expect(task.isFetching).toBe(false);
    expect(task.status).toBe("pending");
    expect(Exit.isInterrupted(await run)).toBe(true);
    expect(interrupted).toHaveBeenCalledOnce();
  });

  it("dispose keeps a settled outcome", async () => {
    const task = reactiveTask(() => Effect.succeed(1));
    await task.run();
    dispose(task);
    expect(task.status).toBe("success");
    expect(task.value).toBe(1);
  });

  it("run() after dispose resolves a die Exit without running or changing state", async () => {
    const fn = vi.fn(() => Effect.succeed("value"));
    const task = reactiveTask(fn);
    dispose(task);
    const exit = await task.run();
    expect(Exit.isFailure(exit) && (Cause.squash(exit.cause) as Error).message).toMatch(/disposed/);
    expect(fn).not.toHaveBeenCalled();
    expect(task.status).toBe("pending");
  });

  it("`using` disposes the task at the end of the block", async () => {
    let escaped: { readonly isFetching: boolean } | undefined;
    let run: Promise<Exit.Exit<never>> | undefined;
    {
      using task = reactiveTask(() => Effect.never);
      run = task.run();
      escaped = task;
      expect(task.isFetching).toBe(true);
    }
    expect(escaped.isFetching).toBe(false);
    expect(Exit.isInterrupted(await run)).toBe(true);
  });

  it("an effect never sees status disagree with value and error", async () => {
    const task = reactiveTask((ok: boolean) =>
      ok ? Effect.succeed(1) : Effect.fail(new Refused({ reason: "no" })),
    );
    const seen: Array<[string, unknown, unknown]> = [];
    effect(() => {
      seen.push([task.status, task.value, task.error]);
    });
    await task.run(true);
    await task.run(false);
    await task.run(true);
    expect(seen).toEqual([
      ["pending", undefined, undefined],
      ["success", 1, undefined],
      ["success", 1, new Refused({ reason: "no" })],
      ["success", 1, undefined],
    ]);
  });

  it("run() inside an effect does not subscribe that effect to the task", async () => {
    const fn = vi.fn(() => Effect.succeed(1));
    const task = reactiveTask(fn);
    effect(() => {
      void task.run();
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fn).toHaveBeenCalledOnce();
    expect(task.status).toBe("success");
  });

  it("an effect tracking status sees each transition", async () => {
    const task = reactiveTask(() => Effect.succeed(1));
    const seen: Array<string> = [];
    effect(() => {
      seen.push(task.status);
    });
    await task.run();
    expect(seen).toEqual(["pending", "success"]);
  });
});
