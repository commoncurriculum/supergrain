---
"@supergrain/silo": patch
---

A `refetch` that waits on a fetch in flight now starts in the same update that settles that fetch, so `isFetching` no longer flips false and back to true, and a throwing subscriber can't drop the other waiting refetches.
