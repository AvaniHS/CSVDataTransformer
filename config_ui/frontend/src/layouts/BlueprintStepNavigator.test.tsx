import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  BlueprintStepNavigator,
  type NavigatorStepItem,
} from "@/layouts/BlueprintStepNavigator";
import { STEP_NAVIGATOR_WIDTH } from "@/lib/layout/resizableWidth";

const steps: NavigatorStepItem[] = [
  {
    id: "target",
    title: "Target",
    unlocked: true,
    ready: true,
    summary: "Ready",
  },
  {
    id: "sources",
    title: "Sources",
    unlocked: true,
    ready: false,
    summary: "Configure root",
  },
  {
    id: "mapping",
    title: "Mapping",
    unlocked: false,
    ready: false,
    summary: "Needs target",
    lockReason: "Finish Sources first",
  },
];

describe("BlueprintStepNavigator resize (step 55)", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("applies the persisted width and exposes a resize handle", () => {
    sessionStorage.setItem(STEP_NAVIGATOR_WIDTH.storageKey, "280");
    render(
      <BlueprintStepNavigator
        steps={steps}
        currentStepId="target"
        onSelectStep={vi.fn()}
      />,
    );

    expect(screen.getByTestId("blueprint-step-navigator")).toHaveStyle({
      width: "280px",
    });
    expect(
      screen.getByRole("separator", { name: "Resize step navigator" }),
    ).toBeInTheDocument();
  });

  it("clamps width to the step-navigator max via keyboard", async () => {
    const user = userEvent.setup();
    sessionStorage.setItem(STEP_NAVIGATOR_WIDTH.storageKey, "300");
    render(
      <BlueprintStepNavigator
        steps={steps}
        currentStepId="sources"
        onSelectStep={vi.fn()}
      />,
    );

    const handle = screen.getByRole("separator", {
      name: "Resize step navigator",
    });
    handle.focus();
    await user.keyboard("{End}");

    expect(screen.getByTestId("blueprint-step-navigator")).toHaveStyle({
      width: `${STEP_NAVIGATOR_WIDTH.max}px`,
    });
    expect(sessionStorage.getItem(STEP_NAVIGATOR_WIDTH.storageKey)).toBe(
      String(STEP_NAVIGATOR_WIDTH.max),
    );
  });

  it("still allows jumping to unlocked steps", async () => {
    const user = userEvent.setup();
    const onSelectStep = vi.fn();
    render(
      <BlueprintStepNavigator
        steps={steps}
        currentStepId="target"
        onSelectStep={onSelectStep}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Sources/ }));
    expect(onSelectStep).toHaveBeenCalledWith("sources");
  });
});
