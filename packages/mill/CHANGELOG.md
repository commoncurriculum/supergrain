# @supergrain/mill

## 8.0.0

### Patch Changes

- Updated dependencies [53ad508]
- Updated dependencies [53ad508]
  - @supergrain/kernel@8.0.0

## 7.7.0

### Patch Changes

- @supergrain/kernel@7.7.0

## 7.6.2

### Patch Changes

- Updated dependencies [e69bca8]
  - @supergrain/kernel@7.6.2

## 7.6.1

### Patch Changes

- @supergrain/kernel@7.6.1

## 7.6.0

### Patch Changes

- Updated dependencies [d62170d]
- Updated dependencies [c7bc342]
- Updated dependencies [c7bc342]
- Updated dependencies [c7bc342]
  - @supergrain/kernel@7.6.0

## 7.5.0

### Minor Changes

- cace4d3: Kernel reconcile (updates loaded documents in place), and silo remote queries: createRemoteQueryStore, useRemoteQuery, and onRefetch patch | replace.

### Patch Changes

- Updated dependencies [cace4d3]
  - @supergrain/kernel@7.5.0

## 7.4.0

### Patch Changes

- Updated dependencies [59b21c7]
- Updated dependencies [59b21c7]
  - @supergrain/kernel@7.4.0

## 7.3.1

### Patch Changes

- c955f5c: Fix `allowNullIntermediates` so a `null` _target_ of a numeric operator counts as absent.

  `allowNullIntermediates` is documented as treating a `null` intermediate **or target** as if the field were absent, but the numeric operators only honored that for intermediates: `$inc`-ing a `null` field still threw `$inc path "attributes._revision" must point to a number, received null.` even with the option on. That defeats the option's purpose — it exists so patches that work against MongoDB (where the field is genuinely absent) also work against documents where the absent field arrived as `null`.

  With `allowNullIntermediates: true`, a `null` target is now treated as a missing field:

  - `$inc` starts from 0, so `{ a: null }` + `$inc: { a: 1 }` yields `{ a: 1 }`.
  - `$mul` starts from 0, yielding `0`.
  - `$min` / `$max` take the operand instead of keeping the `null`.

  Default behavior is unchanged: with the option off, `$inc` / `$mul` still reject a `null` target, and `$min` / `$max` still compare against it as a value sorting below every number — exactly as MongoDB does. The generated `undo` restores the prior `null`.

- b231bf9: Fix `update()` generating an unreplayable `undo` when one path's inverse
  covered another's — replaying it threw `Update would create a conflict between
paths "…" and "…"`. This hit updates writing several paths under a branch the
  update itself creates (`{ $set: { "rel.course": …, "rel.planbook": … } }` with
  no `rel`) and index writes on one array both in and out of bounds.

  Undo is no longer recorded op by op while the update runs. `update()` now
  plans, from the update document and the untouched document, the cheapest saved
  state that suffices per path — the value a write overwrites, an absence marker
  for a created branch, or just an array's length for appends and past-the-end
  growth — applies the update, and derives the undo by comparing each saved spot
  against the result. All planning happens before any mutation, and spots are
  kept non-nested, so conflicting undo paths cannot be produced. Appending to an
  array of any size plans O(1) undo work, and some undo documents get finer
  (growing an array now undoes with a truncation instead of restoring the whole
  prior array; edits to arrays nested inside arrays restore precisely).

  Also fixes a MongoDB divergence: `$set` through a non-index field on an array
  (`{ $set: { "b.c": 1 } }` where `b` is an array) now throws
  `Cannot create field 'c' in element {b: […]}.` like real MongoDB, instead of
  setting a string key on the array.

  - @supergrain/kernel@7.3.1

## 7.3.0

### Patch Changes

- Updated dependencies [22c5b7c]
  - @supergrain/kernel@7.3.0

## 7.2.0

### Patch Changes

- Updated dependencies [9dffca6]
  - @supergrain/kernel@7.2.0

## 7.1.0

### Minor Changes

- 89eb5f7: Add an `allowNullIntermediates` option to `update()`.

  By default mill stays faithful to MongoDB and rejects writing through a `null` (e.g. `$set`-ing `"a.b"` when `a` is `null` throws `Cannot create field 'b' in element {a: null}`). Pass `allowNullIntermediates: true` to instead treat a `null` intermediate or target as if the field were absent:

  - `$set` / `$inc` / `$mul` / `$min` / `$max` / `$rename` build objects over `null` intermediates.
  - `$push` / `$addToSet` create the array when the target (or an intermediate) is `null`.
  - `$pull` / `$pullAll` / `$pop` no-op on a `null` target, exactly as they do for a missing field.

  A present scalar in the way is still an error — only `null` is treated as absent — and the generated `undo` restores the prior `null` exactly.

### Patch Changes

- @supergrain/kernel@7.1.0

## 7.0.1

### Patch Changes

- 5929d16: Prototype fidelity: mill no longer imposes `Object.prototype` on documents that don't use it.

  - Undo snapshots are now taken with a prototype-faithful clone instead of `structuredClone`, which silently normalized every object to `Object.prototype` — so rewinding an update on a null-prototype document corrupted its flavor. Snapshots now restore the prior state exactly, prototype included (shared references within a snapshot are preserved; Dates still clone as Dates).
  - Intermediate branches fabricated by a deep `$set`/`$inc`/... on a missing path now match the document's flavor (a null-prototype document grows null-prototype branches) instead of hardcoding `{}`.

  Mill remains reference-semantics for values: `$set`/`$push`/`$addToSet` still store exactly the objects you pass, no copying.

  - @supergrain/kernel@7.0.1

## 7.0.0

### Major Changes

- fa2bf7f: Rewrite `@supergrain/mill` as a data-first MongoDB update engine.

  `update(doc, query, operations, options?)` applies a standard MongoDB update document to `doc` in place and returns a serializable `undo` — itself a standard Mongo update document that reverses the exact changes made. There is no mill-specific syntax: every operator, modifier, query, and undo fragment is plain MongoDB.

  - **Operators:** `$set`, `$unset`, `$inc`, `$mul`, `$min`, `$max`, `$rename`, `$push` (with `$each`/`$position`/`$slice`/`$sort`), `$pop`, `$pull` (full query conditions), `$pullAll`, `$addToSet`.
  - **Positional updates:** `$`, `$[]`, and `$[<identifier>]` (driven by the `arrayFilters` option), with a Mongo-compatible query matcher.
  - **Undo:** generated from the changes actually made — no-ops contribute nothing, prior state is restored exactly (including missing-vs-present), and array inverses use fine-grained Mongo operators where possible.
  - **Behavior is pinned to real MongoDB:** every mutating test is replayed against an actual `mongod` and asserted to produce the identical document.

  **Breaking:** the previous mill operator API is replaced by the new `update()` signature. mill no longer depends on `@supergrain/silo`, and `@supergrain/kernel` no longer depends on mill.

### Patch Changes

- @supergrain/kernel@7.0.0

## 6.3.0

### Patch Changes

- @supergrain/kernel@6.3.0

## 6.2.0

### Patch Changes

- @supergrain/kernel@6.2.0

## 6.1.0

### Patch Changes

- @supergrain/kernel@6.1.0

## 6.0.0

### Patch Changes

- @supergrain/kernel@6.0.0

## 5.1.0

### Patch Changes

- @supergrain/kernel@5.1.0

## 5.0.0

### Patch Changes

- 82cf6a6: Upgrade the reactive core from `alien-signals` 2.0.7 to 3.2.1.

  **Breaking — `effect` cleanup semantics.** `effect(fn)` (re-exported from `@supergrain/kernel`, and the engine behind `useSignalEffect`) now treats `fn`'s return value as a **cleanup function**: it runs before each re-run and once on dispose, matching React's `useEffect` mental model. A callback that returns a non-function value will throw `"cleanup is not a function"` on its next run — so read signals for subscription with a statement body or `void`:

  ```ts
  effect(() => void store.count); // subscribe-only, no cleanup
  effect(() => {
    const id = setInterval(tick, 1000);
    return () => clearInterval(id); // cleanup
  });
  ```

  `useSignalEffect(fn)` now accepts `fn: () => void | (() => void)` and wires that cleanup to the component lifecycle.

  **Internal rename.** alien-signals renamed `getCurrentSub`/`setCurrentSub` to `getActiveSub`/`setActiveSub`; `@supergrain/kernel/internal` now re-exports the new names. `ReactiveNode` is imported from `alien-signals/system`. No change to the public package-root API (these primitives were never exported from it).

  All reactive semantics (fine-grained tracking, batching, Map/Set notification coalescing) are unchanged — verified across the kernel, mill, husk, and silo test suites.

- Updated dependencies [82cf6a6]
- Updated dependencies [b61db1b]
- Updated dependencies [d4a918b]
  - @supergrain/kernel@5.0.0

## 4.0.0

### Major Changes

- 6065b78: Extract MongoDB-style update operators into a new package, `@supergrain/mill`.

  **Breaking change (kernel):**

  `update`, `UpdateOperations`, `LooseUpdateOperations`, and `StrictUpdateOperations` are no longer exported from `@supergrain/kernel`. Install `@supergrain/mill` and import them from there.

  **Migration:**

  ```ts
  // Before
  import { createReactive, update } from "@supergrain/kernel";

  // After
  import { createReactive } from "@supergrain/kernel";
  import { update } from "@supergrain/mill";
  ```

  **Why:** Update operators are convenience sugar built on top of the proxy primitive. Splitting them out keeps `@supergrain/kernel` focused on the reactive primitive and lets apps that only use direct mutation skip the extra bytes.

- 6065b78: Make `UpdateOperations<T>` strict — per-path value typing is now enforced.

  **Breaking change (type-level only — no runtime change):**

  `UpdateOperations<T>` was previously a union of `LooseUpdateOperations | StrictUpdateOperations<T>`. Because TypeScript only requires one side of a union to match, the loose half silently disabled per-operator path/value typing for every caller — making `StrictUpdateOperations<T>` effectively decorative.

  There is no longer an escape hatch:

  - `LooseUpdateOperations` has been **removed entirely** (no longer exported).
  - `UpdateOperations<T>` aliases `StrictUpdateOperations<T>` directly.
  - The path operation helpers (`SetPathOperations`, `UnsetPathOperations`, `NumericPathOperations`, `ArrayWriteOperations`, `ArrayPullOperations`) are now plain mapped types over `Path<T>` / `NumericPath<T>` / `ArrayPath<T>`, with no `& Record<string, unknown>` intersection.

  ```ts
  // Before — loose escape hatch silently disabled per-path checking
  export type UpdateOperations<T extends object = Record<string, any>> =
    | LooseUpdateOperations
    | StrictUpdateOperations<T>;

  // After — strict only
  export type UpdateOperations<T extends object = Record<string, any>> =
    StrictUpdateOperations<T>;
  ```

  Per-path _value_ typing is now enforced too: `$set: { "user.name": 42 }` is rejected when `user.name: string`.

  **Migration:**

  - For `Record<string, X>` consumers (e.g. document caches keyed by id), `Path<T>` already covers the `${prefix}.${string}` patterns those produce — strict typing accepts them without any cast. If your dynamic key happens to widen to plain `string` at the use site (TS infers `[x: string]: V` for computed property names whose interpolations are `string`), prefer direct mutation against the reactive proxy, which fires the same signals as `update({ $set })` without going through a path string:

    ```ts
    // Instead of
    update(store, { $set: { [`documents.${type}.${id}`]: doc } });

    // Direct mutation (typesafe, equivalent reactivity)
    store.documents[type] ??= {};
    store.documents[type][id] = doc;
    ```

  - For paths past the recursion-depth limit on `Path<T>` (default `D = 5`), cast the operations object to `any` at the call site, or pass an explicit deeper depth via `Path<MyShape, 7>` if you really need autocomplete that deep. Casts to `any` are still local — they don't infect the rest of the type checking.

  Also: `Path<T>` recursion-depth limit (default `D = 5`) is now documented. Paths deeper than the limit are simply absent from the union `Path<T>` resolves to — strict path operation maps will reject them. Consumers that need deeper paths must pass an explicit `D`. Raising `D` significantly increases compile time at every consumer call site, so the default trades autocomplete depth for compile speed.

### Patch Changes

- Updated dependencies [6065b78]
- Updated dependencies [6065b78]
- Updated dependencies [6065b78]
  - @supergrain/kernel@4.0.0
