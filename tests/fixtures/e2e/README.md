# E2E golden fixtures

Self-contained regression pack for orchestrator, CLI, and API paths (`tests/integration/test_e2e_regression.py`).

| Path | Contents |
|---|---|
| `input/` | `employees.csv`, `departments.csv`, `locations.csv` |
| `config.json` | Five blueprints aligned with [`sampleConfig.json`](../../../sampleConfig.json) (`migration_id=mig_e2e_regression`) |
| `expected/` | Golden targets for all five blueprints |

Keep in sync with `data/input/` + `data/expected/` when the primary sample changes. Row-filter narratives: [`data/expected/README.md`](../../../data/expected/README.md).
