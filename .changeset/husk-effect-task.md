---
"@supergrain/husk": major
---

`reactiveTask` / `useReactiveTask` take a function that returns an Effect and share a silo handle's lifecycle and core fields: `status` (`"pending" | "success" | "error"`), `value`, a typed `error`, and `isFetching`; a failed re-run keeps the last `value`. `run()` resolves with the run's `Exit`; a new run, `dispose` or unmount interrupts the one in flight. `effect` is now a peer dependency.
