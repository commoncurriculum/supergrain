# @supergrain/husk

## 8.0.0

### Major Changes

- 53ad508: **`reactiveTask` runs an Effect, with a typed `error` and real cancellation.**

  `reactiveTask` and `useReactiveTask` now take a function that returns an [Effect](https://effect.website) instead of a Promise. Because the Effect's error type is known, `task.error` is typed. A new run interrupts the one in flight, and so do `dispose` and unmount.

  ```tsx
  // before
  const save = useReactiveTask(async (d: Draft) => {
    const res = await fetch("/drafts", {
      method: "POST",
      body: JSON.stringify(d),
    });
    return res.json() as Promise<Draft>;
  });

  // after: api.saveDraft returns Effect<Draft, SaveError>
  const save = useReactiveTask((d: Draft) => api.saveDraft(d));

  const exit = await save.run(draft); // Exit<Draft, SaveError>; run() never rejects
  if (save.status === "error") save.error; // SaveError
  ```

  What changes for you:

  - Pass a function that returns an Effect. `effect` is now a peer dependency.
  - The task has the shared handle fields: `status` (`"none" | "success" | "error"`), `value`, a typed `error` and `isPending`. A failed re-run keeps the last `value`.
  - `run()` resolves with the run's `Exit`.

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

- 53ad508: **`reactivePromise` and `createQuery` use the same fields as a silo handle.**

  `reactivePromise` / `useReactivePromise` drop `data` and five booleans for the shared handle fields. `createQuery` now returns a silo `DocumentHandle` over `{ results, nextOffset }`, plus `fetchNextPage()` and `refetch()`.

  ```tsx
  // reactivePromise, before
  {
    user.data && <UserCard user={user.data} />;
  }
  if (user.isRejected) showError(user.error);

  // after
  {
    user.status === "success" && <UserCard user={user.value} />;
  }
  if (user.status === "error") showError(user.error);

  // createQuery, before
  query.results;

  // after
  query.value?.results;
  query.value?.nextOffset;
  ```

  What changes for you:

  - `reactivePromise`: `status` (`"none" | "success" | "error"`), `value`, `error`, `isPending` and `promise` replace `data`, `isPending`, `isResolved`, `isRejected`, `isSettled` and `isReady`. `promise` resolves on the first success and is reused across reruns.
  - `createQuery`: read `query.value?.results` instead of `query.results`.

### Patch Changes

- Updated dependencies [53ad508]
- Updated dependencies [53ad508]
  - @supergrain/kernel@8.0.0

## 7.7.0

### Patch Changes

- @supergrain/kernel@7.7.0

## 7.6.2

### Patch Changes

- Updated dependencies [e69bca8]
  - @supergrain/kernel@7.6.2

## 7.6.1

### Patch Changes

- @supergrain/kernel@7.6.1

## 7.6.0

### Patch Changes

- Updated dependencies [d62170d]
- Updated dependencies [c7bc342]
- Updated dependencies [c7bc342]
- Updated dependencies [c7bc342]
  - @supergrain/kernel@7.6.0

## 7.5.0

### Minor Changes

- cace4d3: Kernel reconcile (updates loaded documents in place), and silo remote queries: createRemoteQueryStore, useRemoteQuery, and onRefetch patch | replace.

### Patch Changes

- Updated dependencies [cace4d3]
  - @supergrain/kernel@7.5.0

## 7.4.0

### Minor Changes

- 59b21c7: Disposers now work with `using`. `effect(fn)` returns a `Disposer` — still callable as `stop()`, and also `Disposable`, so `using stop = effect(fn)` stops the effect at the end of the enclosing block. Husk's `resource`, `defineResource` instances, `reactivePromise`, and `reactiveTask` are `Disposable` too: `using` runs the same idempotent teardown as `dispose(x)`. The `Disposer` and `SymbolDisposable` types are exported from `@supergrain/kernel`; they fall back to plain types when your TypeScript `lib` doesn't declare `Symbol.dispose`, and runtimes without `Symbol.dispose` are unaffected.

### Patch Changes

- Updated dependencies [59b21c7]
- Updated dependencies [59b21c7]
  - @supergrain/kernel@7.4.0

## 7.3.1

### Patch Changes

- @supergrain/kernel@7.3.1

## 7.3.0

### Patch Changes

- Updated dependencies [22c5b7c]
  - @supergrain/kernel@7.3.0

## 7.2.0

### Patch Changes

- Updated dependencies [9dffca6]
  - @supergrain/kernel@7.2.0

## 7.1.0

### Patch Changes

- @supergrain/kernel@7.1.0

## 7.0.1

### Patch Changes

- @supergrain/kernel@7.0.1

## 7.0.0

### Patch Changes

- @supergrain/kernel@7.0.0

## 6.3.0

### Patch Changes

- @supergrain/kernel@6.3.0

## 6.2.0

### Patch Changes

- @supergrain/kernel@6.2.0

## 6.1.0

### Patch Changes

- @supergrain/kernel@6.1.0

## 6.0.0

### Patch Changes

- @supergrain/kernel@6.0.0

## 5.1.0

### Patch Changes

- @supergrain/kernel@5.1.0

## 5.0.0

### Minor Changes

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

### Patch Changes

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

- Updated dependencies [82cf6a6]
- Updated dependencies [b61db1b]
- Updated dependencies [d4a918b]
  - @supergrain/kernel@5.0.0
