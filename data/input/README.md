# Sample input CSVs (`data/input/`)

Primary sources for [`sampleConfig.json`](../../sampleConfig.json). CLI `base_path` defaults here; API uploads must use the **same filenames**.

## Required upload set (full sample)

When running **all** blueprints in `sampleConfig.json`, upload these three files (order does not matter):

| Filename | Role |
|---|---|
| `employees.csv` | Root employee rows (`emp`) |
| `departments.csv` | Department lookup (`dept`) |
| `locations.csv` | Site lookup (`loc`) — used by the advanced blueprint |

```bash
# CLI (paths come from config connections)
py -3.12 -m csv_data_transformer validate --config sampleConfig.json
py -3.12 -m csv_data_transformer run --config sampleConfig.json

# API — full sample → ZIP (5 targets)
curl -X POST http://localhost:8001/api/v1/transform \
  -F "config=@sampleConfig.json;type=application/json" \
  -F "files=@data/input/employees.csv" \
  -F "files=@data/input/departments.csv" \
  -F "files=@data/input/locations.csv" \
  -o transformed_outputs.zip
```

## Per-blueprint subsets

| Blueprint | Required uploads | Target |
|---|---|---|
| `bp_direct_one_source_one_target` | `employees.csv` | `employees_export.csv` |
| `bp_direct_two_sources_one_target` | `employees.csv`, `departments.csv` | `employees_with_department.csv` |
| `bp_advanced_multi_source_transforms` | `employees.csv`, `departments.csv`, `locations.csv` | `employees_enriched.csv` |
| `bp_split_employees_active` | `employees.csv` | `employees_active.csv` |
| `bp_split_employees_directory` | `employees.csv` | `employees_directory.csv` |

Unreferenced uploads are rejected (G1). Missing required files abort at G1.

## File schemas

### `employees.csv`

| Column | Notes |
|---|---|
| `id` | Employee id |
| `first_name`, `last_name`, `full_name` | Name fields |
| `email` | Nullable — Carol has an empty email for null/default demos |
| `department_id` | `10` / `20` / `30` / `0` — `0` is the stakeholder CASE-like join demo (maps to `10` via `pre_join_derivations` in A.3) |

### `departments.csv`

| Column | Notes |
|---|---|
| `id` | Department id (`10` Engineering, `20` Sales, `30` Marketing) |
| `name` | Display name — used by nested ON `LIKE` post-merge filters |

### `locations.csv`

| Column | Notes |
|---|---|
| `id` | Same key space as department id for the sample |
| `site_code` | Short site code (`SEA`, `AUS`, `BOS`) |
| `city` | City name |

## Row-count expectations (full sample)

| Target | Typical rows | Why |
|---|---|---|
| `employees_export.csv` | 4 | All employees (incl. Dave dept `0`) |
| `employees_with_department.csv` | 4 | LEFT join; Dave has blank dept (raw `0` does not match) |
| `employees_enriched.csv` | 3 | CASE maps Dave `0`→`10`; nested ON drops Sales; keeps Eng + Marketing |
| `employees_active.csv` | 2 | `department_id IN [10, 20]` (Dave excluded) |
| `employees_directory.csv` | 4 | All employees, directory columns |

Golden snapshots (full cell-level expectations): [`data/expected/`](../expected/README.md).

Authoritative catalog: [`docs/REQUIREMENTS.md`](../../docs/REQUIREMENTS.md) Appendix A.
