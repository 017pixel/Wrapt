// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SettingsAbout } from "./SettingsAbout";

afterEach(cleanup);

describe("Über Wrapt", () => {
  it("zeigt die persönliche Karte ohne Einführungsaktionen", () => {
    render(<SettingsAbout />);

    expect(screen.getByText(/Wrapt von Benjamin/)).toBeInTheDocument();
    expect(screen.getByText(/Open Source unter MIT/)).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: "GitHub öffnen" })).toHaveAttribute(
      "href",
      "https://github.com/017pixel/Wrapt",
    );
  });
});
