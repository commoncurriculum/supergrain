import fc from "fast-check";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

import { createReactive, reconcile, unwrap } from "../../src";
import { catchUp, followArray, logEnd, type ArrayLog } from "../../src/array-log";

interface Item {
  id: number;
}

const item = (id: number): Item => ({ id });
const ids = (count: number): number[] => Array.from({ length: count }, (_, i) => i + 1);

/** A full garbage collection, so weak references to unreachable objects clear. */
async function collectGarbage(): Promise<void> {
  // WeakRefs created in this turn stay alive until it ends.
  await new Promise((resolve) => setTimeout(resolve, 0));
  setFlagsFromString("--expose-gc");
  (runInNewContext("gc") as () => void)();
}

/**
 * Replay the log from `from` onto `start`. Returns `undefined` when the log
 * can't describe the changes (a hole, or a reader that fell behind), which is
 * when a reader walks the array instead.
 */
function replay(log: ArrayLog, from: number, start: ReadonlyArray<unknown>): unknown[] | undefined {
  if (from < log.base) return undefined;
  const result = [...start];
  for (const splice of log.entries.slice(from - log.base)) {
    if (splice === null) return undefined;
    result.splice(splice.index, splice.removed.length, ...splice.added);
  }
  return result.map((value) => unwrap(value));
}

/** The same items, by identity, in the same order. */
function expectSameItems(actual: unknown[] | undefined, items: Item[]): void {
  const raw = unwrap(items);
  expect(actual).toHaveLength(raw.length);
  actual!.forEach((value, i) => expect(value).toBe(unwrap(raw[i])));
}

function follow(items: Item[]) {
  const raw = unwrap(items);
  // The reader stays at the start, so the log keeps every entry for it.
  const reader = { position: -1 };
  const log = followArray(raw, reader);
  reader.position = logEnd(log);
  const start = [...raw];
  return { log, replayed: () => replay(log, reader.position, start) };
}

describe("array log", () => {
  it("records nothing for arrays no reader asked about", () => {
    const store = createReactive({ items: [item(1)] });
    store.items.push(item(2));
    const log = followArray(unwrap(store.items), { position: -1 });
    expect(log.entries).toEqual([]);
  });

  it("records each mutator as the smallest splice", () => {
    const store = createReactive({ items: ids(20).map(item) });
    const { log, replayed } = follow(store.items);

    store.items.splice(1, 1);
    expect(log.entries.at(-1)).toMatchObject({ index: 1, removed: [{ id: 2 }], added: [] });
    store.items.push(item(5), item(6));
    store.items.pop();
    store.items.shift();
    store.items.unshift(item(7));
    store.items.reverse();
    store.items.sort((a, b) => a.id - b.id);
    store.items.copyWithin(0, 2);
    store.items.fill(item(8), 3);
    // Leading and trailing items that stay are left out of the splice.
    store.items.splice(0, 3, store.items[0]!, item(11), store.items[2]!);
    expect(log.entries.at(-1)).toMatchObject({ index: 1, removed: [{}], added: [{ id: 11 }] });
    expectSameItems(replayed(), store.items);
  });

  it("records index writes, appends and truncations", () => {
    const store = createReactive({ items: ids(6).map(item) });
    const { log, replayed } = follow(store.items);

    store.items[1] = item(9);
    store.items[6] = item(10);
    store.items[0] = store.items[0]!; // the same item: nothing to record
    store.items.length = 7; // the same length: nothing to record
    store.items.length = 5;
    expect(log.entries).toHaveLength(3);
    expectSameItems(replayed(), store.items);
  });

  it("ignores writes to properties that aren't indices", () => {
    const store = createReactive({ items: [item(1)] });
    const { log } = follow(store.items);
    const items = store.items as unknown as Record<PropertyKey, unknown>;
    items[Symbol.for("tag")] = 1;
    items["label"] = "a";
    items["01"] = "b";
    expect(log.entries).toEqual([]);
  });

  it("follows reconcile", () => {
    const store = createReactive({ items: [1, 2, 3, 4].map(item) });
    const { replayed } = follow(store.items);
    reconcile(store.items, [4, 2, 5].map(item));
    expectSameItems(replayed(), store.items);
  });

  it("gives up on holes and on growing `length`", () => {
    for (const makeHole of [
      (items: Item[]) => delete items[1],
      (items: Item[]) => (items.length = 5),
      (items: Item[]) => (items[6] = item(6)),
    ]) {
      const store = createReactive({ items: [1, 2, 3].map(item) });
      const { replayed } = follow(store.items);
      makeHole(store.items);
      expect(replayed()).toBeUndefined();
    }
  });

  it("gives up on a write into a hole", () => {
    const sparse: Item[] = [item(1), item(2), item(3)];
    delete sparse[1];
    const store = createReactive({ items: sparse });
    const { replayed } = follow(store.items);
    store.items[1] = item(4);
    expect(replayed()).toBeUndefined();
  });

  it("drops the entries every reader has seen when one catches up", () => {
    const store = createReactive({ items: [item(0)] });
    const raw = unwrap(store.items);
    const reader = { position: -1 };
    const log = followArray(raw, reader);
    for (let i = 1; i <= 5; i++) {
      catchUp(raw, log, reader);
      store.items.push(item(i));
      // Only the push the reader hasn't read yet is kept.
      expect(log.entries).toHaveLength(1);
    }
  });

  it("lets go of removed items once every reader has caught up", () => {
    const store = createReactive({ items: [item(0), item(1)] });
    const raw = unwrap(store.items);
    const first = { position: -1 };
    const second = { position: -1 };
    const log = followArray(raw, first);
    followArray(raw, second);
    first.position = logEnd(log);
    second.position = logEnd(log);
    store.items.pop();
    expect(log.entries).toHaveLength(1);
    // One reader is still behind: the entry stays.
    catchUp(raw, log, first);
    expect(log.entries).toHaveLength(1);
    catchUp(raw, log, second);
    expect(log.entries).toEqual([]);
    expect(first.position).toBe(logEnd(log));
    // A reader that will walk needs nothing either.
    store.items.push(item(2));
    second.position = -1;
    catchUp(raw, log, first);
    expect(log.entries).toEqual([]);
  });

  it("is dropped once its last reader is gone", async () => {
    const store = createReactive({ items: [item(0)] });
    let reader: { position: number } | undefined = { position: 0 };
    const log = followArray(unwrap(store.items), reader);
    store.items.push(item(1));
    expect(log.entries).toHaveLength(1);
    reader = undefined;
    await collectGarbage();
    // The log empties once it holds more entries than items, and lets go of
    // collected readers then.
    store.items.splice(0, 2);
    expect(log.entries).toEqual([]);
    expect(followArray(unwrap(store.items), { position: 0 })).not.toBe(log);
  });

  it("holds no more entries than the array holds items, so a reader that far behind walks", () => {
    const store = createReactive({ items: ids(4).map(item) });
    const { log, replayed } = follow(store.items);
    for (let i = 0; i < 4; i++) store.items.reverse();
    expect(log.entries).toHaveLength(4);
    expect(replayed()).toBeDefined();
    store.items.reverse();
    expect(log.entries).toEqual([]);
    expect(log.base).toBe(5);
    expect(replayed()).toBeUndefined();
  });

  it("replays to the array after any sequence of writes", () => {
    const op = fc.oneof(
      fc.record({ type: fc.constant("push" as const), id: fc.nat(20) }),
      fc.record({ type: fc.constant("pop" as const) }),
      fc.record({ type: fc.constant("shift" as const) }),
      fc.record({ type: fc.constant("unshift" as const), id: fc.nat(20) }),
      fc.record({
        type: fc.constant("splice" as const),
        at: fc.integer({ min: -3, max: 8 }),
        count: fc.nat(3),
        ids: fc.array(fc.nat(20), { maxLength: 3 }),
      }),
      fc.record({ type: fc.constant("set" as const), at: fc.nat(8), id: fc.nat(20) }),
      fc.record({ type: fc.constant("truncate" as const), to: fc.nat(8) }),
      fc.record({ type: fc.constant("reverse" as const) }),
      fc.record({ type: fc.constant("sort" as const) }),
      fc.record({ type: fc.constant("reconcile" as const), ids: fc.array(fc.nat(10)) }),
    );
    fc.assert(
      fc.property(fc.array(fc.nat(20), { maxLength: 8 }), fc.array(op), (initial, ops) => {
        // A shared pool, so the same item can be moved, removed and come back.
        const pool = Array.from({ length: 21 }, (_, id) => item(id));
        const store = createReactive({ items: initial.map((id) => pool[id]!) });
        const { replayed } = follow(store.items);
        for (const step of ops) {
          const items = store.items;
          if (step.type === "push") items.push(pool[step.id]!);
          else if (step.type === "pop") items.pop();
          else if (step.type === "shift") items.shift();
          else if (step.type === "unshift") items.unshift(pool[step.id]!);
          else if (step.type === "splice")
            items.splice(step.at, step.count, ...step.ids.map((id) => pool[id]!));
          else if (step.type === "set") {
            if (step.at <= items.length) items[step.at] = pool[step.id]!;
          } else if (step.type === "truncate") {
            if (step.to <= items.length) items.length = step.to;
          } else if (step.type === "reverse") items.reverse();
          else if (step.type === "sort") items.sort((a, b) => a.id - b.id);
          else reconcile(store.items, step.ids.map(item));
          const result = replayed();
          if (result !== undefined) expectSameItems(result, store.items);
        }
      }),
    );
  });
});
