/**
 * A record of how a store array changed, for readers that want the changes
 * rather than the whole array. A query whose source is a store array reads
 * the splices since its last read instead of walking every item.
 *
 * Nothing is recorded for an array until a reader follows it, so arrays no
 * query reads pay nothing. The log holds no more entries than the array holds
 * items. A reader that falls behind it, or meets a change the log can't
 * describe as a splice (a hole, a jump in `length`), walks the array instead.
 * Once every reader is gone (garbage collected), the log is dropped and the
 * array's writes stop paying for it.
 *
 * Entries hold raw values, as the array's target does.
 */

import { unwrap } from "./core";

/** Items removed at `index`, then items added there. */
export interface Splice {
  readonly index: number;
  readonly removed: ReadonlyArray<unknown>;
  readonly added: ReadonlyArray<unknown>;
}

export interface ArrayLog {
  /** The position of `entries[0]`. Positions only grow. */
  base: number;
  /** Recent splices, oldest first. `null` marks a change that wasn't a splice. */
  readonly entries: Array<Splice | null>;
  /** Held weakly: a reader no one holds any more stops keeping the log. */
  readonly readers: Array<WeakRef<LogReader>>;
}

/** A reader's place in an array's log. */
export interface LogReader {
  /** It has seen every change before this position, or -1 if it will walk the array next. */
  position: number;
}

const logs = new WeakMap<object, ArrayLog>();

/** Whether a reader follows `target`'s log, so its writes must be recorded. */
export function isLogged(target: ReadonlyArray<unknown>): boolean {
  return logs.has(target);
}

/**
 * Start logging `target` for `reader`, if it wasn't already, and return its
 * log. Call once per reader: the log keeps a weak reference to it.
 */
export function followArray(target: ReadonlyArray<unknown>, reader: LogReader): ArrayLog {
  let log = logs.get(target);
  if (log === undefined) {
    log = { base: 0, entries: [], readers: [] };
    logs.set(target, log);
  }
  log.readers.push(new WeakRef(reader));
  return log;
}

/** Where the log ends: a reader at this position has seen every change. */
export function logEnd(log: ArrayLog): number {
  return log.base + log.entries.length;
}

/**
 * Mark `reader` as having seen every change to `target`, and drop the
 * entries every live reader has seen, so the log doesn't hold removed items
 * no one needs.
 */
export function catchUp(target: ReadonlyArray<unknown>, log: ArrayLog, reader: LogReader): void {
  const end = logEnd(log);
  reader.position = end;
  if (log.entries.length === 0) return;
  // `reader` is one of the log's live readers, now at `end`: the oldest is at most `end`.
  const seen = oldestNeeded(target, log)! - log.base;
  if (seen > 0) {
    log.entries.splice(0, seen);
    log.base += seen;
  }
}

/**
 * The oldest position a live reader still needs, or `undefined` if none
 * needs any. Forgets readers that are gone, and drops the log with the last.
 */
function oldestNeeded(target: object, log: ArrayLog): number | undefined {
  let oldest = Infinity;
  for (let i = log.readers.length - 1; i >= 0; i--) {
    const reader = log.readers[i]!.deref();
    if (reader === undefined) log.readers.splice(i, 1);
    else if (reader.position >= 0) oldest = Math.min(oldest, reader.position);
  }
  if (log.readers.length === 0) logs.delete(target);
  return oldest === Infinity ? undefined : oldest;
}

function same(a: unknown, b: unknown): boolean {
  return unwrap(a) === unwrap(b);
}

/**
 * Add `entry`. Once the log holds more entries than `target` holds items,
 * replaying it would cost more than a walk, so it empties and every reader
 * behind walks instead. Readers are checked only then, not on every write.
 */
function record(target: ReadonlyArray<unknown>, log: ArrayLog, entry: Splice | null): void {
  log.entries.push(entry);
  if (log.entries.length > target.length) {
    log.base += log.entries.length;
    log.entries.length = 0;
    oldestNeeded(target, log);
  }
}

/**
 * Record a change to `target`: at `from`, the old items `before` (holes
 * kept) gave way to new ones, and the items after them moved by the change
 * in length. Called by the kernel for every array write;
 * does nothing unless a live reader of `target`'s log needs the entry.
 *
 * Leading and trailing items that are the same before and after are left
 * out, so a `splice` that removes one item records just that item, not the
 * tail behind it. A change that makes or fills a hole is recorded as `null`.
 */
export function logMutation(
  target: ReadonlyArray<unknown>,
  from: number,
  before: ReadonlyArray<unknown>,
  oldLength: number,
): void {
  const log = logs.get(target);
  if (log === undefined) return;
  // Past `before`, the items didn't change, only moved by the change in length.
  let start = 0;
  let removedEnd = before.length;
  let addedEnd = before.length + target.length - oldLength;
  while (start < removedEnd && start < addedEnd && same(before[start], target[from + start])) {
    start++;
  }
  while (
    removedEnd > start &&
    addedEnd > start &&
    same(before[removedEnd - 1], target[from + addedEnd - 1])
  ) {
    removedEnd--;
    addedEnd--;
  }
  if (start === removedEnd && start === addedEnd) return;
  for (let i = start; i < removedEnd; i++) if (!(i in before)) return record(target, log, null);
  for (let i = start; i < addedEnd; i++)
    if (!(from + i in target)) return record(target, log, null);
  record(target, log, {
    index: from + start,
    removed: before.slice(start, removedEnd),
    added: target.slice(from + start, from + addedEnd),
  });
}
