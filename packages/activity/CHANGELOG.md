# @supergrain/activity

## 2.0.0

### Major Changes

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

### Patch Changes

- Updated dependencies [53ad508]
- Updated dependencies [53ad508]
  - @supergrain/kernel@8.0.0

## 1.0.8

### Patch Changes

- @supergrain/kernel@7.7.0

## 1.0.7

### Patch Changes

- Updated dependencies [e69bca8]
  - @supergrain/kernel@7.6.2

## 1.0.6

### Patch Changes

- @supergrain/kernel@7.6.1

## 1.0.5

### Patch Changes

- Updated dependencies [d62170d]
- Updated dependencies [c7bc342]
- Updated dependencies [c7bc342]
- Updated dependencies [c7bc342]
  - @supergrain/kernel@7.6.0

## 1.0.4

### Patch Changes

- Updated dependencies [cace4d3]
  - @supergrain/kernel@7.5.0

## 1.0.3

### Patch Changes

- Updated dependencies [59b21c7]
- Updated dependencies [59b21c7]
  - @supergrain/kernel@7.4.0

## 1.0.2

### Patch Changes

- @supergrain/kernel@7.3.1

## 1.0.1

### Patch Changes

- Updated dependencies [22c5b7c]
  - @supergrain/kernel@7.3.0

## 1.0.0

### Major Changes

- 0bace93: Add `@supergrain/activity`: user-activity / presence tracking as a verified
  XState state chart (`active` / `idle` / `hidden`). The chart is fully wrapped,
  with two orthogonal surfaces over the same transitions:
  `ActivityTracker.state`, a reactive `@supergrain/kernel` object (`status`)
  read inside `effect` / `computed`; and `ActivityTracker.on(toState, cb)`,
  which delivers each transition as a one-shot event keyed by destination state,
  carrying `fromState`, `toState`, `at`, and `durationMs` (how long the prior
  state lasted) — for fire-and-forget consumers like analytics. Plus
  `currentDurationMs()` for how long the current state has lasted so far, and
  `attachDOM()` to feed it from the browser.

### Patch Changes

- Updated dependencies [9dffca6]
  - @supergrain/kernel@7.2.0
