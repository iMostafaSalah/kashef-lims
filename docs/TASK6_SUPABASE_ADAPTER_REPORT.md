# Task 6 — Supabase Cloud Adapter Layer Report

> Generated: 2026-12-03 | Workspace: `C:\Users\lap-tech\Desktop\Kashef App`

## 1. Created & Modified Files

### Created (`src/lib/supabase/`)
- `src/lib/supabase/client.js` — Singleton `@supabase/supabase-js` client (`getSupabaseClient()`) + `isSupabaseMode()` (`VITE_DATA_MODE === 'supabase'`). Throws a clear Arabic config error if `supabase` mode is active with missing `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY`.
- `src/lib/supabase/db.js` — Full API parity with `src/lib/local/db.js` backed by `public.lab_rows`, `public.lab_history`, and `increment_lab_counter(...)` RPC.
- `src/lib/supabase/auth.js` — Wraps `supabase.auth` (`signInWithPassword`, `signOut`, `getSession`, `onAuthStateChange`) with synchronous `getCurrentUser()` / `isAppOwner()` cache matching `useSession.jsx` and `App.jsx`.
- `src/lib/supabase/team.js` — Queries/manages `public.lab_members` (`login`, `currentMember`, `canManage`, `groupId`, `listMembers`, `setRole`, `updateMember`, `deleteMember`, `changePassword`, `signIn`, `openAdmin`).
- `src/lib/supabase/storage.js` — Uploads/removes files in the private `lab-documents` bucket under `${groupId}/${timestamp}-${filename}` with 1-hour signed URLs + `getSignedUrl()` + localStorage KV helpers.
- `src/lib/supabase/useLive.js` — Subscribes to Supabase Realtime `postgres_changes` on `public.lab_rows` filtered by `collection=eq.${table}`, re-running `db.selectShared` and cleaning up the channel on unmount.

### Modified Top-Level Shims (`src/lib/`)
- `src/lib/db.js`, `src/lib/auth.js`, `src/lib/team.js`, `src/lib/storage.js`, `src/lib/useLive.js` — Switch cleanly between `./supabase/*` (`VITE_DATA_MODE=supabase`) and `./local/*` (default `local` mode).

---

## 2. API Parity & Wiring Checklist

- **Database (`db.js`)**: `insertShared`, `insertManyShared`, `selectShared`, `selectAllShared`, `getShared`, `updateShared`, `upsertShared`, `deleteShared`, `incrementShared` (`supabase.rpc('increment_lab_counter', ...)` for `labCounters`), `countShared`, `groupByShared`, `searchShared`, `history` (`lab_history`), `batch`, `subscribe`, plus secret stubs.
- **Auth (`auth.js`)**: `getCurrentUser`, `isAuthenticated`, `isAppOwner`, `getSession`, `signIn`, `signOut`, `onAuthChange`, `adoptSession`.
- **Team (`team.js`)**: `login`, `currentMember`, `canManage`, `groupId`, `config`, `needsSetup`, `listMembers`, `setRole`, `updateMember`, `deleteMember`, `changePassword`, `openAdmin`, `signIn`.
- **Storage (`storage.js`)**: `upload`, `getSignedUrl`, `remove`, `getItem`, `setItem`, `removeItem`.
- **Live Queries (`useLive.js`)**: `useLive`, `useLiveShared`, default export.

---

## 3. Verification

- **`npm run build`**: Exited with code `0` (`vite v5.4.21`, `1843` modules transformed, `dist/assets/index-CBozNdj1.js 663.05 kB`, built in `13.98s`).
- **`git status -s`**:
  - Modified: `src/lib/ai.js`, `src/lib/auth.js`, `src/lib/db.js`, `src/lib/docs.js`, `src/lib/download.js`, `src/lib/spreadsheet.js`, `src/lib/storage.js`, `src/lib/team.js`, `src/lib/useLive.js`, plus the 8 `src/seed/*.json` files from Task 3.
  - Untracked: `src/lib/supabase/`, `supabase/`, `.env.supabase.example`, `docs/`, and pre-existing `.preview`/`review.md` files.
  - Zero changes to `src/pages/*`, `src/data.js`, `src/intake.js`, `src/results.js`, `src/finance.js`, `src/lib/local/*`, or `.env`.
