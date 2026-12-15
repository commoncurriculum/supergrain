# @supergrain/devtools

## 8.0.0

### Major Changes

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

### Patch Changes

- Updated dependencies [53ad508]
- Updated dependencies [53ad508]
  - @supergrain/kernel@8.0.0
  - @supergrain/silo@8.0.0

## 7.7.0

### Patch Changes

- Updated dependencies [d7a0c0c]
- Updated dependencies [9716aab]
- Updated dependencies [b26c1ac]
  - @supergrain/silo@7.7.0
  - @supergrain/kernel@7.7.0

## 7.6.2

### Patch Changes

- Updated dependencies [e69bca8]
  - @supergrain/kernel@7.6.2
  - @supergrain/silo@7.6.2

## 7.6.1

### Patch Changes

- Updated dependencies [eae854d]
  - @supergrain/silo@7.6.1
  - @supergrain/kernel@7.6.1

## 7.6.0

### Patch Changes

- Updated dependencies [d62170d]
- Updated dependencies [c7bc342]
- Updated dependencies [c7bc342]
- Updated dependencies [c7bc342]
- Updated dependencies [7a78020]
- Updated dependencies [c7bc342]
  - @supergrain/kernel@7.6.0
  - @supergrain/silo@7.6.0

## 7.5.0

### Patch Changes

- Updated dependencies [cace4d3]
  - @supergrain/kernel@7.5.0
  - @supergrain/silo@7.5.0

## 7.4.0

### Patch Changes

- Updated dependencies [59b21c7]
- Updated dependencies [59b21c7]
  - @supergrain/kernel@7.4.0
  - @supergrain/silo@7.4.0

## 7.3.1

### Patch Changes

- @supergrain/kernel@7.3.1
- @supergrain/silo@7.3.1

## 7.3.0

### Patch Changes

- Updated dependencies [22c5b7c]
  - @supergrain/kernel@7.3.0
  - @supergrain/silo@7.3.0

## 7.2.0

### Patch Changes

- Updated dependencies [9dffca6]
- Updated dependencies [9dffca6]
  - @supergrain/kernel@7.2.0
  - @supergrain/silo@7.2.0

## 7.1.0

### Patch Changes

- @supergrain/kernel@7.1.0
- @supergrain/silo@7.1.0

## 7.0.1

### Patch Changes

- @supergrain/kernel@7.0.1
- @supergrain/silo@7.0.1

## 7.0.0

### Patch Changes

- @supergrain/kernel@7.0.0
- @supergrain/silo@7.0.0

## 6.3.0

### Minor Changes

- c959d10: Add `@supergrain/devtools`: a floating panel for inspecting a silo `DocumentStore`, modeled on the TanStack Query devtools.

  - `@supergrain/devtools/react` exports `<SupergrainDevtools store={store} />` — a corner toggle that opens a master/detail inspector over the store's cached documents and query results: live status badges, a metadata grid, and a collapsible value explorer. Tabs, counts, and the open detail update reactively as fetches settle and documents change, and inspecting never calls `find`, so opening it can't trigger a fetch.
  - `@supergrain/devtools` (framework-agnostic core) exports `snapshotSilo()` and `serialize()` for building custom inspectors.
  - `@supergrain/silo` now exposes a non-enumerable devtools bridge under `@supergrain/silo/devtools` (`getSiloDevtools`, `SILO_DEVTOOLS`) so tooling can read and subscribe to a store's internal state. Purely observational — no change to the public store surface.

### Patch Changes

- Updated dependencies [c959d10]
  - @supergrain/silo@6.3.0
  - @supergrain/kernel@6.3.0
