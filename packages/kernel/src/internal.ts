// Internal entrypoint consumed by sibling Supergrain packages.
// Not re-exported from the package root.
export {
  $ELEMENTS,
  $NODE,
  $OWN_KEYS,
  $PROXY,
  $RAW,
  $VERSION,
  trackArrayElements,
  untracked,
  type ReactiveTagged,
} from "./core";
export { setProperty, deleteProperty, bumpOwnKeysSignal, bumpVersion } from "./write";
export { profileSignalWrite } from "./profiler";

// Sharp signal primitives. Exposed here (not from the package root) because
// they have footguns: startBatch/endBatch mutate a global counter that leaks
// on exception, and setActiveSub mutates the global active-subscriber slot
// that other code assumes is restored. Public users should reach for `batch()`
// from `@supergrain/kernel` instead.
export { startBatch, endBatch, getActiveSub, setActiveSub } from "alien-signals";

// Registers what `dispose(target)` runs and attaches it as `[Symbol.dispose]`.
// Used by husk, queries and activity so their objects work with `dispose` and `using`.
export { makeDisposable } from "./disposable";
