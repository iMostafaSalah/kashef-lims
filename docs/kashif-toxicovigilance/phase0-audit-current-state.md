---
title: "KASHEF — Toxicovigilance Geo-Radar — Phase 0 Current-State Addendum"
created: "2026-12-04"
status: "audit-addendum"
audience: "PHASE 0 ONLY — NO SOURCE/DB/DEPENDENCY/CONFIG/BUILD CHANGES WERE MADE"
supersedes: "Corrects stale statements in phase0-audit.md; the original remains the 2026-12-03 baseline."
---

# KASHEF — Toxicovigilance Geo-Radar

## Phase 0 — Current-State Addendum (2026-12-04)

**Purpose:** reconcile the 2026-12-03 Phase 0 report with the repository as it actually stands now. This is a documentation-only audit. No application source, database, migration, dependency, configuration, build output, or production data was changed.

**Related documents:**

- `docs/kashif-toxicovigilance/phase0-audit.md` — original Phase 0 report (2026-12-03).
- `docs/ARCHITECTURE_BASELINE_FULL.md` — architecture/decoupling baseline.
- `docs/TASK3_REPORT.md` — clean-slate seed reset.
- `docs/TASK4_REPORT.md` — offline replacement of remaining active modules.
- `docs/TASK5_SUPABASE_SCHEMA_REPORT.md` — proposed Supabase schema.
- `docs/TASK6_SUPABASE_ADAPTER_REPORT.md` — proposed Supabase adapter.

---

## 1. Verified repository state

| Item | Current state |
|---|---|
| Git HEAD | `7ba7188` — “Phase 1: local-first PWA, offline shell, teal/navy palette, self-hosted fonts” |
| Working tree | Dirty. Task 3–6 work is **uncommitted**. |
| Modified runtime files | `src/lib/ai.js`, `auth.js`, `db.js`, `docs.js`, `download.js`, `spreadsheet.js`, `storage.js`, `team.js`, `useLive.js` |
| Emptied transactional seeds | 8 files: `intakeBatches`, `labCases`, `labComments`, `labCounters`, `labReports`, `labResults`, `payments`, `resultAudit` |
| Preserved seeds | `src/seed/substances.json` (57 reference substances), `src/seed/labConfig.json` (4 config records) |
| Untracked additions | `.env.supabase.example`, `docs/`, `src/lib/supabase/`, `supabase/`, preview/review helper files |
| Geo-Radar implementation | **None.** No source module, table, migration, route, or UI. |
| Tests / CI | No test script and no CI configuration in `package.json`. |

**Important:** because Task 3–6 are uncommitted, a fresh clone of HEAD `7ba7188` does **not** contain the Supabase schema/adapter, the offline module replacements, or the emptied seeds. Any release or hand-off must first decide whether to commit, revise, or discard that work.

---

## 2. Corrections to the 2026-12-03 report

The original report is still useful for the original Whacka export, but these statements are now historical or incorrect:

| Original claim | Verified current state |
|---|---|
| “There is no `docs/` directory.” | False. `docs/` exists and contains the audit, architecture baseline, and Task 3–6 reports. |
| “There is no migration system.” | False. `supabase/migrations/001_initial_schema.sql` exists (uncommitted). |
| “Supabase exists as an unused seam.” | Partly false. A Supabase adapter exists under `src/lib/supabase/`, but local mode is still the default (`VITE_DATA_MODE=local`). It is uncommitted and not production-verified. |
| “The app’s seed contains 8 cases / 46 results.” | False for the working tree. Transactional seeds are now `[]`; only substances and lab config are seeded. `_exported_data/` still contains the old dummy export but is not loaded by `src/lib/local/seed.js`. |
| “`MapView` is a reusable component.” | Only partially. It is **not imported by any page**, uses external `unpkg` Leaflet CSS and OpenStreetMap tiles, and renders individual markers. It is not offline-ready and is not suitable as-is for privacy-preserving area aggregation. |
| “`src/lib/idb.js`.” | The local IndexedDB wrapper is `src/lib/local/idb.js`; the original path is stale. |
| “Offline synchronization / background sync exists.” | No sync engine exists. The app is offline-first and stores data in IndexedDB; it does not queue changes or synchronize when connectivity returns. Supabase mode is direct online access, not offline sync. |
| “Leaflet is part of the active stack.” | Leaflet is installed, but `MapView.jsx` and `src/lib/maps.js` are unused by the current pages. |
| “The app is server-backed / Supabase is wired.” | No. The default runtime is local IndexedDB. Supabase is an optional, uncommitted adapter. |

**Poster implication:** the poster says “caches data locally and synchronizes when connectivity returns.” The caching part is true; the synchronization part is not implemented. The poster also refers to “live toxicovigilance dashboards” and “regional poisoning clusters”; the current statistics page is a local aggregate dashboard and does not perform geographic cluster detection. These claims should be softened or the corresponding features must be built before they are presented as current capability.

---

## 3. What exists and is reusable

### 3.1 Application shell and delivery

- React 18 + Vite 5 + Tailwind CSS 3, Arabic RTL layout, responsive desktop/mobile shell.
- Custom service worker (`public/sw.js`) registered only in production; caches the app shell, manifest, icons, and self-hosted fonts.
- Web app manifest (`public/manifest.json`) and install icons.
- Self-hosted IBM Plex Sans Arabic and Readex Pro fonts under `public/fonts/`; no Google Fonts runtime dependency.
- Official KASHEF logo assets in `public/` (`kashif-logo.png`, `kashif-official.jpg`, icons).
- Role-aware navigation, settings, team administration, payments feature toggle.

### 3.2 Local data layer

- IndexedDB database `kashef-local`, version 1.
- Stores: `rows` (key `['_collection', 'id']`, index `by_collection`), `users` (unique `by_handle`), `meta`, `history` (auto-increment `seq`, index `by_row`), `blobs`.
- 18 collections enforced by `src/rules.json`: `labCases`, `intakeBatches`, `labResults`, `resultAudit`, `labComments`, `labReports`, `labCounters`, `substances`, `labConfig`, `payments`, `paymentLines`, `caseDocuments`, `biometricRecords`, `inventoryItems`, `inventoryMoves`, `inventoryAudits`, `cardUsage`, `tlcAnalyses`.
- Local adapter API: insert/select/update/upsert/delete, bulk insert, count, group-by, search, history, batch, live subscription.
- Append-only/freeze behavior is enforced in the proposed Supabase trigger, but **not** in the local IndexedDB adapter. Local mode relies on page/UI checks.
- Local backup/import: `src/lib/local/backup.js` exports every row and imports JSON; it intentionally excludes accounts/passwords.

### 3.3 Authentication and roles

- Local username/password accounts in IndexedDB; per-user salt + SHA-256 (UI gate, not a server security boundary).
- Four roles: `admin`, `chemist`, `data_entry`, `viewer`.
- Session snapshot in `localStorage`; default first-run admin `admin` / `admin123` with a first-run hint.
- Team admin UI supports create/update/role/reset/delete in local mode.
- Supabase auth adapter exists (email/password) but member creation/reset are unsupported stubs and require a server-side Edge Function or Supabase dashboard.

### 3.4 Domain features

- Case intake, barcode registration, seal photo capture, sample tracking.
- Analytical screening, TLC module, bulk result entry, result comments.
- Bilingual report preview and print; report snapshots.
- Reagent inventory and stock movements.
- Statistics page with local aggregation and CSV/JSON export.
- Payments feature toggle and payment records.
- User-attributed local history (`history` store); proposed Supabase `lab_history` trigger.

### 3.5 UI and charting

- `src/components/Chart.jsx` and `src/lib/svg-charts.js` render local SVG bar/line/pie/donut charts; reusable for aggregate surveillance views.
- Existing `Stat`, `SectionHeader`, toast, modal, table, and print utilities are reusable.
- `MapView.jsx` can be used only after adaptation (local assets, GeoJSON polygons, no patient markers).

### 3.6 Proposed cloud layer (uncommitted)

- `supabase/migrations/001_initial_schema.sql`: `lab_members`, `lab_rows` (JSONB), `lab_history`, RLS helpers, triggers, counter RPC, storage bucket policies.
- `src/lib/supabase/{client,auth,team,db,storage,useLive}.js`: mode-switching adapters.
- `.env.supabase.example`: template only; no real project or credentials.
- Task reports record successful `npm run build` runs, but the current audit did not rebuild.

---

## 4. Critical gaps for the Geo-Radar module

### 4.1 Geographic data and privacy

1. **No administrative geography.** There is no Egypt → governorate → markaz/district → city reference table, no boundary geometry, no codes, and no versioning. No `.geojson`/TopoJSON/shapefile exists in the repository.
2. **No PostGIS.** The proposed Supabase migration does not enable `postgis`; `lab_rows` is JSONB only.
3. **No patient geocoding.** `src/lib/maps.js` uses Nominatim/geolocation utilities and is unused. It must not be used to geocode patient addresses.
4. **No individual-marker policy.** `MapView` renders point markers; the Geo-Radar requirement forbids individual map markers.
5. **No small-cell suppression.** No minimum-count rule, complementary suppression, threshold configuration, suppression audit, or export gate exists.
6. **No privacy-preserving aggregate API.** All aggregation is client-side; raw rows are available to the browser. A viewer could inspect or export underlying rows rather than only suppressed aggregates.
7. **No geographic source separation.** Existing lab records and manual aggregate surveillance entries are not modeled separately.

### 4.2 Surveillance semantics

1. **No surveillance source model.** There is no entity for source type (`lab_case`, `manual_aggregate`, `external_feed`), provenance, collection period, or validation status.
2. **No result-class model.** Current results use free/controlled values such as `positive`, `negative`, `inconclusive`, `invalid`, and pending states. There is no explicit distinction between screening-positive and confirmed-positive.
3. **Risk of collapsing non-negative states.** Any future aggregation must never count pending, invalid, or inconclusive as negative, and must never merge screening-positive with confirmed-positive. Current statistics only count `result === 'positive'`; it does not expose the distinction.
4. **No manual aggregate entry UI or validation.** There is no form for area/period/substance/result-class counts with source and notes.
5. **No alert rules or cluster detection.** No temporal/geographic comparison, no baseline, no threshold, no alert workflow, no false-positive review.

### 4.3 Cloud adapter and schema

1. **Multi-tenant primary-key collision.** `lab_rows` uses `PRIMARY KEY (collection, id)` without `group_id`. Two groups cannot use the same logical id (for example, a shared `labConfig` id or a counter id). The adapter’s upsert conflict target is also `'collection,id'`.
2. **Counter RPC is affected by the same key.** `increment_lab_counter` uses `ON CONFLICT (collection, id)` and a `WHERE group_id = p_group_id`; a row owned by another group can block the insert/update path.
3. **No explicit group filter in reads.** `fetchCollection()` selects by `collection` only and relies on RLS. `getShared`, `updateShared`, `deleteShared`, and `history` also omit an explicit `group_id` filter. RLS is the only boundary; a policy mistake becomes a cross-tenant leak.
4. **Client-side filtering and aggregation.** `selectShared`, `selectAllShared`, `countShared`, `groupByShared`, and `searchShared` download the whole collection and filter/aggregate in the browser. This is not server-side aggregation, does not scale, and cannot enforce small-cell suppression before data reaches the client.
5. **Realtime filter lacks group.** `subscribe()` filters only by `collection`, not `group_id`; it relies on Realtime/RLS behavior.
6. **Member lifecycle incomplete.** `team.createMember()` and `team.resetPassword()` throw “use Supabase dashboard/Edge Function” errors. There is no Edge Function or admin bootstrap path in the repository.
7. **First-admin bootstrap missing.** `lab_members` insert policy requires `is_lab_admin()`, but a brand-new group has no admin row. A service-role seed or Edge Function is required.
8. **Auth metadata can overstate privilege in the UI.** `supabase/auth.js` maps `user_metadata.role` and `user_metadata.isOwner`; `useSession` treats that as owner/admin. RLS still uses `lab_members`, but the UI can show admin controls to a user whose metadata claims admin. Role display should come from `lab_members` only.
9. **No server-side export privacy.** `Statistics.jsx` exports all cases/results/comments; the JSON backup includes full patient data. There is no aggregate-only export or suppression check.
10. **No storage bucket verification.** The migration creates a private bucket policy, but no real Supabase project exists to verify it.

### 4.4 Offline and synchronization

1. **No outbox / sync queue.** Local writes are not queued for later upload; Supabase mode is online-only.
2. **No conflict resolution.** No version vectors, per-row revision, or merge policy.
3. **No offline map.** `MapView` needs external OSM tiles and unpkg CSS/marker images.
4. **No background sync registration.** The service worker caches the shell, not domain data synchronization.
5. **No cache invalidation/versioning for reference geography.** Boundary updates would need versioned assets and migration.

### 4.5 Security and operations

1. **Local mode is not a confidentiality boundary.** IndexedDB and localStorage are readable by anyone with device/browser access; local auth only gates the workflow.
2. **SHA-256 password hashing is fast.** It is acceptable only as a local UI gate; it is not suitable as a server password store. Supabase Auth should own cloud passwords.
3. **No encryption at rest for local data.** Sensitive patient data is stored unencrypted in IndexedDB.
4. **No key rotation, device revocation, or audit export controls.**
5. **No tests or CI.** No unit, integration, RLS, migration, or end-to-end tests are configured.
6. **No monitoring/alerting.** No error reporting, audit review dashboard, or backup verification.
7. **No data-retention or deletion policy.** No retention schedule, legal hold, or secure wipe procedure.

---

## 5. Recommended Geo-Radar data model (proposal only)

This is a design proposal; no migration has been created.

### 5.1 Geography reference

`admin_areas`

- `id` (stable code, e.g. `EG-ALX` / `EG-ALX-MRK-...`)
- `parent_id`
- `level` (`country`, `governorate`, `markaz_district`, `city`)
- `name_ar`, `name_en`
- `geom` (`geography(MultiPolygon, 4326)` or `geometry`)
- `valid_from`, `valid_to`, `boundary_version`
- `source`, `source_url`, `license`
- `created_at`, `updated_at`

Requirements: official CAPMAS/administrative source, versioned boundaries, no patient-address geocoding, no point markers.

### 5.2 Surveillance source and observations

`surveillance_sources`

- `id`, `group_id`, `source_type` (`lab_case`, `manual_aggregate`, `external_feed`)
- `name`, `description`, `owner`, `contact`
- `active`, `created_at`

`surveillance_observations` (manual aggregate entries)

- `id`, `group_id`, `source_id`
- `admin_area_id` (governorate/markaz/city; no address)
- `period_start`, `period_end`
- `substance_id` / `substance_code`
- `result_class` (`screening_positive`, `confirmed_positive`, `negative`, `pending`, `invalid`, `inconclusive`)
- `count`
- `denominator` (optional; population or tested count)
- `provenance` (register, lab summary, external report)
- `validation_status` (`draft`, `validated`, `rejected`)
- `notes`, `created_by`, `created_at`, `updated_at`

`surveillance_aggregates` (derived, server-side)

- `admin_area_id`, `period_start`, `period_end`, `substance_id`, `result_class`
- `count`, `denominator`
- `suppressed` (boolean), `suppression_reason`
- `complementary_suppressed`
- `source_count`, `last_computed_at`
- `privacy_rule_version`

`surveillance_releases` / `surveillance_audit`

- who viewed/exported which aggregate, at what threshold, with what filters
- suppression decisions and overrides

### 5.3 Result semantics

Keep distinct classes and never derive one from another:

- `screening_positive`
- `confirmed_positive` (requires a confirmatory method and documented result)
- `negative` (only an explicit negative result)
- `pending`
- `invalid`
- `inconclusive`

Rules:

- Pending/invalid/inconclusive must never be counted as negative.
- Screening-positive and confirmed-positive must never be merged into a single “positive” in public aggregates.
- Confirmed-positive must carry method, confirmation date, and reviewer.
- Any aggregate must show the result class explicitly.

### 5.4 Privacy rules

- Default minimum cell size: **5 observations** (configurable stricter).
- Suppress any cell below the threshold.
- Apply complementary suppression so a suppressed cell cannot be recovered by subtraction from totals.
- Apply suppression before data leaves the server; do not send raw rows to viewers.
- Re-check suppression after every filter combination and export.
- Audit every aggregate query/export with user, role, filters, threshold, and timestamp.
- Least privilege: viewer sees aggregates only; data_entry sees only their workflow; chemist/admin see case-level data as required; no raw patient data in surveillance views.
- Export only suppressed aggregates; no patient identifiers, no addresses, no individual markers.

---

## 6. Reuse / adapt / build / change

| Area | Reuse | Adapt | Build | Change |
|---|---|---|---|---|
| App shell, RTL, navigation | Yes | Add Geo-Radar nav/permission | — | — |
| Local IndexedDB and backup | Yes | Add surveillance stores/outbox if local | — | — |
| Local auth/roles | Yes for local mode | Align UI role source | — | Do not treat local auth as confidentiality boundary |
| Charts/UI | Yes | Add suppression-aware chart labels | — | — |
| Map | No as-is | Replace online tiles/markers with local GeoJSON choropleth | Boundary loader, legend, area drill-down | Remove individual markers |
| Statistics | Partial | Call server-side aggregate RPC | Suppression, denominators, result-class views | Stop client-side full-collection aggregation for surveillance |
| Supabase schema | Partial | Fix tenant key, add PostGIS/surveillance tables | RPCs, RLS, audit, Edge Function | Change `PRIMARY KEY`, conflict targets, bootstrap |
| Supabase adapter | Partial | Server-side filters/RPCs | True aggregate queries | Remove full-collection downloads for analytics |
| Auth | Partial | Member bootstrap | Edge Function for create/reset | Use `lab_members` as role source |
| Exports | Partial | Add privacy gate | Aggregate-only export | Block raw export for viewer roles |
| Tests | No | — | RLS, migration, suppression, aggregation, E2E | — |

---

## 7. Proposed sequence (for approval, not started)

1. **Phase 1A — Tenancy and security foundation.** Fix `lab_rows` key to `(group_id, collection, id)`; fix counter RPC; add explicit group filters; add first-admin bootstrap; add RLS tests; fix auth role display.
2. **Phase 1B — Geography reference.** Select official boundary source; import/validate Egypt → governorate → markaz/district → city; add PostGIS; version boundaries; add area lookup API.
3. **Phase 1C — Surveillance source model.** Add `surveillance_sources`, `surveillance_observations`, validation workflow, manual aggregate entry UI, provenance, and result-class semantics.
4. **Phase 1D — Server-side aggregates and privacy.** Add aggregate RPCs, minimum-cell suppression, complementary suppression, privacy audit, aggregate-only exports, and viewer RLS.
5. **Phase 1E — Geo-Radar UI.** Add aggregate map/choropleth, area drill-down, time filters, result-class filters, denominators, and “suppressed” states. No individual markers.
6. **Phase 1F — Alerts and analysis.** Add baseline/threshold rules, cluster signals, review workflow, and false-positive handling.
7. **Phase 1G — Offline/sync (if required).** Add outbox, conflict policy, background sync, and offline boundary assets. Otherwise keep Geo-Radar online-only and state that clearly.
8. **Phase 1H — Hardening.** Load tests, RLS penetration tests, backup/restore drill, retention/deletion policy, monitoring, and documentation.

---

## 8. Decisions required before implementation

1. **Data plane:** local-only, Supabase-only, or hybrid? If hybrid, what sync semantics and conflict policy?
2. **Boundary source:** which official CAPMAS/administrative dataset, license, version, and update cadence?
3. **Minimum cell size:** default 5? Stricter for small governorates or sensitive substances?
4. **Complementary suppression:** which totals/rows are suppressed to prevent subtraction?
5. **Confirmatory semantics:** which methods count as confirmed? Who signs off? How are screening and confirmed displayed?
6. **Manual aggregate source:** which registers/reports are allowed, who validates, and how are duplicates handled?
7. **Expected volume:** observations per month, number of areas, number of substances, query latency target.
8. **Roles and exports:** who may view aggregates, who may export, and what audit retention is required?
9. **Offline scope:** is Geo-Radar expected offline, or is online-only acceptable?
10. **Poster claims:** soften “synchronizes” and “regional clusters” now, or prioritize implementation before the conference?

---

## 9. Audit conclusion

- The original Phase 0 report remains a valid baseline for the pre-Task-3 repository, but it is stale on the current working tree.
- The local-first app shell, domain workflow, IndexedDB layer, roles, charts, and export utilities are reusable.
- The Supabase schema/adapter is useful preparation but is uncommitted, not production-verified, and not safe for multi-tenant or surveillance use without the fixes above.
- **No Geo-Radar implementation exists.** No geographic reference data, PostGIS, surveillance tables, suppression logic, alert rules, or geo UI are present.
- **No source, database, dependency, configuration, or build changes were made in this audit.**
- Implementation should not start until the decisions in §8 and the tenancy/security fixes in §7 are approved.

---

*End of current-state addendum.*
