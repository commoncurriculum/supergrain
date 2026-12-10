---
"@supergrain/silo": minor
---

`store.addModel(type, config)` configures a document type after the store is created, so an app can register each type where it is first used instead of importing every adapter up front. `DocumentStoreConfig.models` may now leave types out.
