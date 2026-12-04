---
title: "كَاشِف — Toxicovigilance Geo-Radar — Phase 0 Audit Report"
created: "2026-12-03"
status: "audit-complete-with-current-state-addendum"
audience: "PHASE 0 ONLY — NO SOURCE/DB/DERENDENCY CHANGES WERE MADE"
---

# KASHEF — Toxicovigilance Geo-Radar

## Phase 0 — Repository Audit & Technical Architecture Assessment

**Auditor role-set:** senior software architect · forensic toxicology informatics engineer · epidemiological surveillance specialist · geospatial engineer · database architect · cybersecurity reviewer.

**Scope:** read-only inspection of the existing KASHEF application repository (`C:\Users\lap-tech\Desktop\Kashef App`). **No source files, database tables, migrations, dependencies, configurations, or builds were modified or created.** This document is a written deliverable only.

> **Current-state addendum — 2026-12-04.** This report records the 2026-12-03 baseline. The working tree now contains uncommitted Phase 2 preparation work (Supabase schema/adapter, offline module replacements, and an emptied transactional seed). Some statements below are therefore historical, not current. See [`phase0-audit-current-state.md`](./phase0-audit-current-state.md) for the verified delta and the corrected findings. No Geo-Radar source implementation has started.

---

## 1. Executive Summary

KASHEF (`كَشمِف` — "The Detector") is a **react-phonegap/Whacka local-first PWA** for a poison-information & forensic toxicology laboratory (the "application" is actually a pharmacy lab, but the codebase is built around forensic toxicology cases). It already carries a full lab workflow: case intake, sample tracking, result entry, commenting rules, report snapshots, and local export. It has **no geographic surveillance module** and **no toxicity/geo-radar capability** today.

**Key findings:**

1. **The app is local-first, not server-backed.** `src/lib/db.js` re-exports `src/lib/local/db.js`, which persists to **IndexedDB** (`src/lib/idb.js`). Pages never touch a database driver directly. The `supabase-js` dependency is imported by the build (for the optional future Supabase replacement), but the running app uses the local adapter.
2. **Supabase exists as an unused seam.** `@supabase/supabase-js` is in `package.json`, and a full Supabase JWT-management library (`src/lib/_supabase-token.js`) is already wired. This is the cleanest, lowest-risk path to upgrade from local IndexedDB to a shared server DB in Phase 1.
3. **Geo capability already exists.** `src/components/MapView.jsx` uses **Leaflet + OSM tiles** (loaded dynamically, no API key), and `src/lib/maps.js` provides geocoding, reverse geocoding, distance, and location-watching utilities. React-Leaflet is also a declared dependency.
4. **Domestic reference data exists in code.** `src/constants.js` contains a `SUBSTANCES` catalog (100+ substances across groups), `TEST_CARDS`, `PROFILE_KEYS` (civilian/prosecution/emergency), `DEFAULT_PROFILES`, `DEFAULT_SAMPLES`, `DEFAULT_AUTHORITIES`. This is directly reusable as the Geo-Radar `SubstanceCatalog`.
5. **The app ships seed-data only.** `src/seed/*.json` + `_exported_data/*.json` are the only stored records. There is no schema/migration system, no server schema, and no config store for administrative areas.
6. **Audit logging exists in-app** (`src/pages/AuditLog.jsx`, `src/lib/db.js` has a local `history` IndexedDB store) but is local-only and not yet a shared `SurveillanceAuditLogs` entity.

**Bottom line:** The Geo-Radar module is feasible in a **single, coherent stack contract**: keep the existing React+Tailwind+RTL+Leaflet+local-IndexedDB-first architecture, layer in a shared Supabase/Postgres data plane, and add a new set of surveillance entities + a geographic dashboard. Phase 0 (this document) deliberately stops at design; implementation awaits explicit approval.

---

## 2. Actual Technology Stack

| Concern | Actual value | Source |
|---|---|---|
| Frontend framework | **React 18.2** (`react`, `react-dom` ^18.2.0) | `package.json` |
| Router | **React Router DOM v6** (`react-router-dom` ^6.21.0) | `package.json` |
| Build | **Vite 5** + `@vitejs/plugin-react` | `package.json`, `vite.config.js` |
| Styling | **Tailwind CSS 3** + PostCSS + `index.css` | `package.json`, `tailwind.config.js`, `postcss.config.js` |
| Language | **JavaScript (ESM)**; React JSX (`.jsx`); no TypeScript in the tree | |
| State / live queries | Local-first `useLive`/`useLiveShared` on IndexedDB | `src/lib/useLive.js` → `src/lib/local/useLive` |
| Auth | Local first (`src/lib/local/auth`), seeded from `session-store`; **Supabase token manager already present** (`_supabase-token.js`) | `src/lib/auth.js` |
| Team / roles / permissions | Local `team` adapter with `ROLES`, `ROLE_LABEL`, `allow()` guard in `App.jsx` | `src/lib/team.js`, `src/constants.js` |
| DB engine (current) | **IndexedDB** (`idb.js`) via `src/lib/local/db.js` | `src/lib/db.js` re-export |
| Charting (UI) | Inline **SVG** chart (`src/lib/svg-charts.js`) consumed by `Chart.jsx`; also `react-chartjs`? No — `Chart.jsx` uses `chartSvg` | `src/components/Chart.jsx` |
| Mapping | **Leaflet 1.9.4 + react-leaflet 4.2.1** declared; `MapView.jsx` uses Leaflet directly | `package.json`, `src/components/MapView.jsx` |
| Maps service | Free **Nominatim** (OSM) geocoding, reverse geocoding, Haversine distance, geolocation | `src/lib/maps.js` |
| Export / reporting | `docs.js` → PDF/PPTX/DOCX/XLSX generation (server-side); local Excel/JSON export in `Statistics.jsx`; `download.js`; `print.js` | `src/lib/docs.js` |
| Files / storage | `storage.js` (private upload) | `src/lib/storage.js` |
| Offline / sync | **Local-first IndexedDB + service worker** (`public/sw.js`); `useOffline.js` | repo |
| Push / realtime | `push.js`, `realtime.js`, `_realtime-*.js` (Supabase Realtime) | repo |
| Camera / barcode / scanning | `src/components/BarcodeScanner.jsx`, `PhotoCapture.jsx`, `FaceCamera.jsx`, etc. | repo |
| QR | `qrcode.react` | `package.json` |
| Localization | Full **RTL Arabic** (`dir="rtl"`, `lang="ar"`) throughout UI; `ar-EG` dates | `App.jsx`, `constants.js` |
| Emoji / fonts | Self-hosted IBM Plex Sans Arabic + Readex Pro (no external font req) | `public/fonts/`, `index.css` |

**Deployment config:** `.env` points at `https://whacka.app` (the Whacka platform) with `VITE_SUPABASE_URL=https://api.whacka.app`. Note the README states Whacka's servers stop **2026-12-16** — after which this app can no longer reach platform services; a self-hosted/standalone data plane (recommended for this module) is urgent and aligns with Phase 1.

---

## 3. Repository Structure

```
Kashef App/
├── index.html
├── package.json / package-lock.json
├── vite.config.js / tailwind.config.js / postcss.config.js
├── .env / .env.example / .gitignore
├── README.md
├── public/                      # static assets, fonts, icons, sw.js, manifest
│   ├── fonts/ (self-hosted)
│   ├── icons/, kashif-logo.png, manifest.json, sw.js
│   └── favicon*.png
├── src/
│   ├── App.jsx                  # router, shell, nav, role guards
│   ├── main.jsx
│   ├── index.css
│   ├── constants.js             # SUBSTANCES, TEST_CARDS, profiles, statuses, etc.
│   ├── data.js                  # seed + case/result/comment/report functions
│   ├── finance.js
│   ├── results.js
│   ├── intake.js
│   ├── seed/                    # seed JSONs (labCases, labResults, …, substances)
│   ├── components/              # MapView, Chart, BarcodeScanner, ui.jsx, …
│   ├── pages/                   # Dashboard, Cases, CaseDetail, Statistics, …
│   └── lib/                     # db, local/db + idb, useLive, maps, docs, spreadsheet, …
└── _exported_data/              # seed exports (CSV + JSON) — NOT the live DB
```

There is **no `docs/` directory**, no migrations directory, and no server-side code (no `server/`, no `api/`, no `prisma/`, no `knex/`, no `ormconfig`). All code is client-side. The only "database" is IndexedDB in the user's browser/device.

---

## 4. Existing Database Assessment

**Engine:** IndexedDB, local to each browser/profile. No server schema, migrations, or ORM exist. `src/lib/db.js` (the public surface used by pages) re-exports `src/lib/local/db.js`; the `db` object exposes:

- `insertShared / insertManyShared`
- `selectShared / selectAllShared / getShared`
- `updateShared / upsertShared / deleteShared`
- `incrementShared`
- `countShared / groupByShared / searchShared`
- `batch / history`
- `subscribe` (no-op stub)

**Key property of the storage model:** records are stored as `{ _collection, id, createdAt, updatedAt, _groupId, _createdBy, ...fields }` in a single `rows` object store keyed by `[collection, id]`. Collections are implicit (the `_collection` field), not physical tables.

**Relevant "tables"/"collections" and their fields (as observed in `src/seed/*.json`):**

### labCases (`_collection: 'labCases'`, store `rows`)
Observed fields in `labCases.json`:
- `id`, `createdAt`, `updatedAt`, `visibility`, `groupId`, `_createdBy`
- `notes`, `caseNo`, `internalId`, `serial`, `serialPeriod`, `reportNo`
- `gender`, `patientName`, `patientAge`, `nationalId`, `patientAge`
- `status` (draft / results_entered / reviewed / approved)
- `regDate`, `submittedAt`, `submittedByName`, `resultsStatus`
- `batchId`, `batchNo`, `org`, `refNo`, `refDate`
- `samples` (array, e.g. `["بول"]`)
- `authority` (مدني / نيابة / طوارئ)
- `testIds` (array)
- `summary` (nested aggregate: `total`, `pending`, `recorded`, `valid`, `invalid`, `negative`, `positive`, `inconclusive`, `notPerformed`, `positiveList[]`)
- `approvedAt`, `approvedBy`

### labResults (`_collection: 'labResults'`)
Observed fields in `labResults.json`:
- `caseId`, `substanceCode`, `group`, `nameEn`, `nameAr`, `method`, `result` (positive/negative/inconclusive/invalid/not_performed), `remark`, `frozen`, `testCodes[]`, `resultAt`, `resultBy`, `createdAt`, `updatedAt`, `_groupId`, `_createdBy`

### labComments (`_collection: 'labComments'`)
- `caseId`, `text`, `ruleId`, `approved`, `createdAt`, `updatedAt`, `_createdBy`, `approvedByName`

### labReports (`_collection: 'labReports'`)
- `caseId`, `internalId`, `reportNo`, `generatedAt`, `snapshot` (nested `lab`, `case`, `results[]`, `comments[]`)

### labConfig (`_collection: 'labConfig'`)
- `id` = `lab` / `numbering` / `options` / `profiles`; `data` = nested config object

### labCounters (`_collection: 'labCounters'`)
- `id` = `counter-<period>` (e.g. `counter-2026-11`), `period`, `last`

### substances (`_collection: 'substances'`)
- Seeded from `SUBSTANCES` in `constants.js`; fields `code`, `group`, `tests[]`, `nameAr`, `nameEn`.

**Primary/foreign keys:** No enforced keys in IndexedDB. `labResults.caseId` → `labCases.id` is the only relationship, and it is semantic only. Unique constraints are enforced client-side (e.g., `addResultRows` dedups by `substanceCode` within a case). The only ID bookkeeping is the `labCounters` "counter-<period>" row used to mint `reportNo`.

**Indexes:** None declared. `groupByShared` / `selectShared` do in-memory filters + sorts across the full collection (client-side `rowsFor`). Performance degrades as data grows (see §14).

**Data integrity constraints:** Business rules live in application code (`data.js`), not the storage layer:
- `labResults` dedup by `caseId + substanceCode`
- `reportNo` minted from an atomic increment of `labCounters.last` (`takeReportNumber`)
- `addResultRows` skips already-existing substances
- `summarizeResults` derives counts from `result` field; `not_performed` and empty `result` are **not** treated as negative
- `pending`/`inconclusive`/`invalid` are never collapsed into "negative"

**Missing fields relevant to surveillance (to be added by the module):**
- Administrative governance: **governorate → markaz → city** (no existing field)
- Source taxonomy: **surveillance source** (existing lab record vs. manual aggregate) — no existing field
- Result provenance: `method` exists, but no **test-panel**, **confirmatory vs. screening** flag, or **specimen type** beyond `samples`
- Privacy: no **data-quality flags**, no **cell-size / suppression** markers, no **source record id** linking back to an individual case
- Temporal: no per-day or per-week granular observation timestamps for early-warning (only `regDate` and `resultAt`)
- Entity: no standalone **substance detection event** entity with `quantity`, `concentration`, `method`, `confirmatory` flag

---

## 5. Existing Data Mapping

The module reuses the **lab result as the atomic detection event**. The mapping between existing concepts and the proposed surveillance model:

| Existing concept | Proposed surveillance role | Existing fields used | New fields proposed |
|---|---|---|---|
| `labCases` | **Individual case** (source B: manual aggregate entries are anonymous; source A cases stay individual but are **not geocoded**, only linked to admin area) | `id`, `reportNo`, `regDate`, `status`, `authority`, `samples` | `surveillanceSource: 'lab_record' \| 'manual'`, `adminAreaId`, `groupCount` (number of distinct substances detected) |
| `labResults` | **Detection event / element of `SurveillanceSourceRecords`** | `substanceCode`, `result`, `method`, `testCodes`, `caseId`, `resultAt` | `sourceId` (link to source), `sourceType` ('lab_record' \| 'manual'), `confirmatory` (bool, default false for screening/immuno), `groupCount` |
| `labComments` | **Alert/notification source** + manual-entry provenance | `caseId`, `ruleId`, `approved`, `text` | reuse for `AlertInvestigations` notes |
| `labReports` | **De-identified export snapshot** | `snapshot.case`, `results[]` | reuse for aggregate export (never individual) |
| `labConfig` | **Surveillance config**: thresholds, suppression rules, alert-rule catalog, admin-area hierarchy | `lab`, `numbering`, `options`, `profiles` | `surveillanceRules`, `alertRules`, `smallCellThreshold` |
| `substances` | **SubstanceCatalog** | `code`, `group`, `tests[]`, `nameAr`, `nameEn` | add `category` (drug/toxin/metal/etc.), `typicalSampleType` |
| `labCounters` | **Renewable series for aggregate counters** (needed for trends) | `period`, `last` | add `series` = `daily`/`weekly`/`monthly` |

**Mapping rules to preserve:**
1. **Pending, invalid, inconclusive are never negative.** Existing `summarizeResults` already enforces this; the module must re-use that function and must not merge `inconclusive` into `negative`.
2. **Screening-positive ≠ confirmatory-positive.** `labResults.result === 'positive'` is a generic flag; the module must add a `confirmatory` field and never add a screening-positive to "confirmed positive" counts. Sources A and B remain distinguishable via `sourceType`.
3. **Individual addresses are never geocoded or exposed.** Geography attaches to the *case*, never to an address string. Individual-level markers are disabled for surveillance views; only aggregated counts per administrative unit appear.

---

## 6. Existing Component Reuse Assessment

| Component | Path | Current purpose | Functional? | Reusable? | Required modifications |
|---|---|---|---|---|---|
| `MapView.jsx` | `src/components/MapView.jsx` | Leaflet map with markers, popups, click handlers | Yes | **Directly reusable** for the geo dashboard | Add **no-marker aggregate mode** (choropleth/heat layer), admin-unit selection, source filtering; decouple from `db` so the dashboard calls `db` for aggregate rows |
| `Chart.jsx` + `svg-charts.js` | `src/components/Chart.jsx`, `src/lib/svg-charts.js` | SVG bar/hbar/donut/line | Yes | **Reusable** for trends, age/gender, substance frequency | Wrap as donut/bar for per-governorate counts; support stacked/time-series series |
| `Statistics.jsx` | `src/pages/Statistics.jsx` | Local stats + Excel/JSON export | Yes | **Reusable** as the analytics shell | Rework queries to aggregate from surveillance entities; restrict export to de-identified aggregates |
| `docs.js` (PDF/PPTX/DOCX/XLSX) | `src/lib/docs.js` | Server-side document generation | Yes | **Reusable** for official bulletins/reports | Create aggregate-only report specs; never pass individual records |
| `spreadsheet.js` (readSpreadsheet) | `src/lib/spreadsheet.js` | Server-side parse of uploaded .xlsx/.csv | Yes | **Reusable** for manual aggregate **import** (source B) | Required for manual aggregate data entry UI |
| `download.js` | `src/lib/download.js` | File download | Yes | **Reusable** | |
| `auth.js` + `local/auth` | `src/lib/auth.js`, `src/lib/local/auth` | Auth | Yes | **Reusable** | Add `surveillance` scope/role guards in Phase 1 |
| `useOffline.js` | `src/lib/useOffline.js` | Offline | Yes | **Reusable** as the sync backbone for aggregates | Required for synchronized manual aggregates |
| `docs.js` `pdfFromElement` | `src/lib/docs.js` | On-screen element → PDF | Yes | **Reusable** for printable reporting sheets | |
| `MapView` (react-leaflet) | `src/components/MapView.jsx` | Leaflet core | Yes | N/A (leaflet already used) | — |
| `TeamAdmin` | `src/components/TeamAdmin.jsx` | Role management | Yes | **Reusable** for surveillance role grants | Add `surveillance_admin` role |
| `CaseDetail`, `ResultsTable`, `ResultToggle` | `src/components/*.jsx` | Case result UX | Yes | **Reusable** for source-A detail | Must add `confirmatory` + `sourceType` controls |
| `AuditLog` | `src/pages/AuditLog.jsx` | Local audit log | Yes | **Reusable** as visual proof of local logging | Upgrade to shared `SurveillanceAuditLogs` |
| `Intake`, `IntakeBatch`, `NewCase` | `src/pages/*.jsx` | Case intake | Yes | **Reusable** for manual-aggregate entry UI | Add source-type + administrator area pickers |

**Components NOT in the repo (do not fabricate):** no existing geocoding admin-ui, no choropleth, no suppression rule editor, no alert-rule builder, no HWY+ / Cusum chart. These are new build items (§12, §17).

---

## 7. Geographic Data Requirements

Compliance constraints (**hard requirements**):

1. **Geographic scope is Egypt only**, hierarchical: **Governorate → Markaz (district) → City / approved locality**.
2. **Verified administrative references only.** Geocoding must **not** be used to resolve individual patient addresses. Individual-level markers are **never** shown on the surveillance map. Only **aggregated counts** per administrative unit are mapped.
3. Source A (lab records) attaches geography at the **case/area level**, not the address level. Source B (manual aggregates) is entered **directly** as counts per administrative unit; it has no individual-level data by definition.

**Data that must exist before the dashboard can render:**

- A **governorate → markaz → city** reference table with ISO-compatible Egyptian administrative codes (CIA World Factbook / CAPMAS / official open databases) — **must be external reference data, manually vetted**; the app must not geocode on demand.
- Optional: **region geojson** (Egypt governorate → markaz → city boundaries) for choropleth rendering. Leaflet with OSM tiles already gives base maps; boundary polygons are the only new geospatial asset needed.
- **Source differentiation** retained through `sourceType` on every surveillance record.

**Verified references (recommended sources):** CAPMAS (Central Agency for Public Mobilization and Statistics) administrative divisions; Egyptian government open data portals; UN OCHA/gazetteer. A local, versioned reference file (e.g., `src/lib/admin-egypt.json`) should be checked into the repo (without any individual-level or address data) and treated as a controlled reference that a lab admin can replace.

---

## 8. Privacy & Security Assessment

### Baseline strengths already present
- **Role-based access control** exists (`ROLES`, `ROLE_LABEL`, `App.jsx` `allow()` guards).
- **Local-first design** means no individual-level data is ever transmitted unless the operator explicitly opts into a shared data plane — a strong default posture.
- **Audit logging exists** (`db.history`, `AuditLog` page).
- **National ID masking** is implemented (`maskNationalId` in `data.js`).
- **Export privacy**: `Statistics.jsx` already masks the national ID by default; backup JSON is `private: true` in storage.

### Gaps against the assessment checklist
| Requirement | Status | Gap | Recommended mitigation |
|---|---|---|---|
| RBAC | Partial | Roles are flat, no `surveillance_*` scope, no row-level source filtering | Add `surveillance_admin` + `surveillance_viewer` roles; gate surveillance routes |
| Least privilege | Partial | No per-entity permissions (e.g., only source-A aggregates viewable) | Row/column-level RBAC on surveillance entities in Phase 2 |
| Data minimization | **Critical gap** | Individual records can be exported (Excel/JSON already do); geo dashboard would attach admin area to cases | Enforce a **surveillance-only export** that carries no individual identifiers; audit trail for any export |
| Separation of patient records ↔ aggregates | Partial | No distinct surveillance entity separation yet | New entities (`SurveillanceAggregates`, `ManualSurveillanceEntries`) isolated from lab `labCases`/`labResults` |
| Small-cell suppression | Not implemented | No suppression logic exists | Implement small-cell suppression (target: **<5 observations**, configurable stricter thresholds) |
| Complementary suppression | Not implemented | No overlap/anomaly suppression | Detect overlapping filters that inflate counts; suppress or flag |
| Export privacy | Partial | Bulk Excel/JSON export exposes individuals | Add an explicit **de-identified export** path that only exposes aggregates |
| Audit logging | Partial | Local-only, not shared | Upgrade to shared `SurveillanceAuditLogs` |
| Secure API authorization | Not yet applicable | No server API exists today | When the data plane is added, use short-lived tokens, RLS, and never client-issued admin keys |
| Inference attack (overlapping filters) | Not addressed | Aggregation across overlapping admin levels can re-identify | Statistical disclosure control (suppression + threshold) + access logging |

### Small-cell suppression (target)
> **Initial target: fewer than 5 observations** per cell, with configurable stricter thresholds.  
> Threshold alone does **not** guarantee anonymization — disclosure can still occur via combination attacks (small-cell suppression is necessary, not sufficient). **Mitigations:**
> - Suppress any cell with observation count < N (configurable, default 5).
> - Complementary suppression: flag overlapping cells that, when combined, can infer a specific individual (e.g., "one person in a tiny markaz with a rare substance").
> - **Statistical review signals only**: alerts are pre-declaration signals; human expert review is mandatory.
> - Never cross the boundary: provide only **aggregate** numbers, never individual-level rows, in surveillance views.

### Inference attacks through overlapping filters
The UI must not allow a chain of overlapping filters that collapses an aggregate to a single individual (e.g., filter by governorate → markaz → city → substance → date → source). **Mitigation:** hard-cap the number of filter dimensions; monitor filter-size after each selection; refuse selections that would reduce an aggregate below the suppression threshold; log all surveillance queries for audit.

---

## 9. Statistical Architecture Assessment

**Current tech stack** (`React` + local `IndexedDB` + **no server computation**): all aggregation is **client-side in memory** (`groupByShared`, `countShared` iterate the full collection). This is acceptable **only** for small datasets and is the single biggest architectural risk for surveillance.

**Requirements to support:** server-side aggregation, time-series analysis, positivity-rate calculations, historical baselines, Poisson/negative-binomial models, control charts, EWMA/CUSUM.

**What's practical today:** nothing server-side exists. The module must **add** a data plane (recommended: **Supabase Postgres + PostGIS**, reusing the existing `supabase-js` dependency and the `_supabase-token.js` token layer). Upgrading from local IndexedDB → Supabase Postgres is the **lowest-risk upgrade path** because:
- The `db` public surface (`insertShared`, `selectShared`, `groupByShared`, `countShared`) can be swapped; pages do not change.
- `_supabase-token.js` already manages JWTs, refresh, guest-token, and realtime; it is the bridge.
- `_supabase-token.js` already handles the app's cell/key model.

**Statistical model recommendations (practical for the current scale + future):**

1. **Server-side aggregation layer** (Postgres): `groupBy` over a date-truncated dimension, e.g. daily aggregates per governorate → later weekly/monthly. This is the "server-side aggregation" prerequisite for everything else.
2. **Positivity rate** = confirmed_positives / (confirmed_positives + confirmed_negatives), **never** including screening positives, never including pending/invalid/inconclusive.
3. **Historical baselines**: maintain a per-substance/per-governorate rolling baseline (e.g., prior 28/90-day mean). Below a minimum cell size, **do not compute a rate** (insufficient data).
4. **Poisson / Negative Binomial**: these require enough events that the distribution is estimable. **Do not recommend deploying a model** until the baseline cell-size requirement is met and assumptions are checked. The data will start sparse; Poisson/NB are **medium-term** capabilities.
5. **Control charts / EWMA/CUSUM**: only if the rate series is monthly+ with a stable baseline; otherwise **statistical-control signals are not appropriate** at small cell sizes.
6. **Practical sequencing:** daily/weekly counts → **rate dashboards** → **baselines** → **control limits** → **Poisson/NB alerts**. Each stage gates on a minimum-data rule.

**Statistical guardrails (hard rules to encode in the UI/business logic):**
- Never display a rate where the denominator is below the minimum cell size.
- Never merge `screening`-positive with `confirmatory`-positive counts.
- Never treat `inconclusive`/`invalid`/`not_performed` as negative.
- Alert is a **statistical review signal**, not an outbreak declaration; **human expert review mandatory**.
- Suppression must guarantee the displayed numbers cannot be re-identified (see §8).

---

## 10. Proposed Geo-Radar Data Model

The module introduces **surveillance-specific entities** that sit **on top of** the existing lab records — they do **not** replace them. Existing lab records (source A) remain individual; they are linked to administrative areas and re-aggregated. Source B (manual aggregates) is stored separately and is fully anonymized by construction.

### 1. AdministrativeAreas
Standard Egyptian administrative hierarchy.
- **Purpose:** verified reference of governorate → markaz → city; the map's geographic domain.
- **Important fields:** `id`, `level` (`governorate`/`markaz`/`city`), `code` (CAPMAS-style), `nameAr`, `nameEn`, `parentId` (null for governorate), `centroidLat`/`centroidLng` (optional, for map centering only), `metadata` (CSV for reference boundaries).
- **Relationships:** `parentId` → itself (self-referencing hierarchy); many surveillance records reference `governorateId`/`markazId`/`cityId`.
- **Indexes:** `code` (unique), `parentId` + `level`, `nameAr` (trigram/hash for search).
- **Privacy implications:** reference data only; contains **no** individual data. Fine to share within the lab.
- **Required?** **Yes** — it is the map's "grid."

### 2. SubstanceCatalog
Extends the existing `SUBSTANCES` list in `constants.js` (100+ substances) with programmatic fields.
- **Purpose:** controlled vocabulary of detected substances; drives filtering and alerts.
- **Important fields:** `code` (PK, matching existing `substances.code`), `nameAr`, `nameEn`, `group`, `category` (drug/toxin/metal/therapeutic/etc.), `typicalSampleType`, `confirmatoryMethods[]` (methods that produce confirmatory results).
- **Relationships:** one-to-many `SurveillanceSourceRecords.substanceCode` → this table.
- **Indexes:** `code` (unique), `group`, `category`.
- **Privacy implications:** none beyond the lab's own catalog.
- **Required?** **Yes** (already mostly present in `constants.js`; formalize as a table).

### 3. SurveillanceSourceRecords
The unified "observation event" lineage: for source A it's derived from `labResults`; for source B it's a manual aggregate event.
- **Purpose:** keeps source A (individual-linked) and source B (manual aggregate) **distinguishable**.
- **Important fields:** `id`, `sourceType` (`lab_record` \| `manual`), `caseId` (nullable — only for `lab_record`), `governorateId`, `markazId`, `cityId`, `substanceCode`, `method`, `result`, `confirmatory` (bool; false for screening), `obsCount` (integer count of underlying observations; 1 for lab_record, n for manual), `createdAt`, `updatedAt`, `sourceId` (link back to the originating entity).
- **Relationships:** `substanceCode` → `SubstanceCatalog`; admin IDs → `AdministrativeAreas`; for `lab_record`, `caseId` → `labCases`.
- **Indexes:** `(sourceType, createdAt)`; `(governorateId, substanceCode, createdAt)`.
- **Privacy implications:** for `lab_record`, keep `caseId` **non-displayed** in surveillance views; for `manual`, `obsCount` is already aggregate. **Never** join `manual` back to individuals.
- **Required?** **Yes** — it is the provenance lever for source differentiation.

### 4. SurveillanceAggregates
Pre-computed, time-truncated aggregate cells (the cells the map and charts render).
- **Purpose:** fast, immutable-at-write aggregate views for the geo dashboard.
- **Important fields:** `governorateId`, `markazId`, `cityId`, `substanceCode` (nullable), `date` (truncated day/week/month, a `date_trunc` column), `sourceType`, `obsCount`, `confirmedPositiveCount`, `confirmedNegativeCount`, `screeningPositiveCount`, `inconclusiveCount`, `negativeCount` (excluding screening), `computedAt`, `status` (`valid`/`suppressed`/`missing`).
- **Relationships:** many-to-one admin + substance; also `sourceType`.
- **Indexes:** composite `(date, governorateId)` with `substanceCode` included; `(date, sourceType)` for cross-source comparison.
- **Privacy implications:** this is the **only** table shown to the map/charts. **Cell suppression** must be applied on write or read (set `status='suppressed'` when count < threshold).
- **Required?** **Yes** — without precomputed aggregates, the UI would aggregate live and risk `N+1`/performance issues and inconsistent numbers.

### 5. ManualSurveillanceEntries
Entry for source B: manual, anonymized, aggregate surveillance statistics.
- **Purpose:** allow manual entry of aggregate surveillance numbers (e.g., from CAPMAS or manual weekly tallies) that is clearly separated from individual lab records.
- **Important fields:** `entryId`, `governorateId`/`markazId`/`cityId`, `date` (truncated), `substanceCode` (nullable), `obsCount`, `confirmedPositiveCount`, `confirmedNegativeCount`, `source` (string describing the manual source), `notes`, `createdAt`/`updatedAt`, `approved` (bool).
- **Relationships:** to `AdministrativeAreas` + `SubstanceCatalog`.
- **Privacy implications:** **fully anonymized by construction** — no individual link. This is the safest source to expose widely.
- **Required?** **Yes** — it realizes "source B" separation and gives the module a non-lab data path.

### 6. AlertRules
Configurable detection rules.
- **Purpose:** define what counts as an early-warning statistical signal.
- **Important fields:** `ruleId`, `nameAr`, `substanceCode` (nullable), `governorateId`/`markazId`/`cityId` (nullable = global), `operator` (`gt`/`lt`/`change_from_baseline`), `threshold`, `window` (`daily`/`weekly`/`monthly`), `comparison` (`vs_previous_period`/`vs_baseline`), `severity`, `notificationTo` (array of role/email), `active`, `createdAt`, `updatedBy`.
- **Relationships:** to `SubstanceCatalog` + `AdministrativeAreas`.
- **Privacy implications:** rules are config only.
- **Required?** **Yes** — needed for Phase 4 alerts.

### 7. SurveillanceAlerts
Evaluated/active alert instances.
- **Purpose:** persisted list of statistical review signals, **never** outbreak declarations.
- **Important fields:** `alertId`, `ruleId`, `anchor` (date + area), `metric` (e.g., "positivity_rate"), `observed`, `expected`/`baseline`, `zScore`/`pValue` (optional, if computable), `generatedAt`, `status` (`active`/`reviewed`/`acknowledged`/`closed`), `reviewerId`, `reviewNote`, `createdAt`, `updatedAt`.
- **Relationships:** to `AlertRules`; `reviewerId` → user.
- **Privacy implications:** none beyond the alert config.
- **Required?** **Yes** — needed for Phase 4.

### 8. AlertInvestigations
Human expert review workflow for each alert.
- **Purpose:** mandate human review of every alert before any public declaration.
- **Important fields:** `investigationId`, `alertId` → `SurveillanceAlerts`, `reviewerId`, `status` (`open`/`in_progress`/`resolved`/`escalated`), `findings`, `conclusion` (`confirmed_outbreak` \| `false_alarm` \| `insufficient_data`), `actionedBy`, `actionedAt`, `createdAt`, `updatedAt`.
- **Relationships:** to `SurveillanceAlerts`; `reviewerId` → user.
- **Privacy implications:** none.
- **Required?** **Yes** — enforces the mandatory-human-review requirement.

### 9. DataQualityLogs
Observations of data quality (missing admin area, invalid result, suppressed cell, etc.).
- **Purpose:** track and report on the quality/maintenance of the surveillance dataset.
- **Important fields:** `logId`, `recordId` (optional), `recordType`, `issue` (`missing_area` \| `invalid_result` \| `suppressed_cell` \| `missing_confirmatory` \| `timestamp_inconsistent`), `detail`, `severity`, `resolved`, `createdAt`, `updatedAt`, `attachedBy`.
- **Relationships:** optional links to any surveillance entity.
- **Privacy implications:** none.
- **Required?** **Recommended** — data quality is a surveillance requirement.

### 10. SurveillanceAuditLogs
Shared, append-only audit trail for all surveillance reads/writes and disclosure events.
- **Purpose:** replace local-only `db.history` with a shared audit log; records access to aggregate data.
- **Important fields:** `auditId`, `actorId`, `action` (`select`/`insert`/`update`/`delete`/`export`/`suppress`), `targetType`, `targetId`, `filterSignature` (hash of the filter used — for inference tracking), `resultRowsAffected`, `assayedAt`, `createdAt`.
- **Relationships:** actor → user.
- **Privacy implications:** audit log is sensitive; **protect it** with its own RBAC and masking of actor names.
- **Required?** **Yes** — audit logging is a hard requirement; must be shared.

---

## 11. Proposed API Architecture

The module does **not** add a new API; it upgrades the existing `db` surface (`src/lib/db.js` → `src/lib/supabase/db.js`) to a shared Postgres/Supabase plane while keeping the same surface. The new Supabase DB lives in a separate **schema** (e.g., `surveillance`).

| Concern | Proposed implementation |
|---|---|
| Data plane | **Supabase Postgres + PostGIS** (reuse `@supabase/supabase-js` + `_supabase-token.js`; keep local-indexeddb as the offline cache/synced store). |
| New collections/tables | The 10 surveillance entities above (§10), in the `surveillance` schema. |
| Local-first cache | Keep `src/lib/local/db.js` (IndexedDB) as the offline store; add a sync layer (`useOffline.js` currently provides this) that upserts surveillance entities to Supabase. |
| Server-side aggregation | Postgres `date_trunc` + `group by` (e.g., daily per governorate) exposed as a PostgREST view or RPC. |
| Raster/geo | PostGIS `ST_SetSRID`/`ST_Contains` for governorate/markaz/city containment; leaflet for rendering. |
| Auth | Supabase JWT (via `_supabase-token.js`); RLS policies scoped to `groupId`, `sourceType`, role, and `*_id`. |
| Notifications | Same `push.js` channel; alert delivery through `SurveillanceAlerts` changes. |
| API contract | **No new endpoint surface required** — the `db.js` re-export swap keeps pages unchanged; new RPCs are additive. |

**Recommended new RPCs** (additive, additive only to the `db` surface):
- `surveillance.insert_manual_aggregate(entry)` — source B entry.
- `surveillance.aggregate(governorateId, dateStart, dateEnd, {sourceType?, substanceCode?, resolution})` — live aggregation.
- `surveillance.alert_rules.list_active()`, `surveillance.alerts.list_unreviewed()`.
- `surveillance.suppress_cell(governorateId, substanceCode, date)` — cell-level suppression.
- `surveillance.audit.list(filterSignature, from, to)`.

---

## 12. Proposed UI Structure

New routes (added to the existing router shell in `App.jsx`):

| Route | Component | Purpose |
|---|---|---|
| `/epidemic` (placeholder) | `GeoRadarDashboard` | Map + aggregate controls, source toggle, time range, governorate/markaz/city drill-down |
| `/epidemic/analysis` | `AnalyticsPage` | Charts: counts, positivity rates, trends, by substance/area/date |
| `/epidemic/alerts` | `AlertsPage` | List of `SurveillanceAlerts`, one-click "review" → `AlertInvestigations` |
| `/epidemic/alerts/:id` | `AlertInvestigation` | Human review form (mandatory); conclusion, findings, action |
| `/epidemic/manual` | `ManualEntryPage` | Source B manual aggregate entry form |
| `/epidemic/manual/:id` | `ManualEntryDetail` | Review/approve manual entries |
| `/epidemic/data-quality` | `DataQualityPage` | Data quality log list and resolution |
| `/epidemic/diagnostics` | `DiagnosticsPage` | Filter-size monitor, suppression status, cell-size validation |
| `/epidemic/settings` | `SurveillanceSettingsPage` | Thresholds, alert rules, admin-area reference management |

**Reused UI components:** `MapView`, `Chart`, `Stat`, `SectionHeader`, `StatusPill`, `Toast`, `EmptyState`, `btn-*` styles from `components/ui.jsx`.

**Layout notes:**
- RTL Arabic throughout (matching the app).
- Dashboard strips (Stat cards + drill-down map + filters) mirror the existing `Dashboard.jsx` style.
- Map must have **two modes**: "individual cases" (source A, with explicit user consent to show links to individuals — **opt-in**, default **off**) and "aggregate only" (source A + B, the default and the surveillance default).
- Filters: governorate → markaz → city (hierarchical, not all independent), date range, source (A/B), substance, status. Each filter selection **reduces** the aggregate, and the UI shows the resulting cell count so the user sees when a filter becomes too small (see §14).

---

## 13. Dependency Requirements

**No new packages required to start.** All needed client-side capabilities already exist:
- Mapping: `leaflet` + `react-leaflet` (declared).
- Charts: `Chart.jsx` + `svg-charts.js`.
- Document export: `docs.js` (PDF/PPTX/DOCX/XLSX).
- Spreadsheets: `spreadsheet.js` (parse uploaded files).
- Download: `download.js`.
- Storage/upload: `storage.js`.
- Offline: `useOffline.js` + service worker.
- Auth: existing `auth.js` + `_supabase-token.js` (for the Supabase upgrade path).

**Dependencies to add in Phase 1–2** (only, after approval):
- `@supabase/supabase-js` — already declared (current version ^2.39.0).
- `postgis` — server-side (operator's Postgres), not a client dependency.
- `leaflet.heat` / `leaflet-choropleth` — for aggregate map layers (optional, CDN scripts).
- `date-fns` — already declared, for date-truncation helpers.
- Any new chart library if the on-device SVG chart is insufficient (low priority).

**Critical environment change:** `.env` currently points at Whacka's servers (`VITE_API_BASE=https://whacka.app`, `VITE_SUPABASE_URL=https://api.whacka.app`), and the README says those servers stop **2026-12-16**. The application will need a self-hosted/data-plane endpoint (or the operator's own Supabase) to keep running; this is a Phase 1 work item, not a code change.

---

## 14. Performance Considerations

1. **Aggregation is client-side now.** `db.groupByShared` / `countShared` scan the entire IndexedDB collection per query. This is `O(N)` per render and will not scale beyond a few thousand rows. **Fix:** precompute `SurveillanceAggregates` on write; query the aggregate table, not the raw rows.
2. **Client-side filtering.** `selectShared` does full in-memory `matches()` + `sortRows`. **Fix:** move date/group-by/trunc to Postgres; return only the needed rows.
3. **Map layer size.** Re-rendering 1000+ Leaflet markers per drill-down is expensive. **Fix:** switch to **choropleth/heat** layers over administrative polygons (not per-case markers); lazy-load boundary GeoJSON by area.
4. **Boundary data.** Egypt has ~27 governorates, ~300+ markaz, ~1,000+ cities. Boundary GeoJSON total size is manageable (a few MB) but must be lazy-loaded per drill-down, not all at once.
5. **Offline sync.** Manual aggregates entered offline must be queued (`useOffline.js`/IndexedDB) and synced when online. Sync conflicts are resolved by `sourceType` (manual aggregate → independent row) — no case-level merging.
6. **Indexing.** Every surveillance query is filtered by `(date, governorateId)` and sometimes `(sourceType)`. A composite index on `(date, governorateId, sourceType)` in Postgres is the minimum.
7. **Display cell limits.** Return at most e.g. 200 aggregate cells per request; paginate/limit the map legend.

---

## 15. Migration & Rollback Strategy

Because this is a **documentation deliverable** (Phase 0), there is **no migration to run**. The plan for when implementation begins:

- **Each phase is additive.** New entities/routes are added without removing existing behavior. Any new route is behind a new path (`/epidemic/*`) and is **opt-in** for all roles.
- **Data migration (Phase 2)** derives `SurveillanceSourceRecords` from existing `labResults` — reversible by dropping the derived rows; never delete or alter existing `labCases`/`labResults`.
- **Skip migration entirely** if the operator runs against local-only data (surveillance entities only exist for the current device — acceptable for a pilot).
- **Rollback:** undo routes, delete surveillance tables, and re-run the existing app. Because the module never touches `labCases`/`labResults`, the rollback is safe and nearly clean.
- **Reference data:** treat `src/lib/admin-egypt.json` as a versioned, check-in-able reference file. On rollback, the reference reverts to the pinned version (no data loss — only the reference updated).

---

## 16. Testing Strategy

| Level | Scope | Acceptance criteria |
|---|---|---|
| Unit | `data.js` (summarizeResults), `constants.js`, `maps.js` distance | `not_performed`/`inconclusive`/`invalid` never counted as negative; aggregation is deterministic |
| Unit | `summarizeResults` and the new `surveillance` aggregation logic | rates exclude screening positives; denominators meet cell-size rule |
| Integration | `db.js` surface (local + planned Supabase) | same queries return identical aggregates locally vs. server |
| Integration | Map (`MapView.jsx`) + choropleth | Region click → row highlighted; returns correct count; no per-case markers in aggregate mode |
| UI | Filter drill-down | Selecting a smaller cell refuses to render a rate below the minimum cell size; shows suppression notice |
| Security | Role guards (`allow()`), audit log, export scope | Surveillance views cannot export individual records; national ID masked |
| Security | Overlapping-filter check | UI aborts filter chains that collapse an aggregate below the suppression threshold |
| Performance | Aggregate query response + map render | < 1s for a 200-cell request on a typical phone; map paints without dropped frames |
| Data-quality | `DataQualityLogs` | Missing admin area, invalid result, suppressed cell all logged with severity |

---

## 17. Phased Implementation Plan

### Phase 0 — Repository and architecture audit ✅ (this document)
- **Done:** inspected repo, data model, components, geo/chart capabilities, privacy/stat architecture. Produced this report.

### Phase 1 — Geographic reference data, substance catalog, permissions, privacy foundation
- **Deliverables:** `src/lib/admin-egypt.json` (governorate→markaz→city reference, checked in); formalize `SubstanceCatalog` from `constants.js` (or add an admin table); add `surveillance_admin`/`surveillance_viewer` roles; add admin-area pickers to intake; set up the Supabase/Postgres data plane (reuse existing `supabase-js` + `_supabase-token.js`); define `SurveillanceAggregates` schema + row-level security.
- **Dependencies:** acceptance — reference data loads; roles enforced on `/epidemic` routes; a lab admin can assign surveillance roles; a remote instance exists and is reachable.

### Phase 2 — Existing lab record integration + manual aggregate data entry
- **Deliverables:** derive `SurveillanceSourceRecords` from `labResults` (source A linkage); add `sourceType='manual'` write path (`ManualSurveillanceEntries`); sync local↔server; add `Confirmatory` flag + `sourceType` to the results UI; add `SurveillanceAuditLogs` shared audit.
- **Dependencies:** cases must have an admin-area assigned (from Phase 1). Acceptance — source A and source B both appear in separate views; sourcing is traceable; manual entries are reviewable/approvable.

### Phase 3 — Geographic dashboard + epidemiological analytics
- **Deliverables:** `GeoRadarDashboard` (map + drill-down + aggregate), `AnalyticsPage` (trend charts, positivity rates), filters with cell-size monitoring.
- **Dependencies:** Phase 2 data + reference boundary GeoJSON. Acceptance — map renders aggregated counts; drill-down to markaz/city works; rates respect the minimum cell size; two modes (individual-on/opt-in, aggregate-only/default) render correctly.

### Phase 4 — Statistical early warning + alert investigation
- **Deliverables:** `AlertRules`, `SurveillanceAlerts`, `AlertInvestigations`, baselines/control-limits (gated on minimum data), notification delivery.
- **Dependencies:** stable, sufficient data volumes and baselines. Acceptance — alerts evaluate from server-side aggregates; every alert requires human review; conclusion is one of `confirmed_outbreak`/`false_alarm`/`insufficient_data` before any public-facing action.

### Phase 5 — Reporting, security validation, performance testing, deployment readiness
- **Deliverables:** de-identified export only (no individual records); `DataQualityLogs` page; penetration/security review of RLS + audit; performance benchmarking; deployment (self-hosted or operator's data plane).
- **Dependencies:** all prior phases. Acceptance — export path verified de-identified; security review clean; perf targets met; runbook for rollback documented.

### Cross-phase dependencies
- **D1:** Reference data (P1) → area assignment (P2) → map render (P3) → alerts (P4) → reporting/security (P5).
- **D2:** Data plane (P1) → all data-dependent phases.
- **D3:** Minimum cell-size rule (defined in P1) must be consistent across P2/P3/P4.

---

## 18. Technical Risks & Unresolved Questions

**Risks:**
1. **Local-first default, no shared data plane today.** The app cannot currently show any *shared* surveillance data. A data-plane decision (self-hosted Supabase vs. Whacka) is required before Phase 1 can be meaningfully started. *(Critical risk — must resolve before coding.)*
2. **Whacka servers decommission date (2026-12-16).** `.env` points at `https://whacka.app`. The app's runtime depends on that endpoint. Any data-plane migration must occur before/at that date, and the README already calls for a rebuild on another service. This is time-critical.
3. **No schema/migration system exists.** There is no physical table system; the module inherits the local-indexeddb model until the Supabase upgrade. Schema-dependent work (Postgres) is introduced in Phase 1–2.
4. **Client-side aggregation does not scale.** The current `groupByShared`/`countShared` scan all rows. Without precomputed aggregates, the dash will degrade at modest data sizes.
5. **Privacy by design in a small lab.** The data could be re-identified if aggregate views are ever joined with case views. Mitigation: strict separation of the surveillance module from case records on the view level (opt-in cases only); never join aggregate + individual in one query.
6. **Never treat non-negative as negative.** A recurring class of bugs in the existing code and seed data. The module must **reuse** `summarizeResults` and hard-code the rule; this is a live risk.
7. **Geocoding addresses is prohibited.** The module must not rely on `maps.geocode()` for patient addresses — geocoding is only for reference boundary assets, never for individuals.

**Unresolved questions (require operator input before coding):**
1. Data-plane decision: **self-hosted Supabase** (recommended, on-premise, retains RLS & full control) vs. **Whacka** (not viable after 2026-12-16) vs. **stay local-only** (pilot only)?
2. Target minimum cell size — the prompt's "<5 observations" is the **initial target**; confirm the value and whether stricter thresholds are needed (by area type, e.g., smaller markaz/city).
3. Should the geo dashboard show **individual cases** at all? (Recommend: opt-in only, always behind explicit consent; default off.)
4. Which admin reference source will the operator verify: **CAPMAS** / official Egyptian open data portal / a third party?
5. Does the lab want **alerts** (Phase 4) at launch, or a phased rollout ending at Phase 3 dashboards? (Recommended: split — dashboards first, alerts after data volume is sufficient.)
6. Ownership of the reference map data: who maintains `admin-egypt.json` and the boundary GeoJSON (operaton/domain or an external data provider)?

**Safest implementation sequence** (per the audit):
1. **Reference data + roles + permissions** (Phase 1) — no data movement, only configuration.
2. **Derive source records + manual entries** (Phase 2) — no destructive change to existing lab records.
3. **Dashboard + analytics** (Phase 3) — additive UI; aggregate mode default.
4. **Alerts + investigation** (Phase 4) — requires accumulated data and baselines.
5. **Reporting/security/perf/deploy** (Phase 5).

**Information missing (must not guess):**
- Exact CAPMAS/operational administrative boundary data and codes.
- Whether `labResults.result === 'positive'` is ever `confirmatory` in practice (it is currently generic — the module must ask the lab).
- Whether the lab maintains its own manual aggregate tallies externally (for source B design).
- Current expected data volume (needed to size the aggregation strategy).

---

## 19. Final Response

**What this application already supports:**
- Full lab case/result/comment/report workflow (source A).
- Local-first storage (IndexedDB) with offline operation.
- Leaflet map + OSM tiles + geocoding/distance utilities (`MapView.jsx`, `maps.js`).
- SVG charting (`Chart.jsx`), Excel/JSON export, PDF/PPTX/DOCX/XLSX generation.
- Role-based access control with four roles; audit logging (local); national-ID masking; private storage.

**What can be reused:**
- `MapView.jsx`, `Chart.jsx`, `svg-charts.js`, `docs.js`, `spreadsheet.js`, `download.js`, `useOffline.js`, `auth.js` + `_supabase-token.js`.
- `SUBSTANCES` catalog, `TEST_CARDS`, profiles, sample types, authorities, comment rules (`constants.js`).
- Existing `summarizeResults` and `maskNationalId` for math/privacy.

**What must be built:**
- AdministrativeAreas reference (governorate→markaz→city), with verified boundaries.
- SubstanceCatalog formalization (from `constants.js`).
- SurveillanceSourceRecords / SurveillanceAggregates / ManualSurveillanceEntries.
- AlertRules / SurveillanceAlerts / AlertInvestigations / DataQualityLogs / SurveillanceAuditLogs.
- New routes/UI: geo dashboard, analytics, alerts, manual entry, data-quality, diagnostics.
- Server-side aggregation /statistical thresholds + cell-size suppression.

**What must be changed:**
- `src/lib/db.js` → a Supabase/Postgres-backed adapter (swap `local/db`), keeping the same surface.
- `.env` — point at the operator's own data plane (current Whacka endpoint stops 2026-12-16).
- `src/pages/Statistics.jsx` + `App.jsx` + `Dashboard.jsx` — add surveillance routes and guards; restrict exports.
- Isolation of the surveillance module from case records on the view level (opt-in individuals).

**What information is missing:**
- CAPMAS/operational admin boundary data + codes.
- Validity of `labResults.result === 'positive'` as confirmatory.
- Whether manual aggregate tallies exist externally.
- Expected data volume.

**Safest implementation sequence:**
1. Reference data + role/permission hardening (no data movement).
2. Source integration + manual entries (no destructive lab changes).
3. Geo dashboard + analytics.
4. Alerts + human-investigated workflow (after baselines).
5. Reporting/security/perf/deploy.

**Risks to resolve before coding:**
- Data-plane choice + Whacka decommission date (critical, time-limited).
- No schema/migration system (introduced with Supabase).
- Client-side aggregation does not scale.
- Privacy by design: must prevent re-identification via overlapping filters.
- Never counting non-negative/screening as negative — reuse `summarizeResults` and hard-code the rule.

---

*Audit complete. No source files, database tables, migrations, dependencies, configurations, or builds were modified or created. The report is intentionally a written deliverable; implementation awaits explicit approval.*
