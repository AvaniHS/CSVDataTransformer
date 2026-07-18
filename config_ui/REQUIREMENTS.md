# Config UI — Requirements


| Field         | Value                                                  |
| ------------- | ------------------------------------------------------ |
| Version       | 0.12                                                   |
| Status        | **Phase 1 complete** — Phase 9 polish **57–69** done; **Phase 10** (per-join left/right keys) contract locked — see parent CR |
| Parent engine | [`docs/REQUIREMENTS.md`](../docs/REQUIREMENTS.md) v1.8 (Phase 10 CR locked) |


---

## 1. Purpose & scope

A **web UI** that lets users build valid CSV Data Transformer config JSON files by uploading source CSVs and target CSV templates, configuring transforms through **searchable dropdowns** and guided forms, then **previewing, validating, and downloading** the config.

- **Contract:** Exported JSON must match the **structure and reference style** of engine samples — primarily [`sampleConfig.json`](../sampleConfig.json), plus other engine samples when they demonstrate a feature (e.g. dual post-filters, native CASE, mapping EXPRESSION formulas in `samples/manual_advanced`).
- Generated output must also conform to [`schema/config.schema.json`](../schema/config.schema.json). Prefer **sample-shaped** JSON over inventing engine behavior the samples never show.
- **Independence:** Config UI and the transformation engine deploy and evolve separately. Phase 1 UI work changes files **only under `config_ui/`**. Do not modify `csv_data_transformer/` (or parent tests) to “make the UI work.” Gaps vs the engine belong in §10 (transformer clarity), not silent engine patches.
- The UI may use any internal UX or adapters needed; the **downloaded** `config.json` must look like sample-compatible engine JSON.
- **Phase 1:** config authoring and export only. Architecture must allow a future **Run transform** action (Phase 2) that takes sources + config and calls an API — out of scope now.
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
| **Blueprint sidebar**   | Ordered list of blueprints — add, clone, delete, reorder; **editable names**; **collapsible rail** (steps **36–37**); **drag-resizable width** when expanded (steps **53–54**, §4.4) |
| **Main viewport**       | Per-blueprint configuration (§5); **single-step focus + section navigator** (step **38**); navigator **drag-resizable** (step **55**, §4.4) |
| **Session files drawer**| Right-side Manage slide-over (~480px) (§4.1) — closed by default                                        |
| **Preview sheet**       | Wide right sheet for schema inspection (§4.1 / step **35**) — closed by default; separate width from Manage |


**Blueprint sidebar rules:**

- Reorder immediately recalculates 1-based `sequence_order` for every blueprint.
- Selecting a blueprint loads its slice in the main viewport.
- Supports use cases C and D (multiple blueprints with different or shared sources).
- **Display name (step 36):** each blueprint has an editable **label** so users can tell outputs apart (e.g. “Employees export”, “Dept rollup”). Renaming is workspace/session UX; export maps label → engine `comment` (import hydrates back). Does not change `sequence_order`.
- **Section collapse (step 36):** Target → Mapping sections could collapse in the prior stacked layout. **Superseded for primary UX by step 38** single-step navigator (accordion no longer the main model).
- **Sidebar collapse (step 37):** the entire Blueprints left navigator can **collapse to a thin rail** so the configuration viewport uses more horizontal space; expand restores the full list. Preference is UI chrome (e.g. `sessionStorage`); does not change exported engine JSON.
- **Step navigator (step 38):** only one config step visible; in-viewport step rail highlights current step; click unlocked steps to jump; gray locked steps; Prev/Next among unlocked steps.
- **Resizable shell panels (steps 53–55, §4.4):** when the Blueprints sidebar is expanded, and for the step navigator, the user can **drag the divider** (↔ cursor) to resize panel width — Cursor-style layout chrome. Collapse rail stays fixed-width; resize applies only when expanded.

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
| Section collapse / expand | Each main-viewport **section** (Target, Sources, Pre-filters, **Pre-join keys**, Joins, Derivations, Post-filters, Mapping) supports **collapse and expand**. Collapsed = header (+ optional short summary); expanded = full section body |
| Sidebar collapse | Entire Blueprints left navigator collapses to a **thin rail** (~icon + active label hint) so the config viewport widens; one control expands it again |
| Default state | Sections: sensible defaults (missing → expanded). Sidebar: expanded by default; remember last collapse choice in UI chrome (`sessionStorage`) |
| Scope | Collapse / rename chrome does not change exported engine JSON beyond existing label → `comment` mapping |

#### Acceptance criteria (step 36 — shipped)

- User renames a blueprint and the sidebar (+ active viewport chrome) show the new name immediately; name survives session restore / clone appropriately.
- User can collapse and expand blueprint sections; collapsed sections free vertical space without losing data.

#### Acceptance criteria (step 37 — shipped)

- User can hide the Blueprints sidebar to free horizontal space for configuration, then restore it from the collapsed rail.

### 4.3 Blueprint step navigator (enhancement — **decided**; step **38** shipped)

#### Problem

Even with collapsible sections, the center still presents Target → Mapping as one tall scroll. Users lose place, jump into Mapping before Sources/Target are ready, and waste viewport height on inactive sections.

#### Decision

**Single-step focus** for the active blueprint: only one configuration step is visible at a time. A **section navigator** (inside the main viewport, separate from the Blueprints list) shows progress and allows jumping. **Prev / Next** walk the ordered flow.

#### Locked UX preferences


| Topic | Decision |
| ----- | -------- |
| Visibility | **One step body at a time** in the center work area (Target → Sources → Pre-filters → **Pre-join keys** → Joins → Derivations → **Mapping → Post-filters**) |
| Navigator | Vertical (preferred) or compact list of steps beside/above the work area — **not** merged into the Blueprints sidebar |
| Current step | **Strongly highlighted** in the navigator so the user always knows where they are |
| Direct jump | User may **click any non-grayed** step in the navigator to open it immediately |
| Prev / Next | Always available (enable/disable from prerequisites): move to previous/next **allowed** step in order |
| Gray / locked | Steps whose **prerequisites are unmet** are grayed / disabled; tooltip explains what to finish first. Locked steps are **not** clickable |
| Optional steps | Pre-filters, Joins, Derivations, Post-filters unlock when prerequisites hold but may remain empty — unlocking ≠ requiring content |
| Prerequisites (v1) | **Target** + **Sources**: always available. **Pre-filters / Joins / Derivations**: require root source. **Mapping** + **Post-filters**: require root source **and** ≥1 target column (Post-filters follows Mapping in the navigator — step **40**) |
| Per-blueprint memory | Remember last active step per blueprint when switching Blueprints sidebar selection |
| Scope | UI chrome only; does not change engine JSON shape |

#### Spec (implementers)

1. Replace default “all sections stacked” center layout with **navigator + single active step panel**.
2. Highlight **current** step; show quiet ready/complete affordance where useful; gray locked steps.
3. Click unlocked navigator item → set current step; **Prev** / **Next** advance among unlocked neighbors (skip locked).
4. Keep existing section content components (Target, Sources, …); only change chrome / routing of which one mounts or is shown.
5. Step **36** accordion collapse may become secondary or unused once single-step mode ships — prefer one primary model (single-step); avoid two competing expand paradigms.

#### Acceptance criteria (step 38 — shipped)

- Only the active step’s form fills the center; navigator shows highlighted current step.
- Clicking an unlocked step jumps there; grayed steps do not navigate; tooltip/reason is clear.
- Prev / Next move through allowed steps without leaving the workspace.
- Incomplete prerequisites keep Mapping (and other gated steps) gray until ready.

### 4.4 Resizable shell panels (enhancement — **decided**; steps **53–55**)

#### Problem

Blueprints sidebar (`~w-64`) and step navigator (`~w-44`–`w-52`) are fixed widths. Mapping grids and wide pickers need more horizontal space; long blueprint names / step labels sometimes need a wider rail. Collapse (step **37**) helps only as an on/off — users cannot fine-tune like Cursor / IDE split panes.

#### Decision

**Shell-only horizontal resize (recommended Option A):** drag dividers between (1) Blueprints sidebar ↔ main viewport and (2) step navigator ↔ step body. Shared resize primitive; persist widths as UI chrome only.

**Out of scope for this enhancement:** modal Advanced token sidebars, Manage/Preview drawer widths, vertical resize of header / session-files strip.

#### Locked UX preferences

| Topic | Decision |
| ----- | -------- |
| Affordance | Thin divider hit target; hover shows **↔** (`col-resize`); drag updates width live |
| Reset | **Double-click** divider restores default width for that panel |
| Keyboard | Focusable splitter; Left/Right arrows nudge width (a11y) |
| Clamps | Per-panel **min** / **max** so Mapping / labels stay usable (e.g. sidebar ~180–480px; step nav ~140–320px — exact tokens in implementation) |
| Collapse interaction | Collapsed Blueprints **rail** stays fixed (`~w-11`); resize handle hidden or inactive while collapsed; expand restores **last dragged** width (or default if never set) |
| Persistence | `sessionStorage` (same class of preference as sidebar collapse); **not** in exported engine JSON |
| Tone | Restrained — no loud grip icons; divider may strengthen slightly on hover (match §3.4) |

#### Spec (implementers)

1. Shared horizontal `ResizeHandle` / `ResizableSplit` used by shell layouts only.
2. Wire Blueprints sidebar (expanded) + step navigator; main content takes remaining flex space (`min-w-0`).
3. Pointer capture during drag; prevent text selection; release commits width to state + storage.
4. Do not change engine JSON, session API payloads, or blueprint model fields.

#### Acceptance criteria (steps 53–55)

- Hovering the Blueprints ↔ viewport divider shows ↔; drag changes sidebar width within clamps; preference survives refresh in the same tab session.
- Collapse → expand restores the resized width (not forced back to the old fixed `w-64` unless never resized).
- Step navigator divider behaves the same relative to the step body.
- Double-click resets that panel to its default width.
- Exported / imported config JSON is unchanged by resize chrome.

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

Step navigator order (step **40**, updated step **46**): Target → Sources → Pre-filters → **Pre-join keys** → Joins → Derivations → **Mapping → Post-filters**. Only one step body is shown at a time (§4.3).

Work through steps in navigator order for the active blueprint.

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

Per blueprint, user selects which uploaded source files belong to this blueprint (supports use case C). The root table is always one file; additional files are joined in §5.3.5.

Maps to `sources.root_table` (`connection_ref`, `file_name`, `alias`).

#### 5.3.3 Pre-filters

Filters applied **before** join merge, **per source file** — always **individual table scope**, never cross-table.

**Locked product preference (step 39):**

| Topic | Decision |
| ----- | -------- |
| Scope | For **each source selected on this blueprint**, configure filters using **only that source’s** columns + alias |
| Framing | Sequential list of sources (root first, then each additional selected source) — **not** “Root table / Join tables” |
| Root | Builder → `blueprint.pre_filters` with `root_alias.column` only |
| Additional source | Same builder → `joins[].pre_filters` on the join that uses that file (attach on join create / export) |
| Not here | Join ON conditions (§5.3.5); cross-table rules that need another table’s columns |

**Example:** To keep only departments named `AI Engg` before/with the join, put a rule on the **dept** source pre-filters (`dept.name == 'AI Engg'`), not on root and not in post-filters as `dept.name`.

Column and operator pickers are **searchable dropdowns** (§3.2). Joins (§5.3.5) remain the place for join type / ON — not for discovering “which tables get pre-filters.” CASE-like join keys belong in **Pre-join keys** (§5.3.4), not pre-filters.

##### Filter expression token assistance (step **41**)

Predicate rows use searchable column pickers. **Expression** rows show a scoped **available-token** list; click inserts at the caret.

**Locked UX preferences:**

| Topic | Decision |
| ----- | -------- |
| When | Whenever an **expression** filter node is active (pre-filters, post-filters; same pattern as derivation Advanced tokens) |
| What | Show a **scoped available-token list** under the expression editor |
| Pre-filter scope | That source’s qualified columns only — `alias.column` (sample style); never `alias__column` |
| Post-filter scope | Unqualified **target** column names only (§5.3.7) |
| Interaction | Click inserts the token into the expression field at the caret |
| Empty | If scope is empty, show why (e.g. “Select root source first”) |
| Out of scope | Join ON stays predicates/groups only — no expression token panel there (§5.3.5 note) |

#### 5.3.4 Pre-join computed keys

**Purpose:** Let users **derive join keys** the same way they derive columns — Visual `CASE_WHEN` / COALESCE-style recipes + Advanced expression — **before** merge. Join ON then stays a simple merge-safe `upstream.col == joined.col` (§5.3.5).

**Pipeline intent (engine — §10.2 item 4):**

```text
pre-filters → pre-join computed keys → joins → derivations → mapping → post-filters
```

Config UI must not put SQL `CASE` / free-form expressions on join ON. Pre-join keys are the supported path for CASE-like join logic (Option A).

**Wizard placement:** new viewport step **Pre-join keys** — after **Pre-filters**, before **Joins** (step **46**). Optional when blueprint uses only one source; unlocked when root source is configured (same gate as Joins).

**Blueprint UI model (session + export adapter):**

| Field | UI control | Notes |
| ----- | ---------- | ----- |
| Key list | Section panel + Add key | Ordered list per blueprint |
| Output name | Text input | e.g. `effective_venture_id` — unique within upstream scope |
| Builder | Visual (default) + Advanced | Reuse derivation builder patterns (§5.3.6) |
| Scope | Auto | **Root frame only** (engine runs all `pre_join_derivations` before joins). Token pool = root `alias.column` + earlier pre-join key outputs. No joined-table columns (step **65**). |
| Reference form | Token pool | Qualified `{root_alias}.{variable_name}` e.g. `c.effective_venture_id` — same style as other wizard tokens |

**Export (step 49 / 56):** emit blueprint field `pre_join_derivations[]` (derivation-shaped: `variable_name`, `transform_type`, `expression` / REGEXP / CASE fields) **after** `pre_filters`, **not** inside `joins[].conditions` or post-join `derivations[]`. Omit when empty. Join ON references the materialized `{root_alias}.{variable_name}` only. **Official contract:** parent [`docs/REQUIREMENTS.md`](../docs/REQUIREMENTS.md) §2.3.5 / Phase **9.21** (schema + runtime accept the field).

**Native CASE (step 61):** imported and recipe-built CASE keys use engine `transform_type: "CASE"` (`branches` / `when` / `then` / `else` / optional `comment`) via blueprint `nativeCase`. Do not flatten CASE to empty EXPRESSION. Null/zero → default recipe emits native CASE; COALESCE-style recipe may remain EXPRESSION. **UI preview** of native CASE is a single line with spaces (no `\n` in the preview string — step **66**).

**Advanced EXPRESSION whitespace (step 66):** multi-line Advanced editors may wrap for readability; FE/BE adapters collapse newlines/tabs to single spaces on export so engine JSON expressions are single-line.

**Builder modes (parity with derivations where applicable):**

| Mode | Behavior |
| ---- | -------- |
| **Visual (default)** | Output name + searchable operation dropdown (`CASE_WHEN`, `COALESCE`-style null default, …) + scoped argument pickers from upstream token pool |
| **Advanced** | Monospace expression editor; **searchable** sidebar of valid upstream tokens (filter-as-you-type; click inserts — step **51**) |

Mode switching follows derivation rules: Visual → Advanced serializes when possible; Advanced → Visual confirms overwrite.

**Join integration (§5.3.5 / step 65):**

- **Match columns** left operand dropdown includes raw upstream columns **and** all named pre-join key outputs (listed **first** so they are not buried under long column lists).
- **Compound rules** left operands include the same pre-join keys; right operands unchanged (joined table or literal).
- Every pre-join key is available on **every** join ON — engine evaluates the full `pre_join_derivations[]` list on the root frame before the join loop. Refs are always `{root_alias}.{variable_name}`.

**Examples the UI must support:**

| User intent | Pre-join key | Join ON |
| ----------- | ------------ | ------- |
| Null/zero venture id → default 1 | Native CASE (`IS_NULL` OR `== 0` → default, else column) → `c.effective_venture_id` | `c.effective_venture_id == v.id` |
| COALESCE-style default | EXPRESSION / fillna-style recipe on upstream column | `alias.coalesced_key == joined.id` |
| Multiple keys / multiple joins | Several root keys before any join | Each join may reference any named root key |

**Validation (UI + cascade):**

- Output name required, unique per blueprint pre-join key list.
- Builder must reference only root-scoped columns / earlier pre-join keys.
- Cascade plain-language errors for missing/renamed pre-join key refs on Join ON.

**Relationship to step 45:** the Join ON Null/zero helper was interim and is **removed in step 50**; CASE-like keys live only in Pre-join keys.

**Out of scope (Phase 1):**

- Expression objects on `joins[].conditions` (§10.2 item 5).
- Post-join derivations as join keys (derivations still run after joins — §5.3.6).
- Engine implementation in `csv_data_transformer/` from Config UI PRs.

#### 5.3.5 Joins

**Joins** (when blueprint uses 2+ sources): **Add Join** opens a modal dialog.


| Modal field    | UI control                                                        | Engine field           |
| -------------- | ----------------------------------------------------------------- | ---------------------- |
| Join type      | Searchable dropdown: `INNER`, `LEFT`, `RIGHT` (engine also supports `OUTER`) | `joins[].join_type`    |
| Secondary file | Searchable dropdown from uploaded files                                      | `joins[].file_name`    |
| Alias          | Text input                                                        | `joins[].alias`        |
| **Join ON**    | Progressive condition UI (see below)                              | `joins[].conditions[]` |


Sequential joins only — no arbitrary join graphs.

##### Join ON — progressive UX (steps **43–45**)

Join ON must cover every pattern the **engine can actually run** today: predicates + nested **AND** / **OR** groups, with at least one **merge-safe** `upstream.col == joined.col` key. Reuse filter builder patterns (§5.3.3) for compound mode, adapted for join operand scoping.

**Progressive modes** (Join modal):


| Mode | UI | Audience |
| ---- | -- | -------- |
| **Match columns** (default) | Compact key-pair list: Left (upstream) · Right (joined). Add key. Emits equality column predicates (implicit AND across pairs). Left list includes **Pre-join key** outputs | Most users |
| **Compound rules** | Full condition builder (`allowExpressions={false}`): predicates + nested AND/OR | Power users |

Mode switches must not silently destroy work: Match ↔ Compound serialize when possible.

**CASE-like keys (step 50):** do **not** use a Join ON helper. Use **Pre-join keys** (§5.3.4) — recipe “Null or zero → default” opens that builder; then Match columns on `alias.effective_* == joined.id`.

**Supported condition forms (export):**


| Form             | UI                                            | Engine JSON                                      |
| ---------------- | --------------------------------------------- | ------------------------------------------------ |
| **Predicate**    | Single rule row / key pair                    | `{ left, operator, right?, right_type? }`        |
| **Group**        | Nestable **AND** / **OR** container           | `{ logic, conditions: [...] }`                   |
| **Implicit AND** | Multiple top-level predicates / key pairs     | Top-level `conditions[]` items combined with AND |


Groups may **nest** (e.g. `(A AND B) OR (C AND D)`).

**Predicate / key-pair scoping:**


| Field      | Control                    | Scope rule                                              |
| ---------- | -------------------------- | ------------------------------------------------------- |
| Left (Match) | Searchable dropdown      | `root_table` + preceding joins + **Pre-join keys**      |
| Left (Compound) | Searchable dropdown   | Same as Match **or** the table being joined (sample-compatible post-merge predicates) |
| Operator   | Searchable dropdown — full engine set | See operators below                                     |
| Right      | Searchable dropdown or literal input  | Joined table (Match); upstream ∪ joined ∪ literal (Compound) |
| Right type | Auto or explicit           | `column` or `literal`                                   |


**Operators** (engine-supported in join conditions): `==`, `!=`, `<`, `<=`, `>`, `>=`, `IN`, `NOT_IN`, `LIKE`, `NOT_LIKE`, `IS_NULL`, `IS_NOT_NULL`.

**Merge-key rule (must enforce in UI + cascade):** Save / export requires ≥1 **column == column** predicate (`right_type: column`) that can serve as a pandas merge key. Warn or block when the tree has no such key (literals-only or OR-only trees that cannot merge safely). Prefer merge-safe equality keys; other predicates may become post-merge filters and can break LEFT JOIN semantics.

**Recipes strip** (one-click starters):

- Single key
- Two-key AND
- Alternate key OR (e.g. SKU or legacy SKU)
- “Null or zero → default id” → navigates to **Pre-join keys** with CASE_WHEN starter (step **50**) — does **not** insert OR-trees on Join ON

**Live summary:** show a human-readable ON chip in the modal and on the Joins list (e.g. `c.department_id = v.id`, `(A AND B) OR C`), not raw JSON. Warn icon on the list when merge-key validation fails.

**Examples the UI must support:**

- Simple key: `emp.department_id == dept.id`
- Multi-key AND: `emp.id == dept.emp_id` **AND** `emp.region == dept.region`
- Alternate match: **OR** group — `emp.sku == prod.sku` **OR** `emp.legacy_sku == prod.sku`
- Nullable guard: `dept.end_date IS_NULL` **OR** `dept.end_date >= emp.hire_date`
- Null/zero default: use **Pre-join keys** (§5.3.4) — e.g. `effective_venture_id` then `c.effective_venture_id == v.id`

**Unsupported on Join ON (Phase 1 — do not invent JSON):**

- SQL `CASE … END` / `COALESCE` on either side of ON — use **Pre-join keys** (§5.3.4) instead
- Free-form expression join keys
- Post-join derivations as join keys (derivations run **after** joins — §5.3.6)

**Advanced mode (optional):** toggle to view/edit the condition tree as formatted JSON within the join modal (same guardrails as derivation Advanced mode).

**Operand scoping (strict):** left operands from upstream tables; right operands from the joined table only (or literals for non-key guards).

#### 5.3.6 Derivations

Calculated fields after joins, before mapping. Opened via modal or inline panel.

**Dependency scope:** `root_table` columns + all `joins[]` aliases. Saved outputs register as `deriv.{variable_name}` in engine JSON and appear in the mapping autocomplete pool immediately.

**Hybrid builder — two modes:**


| Mode                         | Behavior                                                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Visual Builder (default)** | Output name + searchable operation dropdown (`CONCAT`, `ADD`, `SUBTRACT`, `CASE_WHEN`, `UPPERCASE`, …) + searchable argument dropdowns from scope pool. No free-form typing. |
| **Advanced Query**           | Monospace editor for custom expression logic; **searchable** sidebar lists valid tokens (`emp.salary`, `dept.id`, `deriv.*`) — filter-as-you-type; click inserts (step **51**). |


**Mode switching:**

- Visual → Advanced: serialize visual state to text when possible.
- Advanced → Visual: confirm *"Switching back to Visual Builder may overwrite your custom advanced query. Proceed?"*

Adapter maps UI operations to engine `derivations[]` (`EXPRESSION`, `CASE`, `REGEXP_REPLACE` per parent §2.3.6). Engine-native `CASE` (ordered `branches` / `when` / `then` / `else`) is preserved on import/export (step **61**) via `nativeCase` on the blueprint model — not flattened to empty EXPRESSION.

#### 5.3.7 Post-filters

**Pipeline fact (must not drift):** `post_filters` run **after** `mappings` on the **target** DataFrame. Emitted JSON keeps engine order (mappings before `post_filters`).

**Sample-backed shape:** Engine samples use **predicate / nested group and/or expression** on **unqualified target columns** (e.g. `"line_amount > 0"`). Do **not** emit `alias.column` or `alias__column` in post-filters.

**Business intent vs placement:**

| User intent | Where it belongs |
| ----------- | ---------------- |
| Filter one source before/with join (e.g. only dept `AI Engg`) | That source’s **pre-filters** (§5.3.3) — `dept.name == 'AI Engg'` |
| Filter the **output row** after columns are mapped (e.g. keep rows where mapped `department_name` is `AI Engg`) | **Post-filters** on that **target** column name |

Post-filters are **not** a multi-table working-set filter with `emp.*` / `dept.*`. Cross-table logic is: join (+ optional join pre-filters) → map needed columns onto the target → filter those target names.

**Locked product preference (steps 40 / 58):**

| Topic | Decision |
| ----- | -------- |
| Column picker | **Mapped / target columns only** — no join or `deriv.*` tokens |
| Step placement | **Post-filters after Mapping** in the step navigator so “post” matches pipeline timing |
| Copy | Filters apply to **output / mapped target columns**, not source aliases |
| UI forms | Predicate / group / expression allowed in the wizard (§3.2) |
| Export (step **58**) | Adapter emits **dual sample-compatible** JSON: predicate / nested group **and** `{ "type": "expression", "value": "…" }` with unqualified target names. Do **not** flatten post-filters to a single form. |

#### 5.3.8 Mapping grid

Dense spreadsheet table — each row = one `mappings[]` object.

**Value sources (per target column):** every mapped target column is populated from **exactly one** of:

| User choice | UI label (suggested) | Engine `source_type` | `source_value` |
|---|---|---|---|
| **Source column** | Source column | `DIRECT` | Qualified column, e.g. `emp.email`, `dept.name` |
| **Derived column** | Derived column | `DERIVED` | Derivation reference, e.g. `deriv.full_name` |
| **Hard-coded value** | Constant | `EXPRESSION` (quoted literal) | User types `USA`; adapter emits `'USA'` |
| **Expression (advanced)** | Expression (advanced) | `EXPRESSION` (formula) | Pandas formula as-is, e.g. `ord.qty.where(ord.qty < 0)` (step **62**) |

Guided modes remain Source / Derived / Constant. Complex reusable formulas still belong in **derivations** (§5.3.6) when a named `deriv.*` is preferred; mapping EXPRESSION is for one-off engine formulas and lossless import of sample `EXPRESSION` rows that are not pure quoted literals.

**Layout:** full-width scroll, sticky header (`sticky top-0`), compact padding (`py-1 px-2` equivalent). Tab advances cells; arrow keys navigate.

| Column | Control | JSON key | Rules |
|---|---|---|---|
| Target Column | Text input | `target_column` | Unique, required |
| Value source | Searchable dropdown | `source_type` | UI: `DIRECT` \| `DERIVED` \| `CONSTANT` \| `EXPRESSION`. Default `DIRECT` |
| Value | Control varies by source | `source_value` | See table below |
| Cast To | Searchable dropdown | `cast_to` | UI: `str`, `int`, `float`, `bool`. Adapter → engine dtypes (`int64`, `float64`, …) |
| Nullable | Toggle | `is_nullable` | Default `true` |
| Default if null | Optional text | `default_value` | Fallback when a **source**, **derived**, or **expression** value is null (not used for **constant** rows) |
| Actions | Trash icon | — | Delete row |

**Value control by source:**

| Source | UI control | Options / input |
|---|---|---|
| **Source column** | Searchable dropdown | All `root_table` and `joins[]` columns (`emp.first_name`, `dept.code`, …) |
| **Derived column** | Searchable dropdown (or link to §5.3.6) | Saved derivations only (`deriv.{name}`); name must be a G0 identifier (step **69**) |
| **Hard-coded value** | Plain text input | User-typed literal; adapter emits quoted `EXPRESSION` literal |
| **Expression (advanced)** | Monospace text input | Formula as stored in engine JSON; no auto-quoting (step **62**) |

**Import rule (step 62):** engine `EXPRESSION` whose entire `source_value` is a single quoted string literal hydrates as **Constant**; any other `EXPRESSION` hydrates as **Expression (advanced)** and must not be unquoted into a constant.

**DERIVED G0 refs (step 69):** engine accepts only `source_type: "DERIVED"` with `source_value` matching `deriv.{name}` where `{name}` is `[a-zA-Z_][\w]*` (no spaces/hyphens). Derivation output names must follow the same rule. FE/BE adapters normalize a bare identifier to `deriv.{name}` on export; invalid refs fail cascade / `ConfigBuildError` with a plain-language message (not a silent omit).

**Type inference (optional helper):** when value source is **Source column**, infer `cast_to` from sample data; user can override per row.

**Edge cases:**

- Changing value source clears `source_value` immediately.
- Red highlight when `target_column` is blank, or when **Source column** / **Derived column** references a deleted alias, column, or derivation.
- **Derived column** rows also error when the ref is not a valid `deriv.name` identifier (step **69**).
- **Hard-coded value** and **Expression (advanced)** rows skip column/derivation pool validation (value text only).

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
| 2   | **Join operand scope** — enforced per §5.3.5 predicate row rules.                                                                                                                                                                                                |
| 3   | **Sequence sync** — blueprint reorder updates all `sequence_order` values.                                                                                                                                                                                       |
| 4   | **G0 on export** — compiled JSON must pass `schema/config.schema.json`.                                                                                                                                                                                          |
| 5   | **Round-trip** — load → edit → re-export must preserve UI-supported features, including dual post-filters, native CASE, and mapping EXPRESSION formulas (§5.3.7–§5.3.8). |
| 6   | **Compact validation banner (step 68)** — blocking issues stay compact by default (summarize repeated mapping source errors); provide **Show details** / **Hide details** to list every message. Do not let long issue lists crowd out the active step body. |


---

## 7. Engine adapter (UI → JSON)

The UI may use simplified labels; the adapter must emit **sample-compatible** engine JSON (structure and reference style per §1):


| UI concept | Engine target |
|---|---|
| Source column | `source_type: DIRECT`, `source_value: "{alias}.{column}"` |
| Derived column | `source_type: DERIVED`, `source_value: "deriv.{variable_name}"` (bare identifiers normalized; invalid identifiers rejected — step **69**) |
| Hard-coded value | UI `CONSTANT` → engine `EXPRESSION` quoted literal (e.g. `'USA'`) |
| Expression (advanced) | UI `EXPRESSION` → engine `EXPRESSION` formula as-is (step **62**); never auto-quoted |
| Native CASE (derivation / pre-join) | `transform_type: CASE` with ordered `branches` / `when` / `then` / `else` / optional `comment` (step **61**); hydrate into `nativeCase` |
| Advanced EXPRESSION whitespace | Collapse newlines/tabs to spaces on export for derivations / pre-join keys (step **66**); native CASE remains structured (not a multi-line string) |
| Visual derivation ops | `derivations[].transform_type` + fields per parent §2.3.6 (`EXPRESSION`, `CASE`, `REGEXP_REPLACE`) |
| `cast_to` shorthand | `str`, `int64`, `float64`, `datetime64[ns]` |
| Connections | Auto-generate `LOCAL_FILE_DIRECTORY` entry with uploaded `file_name` refs |
| Pre-join keys | Official `pre_join_derivations[]` after `pre_filters`; omit when empty (steps **49** / **56**) |
| Join pre_filters | `joins[].pre_filters` with that join’s `alias.column` only |
| Root pre_filters | `blueprint.pre_filters` with root `alias.column` only |
| Post-filters | After `mappings` in emitted JSON; dual form (predicate/group **and** expression); **unqualified target** names only (step **58**) |
| Filter expression dialect (export, step **59**) | Frozen sample dialect: pre/join refs `alias.column`; post-filter refs bare `target_column`; fail export if physical `alias__column` (or qualified names in post-filters) appears. Token insert uses the same forms. |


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

- Running transforms inside the Config UI (Phase 2 — sources + config → API).
- Changing the parent `csv_data_transformer` package as part of Config UI checklist work.
- Authentication / multi-user persistence.
- Non-CSV formats.
- Join graphs beyond sequential `sources.joins`.
- Node/canvas mapping graphs.

---

## 10. Sample contract & transformer clarity

### 10.1 Sample JSON is the UI contract

| Source | Role for Config UI |
| ------ | ------------------ |
| [`sampleConfig.json`](../sampleConfig.json) | **Primary sample (Option A)** — five blueprints in one file (direct + advanced + source-split); parent Appendix A |
| Other engine samples (e.g. `samples/manual_advanced`) | Secondary feature examples; not the primary UI contract |
| [`schema/config.schema.json`](../schema/config.schema.json) | Structural validity |

If a wizard capability is **not** demonstrated in samples, either (a) adapt export to the closest sample shape inside `config_ui/`, or (b) record it under §10.2 — do not change the engine from UI work.

### 10.2 Engine contract items (Phase 9 — resolved)

Engine track: [`docs/REQUIREMENTS.md`](../docs/REQUIREMENTS.md) **Phase 9**. Items **1–5** below are **resolved** by the engine (confirmed in parent **9.21**). Official pre-join field: `pre_join_derivations[]`. Config UI follow-ups **57–64** and polish **65–69** are complete (sample re-bind, dual post-filters, dialect freeze, native CASE, mapping EXPRESSION, contract-doc sync, `manual_advanced` acceptance, join-dropdown pre-join keys, expression whitespace, CASE preview, validation expand, DERIVED mapping G0 refs).

| # | Topic | Decision / status |
| - | ----- | ----------------- |
| 1 | **Post-filter predicates** | **Resolved** (engine **9.4**) — nested predicate/group **and** expression on unqualified target columns. Sample A.3 demonstrates both. UI dual export: checklist **58**. |
| 2 | **Post-filter meaning** | **Resolved** (engine **9.4**) — after mappings on **target** columns only. Cross-table → source/join `pre_filters`. |
| 3 | **Filter expression dialect** | **Resolved** (engine **9.4** + samples) — prefer `alias.column` (pre) / bare target names (post). UI freeze emit: checklist **59**. |
| 4 | **Pre-join computed keys** | **Phase 9 resolved** via blueprint `pre_join_derivations[]`. **Superseded for new work by Phase 10** — per-join `left_derivations` / `right_derivations` ([`docs/PHASE_10_JOIN_SIDE_DERIVATIONS.md`](../docs/PHASE_10_JOIN_SIDE_DERIVATIONS.md)). Top-level field deprecated with migrate-on-import. |
| 5 | **Expression join ON** | **Resolved / rejected** (engine **9.2–9.3**) — predicates/groups only; CASE-like keys via `pre_join_derivations`. |
| 6 | **Kitchen-sink sample** | **Resolved / shipped** — [`sampleConfig.json`](../sampleConfig.json) Option A catalog is the primary UI contract. |

---

## 11. References


| Document                                                    | Purpose                                          |
| ----------------------------------------------------------- | ------------------------------------------------ |
| `[codeSanityGuilinesForAI.md](codeSanityGuilinesForAI.md)`  | Implementation rules (UX, FE, BE, errors, tests) |
| `[docs/REQUIREMENTS.md](../docs/REQUIREMENTS.md)`           | Engine spec, use cases, config model             |
| `[docs/CONFIG_TEMPLATE.md](../docs/CONFIG_TEMPLATE.md)`     | Config field reference                           |
| `[schema/config.schema.json](../schema/config.schema.json)` | Output JSON Schema                               |
| `[sampleConfig.json](../sampleConfig.json)`                 | Primary sample structure (UI contract)           |
| `[docs/PHASE_10_JOIN_SIDE_DERIVATIONS.md](../docs/PHASE_10_JOIN_SIDE_DERIVATIONS.md)` | Phase 10 CR — per-join left/right key derivations |


---

## 12. Checklist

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

- [x] **10.** Viewport — **Joins** — Add Join modal, compound ON (predicates + nested AND/OR), full operators, scoped operands (§5.3.5).  
  *Test:* join two uploaded sources with a simple key, then an OR group.

- [x] **11.** Viewport — **Derivations** — hybrid Visual + Advanced builder; outputs register in token pool (§5.3.6).  
  *Test:* create a derivation; confirm it appears in downstream pickers (step 13).

- [x] **12.** Viewport — **Post-filters** — rules on target column names (§5.3.7).  
  *Test:* add a post-filter using target headers from step 7.

- [x] **13.** Viewport — **Mapping grid** — source column / derived column / hard-coded value / advanced expression per row; cast, nullable (§5.3.8).  
  *Test:* map columns for use case A; use derived output from step 11; add a constant row; advanced formula mode covered in step **62**.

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

Blueprint step focus (§4.3):

- [x] **38.** **Single-step navigator** — one config step visible at a time; section navigator highlights current step; click jumps to unlocked steps; gray out gated steps; keep **Prev** / **Next** (§4.3).
  *Test:* with no root source, Mapping is grayed; after Sources + Target columns, click Mapping (or Next) opens it; current step stays highlighted in the navigator.

Filter UX corrections (§5.3.3 / §5.3.7) — **Config UI only**; sample-compatible export (§1, §10):

- [x] **39.** **Pre-filters per selected source (table scope)** — sequential list of **all sources on this blueprint**; each panel scoped to **that source’s alias only**; not “Root / Join tables.” Emit `blueprint.pre_filters` + `joins[].pre_filters` (§5.3.3).
  *Test:* root + 2 included sources → three panels; root rules use only root alias; dept rules only `dept.*`; join ON UI untouched; export places secondary rules under the matching `joins[]` entry.

- [x] **40.** **Post-filters after Mapping + target columns only** — navigator order ends `… → Mapping → Post-filters`; picker = mapped/target columns only; copy: output filters, not `emp.*` / `dept.*`. Cross-table “filter by other table” guidance points users to **pre-filters** on that source (§5.3.7).
  *Test:* order is Mapping then Post-filters; picker shows `department_name` not `dept.name`; helper copy mentions mapping then filter.

- [x] **41.** **Filter expression token list** — expression rows show scoped tokens (pre-filter = that source’s `alias.column`; post-filter = bare target names); click-to-insert when practical (§5.3.3).
  *Test:* root expression shows `emp.*` only; post-filter expression shows target names only; no `alias__column` tokens in the list.

- [x] **42.** **Sample-compatible post-filter export (UI adapter)** — initial unqualified-target export work (§5.3.7, §7). **Superseded by step 58:** current contract is dual predicate/group **and** expression forms (do not flatten post-filters to one form).
  *Test (historical):* export a post-filter on `department_name` with bare target names; no `dept.name` / `emp__id` in `post_filters`; file changes only under `config_ui/`.

Join ON progressive UX (§5.3.5) — **Config UI only**; sample-compatible predicates/groups; no CASE-on-ON JSON:

- [x] **43.** **Match columns + merge-key validation** — default Join ON mode is key-pair list (upstream · joined); require ≥1 `col == col` merge key before Save; cascade shows plain-language errors; emit existing `conditions[]` predicates (§5.3.5).
  *Test:* add LEFT join with one key pair → export has equality column condition; remove all column==column keys → Save blocked / cascade error.

- [x] **44.** **Compound rules + recipes + ON summary** — Compound mode reuses condition builder (no expressions); recipe starters (single key, two-key AND, alternate OR); live ON summary in modal and Joins list (§5.3.5).
  *Test:* recipe “alternate key OR” inserts nested OR group; Joins list shows human summary; Match ↔ Compound round-trips when possible.

- [x] **45.** **Null/zero → default join-key helper** — guided helper for CASE-like keys with honest copy (prepare effective column or wait on §10.2); does not emit unsupported CASE-on-ON; optional path to simple key + pre-filter (§5.3.5). **Superseded by step 50** (helper removed; recipe opens Pre-join keys).
  *Test:* open helper from recipe; copy explains unsupported CASE on ON; choosing “simple join on key” yields a normal merge-safe predicate only.

Pre-join computed keys (§5.3.4, Option A) — **Config UI + §10.2 engine contract**; CASE-like join logic via derived keys before merge:

- [x] **46.** **Pre-join keys — navigator + blueprint model** — new step between Pre-filters and Joins; `preJoinKeys[]` in blueprint session model; gate unlocked with root source; optional when single-source blueprint (§5.3.4).
  *Test:* step appears in navigator order; persists keys in session; locked until Sources complete.

- [x] **47.** **Pre-join key builder (Visual + Advanced)** — Add/Edit modal reuses derivation builder patterns (`CASE_WHEN`, COALESCE-style recipes, Advanced expression); upstream scope only (root + prior joins); output name + token `alias.column` in scoped pool (§5.3.4, §5.3.6).
  *Test:* create `effective_venture_id` CASE for null/zero → 1; token list shows `c.effective_venture_id`; joined-table columns absent from picker.

- [x] **48.** **Join ON references pre-join keys** — Match columns / Compound left operands include pre-join key outputs; ON summary shows computed key; cascade errors on missing refs (§5.3.4, §5.3.5). **Aligned to engine root-alias semantics in step 65** (all keys available on every join).
  *Test:* join `c.effective_venture_id == v.id`; broken ref blocks Save; summary readable on Joins list.

- [x] **49.** **Export adapter + hydrator** — emit pre-join keys as `pre_join_derivations[]` separate from `joins[].conditions` and post-join `derivations[]`; round-trip for UI-supported subset (§5.3.4, §10.2 item 4). **Promoted to official contract in step 56 / parent 9.21.**
  *Test:* export contains pre-join key definition + simple join equality; downloaded JSON does not put CASE on ON; hydrator restores wizard state.

- [x] **50.** **Demote null/zero helper → pre-join key recipe** — recipe “Null or zero → default” opens Pre-join key builder with CASE_WHEN starter; remove or hide standalone Null/zero → default join mode; update Join ON copy to point users to Pre-join keys (§5.3.4, §5.3.5).
  *Test:* venture_id example: recipe → pre-join key → Match columns join only; no OR-tree on ON required.

Token pickers UX — large scoped lists need search (derivations + pre-join keys):

- [x] **51.** **Searchable token sidebar (shared)** — shared filter-as-you-type token list for Advanced (and other long token panels): search box filters `alias.column` / `deriv.*` labels; empty state when no matches; click still inserts at caret / into expression. Reuse in **Derivation** and **Pre-join key** modals (§5.3.4, §5.3.6).
  *Test:* type a partial column name in Derivation Advanced sidebar → list narrows; same control in Pre-join key Advanced sidebar; clear search restores full scoped list.

- [x] **52.** **Token pool panels on section pages** — Derivations “Token pool” and Pre-join keys “Upstream token pool” use the same searchable list pattern when lists are long (§5.3.4, §5.3.6).
  *Test:* with many columns, filter the section token pool without opening the modal.

Resizable shell panels (§4.4) — Cursor-style drag dividers for Blueprints sidebar + step navigator:

- [x] **53.** **Shared horizontal resize handle** — reusable divider: ↔ cursor on hover, pointer-drag width, min/max clamps, double-click reset, keyboard nudge, `sessionStorage` persistence helper; no loud chrome (§3.4, §4.4).
  *Test:* unit/hook or component test for clamp + persist; hover/drag/double-click behave in isolation.

- [x] **54.** **Resizable Blueprints sidebar** — expanded sidebar width drag-resizable vs main viewport; collapse rail unchanged; expand restores last width (§4.2, §4.4).
  *Test:* drag widen/narrow; collapse then expand keeps custom width; export JSON unaffected.

- [x] **55.** **Resizable step navigator** — step rail width drag-resizable vs step body (§4.3, §4.4).
  *Test:* drag navigator wider; step body still scrolls; preference survives refresh in-session.

Engine Phase 9 alignment (§10.2) — parent **9.6–9.9** / **9.13** / **9.20–9.21** landed (`pre_join_derivations` official; Option A sample shipped):

- [x] **56.** **Promote pre-join keys to official contract** — `pre_join_derivations[]` is first-class (parent **9.21**); export when keys exist; G0 via engine schema passes; §5.3.4 + step **49** notes updated (§10.2 item 4).
  *Test:* export config with `pre_join_derivations` + simple ON → `validate` against parent schema succeeds; hydrator round-trips.

- [x] **57.** **Re-bind sample contract to expanded `sampleConfig.json`** — primary examples include nested join ON, nested pre/post filters, CASE/`LIKE` derivations, use cases C/D (§1, §10.1, engine **9.13**). Contract tests load all five blueprints and preserve the step-57-owned shape: metadata/order, targets, roots/sequential joins, nested ON and pre-filters, EXPRESSION/REGEXP/CASE derivations, `pre_join_derivations`, mappings, and source-split blueprints. Dual post-filter export completed in step **58**; native CASE fidelity completed in step **61**.
  *Test:* Load/import all kitchen-sink blueprints without inventing fields; hydrate nested pre/post-filter and CASE nodes; preview/generate matches the step-57-owned sample shape; typed `IN` literals survive round-trip.

- [x] **58.** **Post-filter dual export** — emit predicate/group **and** expression forms on target columns per engine **9.4** / sample (§5.3.7, §10.2 item 1). FE and BE adapters reuse the shared filter AST; keep both forms on round-trip (replaces the earlier single-form adapter from step **42**).
  *Test:* export one nested group post-filter and one expression post-filter; both validate; kitchen-sink `post_filters` round-trip preserves dual form.

- [x] **59.** **Freeze filter expression dialect** — emit `alias.column` (pre) / bare target names (post) consistently with Phase 9 samples; no `alias__column` in downloaded JSON (§10.2 item 3). Shared FE/BE dialect guards fail export on physical refs or qualified post-filter refs; token pickers only offer sample-safe tokens.
  *Test:* expression token insert + export matches expanded sample dialect; kitchen-sink filter trees contain no `__`; bad refs raise `ConfigBuildError`.

- [x] **60.** **Acceptance re-check vs kitchen-sink** — re-run acceptance **19–25** / **20** (compound ON) against expanded sample; confirm pre-join key stakeholder path (null/zero → default → Match columns) end-to-end in UI (§5.3.4, engine **9.20**). Covered by `backend/tests/test_acceptance_60.py` (TestClient + parent `validate`/`run`). Null/zero recipe emits native CASE (step **61**).
  *Test:* build stakeholder venture-style join in UI → export → parent `validate` + `run` succeeds; kitchen-sink import preserves 5 BPs, nested ON, dual post-filters.

- [x] **61.** **Native CASE derivation fidelity** — export and hydrate engine-native `transform_type: "CASE"` for both `pre_join_derivations[]` and `derivations[]`, preserving ordered `branches[]`, each `when` condition tree, `then`, `else`, and `comment`. Do not silently downgrade imported CASE definitions to empty or lossy `EXPRESSION` recipes (§5.3.4, §5.3.6).
  *Test:* import the `effective_product_sku` pre-join CASE and `status_tier` post-join CASE from `samples/manual_advanced/config.json`; edit and re-export without changing their native CASE structure; parent `validate` + `run` succeeds. Covered by `backend/tests/test_case_fidelity.py` plus kitchen-sink round-trip.

- [x] **62.** **Mapping EXPRESSION fidelity** — support engine `source_type: "EXPRESSION"` mappings as an explicit advanced mapping mode in addition to the guided Source column / Derived column / Hard-coded value choices. Hydration must distinguish quoted literal expressions from formula expressions and must never reinterpret a formula as a hard-coded constant (§5.3.8).
  *Test:* round-trip both `'MANUAL_TEST'` and `ord.qty.where(ord.qty < 0)` mappings from `samples/manual_advanced/config.json`; preserve `source_type`, `source_value`, cast, nullability, and default value exactly. Covered by `backend/tests/test_mapping_expression_fidelity.py`.

- [x] **63.** **Synchronize the Config UI contract docs** — §5.3.4 / §5.3.6–§5.3.8, §7 adapter table, and `codeSanityGuilinesForAI.md` describe dual post-filters, native CASE round-trip, mapping EXPRESSION handling, and polish **65–69** (join pre-join keys, expression whitespace, CASE preview, validation expand, DERIVED G0 refs). Active rules match steps **58**, **61**, **62**, and **65–69**.
  *Test:* repo search under `config_ui/` finds no active rule requiring single-form post-filter export or treating official `pre_join_derivations[]` as non-contract; examples agree with **58** / **61** / **62** / **65–69**.

- [x] **64.** **Lossless `manual_advanced` round-trip acceptance** — use `samples/manual_advanced/config.json` as the secondary feature-fidelity fixture after steps **58**, **59**, **61**, and **62**. Import → hydrate → preview/export must preserve all UI-supported semantics and remain runnable by the parent engine.
  *Test:* import the sample, export without edits, compare normalized semantic structures for nested joins, pre-filters, pre-join CASE, derivations, dual post-filters, mappings, casts/defaults/nullability; then parent `validate` + `run` matches `samples/manual_advanced/expected/`. Covered by `backend/tests/test_acceptance_64.py`.

UX / adapter polish after Phase 9 acceptance (§5.3.4–§5.3.5, §5.3.6, §5.3.8, §6):

- [x] **65.** **Pre-join keys on every Join ON dropdown** — Match / Compound left (and compound ON) operand lists include **all** named pre-join keys for every join index, qualified as `{root_alias}.{name}`, listed **before** raw columns. Builder scope is root-only (engine evaluates `pre_join_derivations` before the join loop). Updates §5.3.4 join integration / step **48** (§5.3.4, §5.3.5, parent §2.3.5).
  *Test:* create two pre-join keys then open join 1 Match columns → both `root.alias` keys appear at the top; second join still lists both; unit coverage in `joinOperands.test.ts`.

- [x] **66.** **EXPRESSION whitespace normalize on export** — Advanced multi-line editors (pre-join keys / derivations) may contain newlines for readability; FE `adaptDerivation` and BE assembler collapse whitespace (`\n` / tabs / runs of spaces → single spaces) when emitting `transform_type: "EXPRESSION"`. Native structured CASE is unchanged (not a string with line breaks) (§5.3.4, §5.3.6, §7).
  *Test:* export `CASE WHEN …\nTHEN …` advanced expression → single-line `expression` in JSON; covered by FE `derivations.test.ts` and BE `test_assembler_pre_join_keys.py`.

- [x] **67.** **Native CASE preview is single-line** — `NativeCasePreview` / `formatNativeCaseText` display CASE as one space-separated line (no `\n` join). Clarifies that preview formatting is UI-only; engine export remains structured `branches` / `when` / `then` / `else` (step **61**) (§5.3.4, §5.3.6).
  *Test:* open an imported native CASE pre-join key → preview reads `CASE WHEN … THEN … ELSE … END` on one line; `caseDerivations` unit test asserts no newline characters.

- [x] **68.** **Compact validation banner + Show details** — blocking cascade banner stays height-capped and summarizes repeated mapping “invalid value source” rows; **Show details** / **Hide details** expands the full per-issue list (scrollable). Mapping step shows the same compact summary with an expand control; error rows stay highlighted (§6, §5.3.8).
  *Test:* fill many incomplete mapping rows → banner shows one summary line + Show details; expand lists each `Mapping for …` message; collapse restores summary. Covered by `ValidationBanner.test.tsx`.

- [x] **69.** **DERIVED mapping G0 reference contract** — Mapping **Derived column** must emit `source_type: "DERIVED"` with `source_value: "deriv.{name}"` where `{name}` matches `[a-zA-Z_][\w]*` (engine G0). Derivation modal blocks invalid output names (no spaces/hyphens); cascade messages call out invalid DERIVED refs; FE/BE adapters normalize bare identifiers to `deriv.{name}` and reject otherwise with a clear build error (§5.3.6, §5.3.8, §7).
  *Test:* derivation named `full_name` → mapping picks `deriv.full_name` → G0 passes; name `full name` blocked in UI; bare `full_name` on a DERIVED row exports as `deriv.full_name`; covered by `mappings.test.ts` + assembler normalize helper.

Engine Phase 10 — per-join left/right keys ([`../docs/PHASE_10_JOIN_SIDE_DERIVATIONS.md`](../docs/PHASE_10_JOIN_SIDE_DERIVATIONS.md)). **Start UI steps only after parent 10.2–10.4 land:**

- [ ] **70.** **Remove global Pre-join keys step** — drop navigator step; migrate session `preJoinKeys` into join-scoped model; import hydrates top-level `pre_join_derivations` → first join `left_derivations` (parent **10.9** / CR §6).
- [ ] **71.** **Join modal — Derive left / Derive right** — buttons + key lists; reuse derivation builder; left token pool = upstream aliases; right = join alias only; export `joins[].left_derivations` / `right_derivations` (parent **10.10–10.11**). Continuous return to Match columns: new key appears in ON dropdowns immediately.
- [ ] **72.** **Cascade + recipes + acceptance** — null/zero recipe opens Derive left on active join; cascade validates scoped refs; round-trip kitchen-sink + `manual_advanced` after sample migration (parent **10.12**).
- [ ] **73.** **Seamless Native CASE for complex scenarios** — Conditional keys/derivations **default to Native CASE** (not empty Advanced). Progressive WHEN branches (add/reorder/delete) with the same searchable predicate/group builder as filters; THEN/ELSE with column picker; live one-line + structured preview; recipes (null/zero, blank→default, starter multi-branch). Soft nudge to chain a second key when branch count is high. Errors in plain language — never “numexpr” / “Python keyword” (parent **10.13** / **10.16** / CR §6.1).
- [ ] **74.** **SQL paste recovery (not a dead end)** — Detect `CASE WHEN` / `END` / ` AS name` in Advanced. Show short explanation + primary action **Switch to Native CASE** (clears invalid Advanced, opens CASE builder). Block assemble/export until resolved; optional best-effort parse of simple WHEN/THEN later — never silent corruption (parent **10.16**; pairs with G0 **10.14**).
- [ ] **75.** **Complex CASE acceptance walkthrough** — Configure a multi-branch join key and a chained follow-on derivation entirely in UI; export validates and runs; no forced hand-edit of JSON (parent **10.17**).

### Acceptance (19–30)

Verified 2026-07-17 via `backend/tests/test_acceptance_60.py` (and earlier API script `acceptance_19_25_api.py` + static FE review):

- [x] **19.** Use case **A** — 1 source, 1 target → valid downloadable JSON (after step **17**).
- [x] **20.** Use case **B** — join with compound ON conditions (AND/OR groups), 1 target (after steps **10**, **13**, **17**).
- [x] **21.** Use case **C** — 2+ blueprints, different sources (after steps **5**, **8**, **17**).
- [x] **22.** Use case **D** — 2+ blueprints, same source, different mappings (after steps **5**, **8**, **13**, **17**).
- [x] **23.** Target CSV data rows stripped with warning (verify at step **6**).
- [x] **24.** Loaded config round-trips through edit flow (after step **18**).
- [x] **25.** G0 passes on exported JSON for all supported scenarios (after step **17**).
- [x] **26.** FE has zero dependency on `csv_data_transformer` Python package.
- [x] **27.** UI matches §3.4 — professional, restrained, not plain defaults (review from step **2** onward).
- [x] **28.** User sees validation feedback without hunting for errors (after steps **14**, **17**, **68**).
- [x] **29.** Available column context visible during filter/join/derive/map steps (after steps **9–13**).
- [x] **30.** Every dropdown is searchable (verify from step **3** onward).