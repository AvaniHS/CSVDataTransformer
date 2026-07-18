"""Classify engine mapping EXPRESSION values (step 62).

Quoted string literals hydrate to the guided CONSTANT UI mode.
Any other EXPRESSION (formulas) must stay EXPRESSION — never unquoted
into a hard-coded constant.
"""

from __future__ import annotations


def is_quoted_string_literal(value: str) -> bool:
    """
    True when ``value`` is exactly one quoted string literal.

    Distinguishes ``'MANUAL_TEST'`` from formulas such as
    ``ord.qty.where(ord.qty < 0)`` or ``"a" + "b"``.
    """
    trimmed = (value or "").strip()
    if len(trimmed) < 2:
        return False

    quote = trimmed[0]
    if quote not in {"'", '"'}:
        return False
    if trimmed[-1] != quote:
        return False

    index = 1
    end = len(trimmed) - 1
    while index < end:
        char = trimmed[index]
        if char == "\\" and index + 1 < end:
            index += 2
            continue
        if char == quote:
            # Quote closed before the final character — not a single literal.
            return False
        index += 1
    return True
