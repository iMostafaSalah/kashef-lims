// Phase 1 local-first adapter. The rest of the app imports `db` from here.
// The original Whacka implementation is in git history; Phase 2 swaps this
// re-export for a Supabase/on-premise adapter with the same surface.
export { db } from './local/db'
export { default } from './local/db'
