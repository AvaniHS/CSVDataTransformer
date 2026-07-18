"""Acceptance 19–25: use cases A–D + G0 + round-trip via Config UI API."""

from __future__ import annotations

import json
import sys
import uuid
from pathlib import Path

import httpx

REPO = Path(__file__).resolve().parents[3]
SAMPLE = REPO / "sampleConfig.json"
BASE = "http://127.0.0.1:8002/api/v1"

PASS = 0
FAIL = 0


def report(num: int, title: str, ok: bool, detail: str = "") -> None:
    global PASS, FAIL
    mark = "PASS" if ok else "FAIL"
    if ok:
        PASS += 1
    else:
        FAIL += 1
    line = f"{mark}  {num}. {title}"
    if detail:
        line += f" -- {detail}"
    print(line)


def new_ids():
    return str(uuid.uuid4())


def source_file(file_id: str, name: str, alias: str, columns: list[str]) -> dict:
    return {
        "id": file_id,
        "fileName": name,
        "alias": alias,
        "connectionRef": "local_file_system",
        "columns": [{"name": c, "inferredType": "string"} for c in columns],
        "sampleRows": [],
    }


def mapping(target: str, source: str, source_type: str = "DIRECT") -> dict:
    return {
        "id": new_ids(),
        "targetColumn": target,
        "sourceType": source_type,
        "sourceValue": source,
        "castTo": "str",
        "isNullable": True,
        "defaultValue": "",
    }


def predicate(left: str, right: str, op: str = "==") -> dict:
    return {
        "id": new_ids(),
        "kind": "predicate",
        "left": left,
        "operator": op,
        "right": right,
        "rightType": "column",
    }


def group(logic: str, conditions: list) -> dict:
    return {
        "id": new_ids(),
        "kind": "group",
        "logic": logic,
        "conditions": conditions,
    }


def put_and_generate(client: httpx.Client, workspace: dict) -> tuple[int, dict]:
    sid = client.post("/session").json()["sessionId"]
    put = client.put(f"/session/{sid}/workspace", json=workspace)
    if put.status_code != 200:
        return put.status_code, {"error": put.text}
    gen = client.post("/config/generate", json={"sessionId": sid})
    try:
        body = gen.json()
    except Exception:
        body = {"raw": gen.text}
    return gen.status_code, body


def use_case_a() -> dict:
    src = new_ids()
    bp = new_ids()
    return {
        "metadata": {
            "migrationId": "mig_acc_a",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "activeBlueprintId": bp,
        "blueprints": [
            {
                "id": bp,
                "blueprintId": "bp_acc_a",
                "label": "Use case A",
                "sequenceOrder": 1,
                "target": {
                    "fileName": "employees_export.csv",
                    "columns": [
                        {"id": new_ids(), "name": "employee_id"},
                        {"id": new_ids(), "name": "email"},
                    ],
                },
                "sources": {
                    "rootSourceFileId": src,
                    "rootAlias": "emp",
                    "includedSourceFileIds": [src],
                },
                "rootPreFilters": [],
                "joins": [],
                "derivations": [],
                "postFilters": [],
                "mappings": [
                    mapping("employee_id", "emp.id"),
                    mapping("email", "emp.email"),
                ],
            }
        ],
        "sourceFiles": [
            source_file(
                src,
                "employees.csv",
                "emp",
                ["id", "first_name", "last_name", "email", "department_id", "full_name"],
            )
        ],
        "targetFiles": [],
    }


def use_case_b() -> dict:
    """Join with compound ON (AND group + OR group)."""
    emp = new_ids()
    dept = new_ids()
    bp = new_ids()
    join_id = new_ids()
    return {
        "metadata": {
            "migrationId": "mig_acc_b",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "activeBlueprintId": bp,
        "blueprints": [
            {
                "id": bp,
                "blueprintId": "bp_acc_b",
                "label": "Use case B",
                "sequenceOrder": 1,
                "target": {
                    "fileName": "employees_with_department.csv",
                    "columns": [
                        {"id": new_ids(), "name": "employee_id"},
                        {"id": new_ids(), "name": "department_name"},
                    ],
                },
                "sources": {
                    "rootSourceFileId": emp,
                    "rootAlias": "emp",
                    "includedSourceFileIds": [emp, dept],
                },
                "rootPreFilters": [],
                "joins": [
                    {
                        "id": join_id,
                        "joinType": "LEFT",
                        "sourceFileId": dept,
                        "alias": "dept",
                        "conditions": [
                            group(
                                "AND",
                                [
                                    predicate("emp.department_id", "dept.id"),
                                    group(
                                        "OR",
                                        [
                                            predicate("emp.department_id", "dept.id"),
                                            {
                                                "id": new_ids(),
                                                "kind": "predicate",
                                                "left": "dept.name",
                                                "operator": "!=",
                                                "right": "",
                                                "rightType": "literal",
                                            },
                                        ],
                                    ),
                                ],
                            )
                        ],
                        "preFilters": [],
                    }
                ],
                "derivations": [],
                "postFilters": [],
                "mappings": [
                    mapping("employee_id", "emp.id"),
                    mapping("department_name", "dept.name"),
                ],
            }
        ],
        "sourceFiles": [
            source_file(
                emp,
                "employees.csv",
                "emp",
                ["id", "department_id", "full_name"],
            ),
            source_file(dept, "departments.csv", "dept", ["id", "name"]),
        ],
        "targetFiles": [],
    }


def use_case_c() -> dict:
    """Two blueprints, different sources."""
    emp = new_ids()
    dept = new_ids()
    bp1 = new_ids()
    bp2 = new_ids()
    return {
        "metadata": {
            "migrationId": "mig_acc_c",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "activeBlueprintId": bp1,
        "blueprints": [
            {
                "id": bp1,
                "blueprintId": "bp_acc_c_emp",
                "label": "Employees out",
                "sequenceOrder": 1,
                "target": {
                    "fileName": "out_emp.csv",
                    "columns": [{"id": new_ids(), "name": "id"}],
                },
                "sources": {
                    "rootSourceFileId": emp,
                    "rootAlias": "emp",
                    "includedSourceFileIds": [emp],
                },
                "rootPreFilters": [],
                "joins": [],
                "derivations": [],
                "postFilters": [],
                "mappings": [mapping("id", "emp.id")],
            },
            {
                "id": bp2,
                "blueprintId": "bp_acc_c_dept",
                "label": "Departments out",
                "sequenceOrder": 2,
                "target": {
                    "fileName": "out_dept.csv",
                    "columns": [{"id": new_ids(), "name": "name"}],
                },
                "sources": {
                    "rootSourceFileId": dept,
                    "rootAlias": "dept",
                    "includedSourceFileIds": [dept],
                },
                "rootPreFilters": [],
                "joins": [],
                "derivations": [],
                "postFilters": [],
                "mappings": [mapping("name", "dept.name")],
            },
        ],
        "sourceFiles": [
            source_file(emp, "employees.csv", "emp", ["id", "email"]),
            source_file(dept, "departments.csv", "dept", ["id", "name"]),
        ],
        "targetFiles": [],
    }


def use_case_d() -> dict:
    """Two blueprints, same source, different mappings."""
    emp = new_ids()
    bp1 = new_ids()
    bp2 = new_ids()
    return {
        "metadata": {
            "migrationId": "mig_acc_d",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "activeBlueprintId": bp1,
        "blueprints": [
            {
                "id": bp1,
                "blueprintId": "bp_acc_d_ids",
                "label": "IDs only",
                "sequenceOrder": 1,
                "target": {
                    "fileName": "ids.csv",
                    "columns": [{"id": new_ids(), "name": "employee_id"}],
                },
                "sources": {
                    "rootSourceFileId": emp,
                    "rootAlias": "emp",
                    "includedSourceFileIds": [emp],
                },
                "rootPreFilters": [],
                "joins": [],
                "derivations": [],
                "postFilters": [],
                "mappings": [mapping("employee_id", "emp.id")],
            },
            {
                "id": bp2,
                "blueprintId": "bp_acc_d_names",
                "label": "Names only",
                "sequenceOrder": 2,
                "target": {
                    "fileName": "names.csv",
                    "columns": [{"id": new_ids(), "name": "full_name"}],
                },
                "sources": {
                    "rootSourceFileId": emp,
                    "rootAlias": "emp",
                    "includedSourceFileIds": [emp],
                },
                "rootPreFilters": [],
                "joins": [],
                "derivations": [],
                "postFilters": [],
                "mappings": [mapping("full_name", "emp.full_name")],
            },
        ],
        "sourceFiles": [
            source_file(emp, "employees.csv", "emp", ["id", "full_name", "email"]),
        ],
        "targetFiles": [],
    }


def main() -> int:
    print(f"Config UI acceptance against {BASE}\n")
    try:
        with httpx.Client(base_url=BASE, timeout=60.0) as client:
            health = client.get("/health")
            if health.status_code != 200:
                print("FAIL  backend health")
                return 1

            # 19 A
            code, body = put_and_generate(client, use_case_a())
            ok = code == 200 and body.get("config", {}).get("migration_id") == "mig_acc_a"
            report(19, "Use case A - 1 source, 1 target -> G0 generate", ok, f"HTTP {code}")

            # 20 B
            code, body = put_and_generate(client, use_case_b())
            cfg = body.get("config") or {}
            joins = (
                (cfg.get("blueprints") or [{}])[0].get("sources", {}).get("joins") or []
            )
            has_and_or = False
            if joins:
                cond = joins[0].get("conditions") or []
                blob = json.dumps(cond)
                has_and_or = '"AND"' in blob and '"OR"' in blob
            ok = code == 200 and len(joins) == 1 and has_and_or
            report(
                20,
                "Use case B - join with compound AND/OR ON",
                ok,
                f"HTTP {code}, joins={len(joins)}, and_or={has_and_or}",
            )

            # 21 C
            code, body = put_and_generate(client, use_case_c())
            bps = (body.get("config") or {}).get("blueprints") or []
            roots = {
                bp.get("sources", {}).get("root_table", {}).get("file_name") for bp in bps
            }
            ok = code == 200 and len(bps) == 2 and roots == {"employees.csv", "departments.csv"}
            report(21, "Use case C - 2 blueprints, different sources", ok, f"HTTP {code}, roots={roots}")

            # 22 D
            code, body = put_and_generate(client, use_case_d())
            bps = (body.get("config") or {}).get("blueprints") or []
            roots = {
                bp.get("sources", {}).get("root_table", {}).get("file_name") for bp in bps
            }
            maps = [
                (bp.get("mappings") or [{}])[0].get("source_value") for bp in bps
            ]
            ok = (
                code == 200
                and len(bps) == 2
                and roots == {"employees.csv"}
                and set(maps) == {"emp.id", "emp.full_name"}
            )
            report(22, "Use case D - same source, different mappings", ok, f"maps={maps}")

            # 24 + 25 round-trip expanded sampleConfig (Option A / step 60)
            sample = json.loads(SAMPLE.read_text(encoding="utf-8"))
            sid = client.post("/session").json()["sessionId"]
            imp = client.post("/config/import", json={"sessionId": sid, "config": sample})
            gen = client.post("/config/generate", json={"sessionId": sid})
            rebuilt = (gen.json() or {}).get("config") or {}
            ok_imp = imp.status_code == 200
            ok_gen = gen.status_code == 200
            ok_mig = rebuilt.get("migration_id") == sample.get("migration_id")
            ok_bps = len(rebuilt.get("blueprints") or []) == len(sample.get("blueprints") or []) == 5
            advanced = next(
                (
                    bp
                    for bp in (rebuilt.get("blueprints") or [])
                    if bp.get("blueprint_id") == "bp_advanced_multi_source_transforms"
                ),
                {},
            )
            join_blob = json.dumps(
                ((advanced.get("sources") or {}).get("joins") or [{}])[0].get("conditions")
                or []
            )
            ok_compound = '"OR"' in join_blob
            report(
                24,
                "Loaded kitchen-sink config round-trips (import -> generate)",
                ok_imp and ok_gen and ok_mig and ok_bps and ok_compound,
                f"import={imp.status_code} generate={gen.status_code} bps={len(rebuilt.get('blueprints') or [])}",
            )

            # 25 G0 on all scenarios - validate exported configs from A-D + sample
            g0_ok = True
            for label, ws in [
                ("A", use_case_a()),
                ("B", use_case_b()),
                ("C", use_case_c()),
                ("D", use_case_d()),
            ]:
                c, b = put_and_generate(client, ws)
                if c != 200:
                    g0_ok = False
                    print(f"       G0 scenario {label} failed HTTP {c}")
            val = client.post("/config/validate", json={"config": sample})
            if val.status_code != 200:
                g0_ok = False
            report(25, "G0 passes for supported scenarios A-D + sampleConfig", g0_ok)

    except httpx.ConnectError as exc:
        print(f"FAIL  cannot connect to backend: {exc}")
        return 1

    print(f"\nAPI scenarios: {PASS} passed, {FAIL} failed")
    return 0 if FAIL == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
