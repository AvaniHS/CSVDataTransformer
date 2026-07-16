"""Assembler + hydrator for provisional pre_join_derivations (step 49)."""

from __future__ import annotations

from backend.domain.assembler import assemble_engine_config
from backend.domain.hydrator import hydrate_workspace_from_config


def _workspace_with_pre_join_key() -> dict:
    return {
        "metadata": {
            "migrationId": "mig_test",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "activeBlueprintId": "bp-1",
        "sourceFiles": [
            {
                "id": "src-c",
                "fileName": "customers.csv",
                "alias": "c",
                "connectionRef": "local_file_system",
                "columns": [{"name": "venture_id", "inferredType": "string"}],
                "sampleRows": [],
            },
            {
                "id": "src-v",
                "fileName": "ventures.csv",
                "alias": "v",
                "connectionRef": "local_file_system",
                "columns": [{"name": "id", "inferredType": "string"}],
                "sampleRows": [],
            },
        ],
        "targetFiles": [],
        "blueprints": [
            {
                "id": "bp-1",
                "blueprintId": "bp_prejoin",
                "label": "PreJoin",
                "sequenceOrder": 1,
                "target": {
                    "fileName": "out.csv",
                    "columns": [{"id": "col-1", "name": "id"}],
                },
                "sources": {
                    "rootSourceFileId": "src-c",
                    "rootAlias": "c",
                    "includedSourceFileIds": ["src-c", "src-v"],
                },
                "rootPreFilters": [],
                "pendingSourcePreFilters": {},
                "preJoinKeys": [
                    {
                        "id": "pk-1",
                        "outputName": "effective_venture_id",
                        "mode": "advanced",
                        "operation": "CASE_WHEN",
                        "args": [],
                        "pattern": "",
                        "replacement": "",
                        "advancedExpression": (
                            "CASE WHEN c.venture_id.isna() | "
                            "(c.venture_id == 0) THEN 1 ELSE c.venture_id END"
                        ),
                        "comment": "",
                    }
                ],
                "joins": [
                    {
                        "id": "join-1",
                        "joinType": "LEFT",
                        "sourceFileId": "src-v",
                        "alias": "v",
                        "conditions": [
                            {
                                "id": "cond-1",
                                "kind": "predicate",
                                "left": "c.effective_venture_id",
                                "operator": "==",
                                "right": "v.id",
                                "rightType": "column",
                            }
                        ],
                        "preFilters": [],
                    }
                ],
                "derivations": [],
                "postFilters": [],
                "mappings": [
                    {
                        "id": "map-1",
                        "targetColumn": "id",
                        "sourceType": "DIRECT",
                        "sourceValue": "c.id",
                        "castTo": "str",
                        "isNullable": True,
                        "defaultValue": "",
                    }
                ],
            }
        ],
    }


def test_assemble_emits_pre_join_derivations_not_case_on_on() -> None:
    config = assemble_engine_config(_workspace_with_pre_join_key())
    blueprint = config["blueprints"][0]

    assert blueprint["pre_join_derivations"] == [
        {
            "variable_name": "effective_venture_id",
            "transform_type": "EXPRESSION",
            "expression": (
                "CASE WHEN c.venture_id.isna() | "
                "(c.venture_id == 0) THEN 1 ELSE c.venture_id END"
            ),
        }
    ]
    assert blueprint["derivations"] == []
    assert blueprint["sources"]["joins"][0]["conditions"] == [
        {
            "left": "c.effective_venture_id",
            "operator": "==",
            "right": "v.id",
            "right_type": "column",
        }
    ]
    assert "CASE WHEN" not in str(blueprint["sources"]["joins"][0]["conditions"])


def test_hydrate_restores_pre_join_keys_from_provisional_field() -> None:
    config = assemble_engine_config(_workspace_with_pre_join_key())
    workspace = hydrate_workspace_from_config(config)
    keys = workspace["blueprints"][0]["preJoinKeys"]

    assert len(keys) == 1
    assert keys[0]["outputName"] == "effective_venture_id"
    assert keys[0]["mode"] == "advanced"
    assert "c.venture_id" in keys[0]["advancedExpression"]


def test_assemble_omits_pre_join_derivations_when_empty() -> None:
    workspace = _workspace_with_pre_join_key()
    workspace["blueprints"][0]["preJoinKeys"] = []
    config = assemble_engine_config(workspace)
    assert "pre_join_derivations" not in config["blueprints"][0]
