"""Assembler unit tests — dual-form post_filters (step 58)."""

from __future__ import annotations

from backend.domain.assembler import assemble_engine_config
from backend.validation.g0 import validate_g0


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
                    "columns": [
                        {"id": "c1", "name": "department_name"},
                        {"id": "c2", "name": "dept_kind"},
                        {"id": "c3", "name": "line_score"},
                    ],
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
                    },
                    {
                        "id": "m2",
                        "targetColumn": "dept_kind",
                        "sourceType": "CONSTANT",
                        "sourceValue": "engineering",
                        "castTo": "str",
                        "isNullable": False,
                        "defaultValue": "",
                    },
                    {
                        "id": "m3",
                        "targetColumn": "line_score",
                        "sourceType": "CONSTANT",
                        "sourceValue": "10",
                        "castTo": "int",
                        "isNullable": False,
                        "defaultValue": "",
                    },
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


def test_post_filter_predicate_exports_as_predicate() -> None:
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
        {
            "left": "department_name",
            "operator": "==",
            "right": "AI Engg",
            "right_type": "literal",
        }
    ]
    assert "dept." not in str(post_filters)
    assert "__" not in str(post_filters)


def test_post_filter_expression_passthrough() -> None:
    config = assemble_engine_config(
        _workspace_with_post_filters(
            [
                {
                    "id": "f1",
                    "kind": "expression",
                    "value": "line_score >= 10",
                }
            ]
        )
    )
    assert config["blueprints"][0]["post_filters"] == [
        {"type": "expression", "value": "line_score >= 10"}
    ]


def test_post_filter_dual_export_group_and_expression() -> None:
    config = assemble_engine_config(
        _workspace_with_post_filters(
            [
                {
                    "id": "g1",
                    "kind": "group",
                    "logic": "OR",
                    "conditions": [
                        {
                            "id": "p1",
                            "kind": "predicate",
                            "left": "dept_kind",
                            "operator": "==",
                            "right": "engineering",
                            "rightType": "literal",
                        },
                        {
                            "id": "p2",
                            "kind": "predicate",
                            "left": "dept_kind",
                            "operator": "==",
                            "right": "non_sales",
                            "rightType": "literal",
                        },
                    ],
                },
                {
                    "id": "e1",
                    "kind": "expression",
                    "value": "line_score >= 10",
                },
            ]
        )
    )
    post_filters = config["blueprints"][0]["post_filters"]
    assert post_filters == [
        {
            "logic": "OR",
            "conditions": [
                {
                    "left": "dept_kind",
                    "operator": "==",
                    "right": "engineering",
                    "right_type": "literal",
                },
                {
                    "left": "dept_kind",
                    "operator": "==",
                    "right": "non_sales",
                    "right_type": "literal",
                },
            ],
        },
        {"type": "expression", "value": "line_score >= 10"},
    ]
    validate_g0(config)
