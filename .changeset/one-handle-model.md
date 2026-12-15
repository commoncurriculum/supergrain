---
"@supergrain/kernel": minor
"@supergrain/silo": major
"@supergrain/husk": major
"@supergrain/queries": major
"@supergrain/devtools": major
---

**Every async handle now has the same shape: `status`, `value`, `error` and `isPending`.**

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
