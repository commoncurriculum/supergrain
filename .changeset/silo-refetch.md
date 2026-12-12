---
"@supergrain/silo": minor
---

Add `store.refetch(type, id)`: fetch a document again even when it's loaded. The handle keeps its `value` while the fetch runs, the response goes through the model's processor and `insertDocument` (so `hooks.prepareInsert` sees it), and refetches in one batch window share one `adapter.find`.
