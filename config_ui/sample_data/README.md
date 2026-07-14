# Config UI sample data

CSV files for manual UI testing (steps 6–18 / acceptance 19–24). Aligns with [`sampleConfig.json`](../../sampleConfig.json).

## Sources (upload in Session panel)

| File | Alias hint | Columns |
|---|---|---|
| [`sources/employees.csv`](sources/employees.csv) | `emp` | `id`, `first_name`, `last_name`, `email`, `department_id`, `full_name` |
| [`sources/departments.csv`](sources/departments.csv) | `dept` | `id`, `name` |

## Target templates (header-only)

Upload as target CSVs — headers only (no data rows), per §5.2.

| File | Suggested output name | Headers |
|---|---|---|
| [`targets/employees_export.csv`](targets/employees_export.csv) | `employees_export.csv` | `employee_id`, `first_name`, `last_name`, `email` |
| [`targets/employees_with_department.csv`](targets/employees_with_department.csv) | `employees_with_department.csv` | `employee_id`, `employee_name`, `department_id`, `department_name` |

## Quick try

1. Start backend + frontend ([README](../README.md)).
2. Upload both **sources**.
3. Upload one or both **target** templates; load columns into a blueprint.
4. Or **Load config** → pick repo-root `sampleConfig.json`, then re-upload sources if you need sample-row previews.
