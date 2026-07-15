# Config UI — Requirements


| Field         | Value                                                  |
| ------------- | ------------------------------------------------------ |
| Version       | 0.3                                                    |
| Status        | **Phase 1** — unified specification                    |
| Parent engine | `[docs/REQUIREMENTS.md](../docs/REQUIREMENTS.md)` v1.6 |


---

## 1. Purpose & scope

A **web UI** that lets users build valid CSV Data Transformer config JSON files by uploading source CSVs and target CSV templates, configuring transforms through **searchable dropdowns** and guided forms, then **previewing, validating, and downloading** the config.

- Generated output must conform to `[schema/config.schema.json](../schema/config.schema.json)` and pass **G0** validation.
- The transformation engine (`csv_data_transformer`) is complete; this UI is a low-code wrapper over it.
- **Phase 1:** config authoring and export only. Architecture must allow a future **Run transform** action that proxies to `POST /api/v1/transform`.
- The frontend must not embed engine/pandas logic. Validation and JSON assembly go through **backend APIs** (or a client-side adapter + G0 call).

---

## 2. Engine use cases

The UI must support **all** primary engine scenarios ([parent §1.1](../docs/REQUIREMENTS.md)):


| Use case                                     | UI meaning                                                                                 | Blueprints |
| -------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------- |
| **A** — Single-file transform                | 1 source, 1 target                                                                         | 1          |
| **B** — Multi-file join                      | 2+ sources joined, 1 target                                                                | 1          |
| **C** — Multiple outputs (different sources) | Each blueprint may use a **different source set**                                          | 2+         |
| **D** — Single source split                  | **Same root CSV** across blueprints; different filters / derivations / mappings per target | 2+         |


**Rules:**

- One target CSV = one blueprint. M targets → M blueprints.
- Users upload **N source files** and define **M target outputs** (via blueprints).
- Target templates are **headers only** — headers define `target_column` names. If a target CSV contains data rows, strip them and show a warning.

---

## 3. Architecture

### 3.1 Layers


| Layer        | Responsibility                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------ |
| **Frontend** | Workspace UX, in-browser CSV parsing, REST API calls, preview/download                           |
| **Backend**  | Session/state, G0 validation, JSON generation via adapter, import/export, future transform proxy |
| **Adapter**  | Compiles internal UI state → engine JSON on **Export Configuration** (not on every keystroke)    |


### 3.2 Core design rules


| Rule                         | Detail                                                                                                                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Plugin connections**       | Connection UI is isolated. Phase 1: `LOCAL_FILE_DIRECTORY` only (browser CSV upload → header parse). Future DB connection forms must not require rework of mapping, join, or derivation components. |
| **UI-centric state**         | Internal workspace model (React Context or equivalent). Modals receive **scoped schema pools** as props — never hard-coded global file lists.                                                       |
| **Dense tabular mapping**    | **No** node/canvas graph. Spreadsheet-style mapping grid with sticky header, compact rows, Tab/arrow keyboard navigation.                                                                           |
| **Context-aware sequencing** | Searchable dropdown pools update from upstream choices (sources → joins → derivations → mappings). |
| **Searchable dropdowns** | **Every** dropdown is a searchable combobox (type-to-filter). Applies to join type, files, operators, columns, derivations, cast types, value sources, and all derivation argument pickers. No plain `<select>` without search. |


### 3.3 Stack


| Layer      | Choice                                     | Notes                                                               |
| ---------- | ------------------------------------------ | ------------------------------------------------------------------- |
| Frontend   | React + TypeScript + Vite                  | Port **5173**; proxy `/api` to backend                              |
| Styling    | Tailwind CSS / shadcn-ui (or equivalent)   | See §3.4                                                            |
| Backend    | FastAPI under `config_ui/backend/`         | Port **8002**; optional for pure client-side adapter in early spike |
| Validation | `jsonschema` + `schema/config.schema.json` | Same G0 rules as engine                                             |
| CSV parse  | PapaParse or equivalent                    | Header extraction in browser                                        |


### 3.4 Visual design

Professional, restrained tool — not a bare form, not a marketing site.


| Principle     | Guideline                                                                                     |
| ------------- | --------------------------------------------------------------------------------------------- |
| Tone          | Calm, workmanlike; suitable for repeated data/ops use                                         |
| Hierarchy     | Clear sections, spacing, subtle cards; blueprint sidebar always visible                       |
| Color         | Neutral background + one restrained accent; semantic colors for success/warning/error only    |
| Density       | Mapping grid is compact; forms elsewhere are comfortable to scan                              |
| Feedback      | Inline validation, error highlights, toasts; G0 errors mapped to field/section where possible |
| Accessibility | Contrast, keyboard navigation, visible focus states; dropdowns keyboard-selectable with search |


**Avoid:** heavy gradients, glassmorphism, auto-playing transitions, dark/light toggle in v1.

**Layout sketch (after step 31 — §4.1 strip + drawer):**

```
┌──────────────────────────────────────────────────────────────────┐
│  migration_id │ client_id │ version   [Clear] [Load] [Export]    │
├──────────────────────────────────────────────────────────────────┤
│  Session files: 2 sources · 1 target   [Manage files] [Preview]  │
├──────────────┬───────────────────────────────────┬───────────────┤
│  Blueprints  │  Active blueprint — main viewport │  (drawer)     │
│  ● BP 1      │  ┌─ Target ─────────────────────┐ │  Manage /     │
│  ○ BP 2      │  ├─ Sources ────────────────────┤ │  Preview      │
│  [+ Add]     │  ├─ … blueprints sections … ────┤ │               │
│              │  └─ Mapping grid ───────────────┘ │               │
└──────────────┴───────────────────────────────────┴───────────────┘
```

Compact strip always visible; **Manage files** (narrow drawer) and **Preview** (wide sheet, step **35**) open over the viewport. §4.1 steps **31–35** shipped; **36** planned.

---

## 4. Application layout

Regions:


| Region                  | Role                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Global header**       | Root metadata (`migration_id`, `client_id`, `version`); **Clear session**; **Load config**; **Export Configuration** |
| **Session files strip** | Compact summary of uploaded sources/targets; **Manage files** + **Preview** open the session-files drawer (§4.1) |
| **Blueprint sidebar**   | Ordered list of blueprints — add, clone, delete, reorder; **editable names**; **collapsible rail** for a wider config viewport (steps **36–37**) |
| **Main viewport**       | Per-blueprint configuration (§5); sections **collapse/expand** (step **36**)                                                                                    |
| **Session files drawer**| Right-side Manage slide-over (~480px) (§4.1) — closed by default                                        |
| **Preview sheet**       | Wide right sheet for schema inspection (§4.1 / step **35**) — closed by default; separate width from Manage |


**Blueprint sidebar rules:**

- Reorder immediately recalculates 1-based `sequence_order` for every blueprint.
- Selecting a blueprint loads its slice in the main viewport.
- Supports use cases C and D (multiple blueprints with different or shared sources).
- **Display name (step 36):** each blueprint has an editable **label** so users can tell outputs apart (e.g. “Employees export”, “Dept rollup”). Renaming is workspace/session UX; export maps label → engine `comment` (import hydrates back). Does not change `sequence_order`.
- **Section collapse (step 36):** Target → Mapping sections in the main viewport can **collapse and expand** so tall blueprints stay scannable.
- **Sidebar collapse (step 37):** the entire Blueprints left navigator can **collapse to a thin rail** so the configuration viewport uses more horizontal space; expand restores the full list. Preference is UI chrome (e.g. `sessionStorage`); does not change exported engine JSON.

**Global header — metadata binding:**


| UI field       | Engine JSON key |
| -------------- | --------------- |
| `migration_id` | `migration_id`  |
| `client_id`    | `client_id`     |
| `version`      | `version`       |


**Connection paths:** user may set `base_path` and `target_path`; if omitted, default to upload session directory. Backend stores session path; generated config references it.

### 4.1 Session files UX redesign (enhancement — **decided**; strip + Manage + Preview wide sheet + deep links done)

#### Problem

The always-visible **Session files** upload panel (source + target zones, file cards, schema tables) consumes a large share of vertical space (`max-h-[40vh]` today). Blueprint configuration (Target → Mapping) is the primary work surface and feels cramped once multiple files are uploaded.

**Follow-up problem (post–31–34):** Preview currently reuses the same ~480px right rail as Manage. Wide CSVs (dozens–hundreds of columns) make that surface feel like a peek, not an inspection tool — horizontal scrolling in a quarter-width panel is poor UX.

#### Decision

**Chosen approach: Option D — compact strip + right-side surfaces**, with separate **Manage files** and **Preview** actions.

| Option | Status |
| ------ | ------ |
| **A. Separate page** | Rejected for Phase 1 — extra routing friction for session-scoped files |
| **B. Centered modal** | Fallback if sheet proves awkward on small screens; not primary |
| **C. Collapsible panel only** | Rejected — insufficient when many files are open |
| **D. Side surfaces** | **Selected** — Manage = narrow drawer; Preview = **wide right sheet** (see locked prefs) |

#### Locked UX preferences (product + best-practice defaults)


| Topic | Decision |
| ----- | -------- |
| Manage surface | Right **narrow drawer**, ~`min(480px, 100vw)`; Esc / backdrop / Close dismisses |
| Preview surface | Right **wide sheet** (not the same width as Manage): ~`min(1100px, 92vw)` or ~75–80vw, full height; Esc / backdrop / Close dismisses. On small viewports, use nearly full width (`~95–100vw`) |
| Manage vs Preview | **Two buttons** on the strip — do not merge into one tabbed “god” surface. Manage = edit uploads; Preview = read-only schema. **Different widths by job** — do not stretch Manage to match Preview |
| Manage drawer | Tabs **Sources \| Targets**: upload zones, alias edit, remove, target header-only strip warning (§5.2) |
| Preview content | File picker (slim list) + detail: **sources** = columns + sample rows (up to ~5); **targets** = headers only. No edit controls. Show **all** columns (no UI column cap) |
| Preview scrolling | Table (or table container) **scrolls horizontally** when columns exceed sheet width; vertical scroll for tall content. **Sticky / locked column header row** while the user scrolls the sample rows (and when scrolling a long column list, if applicable) |
| Empty session | Strip shows primary CTA **Manage files** (“Add source & target CSVs”). **Do not** auto-open the drawer on every load/clear (avoid surprise focus steal) |
| After Load config | **Do not** auto-open Manage. If imported files have no sample rows, strip shows a quiet hint (e.g. “Re-upload sources for sample preview”) |
| Deep links | Blueprint **Sources** / **Target** sections may include **Upload more…** / **Manage files** that open the Manage drawer on the matching tab |
| Persistence | Session-scoped uploads via existing APIs; no engine JSON shape change |

#### Spec (implementers)

**Shipped (steps 31–34):**
1. **Compact session strip** — connection badge, counts / short names, empty + optional post-import hint, **Manage files** + **Preview**.
2. **Manage files drawer** — Sources | Targets; upload, alias, remove; scrollable list.
3. **Preview** (v1) — select a file → schema table; sources include sample rows; targets headers only; read-only.
4. Tall always-on Session files panel removed.
5. Focus trap; return focus to the control that opened the surface.
6. Deep links from blueprint Sources / Target → Manage on matching tab.

**Planned polish (step 35 — Preview wide sheet) — shipped:**
7. Split Preview from Manage width — **wide right sheet** sizing per locked prefs.
8. **Horizontal scrollbar** when columns overflow the sheet.
9. **Sticky / locked thead** while scrolling sample rows vertically.
10. Optional later (not blocking): sticky first data column name for extreme widths.

#### Acceptance criteria

**§4.1 core (shipped):**
- Main layout no longer reserves a tall permanent upload region; viewport height is dominated by blueprint sections.
- User can upload, rename alias, remove, and preview schemas without leaving the workspace.
- Existing §5.2 rules still hold (header-only targets, alias suggestion, cascade on delete).
- Keyboard: surface traps focus; Esc closes.

**Preview wide sheet (step 35 — shipped):**
- Preview uses substantially more width than Manage on desktop (wide sheet, not ~480px rail).
- Wide files remain usable via horizontal scroll; column headers stay visible while scrolling sample rows down.

### 4.2 Blueprint chrome UX (enhancement — **decided**; steps **36–37**)

#### Problem

With several blueprints and a long Target → Mapping stack, users struggle to (a) tell blueprints apart when labels are generic (“Blueprint 1”), (b) scan/focus one section without endless vertical scrolling, and (c) keep enough **horizontal** width for mapping grids and wide pickers while the left navigator is always open.

#### Locked UX preferences


| Topic | Decision |
| ----- | -------- |
| Editable names | User can **rename** a blueprint from the sidebar (inline edit or rename control). Label is required non-empty; uniqueness preferred but not hard-blocked. Persist with session workspace / clone copies the name with a suffix (e.g. “Copy”) |
| Section collapse / expand | Each main-viewport **section** (Target, Sources, Pre-filters, Joins, Derivations, Post-filters, Mapping) supports **collapse and expand**. Collapsed = header (+ optional short summary); expanded = full section body |
| Sidebar collapse | Entire Blueprints left navigator collapses to a **thin rail** (~icon + active label hint) so the config viewport widens; one control expands it again |
| Default state | Sections: sensible defaults (missing → expanded). Sidebar: expanded by default; remember last collapse choice in UI chrome (`sessionStorage`) |
| Scope | Collapse / rename chrome does not change exported engine JSON beyond existing label → `comment` mapping |

#### Acceptance criteria (step 36 — shipped)

- User renames a blueprint and the sidebar (+ active viewport chrome) show the new name immediately; name survives session restore / clone appropriately.
- User can collapse and expand blueprint sections; collapsed sections free vertical space without losing data.

#### Acceptance criteria (step 37 — shipped)

- User can hide the Blueprints sidebar to free horizontal space for configuration, then restore it from the collapsed rail.

---

## 5. User workflow

This is the end-to-end flow a user follows inside the app.

### 5.1 Start session

1. Enter metadata in the header (defaults provided; editable any time).
2. Optionally **load existing `config.json`** → backend parses → frontend hydrates workspace (edit mode).
3. Create one or more blueprints in the sidebar (M = number of target outputs).
4. Optionally **Clear session** — discard the current workspace and server session, then start a new empty session (see §5.5).

### 5.2 Upload files

Upload happens at session level; blueprints reference uploaded files.

**UI placement:** Upload/alias/remove live in the **Manage files drawer** (opened from the compact session strip — step **31**); schema inspection in the **Preview wide sheet** (step **33**; width polish step **35**); the main shell shows only the compact session strip.


| Upload          | Rules                                                                      |
| --------------- | -------------------------------------------------------------------------- |
| **Source CSVs** | Header row required; infer column names (and sample types for cast hints). |
| **Target CSVs** | Headers define output schema. Data rows stripped with warning.             |


- Auto-suggest **alias** per source from filename (editable).
- Show schema preview per file via the **Preview wide sheet** (§4.1 / steps **33**, **35**); Manage cards stay lean (alias / remove / strip warning).
- Phase 1 connection: **Local File Directory** — parse headers in-browser into a **Column Schema Cache**.

Maps to `connections` + `sources.root_table` / `joins[]` (`file_name`, `alias`, `connection_ref`).

### 5.3 Configure each blueprint (main viewport)

Work through sections **top to bottom** for the active blueprint.

#### 5.3.1 Target configuration


| Item             | Detail                              |
| ---------------- | ----------------------------------- |
| Output file name | `target.file_name`                  |
| Target schema    | Three tracks (pick one or combine): |



| Track               | Behavior                                                                        |
| ------------------- | ------------------------------------------------------------------------------- |
| **Manual**          | Empty mapping grid; user clicks **Add Column** and types `target_column` names. |
| **Template upload** | Upload target CSV; parse headers; one grid row per header.                      |
| **Hybrid**          | After template load, rows stay editable — rename, delete, or add columns.       |


Empty state banner: *"No target columns defined. Click 'Add Column' or upload a target CSV template to begin mapping."*

#### 5.3.2 Sources

**Root source:** searchable dropdown of uploaded source files + mandatory alias (default: shortened filename).

Per blueprint, user selects which uploaded source files belong to this blueprint (supports use case C). The root table is always one file; additional files are joined in §5.3.4.

Maps to `sources.root_table` (`connection_ref`, `file_name`, `alias`).

#### 5.3.3 Pre-filters

Filters applied **before** join merge, per source. Configure here **before** defining join conditions (§5.3.4).


| Source role | UI                                                                | Generated config        |
| ----------- | ----------------------------------------------------------------- | ----------------------- |
| Root table  | Predicate / group / expression builder from that source's columns | `blueprint.pre_filters` |
| Join tables | Same builder per join file (once assigned to this blueprint)      | `joins[].pre_filters`   |


Only show columns from the relevant source alias. Join `pre_filters` references must use that join's alias only (e.g. `dept.status`). Column and operator pickers are **searchable dropdowns** (§3.2).

#### 5.3.4 Joins

**Joins** (when blueprint uses 2+ sources): **Add Join** opens a modal dialog.


| Modal field    | UI control                                                        | Engine field           |
| -------------- | ----------------------------------------------------------------- | ---------------------- |
| Join type      | Searchable dropdown: `INNER`, `LEFT`, `RIGHT` (engine also supports `OUTER`) | `joins[].join_type`    |
| Secondary file | Searchable dropdown from uploaded files                                      | `joins[].file_name`    |
| Alias          | Text input                                                        | `joins[].alias`        |
| **Join ON**    | Condition builder (see below)                                     | `joins[].conditions[]` |


Sequential joins only — no arbitrary join graphs.

##### Join ON — condition builder

Join ON must support **simple and compound** conditions — same expressive power as the engine join model (predicate + nested **AND** / **OR** groups). Reuse the same builder patterns as pre-filters (§5.3.3), adapted for join operand scoping.

**Supported condition forms:**


| Form             | UI                                            | Engine JSON                                      |
| ---------------- | --------------------------------------------- | ------------------------------------------------ |
| **Predicate**    | Single rule row                               | `{ left, operator, right?, right_type? }`        |
| **Group**        | Nestable **AND** / **OR** container           | `{ logic, conditions: [...] }`                   |
| **Implicit AND** | Multiple top-level predicates without a group | Top-level `conditions[]` items combined with AND |


Groups may **nest** (e.g. `(A AND B) OR (C AND D)`). UI: add group → set logic → add predicates or child groups.

**Predicate row:**


| Field      | Control                    | Scope rule                                              |
| ---------- | -------------------------- | ------------------------------------------------------- |
| Left       | Searchable dropdown        | `root_table` + preceding joins (through `joins[n-1]`)   |
| Operator   | Searchable dropdown — full engine set | See operators below                                     |
| Right      | Searchable dropdown or literal input  | Column from table **being joined**, or literal constant |
| Right type | Auto or explicit           | `column` or `literal`                                   |


**Operators** (engine-supported in join conditions): `==`, `!=`, `<`, `<=`, `>`, `>=`, `IN`, `NOT_IN`, `LIKE`, `NOT_LIKE`, `IS_NULL`, `IS_NOT_NULL`.

**Examples the UI must support:**

- Simple key: `emp.department_id == dept.id`
- Multi-key AND: `emp.id == dept.emp_id` **AND** `emp.region == dept.region`
- Alternate match (CASE-like): **OR** group — `emp.sku == prod.sku` **OR** `emp.legacy_sku == prod.sku`
- Nullable guard: `dept.end_date IS_NULL` **OR** `dept.end_date >= emp.hire_date`

> **Note:** Join conditions use **predicates and groups only** (no free-form expression filter in engine). Conditional logic such as “match on column A or column B” is modeled with **OR** groups. **CASE** transforms belong in derivations (§5.3.5), which run **after** joins.

**Advanced mode (optional):** toggle to view/edit the condition tree as formatted JSON within the join modal (same guardrails as derivation Advanced mode).

**Operand scoping (strict):** unchanged — left operands from upstream tables; right operands from the joined table only (or literals).

#### 5.3.5 Derivations

Calculated fields after joins, before mapping. Opened via modal or inline panel.

**Dependency scope:** `root_table` columns + all `joins[]` aliases. Saved outputs register as `deriv.{variable_name}` in engine JSON and appear in the mapping autocomplete pool immediately.

**Hybrid builder — two modes:**


| Mode                         | Behavior                                                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Visual Builder (default)** | Output name + searchable operation dropdown (`CONCAT`, `ADD`, `SUBTRACT`, `CASE_WHEN`, `UPPERCASE`, …) + searchable argument dropdowns from scope pool. No free-form typing. |
| **Advanced Query**           | Monospace editor for custom expression logic; sidebar lists valid tokens (`emp.salary`, `dept.id`).                                                    |


**Mode switching:**

- Visual → Advanced: serialize visual state to text when possible.
- Advanced → Visual: confirm *"Switching back to Visual Builder may overwrite your custom advanced query. Proceed?"*

Adapter maps UI operations to engine `derivations[]` (`EXPRESSION`, `CASE`, `REGEXP_REPLACE` per parent §2.3.5).

#### 5.3.6 Post-filters

Rules on **target column names** (from target schema in §5.3.1). Predicate, group, or expression forms. Target column and operator pickers use **searchable dropdowns** (§3.2).

Engine applies `post_filters` **after** `mappings`; the adapter emits config in engine order. UI collects rules against target headers the user already defined.

#### 5.3.7 Mapping grid

Dense spreadsheet table — each row = one `mappings[]` object.

**Value sources (per target column):** every mapped target column is populated from **exactly one** of:

| User choice | UI label (suggested) | `source_type` | `source_value` |
|---|---|---|---|
| **Source column** | Source column | `DIRECT` | Qualified column, e.g. `emp.email`, `dept.name` |
| **Derived column** | Derived column | `DERIVED` | Derivation reference, e.g. `deriv.full_name` |
| **Hard-coded value** | Constant | `CONSTANT` | Literal typed by user, e.g. `USA`, `0`, `ACTIVE` |

No other mapping modes in Phase 1. Complex formulas belong in **derivations** (§5.3.5); the mapping row then references the derived output via **Derived column**.

**Layout:** full-width scroll, sticky header (`sticky top-0`), compact padding (`py-1 px-2` equivalent). Tab advances cells; arrow keys navigate.

| Column | Control | JSON key | Rules |
|---|---|---|---|
| Target Column | Text input | `target_column` | Unique, required |
| Value source | Searchable dropdown | `source_type` | `DIRECT` \| `DERIVED` \| `CONSTANT`. Default `DIRECT` |
| Value | Control varies by source | `source_value` | See table below |
| Cast To | Searchable dropdown | `cast_to` | UI: `str`, `int`, `float`, `bool`. Adapter → engine dtypes (`int64`, `float64`, …) |
| Nullable | Toggle | `is_nullable` | Default `true` |
| Default if null | Optional text | `default_value` | Fallback when a **source** or **derived** value is null (not used for **constant** rows) |
| Actions | Trash icon | — | Delete row |

**Value control by source:**

| Source | UI control | Options / input |
|---|---|---|
| **Source column** | Searchable dropdown | All `root_table` and `joins[]` columns (`emp.first_name`, `dept.code`, …) |
| **Derived column** | Searchable dropdown (or link to §5.3.5) | Saved derivations only (`deriv.{name}`) |
| **Hard-coded value** | Plain text input | User-typed literal; adapter emits engine-valid constant mapping |

**Type inference (optional helper):** when value source is **Source column**, infer `cast_to` from sample data; user can override per row.

**Edge cases:**

- Changing value source clears `source_value` immediately.
- Red highlight when `target_column` is blank, or when **Source column** / **Derived column** references a deleted alias, column, or derivation.
- **Hard-coded value** rows skip column/derivation pool validation (literal only).

**Use case D:** same source as root across multiple blueprints; different mapping sets per blueprint.  
**Use case C:** each blueprint picks its own source subset and target file.

### 5.4 Export

1. User clicks **Export Configuration** in the header.
2. Adapter compiles full workspace state → engine JSON.
3. G0 validation runs (backend or client + schema).
4. On success: browser download of `config.json`. On failure: errors mapped to blueprint/section/field; export button stays disabled while blocking errors exist.

Optional: pretty-printed JSON preview panel before download.

### 5.5 Clear session

Users often need a clean slate after a failed experiment or when switching to a different config without overlapping uploads.

1. User clicks **Clear session** in the global header.
2. UI confirms (destructive action) — clearing cannot be undone.
3. On confirm:
   - Call `DELETE /session/{id}` to remove the backend workspace (uploaded files + saved state).
   - Clear the client session id (`localStorage`).
   - Reset the in-browser workspace to defaults (one empty blueprint, no uploads, default metadata).
   - Create a **new** upload session (`POST /session`) and continue editing.
4. If the backend delete fails (e.g. already gone), still clear client state and create a new session — fail open for recoverability.

---

## 6. State validation & guardrails


| #   | Rule                                                                                                                                                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Cascade scan.** If a source file or alias changes or is removed, scan joins, filters, derivations, and mappings. Do **not** silently delete broken references — mark rows `hasError: true`, highlight in red, disable **Export Configuration** until resolved. |
| 2   | **Join operand scope** — enforced per §5.3.4 predicate row rules.                                                                                                                                                                                                |
| 3   | **Sequence sync** — blueprint reorder updates all `sequence_order` values.                                                                                                                                                                                       |
| 4   | **G0 on export** — compiled JSON must pass `schema/config.schema.json`.                                                                                                                                                                                          |
| 5   | **Round-trip** — load → edit → re-export must preserve valid configs for all UI-supported features.                                                                                                                                                              |


---

## 7. Engine adapter (UI → JSON)

The UI may use simplified labels; the adapter must emit engine-valid JSON:


| UI concept | Engine target |
|---|---|
| Source column | `source_type: DIRECT`, `source_value: "{alias}.{column}"` |
| Derived column | `source_type: DERIVED`, `source_value: "deriv.{variable_name}"` |
| Hard-coded value | `source_type: CONSTANT` → adapter maps to engine-legal constant (e.g. `EXPRESSION` literal per parent §2.3.6) |
| Visual derivation ops | `derivations[].transform_type` + fields per parent §2.3.5 |
| `cast_to` shorthand | `str`, `int64`, `float64`, `datetime64[ns]` |
| Connections | Auto-generate `LOCAL_FILE_DIRECTORY` entry with uploaded `file_name` refs |
| Join pre_filters | `joins[].pre_filters` |
| Post-filters | `post_filters` after `mappings` in emitted JSON |


---

## 8. Backend API (draft)

Prefix `/api/v1/`. Exact paths may change at implementation.


| Method | Path                            | Purpose                                   |
| ------ | ------------------------------- | ----------------------------------------- |
| `POST` | `/session`                      | Create upload session                     |
| `DELETE` | `/session/{id}`               | Delete session workspace (clear session)  |
| `POST` | `/session/{id}/sources`         | Upload source CSV; return inferred schema |
| `POST` | `/session/{id}/targets`         | Upload target CSV; return headers         |
| `GET`  | `/session/{id}`                 | Get workspace state                       |
| `PUT`  | `/session/{id}/metadata`        | Update metadata, paths                    |
| `PUT`  | `/session/{id}/blueprints/{bp}` | Update blueprint slice                    |
| `POST` | `/config/validate`              | G0 validate JSON                          |
| `POST` | `/config/generate`              | Build config from session                 |
| `POST` | `/config/import`                | Load existing JSON into session           |
| `GET`  | `/config/export`                | Download generated JSON                   |


---

## 9. Non-goals (Phase 1)

- Running transforms inside the Config UI (link to main API later).
- Authentication / multi-user persistence.
- Non-CSV formats.
- Join graphs beyond sequential `sources.joins`.
- Node/canvas mapping graphs.

---

## 10. References


| Document                                                    | Purpose                                          |
| ----------------------------------------------------------- | ------------------------------------------------ |
| `[codeSanityGuilinesForAI.md](codeSanityGuilinesForAI.md)`  | Implementation rules (UX, FE, BE, errors, tests) |
| `[docs/REQUIREMENTS.md](../docs/REQUIREMENTS.md)`           | Engine spec, use cases, config model             |
| `[docs/CONFIG_TEMPLATE.md](../docs/CONFIG_TEMPLATE.md)`     | Config field reference                           |
| `[schema/config.schema.json](../schema/config.schema.json)` | Output JSON Schema                               |
| `[sampleConfig.json](../sampleConfig.json)`                 | Working example                                  |


---

## 11. Checklist

Numbered checklist ordered for **incremental UI testing** — each step should be runnable and verifiable in the browser before moving on. Reference by number (e.g. *"implement step 6"*). Mark `[x]` when complete.

**Testing flow:** shell → session → files → viewport sections (top to bottom per §5.3) → validation → export → import.

### Implementation (1–18)

- [x] **1.** Scaffold frontend — React + TypeScript + Vite + Tailwind/shadcn, design tokens (§3.3–§3.4).  
  *Test:* `npm run dev` → app loads at `http://localhost:5173`.

- [x] **2.** Workspace layout shell — global header, blueprint sidebar, main viewport with **empty section placeholders** in order: Target → Sources → Pre-filters → Joins → Derivations → Post-filters → Mapping (§4, layout sketch §3.4).  
  *Test:* layout visible; sidebar and section headers render.

- [x] **3.** Shared searchable combobox component (§3.2).  
  *Test:* use in header or a scratch panel — type-to-filter works, keyboard selection works.

- [x] **4.** Header metadata — `migration_id`, `client_id`, `version` bound to client state (§4, §5.1). Export / Load buttons present but disabled until later steps.  
  *Test:* edit all three fields; values persist while navigating blueprints.

- [x] **5.** Blueprint sidebar — add, clone, delete, reorder (drag or Up/Down); `sequence_order` recalculates; selecting a blueprint switches viewport (§4).  
  *Test:* create 2+ blueprints, reorder, clone, delete; active blueprint highlights.

- [x] **6.** Session file upload — source + target CSV upload, PapaParse headers, alias suggestion, schema preview table, strip target data rows with warning (§5.2). Phase 1 `LOCAL_FILE_DIRECTORY` connection label (§3.2).  
  *Test:* upload `employees.csv` + header-only target CSV; see column preview and aliases.

- [x] **7.** Viewport — **Target configuration** — output file name; manual / template / hybrid target columns (§5.3.1).  
  *Test:* add columns manually or from target template; hybrid edit (rename, delete, add).

- [x] **8.** Viewport — **Sources** — searchable root file dropdown + alias per blueprint (§5.3.2).  
  *Test:* pick uploaded source; alias saves per blueprint.

- [x] **9.** Viewport — **Pre-filters** — predicate/group builder per root and join file; searchable column/operator dropdowns (§5.3.3).  
  *Test:* add a root pre-filter using columns from step 6 preview.

- [x] **10.** Viewport — **Joins** — Add Join modal, compound ON (predicates + nested AND/OR), full operators, scoped operands (§5.3.4).  
  *Test:* join two uploaded sources with a simple key, then an OR group.

- [x] **11.** Viewport — **Derivations** — hybrid Visual + Advanced builder; outputs register in token pool (§5.3.5).  
  *Test:* create a derivation; confirm it appears in downstream pickers (step 13).

- [x] **12.** Viewport — **Post-filters** — rules on target column names (§5.3.6).  
  *Test:* add a post-filter using target headers from step 7.

- [x] **13.** Viewport — **Mapping grid** — source column / derived column / hard-coded value per row; cast, nullable (§5.3.7).  
  *Test:* map columns for use case A; use derived output from step 11; add a constant row.

- [x] **14.** State guardrails — cascade scan on alias/file delete, `hasError` highlights, disable Export on blocking errors (§6).  
  *Test:* remove an uploaded source referenced in a join/mapping; see errors and disabled export.

- [x] **15.** Client adapter + JSON preview panel — compile UI state to engine JSON in browser (no download yet) (§7).  
  *Test:* preview JSON updates as you edit; structure matches `sampleConfig.json` shape.

- [x] **16.** Backend scaffold — FastAPI app, CORS, session + blueprint APIs (§8); wire FE to persist session.
  *Test:* `http://localhost:8002/api/v1/docs`; reload page restores session via API.

- [x] **17.** G0 validation + **Export Configuration** download (§5.4, §7).
  *Test:* export `config.json`; validation errors map to blueprint/section.

- [x] **18.** Load config import, round-trip edit, backend tests, run instructions in `config_ui/README.md` (§5.1).
  *Test:* import exported JSON → edit → re-export; `pytest config_ui/backend/tests`.

- [x] **18a.** **Clear session** — header button confirms, deletes BE session, resets workspace, starts a new session (§5.5, §8).
  *Test:* edit metadata / upload files → Clear session → confirm → defaults restored; reload does not bring back old session.

### UX enhancement (31+)

Session files space (§4.1 — compact strip + **Manage** narrow drawer + **Preview** wide sheet; Manage + Preview separate):

- [x] **31.** Compact **session files strip** — replace tall inline upload panel with summary counts/names + **Manage files** and **Preview** actions (§4.1).
  *Test:* with 2+ sources and a target, strip stays short; main viewport uses most of the height; empty state CTA visible.

- [x] **32.** **Manage files** right drawer — Sources | Targets tabs; upload, alias edit, remove, target header-only warning (§4.1, §5.2).
  *Test:* open from strip; upload/remove; aliases update strip and blueprint dropdowns; Esc closes.

- [x] **33.** **Preview** right drawer — pick a file; sources show columns + sample rows; targets headers only; read-only (§4.1).
  *Test:* Preview from strip; no edit controls; Esc returns focus to Preview button.

- [x] **34.** Deep links — optional **Upload more…** / **Manage files** from blueprint Sources and Target sections open Manage on the correct tab (§4.1).
  *Test:* from Sources section, open drawer on Sources tab.

- [x] **35.** **Preview wide sheet** — different width from Manage (~`min(1100px, 92vw)` / ~75–80vw); horizontal scroll for overflowing columns; **sticky column headers** while scrolling sample rows (§4.1 planned polish).
  *Test:* wide CSV preview uses most of the viewport width; scroll sideways for extra columns; scroll down and headers remain visible.

Blueprint chrome (§4.2):

- [x] **36.** **Blueprint rename + section collapse** — editable blueprint display names in the sidebar; each Target → Mapping section can **collapse / expand** (§4.2).
  *Test:* rename “Blueprint 1” to a meaningful label and see it in the sidebar; collapse unused sections so the active one dominates the viewport.

- [x] **37.** **Collapse Blueprints sidebar** — hide the left navigator to a thin expand rail so the configuration viewport gets more width (§4.2).
  *Test:* click collapse on the Blueprints header → rail appears; configuration area widens; expand restores the full list.
### Acceptance (19–30)

Verified 2026-07-14 via API script `backend/tests/acceptance_19_25_api.py` + static FE review:

- [x] **19.** Use case **A** — 1 source, 1 target → valid downloadable JSON (after step **17**).
- [x] **20.** Use case **B** — join with compound ON conditions (AND/OR groups), 1 target (after steps **10**, **13**, **17**).
- [x] **21.** Use case **C** — 2+ blueprints, different sources (after steps **5**, **8**, **17**).
- [x] **22.** Use case **D** — 2+ blueprints, same source, different mappings (after steps **5**, **8**, **13**, **17**).
- [x] **23.** Target CSV data rows stripped with warning (verify at step **6**).
- [x] **24.** Loaded config round-trips through edit flow (after step **18**).
- [x] **25.** G0 passes on exported JSON for all supported scenarios (after step **17**).
- [x] **26.** FE has zero dependency on `csv_data_transformer` Python package.
- [x] **27.** UI matches §3.4 — professional, restrained, not plain defaults (review from step **2** onward).
- [x] **28.** User sees validation feedback without hunting for errors (after steps **14**, **17**).
- [x] **29.** Available column context visible during filter/join/derive/map steps (after steps **9–13**).
- [x] **30.** Every dropdown is searchable (verify from step **3** onward).