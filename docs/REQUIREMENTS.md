# CSV Data Transformer

## Document Status

| Field | Value |
|---|---|
| Version | 1.8 |
| Last updated | 2026-07-18 |
| Source inputs | `rawRequirements.txt`, `sampleConfig.json`, Config UI §10.2, Phase 10 join-side keys CR |
| Status | **Phase 9 complete** — **Phase 10** (per-join left/right key derivations) contract locked; see [`PHASE_10_JOIN_SIDE_DERIVATIONS.md`](PHASE_10_JOIN_SIDE_DERIVATIONS.md) |

---

## 1. System Overview

**CSV Data Transformer** (`csv_data_transformer`) is a pluggable, local-first data transformation engine written in **Python**, exposed primarily as a **REST API**. The system:

1. Accepts a JSON config and source data files via HTTP.
2. Validates the full configuration before any data operation.
3. Extracts data from uploaded CSV files referenced by the config.
4. Performs relational operations (joins, filters, column derivations) in memory using **Pandas**.
5. Returns **one or more transformed CSV files** in the HTTP response.

### 1.1 Primary Use Cases (v1)

Each blueprint produces **one target CSV**. A config may define **one or more blueprints**, so a single API request can return one or multiple output files.

| Use case | Source files | Blueprints | Output |
|---|---|---|---|
| **A — Single-file transform** | 1 CSV | 1 | **1** target CSV |
| **B — Multi-file join & transform** | 2+ CSVs (joined in one blueprint) | 1 | **1** target CSV |
| **C — Multiple outputs (different sources)** | 2+ CSVs across blueprints | 2+ | **2+** target CSVs |
| **D — Single source split** | **Same 1 CSV** for all blueprints | 2+ | **2+** target CSVs (column subsets + per-blueprint transforms) |

**Use case A:** Upload `orders.csv` only. No joins. Filters, derivations, mappings → one output.

**Use case B:** Upload `customer_master.csv` + `geo_address_mapping.csv`. Join in one blueprint → one output.

**Use case C:** Each blueprint uses its own source set. The Option A `sampleConfig.json` catalog (Appendix A) with 2+ independent blueprints → ZIP with multiple outputs.

**Use case D — single source split into multiple targets:** Upload **one** CSV (e.g. `orders.csv`). Config defines **two or more blueprints** that all read the same root file. Each blueprint has its own `sequence_order`, filters, derivations, column mappings, and target file — selecting different columns and applying different transforms per output.

> One request = one config = **1..N blueprints** = **1..N target CSVs**. Blueprints are **fully independent pipelines** — they may share the same source file(s) or use different ones.

### 1.2 Core Architecture Goals

| Goal | Description |
|---|---|
| Zero database dependency (current phase) | All `connection_ref` values resolve to a structured local directory containing source files. No external DB drivers in v1. |
| Fail-first at every phase | Config validation, I/O guards, transformation, and pre-write checks all abort immediately on failure — no partial writes, no silent skips. |
| Agentic code-generative friendliness | Highly structured, modular, type-hinted code with clear abstraction boundaries so AI agents can iterate on individual modules without regressions. |
| Extensibility without core edits | New file formats (XLSX, Parquet, YAML config) are added by implementing interfaces — orchestration code stays unchanged. |
| API-first delivery | Callers upload config + one or more data files; the service returns one or more transformed CSVs. No persistent storage required per request. |

### 1.3 Execution Modes

The same pipeline engine runs in two modes. The API is the **primary** interface; CLI is for local development and testing.

| Mode | Input | Output | Path resolution |
|---|---|---|---|
| **API** | HTTP multipart: config JSON + 1..N source CSV uploads | **1..M** transformed CSVs (file or ZIP) | Ephemeral per-request workspace (temp directory) |
| **CLI** | `--config` path on local filesystem | Files written to `target_path` in config | Paths from connection `base_path` / `target_path` |

In API mode, the service creates an isolated temp workspace per request, maps uploaded files into the workspace input directory by filename, runs the pipeline, and streams results back. The workspace is deleted after the response is sent.

### 1.4 Non-Goals (v1)

- Real-time streaming ingestion.
- Distributed execution (Spark, Dask).
- Row-level chunking / streaming reads (replaced by file-size guardrails).
- Database connectors — deferred to a future phase.
- UPSERT / APPEND / primary-key merge semantics (target CSV is always empty).
- Web UI / admin dashboard — API-only for v1.
- Long-lived async job queue — requests are synchronous per call (within timeout). See [`ASYNC_JOB_QUEUE_BRAINSTORM.md`](ASYNC_JOB_QUEUE_BRAINSTORM.md) for design exploration.

---

## 2. Configuration Model

Configuration is a single JSON document. The primary reference sample is **[`sampleConfig.json`](../sampleConfig.json)** — Option A catalog: direct, advanced, and source-split blueprints (Appendix A). Secondary sales-domain fixture: [`samples/manual_advanced/`](../samples/manual_advanced/README.md).

### 2.1 Top-Level Metadata

| Field | Required | Description |
|---|---|---|
| `$schema` | Recommended | JSON Schema URI for IDE validation and boot-time schema checks. |
| `migration_id` | Yes | Unique identifier for this migration run (logging, audit). |
| `client_id` | Yes | Tenant/client identifier (logging, audit). |
| `version` | Yes | Semantic version of the config document. |
| `connections` | Yes | Named connection definitions keyed by reference name. |
| `blueprints` | Yes | One or more transformation pipelines. Each blueprint produces exactly one target CSV. |

### 2.2 Connections

Each connection is keyed by a name referenced elsewhere via `connection_ref`.

**Supported type (v1):** `LOCAL_FILE_DIRECTORY`  
*(Alias accepted for backward compatibility: `LOCAL_CSV_DIRECTORY`)*

| Field | Required | Description |
|---|---|---|
| `type` | Yes | `LOCAL_FILE_DIRECTORY` |
| `base_path` | Yes | Directory containing source input files. |
| `target_path` | Yes | Directory where transformed output files are written. |
| `file_options` | No | Per-connection read/write options (see §2.2.1). Defaults applied when omitted. |

#### 2.2.1 Connection `file_options`

All options are configurable per connection to support future formats (e.g., XLSX).

| Field | Default | Description |
|---|---|---|
| `format` | `CSV` | Source/target file format. v1: `CSV`. Future: `XLSX`. |
| `encoding` | `utf-8` | File character encoding. |
| `delimiter` | `,` | Field delimiter (CSV). |
| `quote_char` | `"` | Quote character (CSV). |
| `header_row` | `true` | First row is column headers. |
| `max_file_size_mb` | `100` | Maximum allowed source file size. Exceeding this aborts before read. |

**Path resolution (CLI mode):**

- Source file path = `{base_path}/{file_name}`
- Target file path = `{target_path}/{file_name}`

**Path resolution (API mode):**

- Source file path = `{workspace}/input/{file_name}` — uploaded file must match `file_name` exactly.
- Target file path = `{workspace}/output/{file_name}` — always empty before write; never persisted after response.
- `base_path` and `target_path` in the config are **ignored** in API mode; the service injects the workspace paths.

### 2.3 Blueprints

Each blueprint defines one end-to-end pipeline: **one or more source CSVs in → exactly one target CSV out**.

Blueprints in the same config are **independent**. Multiple blueprints may reference the **same source file** (use case D — single source split) with different filters, derivations, and column mappings per blueprint.

| Field | Required | Description |
|---|---|---|
| `sequence_order` | Yes | Execution order among blueprints (ascending). Blueprint 1 runs fully before blueprint 2. |
| `blueprint_id` | Yes | Stable identifier for logging and error reporting. |
| `sources` | Yes | Root table and optional join definitions. |
| `target` | Yes | Single output file definition. |
| `pre_filters` | No | Filters applied on the root table before pre-join keys and joins. Default: `[]`. |
| `pre_join_derivations` | No | Computed join keys on the upstream (root) frame before sequential joins. Default: `[]`. See §2.3.5. |
| `derivations` | No | Sequential calculated variables **after** joins. Default: `[]`. See §2.3.6. |
| `mappings` | Yes | Target column definitions. |
| `post_filters` | No | Filters applied after mapping. Default: `[]`. |

> **Removed from v1:** `chunking_strategy`, `primary_keys`, `on_conflict`.

#### 2.3.1 Sources — Root Table

Always required. For use case A (single-file transform), this is the **only** source file.

| Field | Required | Description |
|---|---|---|
| `connection_ref` | Yes | Key into `connections`. |
| `file_name` | Yes | Filename within the connection's `base_path`. Must match an uploaded file (API) or exist on disk (CLI). |
| `alias` | Yes | Short prefix identifying the source in expressions (e.g., `cm`, `ord`). Must be unique within the blueprint. |
| `comment` | No | Human-readable documentation only. |

#### 2.3.2 Sources — Joins (Optional)

`joins` is an array. **Omit or set to `[]` when only one CSV is provided** (use case A). Add one entry per additional CSV to merge (use case B). Joins run sequentially in array order.

| Field | Required | Description |
|---|---|---|
| `join_type` | Yes | `LEFT`, `INNER`, `RIGHT`, or `OUTER`. |
| `connection_ref` | Yes | Connection for the join table file. |
| `file_name` | Yes | Filename for the join table. |
| `alias` | Yes | Prefix for join table columns. Must be unique within the blueprint. |
| `conditions` | Yes | Non-empty array of join predicates and/or condition groups. See **Join ON evaluation** below. |
| `pre_filters` | No | Optional filters on the join table **after read, before merge**. Same forms as blueprint `pre_filters`; references must use this join's `alias` only. Default: `[]`. |
| `comment` | No | Documentation only. |

**Join condition — predicate form:**

| Field | Required | Description |
|---|---|---|
| `left` | Yes | Qualified column reference, e.g. `cm.id` or a pre-join key `c.effective_venture_id` (§2.3.5). |
| `operator` | Yes | See §2.5 — Supported Operators. |
| `right` | Conditional | Literal value or qualified column reference. Not required for `IS_NULL` / `IS_NOT_NULL`. |
| `right_type` | Conditional | `column` or `literal`. Required when `right` is present. |

**Join condition — group form (compound / nested logic):**

| Field | Required | Description |
|---|---|---|
| `logic` | Yes | `AND` or `OR`. |
| `conditions` | Yes | Array of predicate or **nested** group objects (arbitrary depth). |

**Top-level combination:** Items in `joins[].conditions` are combined with **implicit AND**. Wrap siblings in an explicit `{ "logic": "OR"|"AND", "conditions": [...] }` group when you need different boolean structure.

##### Join ON evaluation (merge keys vs post-merge filters)

The engine does **not** evaluate the full ON tree as a single SQL-style join predicate. It splits each join's `conditions` into two phases (implemented in `engine/joins.py` + `PandasExecutionEngine.apply_join`):

| Phase | What qualifies | How it runs |
|---|---|---|
| **1. Merge keys** | Predicates where `operator` is `==` (or alias) **and** `right_type` is `column` (both sides are columns) | Passed to `pandas.merge` as `left_on` / `right_on` with `how` from `join_type` |
| **2. Post-merge filters** | Everything else — literal comparisons, `LIKE` / `NOT_LIKE` / `IN` / null checks, inequality ops, and any **OR** (or mixed) groups that are not pure equality-column AND trees | Evaluated on the **already merged** DataFrame; rows that fail the mask are dropped |

**Merge-key extraction rules:**

1. At least one merge key is **required**. If none are found, the join aborts (fail-first) with an actionable error on `conditions`.
2. Equality column predicates nested under pure **AND** groups are still collected as merge keys (AND trees flatten for key discovery).
3. Multiple merge keys → multi-column merge (`left_on` / `right_on` lists in order discovered).
4. A top-level item that is **only** merge-key equality (or an AND group of only such equalities) is consumed entirely by the merge and is **not** re-applied as a post-merge filter.
5. Any top-level item that mixes merge keys with non-keys, or uses **OR**, becomes a **post-merge** condition (the merge still uses every equality-column key found while flattening AND children).

**Operand scoping (authoring):** Prefer `left` = upstream / root (including pre-join keys) and `right` = the table being joined when declaring merge keys. Literals and non-equality operators are valid only as post-merge guards.

##### Join-type impact of post-merge filters

`join_type` controls the **merge** only. Post-merge filters always **drop** non-matching rows afterward:

| `join_type` | Merge behavior | After post-merge filter |
|---|---|---|
| `INNER` | Only key matches | Filter further restricts matches (same spirit as AND-ing extra predicates) |
| `LEFT` | Keep all left rows; right cols null when no key match | Rows that fail the post-merge mask are **removed** — including left-only rows that do not satisfy literal/OR/`LIKE` guards. This is **not** a SQL `LEFT JOIN … ON (keys AND extra)` that preserves unmatched left rows when extras fail. |
| `RIGHT` / `OUTER` | Same pattern for the corresponding pandas `how` | Post-merge drop can eliminate unmatched sides that a pure SQL ON clause would have kept |

**Authoring guidance:** Put **only** merge-safe `col == col` keys in ON when you need true LEFT/RIGHT/OUTER unmatched-row semantics. Put row filters that should not discard unmatched sides in join `pre_filters` (per-table) or later `post_filters` / mappings instead. If you intentionally want “merge on keys then keep only rows matching extra predicates,” nested ON post-merge filters are correct — document that intent in `comment`.

##### Nested join ON example

```json
"conditions": [
  {
    "left": "emp.department_id",
    "operator": "==",
    "right": "dept.id",
    "right_type": "column"
  },
  {
    "logic": "OR",
    "conditions": [
      {
        "left": "dept.status",
        "operator": "==",
        "right": "ACTIVE",
        "right_type": "literal"
      },
      {
        "logic": "AND",
        "conditions": [
          {
            "left": "dept.name",
            "operator": "LIKE",
            "right": "%Eng%",
            "right_type": "literal"
          },
          {
            "left": "dept.code",
            "operator": "IS_NOT_NULL"
          }
        ]
      }
    ]
  }
]
```

**Runtime for this example:**

1. **Merge** on `emp.department_id == dept.id` (`LEFT`/`INNER`/… per `join_type`).
2. **Post-merge filter:** keep rows where `dept.status == 'ACTIVE'` **OR** (`dept.name LIKE '%Eng%'` **AND** `dept.code` is not null).

##### Unsupported on Join ON (contract)

`joins[].conditions` items are **only** predicates or condition groups. Schema / G0 treat join conditions as `predicate | conditionGroup` — **not** the filter `expression` form (§2.3.4).

| Not allowed on Join ON | Why | Supported alternative |
|---|---|---|
| `{ "type": "expression", "value": "…" }` | Expression filters are for `pre_filters` / `post_filters` only | Predicate / nested group, or prepare a column then equality-join |
| SQL `CASE … END` / `COALESCE(…)` embedded in `left` or `right` | Join operands must be column refs or literals; merge needs plain `col == col` | `pre_join_derivations` (§2.3.5) → materialize `{root_alias}.{variable_name}` → ON equality |
| Free-form pandas / SQL text as a join “key” | Not a schema-valid condition item; cannot be a merge key | Same as above |
| Post-join `derivations[]` / `deriv.*` as join keys | Derivations run **after** joins (§4) | Pre-join derivations only |

**Invalid (do not emit):**

```json
"conditions": [
  {
    "type": "expression",
    "value": "emp__department_id == dept__id"
  }
]
```

```json
"conditions": [
  {
    "left": "CASE WHEN emp.department_id IS NULL THEN 0 ELSE emp.department_id END",
    "operator": "==",
    "right": "dept.id",
    "right_type": "column"
  }
]
```

**Valid pattern for CASE-like keys:**

1. Add a `pre_join_derivations` entry (e.g. `CASE` / `EXPRESSION`) that writes `emp.effective_department_id`.
2. Join with a normal merge-safe predicate:

```json
"conditions": [
  {
    "left": "emp.effective_department_id",
    "operator": "==",
    "right": "dept.id",
    "right_type": "column"
  }
]
```

Config UI and samples must follow this contract. Rejecting expression nodes on `joins[].conditions` at G0 is tracked in Phase **9.7**.

#### 2.3.3 Target

| Field | Required | Description |
|---|---|---|
| `connection_ref` | Yes | Connection for output path resolution. |
| `file_name` | Yes | Output filename. |
| `comment` | No | Documentation only. |

**Target file policy:**

- Target file must **not exist**, or must be **empty** (zero bytes) before write.
- If the target file exists and contains data, the pipeline **aborts** (fail-first).
- Write mode is always **full overwrite** of the empty target file.
- No primary keys, UPSERT, or APPEND semantics.

#### 2.3.4 Filters

`pre_filters` and `post_filters` accept an array of **predicate objects**, **group objects**, or **expression objects**. Array entries are applied sequentially (implicit AND across entries). Nested groups use `{ "logic": "AND"|"OR", "conditions": [...] }` as elsewhere.

| Filter | When (§4) | DataFrame | Column references |
|---|---|---|---|
| **Root `pre_filters`** | After extract, before pre-join keys / joins | Root working set | Qualified source columns: `alias.column` (predicates/groups). Expressions: `alias.column` preferred in config; engine may translate to physical `alias__column` before eval |
| **Join `pre_filters`** | After join file read, before merge | That join table only | This join's `alias` only |
| **`post_filters`** | After mappings, before write | **Target** DataFrame | **Unqualified target column names** only (same names as `mappings[].target_column`) — never `alias.column`, `alias__column`, or `deriv.*` |

**Not for joins:** The expression filter form must **not** appear under `joins[].conditions`. Join ON allows predicates and groups only (§2.3.2 — Unsupported on Join ON).

##### Shared forms

**Predicate form** (simple rules):

```json
{ "left": "<column_ref>", "operator": "==", "right": "ACTIVE", "right_type": "literal" }
```

**Group form** (compound / nested logic):

```json
{
  "logic": "AND",
  "conditions": [
    { "left": "<column_ref>", "operator": ">=", "right": "2024-01-01", "right_type": "literal" },
    { "left": "<column_ref>", "operator": "IN", "right": ["POSTED", "PAID"], "right_type": "literal" }
  ]
}
```

**Expression form:**

```json
{
  "type": "expression",
  "value": "<boolean pandas expression over the filter's DataFrame columns>"
}
```

##### Pre-filter examples (source / working-set scope)

```json
{ "left": "ord.order_status", "operator": "!=", "right": "CANCELLED", "right_type": "literal" }
```

```json
{
  "type": "expression",
  "value": "ord.qty > 0 and ord.unit_price >= 0"
}
```

##### Post-filters (both forms supported end-to-end)

Post-filters run on the **mapped target** frame. Cross-table logic belongs earlier (source/join `pre_filters` or joins) — map the needed columns first, then filter those target names.

**Both** of the following are first-class and valid in the same `post_filters` array:

| Form | Column dialect | Example |
|---|---|---|
| Predicate / nested group | Unqualified `target_column` in `left` / column `right` | `{ "left": "status_tier", "operator": "==", "right": "PREMIUM", "right_type": "literal" }` |
| Expression | Bare target names in `value` (no alias prefix) | `{ "type": "expression", "value": "line_amount > 0" }` |

**Predicate / group example:**

```json
"post_filters": [
  {
    "logic": "OR",
    "conditions": [
      {
        "left": "status_tier",
        "operator": "==",
        "right": "PREMIUM",
        "right_type": "literal"
      },
      {
        "logic": "AND",
        "conditions": [
          {
            "left": "department_name",
            "operator": "LIKE",
            "right": "%Eng%",
            "right_type": "literal"
          },
          {
            "left": "line_amount",
            "operator": ">",
            "right": 0,
            "right_type": "literal"
          }
        ]
      }
    ]
  }
]
```

**Expression example** (sample-backed shape):

```json
"post_filters": [
  {
    "type": "expression",
    "value": "line_amount > 0"
  }
]
```

**Mixed array** (implicit AND across entries):

```json
"post_filters": [
  {
    "left": "status_tier",
    "operator": "IN",
    "right": ["PREMIUM", "STANDARD"],
    "right_type": "literal"
  },
  {
    "type": "expression",
    "value": "line_amount > 0 and contact_email.str.contains('@')"
  }
]
```

**Rules:**

1. Post-filter `left` / expression tokens must match a `mappings[].target_column` (or be a literal `right`). Fail at G0 when a referenced target column does not exist in mappings.
2. Do **not** use `emp.*`, `dept.*`, `deriv.*`, or `alias__column` in `post_filters`.
3. Expression `value` is evaluated with `DataFrame.eval` on the target frame — prefer simple boolean expressions over side effects; unsafe constructs abort (fail-first).
4. Samples and Config UI must demonstrate **both** forms (`sampleConfig.json` A.3 / Config UI step **58**). Expression-only export remains acceptable for a single rule; it is not the only supported shape.

#### 2.3.5 Pre-join Derivations (Computed Join Keys)

Optional sequential list on the blueprint. Used when a join key must be **computed before merge** (e.g. null/zero → default id). This is the supported path for CASE-like join logic.

**When they run:** After root `pre_filters`, **before** sequential joins. They do **not** run inside `joins[].conditions` and are **not** post-join `derivations[]`.

**Shape:** Same transform types as post-join derivations (`EXPRESSION`, `REGEXP_REPLACE`, `CASE`) — reuse the field rules in §2.3.6 — but with different naming and scope.

| Field | Required | Description |
|---|---|---|
| `variable_name` | Yes | Output column name (no alias prefix). Must be unique within this blueprint's `pre_join_derivations` list. |
| `transform_type` | Yes | `EXPRESSION`, `REGEXP_REPLACE`, or `CASE`. |
| `comment` | No | Documentation only. |
| *(type-specific fields)* | Yes | Same as §2.3.6 for the chosen `transform_type`. |

**Naming (not `deriv.*`):**

| Context | Format | Example |
|---|---|---|
| Config / join ON reference | `{root_alias}.{variable_name}` | `c.effective_venture_id` |
| Physical column on working DataFrame | `{root_alias}__{variable_name}` | `c__effective_venture_id` |

Outputs are bound to the **root table alias**. Join ON then uses a normal merge-safe equality predicate, e.g. `c.effective_venture_id == v.id`.

**Scope for expressions / CASE `when`:** Root-table columns only (`{root_alias}.*`). Prior pre-join outputs in the same list may be referenced as `{root_alias}.{earlier_variable}`. Join-table columns are **not** available (joins have not run yet).

**Rules:**

1. Omit the field or set `[]` when unused.
2. Do **not** put SQL `CASE` / `COALESCE` / free-form expression objects on `joins[].conditions` (§2.3.2 — Unsupported on Join ON) — prepare the key here, then join on the materialized column.
3. Do **not** use the `deriv.` namespace for these outputs; that namespace is reserved for post-join `derivations` (§2.3.6).
4. `variable_name` must not collide with an existing root CSV column name (fail at G0).

**Example (null/zero → default join key):**

```json
"pre_filters": [],
"pre_join_derivations": [
  {
    "variable_name": "effective_venture_id",
    "transform_type": "CASE",
    "branches": [
      {
        "when": {
          "logic": "OR",
          "conditions": [
            { "left": "c.venture_id", "operator": "IS_NULL" },
            { "left": "c.venture_id", "operator": "==", "right": 0, "right_type": "literal" }
          ]
        },
        "then": 1
      }
    ],
    "else": "c.venture_id",
    "comment": "Default missing/zero venture_id to 1 before join."
  }
],
"sources": {
  "root_table": { "file_name": "customers.csv", "alias": "c" },
  "joins": [
    {
      "join_type": "LEFT",
      "file_name": "ventures.csv",
      "alias": "v",
      "conditions": [
        {
          "left": "c.effective_venture_id",
          "operator": "==",
          "right": "v.id",
          "right_type": "column"
        }
      ]
    }
  ]
}
```

#### 2.3.6 Derivations

Sequential list evaluated **after** joins. A variable created at step *N* is available at step *N+1*.

| Field | Required | Description |
|---|---|---|
| `variable_name` | Yes | Name in the `deriv` namespace (e.g., `formatted_phone`). |
| `transform_type` | Yes | `EXPRESSION`, `REGEXP_REPLACE`, or `CASE`. |
| `comment` | No | Documentation only. |

**`transform_type: EXPRESSION`**

| Field | Required |
|---|---|
| `expression` | Yes — pandas expression using `alias.column` or `deriv.variable_name` references. |

**`transform_type: REGEXP_REPLACE`**

| Field | Required |
|---|---|
| `source` | Yes — qualified column reference. |
| `pattern` | Yes — regex pattern string. |
| `replacement` | Yes — replacement string (may be empty). |

**`transform_type: CASE`**

| Field | Required |
|---|---|
| `branches` | Yes — array of `{ "when": <predicate or group>, "then": <literal or column ref or expression> }`. |
| `else` | No — fallback literal, column ref, or expression. |

**Reference in mappings:** `deriv.{variable_name}` (e.g., `deriv.formatted_phone`).

**Vs pre-join keys:** Post-join derivations may use all joined aliases and `deriv.*`. They must **not** be used as join ON keys (joins already completed). For CASE-like keys before merge, use §2.3.5.

#### 2.3.7 Mappings

Each mapping produces one target column in the output CSV.

| Field | Required | Description |
|---|---|---|
| `target_column` | Yes | Output column name (unqualified — no alias prefix). |
| `source_type` | Yes | `DIRECT`, `DERIVED`, or `EXPRESSION`. |
| `source_value` | Yes | Column reference or expression depending on `source_type`. |
| `cast_to` | Yes | `str`, `int64`, `float64`, `datetime64[ns]`. |
| `is_nullable` | Yes | When `false`, any null/NaN after casting aborts the pipeline before write. |
| `default_value` | No | Literal fallback when source evaluates to null (applied before nullable check). |

| `source_type` | `source_value` semantics |
|---|---|
| `DIRECT` | Qualified source column, e.g. `cm.global_uuid`. |
| `DERIVED` | Derivation reference, e.g. `deriv.formatted_phone`. |
| `EXPRESSION` | Pandas expression, e.g. `gam.country_code.fillna('USA')`. |

#### 2.3.8 Direct Mapping Only (No Transformation)

When there is **no transformation** — only column selection, optional rename, and type cast — the config uses this minimal shape. See **`sampleConfig.json`** blueprints `bp_direct_one_source_one_target` and `bp_direct_two_sources_one_target` (Appendix A.1 / A.2).

**Rules for direct-only configs:**

| Section | Value |
|---|---|
| `pre_filters` | `[]` (empty) |
| `pre_join_derivations` | `[]` (empty) or omit |
| `derivations` | `[]` (empty) |
| `post_filters` | `[]` (empty) |
| `mappings[].source_type` | Always `DIRECT` |
| `mappings[].source_value` | Qualified column: `{alias}.{source_column}` |
| `cast_to` | Type alignment only (`str`, `int64`, `float64`, `datetime64[ns]`) — not a business transform |

**Pattern 1 — one source, one target**

```json
{
  "blueprint_id": "bp_direct_one_source_one_target",
  "sources": {
    "root_table": { "file_name": "employees.csv", "alias": "emp" },
    "joins": []
  },
  "pre_filters": [],
  "pre_join_derivations": [],
  "derivations": [],
  "post_filters": [],
  "target": { "file_name": "employees_export.csv" },
  "mappings": [
    { "target_column": "employee_id", "source_type": "DIRECT", "source_value": "emp.id", "cast_to": "str", "is_nullable": false },
    { "target_column": "email", "source_type": "DIRECT", "source_value": "emp.email", "cast_to": "str", "is_nullable": true }
  ]
}
```

Upload: `employees.csv` → Output: `employees_export.csv`

**Pattern 2 — two sources (join), one target**

Same as pattern 1, plus a `joins` entry. Mappings pull columns from both aliases after the join:

```json
{
  "blueprint_id": "bp_direct_two_sources_one_target",
  "sources": {
    "root_table": { "file_name": "employees.csv", "alias": "emp" },
    "joins": [
      {
        "join_type": "LEFT",
        "file_name": "departments.csv",
        "alias": "dept",
        "conditions": [
          { "left": "emp.department_id", "operator": "==", "right": "dept.id", "right_type": "column" }
        ]
      }
    ]
  },
  "pre_filters": [],
  "pre_join_derivations": [],
  "derivations": [],
  "post_filters": [],
  "target": { "file_name": "employees_with_department.csv" },
  "mappings": [
    { "target_column": "employee_id", "source_type": "DIRECT", "source_value": "emp.id", "cast_to": "str", "is_nullable": false },
    { "target_column": "department_name", "source_type": "DIRECT", "source_value": "dept.name", "cast_to": "str", "is_nullable": true }
  ]
}
```

Upload: `employees.csv` + `departments.csv` → Output: `employees_with_department.csv`

> When transforms are needed, see the same file's `bp_advanced_multi_source_transforms` (Appendix A.3) for `pre_filters`, `pre_join_derivations`, `derivations`, mixed mappings, and `post_filters` — the blueprint structure is shared.

---

## 2.4 Column Naming Convention

Config uses **dot notation** for readability. The engine stores columns using **double-underscore** physical names — a widely used ETL convention (Spark, dbt, pandas merge suffixes).

| Context | Format | Example |
|---|---|---|
| Config reference | `{alias}.{column}` | `cm.status`, `til.unit_price` |
| Physical DataFrame column | `{alias}__{column}` | `cm__status`, `til__unit_price` |
| Pre-join key config reference | `{root_alias}.{variable_name}` | `c.effective_venture_id` |
| Physical pre-join key column | `{root_alias}__{variable_name}` | `c__effective_venture_id` |
| Derivation config reference | `deriv.{variable_name}` | `deriv.formatted_phone` |
| Physical derivation column | `deriv__{variable_name}` | `deriv__formatted_phone` |
| Target output column | `{target_column}` as declared | `company_name`, `tax_amount` |

**Rules:**

1. On read, prefix every source column with `{alias}__`.
2. After each join, prefix join-table columns with the join `alias`.
3. All expression translation replaces `alias.column` → `` `alias__column` `` before evaluation.
4. Pre-join derivations (§2.3.5) materialize as `{root_alias}__{variable_name}` on the root frame **before** joins; join ON may reference them like any other root column.
5. Post-join derivations (§2.3.6) materialize as `deriv__{variable_name}` and are referenced as `deriv.{variable_name}` in mappings.
6. Target mappings produce a **new** DataFrame with only `target_column` names (no alias prefix).
7. Aliases must be unique within a blueprint. Duplicate aliases fail config validation.

---

## 2.5 Supported Operators

Used in join conditions, filter predicates, and CASE `when` branches.

| Operator | Aliases | Description | `right` required |
|---|---|---|---|
| `==` | `=`, `EQ` | Equal | Yes |
| `!=` | `<>`, `NE` | Not equal | Yes |
| `<` | `LT` | Less than | Yes |
| `<=` | `LE` | Less than or equal | Yes |
| `>` | `GT` | Greater than | Yes |
| `>=` | `GE` | Greater than or equal | Yes |
| `IN` | | Value in list | Yes (array literal) |
| `NOT_IN` | `NOT IN` | Value not in list | Yes (array literal) |
| `LIKE` | | SQL-style pattern (`%`, `_`) | Yes |
| `NOT_LIKE` | `NOT LIKE` | Negated pattern match | Yes |
| `IS_NULL` | `IS NULL` | Value is null/NaN | No |
| `IS_NOT_NULL` | `IS NOT NULL` | Value is not null | No |

**`right_type` values:**

| Value | Meaning |
|---|---|
| `literal` | `right` is a constant (string, number, boolean, or array for `IN`). |
| `column` | `right` is a qualified column reference (`alias.column`). |

---

## 3. Architectural Design Patterns & SOLID Compliance

### 3.1 Factory Method Pattern

| Factory | Responsibility |
|---|---|
| `ConfigReaderFactory` | Instantiates a `ConfigReader` by file extension (`.json` → `JsonConfigReader`). |
| `DataReaderFactory` | Instantiates a `DataReader` by connection `file_options.format` (`CSV` → `CsvDataReader`; future `XLSX` → `XlsxDataReader`). |
| `DataTargetFactory` | Instantiates a `DataTargetWriter` by connection format. |

### 3.2 Strategy Pattern — Transformation Framework

| Component | Role |
|---|---|
| `ExecutionEngine` (ABC) | Generic interface for DataFrame mutations. |
| `PandasExecutionEngine` | Concrete strategy implementing filters, joins, derivations, mappings. |

**Constraint:** Orchestration logic must **not** contain inline pandas code. All mutations delegate to the engine strategy.

### 3.3 SOLID Enforcement

| Principle | Requirement |
|---|---|
| **SRP** | Config parsing, filesystem I/O, and DataFrame evaluation live in separate classes. |
| **OCP** | Adding XLSX, Parquet, or YAML config requires only new class files — zero orchestrator edits. |
| **LSP** | All concrete readers/writers/engines honor their ABC contracts. |
| **ISP** | Focused interfaces; no unused abstract methods. |
| **DIP** | Pipeline managers depend on ABCs, not concrete classes. |

### 3.4 Module Layout

```
csv_data_transformer/
├── __init__.py
├── __main__.py                  # CLI entry point (dev / local use)
├── api/
│   ├── app.py                   # FastAPI factory, OpenAPI metadata, router registration
│   ├── dependencies.py          # Shared DI (settings, orchestrator)
│   ├── middleware.py            # Request ID, timing headers
│   ├── exception_handlers.py    # Domain exception → JSON error mapping
│   ├── schemas/                 # Pydantic models for OpenAPI (request/response DTOs)
│   │   ├── errors.py            # ErrorResponse
│   │   ├── health.py            # HealthResponse
│   │   └── validate.py          # ValidateResponse
│   ├── routes/
│   │   ├── health.py            # GET /api/v1/health
│   │   └── transform.py         # POST /api/v1/transform, POST /api/v1/validate
│   ├── workspace.py             # Ephemeral per-request temp directory manager
│   └── responses.py             # File / ZIP response builders
├── config/
│   ├── models.py                # Typed config dataclasses / Pydantic models
│   ├── base.py                  # ConfigReader ABC
│   ├── json_reader.py           # JsonConfigReader
│   └── factory.py               # ConfigReaderFactory
├── connections/
│   ├── base.py                  # Connection model types
│   └── local_file.py            # LOCAL_FILE_DIRECTORY resolver
├── io/
│   ├── readers/
│   │   ├── base.py              # DataReader ABC
│   │   ├── csv_reader.py        # CsvDataReader
│   │   └── factory.py           # DataReaderFactory
│   └── writers/
│       ├── base.py              # DataTargetWriter ABC
│       ├── csv_writer.py        # CsvDataWriter
│       └── factory.py           # DataTargetFactory
├── engine/
│   ├── base.py                  # ExecutionEngine ABC
│   ├── pandas_engine.py         # PandasExecutionEngine
│   ├── column_names.py          # alias.column ↔ alias__column translation
│   ├── operators.py             # Operator dispatch for predicates
│   └── expressions.py           # Expression parsing / CASE / REGEXP_REPLACE
├── pipeline/
│   ├── validator.py             # Config + pre-flight validation
│   ├── orchestrator.py          # Blueprint sequencing
│   └── blueprint_runner.py      # Single-blueprint ETL flow
├── audit/
│   └── logger.py                # Structured logging setup
└── exceptions.py                # Domain-specific errors
schema/
└── config.schema.json           # JSON Schema for config validation
tests/
├── unit/
├── integration/
└── fixtures/                    # Sample CSV + config files
    └── e2e/                     # Golden-file E2E regression (input, config, expected)
data/
├── input/                       # Source fixture CSVs
└── output/                      # Target output (empty before runs)
```

---

## 4. Data Pipeline Processing Flow

For every blueprint, execute **sequentially** in this exact order:

```
[Validate Config & Pre-Flight] → [Extract Root] → [Root Pre-Filters]
  → [Pre-Join Derivations] → [Sequential Joins (if any)]
  → [Derivations] → [Mappings & Casts] → [Post-Filters] → [Target Verification] → [Load]
```

Each join step: read join file → prefix columns → **join pre-filters** (optional) → merge.

Each blueprint runs this flow independently. When `sources.joins` is empty, the **Sequential Joins** step is skipped. When `pre_join_derivations` is empty, that step is a no-op.

When a config defines multiple blueprints, repeat the full flow per blueprint (in `sequence_order`). Source files may be reused across blueprints; each blueprint writes to its own target file.

### 4.1 Validation Gates (Fail-First)

| Gate | When | Checks |
|---|---|---|
| **G0 — Config schema** | Before any blueprint | JSON Schema, required fields, unique aliases, valid operators, mapping completeness, pre-join key name collisions. |
| **G1 — Pre-flight I/O** | Before each blueprint extract | Source files exist, within `max_file_size_mb`, readable. Target file absent or empty. |
| **G2 — Post-extract** | After root read | Root file not empty unless blueprint explicitly allows (future flag). Log row count. |
| **G3 — Post-transform** | After derivations/mappings | No silent all-null columns for non-nullable mappings. |
| **G4 — Pre-write** | Before load | All `is_nullable: false` columns contain zero nulls. Target still empty/absent. |
| **G5 — Post-write** | After load | Output file exists, row count matches expectation, log final metrics. |

Any gate failure **aborts the entire run** immediately. Subsequent blueprints do not execute.

### 4.2 Step Details

| Step | Action |
|---|---|
| **1. Extract Root** | Read root file with connection `file_options`. Prefix columns as `{alias}__{column}`. |
| **2. Root Pre-Filters** | Apply `pre_filters` on the root DataFrame. Abort on evaluation error. |
| **3. Pre-Join Derivations** | Evaluate `pre_join_derivations` in order. Store each as `{root_alias}__{variable_name}`. Abort on evaluation error. Skip when `[]`. |
| **4. Sequential Joins** | If `joins` is non-empty: load each join file, prefix columns, apply optional `joins[].pre_filters`, then merge using `join_type` and **merge-key** equality conditions; apply remaining ON items as **post-merge filters** (§2.3.2). Left side may reference pre-join key columns. If empty: skip. |
| **5. Derivations** | Evaluate each post-join derivation in order. Store as `deriv__{variable_name}`. |
| **6. Mappings & Casts** | Build target DataFrame. Apply defaults, evaluate expressions, cast types. Abort on cast failure. |
| **7. Post-Filters** | Apply `post_filters` on the **target** DataFrame. Predicates/groups and expression forms both supported; column refs are unqualified target names (§2.3.4). |
| **8. Load** | Atomic write to target path (temp file → rename). |

### 4.3 Multi-Blueprint Execution

- Process all blueprints in ascending `sequence_order` (API and CLI).
- Each blueprint is an **independent pipeline**: own filters, pre-join keys, joins, derivations, mappings, and **one** target CSV.
- **Same source, multiple targets (use case D):** two or more blueprints may use the identical `root_table.file_name` (and identical joins). Each blueprint re-reads the source and applies its own transform logic. Outputs differ by design — e.g. blueprint 1 selects summary columns, blueprint 2 selects line-detail columns.
- Source files shared across blueprints are uploaded once; each blueprint reads from the same workspace input path on its own run.
- **Fail-first:** any blueprint failure aborts all remaining blueprints.
- **G1 file resolution:** collect the union of all unique `file_name` values across every blueprint (root + joins). Upload must satisfy this deduplicated set.

---

## 5. Expression & Transform Evaluation

### 5.1 Design Choice — Hybrid Config Pattern

| Construct | Simple case | Complex case |
|---|---|---|
| Filters | Predicate / group objects | `type: expression` string |
| Derivations | `REGEXP_REPLACE`, `CASE` structured types | `transform_type: EXPRESSION` |
| Mappings | `DIRECT`, `DERIVED` | `source_type: EXPRESSION` |

Structured types are preferred for readability and validation. Expression strings are available when structured forms are insufficient.

### 5.2 Expression Translation

Config dot-notation is translated before evaluation:

```
cm.status           →  cm__status
deriv.formatted_phone  →  deriv__formatted_phone
til.unit_price * til.quantity_billed  →  til__unit_price * til__quantity_billed
```

**Basic math:** `pd.eval()` / column arithmetic on physical names.

**RegEx (`REGEXP_REPLACE` derivation type):**

```python
df["deriv__formatted_phone"] = df["cm__phone_raw"].str.replace(pattern, replacement, regex=True)
```

**Conditional (`CASE` derivation type):**

```python
np.where(<when_predicate>, <then_value>, <else_value>)
```

Nested CASE branches compile to nested `np.where()` calls.

### 5.3 Expression Safety

- Use `df.query()` / `pd.eval()` with explicit namespaces — never bare Python `eval()`.
- Reject expressions containing dunder attributes, imports, or semicolons.
- Include `blueprint_id`, expression text, and phase in all error messages.

---

## 6. Write Semantics

| Rule | Behavior |
|---|---|
| Target precondition | File must not exist, or must be 0 bytes. |
| Write mode | Full overwrite (create new file). |
| Atomicity | Write to `{file_name}.tmp`, then rename to `{file_name}`. |
| Column order | Matches `mappings` declaration order. |
| Header | Always written on new file. |
| Encoding/delimiter | Taken from connection `file_options`. |

---

## 7. Error Handling & Auditing

### 7.1 Fail-First Model

All three phases abort on first error:

| Phase | Behavior |
|---|---|
| **Schema** | Validate config (G0) before touching any data file. |
| **I/O** | Validate file existence, size, target emptiness (G1). Abort before read/write. |
| **Transform** | Any filter/join/derivation/mapping/cast error aborts the blueprint and the run. No row-level continue. |
| **Pre-write** | Nullable violations abort before any bytes are written to the target. |

### 7.2 Logging

**Format:**

```
[%(asctime)s] [%(levelname)s] [%(module)s]: %(message)s
```

**Required checkpoint metrics:**

| Checkpoint | Metric |
|---|---|
| G0 pass | Config valid — blueprint count, connection refs resolved. |
| After extract | Root file row count, file size MB. |
| After each filter | Rows before / after, rows removed. |
| After each join | Row count, join type, join alias. |
| After derivations | Derivation count completed. |
| After mappings | Target column count, rows in output frame. |
| Before load | Final row count, target path. |
| After load | Bytes written, elapsed time. |

Each log line should include `migration_id`, `blueprint_id`, and `client_id` where practical.

---

## 8. REST API Interface (Primary)

Built with **FastAPI**. Default bind: `127.0.0.1:8001` (port 8001 avoids common local conflicts on 8000).

### 8.1 Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/v1/transform` | Validate config, run all blueprints, return transformed CSV file(s). |
| `POST` | `/api/v1/validate` | Validate config and uploaded files only — no transform, no output files. |
| `GET` | `/api/v1/health` | Liveness check. Returns `{ "status": "ok" }`. |

### 8.2 `POST /api/v1/transform`

**Request:** `multipart/form-data`

| Part | Required | Description |
|---|---|---|
| `config` | Yes | JSON config with one or more blueprints. Same schema as `sampleConfig.json`. |
| `files` | Yes | Source CSV files required by **all** blueprints (deduplicated by filename). Each upload filename must match a `file_name` referenced in any blueprint. |

**Processing flow:**

1. Parse and validate config (G0).
2. Create ephemeral workspace temp directory.
3. Save uploaded files to `{workspace}/input/` keyed by original filename.
4. Verify all required source files are present and within `max_file_size_mb` (G1):
   - Collect every unique `file_name` from all blueprints (each root table + each join).
   - Reject if any required file is missing or if an uploaded file is not referenced by any blueprint.
5. Run all blueprints in `sequence_order` against workspace paths (API mode).
6. Collect all output files from `{workspace}/output/`.
7. Return transformed file(s) (see below).
8. Delete workspace temp directory (always, including on error).

**Required files:** union of all source `file_name` values across every blueprint in the config.

**Success response:**

| Blueprints in config | HTTP status | Response |
|---|---|---|
| 1 | `200 OK` | Single CSV (`Content-Type: text/csv`, `Content-Disposition: attachment; filename="{target.file_name}"`). |
| 2+ | `200 OK` | ZIP archive (`Content-Type: application/zip`, `Content-Disposition: attachment; filename="transformed_outputs.zip"`) containing each blueprint's target CSV named by `target.file_name`. |

**Response headers (all success responses):**

| Header | Description |
|---|---|
| `X-Migration-Id` | From config `migration_id`. |
| `X-Row-Count-{blueprint_id}` | Final row count per blueprint (e.g., `X-Row-Count-bp_customer_profiles: 1523`). |
| `X-Elapsed-Ms` | Total processing time in milliseconds. |

**Error response:** `4xx` / `5xx` with JSON body:

```json
{
  "error": "validation_failed",
  "message": "Human-readable description",
  "gate": "G0",
  "blueprint_id": "bp_customer_profiles",
  "details": []
}
```

| HTTP status | When |
|---|---|
| `400` | Config schema invalid (G0), missing uploaded files, filename mismatch, unreferenced uploads. |
| `413` | Uploaded file exceeds `max_file_size_mb`. |
| `422` | Transform error — filter/join/derivation/mapping/cast failure (G2–G4). |
| `500` | Unexpected internal error. |

### 8.3 `POST /api/v1/validate`

Same request format as `/transform`. Runs G0 + G1 only.

**Success response:** `200 OK`

```json
{
  "valid": true,
  "migration_id": "mig_direct_mapping_demo_2026",
  "blueprint_count": 2,
  "output_files": ["employees_export.csv", "employees_with_department.csv"],
  "required_files": ["employees.csv", "departments.csv"],
  "uploaded_files": ["employees.csv", "departments.csv"]
}
```

### 8.4 API Constraints

| Constraint | Value |
|---|---|
| Max request body size | Configurable server setting; default 500 MB total. |
| Request timeout | Configurable; default 300 seconds. |
| Concurrent requests | Each request gets an isolated workspace — no shared state. |
| Authentication | None in v1 (add API key / OAuth in post-v1 if needed). |

### 8.5 Example Requests (curl)

All examples use **`sampleConfig.json`**. Upload filenames must match config `file_name` values (see Appendix A — Required upload set).

**Full sample — five blueprints → ZIP:**

| Blueprint | Sources | Output |
|---|---|---|
| `bp_direct_one_source_one_target` | `employees.csv` | `employees_export.csv` |
| `bp_direct_two_sources_one_target` | `employees.csv` + `departments.csv` | `employees_with_department.csv` |
| `bp_advanced_multi_source_transforms` | `employees.csv` + `departments.csv` + `locations.csv` | `employees_enriched.csv` |
| `bp_split_employees_active` | `employees.csv` | `employees_active.csv` |
| `bp_split_employees_directory` | `employees.csv` | `employees_directory.csv` |

```bash
curl -X POST http://localhost:8001/api/v1/transform \
  -F "config=@sampleConfig.json;type=application/json" \
  -F "files=@data/input/employees.csv" \
  -F "files=@data/input/departments.csv" \
  -F "files=@data/input/locations.csv" \
  -o sample_outputs.zip
```

Upload the three files above. Response: ZIP with five target CSVs. For a single-blueprint run, submit a config that contains only that blueprint (returns one CSV when `blueprints.length == 1`).

### 8.6 Running the API Server

```bash
uvicorn csv_data_transformer.api.app:app --host 127.0.0.1 --port 8001 --reload
```

| Environment variable | Default | Description |
|---|---|---|
| `API_HOST` | `0.0.0.0` | Bind host |
| `API_PORT` | `8001` | Bind port |
| `API_MAX_BODY_MB` | `500` | Max multipart request size |
| `API_TIMEOUT_SEC` | `300` | Request processing timeout |
| `LOG_LEVEL` | `INFO` | Application log level |

### 8.7 API Module Structure

The API layer is a thin HTTP shell over the pipeline orchestrator. **No transform logic in route handlers.**

```
api/
├── app.py                  # create_app() — FastAPI instance, lifespan, CORS, routers
├── dependencies.py         # get_settings(), inject orchestrator/workspace
├── middleware.py           # RequestIdMiddleware, process-time header
├── exception_handlers.py   # register_exception_handlers(app)
├── schemas/                # OpenAPI-documented Pydantic DTOs (not pipeline config models)
│   ├── errors.py
│   ├── health.py
│   └── validate.py
├── routes/
│   ├── health.py           # Router: tags=["Health"]
│   └── transform.py        # Router: tags=["Transform"]
├── workspace.py            # WorkspaceManager — create/cleanup temp dirs
└── responses.py            # build_csv_response(), build_zip_response()
```

**Layer responsibilities:**

| Module | Responsibility |
|---|---|
| `routes/*.py` | Parse HTTP input, call orchestrator, return HTTP response |
| `schemas/*.py` | Request/response shapes for Swagger — separate from `config/models.py` |
| `exception_handlers.py` | Map `TransformerError` subclasses → `ErrorResponse` + status code |
| `workspace.py` | Isolate per-request file I/O; always cleanup in `finally` |
| `responses.py` | Set `Content-Type`, `Content-Disposition`, `X-*` headers |
| `app.py` | Wire everything; define OpenAPI metadata |

**Router prefix:** All v1 routes mounted under `/api/v1` via `APIRouter(prefix="/api/v1")`.

### 8.8 Swagger / OpenAPI Setup

FastAPI generates OpenAPI 3.1 documentation automatically. Configure explicitly in `api/app.py`:

#### 8.8.1 Documentation URLs

| URL | Purpose |
|---|---|
| `/api/v1/docs` | **Swagger UI** — interactive API explorer (primary) |
| `/api/v1/redoc` | ReDoc — alternative read-only docs |
| `/api/v1/openapi.json` | Raw OpenAPI 3.1 schema (for codegen / Postman import) |

#### 8.8.2 Application Metadata

```python
app = FastAPI(
    title="CSV Data Transformer API",
    description="Upload a JSON config and source CSV files; receive transformed CSV output.",
    version="1.0.0",
    docs_url="/api/v1/docs",
    redoc_url="/api/v1/redoc",
    openapi_url="/api/v1/openapi.json",
    openapi_tags=[
        {"name": "Health", "description": "Liveness and readiness checks"},
        {"name": "Transform", "description": "CSV transform and validation operations"},
    ],
)
```

#### 8.8.3 Pydantic Response Schemas (for OpenAPI)

Define in `api/schemas/` — used as `response_model` on JSON endpoints:

**`HealthResponse`**

```python
class HealthResponse(BaseModel):
    status: Literal["ok"]
```

**`ValidateResponse`**

```python
class ValidateResponse(BaseModel):
    valid: bool
    migration_id: str
    blueprint_count: int
    output_files: list[str]
    required_files: list[str]
    uploaded_files: list[str]
```

**`ErrorResponse`**

```python
class ErrorDetail(BaseModel):
    field: str | None = None
    message: str

class ErrorResponse(BaseModel):
    error: str           # e.g. "validation_failed", "transform_failed"
    message: str
    gate: str | None = None
    blueprint_id: str | None = None
    details: list[ErrorDetail] = []
```

#### 8.8.4 Documenting Multipart Endpoints

`POST /transform` and `POST /validate` use `multipart/form-data`. Document with FastAPI `File` / `UploadFile` and explicit `responses` for file and error outputs:

```python
@router.post(
    "/transform",
    tags=["Transform"],
    summary="Transform CSV files",
    description="Upload config JSON and source CSV files. Returns one CSV or a ZIP of outputs.",
    responses={
        200: {
            "description": "Transformed CSV file or ZIP archive",
            "content": {
                "text/csv": {},
                "application/zip": {},
            },
        },
        400: {"model": ErrorResponse},
        413: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        500: {"model": ErrorResponse},
    },
)
async def transform(
    config: UploadFile = File(..., description="JSON config file (see sampleConfig.json)"),
    files: list[UploadFile] = File(..., description="Source CSV files referenced in config"),
) -> Response: ...
```

#### 8.8.5 OpenAPI Conventions

| Convention | Rule |
|---|---|
| Tags | `Health` for health routes; `Transform` for transform/validate |
| `operation_id` | Explicit snake_case IDs: `transform_csv`, `validate_config`, `health_check` |
| `summary` | Short one-line label shown in Swagger UI |
| `description` | Markdown-supported longer explanation per endpoint |
| JSON endpoints | Always set `response_model=` for auto-schema generation |
| File endpoints | Use `responses={}` dict for `text/csv` and `application/zip` content types |
| Error endpoints | Reference `ErrorResponse` model on all 4xx/5xx responses |
| Deprecation | Use `deprecated=True` on route decorator when sunsetting |

#### 8.8.6 Exception Handler Registration

Register in `api/exception_handlers.py` and call from `create_app()`:

```python
@app.exception_handler(ConfigValidationError)
async def config_validation_handler(request, exc: ConfigValidationError):
    return JSONResponse(status_code=400, content=ErrorResponse(...).model_dump())

@app.exception_handler(TransformError)
async def transform_handler(request, exc: TransformError):
    return JSONResponse(status_code=422, content=ErrorResponse(...).model_dump())
```

Unmapped exceptions fall through to a generic `500` handler that logs the traceback server-side and returns a safe `ErrorResponse`.

#### 8.8.7 CORS (v1)

Enable permissive CORS for local development and Swagger UI testing:

```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],       # Restrict in production
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
```

#### 8.8.8 Swagger UI Verification Checklist

- [x] `/api/v1/docs` loads without errors
- [x] All three endpoints visible under correct tags
- [x] `POST /transform` shows `config` (file) and `files` (file array) inputs
- [x] `POST /validate` shows `response_model: ValidateResponse` schema
- [x] Error responses show `ErrorResponse` schema with example values
- [x] `GET /health` shows `HealthResponse` schema
- [x] OpenAPI JSON importable into Postman / Insomnia

---

## 9. CLI Interface (Secondary — Dev / Local)

```
python -m csv_data_transformer run --config ./sampleConfig.json [--dry-run] [--log-level INFO]
python -m csv_data_transformer validate --config ./sampleConfig.json
```

| Command | Description |
|---|---|
| `run` | Execute all blueprints against local filesystem paths. |
| `validate` | Run G0 + G1 pre-flight checks only. |

| Flag | Description |
|---|---|
| `--config` | Path to JSON configuration file (required). |
| `--dry-run` | Execute transforms but skip target writes (G4 still runs). |
| `--log-level` | `DEBUG`, `INFO`, `WARNING`, `ERROR`. Default: `INFO`. |

---

## 10. Technology Stack

| Component | Choice |
|---|---|
| Language | Python 3.11+ |
| API framework | FastAPI |
| ASGI server | Uvicorn |
| Data engine | Pandas |
| Numerics | NumPy |
| Config models | Pydantic v2 |
| Config validation | `jsonschema` + Pydantic against bundled schema |
| Testing | `pytest`, `httpx` (API tests) |
| Packaging | `pyproject.toml` |

---

## 11. Testing Requirements

| Level | Scope |
|---|---|
| Unit | Factories, column-name translation, operator dispatch, CASE/REGEXP_REPLACE compilation, cast logic, validator rules. |
| Integration | End-to-end blueprint runs against fixture CSVs in `tests/fixtures/`. |
| API | `httpx` tests for `/transform`, `/validate`, `/health` — single output, multi-output ZIP, single-file and multi-file join paths. |
| Regression | All `sampleConfig.json` blueprints produce expected output snapshots under [`data/expected/`](../data/expected/). |
| Pre-flight | Missing file uploads, file-size-limit, and validation error responses. |

### 11.1 E2E Golden-File Regression

Self-contained fixtures under `tests/fixtures/e2e/` drive end-to-end regression tests:

| Artifact | Location |
|---|---|
| Source CSVs | `tests/fixtures/e2e/input/` |
| Config | `tests/fixtures/e2e/config.json` |
| Expected outputs | `tests/fixtures/e2e/expected/` |

**Execution rules**

- Run the same fixture through the **orchestrator**, **CLI**, and **API** paths.
- After each run, compare every generated target CSV to the matching file in `expected/`.
- Comparison must check column names, column order, row order, and cell values.
- Normalize empty/missing cells to empty strings before compare so nullable fields behave consistently.
- Any mismatch fails the test with a diff-friendly assertion (via `pandas.testing.assert_frame_equal`).

**Fixture scenario**

The E2E config mirrors the Option A [`sampleConfig.json`](../sampleConfig.json) catalog (five blueprints). Authoritative row-filter notes: [`data/expected/README.md`](../data/expected/README.md).

| Blueprint | Sources | Expected output |
|---|---|---|
| `bp_direct_one_source_one_target` | `employees.csv` | `employees_export.csv` |
| `bp_direct_two_sources_one_target` | `employees.csv` + `departments.csv` | `employees_with_department.csv` |
| `bp_advanced_multi_source_transforms` | `employees.csv` + `departments.csv` + `locations.csv` | `employees_enriched.csv` |
| `bp_split_employees_active` | `employees.csv` | `employees_active.csv` |
| `bp_split_employees_directory` | `employees.csv` | `employees_directory.csv` |

Upload set for the fixture: `employees.csv`, `departments.csv`, `locations.csv`. API path returns a ZIP of all five targets.

---

## 12. Future Enhancements (Post-v1)

| Enhancement | Benefit |
|---|---|
| XLSX reader/writer via `file_options.format` | Exercises factory OCP; already reserved in connection model. |
| Parquet support | Faster I/O for larger datasets. |
| YAML config reader | Alternative config format. |
| Validation summary report (JSON) | Audit artifact per migration run. |
| Config linter enhancements | Deeper expression syntax checks without data. |
| API authentication (API key / OAuth) | Secure production deployment. |
| Async job endpoint | Long-running transforms with polling/webhook. |

---

## 13. Implementation Tracking Steps

Mark each step `[x]` when complete.

### Phase 0 — Project Setup

- [x] **0.1** Initialize Python project (`pyproject.toml`, package name `csv_data_transformer`, Python 3.11+).
- [x] **0.2** Add dependencies: `pandas`, `numpy`, `pydantic`, `jsonschema`, `fastapi`, `uvicorn`, `python-multipart`, `pytest`, `httpx`.
- [x] **0.3** Create module skeleton per §3.4.
- [x] **0.4** Configure structured logging (`audit/logger.py`).
- [x] **0.5** Define domain exceptions (`exceptions.py`).
- [x] **0.6** Add fixture CSVs under `data/input/` and ensure `data/output/` is empty.

### Phase 1 — Configuration Layer

- [x] **1.1** Define Pydantic models for all config blocks (§2).
- [x] **1.2** Implement `ConfigReader` ABC and `JsonConfigReader`.
- [x] **1.3** Implement `ConfigReaderFactory`.
- [x] **1.4** Author JSON Schema (`schema/config.schema.json`).
- [x] **1.5** Implement G0 validator — schema, aliases, operators, mappings.
- [x] **1.6** Unit tests: valid/invalid config cases with actionable error messages.

### Phase 2 — I/O Layer

- [x] **2.1** Implement `LOCAL_FILE_DIRECTORY` connection resolver with per-connection `file_options`.
- [x] **2.2** Implement `DataReader` ABC and `CsvDataReader` with encoding/delimiter/quote options.
- [x] **2.3** Implement source file-size guard (`max_file_size_mb`) — abort before read.
- [x] **2.4** Implement `DataReaderFactory` (format → reader).
- [x] **2.5** Implement `DataTargetWriter` ABC and `CsvDataWriter`.
- [x] **2.6** Implement target-empty guard (G1/G4) — abort if target has content.
- [x] **2.7** Implement atomic write (temp → rename).
- [x] **2.8** Implement `DataTargetFactory`.
- [x] **2.9** Unit tests: read options, size limit rejection, empty-target enforcement, atomic write.

### Phase 3 — Column Names & Operators

- [x] **3.1** Implement `column_names.py` — dot ↔ double-underscore translation.
- [x] **3.2** Implement `operators.py` — full operator dispatch (§2.5).
- [x] **3.3** Implement predicate and group evaluation for filters and join conditions.
- [x] **3.4** Unit tests: all operators, nested AND/OR groups, alias translation edge cases.

### Phase 4 — Execution Engine

- [x] **4.1** Implement `ExecutionEngine` ABC and `PandasExecutionEngine`.
- [x] **4.2** Implement pre-filter and post-filter (predicate, group, expression forms).
- [x] **4.3** Implement sequential joins (LEFT, INNER, RIGHT, OUTER) with condition parsing.
- [x] **4.4** Implement derivations: `EXPRESSION`, `REGEXP_REPLACE`, `CASE`.
- [x] **4.5** Implement mapping builder (`DIRECT`, `DERIVED`, `EXPRESSION`) with `default_value`.
- [x] **4.6** Implement dtype casting with fail-first on coercion failure.
- [x] **4.7** Unit tests: each engine operation in isolation.

### Phase 5 — Pipeline Orchestration

- [x] **5.1** Implement G1 pre-flight checks in `pipeline/validator.py`.
- [x] **5.2** Implement `BlueprintRunner` — full step order (§4.1).
- [x] **5.3** Implement checkpoint logging at every gate.
- [x] **5.4** Implement G4 nullable verification before write.
- [x] **5.5** Implement `Orchestrator` — sequence blueprints, fail-first on any error.
- [x] **5.6** Integration test: single-file transform (use case A) end-to-end.
- [x] **5.7** Integration test: single-source split into multiple targets (use case D).
- [x] **5.8** Integration test: multi-blueprint multi-output different sources (use case C).
- [x] **5.9** Integration test: multi-file join single-output (use case B) end-to-end.

### Phase 6 — REST API & Swagger

- [x] **6.1** Implement ephemeral workspace manager (`api/workspace.py`).
- [x] **6.2** Implement Pydantic API schemas (`api/schemas/`) — `HealthResponse`, `ValidateResponse`, `ErrorResponse`.
- [x] **6.3** Implement `create_app()` in `api/app.py` with OpenAPI metadata, CORS, router mounting.
- [x] **6.4** Implement route modules: `routes/health.py`, `routes/transform.py` with tags, summaries, `response_model`.
- [x] **6.5** Implement `exception_handlers.py` — domain errors → `ErrorResponse` JSON.
- [x] **6.6** Implement multipart upload handling — map uploaded filenames to config `file_name` refs.
- [x] **6.7** Implement response builders — single CSV (1 blueprint) or ZIP (2+ blueprints).
- [x] **6.8** Verify Swagger UI at `/api/v1/docs` — all endpoints, schemas, and error models visible.
- [x] **6.9** API integration tests with `httpx` — direct mapping paths + error response shape.
- [x] **6.10** Wire orchestrator to accept injected workspace paths (API mode vs. CLI mode).

### Phase 7 — CLI, Docs & Release

- [x] **7.1** Implement `python -m csv_data_transformer run` and `validate` commands.
- [x] **7.2** Implement `--dry-run` and `--log-level` flags.
- [x] **7.3** Add `README.md` with API usage, **Swagger URL** (`/api/v1/docs`), curl examples, config walkthrough.
- [x] **7.4** Full end-to-end test — API and CLI paths with `sampleConfig.json`.
- [x] **7.5** SOLID review — confirm XLSX addition needs no orchestrator edits.
- [x] **7.6** Tag v1.0.0 release.

### Phase 8 — E2E Golden-File Regression

- [x] **8.1** Add self-contained fixtures under `tests/fixtures/e2e/` (input CSVs, config, expected outputs).
- [x] **8.2** Add CSV comparison helper (`tests/support/csv_compare.py`).
- [x] **8.3** Add regression tests for orchestrator, CLI, and API paths comparing generated vs expected CSVs.
- [x] **8.4** Document golden-file testing rules in §11.1.

### Phase 9 — Comprehensive sample, nested join ON, and pre-join keys

Stakeholder-driven follow-on. Decisions locked 2026-07-16:

| Decision | Choice |
|---|---|
| Sample strategy | **Option A** — [`sampleConfig.json`](../sampleConfig.json) is the multi-blueprint catalog (direct + advanced + source-split shipped) |
| Runnable | Yes — real fixture CSVs; fine-tune engine as needed |
| Nested join ON | Document **explicitly**: merge keys (`col == col`) vs post-merge filter predicates/groups |
| Pre-join keys | **Official** — `pre_join_derivations[]` (Config UI export confirmed; schema + runtime accept) |
| Post-filters | Demonstrate **both** nested predicate/group form **and** expression form (unqualified target columns) |
| Delivery bar | Spec → schema/models → engine → sample → fixtures → CLI/API validate/run → golden e2e; SOLID, fail-first, no invented JSON |

**Pipeline order (target for Phase 9 — update §4 when implementing):**

```
pre_filters → pre_join_derivations → joins (per join: read → join pre_filters → merge) → derivations → mappings → post_filters → write
```

#### 9.A — Spec & contract

- [x] **9.1** Update §2.3 / §4 pipeline: add blueprint field `pre_join_derivations[]` (derivation-shaped: `EXPRESSION` / `REGEXP_REPLACE` / `CASE`); runs after root `pre_filters`, before sequential joins; outputs materialize as upstream `{alias}.{variable_name}` (physical `{alias}__{variable_name}`) for join ON — **not** `deriv.*` and **not** inside `joins[].conditions`.
- [x] **9.2** Document nested join ON explicitly in §2.3.2: top-level `conditions[]` AND-combined; nested `{ "logic": "AND"|"OR", "conditions": [...] }`; engine extracts equality `right_type: column` merge keys; remaining predicates/groups apply as **post-merge filters** (note LEFT/RIGHT/OUTER semantics impact).
- [x] **9.3** Document that join ON does **not** accept `{ "type": "expression" }` or SQL CASE/COALESCE on either side — use `pre_join_derivations` for CASE-like keys.
- [x] **9.4** Clarify post-filters: both predicate/group (unqualified target columns) and expression form are supported end-to-end; expression `value` uses bare target names after mappings.
- [x] **9.5** Rewrite Appendix A as a blueprint catalog (direct + advanced). Update [`docs/CONFIG_TEMPLATE.md`](CONFIG_TEMPLATE.md) pointers and version notes.

#### 9.B — Schema, models, validation

- [x] **9.6** Extend `schema/config.schema.json`: allow `pre_join_derivations` on blueprint (`additionalProperties: false` remains; field explicitly listed); reuse derivation `$defs`.
- [x] **9.7** Extend Pydantic config models + G0: unique `variable_name` within blueprint pre-join list; references in join ON must resolve to root/upstream or pre-join outputs; reject expression nodes on `joins[].conditions`; **post_filters** predicates/groups validate against **unqualified** `mappings[].target_column` names (not source aliases) per §2.3.4.
- [x] **9.8** Unit tests: valid/invalid `pre_join_derivations`, nested join condition trees, post-filter predicate vs expression on target columns (bare names; reject `alias.column` / `deriv.*` in post-filters).

#### 9.C — Engine runtime

- [x] **9.9** Implement evaluation of `pre_join_derivations` in `BlueprintRunner` after root pre-filters and before the join loop (reuse derivation evaluation paths; correct physical naming / alias scope).
- [x] **9.10** Verify / harden join path: merge-key extraction + post-merge condition evaluation for nested AND/OR, `LIKE` / `NOT_LIKE` / `IN` / null operators; fail-first with actionable `ErrorDetail`.
- [x] **9.11** Confirm join-scoped `pre_filters` and root nested pre-filter groups still behave correctly with pre-join keys present.
- [x] **9.12** Engine unit + integration tests for pre-join key → simple equality ON; nested ON post-merge filters; CASE/`LIKE` in pre-join and post-join derivations.

#### 9.D — Expand `sampleConfig.json` (Option A, runnable)

Keep existing direct blueprints; add blueprints that together cover:

| Blueprint theme | `blueprint_id` (Appendix A) | Must demonstrate |
|---|---|---|
| Keep direct 1→1 | `bp_direct_one_source_one_target` | Use case A — direct only |
| Keep direct 2→1 | `bp_direct_two_sources_one_target` | Use case B minimal — simple LEFT ON |
| Advanced multi-source → 1 target | `bp_advanced_multi_source_transforms` | Nested join ON; root + join `pre_filters`; `pre_join_derivations`; post-join `derivations`; mixed mappings; post-filters **group** + **expression** |
| Source split (use case D) | `bp_split_employees_active`, `bp_split_employees_directory` | Same root file, 2 blueprints, different filters/mappings/targets |
| Multi-output different sources (use case C) | Catalog of independent blueprints | Distinct roots across blueprints as needed |

- [x] **9.13** Author expanded [`sampleConfig.json`](../sampleConfig.json) per table above; comments on each blueprint stating intent.
- [x] **9.14** Add/update input CSVs under `data/input/` (and/or dedicated sample dirs) so every blueprint is runnable; document required upload set.
- [x] **9.15** Align `samples/manual_advanced` with new contract where useful (nested ON and/or pre-join key), or leave as secondary example and point primary contract at `sampleConfig.json`.

#### 9.E — Golden files & e2e

- [x] **9.16** Produce expected output CSVs for every new sample blueprint; document row-filter expectations.
- [x] **9.17** CLI: `validate` + `run` against expanded sample; API multipart path returns ZIP when 2+ blueprints.
- [x] **9.18** Extend `tests/fixtures/e2e/` (or sample-driven golden tests) for new blueprints; orchestrator + CLI + API regression.
- [x] **9.19** Update README / CONFIG_TEMPLATE / Appendix A so “primary sample” language matches Option A (direct + advanced in one file).

#### 9.F — Done criteria

- [x] **9.20** Stakeholder CASE-like join (null/zero → default key) runs via `pre_join_derivations` + simple ON — no CASE-on-ON JSON.
- [x] **9.21** Config UI provisional export field name confirmed as official (`pre_join_derivations`); parent §10.2 items 1–5 in [`config_ui/REQUIREMENTS.md`](../config_ui/REQUIREMENTS.md) marked resolved or superseded by this phase.
- [x] **9.22** SOLID / fail-first review: no silent filter drops without logs; no schema drift between sample, schema, and G0.

### Phase 10 — Per-join left/right key derivations

**Contract locked 2026-07-18.** Full change request (JSON shape, pipeline, UI, migration, checklist **10.1–10.17**):

→ [`docs/PHASE_10_JOIN_SIDE_DERIVATIONS.md`](PHASE_10_JOIN_SIDE_DERIVATIONS.md)

| Decision | Choice |
|---|---|
| Key prep location | On each `sources.joins[]` entry: `left_derivations` + `right_derivations` |
| Blueprint `pre_join_derivations` | Deprecated (compat read; migrate to `joins[0].left_derivations`; UI stops emitting) |
| Left output bind | Always `{root_alias}.{variable_name}` |
| Right output bind | `{join.alias}.{variable_name}` |
| Join ON | Still predicates/groups only — no CASE/expression on ON |
| Complex CASE | Structured `transform_type: "CASE"`; UI **Native CASE** default — seamless multi-branch, not SQL paste |
| Config UI | Remove global Pre-join keys step; Derive left/right in Join modal; §6.1 UX bar (no dead-ends) |

**Target pipeline:**

```
pre_filters → [deprecated top-level pre_join_derivations]
  → for each join: left_derivations → read → join pre_filters → right_derivations → merge
  → derivations → mappings → post_filters → write
```

#### 10.A — Tracking (details in CR doc)

- [ ] **10.1** Spec §2.3 / §4 sync to Phase 10 CR.
- [ ] **10.2** Schema + models: `left_derivations` / `right_derivations` on join.
- [ ] **10.3** G0 scope + deprecation rules.
- [ ] **10.4** Runtime per-join apply order.
- [ ] **10.5** Engine unit tests (left / right / after prior join).
- [ ] **10.6** Migrate + **enrich** `sampleConfig.json` (right-side and/or second-join left keys).
- [ ] **10.7** Migrate + **enrich** `samples/manual_advanced` (right_derivations + second-join left using prior alias).
- [ ] **10.8** Update **golden** expected outputs (`data/expected/`, e2e expected, sample expected as needed).
- [ ] **10.8b** E2E suite + parent `validate` / `run` green on both samples.
- [ ] **10.9–10.12** Config UI (model, Join modal, adapter, cascade) — see CR §8 and [`config_ui/REQUIREMENTS.md`](../config_ui/REQUIREMENTS.md).
- [ ] **10.13** Spec authoring guide: SQL CASE → structured `branches` / `else`; chain derivations when needed.
- [ ] **10.14** G0 reject SQL-looking CASE strings inside `EXPRESSION` (point authors to `transform_type: "CASE"`).
- [ ] **10.15** Sample multi-branch CASE (beyond null/zero) + goldens.
- [ ] **10.16** Config UI seamless CASE UX (Native CASE default, recipes, paste recovery) — CR §6.1 / UI **73–75**.
- [ ] **10.17** UI acceptance: multi-branch + chained CASE without dead-ends; export validates and runs.

---

## Appendix A — `sampleConfig.json` Blueprint Catalog

**Primary sample (Option A):** one file — [`sampleConfig.json`](../sampleConfig.json) — holds **five shipped blueprints** covering use cases **A–D** (direct mapping, advanced multi-source transforms, and source split). This is the UI/engine contract. Field rules: §2.3. Pipeline order: §4. Secondary sales-domain fixture: [`samples/manual_advanced/`](../samples/manual_advanced/README.md).

| Status | Meaning |
|---|---|
| **Shipped** | Present in [`sampleConfig.json`](../sampleConfig.json); runnable against `data/input/`; goldens in `data/expected/` |

Related artifacts:

| Artifact | Role |
|---|---|
| [`sampleConfig.json`](../sampleConfig.json) | Primary sample — direct + advanced + source-split blueprints |
| [`schema/config.schema.json`](../schema/config.schema.json) | Structural validity (G0) |
| [`docs/CONFIG_TEMPLATE.md`](CONFIG_TEMPLATE.md) | Field-level authoring reference |
| [`data/input/`](../data/input/README.md) | Sample CSVs + **required upload set** |
| [`data/expected/`](../data/expected/README.md) | Golden outputs + **row-filter expectations** (Phase 9.16) |
| [`samples/manual_advanced/`](../samples/manual_advanced/README.md) | Secondary runnable advanced fixture (not the primary contract) |

---

### Required upload set

Full [`sampleConfig.json`](../sampleConfig.json) (all five blueprints) needs these files under `data/input/` (API: same filenames in the multipart `files` field):

| Filename | Role | Blueprints |
|---|---|---|
| `employees.csv` | Root employees (`emp`) | A.1–A.5 |
| `departments.csv` | Department lookup (`dept`) | A.2, A.3 |
| `locations.csv` | Site lookup (`loc`) | A.3 |

See [`data/input/README.md`](../data/input/README.md) for column schemas, per-blueprint subsets, and expected row counts. Cell-level goldens and filter narratives: [`data/expected/README.md`](../data/expected/README.md).

### Catalog overview

| `sequence_order` | `blueprint_id` | Use case | Status | Intent |
|---|---|---|---|---|
| 1 | `bp_direct_one_source_one_target` | **A** | Shipped | 1 source → 1 target, DIRECT only |
| 2 | `bp_direct_two_sources_one_target` | **B** (minimal) | Shipped | 2 sources, simple LEFT ON, DIRECT only |
| 3 | `bp_advanced_multi_source_transforms` | **B** (full) | Shipped | Kitchen-sink joins / filters / pre-join keys / derivations / post-filters |
| 4 | `bp_split_employees_active` | **D** | Shipped | Same root as #5; active-row slice |
| 5 | `bp_split_employees_directory` | **D** | Shipped | Same root as #4; different columns / target |

Use case **C** (multi-output, different sources) is satisfied by independent blueprints with distinct root/join sets (e.g. #1 + #3). API returns a **ZIP** when `blueprints.length ≥ 2`.

---

### A.1 — `bp_direct_one_source_one_target` (shipped)

| Aspect | Value |
|---|---|
| Pattern | **1 source → 1 target** (use case A) |
| Root | `employees.csv` (alias `emp`) |
| Joins | None (`joins: []`) |
| `pre_filters` / `pre_join_derivations` / `derivations` / `post_filters` | `[]` |
| Mappings | All `source_type: DIRECT` |
| Target | `employees_export.csv` |
| Upload | `employees.csv` |

### A.2 — `bp_direct_two_sources_one_target` (shipped)

| Aspect | Value |
|---|---|
| Pattern | **2 sources → 1 target** (use case B minimal) |
| Root | `employees.csv` (alias `emp`) |
| Join | LEFT `departments.csv` (`dept`) on `emp.department_id == dept.id` (merge key only) |
| Transforms | None — all mappings `DIRECT` |
| Target | `employees_with_department.csv` |
| Upload | `employees.csv` + `departments.csv` |

### A.3 — `bp_advanced_multi_source_transforms` (shipped)

Kitchen-sink blueprint. Demonstrates every contract area below.

| Area | Must include |
|---|---|
| Sources | Root `employees.csv` (`emp`) + LEFT `departments.csv` (`dept`) + INNER `locations.csv` (`loc`) |
| Root `pre_filters` | Predicate, nested AND/OR group, and/or expression (`alias.column`) |
| Join `pre_filters` | Per-join alias scope |
| `pre_join_derivations` | CASE (or EXPRESSION) null/zero → default key; sample row Dave `department_id=0` → `10`; ON uses `{root_alias}.{variable_name} == joined.col` only — **no** CASE-on-ON (§2.3.2 / §2.3.5) |
| Join ON | ≥1 merge key + nested post-merge group (e.g. OR + `LIKE` / `IS_NOT_NULL`) per §2.3.2 |
| `derivations` | `EXPRESSION`, `REGEXP_REPLACE`, `CASE` with nested `when` and `LIKE` / `NOT_LIKE` (or `IN`) |
| `mappings` | `DIRECT`, `DERIVED`, `EXPRESSION` (+ `default_value` / nullable) |
| `post_filters` | Nested predicate/group **and** expression on **bare target** columns (§2.3.4) |
| Upload | `employees.csv` + `departments.csv` + `locations.csv` |
| Target | `employees_enriched.csv` |

### A.4 / A.5 — Source split (shipped)

| `blueprint_id` | Intent | Upload | Target |
|---|---|---|---|
| `bp_split_employees_active` | Same root as A.5; keep active-equivalent rows (`department_id IN [10, 20]`); contact-oriented columns | `employees.csv` | `employees_active.csv` |
| `bp_split_employees_directory` | Same root; directory column subset | `employees.csv` | `employees_directory.csv` |

Proves use case **D**: one upload set, two independent pipelines, two outputs in the ZIP.

---

### Direct-mapping checklist (A.1 / A.2)

```
✓ pre_filters: []
✓ pre_join_derivations: [] (or omit)
✓ derivations: []
✓ post_filters: []
✓ mappings[].source_type: "DIRECT"
✓ mappings[].source_value: "{alias}.{column}"
✓ cast_to + is_nullable on each mapping
```

### Advanced checklist (A.3+)

```
✓ Nested join ON documented as merge key + post-merge filter (§2.3.2)
✓ No expression / CASE / COALESCE on joins[].conditions (§2.3.2 Unsupported)
✓ pre_join_derivations before joins; outputs as {root_alias}.{name} (§2.3.5)
✓ post_filters use unqualified target columns — predicate/group and expression (§2.3.4)
✓ comment on each blueprint stating intent
```

Secondary advanced fixture: [`samples/manual_advanced/config.json`](../samples/manual_advanced/config.json) — sales-domain joins, null/default demos, plus Phase 9 pre-join key + nested ON; **primary** contract remains [`sampleConfig.json`](../sampleConfig.json) A.3+.

---

## Appendix B — Glossary

| Term | Definition |
|---|---|
| Blueprint | A single ETL pipeline: one or more sources → exactly one target CSV. |
| Direct mapping | Column copied from source to target via `source_type: DIRECT` with optional rename and cast. No filters or derivations. |
| Output set | All target CSVs produced by the blueprints in one config/run. |
| Connection | Named storage location with format-specific `file_options`. |
| Fail-first | Abort the entire run on the first validation or transformation error. |
| Pre-join derivation | Computed column on the root frame (`{root_alias}.{variable_name}`) before joins; used as a merge-safe join key. Not in the `deriv` namespace. |
| Merge key | Join ON predicate `col == col` (`right_type: column`) used by `pandas.merge`. At least one required per join. |
| Post-merge filter | Join ON predicate/group that is not a pure merge key; evaluated after merge and drops non-matching rows (can affect LEFT/RIGHT/OUTER semantics). |
| Derivation | Sequential intermediate column in the `deriv` namespace, evaluated after joins. |
| Physical column name | Internal name `{alias}__{column}` used in the working DataFrame. |
| Working DataFrame | In-memory DataFrame after joins and derivations, before target mapping. |
| Workspace | Ephemeral temp directory created per API request for input/output files. |
| Source split | Pattern where multiple blueprints read the same source file and produce different target CSVs (use case D). |
