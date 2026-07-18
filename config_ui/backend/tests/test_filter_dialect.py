"""Filter dialect freeze tests (step 59)."""

from __future__ import annotations

import pytest

from backend.domain.assembler import assemble_engine_config
from backend.domain.filter_dialect import (
    assert_sample_filter_reference,
    contains_physical_column_ref,
    contains_qualified_column_ref,
)
from backend.exceptions import ConfigBuildError
from backend.tests.test_assembler_post_filters import _workspace_with_post_filters


def test_dialect_detects_physical_and_qualified_refs() -> None:
    assert contains_physical_column_ref("emp__department_id > 0")
    assert not contains_physical_column_ref("emp.department_id > 0")
    assert contains_qualified_column_ref("emp.department_id >= 0")
    assert not contains_qualified_column_ref("line_score >= 10")


def test_pre_filter_expression_keeps_alias_column_dialect() -> None:
    workspace = _workspace_with_post_filters([])
    workspace["blueprints"][0]["rootPreFilters"] = [
        {
            "id": "e1",
            "kind": "expression",
            "value": "emp.department_id >= 0",
        }
    ]
    config = assemble_engine_config(workspace)
    assert config["blueprints"][0]["pre_filters"] == [
        {"type": "expression", "value": "emp.department_id >= 0"}
    ]


def test_export_rejects_physical_column_refs() -> None:
    workspace = _workspace_with_post_filters(
        [
            {
                "id": "f1",
                "kind": "predicate",
                "left": "emp__department_id",
                "operator": "IS_NOT_NULL",
                "right": "",
                "rightType": "literal",
            }
        ]
    )
    with pytest.raises(ConfigBuildError, match="alias__column"):
        assemble_engine_config(workspace)


def test_export_rejects_qualified_post_filter_refs() -> None:
    workspace = _workspace_with_post_filters(
        [
            {
                "id": "f1",
                "kind": "predicate",
                "left": "dept.name",
                "operator": "==",
                "right": "Engineering",
                "rightType": "literal",
            }
        ]
    )
    with pytest.raises(ConfigBuildError, match="bare target column"):
        assemble_engine_config(workspace)


def test_assert_allows_sample_shaped_refs() -> None:
    assert_sample_filter_reference(
        "emp.department_id",
        scope="pre",
        field="pre_filters[0].left",
    )
    assert_sample_filter_reference(
        "line_score",
        scope="post",
        field="post_filters[0].left",
    )
