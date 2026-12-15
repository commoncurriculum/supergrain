---
"@supergrain/husk": major
---

**`reactiveTask` runs an Effect, with a typed `error` and real cancellation.**

`reactiveTask` and `useReactiveTask` now take a function that returns an [Effect](https://effect.website) instead of a Promise. Because the Effect's error type is known, `task.error` is typed. A new run interrupts the one in flight, and so do `dispose` and unmount.

```tsx
// before
const save = useReactiveTask(async (d: Draft) => {
  const res = await fetch("/drafts", { method: "POST", body: JSON.stringify(d) });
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
