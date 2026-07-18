# Config UI sample data

CSV files for manual UI testing. Aligns with the five-blueprint Option A catalog in [`sampleConfig.json`](../../sampleConfig.json) (step **57**). Source rows match [`data/input/`](../../data/input/); target templates are **header-only**.

## Sources (upload in Session panel)

| File | Alias hint | Columns |
|---|---|---|
| [`sources/employees.csv`](sources/employees.csv) | `emp` | `id`, `first_name`, `last_name`, `email`, `department_id`, `full_name` (Dave uses `department_id=0` for the pre-join CASE demo) |
| [`sources/departments.csv`](sources/departments.csv) | `dept` | `id`, `name` |
| [`sources/locations.csv`](sources/locations.csv) | `loc` | `id`, `site_code`, `city` |

## Target templates (header-only)

Upload as target CSVs — headers only (no data rows), per §5.2.

| File | Suggested output name | Headers |
|---|---|---|
| [`targets/employees_export.csv`](targets/employees_export.csv) | `employees_export.csv` | `employee_id`, `first_name`, `last_name`, `email` |
| [`targets/employees_with_department.csv`](targets/employees_with_department.csv) | `employees_with_department.csv` | `employee_id`, `employee_name`, `department_id`, `department_name` |
| [`targets/employees_enriched.csv`](targets/employees_enriched.csv) | `employees_enriched.csv` | `employee_id`, `employee_name`, `department_name`, `site_city`, `dept_kind`, `email_local`, `line_score`, `source_system` |
| [`targets/employees_active.csv`](targets/employees_active.csv) | `employees_active.csv` | `employee_id`, `full_name`, `email` |
| [`targets/employees_directory.csv`](targets/employees_directory.csv) | `employees_directory.csv` | `employee_id`, `first_name`, `last_name`, `department_id` |

## Quick try

1. Start backend + frontend ([README](../README.md)).
2. Upload all three **sources** (`employees`, `departments`, `locations`).
3. Upload the target templates you need; load columns into a blueprint.
4. Or **Load config** → pick repo-root [`sampleConfig.json`](../../sampleConfig.json) (five blueprints: direct, join, kitchen-sink, source-split C/D), then re-upload sources if you need sample-row previews.

Native CASE (step **61**), dual post-filters (step **58**), and mapping EXPRESSION formulas (step **62**) round-trip on Load config. Hydration restores all sample filter/derivation/mapping nodes into the wizard.
