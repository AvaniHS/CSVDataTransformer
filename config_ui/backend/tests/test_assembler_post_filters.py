"""Assembler unit tests — sample-compatible post_filters (step 42)."""

from __future__ import annotations

from backend.domain.assembler import assemble_engine_config


def _workspace_with_post_filters(post_filters: list[dict]) -> dict:
    return {
        "metadata": {
            "migrationId": "mig_post_filter_export",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "blueprints": [
            {
                "id": "ui-bp-1",
                "blueprintId": "bp_post_filter",
                "label": "Post filter BP",
                "sequenceOrder": 1,
                "target": {
                    "fileName": "out.csv",
                    "columns": [{"id": "c1", "name": "department_name"}],
                },
                "sources": {
                    "rootSourceFileId": "src-1",
                    "rootAlias": "emp",
                    "includedSourceFileIds": ["src-1"],
                },
                "rootPreFilters": [],
                "pendingSourcePreFilters": {},
                "joins": [],
                "derivations": [],
                "postFilters": post_filters,
                "mappings": [
                    {
                        "id": "m1",
                        "targetColumn": "department_name",
                        "sourceType": "DIRECT",
                        "sourceValue": "emp.dept_name",
                        "castTo": "str",
                        "isNullable": True,
                        "defaultValue": "",
                    }
                ],
            }
        ],
        "sourceFiles": [
            {
                "id": "src-1",
                "fileName": "employees.csv",
                "alias": "emp",
                "connectionRef": "local_file_system",
                "columns": [{"name": "dept_name", "inferredType": "string"}],
                "sampleRows": [],
            }
        ],
    }


def test_post_filter_predicate_exports_as_expression():
    config = assemble_engine_config(
        _workspace_with_post_filters(
            [
                {
                    "id": "f1",
                    "kind": "predicate",
                    "left": "department_name",
                    "operator": "==",
                    "right": "AI Engg",
                    "rightType": "literal",
                }
            ]
        )
    )
    post_filters = config["blueprints"][0]["post_filters"]
    assert post_filters == [
        {"type": "expression", "value": "department_name == 'AI Engg'"}
    ]
    assert "dept." not in post_filters[0]["value"]
    assert "__" not in post_filters[0]["value"]


def test_post_filter_expression_passthrough():
    config = assemble_engine_config(
        _workspace_with_post_filters(
            [
                {
                    "id": "f1",
                    "kind": "expression",
                    "value": "line_amount > 0",
                }
            ]
        )
    )
    assert config["blueprints"][0]["post_filters"] == [
        {"type": "expression", "value": "line_amount > 0"}
    ]
