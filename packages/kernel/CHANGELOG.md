# @supergrain/kernel

## 8.0.0

### Minor Changes

- 53ad508: **One way to tear anything down: `dispose(x)`.**

  `dispose` from `@supergrain/kernel` stops an `effect()`, a husk resource, promise or task, a `createQuery` handle and an `ActivityTracker`. Each of them is also `Disposable`, so `using` works too.

  ```ts
  import { dispose } from "@supergrain/kernel";

  // before
  query.destroy();
  tracker.destroy();

  // after
  dispose(query);
  dispose(tracker);

  // or let the block do it
  using stop = effect(() => console.log(state.count));
  ```

  What changes for you: `createQuery`'s `destroy()` and `ActivityTracker`'s `destroy()` are removed. Call `dispose(query)` and `dispose(tracker)` instead. husk still re-exports `dispose`.

- 53ad508: **Every async handle now has the same shape: `status`, `value`, `error` and `isPending`.**

  silo documents, queries and `together` handles, `@supergrain/queries`, and husk's `reactivePromise` and `reactiveTask` are all a kernel `Handle<T, E>` now. `status` says how the last finished run ended. `isPending` says whether a run is in flight. They are separate, so a refetch no longer hides the data you already have.

  ```tsx
  const doc = useDocument("planbook", id);

  // before
  if (doc.status === "pending") return <Spinner />;
  if (doc.isFetching) showRefreshing();

  // after
  if (doc.status === "none") return <Spinner />; // no run has finished yet
  if (doc.isPending) showRefreshing(); // a run is in flight
  if (doc.status === "error") showError(doc.error, doc.value); // the last good value is kept
  ```

  What changes for you:

  - `"pending"` is now `"none"`, and `isFetching` is now `isPending`.
  - A failed refetch or re-run is now `"error"` and keeps the last good `value`. It used to stay `"success"`.
  - silo's `HandleStatus` type is now kernel's `OutcomeStatus`. husk's `TaskStatus` and `TaskOutcome` types are gone.
  - devtools' `siloActivity` returns `{ pending, errored }`.
  - kernel adds the `Handle<T, E>`, `Outcome<T, E>` and `OutcomeStatus` types (types only, no runtime code).

## 7.7.0

## 7.6.2

### Patch Changes

- e69bca8: Take back the costs 7.6 added to every store, not just to `computedList`.

  - `tracked` keeps one effect per component again, and store reads no longer go through a shared read log. A component's computeds still keep their cached state across re-renders, and a re-render that suspends still follows what the shown render read. A computed the component stopped reading is let go on the next change instead of right away.
  - `computed` is alien-signals' `computed` again, not a wrapper.
  - Writing an index of a store array, or cutting its `length`, copies nothing unless a `computedList` follows that array or something reads it by index.
  - An array a `computedList` follows no longer checks its readers on every write. Its change log holds no more entries than the array holds items, instead of up to 256.
  - `<For>` without `parent` always passes each row its real index. It no longer guesses from `children.length`, which gave `(item, i = 0) => …` an index of 0. A row whose index changes renders again.

## 7.6.1

## 7.6.0

### Minor Changes

- c7bc342: Add `computedList(source, lookups?)`: a chained, filtered, mapped, sorted, windowed view of a reactive list (`.filter`, `.map`, `.groupBy`, `.orderBy`, `.offset`, `.limit`). Each row runs its steps in its own computed, so changing a field reruns the steps for the rows that read it and moves only those rows with a binary search, instead of filtering and sorting every row again. Steps can read other docs from the store to join, or look docs up by key in lists named in `lookups`: `get(key)` for the first doc with a key, `getAll(key)` for all of them (one-to-many). `.groupBy(key)` puts rows that share a key in one group, and the steps after it run once per group; a change moves one row between groups instead of regrouping. Rows with equal sort keys, and unsorted lists, keep source order.

### Patch Changes

- d62170d: Reading an array method through the store (`store.items.push`, `map`, `forEach`, `splice`, ...) no longer makes a new function each time. Each method is now one shared function that finds the array from `this`, so it runs on the array it is called on, the same as a native array method. 100 `push` calls now allocate 24.6 KB instead of 36.7 KB.
- c7bc342: `<For>` shows every change to which items are where, and keeps rows that only moved.

  - With `parent`, replacing an item without changing the array's length (`store.data[1] = next`) now updates the DOM. Before, only an exact two-item swap was handled, and any other same-length change left the DOM stale. Two slots replaced by new items are no longer mistaken for a swap.
  - Without `parent`, rows are keyed by item and given the item directly. When items shift up a slot (one leaves the top of a sorted list), the rows that only moved no longer re-render. A row whose `children` takes the index still re-renders when its index changes.
  - `<For>` follows the array with one signal for in-place replacements instead of one subscription per index.
  - `each` accepts a `ReadonlyArray`, so a `computedList` result can be passed without a cast: `<For each={openTasks()}>`.

- c7bc342: `tracked` components no longer throw away the cached state of the computeds they read each time they re-render. Before, when a component was told to re-render, its effect dropped every subscription, so each computed it read had no subscribers left and was rebuilt from scratch on the next render. Now each render subscribes with a fresh effect, and the previous one is dropped only after that render. A `computedList` read in a `tracked` component now does one row's work per change instead of rechecking every row.

## 7.5.0

### Minor Changes

- cace4d3: Kernel reconcile (updates loaded documents in place), and silo remote queries: createRemoteQueryStore, useRemoteQuery, and onRefetch patch | replace.

## 7.4.0

### Minor Changes

- 59b21c7: Disposers now work with `using`. `effect(fn)` returns a `Disposer` — still callable as `stop()`, and also `Disposable`, so `using stop = effect(fn)` stops the effect at the end of the enclosing block. Husk's `resource`, `defineResource` instances, `reactivePromise`, and `reactiveTask` are `Disposable` too: `using` runs the same idempotent teardown as `dispose(x)`. The `Disposer` and `SymbolDisposable` types are exported from `@supergrain/kernel`; they fall back to plain types when your TypeScript `lib` doesn't declare `Symbol.dispose`, and runtimes without `Symbol.dispose` are unaffected.

### Patch Changes

- 59b21c7: Array mutators (`push`, `pop`, `shift`, `unshift`, `splice`, `sort`, `reverse`, `fill`, `copyWithin`) on reactive arrays now run on the underlying array and notify subscribers once, instead of routing every element read and write through the proxy. `push` is about 3.7x faster with a subscriber, and removing a row in a React list uses about 44% less JS. Whole-array iteration methods (`map`, `forEach`, `filter`, `flatMap`, `reduce`, `reduceRight`) also run on the underlying array with one subscription to the array instead of one per index: a tracked `map` over 1,000 rows is about 2.6x faster. Also fixes a stale read: after `splice` or `pop` shortens an array, a subscriber reading an index past the new end now sees `undefined` instead of the removed element.

## 7.3.1

## 7.3.0

### Minor Changes

- 22c5b7c: Faster list teardown and swap tracking in `@supergrain/kernel/react`.

  **`tracked()` now defers effect teardown past the next paint.** Unlinking an
  effect from the signal graph is bookkeeping with no observable output, so
  running it inside React's unmount commit put O(subscriptions) work between a
  state change and the frame that shows it — unmounting a 1,000-row list tore
  down 1,000 effects before the browser could present the empty table. Disposers
  are now queued and flushed in the first macrotask after the next frame.

  Every queued disposer still runs: the flush is deferred, never skipped, so
  subscriber lists cannot leak. The observable difference is a short window after
  unmount in which a component's effect can still fire; for `tracked()` that means
  a `forceUpdate` on an unmounted component, which React ignores. If you dispose
  effects yourself and need them to stop firing at exactly the unmount commit,
  guard the effect body with your own disposed flag.

  **Parent-mode `For` now uses a single array-level subscription for swaps.** A
  new internal `$ELEMENTS` signal answers "some element was replaced in place" for
  the whole array, replacing one subscription per index in the O(1)-swap effect.
  Rendering 10,000 rows no longer creates 10,000 per-index dependency links for
  swap tracking. Structural changes (push, splice, length, new array) are
  unaffected — they still notify through the version and ownKeys signals. No
  public API change; behavior is identical.

## 7.2.0

### Minor Changes

- 9dffca6: Add `stableComputed(getter)` — a memoized derived array with a **stable
  reference**. It keeps one persistent reactive array and reconciles it in place
  to match the getter's result, so the returned reference never changes across
  recomputes (`use()` / `<For>` / dependency arrays don't churn), reads stay
  fine-grained (only changed slots notify), and it still firewalls (an equal
  re-run doesn't propagate). `computed` is untouched — it remains the plain
  alien-signals export.

## 7.1.0

## 7.0.1

## 7.0.0

## 6.3.0

## 6.2.0

## 6.1.0

## 6.0.0

## 5.1.0

## 5.0.0

### Major Changes

- 82cf6a6: Upgrade the reactive core from `alien-signals` 2.0.7 to 3.2.1.

  **Breaking — `effect` cleanup semantics.** `effect(fn)` (re-exported from `@supergrain/kernel`, and the engine behind `useSignalEffect`) now treats `fn`'s return value as a **cleanup function**: it runs before each re-run and once on dispose, matching React's `useEffect` mental model. A callback that returns a non-function value will throw `"cleanup is not a function"` on its next run — so read signals for subscription with a statement body or `void`:

  ```ts
  effect(() => void store.count); // subscribe-only, no cleanup
  effect(() => {
    const id = setInterval(tick, 1000);
    return () => clearInterval(id); // cleanup
  });
  ```

  `useSignalEffect(fn)` now accepts `fn: () => void | (() => void)` and wires that cleanup to the component lifecycle.

  **Internal rename.** alien-signals renamed `getCurrentSub`/`setCurrentSub` to `getActiveSub`/`setActiveSub`; `@supergrain/kernel/internal` now re-exports the new names. `ReactiveNode` is imported from `alien-signals/system`. No change to the public package-root API (these primitives were never exported from it).

  All reactive semantics (fine-grained tracking, batching, Map/Set notification coalescing) are unchanged — verified across the kernel, mill, husk, and silo test suites.

- b61db1b: Split side-effect primitives into a new package, `@supergrain/husk`.

  ## New package: `@supergrain/husk`

  `@supergrain/husk` is the layer between kernel's reactive core and application-specific data layers. It ships five primitives + their React hooks:

  - **`resource(initial, setup)`** — inline, one-off reactive function with cleanup. Reactive reads in `setup` drive reruns.
  - **`defineResource(initial, setup)`** — returns a reusable `ResourceFactory<Args, T>`. Each factory call produces an independent instance; callers pass an `argsFn` thunk whose reactive reads drive reruns. Setup reads are NOT tracked in the factory form — "what triggers a rerun" lives at the call site.
  - **`dispose(resource)`** — free function; stops a resource permanently. Idempotent, safe on any object.
  - **`reactivePromise(asyncFn)`** — inline async envelope (`data`, `error`, `isPending`, `isResolved`, `isRejected`, `isSettled`, `isReady`, `promise`). Reactive reads in `asyncFn`'s sync prefix drive reruns; previous runs abort via `AbortSignal`. Matches SWR / TanStack Query / Apollo / silo field names.
  - **`reactiveTask(asyncFn)`** — imperative `.run(...)` command. Same envelope as `reactivePromise`, no auto-tracking.
  - **`modifier(fn)` + `useModifier(m, ...args)`** — element-scoped setup/teardown. Args flow through an internal ref so fresh closures per render don't re-register; signal reads inside setup trigger targeted re-attach on the element **without re-rendering the component**.

  Install:

  ```bash
  pnpm add @supergrain/kernel @supergrain/husk
  ```

  ## BREAKING: removed from `@supergrain/kernel`

  The following were moved out of `@supergrain/kernel` and `@supergrain/kernel/react` into `@supergrain/husk` and `@supergrain/husk/react`:

  - `resource`, `defineResource`, `dispose`, `ResourceContext`, `ResourceFactory`
  - `reactivePromise`, `ReactivePromise`
  - `reactiveTask`, `ReactiveTask`
  - `useResource`, `useReactivePromise`, `useReactiveTask`
  - `modifier`, `useModifier`, `Modifier`

  ### Migration

  ```diff
  -import { resource, defineResource, reactivePromise, reactiveTask, dispose } from "@supergrain/kernel";
  +import { resource, defineResource, reactivePromise, reactiveTask, dispose } from "@supergrain/husk";

  -import { useResource, useReactivePromise, useReactiveTask, modifier, useModifier } from "@supergrain/kernel/react";
  +import { useResource, useReactivePromise, useReactiveTask, modifier, useModifier } from "@supergrain/husk/react";
  ```

  Kernel continues to export the reactive core (`createReactive`, `computed`, `effect`, `signal`, `batch`) and state-centric React bindings (`tracked`, `useReactive`, `useComputed`, `useSignalEffect`, `createStoreContext`, `For`).

  ## Why the split

  kernel's tagline is "reactive store for React." `resource` / `reactivePromise` / `reactiveTask` / `modifier` are side-effect primitives built _on top of_ reactivity — different concern, different audience. The ecosystem models these as separate layers (TanStack Query is separate from any state library). Separating lets each package iterate independently and keeps kernel focused on state.

  ## Fix: resources created inside `tracked()` render now propagate correctly

  While splitting, surfaced a correctness bug: resources created inside a `tracked()` component's render body did not re-run on their own reactive reads (setup reads for `resource`, argsFn reads for `defineResource`). Root cause: alien-signals' `effect()` links a new effect as a dep of `activeSub` when one exists, so the resource's effect was becoming nested under tracked's effect instead of standing alone. The resource's effect callback would no longer fire independently on its deps changing.

  Fix: resources now create their effect with `activeSub` reset to `undefined`, so the effect is always top-level regardless of where the resource is instantiated. Module-scope usage was unaffected; anyone using `useResource` / `useReactivePromise` / `useReactiveTask` inside a `tracked()` component with reactive reads in setup/argsFn will see the expected behavior now.

### Minor Changes

- d4a918b: Add reactive Map and Set support.

  `createReactive()` now accepts `Map` and `Set` values (as root state or as nested values). Reads (`get`, `has`, `size`, iteration) are tracked per-key; writes (`set`, `delete`, `add`, `clear`) notify only the affected subscribers.

  `@supergrain/silo` bucket storage is migrated from `Record<string, …>` to `Map` to use the new reactive collection support.

## 4.0.0

### Major Changes

- 6065b78: Remove `startBatch`, `endBatch`, `getCurrentSub`, and `setCurrentSub` from the public `@supergrain/kernel` exports. They mutate global state (a batch-depth counter and the active subscriber slot) and leak unsafely on exception.

  **Migration:**

  Replace `startBatch`/`endBatch` pairs with `batch(fn)`, which wraps the same primitives in a try/finally so the batch depth always unwinds (and rejects async callbacks that would leak):

  ```ts
  // Before
  import { startBatch, endBatch } from "@supergrain/kernel";
  startBatch();
  store.data[0] = "a";
  store.data[1] = "b";
  endBatch();

  // After
  import { batch } from "@supergrain/kernel";
  batch(() => {
    store.data[0] = "a";
    store.data[1] = "b";
  });
  ```

  The raw primitives are still available via the `@supergrain/kernel/internal` subpath for sibling Supergrain packages (`@supergrain/mill`, `@supergrain/kernel/react` itself) that need them. `/internal` is published-but-not-SemVer; third-party consumers should not depend on it.

- 6065b78: First release of `@supergrain/kernel`. The package was previously published as `@supergrain/core`; the React adapter (formerly `@supergrain/react`) is folded into the new `@supergrain/kernel/react` subpath, so `packages/react/` is gone. Same lineage, new name to match the rest of the rename to `kernel` / `silo` / `mill`.

  Also renames the `createStore` primitive to `createReactive` and reshapes the React integration around per-mount construction.

  **Breaking changes:**

  - `@supergrain/kernel`: `createStore(initial)` is renamed to `createReactive(initial)`. Same behavior, clearer vocabulary — the primitive builds a reactive proxy; the word "store" is reserved for the app-wide APIs in `@supergrain/kernel/react` and `@supergrain/silo`.
  - `@supergrain/kernel/react`: `provideStore(store)`, `StoreProvider`, the free-standing `useStore`, and the `StoreRegistry` module-augmentation default singleton are all removed. Replace with `createStoreContext<T>()`, which returns `{ Provider, useStore }` tied to a fresh React Context. Pass your initial state to the Provider via the `initial` prop; the Provider wraps it in `createReactive(...)` exactly once per mount via the `useReactive` hook, so SSR requests, tests, and React trees are isolated by construction. Each factory call mints its own Context — sibling Providers don't collide, and there's no module-level singleton to leak across requests.

  **New:**

  - `@supergrain/kernel/react` ships `useReactive(initial)` for per-component reactive state. Wraps `createReactive` in `useState` so the proxy lives for the component's lifetime; no Provider needed for state scoped to a single component.

  **Migration — package rename:**

  ```ts
  // Before
  import { createStore } from "@supergrain/core";
  import { tracked } from "@supergrain/react";

  // After
  import { createReactive } from "@supergrain/kernel";
  import { tracked } from "@supergrain/kernel/react";
  ```

  **Migration — app-wide store:**

  ```tsx
  // Before
  import { createStore } from "@supergrain/kernel";
  import { provideStore } from "@supergrain/kernel/react";

  const store = createStore<AppState>({ todos: [], selected: null });
  const Store = provideStore(store);

  // <Store.Provider><App /></Store.Provider>
  // const s = Store.useStore();

  // After
  import { createStoreContext } from "@supergrain/kernel/react";

  export const { Provider, useStore } = createStoreContext<AppState>();

  // <Provider initial={{ todos: [], selected: null }}><App /></Provider>
  // const s = useStore();
  ```

  **Migration — per-component state:**

  ```tsx
  import { useReactive } from "@supergrain/kernel/react";

  function Counter() {
    const state = useReactive({ count: 0 });
    return <button onClick={() => state.count++}>{state.count}</button>;
  }
  ```

- 6065b78: Extract MongoDB-style update operators into a new package, `@supergrain/mill`.

  **Breaking change (kernel):**

  `update`, `UpdateOperations`, `LooseUpdateOperations`, and `StrictUpdateOperations` are no longer exported from `@supergrain/kernel`. Install `@supergrain/mill` and import them from there.

  **Migration:**

  ```ts
  // Before
  import { createReactive, update } from "@supergrain/kernel";

  // After
  import { createReactive } from "@supergrain/kernel";
  import { update } from "@supergrain/mill";
  ```

  **Why:** Update operators are convenience sugar built on top of the proxy primitive. Splitting them out keeps `@supergrain/kernel` focused on the reactive primitive and lets apps that only use direct mutation skip the extra bytes.

## 2.0.1

### Patch Changes

- 2b2e786: Optimize benchmark performance (-6% weighted across all 9 Krause benchmarks)
  - **tracked()**: Remove useRef hook, store effect state on dispatch function. Reduces per-component hook count from 3 to 2.
  - **For component**: Cache React elements by raw object identity in the parent path. Unchanged items hit React's `prevElement === nextElement` fast path, skipping memo comparison.
  - **For component**: Replace `useLayoutEffect` with `useIsomorphicLayoutEffect` for SSR safety. Remove `CachedForItem` in favor of direct children calls in the parent path.
  - **Core**: Add `getNodesIfExist()` fast path for hot loops. Add early primitive return in `wrap()`.
  - **Profiler**: Remove unused `effectFires` counter and `profiledEffect` wrapper. Export `effect` directly from alien-signals.

## 2.0.0

### Major Changes

- ae766bd: ### Breaking Changes

  - **`createStore` returns the store directly** — `createStore(initial)` now returns the reactive proxy instead of a `[store, update]` tuple. Change `const [store] = createStore(...)` to `const store = createStore(...)`.
  - **`update` is a standalone function** — Import `update` from `@supergrain/kernel` and pass the store as the first argument: `update(store, { $set: { count: 5 } })`.
  - **Removed `SetStoreFunction` and `StrictSetStoreFunction` types** — These typed the bound update function which no longer exists.

  ### New Features

  - **`provideStore(store)`** — Wraps a store with React context plumbing. Returns `{ Provider, useStore }` for injecting a store into the component tree. The proxy identity is stable so the context value never triggers re-renders.
  - **`useComputed(() => expr, deps?)`** — Derived value hook that acts as a firewall. Re-evaluates when upstream signals change, but only triggers a re-render when the result changes. Enables O(2) row selection without per-row flags.
  - **`useSignalEffect(() => sideEffect)`** — Signal-tracked side effect tied to component lifecycle. Re-runs when tracked signals change, cleans up on unmount. Does not cause re-renders.

  ### Performance

  - **Standalone `update` batches automatically** — Operations are wrapped in `startBatch/endBatch` so effects fire once per call.

## 1.3.0

### Minor Changes

- e931b84: ### Performance

  - **O(1) row selection** — Moved `isSelected` from a computed comparison (`selected === item.id`) to a boolean property signal on each row item. Select now flips two booleans instead of re-evaluating every row, eliminating the O(n) scan.
  - **Skip signal reads without active subscriber** — When no tracking context exists (`getCurrentSub()` is null), property reads short-circuit past signal creation and return the raw value directly. Zero-cost reads outside reactive contexts.
  - **flushSync for select** — Wrapped the select handler in `flushSync` for synchronous DOM commits, matching Krause benchmark measurement.

  ### New Features

  - **Signal profiler** — New opt-in profiler for diagnosing signal behavior. Tracks reads, writes, skipped reads, and effect runs. Zero cost when disabled. New exports: `enableProfiling`, `disableProfiling`, `getProfile`, `resetProfiler`.

  ### Breaking Changes

  - **Typed/schema API removed** — Deleted `createModelView`, `SchemaLike`, `attachViewNodes`, and the `createStore(state, schema)` overload. The typed layer and all associated benchmarks/tests have been removed.

## 1.2.0

### Minor Changes

- adafe77: O(1) keyed swap and fine-grained list rendering

  ### `@supergrain/kernel`

  - **Skip version bump on array element replacement** — when setting an existing array index without changing length, the version signal no longer fires. Per-index signals already notify element subscribers. This prevents parent components from re-rendering on swap.

  ### `@supergrain/kernel/react`

  - **O(1) keyed swap via `parent` prop on `<For>`** — pass a ref to the container element to enable direct DOM moves on swap. An alien-signals effect detects element swaps and calls `insertBefore` to move DOM nodes directly, bypassing React's O(n) reconciliation entirely. Swap script time: **0.3ms actual** (was ~8ms). Total swap time: **~13ms actual** (was ~45ms).

  - **ForItem architecture with item caching** — each list element is rendered through an internal `ForItem` tracked component. When `parent` is provided, `ForItem` caches its item in a ref so property-change re-renders (e.g., label updates) use the correct item even after a DOM move.

  - **Fine-grained property updates** — changing `item.label` only re-renders the affected row. `<For>` does not re-render. Other rows are untouched.

  - **Batched benchmark operations** — `swapRows`, `update`, and `clear` wrapped in `startBatch`/`endBatch` for atomic multi-mutation updates.

  ### Usage

  ```tsx
  // O(1) swap — pass parent ref
  const tbodyRef = useRef<HTMLTableSectionElement>(null)
  <tbody ref={tbodyRef}>
    <For each={store.data} parent={tbodyRef}>
      {(item) => <Row key={item.id} item={item} />}
    </For>
  </tbody>

  // Standard — no ref needed, O(n) React reconciliation on swap
  <For each={store.data}>
    {(item) => <Row key={item.id} item={item} />}
  </For>
  ```

  ### Documentation

  - Added "Synchronous Writes and Batching" section to README

## 1.1.0

### Minor Changes

- 20a6f46: Fine-grained array swap and optimized list rendering

  ### `@supergrain/kernel`

  - **Skip version bump on array element replacement** — when setting an existing array index without changing the array length, the version signal no longer fires. Per-index signals already notify element-specific subscribers, so the version bump was redundantly triggering parent component re-renders on operations like swap.

  ### `@supergrain/kernel/react`

  - **Rewrite `<For>` with internal `ForItem` slots** — `For` now subscribes only to structural changes (ownKeys: add, remove, splice). Each element is rendered through an internal `ForItem` tracked component that subscribes to its own per-index signal. On a swap, only the 2 affected `ForItem`s re-render instead of the entire list.

  ### Performance

  Swap rows benchmark improved from 177.7ms to 48.0ms (3.7x faster). Script time dropped from 31ms to 2.3ms (13x faster).

## 1.0.4

### Patch Changes

- 4bbe1d6: Fix For component missing re-renders on in-place array mutations (sort, reverse, fill, copyWithin)

## 1.0.3

### Patch Changes

- Fix missed re-renders from array mutation methods

  Wrap array mutation methods (push, pop, shift, unshift, splice, sort, reverse, fill, copyWithin) in startBatch()/endBatch() so all internal proxy set/delete operations are batched into a single notification. Previously, multi-element operations like `push(a, b, c)` or `splice()` would fire effects once per internal operation instead of once for the entire mutation.

## 1.0.2

### Patch Changes

- 73daaff: Include README in published packages (replace symlinks with copies)

## 1.0.1

### Patch Changes

- 535cb00: Add README to published packages

## 1.0.0

### Major Changes

- 61abd45: ## 1.0.0 — First Stable Release

  Supergrain is the fastest, most ergonomic reactive store for React. Mutate plain objects directly — only components that read the changed property re-render.

  ### Highlights

  **Plain-object reactivity** — No actions, reducers, selectors, or providers. Create a store and mutate it like any JavaScript object:

  ```ts
  const [store] = createStore({ count: 0 });
  store.count = 1; // only components reading count re-render
  ```

  **Automatic render scoping** — `tracked()` subscribes a component only to the properties it reads. A parent updating `store.selected` won't re-render a child that only reads `item.label`.

  **Optimized list rendering** — The `<For>` component tracks which array items actually changed:

  ```ts
  store.todos[500].completed = true; // only row 500 re-renders, not the other 999
  ```

  **Full TypeScript inference** — Store shapes, update operators, and dot-notation paths are all inferred from usage.

  **Synchronous state** — Changes apply immediately. No batching queues, no tick delays.

  **Update operators** — Optional structured mutations for batch operations that go beyond simple property assignment:

  ```ts
  const [store, update] = createStore({ tags: ["react", "signals", "react"] });
  update({ $addToSet: { tags: "new-tag" }, $pull: { tags: "react" } });
  ```

  Nine operators (`$set`, `$unset`, `$inc`, `$push`, `$pull`, `$addToSet`, `$min`, `$max`, `$rename`) — all type-safe with dot-notation path inference. Inspired by MongoDB's update operators.

  ### Packages

  - **@supergrain/kernel** — `createStore`, `unwrap`, `update`, and signal primitives from [alien-signals](https://github.com/johnsoncodehk/signals) (`signal`, `computed`, `effect`, `startBatch`, `endBatch`)
  - **@supergrain/kernel/react** — `tracked()` for per-component reactivity, `<For>` for optimized lists, re-exports everything from core. Requires React 18.2+ or 19.x.
  - **@supergrain/store** — Document-oriented store for app-level state: look up records by model and ID, with built-in fetch handling and reactive loading/error states.

  ### Install

  ```
  pnpm add @supergrain/kernel/react
  ```

## 0.1.0

### Minor Changes

- f9d5e75: Initial
