import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ReactNode } from "react";

import { WorkspaceProvider, useWorkspace } from "@/context/WorkspaceContext";

function wrapper({ children }: { children: ReactNode }) {
  return (
    <WorkspaceProvider persistSession={false}>{children}</WorkspaceProvider>
  );
}

describe("WorkspaceProvider sources selection", () => {
  it("activeBlueprintId matches a blueprint on mount (seed invariant)", () => {
    const { result } = renderHook(() => useWorkspace(), { wrapper });

    expect(
      result.current.blueprints.some(
        (bp) => bp.id === result.current.activeBlueprintId,
      ),
    ).toBe(true);
    expect(result.current.activeBlueprint.id).toBe(
      result.current.activeBlueprintId,
    );
  });
});
