---
"@supergrain/kernel": major
"@supergrain/husk": major
"@supergrain/queries": major
"@supergrain/activity": major
---

One teardown for everything: `dispose(x)` from `@supergrain/kernel` stops an `effect()` stop function, a husk resource, promise or task, a `createQuery` handle and an `ActivityTracker`, and each of them is `Disposable`, so `using` works too. `createQuery`'s `destroy()` and `ActivityTracker`'s `destroy()` are removed: call `dispose(query)` / `dispose(tracker)`. husk still re-exports `dispose`.
