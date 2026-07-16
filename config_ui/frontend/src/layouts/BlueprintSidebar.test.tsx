import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import type { ReactNode } from "react";

import { WorkspaceProvider } from "@/context/WorkspaceContext";
import { BlueprintSidebar } from "@/layouts/BlueprintSidebar";
import { BLUEPRINT_SIDEBAR_WIDTH } from "@/lib/layout/resizableWidth";

function wrapper({ children }: { children: ReactNode }) {
  return (
    <WorkspaceProvider persistSession={false}>{children}</WorkspaceProvider>
  );
}

describe("BlueprintSidebar resize (step 54)", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("applies the persisted width and exposes a resize handle when expanded", () => {
    sessionStorage.setItem(BLUEPRINT_SIDEBAR_WIDTH.storageKey, "320");
    render(<BlueprintSidebar />, { wrapper });

    const panel = document.getElementById("blueprint-sidebar-panel");
    expect(panel).toHaveStyle({ width: "320px" });
    expect(
      screen.getByRole("separator", { name: "Resize blueprints sidebar" }),
    ).toBeInTheDocument();
  });

  it("hides the resize handle while collapsed and restores width on expand", async () => {
    const user = userEvent.setup();
    sessionStorage.setItem(BLUEPRINT_SIDEBAR_WIDTH.storageKey, "360");
    render(<BlueprintSidebar />, { wrapper });

    await user.click(screen.getByRole("button", { name: "Hide blueprints sidebar" }));

    expect(
      screen.queryByRole("separator", { name: "Resize blueprints sidebar" }),
    ).not.toBeInTheDocument();
    expect(document.getElementById("blueprint-sidebar-panel")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Show blueprints sidebar" }));

    const panel = document.getElementById("blueprint-sidebar-panel");
    expect(panel).toHaveStyle({ width: "360px" });
    expect(
      screen.getByRole("separator", { name: "Resize blueprints sidebar" }),
    ).toBeInTheDocument();
  });
});
