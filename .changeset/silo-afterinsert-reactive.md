---
"@supergrain/silo": patch
---

`hooks.afterInsert` now gets the reactive document, the same one `findInMemory(type, id)` returns, so a write to it notifies subscribers like any other write. Before, it got the raw object, and writes to it changed the data without telling anyone. The hook also runs untracked now, so the reads inside it don't subscribe the effect that called `insertDocument`.
