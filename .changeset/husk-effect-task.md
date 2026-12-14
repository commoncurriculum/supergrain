---
"@supergrain/husk": minor
---

`reactiveTask` / `useReactiveTask` take a function that returns an Effect and have the shape of a silo handle: `status` (`"idle" | "pending" | "success" | "error"`), `value`, a typed `error`, and `isRunning`. `run()` resolves with the run's `Exit`; a new run, `dispose` or unmount interrupts the one in flight. `effect` is now a peer dependency.
