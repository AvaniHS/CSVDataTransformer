# Config UI

Web app for building CSV Data Transformer config JSON files.

## Status

**Phase 1 implementation complete (steps 1–18)** — see [`REQUIREMENTS.md`](REQUIREMENTS.md) checklist (§11). Phase 9 alignment + polish polish **56–69** complete. Acceptance scenarios 19–30 remain for manual verification.

| Document | Purpose |
|---|---|
| [`REQUIREMENTS.md`](REQUIREMENTS.md) | Product spec + implementation checklist |
| [`codeSanityGuilinesForAI.md`](codeSanityGuilinesForAI.md) | Architecture, UX, FE, BE rules |

## Layout

```
config_ui/
├── REQUIREMENTS.md
├── codeSanityGuilinesForAI.md
├── requirements.txt     # Backend Python deps
├── sample_data/         # Sample source CSVs + header-only target templates
├── backend/             # FastAPI (port 8002)
└── frontend/            # React + Vite (port 5173)
```

## Sample data (UI uploads)

Use [`sample_data/`](sample_data/) for browser testing against the five-blueprint Option A catalog:

| Path | Role |
|---|---|
| `sample_data/sources/employees.csv` | Source (alias `emp`) |
| `sample_data/sources/departments.csv` | Source (alias `dept`) |
| `sample_data/sources/locations.csv` | Source (alias `loc`) |
| `sample_data/targets/employees_export.csv` | Header-only target (use case A) |
| `sample_data/targets/employees_with_department.csv` | Header-only target (use case B) |
| `sample_data/targets/employees_enriched.csv` | Header-only target (kitchen-sink) |
| `sample_data/targets/employees_active.csv` | Header-only target (source-split) |
| `sample_data/targets/employees_directory.csv` | Header-only target (source-split) |

See [`sample_data/README.md`](sample_data/README.md). **Load config** with repo-root [`sampleConfig.json`](../sampleConfig.json) imports all five blueprints.
## Backend — development

**Prerequisites:** Python 3.11+ (3.12 recommended). Install the parent package for full G0 semantic validation:

```powershell
# From repo root (optional but recommended for G0)
py -3.12 -m pip install -e ".[dev]"

cd config_ui
py -3.12 -m pip install -r requirements.txt
py -3.12 -m uvicorn backend.app:app --reload --port 8002
```

| URL | Purpose |
|---|---|
| http://localhost:8002/api/v1/docs | OpenAPI / Swagger UI |
| http://localhost:8002/api/v1/health | Liveness |

Session workspaces are stored under `backend/.sessions/` (gitignored).

### Backend tests

```powershell
cd config_ui
py -3.12 -m pytest backend/tests -q
```

## Frontend — development

**Prerequisites:** Node.js 18+

```powershell
cd config_ui/frontend
npm install
npm run dev
```

Open http://localhost:5173

| Script | Purpose |
|---|---|
| `npm run dev` | Vite dev server (port 5173) |
| `npm run build` | Production build |
| `npm run preview` | Preview production build |
| `npm test` | Vitest unit tests |

API requests to `/api` proxy to `http://127.0.0.1:8002` when the backend is running.

### Session persistence

The UI creates a session on first load, persists workspace changes, and restores on reload via `localStorage` session id + `GET /api/v1/session/{id}`.

### Export / Load / Clear

- **Export Configuration** — flushes the workspace, runs `POST /api/v1/config/generate` (assemble + G0), downloads `{migration_id}.json`.
- **Load config** — pick a `config.json`; `POST /api/v1/config/import` runs G0, hydrates the workspace, and persists it on the session. Edit and re-export for a round-trip.
- **Clear session** — confirms, `DELETE /api/v1/session/{id}`, resets the UI to defaults, and starts a new session.

## Related docs (parent project)

| Document | Purpose |
|---|---|
| [`../docs/REQUIREMENTS.md`](../docs/REQUIREMENTS.md) §1.1 | Use cases A–D |
| [`../schema/config.schema.json`](../schema/config.schema.json) | Output JSON Schema |
| [`../docs/CONFIG_TEMPLATE.md`](../docs/CONFIG_TEMPLATE.md) | Config field reference |
| [`../sampleConfig.json`](../sampleConfig.json) | Primary Option A sample (five blueprints; Load-config contract for step **57**) |
