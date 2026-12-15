import { effect, signal } from "@supergrain/kernel";
import { describe, it, expect, expectTypeOf, vi } from "vitest";

import { dispose, reactivePromise } from "../../src";

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("reactivePromise", () => {
  it("is pending and fetching until its first run resolves, then success with the value", async () => {
    const rp = reactivePromise(async () => 42);

    expect(rp.status).toBe("none");
    expect(rp.value).toBeUndefined();
    expect(rp.isPending).toBe(true);

    await rp.promise;

    expect(rp.status).toBe("success");
    expect(rp.value).toBe(42);
    expect(rp.error).toBeUndefined();
    expect(rp.isPending).toBe(false);
  });

  it("narrowing on status types the value", () => {
    const rp = reactivePromise(async () => 42);
    if (rp.status === "success") expectTypeOf(rp.value).toEqualTypeOf<number>();
    if (rp.status === "none") expectTypeOf(rp.value).toEqualTypeOf<undefined>();
    expectTypeOf(rp.promise).toEqualTypeOf<Promise<number>>();
  });

  it("a first run that rejects is status error", async () => {
    const rp = reactivePromise<number>(async () => {
      throw new Error("boom");
    });
    await rp.promise.catch(() => {});
    expect(rp.status).toBe("error");
    expect((rp.error as Error).message).toBe("boom");
    expect(rp.value).toBeUndefined();
    expect(rp.isPending).toBe(false);
  });

  it("a rejection after a success is an error that keeps the last value", async () => {
    const trigger = signal(0);
    const d1 = deferred<number>();
    const d2 = deferred<number>();
    const deferreds = [d1, d2];
    let call = 0;

    const rp = reactivePromise(async () => {
      trigger();
      return deferreds[call++]!.promise;
    });

    d1.resolve(100);
    await rp.promise;
    expect(rp.value).toBe(100);

    trigger(1);
    expect(rp.isPending).toBe(true);
    d2.reject(new Error("boom"));
    await vi.waitFor(() => expect(rp.error).toBeInstanceOf(Error));

    expect(rp.status).toBe("error");
    expect(rp.value).toBe(100);
    expect((rp.error as Error).message).toBe("boom");
    expect(rp.isPending).toBe(false);
    await expect(rp.promise).resolves.toBe(100);
  });

  it("re-runs when a tracked signal changes", async () => {
    const id = signal(1);
    const fn = vi.fn(async () => id() * 10);

    const rp = reactivePromise(fn);
    await rp.promise;
    expect(rp.value).toBe(10);

    id(2);
    await vi.waitFor(() => expect(rp.value).toBe(20));
    id(5);
    await vi.waitFor(() => expect(rp.value).toBe(50));
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("aborts the previous run's AbortSignal when deps change", async () => {
    const trigger = signal(0);
    const aborts: boolean[] = [];

    reactivePromise(async (abortSignal) => {
      trigger();
      const d = deferred<string>();
      abortSignal.addEventListener("abort", () => {
        aborts.push(true);
        d.resolve("aborted");
      });
      return d.promise;
    });

    trigger(1);
    await Promise.resolve();
    expect(aborts).toEqual([true]);

    trigger(2);
    await Promise.resolve();
    expect(aborts).toEqual([true, true]);
  });

  it("discards stale resolutions", async () => {
    const trigger = signal(0);
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const deferreds = [d1, d2];
    let call = 0;

    const rp = reactivePromise(async () => {
      trigger();
      return deferreds[call++]!.promise;
    });

    trigger(1);
    d1.resolve("first");
    await flush();
    expect(rp.value).toBeUndefined();
    expect(rp.status).toBe("none");

    d2.resolve("second");
    await rp.promise;
    expect(rp.value).toBe("second");
  });

  it("discards stale rejections after a dependency rerun aborts the old run", async () => {
    const trigger = signal(0);
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const deferreds = [d1, d2];
    let call = 0;

    const rp = reactivePromise(async () => {
      trigger();
      return deferreds[call++]!.promise;
    });

    trigger(1);
    d1.reject(new Error("stale"));
    await flush();
    expect(rp.error).toBeUndefined();
    expect(rp.status).toBe("none");

    d2.resolve("fresh");
    await rp.promise;
    expect(rp.value).toBe("fresh");
  });

  it("promise is the first success, reused across reruns", async () => {
    const id = signal(1);
    const rp = reactivePromise(async () => id());
    const first = rp.promise;
    expect(await first).toBe(1);

    id(2);
    await vi.waitFor(() => expect(rp.value).toBe(2));
    expect(rp.promise).toBe(first);
  });

  it("promise rejects when the first run rejects; a later success hands out a new resolved one", async () => {
    const attempt = signal(0);
    const rp = reactivePromise(async () => {
      if (attempt() === 0) throw new Error("fail");
      return "ok";
    });
    const caught = await rp.promise.catch((e: unknown) => (e as Error).message);
    expect(caught).toBe("fail");

    attempt(1);
    await vi.waitFor(() => expect(rp.status).toBe("success"));
    expect(await rp.promise).toBe("ok");
  });

  it("handles synchronous throws in asyncFn", async () => {
    const rp = reactivePromise<string>(() => {
      throw new Error("sync-fail");
    });
    await rp.promise.catch(() => {});
    expect(rp.status).toBe("error");
    expect((rp.error as Error).message).toBe("sync-fail");
  });

  it("dispose ends isPending and a later resolution changes nothing", async () => {
    const d = deferred<number>();
    const rp = reactivePromise(() => d.promise);
    expect(rp.isPending).toBe(true);
    dispose(rp);
    expect(rp.isPending).toBe(false);
    d.resolve(1);
    await flush();
    expect(rp.status).toBe("none");
    expect(rp.value).toBeUndefined();
  });
});

describe("using — reactivePromise is Disposable", () => {
  it("`using` aborts an in-flight reactivePromise at the end of the block", () => {
    let abortSignal: AbortSignal | undefined;

    {
      using _user = reactivePromise(async (signal) => {
        abortSignal = signal;
        return new Promise<never>(() => {});
      });
    }

    expect(abortSignal?.aborted).toBe(true);
  });

  it("leaving a scope early aborts a sibling request still in flight (README example)", async () => {
    let postsSignal: AbortSignal | undefined;

    async function loadProfile() {
      using user = reactivePromise(async () => {
        throw new Error("user failed");
      });
      using posts = reactivePromise(async (signal) => {
        postsSignal = signal;
        return new Promise<never>(() => {});
      });
      return { user: await user.promise, posts: await posts.promise };
    }

    await expect(loadProfile()).rejects.toThrow("user failed");
    expect(postsSignal?.aborted).toBe(true);
  });
});

describe("reactivePromise — reactive bindings", () => {
  it("an effect tracking isPending fires on resolve", async () => {
    const rp = reactivePromise(async () => 42);
    const history: Array<boolean> = [];
    effect(() => {
      history.push(rp.isPending);
    });

    expect(history).toEqual([true]);
    await rp.promise;
    expect(history.at(-1)).toBe(false);
  });

  it("an effect tracking value fires once the value is available", async () => {
    const rp = reactivePromise(async () => "hello");
    const history: Array<unknown> = [];
    effect(() => {
      history.push(rp.value);
    });

    expect(history).toEqual([undefined]);
    await rp.promise;
    expect(history.at(-1)).toBe("hello");
  });

  it("an effect never sees status disagree with value and error", async () => {
    const trigger = signal(0);
    const rp = reactivePromise(async () => {
      if (trigger() === 1) throw new Error("no");
      return trigger();
    });
    const seen: Array<[string, unknown, unknown]> = [];
    effect(() => {
      seen.push([rp.status, rp.value, rp.error === undefined ? undefined : "error"]);
    });
    await rp.promise;
    trigger(1);
    await vi.waitFor(() => expect(rp.error).toBeDefined());
    trigger(2);
    await vi.waitFor(() => expect(rp.value).toBe(2));
    expect(seen).toEqual([
      ["none", undefined, undefined],
      ["success", 0, undefined],
      ["error", 0, "error"],
      ["success", 2, undefined],
    ]);
  });
});

describe("reactivePromise — stale rejection", () => {
  it("ignores rejection from a run whose AbortSignal is already aborted", async () => {
    const trigger = signal(0);
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const rp = reactivePromise<string>(async (abortSignal) => {
      trigger();
      return new Promise<string>((_resolve, reject) => {
        abortSignal.addEventListener("abort", () => {
          reject(new Error("aborted-by-rerun"));
        });
      });
    });

    trigger(1);
    await flush();

    expect(rp.status).toBe("none");
    expect(rp.error).toBeUndefined();

    errSpy.mockRestore();
  });
});
