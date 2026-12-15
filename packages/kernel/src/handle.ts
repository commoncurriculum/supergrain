/**
 * How the last finished run ended. `value` is the last good value: a failed
 * run keeps it, so `"error"` can carry a stale one.
 */
export type Outcome<T, E> =
  | { readonly status: "none"; readonly value: undefined; readonly error: undefined }
  | { readonly status: "success"; readonly value: T; readonly error: undefined }
  | { readonly status: "error"; readonly value: T | undefined; readonly error: E };

export type OutcomeStatus = Outcome<unknown, unknown>["status"];

/**
 * The state every Supergrain handle shares: a silo document or query, a husk
 * promise or task. `status` says how the last finished run ended; `isPending`
 * says whether a run is in flight now.
 */
export type Handle<T, E> = Outcome<T, E> & { readonly isPending: boolean };
