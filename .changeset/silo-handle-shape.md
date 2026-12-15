---
"@supergrain/husk": major
"@supergrain/queries": major
---

`reactivePromise` / `useReactivePromise` and `createQuery` take a silo handle's fields and lifecycle. `reactivePromise`: `status` (`"none" | "success" | "error"`), `value`, `error`, `isPending` and `promise` replace `data`, `isPending`, `isResolved`, `isRejected`, `isSettled` and `isReady`; `promise` is the first success, reused across reruns. `createQuery` returns a silo `DocumentHandle` over `{ results, nextOffset }` plus `fetchNextPage()` / `refetch()`: read `query.value?.results` instead of `query.results`.
