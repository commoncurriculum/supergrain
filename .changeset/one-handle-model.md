---
"@supergrain/kernel": minor
"@supergrain/silo": major
"@supergrain/husk": major
"@supergrain/queries": major
"@supergrain/devtools": major
---

Every async handle shares one model, the new kernel `Handle<T, E>` type: `status` is how the last finished run ended (`"none" | "success" | "error"`) and `isPending` is whether a run is in flight. `"none"` replaces `"pending"`, and `isPending` replaces `isFetching`. A failed refetch or re-run is now `"error"` and keeps the last good `value` (it used to stay `"success"`). silo's `HandleStatus` is now kernel's `OutcomeStatus`, and husk's `TaskStatus` / `TaskOutcome` are gone. devtools' `siloActivity` returns `{ pending, errored }`.
