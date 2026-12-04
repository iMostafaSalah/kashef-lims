# Task 5 — Supabase PostgreSQL Schema, RLS, Triggers & RPCs Report

> Generated: 2026-12-03 | Workspace: `C:\Users\lap-tech\Desktop\Kashef App`

## 1. Created Files

- `supabase/migrations/001_initial_schema.sql` — Complete PostgreSQL/Supabase migration covering team membership, all 18 collections, RLS policies, immutability/freeze/stamp triggers, audit history trigger, atomic counter RPC, and storage bucket RLS.
- `.env.supabase.example` — Clean template with `VITE_DATA_MODE=supabase`, `VITE_SUPABASE_URL=`, `VITE_SUPABASE_ANON_KEY=` (zero secret values).
- `docs/TASK5_SUPABASE_SCHEMA_REPORT.md` — This report (synced identically to Google Drive).

---

## 2. Schema Design Justification (`lab_rows` + `lab_history`)

We chose a **JSONB-backed unified collection store (`lab_rows`) + audit log (`lab_history`)** keyed by `(collection, id)` with `group_id` and `data jsonb` (indexed via B-tree `(group_id, collection, created_at DESC)` and `GIN (data jsonb_path_ops)`) rather than 18 separate physical tables:

1. **100% API Parity**: Directly mirrors `src/lib/local/db.js` (`selectShared`, `selectAllShared`, `getShared`, `insertShared`, `updateShared`, `upsertShared`, `deleteShared`, `groupByShared`, `searchShared`, `history`), allowing a drop-in Phase 2 `src/lib/supabase/db.js` adapter without touching `src/data.js`, `src/intake.js`, `src/results.js`, `src/finance.js`, or any page in `src/pages/*`.
2. **All 18 Collections Enforced**: `collection` is constrained by `CHECK` to the exact 18 collections in `src/rules.json`.
3. **Uniform Trigger & History Coverage**: A single `BEFORE` trigger enforces immutability/freeze/stamps and a single `AFTER` trigger logs field-level diffs to `lab_history`.

---

## 3. Security, Rules & Concurrency Mapping (`src/rules.json` → PostgreSQL)

| Feature | Implementation in `001_initial_schema.sql` |
|---|---|
| **Team & RBAC** | `lab_members` (`user_id -> auth.users.id`, `group_id`, `role IN ('admin','chemist','data_entry','viewer')`, `active`) + `SECURITY DEFINER` helpers `current_user_group_id()`, `current_user_role()`, `is_lab_admin()`. |
| **Group Isolation & Role RLS** | `lab_rows` `SELECT`/`INSERT`/`UPDATE`/`DELETE` policies enforce `group_id = current_user_group_id()` and per-collection role checks matching `src/rules.json`. `lab_members` writes are restricted to `is_lab_admin()`. |
| **Append-Only Collections** | `enforce_lab_row_rules()` blocks `UPDATE` on `resultAudit`, `labReports`, `paymentLines`, `inventoryMoves` and blocks `DELETE` on `resultAudit`, `labReports`. |
| **Freeze Locks** | `enforce_lab_row_rules()` blocks `UPDATE`/`DELETE` on `labResults` when `frozen = true` and `labComments` when `approved = true`. For `labCases` with `status = 'approved'`, `DELETE` is blocked and `UPDATE` permits ONLY `handover`, `collectedAt`, `tracking`, `notifiedAt`. |
| **Server-Side Stamping** | `enforce_lab_row_rules()` automatically stamps `approvedBy` (`auth.uid()`) and `approvedAt` (UTC ISO timestamp) when `labCases.status` transitions to `approved`. |
| **Atomic Counters** | `increment_lab_counter(p_group_id, p_counter_id, p_field, p_delta)` uses `INSERT ... ON CONFLICT (collection, id) DO UPDATE` to atomically increment `labCounters` for report numbers (`No. 059863`) and receipt numbers (`RCP-...`). |
| **History Logging** | `log_lab_row_history()` records `create`/`update`/`delete` diffs in `lab_history` (read-only to group members via RLS). |
| **File Storage** | Creates private `lab-documents` bucket in `storage.buckets` with group-scoped folder RLS (`(storage.foldername(name))[1] = current_user_group_id()`). |

---

## 4. Verification

- **SQL Structure Check**:
  - `DOLLAR_QUOTES=12` (`even=True`)
  - `BEGIN_COUNT=3`, `END_SEMI_COUNT=3`
  - `PARENS_OPEN=196`, `PARENS_CLOSE=196` (`balanced=True`)
- **`npm run build`**: Exited with code `0` (`vite v5.4.21`, `1794` modules transformed, built in `18.54s`).
- **`git status -s`**: Zero existing `src/` runtime files modified in this task; only `supabase/migrations/001_initial_schema.sql`, `.env.supabase.example`, and `docs/TASK5_SUPABASE_SCHEMA_REPORT.md` added.
