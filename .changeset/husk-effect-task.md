---
"@supergrain/husk": minor
---

`reactiveTask` / `useReactiveTask` take a function that returns an Effect and have the fields and lifecycle of a silo handle: `status` (`"pending" | "success" | "error"`), `value`, a typed `error`, and `isFetching`; a failed re-run keeps the last `value`. `run()` resolves with the run's `Exit`; a new run, `dispose` or unmount interrupts the one in flight. `effect` is now a peer dependency.
