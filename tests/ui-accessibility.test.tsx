import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { WorkspaceShell } from "../components/workspace-shell";

describe("WorkspaceShell UI & Accessibility", () => {
  it("renders accessible landmarks and has no axe violations", async () => {
    const { container } = render(<WorkspaceShell />);

    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByLabelText(/input text/i)).toBeInTheDocument();

    // jsdom lacks canvas for pixel color-contrast checks; Playwright runs full contrast checks.
    const results = await axe.run(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it("announces accessible validation errors on empty submission", async () => {
    const user = userEvent.setup();
    render(<WorkspaceShell />);

    await user.click(screen.getByRole("button", { name: /run structured analysis/i }));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/enter between 1 and 8,000 characters/i);
    expect(screen.getByLabelText(/input text/i)).toHaveAttribute("aria-invalid", "true");
  });

  it("loads demo input and opens the native confirmation dialog", async () => {
    const user = userEvent.setup();
    render(<WorkspaceShell />);

    await user.click(screen.getByRole("button", { name: /load demo input/i }));
    expect(screen.getByLabelText(/input text/i)).toHaveValue(
      "Sample structured input for demo validation. Replace this placeholder domain prompt with the hackathon problem statement entities and workflow.",
    );

    await user.click(screen.getByRole("button", { name: /clear workspace/i }));
    expect(screen.getByRole("heading", { name: /clear workspace\?/i })).toBeVisible();
  });
});
