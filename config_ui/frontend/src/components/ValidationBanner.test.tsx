import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ValidationBanner } from "@/components/ValidationBanner";
import type { ValidationIssue } from "@/types/validation";

function issue(
  id: string,
  section: ValidationIssue["section"],
  message: string,
): ValidationIssue {
  return {
    id,
    blueprintId: "bp-1",
    blueprintLabel: "BP",
    section,
    entityId: id,
    message,
    blocking: true,
  };
}

describe("ValidationBanner", () => {
  it("collapses many invalid mapping sources and expands on Show details", async () => {
    const user = userEvent.setup();
    render(
      <ValidationBanner
        issues={[
          issue("m1", "mapping", "Mapping for First Name has an invalid value source"),
          issue("m2", "mapping", "Mapping for Last Name has an invalid value source"),
          issue("m3", "mapping", "Mapping for Email has an invalid value source"),
        ]}
      />,
    );

    expect(
      screen.getByText(/3 mapping rows have an invalid value source/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Mapping for First Name/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Show details/i }));

    expect(screen.getByText(/Mapping for First Name/)).toBeInTheDocument();
    expect(screen.getByText(/Mapping for Last Name/)).toBeInTheDocument();
    expect(screen.getByText(/Mapping for Email/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Hide details/i }));
    expect(screen.queryByText(/Mapping for First Name/)).not.toBeInTheDocument();
  });

  it("keeps a single mapping error verbatim without a details toggle", () => {
    render(
      <ValidationBanner
        issues={[
          issue("m1", "mapping", "Mapping for First Name has an invalid value source"),
        ]}
      />,
    );

    expect(
      screen.getByText(/Mapping for First Name has an invalid value source/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Show details/i }),
    ).not.toBeInTheDocument();
  });
});
