import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SearchableTokenList } from "@/components/SearchableTokenList";

const tokens = [
  { value: "emp.first_name", label: "emp.first_name" },
  { value: "emp.salary", label: "emp.salary" },
  { value: "dept.id", label: "dept.id" },
  { value: "deriv.line_amount", label: "deriv.line_amount" },
];

describe("SearchableTokenList", () => {
  it("filters tokens as the user types", async () => {
    const user = userEvent.setup();
    render(
      <SearchableTokenList
        tokens={tokens}
        title="Valid tokens"
        onInsert={vi.fn()}
      />,
    );

    expect(screen.getByText("emp.first_name")).toBeInTheDocument();
    expect(screen.getByText("dept.id")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Filter Valid tokens"), "salary");

    expect(screen.getByText("emp.salary")).toBeInTheDocument();
    expect(screen.queryByText("emp.first_name")).not.toBeInTheDocument();
    expect(screen.queryByText("dept.id")).not.toBeInTheDocument();
  });

  it("shows an empty state when the query matches nothing", async () => {
    const user = userEvent.setup();
    render(
      <SearchableTokenList
        tokens={tokens}
        title="Valid tokens"
        noMatchesMessage="No matching tokens."
        onInsert={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText("Filter Valid tokens"), "zzz");

    expect(screen.getByText("No matching tokens.")).toBeInTheDocument();
  });

  it("restores the full list when search is cleared", async () => {
    const user = userEvent.setup();
    render(
      <SearchableTokenList
        tokens={tokens}
        title="Valid tokens"
        onInsert={vi.fn()}
      />,
    );

    const search = screen.getByLabelText("Filter Valid tokens");
    await user.type(search, "dept");
    expect(screen.queryByText("emp.salary")).not.toBeInTheDocument();

    await user.clear(search);
    expect(screen.getByText("emp.salary")).toBeInTheDocument();
    expect(screen.getByText("dept.id")).toBeInTheDocument();
  });

  it("calls onInsert when a filtered token is clicked", async () => {
    const user = userEvent.setup();
    const onInsert = vi.fn();
    render(
      <SearchableTokenList
        tokens={tokens}
        title="Valid tokens"
        onInsert={onInsert}
      />,
    );

    await user.type(screen.getByLabelText("Filter Valid tokens"), "line");
    await user.click(screen.getByRole("button", { name: "deriv.line_amount" }));

    expect(onInsert).toHaveBeenCalledWith("deriv.line_amount");
  });

  it("shows the pool-empty message and hides search when there are no tokens", () => {
    render(
      <SearchableTokenList
        tokens={[]}
        title="Upstream tokens"
        emptyMessage="Configure root source first."
      />,
    );

    expect(screen.getByText("Configure root source first.")).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Filter Upstream tokens"),
    ).not.toBeInTheDocument();
  });

  it("uses a custom search aria-label when provided", () => {
    render(
      <SearchableTokenList
        tokens={tokens}
        title="Source columns"
        searchAriaLabel="Filter source columns"
      />,
    );

    expect(screen.getByLabelText("Filter source columns")).toBeInTheDocument();
  });
});
