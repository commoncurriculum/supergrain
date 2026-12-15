---
"@supergrain/kernel": minor
"@supergrain/husk": major
"@supergrain/queries": major
"@supergrain/activity": major
---

**One way to tear anything down: `dispose(x)`.**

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
