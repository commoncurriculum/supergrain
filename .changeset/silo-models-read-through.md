---
"@supergrain/silo": patch
---

`DocumentStoreConfig.models` is read on every lookup again, as before 7.6.0, so a models object that answers types it doesn't list, such as a Proxy, works. `store.addModel` still never writes into it.
