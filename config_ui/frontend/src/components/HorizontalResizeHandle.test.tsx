import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { HorizontalResizeHandle } from "@/components/HorizontalResizeHandle";

describe("HorizontalResizeHandle", () => {
  it("exposes separator semantics and current width", () => {
    render(
      <HorizontalResizeHandle
        width={256}
        min={180}
        max={480}
        onWidthChange={vi.fn()}
        onReset={vi.fn()}
        aria-label="Resize blueprints sidebar"
      />,
    );

    const handle = screen.getByRole("separator", {
      name: "Resize blueprints sidebar",
    });
    expect(handle).toHaveAttribute("aria-orientation", "vertical");
    expect(handle).toHaveAttribute("aria-valuenow", "256");
    expect(handle).toHaveAttribute("aria-valuemin", "180");
    expect(handle).toHaveAttribute("aria-valuemax", "480");
  });

  it("nudges width with arrow keys for a start-side panel", async () => {
    const user = userEvent.setup();
    const onWidthChange = vi.fn();
    render(
      <HorizontalResizeHandle
        width={256}
        min={180}
        max={480}
        onWidthChange={onWidthChange}
        onReset={vi.fn()}
        nudgeStep={8}
      />,
    );

    const handle = screen.getByRole("separator");
    handle.focus();
    await user.keyboard("{ArrowRight}");
    expect(onWidthChange).toHaveBeenCalledWith(264);

    onWidthChange.mockClear();
    await user.keyboard("{ArrowLeft}");
    expect(onWidthChange).toHaveBeenCalledWith(248);
  });

  it("resets on double-click", async () => {
    const user = userEvent.setup();
    const onReset = vi.fn();
    render(
      <HorizontalResizeHandle
        width={320}
        min={180}
        max={480}
        onWidthChange={vi.fn()}
        onReset={onReset}
      />,
    );

    await user.dblClick(screen.getByRole("separator"));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("updates width while dragging with the pointer", () => {
    const onWidthChange = vi.fn();
    render(
      <HorizontalResizeHandle
        width={256}
        min={180}
        max={480}
        onWidthChange={onWidthChange}
        onReset={vi.fn()}
        panelSide="start"
      />,
    );

    const handle = screen.getByRole("separator");
    handle.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 100,
        pointerId: 1,
        button: 0,
      }),
    );
    handle.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        clientX: 140,
        pointerId: 1,
      }),
    );

    expect(onWidthChange).toHaveBeenCalledWith(296);
  });
});
