---
"@supergrain/kernel": patch
---

Take back the costs 7.6 added to every store, not just to `computedList`.

- `tracked` keeps one effect per component again, and store reads no longer go through a shared read log. A component's computeds still keep their cached state across re-renders, and a re-render that suspends still follows what the shown render read. A computed the component stopped reading is let go on the next change instead of right away.
- `computed` is alien-signals' `computed` again, not a wrapper.
- Writing an index of a store array, or cutting its `length`, copies nothing unless a `computedList` follows that array or something reads it by index.
- An array a `computedList` follows no longer checks its readers on every write. Its change log holds no more entries than the array holds items, instead of up to 256.
- `<For>` without `parent` always passes each row its real index. It no longer guesses from `children.length`, which gave `(item, i = 0) => …` an index of 0. A row whose index changes renders again.
