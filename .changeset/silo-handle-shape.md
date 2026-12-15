---
"@supergrain/husk": major
"@supergrain/queries": major
---

**`reactivePromise` and `createQuery` use the same fields as a silo handle.**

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
