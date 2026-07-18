# Change Request — Per-join left/right key derivations (Phase 10)

| Field | Value |
|---|---|
| Status | **Contract locked — ready to implement** (checklist **10.1–10.17**) |
| Date | 2026-07-18 |
| Owner | CSV Data Transformer + Config UI |
| Supersedes | Blueprint-level-only `pre_join_derivations` as the *sole* place for join-key prep (Phase 9) |
| Related | [`docs/REQUIREMENTS.md`](REQUIREMENTS.md) Phase **10**, [`config_ui/REQUIREMENTS.md`](../config_ui/REQUIREMENTS.md), [`samples/manual_advanced/config.json`](../samples/manual_advanced/config.json) |

---

## 1. Problem

Phase 9 supports CASE-like join keys only via blueprint-level `pre_join_derivations`:

- Runs **once**, on the **root** frame, **before** any join.
- Token scope = root columns only.
- Cannot prepare a key on the **right** (incoming) table.
- Cannot prepare a key on the **left** after join *N* that uses columns from tables already merged (A⋈B → C, then key for C⋈D).

Stakeholders need SQL-style prep:

```text
A ⋈ B  →  C     prepare keys on A and on B independently, then merge
C ⋈ D          prepare keys on C (A+B columns) and on D independently, then merge
```

---

## 2. Goals

1. Allow derivation-shaped keys **per join**, on **left** (upstream frame) and **right** (join file) independently.
2. Keep join ON as predicates/groups only (no CASE/expression on ON).
3. Simplify Config UI: **remove** the global Pre-join keys wizard step; expose **Derive left key** / **Derive right key** inside the Join modal; reuse the derivation builder UI with scoped token pools.
4. Migrate samples + engine + UI together (breaking change with explicit compat rules), including **required** sample enrichment, golden updates, and e2e green.

Non-goals:

- Expression objects on `joins[].conditions` (still rejected).
- Binding left outputs under an arbitrary alias in v1 (see §4.3).
- Changing post-join `derivations[]` / `deriv.*` semantics.

---

## 3. Locked decisions

| # | Topic | Decision |
|---|---|---|
| D1 | Placement | Key prep lives **on each join object**, not a global wizard step |
| D2 | Field names | `left_derivations` and `right_derivations` on `sources.joins[]` |
| D3 | Shape | Same derivation `$defs` as today (`EXPRESSION` / `REGEXP_REPLACE` / `CASE`) |
| D4 | Left bind alias | Left outputs always materialize as `{root_alias}.{variable_name}` / `{root_alias}__{variable_name}` |
| D5 | Right bind alias | Right outputs materialize as `{join.alias}.{variable_name}` / `{join.alias}__{variable_name}` |
| D6 | Blueprint `pre_join_derivations` | **Deprecated.** Engine still accepts it as syntactic sugar = left prep before the first join. New samples and Config UI **emit only** per-join fields. Hydrators migrate top-level → `joins[0].left_derivations` when importing |
| D7 | Order inside a join | `left_derivations` → read right → prefix → `pre_filters` → `right_derivations` → merge (ON) |
| D8 | UI | Remove Pre-join keys step; Join modal buttons + nested derivation builder; left tokens = upstream aliases on left frame; right tokens = this join alias only |
| D9 | Uniqueness | `variable_name` unique among columns/keys on the **frame it writes to** (left: no clash with root physical columns + prior left keys; right: no clash with that join file’s columns + prior right keys on same join) |

---

## 4. Final config JSON structure

### 4.1 Join object (new properties)

```json
{
  "join_type": "LEFT",
  "connection_ref": "local_file_system",
  "file_name": "products.csv",
  "alias": "prod",
  "comment": "Optional",
  "left_derivations": [
    {
      "variable_name": "effective_sku",
      "transform_type": "CASE",
      "branches": [
        {
          "when": { "left": "ord.product_sku", "operator": "IS_NULL" },
          "then": "UNKNOWN"
        }
      ],
      "else": "ord.product_sku",
      "comment": "Prepare left merge key on root alias"
    }
  ],
  "pre_filters": [],
  "right_derivations": [
    {
      "variable_name": "effective_sku",
      "transform_type": "CASE",
      "branches": [
        {
          "when": { "left": "prod.product_sku", "operator": "IS_NULL" },
          "then": "UNKNOWN"
        }
      ],
      "else": "prod.product_sku",
      "comment": "Prepare right merge key on join alias"
    }
  ],
  "conditions": [
    {
      "left": "ord.effective_sku",
      "operator": "==",
      "right": "prod.effective_sku",
      "right_type": "column"
    }
  ]
}
```

Omit `left_derivations` / `right_derivations` or use `[]` when unused.

### 4.2 Second join — left can see prior joined aliases

After `ord` ⋈ `prod`, left frame has `ord.*` and `prod.*`. Before joining `reg`:

```json
{
  "join_type": "LEFT",
  "file_name": "regions.csv",
  "alias": "reg",
  "left_derivations": [
    {
      "variable_name": "region_join_key",
      "transform_type": "EXPRESSION",
      "expression": "ord.region_code",
      "comment": "May also reference prod.* columns now present on the left frame"
    }
  ],
  "right_derivations": [],
  "conditions": [
    {
      "left": "ord.region_join_key",
      "operator": "==",
      "right": "reg.region_code",
      "right_type": "column"
    }
  ]
}
```

Left expression/CASE `when` scope for join index *i*: **all aliases already on the left** (root + `joins[0..i-1]`), plus earlier left keys on this same join (bound as `{root_alias}.*`).  
Right scope: **this join’s alias only**.

### 4.3 Deprecated blueprint field

```json
"pre_join_derivations": [ /* deprecated — prefer joins[0].left_derivations */ ]
```

**Runtime equivalence:** if `pre_join_derivations` is non-empty, engine applies it on the root frame after root `pre_filters` and **before** the join loop (Phase 9 behavior). If both top-level and `joins[0].left_derivations` are present, **fail G0** (ambiguous) — force authors to use one form.

**Config UI export:** never emit top-level `pre_join_derivations`; always per-join fields.

### 4.4 Naming (unchanged physical rules)

| Side | Config ref | Physical column |
|---|---|---|
| Left key | `{root_alias}.{variable_name}` | `{root_alias}__{variable_name}` |
| Right key | `{join_alias}.{variable_name}` | `{join_alias}__{variable_name}` |
| Post-join derivation | `deriv.{variable_name}` | `deriv__{variable_name}` |

Join ON continues to use merge-safe `col == col` (plus optional post-merge filter predicates/groups).

---

## 5. CSV Transformer (engine) — final pipeline

### 5.1 Blueprint flow

```text
Extract root → prefix
→ root pre_filters
→ [deprecated] blueprint.pre_join_derivations   # if present; else skip
→ for each join in order:
      left_derivations on current left DF
      read join file → prefix
      join.pre_filters on right DF
      right_derivations on right DF
      merge (extract merge keys + post-merge filters)
→ post-join derivations (deriv.*)
→ mappings → post_filters → write
```

### 5.2 Implementation touchpoints

| Area | Change |
|---|---|
| `schema/config.schema.json` | Add `left_derivations` / `right_derivations` on `$defs.join` (array of derivation `$defs`); keep `pre_join_derivations` with deprecation description |
| `config/models.py` | Fields on `Join`; validation helpers |
| `config/g0_validator.py` | Scope rules §4.2; uniqueness; reject both top-level + `joins[0].left_derivations`; ON may reference left/right keys in scope |
| `pipeline/blueprint_runner.py` | Per-join apply left/right before merge |
| `engine/pandas_engine.py` | Reuse `_apply_derivation`; left target = root alias; right target = join alias |
| Unit / integration tests | Right-side key; left key after join 1 using prior join columns; G0 scope failures |
| Samples / e2e / goldens | **Required:** migrate `sampleConfig.json` + `manual_advanced` to per-join form; **enrich** with right-side and/or second-join left examples; update `data/expected/` + `tests/fixtures/e2e/` goldens; keep parent validate/run + e2e green |

### 5.3 Fail-first rules (G0)

1. `left_derivations[].expression` / CASE `when` may only reference aliases present on the left at that join index (+ `{root_alias}.{earlier_left_key}` on this join).
2. `right_derivations[]` may only reference `{join.alias}.*` (+ earlier right keys on this join).
3. `variable_name` must not collide with an existing column on that frame.
4. Join ON left/right column refs must resolve to columns that exist after left/right prep for that join.
5. Still reject expression-typed nodes on `joins[].conditions`.

---

## 6. Config UI — final UX (for implementation after engine)

| Item | Behavior |
|---|---|
| Navigator | **Remove** Pre-join keys step |
| Join modal | Buttons **Derive left key** / **Derive right key**; list of keys per side; edit/delete |
| Builder | Reuse derivation modal/visual/CASE components; **not** the `deriv.*` export path |
| Left token pool | Root + prior join aliases (+ prior left keys on this join) |
| Right token pool | This join’s alias only (requires file + alias selected) |
| Recipes | Null/zero → default opens Derive left (or right) on the active join |
| Export | `joins[].left_derivations` / `right_derivations` only |
| Import | If only top-level `pre_join_derivations` exists and `joins` non-empty → move into `joins[0].left_derivations` |

### 6.1 Seamless complex-CASE UX (product bar — avoid frustration)

Authors should never need to know pandas/numexpr or hand-write SQL CASE JSON. **Conditional logic defaults to Native CASE**; Advanced EXPRESSION stays for arithmetic/concat only.

| Principle | UX requirement |
|---|---|
| Default path | Opening Derive left/right (or “Add derivation” for conditionals) lands on **Native CASE**, not an empty Advanced text box |
| Progressive build | Add / reorder / delete WHEN branches; each WHEN uses the same searchable predicate/group builder as filters (AND/OR, nested groups, operators); THEN + ELSE are simple fields with column picker |
| Live clarity | Always show a readable one-line CASE summary + structured WHEN/THEN/ELSE preview while editing (step **66** style) |
| Scope clarity | Token/column pickers only list columns valid for this side (left upstream vs right join alias); invalid picks blocked early with plain language |
| Recipes first | One-click recipes for common patterns (null/zero → default; blank → default; status bucket stubs) so complex starts from a template, not a blank form |
| Split when huge | Soft nudge: “This CASE is getting large — add another key/derivation that builds on this one” when branch count is high; chaining is first-class, not a dead end |
| SQL paste recovery | If user pastes `CASE WHEN…` into Advanced: **do not** only fail with a red wall. Offer **Switch to Native CASE** (clear Advanced, open CASE builder) + short reason (“Conditional logic uses the CASE builder, not SQL text”). Best-effort parse of simple WHEN/THEN is optional; never silent corruption |
| Errors in human terms | Cascade / assemble messages say what to do (“Add a WHEN branch” / “Use Native CASE for if/then”), never “numexpr” / “Python keyword” |
| Join flow | From Match columns, deriving a key and returning to ON should feel continuous (key appears in dropdown immediately; focus returns to the join condition that needed it) |

Checklist: **10.16** + Config UI **73–75**.

---

## 7. Sample migration sketch (`manual_advanced`)

Today:

```json
"pre_join_derivations": [
  { "variable_name": "effective_product_sku", "transform_type": "CASE", ... }
]
```

Target (first join):

```json
"joins": [
  {
    "alias": "prod",
    "left_derivations": [
      { "variable_name": "effective_product_sku", "transform_type": "CASE", ... }
    ],
    "right_derivations": [],
    "conditions": [
      {
        "left": "ord.effective_product_sku",
        "operator": "==",
        "right": "prod.product_sku",
        "right_type": "column"
      }
    ]
  },
  { "alias": "reg", ... }
]
```

**Required enrichment (Phase 10 acceptance — not optional):**

1. Migrate existing top-level `pre_join_derivations` → `joins[0].left_derivations`.
2. Add a **right_derivations** example (at least one join prepares a key on the incoming table).
3. Add a **second-join left_derivations** example that references a column from a prior joined alias (A⋈B → C, then key on C for C⋈D), where the sample has ≥2 joins.
4. Update **golden expected outputs** (`data/expected/`, `samples/manual_advanced` expected if present, `tests/fixtures/e2e/expected/`) whenever configs or outputs change.
5. Keep **e2e** + parent `validate` / `run` green on both sample catalogs.

Kitchen-sink `sampleConfig.json` `bp_advanced_multi_source_transforms`: move `effective_department_id` into `joins[0].left_derivations` the same way, and enrich per items 2–3 where the blueprint shape allows.

---

## 8. Implementation checklist (tracking)

### Engine / schema / samples

- [ ] **10.1** Spec sync: update [`docs/REQUIREMENTS.md`](REQUIREMENTS.md) §2.3.2 / §2.3.5 / §4 to this CR; mark Phase 9 top-level-only wording superseded.
- [ ] **10.2** Schema + Pydantic: `left_derivations` / `right_derivations` on join; deprecate note on blueprint `pre_join_derivations`.
- [ ] **10.3** G0 scope, uniqueness, ambiguous top-level+join[0] rule.
- [ ] **10.4** Runtime: blueprint runner per-join left/right apply order (§5.1).
- [ ] **10.5** Unit tests: left-only, right-only, left-after-join-1 using prior alias; G0 negatives.
- [ ] **10.6** Migrate [`sampleConfig.json`](../sampleConfig.json); **enrich** with right-side and/or second-join left keys where applicable (§7).
- [ ] **10.7** Migrate + **enrich** [`samples/manual_advanced/config.json`](../samples/manual_advanced/config.json) (right_derivations + second-join left using prior alias); update sample README/docs.
- [ ] **10.8** Update **golden** files (`data/expected/`, e2e expected, manual_advanced expected if any) for all changed blueprints.
- [ ] **10.8b** End-to-end: `tests/fixtures/e2e/` config migrated; e2e suite green; parent `validate` + `run` green on both samples.

### Config UI (after 10.2–10.4)

- [ ] **10.9** Blueprint model: keys on `BlueprintJoin`; remove/repurpose global `preJoinKeys` step.
- [ ] **10.10** Join modal: Derive left / Derive right + reuse derivation builder + scoped tokens.
- [ ] **10.11** Assembler/hydrator: emit/consume per-join fields; migrate import of top-level `pre_join_derivations`.
- [ ] **10.12** Cascade, recipes, acceptance tests updated; `config_ui/REQUIREMENTS.md` checklist steps for 10.9–10.12.

### Complex CASE authoring (required — already supported by engine; close the SQL-paste footgun)

Native `transform_type: "CASE"` already handles multi-branch / nested AND-OR `when` / LIKE / literals / column `else`. **No new SQL CASE parser.** These steps make complex cases safe and discoverable:

- [ ] **10.13** Spec: short authoring guide in [`docs/REQUIREMENTS.md`](REQUIREMENTS.md) §2.3.5 / §2.3.6 — map SQL `CASE WHEN…` → structured `branches` + `else`; note chaining (CASE → later CASE/EXPRESSION on `{alias}.{earlier}`) when a single CASE is too large; **never** put SQL CASE text in `EXPRESSION`.
- [ ] **10.14** G0 fail-first: if any `EXPRESSION` `expression` looks like SQL CASE (`CASE WHEN` / trailing `END` / ` AS name`), reject with a message pointing to `transform_type: "CASE"` (covers hand-edited configs like `mig_new_config`).
- [ ] **10.15** Sample: at least one **multi-branch** CASE (beyond null/zero) in kitchen-sink or `manual_advanced` (join-side left/right and/or post-join `derivations`); update goldens/e2e with **10.8 / 10.8b**.
- [ ] **10.16** Config UI seamless CASE UX (§6.1): Native CASE default for conditionals; progressive branches; recipes; scoped pickers; SQL-paste **recovery** (Switch to Native CASE), not only a hard block; human-readable errors (Config UI steps **73–75**).
- [ ] **10.17** Acceptance: walk a multi-branch join-key CASE + a chained second derivation in the UI without leaving the Join/Derivation flow; no dead-end Advanced paste; export validates and runs.
---

## 9. Risks (accepted)

| Risk | Mitigation |
|---|---|
| Breaking existing configs | Compat read of top-level field; migrate samples; document in release notes |
| Join modal complexity | Keys as compact lists + nested modal, not inline full builder |
| Left bind always root alias | Document clearly; revisit bind_alias only if stakeholders need it |
| Dual FE/BE adapters | Same field names; shared migration helper logic |
| Users paste SQL CASE into EXPRESSION | **10.13–10.17** — docs + G0 + seamless Native CASE UX / paste recovery; engine stays structured CASE only |
| Complex CASE feels hard in UI | §6.1 bar — progressive branches, recipes, scoped pickers, human errors; acceptance **10.17** |

---

## 10. Out of scope for this CR

- Async jobs / Run transform from Config UI.
- Expression join ON.
- Parsing / executing SQL `CASE … END` strings inside `EXPRESSION` (authors must use structured `CASE` or pandas EXPRESSION).
- Changing post-filter or mapping EXPRESSION contracts (Phase 9 remains).

---

## 11. Approval

| Role | Decision |
|---|---|
| Product / stakeholder | Per-join left/right keys; remove global Pre-join UI step; **seamless** Native CASE for complex conditionals (§6.1) |
| Engine | Pipeline + schema as §4–§5; G0 SQL-CASE-in-EXPRESSION reject (**10.14**) |
| Config UI | Follow §6–§6.1 after engine 10.2–10.4; Native CASE default + paste recovery (**10.16–10.17**) |

**Next action:** Implement engine checklist **10.1 → 10.8b** + **10.13–10.15**, then Config UI **10.9 → 10.12** + **10.16–10.17** (UI steps **70–75**).
