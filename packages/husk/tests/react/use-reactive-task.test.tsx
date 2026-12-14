import type { ReactiveTask } from "@supergrain/husk";

import { useReactiveTask } from "@supergrain/husk/react";
import { tracked } from "@supergrain/kernel/react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { Deferred, Effect, Exit } from "effect";
import { StrictMode } from "react";
import { afterEach, describe, expect, it } from "vitest";

afterEach(() => cleanup());

describe("useReactiveTask()", () => {
  it("creates a stable task and runs it successfully", async () => {
    const Component = tracked(() => {
      const task = useReactiveTask((n: number) => Effect.succeed(n * 2));
      return (
        <div>
          <span data-testid="running">{String(task.isFetching)}</span>
          <span data-testid="value">{task.status === "success" ? task.value : task.status}</span>
          <button data-testid="run" onClick={() => void task.run(5)} />
        </div>
      );
    });

    render(<Component />);
    expect(screen.getByTestId("running").textContent).toBe("false");
    expect(screen.getByTestId("value").textContent).toBe("pending");

    await act(async () => {
      screen.getByTestId("run").click();
      await Promise.resolve();
    });

    expect(screen.getByTestId("value").textContent).toBe("10");
    expect(screen.getByTestId("running").textContent).toBe("false");
  });

  it("keeps a stable task identity while refreshing the effect closure", async () => {
    let task: ReactiveTask<[number], number, never> | null = null;

    const Component = tracked(({ multiplier }: { multiplier: number }) => {
      task = useReactiveTask((value: number) => Effect.succeed(value * multiplier));
      return <span data-testid="value">{task.status === "success" ? task.value : "idle"}</span>;
    });

    const { getByTestId, rerender } = render(<Component multiplier={2} />);
    const firstTask = task!;

    await act(async () => {
      await firstTask.run(3);
    });
    expect(getByTestId("value").textContent).toBe("6");

    rerender(<Component multiplier={4} />);
    expect(task).toBe(firstTask);

    await act(async () => {
      await firstTask.run(3);
    });
    expect(getByTestId("value").textContent).toBe("12");
  });

  it("interrupts a run in flight on unmount", async () => {
    const gate = Effect.runSync(Deferred.make<number>());
    let task: ReactiveTask<[], number, never> | null = null;

    const Component = tracked(() => {
      task = useReactiveTask(() => Deferred.await(gate));
      return <span data-testid="value">{task.status}</span>;
    });

    const { getByTestId, unmount } = render(<Component />);
    const mountedTask = task!;

    let run!: Promise<Exit.Exit<number>>;
    await act(async () => {
      run = mountedTask.run();
    });
    expect(getByTestId("value").textContent).toBe("pending");

    unmount();
    // Dispose is deferred to a setTimeout so a StrictMode remount can
    // cancel it; flush before asserting torn-down state.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(mountedTask.isFetching).toBe(false);
    expect(Exit.isInterrupted(await run)).toBe(true);

    Effect.runSync(Deferred.succeed(gate, 7));
    expect(mountedTask.status).toBe("pending");
    expect(mountedTask.value).toBeUndefined();
  });

  it("survives StrictMode dev re-mount with a working post-mount task", async () => {
    let task: ReactiveTask<[number], number, never> | null = null;

    const Component = tracked(() => {
      task = useReactiveTask((value: number) => Effect.succeed(value * 2));
      return <span data-testid="value">{task.status === "success" ? task.value : "idle"}</span>;
    });

    const { getByTestId } = render(
      <StrictMode>
        <Component />
      </StrictMode>,
    );

    const liveTask = task!;
    await act(async () => {
      await liveTask.run(5);
    });
    expect(getByTestId("value").textContent).toBe("10");
    expect(liveTask.value).toBe(10);
  });
});
