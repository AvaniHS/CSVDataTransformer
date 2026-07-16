# Expected outputs (`data/expected/`)

Golden CSVs for a full run of [`sampleConfig.json`](../../sampleConfig.json) against [`data/input/`](../input/README.md).

Regenerate after intentional sample changes:

```bash
# Clear previous CLI targets if present, then:
py -3.12 -m csv_data_transformer run --config sampleConfig.json
# Copy data/output/*.csv → data/expected/ (or re-run the Phase 9.16 generator script)
```

Automated regression that compares these files lives under `tests/fixtures/e2e/` (extended in Phase **9.18**). This folder is the **authoritative sample snapshot** for manual compare and documentation.

## Files

| Expected file | Blueprint | Rows |
|---|---|---|
| `employees_export.csv` | `bp_direct_one_source_one_target` | 4 |
| `employees_with_department.csv` | `bp_direct_two_sources_one_target` | 4 |
| `employees_enriched.csv` | `bp_advanced_multi_source_transforms` | 3 |
| `employees_active.csv` | `bp_split_employees_active` | 2 |
| `employees_directory.csv` | `bp_split_employees_directory` | 4 |

## Row-filter expectations

### A.1 — `employees_export.csv`

- **Filters:** none
- **Rows:** all employees (Alice, Bob, Carol, Dave)
- **Columns:** `employee_id`, `first_name`, `last_name`, `email` (Carol email empty)

### A.2 — `employees_with_department.csv`

- **Filters:** none
- **Join:** LEFT `departments` on `emp.department_id == dept.id` (raw key — no pre-join CASE)
- **Rows:** four employees; Dave (`department_id=0`) has blank department columns (no matching dept)

### A.3 — `employees_enriched.csv`

Pipeline effects (in order):

| Step | Effect on sample data |
|---|---|
| Root `pre_filters` | Nested AND/OR + expression `emp.department_id >= 0` — keeps all four |
| `pre_join_derivations` | CASE null/zero → **10** — Dave `0` becomes effective `10` |
| Dept join `pre_filters` | `dept.name IS_NOT_NULL` — keeps all departments |
| Dept ON post-merge | OR `LIKE %Eng%` / `LIKE %Market%` — **drops Bob (Sales)** |
| Loc join | INNER on effective department id — Alice+Dave→Seattle, Carol→Boston |
| Post-join derivations | `dept_kind`, `email_local`, `line_score` |
| `post_filters` | Group (`dept_kind` engineering\|non_sales) + expression `line_score >= 10` |

**Surviving rows:** Alice + Dave (Engineering / Seattle / `engineering`), Carol (Marketing / Boston / `non_sales`).

**Stakeholder CASE-like join (Phase 9.20):** Dave proves null/zero → default key via `pre_join_derivations` + simple ON — no CASE-on-ON JSON.

### A.4 — `employees_active.csv`

- **Pre-filter:** `emp.department_id IN [10, 20]`
- **Rows:** Alice, Bob (Carol / Marketing and Dave / `0` excluded)
- **Columns:** `employee_id`, `full_name`, `email`

### A.5 — `employees_directory.csv`

- **Filters:** none
- **Rows:** all four employees
- **Columns:** `employee_id`, `first_name`, `last_name`, `department_id` (Dave shows `0`)

## Compare locally

```bash
py -3.12 -m csv_data_transformer run --config sampleConfig.json
# Then diff data/output/ against data/expected/ per file
```
