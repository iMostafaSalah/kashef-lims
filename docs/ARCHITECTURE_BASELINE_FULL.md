# Full Architecture & Whacka-Decoupling Baseline Report

> Generated: 2026-12-03 | Inspected Workspace: `C:\Users\lap-tech\Desktop\Kashef App` | Synced Copy: `G:\My Drive\Kashef App\docs\ARCHITECTURE_BASELINE_FULL.md`

## Executive Summary

1. **Node.js / npm Environment**: **Not installed** on this Windows machine (`where.exe node` and `where.exe npm` returned no matches; `C:\Program Files\nodejs`, `C:\Program Files (x86)\nodejs`, `%APPDATA%\nvm`, `%LOCALAPPDATA%\fnm`, `%LOCALAPPDATA%\Programs\nodejs`, `%USERPROFILE%\.volta`, `%USERPROFILE%\scoop`, and `C:\ProgramData\chocolatey\bin` do not exist). `npm run build` could not be executed and requires installing Node.js LTS first.
2. **Current Persistence & Auth Architecture**: The Desktop repository is **already in Phase 1 (Local-First PWA)** (`7ba7188`). `src/lib/db.js`, `src/lib/auth.js`, `src/lib/team.js`, `src/lib/storage.js`, and `src/lib/useLive.js` are thin re-export shims pointing to `src/lib/local/*` (IndexedDB `kashef-local` + `localStorage` session + `BroadcastChannel` live updates). `@supabase/supabase-js` is in `package.json` but **unused** by the running app.
3. **Remaining Whacka Platform Dependencies**: While core CRUD/auth/storage/live-queries are 100% local, **four actively imported `src/lib/` modules** still call Whacka's `${API_BASE}/api/app/${PROJECT_ID}/...` endpoints (`docs.js`, `ai.js`, `download.js`, `spreadsheet.js`), alongside `.env`/`.env.example` (`https://whacka.app`, `https://api.whacka.app`) and unused Whacka SDK modules in `src/lib/`.
4. **Rules Enforcement**: `src/rules.json` (Whacka server rules) is **not enforced** by `src/lib/local/db.js`. Freeze checks (`status === 'approved'`, `frozen`), role gates (`canWrite`, `canApprove`), and audit logging are enforced only at the UI/business-module level (`CaseDetail.jsx`, `ResultsTable.jsx`, `App.jsx`, `results.js`).

---

## 1. Node.js / npm Environment Check

| Check | Result |
|---|---|
| `where.exe node` | Not found (`INFO: Could not find files for the given pattern(s).`) |
| `where.exe npm` | Not found (`INFO: Could not find files for the given pattern(s).`) |
| Standard install paths (`Program Files\nodejs`, `nvm`, `fnm`, `volta`, `scoop`, `chocolatey`, `LOCALAPPDATA\Programs\nodejs`) | None found |
| `npm run build` | Not run (Node.js/npm must be installed on this machine) |

---

## 2. Whacka vs. Local/Supabase Architecture Audit (`src/lib/` & `src/lib/local/`)

### A. Active Local-First Adapters (Phase 1)
All pages and business modules (`src/data.js`, `src/intake.js`, `src/results.js`, `src/finance.js`, `src/hooks/useSession.jsx`) import from `src/lib/*`, which re-exports `src/lib/local/*`:

| Public Adapter | Re-exports | Implementation & Storage |
|---|---|---|
| `src/lib/db.js:4-5` | `./local/db` | `src/lib/local/db.js` (463 lines) → IndexedDB `kashef-local` v1 (`rows`, `users`, `meta`, `history`, `blobs` in `src/lib/local/idb.js`), in-memory filter/sort/groupBy, `BroadcastChannel('kashef-local-changes')`. |
| `src/lib/auth.js:2-3` | `./local/auth` | `src/lib/local/auth.js` (59 lines) → `localStorage` session snapshot via `src/lib/local/session-store.js`. |
| `src/lib/team.js:2-3` | `./local/team` | `src/lib/local/team.js` (283 lines) → IndexedDB `users` store, PBKDF2/salted passwords via `src/lib/local/passwords.js`, default admin seeded in `src/lib/local/seed.js` (`admin` / `admin123` with `mustChangePassword: true`). |
| `src/lib/storage.js:2-3` | `./local/storage` | `src/lib/local/storage.js` (52 lines) → `FileReader.readAsDataURL` (base64 data URLs) + `localStorage` KV (`kashef.local.kv.*`). |
| `src/lib/useLive.js:2-3` | `./local/useLive` | `src/lib/local/useLive.js` (55 lines) → Subscribes to `subscribeLocal` (`idb.js`) and re-queries `db.selectShared`. |
| `src/lib/local/backup.js` | (Direct import in `Settings.jsx`) | Full JSON export/import of IndexedDB `rows` store (`kashef-local-backup` v1, excludes `users`/passwords). |
| `src/lib/local/config.js` | (Internal) | `LOCAL_GROUP_ID = 'kashef-local-lab'`, `DEFAULT_ADMIN`, `LOCAL_ROLES`, `ROLE_LABELS`. |

### B. Remaining Whacka Endpoints & Platform Dependencies in Active Code
| File & Line(s) | Imported By | Whacka Dependency |
|---|---|---|
| `src/lib/docs.js:43, 52` | `src/intake.js`, `PaymentPanel.jsx`, `Inventory.jsx`, `ReportPreview.jsx`, `Statistics.jsx` | Calls `POST ${API_BASE}/api/app/${PROJECT_ID}/docs/${format}` (PDF/PPTX/DOCX/XLSX generation). |
| `src/lib/ai.js:8, 29` | `CaseDocuments.jsx` | Calls `POST ${API_BASE}/api/app/${PROJECT_ID}/ai` (OCR/document AI). |
| `src/lib/download.js:22, 95, 232` | `CaseDocuments.jsx`, `PaymentPanel.jsx`, `IntakeBatch.jsx`, `Inventory.jsx`, `ReportPreview.jsx`, `Statistics.jsx` | Calls `${API_BASE}/api/app/${PROJECT_ID}/file-token` & `android-app` when handling server file refs (local `data:` URLs work offline). |
| `src/lib/spreadsheet.js:35, 76` | `IntakeBatch.jsx` | Calls `POST ${API_BASE}/api/app/${PROJECT_ID}/parse-spreadsheet`. |
| `src/lib/print.js:50-90, 985-995` | `PaymentPanel.jsx`, `ReportPreview.jsx` | Runs locally in browser iframe/DOM; references optional Capacitor `WhackaPrint` native bridge only if running inside Android shell. |
| `.env` & `.env.example` | Vite build | `VITE_API_BASE=https://whacka.app`, `VITE_SUPABASE_URL=https://api.whacka.app`, `VITE_PROJECT_ID`, `VITE_APP_URL`, `VITE_APP_OWNER_ID`, `VITE_SUPABASE_ANON_KEY`. |
| `vite.config.js:93-200+` | Vite build | Whacka plugins: `whacka-stay-inside-app`, `lucide-safe-import`, `react-hooks-auto-import`. |

*(Additional unused Whacka SDK files in `src/lib/`—including `ads.js`, `audio.js`, `auth-modal.js`, `credits-gate.js`, `email.js`, `files.js`, `http.js`, `knowledge.js`, `licenses.js`, `messaging.js`, `payments.js`, `push.js`, `schedule.js`, `social.js`, `triggers.js`, `whatsapp.js`, `_branding.js`, `_client-report.js`, `_credentials-frame.js`, `_gate.js`, `_platform-auth.js`, `_realtime-*.js`, `_supabase-token.js`, `_visitor-check.js`—still reference `VITE_API_BASE` / `whacka.app` / `VITE_SUPABASE_URL`, but are not imported by active `src/pages/*` or `src/data.js`.)*

### C. `src/rules.json` Enforcement Audit
- `src/lib/local/db.js` does **not** read or enforce `src/rules.json`:
  - **RBAC & Field Allowlists**: Not enforced in `local/db.js`; only `local/team.js:54-59` checks `admin`/`isOwner` for roster management, and `App.jsx:202-207` / `useSession.jsx` gate UI routes/buttons.
  - **Freeze & Stamp**: `CaseDetail.jsx:89-90, 168, 197` and `ResultsTable.jsx:298` check `status === 'approved'` / `frozen` in UI; `local/db.js` allows any `updateShared`/`deleteShared` if called directly.
  - **History**: `local/db.js:172-184` records `create`/`update`/`delete` diffs in IndexedDB `history` store for all collections.
  - **Atomic Counters**: `local/db.js:311-321` implements `incrementShared` via read-modify-write in IndexedDB (safe in single-tab/single-device Phase 1, not multi-user atomic).

---

## 3. Complete Inventory of `src/` & `docs/` (Excluding `node_modules/`, `.git/`, `dist/`, `.vite/`)

### `src/pages/` (16 Files)
- `src/pages/AuditLog.jsx` — Displays `resultAudit` history and allows filtering/exporting audit entries.
- `src/pages/BulkResults.jsx` — Rapid batch result-entry grid across pending cases.
- `src/pages/CaseDetail.jsx` — Single case workspace: samples, results table, comments, approval/freeze, documents, and payments.
- `src/pages/Cases.jsx` — Searchable/filterable archive of all `labCases`.
- `src/pages/Dashboard.jsx` — Home overview with case/test counters and recent activity.
- `src/pages/Intake.jsx` — List and creation entry point for batch intake (`intakeBatches`).
- `src/pages/IntakeBatch.jsx` — Spreadsheet-style bulk case registration, Excel/clipboard import, duplicate check, and commit.
- `src/pages/IntakeMonitor.jsx` — Live progress monitor for an active intake batch.
- `src/pages/Inventory.jsx` — Lab reagent/card stock management, movements, audits, and PDF/file export.
- `src/pages/NewCase.jsx` — Single-case intake form with substance/test selection and report number assignment.
- `src/pages/Payments.jsx` — Financial ledger of case payments, instalments, and statuses.
- `src/pages/ReportPreview.jsx` — Printable/exportable official toxicology report preview (`ReportSheet`, `print`, `docs`).
- `src/pages/Settings.jsx` — Lab config, numbering, pricing, team admin trigger, and local JSON backup/restore.
- `src/pages/Statistics.jsx` — Aggregate lab statistics, charts, and Excel/JSON/PDF export.
- `src/pages/Tlc.jsx` — Thin Layer Chromatography (TLC) image upload, spot measurement, and verification.
- `src/pages/Tracking.jsx` — Case handover, notification, and post-approval tracking queue.

### `src/hooks/` (1 File)
- `src/hooks/useSession.jsx` — React context (`SessionProvider`, `useSession`) wrapping `auth` and `team` to expose current user, role flags (`isAdmin`, `canWrite`, `canApprove`, `canManage`), and `groupId`.

### `src/seed/` (10 Files — Bundled Initial Export Data)
- `src/seed/intakeBatches.json` — Seeded `intakeBatches` collection records.
- `src/seed/labCases.json` — Seeded `labCases` records.
- `src/seed/labComments.json` — Seeded `labComments` records.
- `src/seed/labConfig.json` — Seeded `labConfig` records (`lab`, `numbering`, `options`, etc.).
- `src/seed/labCounters.json` — Seeded `labCounters` sequence records.
- `src/seed/labReports.json` — Seeded `labReports` immutable snapshots.
- `src/seed/labResults.json` — Seeded `labResults` substance test rows.
- `src/seed/payments.json` — Seeded `payments` financial records.
- `src/seed/resultAudit.json` — Seeded `resultAudit` change-log records.
- `src/seed/substances.json` — Seeded `substances` reference catalog.

### `src/components/` (21 Files)
- **Active App Components (15)**: `BarcodeScanner.jsx`, `CaseDocuments.jsx`, `Chart.jsx`, `PaymentPanel.jsx`, `PhotoCapture.jsx`, `ReceiptSheet.jsx`, `ReportSheet.jsx`, `ResultToggle.jsx`, `ResultsTable.jsx`, `SubstancePicker.jsx`, `TeamAdmin.jsx`, `TeamLogin.jsx`, `ui.jsx` (shared UI primitives/modals/toasts), plus `GateLock.jsx` (template gate lock).
- **Unused Template Leftovers (6)**: `FaceCamera.jsx`, `GameCanvas.jsx`, `GameCanvas3D.jsx`, `GestureCamera.jsx`, `MapView.jsx` (unused today, identified in Phase 0 audit as reusable for Geo-Radar), `PoseCamera.jsx`, `TouchControls.jsx`.

### `src/lib/` Summary
- **Active Local-First Core (`src/lib/local/`, 11 files)**: `auth.js`, `backup.js`, `config.js`, `db.js`, `idb.js`, `passwords.js`, `seed.js`, `session-store.js`, `storage.js`, `team.js`, `useLive.js`.
- **Active Top-Level Re-exports (5 files)**: `db.js`, `auth.js`, `team.js`, `storage.js`, `useLive.js`.
- **Active Feature Modules (6 files)**: `docs.js`, `download.js`, `print.js`, `ai.js`, `spreadsheet.js`, `svg-charts.js`, `barcode.js`.
- **Unused Whacka SDK & Template Modules**: Remaining `src/lib/*.js`, `src/lib/_*.js`, `src/lib/_html-to-image/*`, `src/lib/game/*`, `src/lib/game3d/*`.

---

## 4. `docs/kashif-toxicovigilance/` Summary

Contains `phase0-audit.md` (613 lines) and `phase0-audit.html` (72,907 bytes), both dated `2026-12-03` (`status: audit-complete`):
- **Core Assessment**: Confirms KASHEF is a local-first React 18 + Vite + Tailwind + RTL Arabic PWA using IndexedDB (`src/lib/local/db.js`), with `@supabase/supabase-js` and `_supabase-token.js` present as an unused seam, and Leaflet + `maps.js` (OSM/Nominatim) available for mapping.
- **Toxicovigilance Geo-Radar Architecture**: Proposes adding Egypt-only administrative hierarchy (`Governorate -> Markaz -> City` via vetted CAPMAS/OCHA reference data `admin-egypt.json`), separating individual lab records (Source A) from manual aggregates (Source B), enforcing small-cell suppression (`<5` observations), prohibiting individual address geocoding, and distinguishing screening-positive from confirmatory-positive results.
- **Phased Roadmap**:
  - **Phase 0**: Repository & architecture audit (complete).
  - **Phase 1**: Reference data (`admin-egypt.json`), surveillance roles (`surveillance_admin`, `surveillance_viewer`), Supabase/Postgres data plane setup (replacing Whacka before `2026-12-16` shutdown).
  - **Phase 2**: Derive `SurveillanceSourceRecords` from `labResults` + manual aggregate entry (`ManualSurveillanceEntries`) + shared `SurveillanceAuditLogs`.
  - **Phase 3**: `GeoRadarDashboard` (choropleth/aggregate map, no individual markers) + `AnalyticsPage`.
  - **Phase 4**: Statistical early-warning (`AlertRules`, `SurveillanceAlerts`, human-reviewed `AlertInvestigations`).
  - **Phase 5**: De-identified-only exports, `DataQualityLogs`, RLS security review, and production deployment.

---

## 5. Git Status & History (`C:\Users\lap-tech\Desktop\Kashef App`)

- **Branch**: `main`
- **Recent Commits (`git log -n 5 --oneline`)**:
  - `7ba7188 Phase 1: local-first PWA, offline shell, teal/navy palette, self-hosted fonts`
  - `c5f220f Baseline: Whacka export, builds and runs locally`
- **Working Tree (`git status -s` prior to report)**:
  - Zero modified or deleted tracked files.
  - Untracked: `directive.preview`, `docs/`, `inline.preview`, `preview.txt`, `review.md`.
