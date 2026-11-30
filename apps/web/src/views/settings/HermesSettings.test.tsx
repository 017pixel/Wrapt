// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HermesSettings } from "./HermesSettings";
import { apiClient } from "../../lib/apiClient";
import { wraptQueries } from "../../lib/queryOptions";
import { applyHostCapabilities, getHostCapabilities } from "../../lib/hostCapabilities";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  applyHostCapabilities({ opencodeWeb: false, hermes: false });
});

function renderSettings(enabled: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(wraptQueries.hermesSettings().queryKey, { enabled });
  render(<QueryClientProvider client={client}><HermesSettings /></QueryClientProvider>);
  return client;
}

describe("Hermes-Einstellung", () => {
  it("aktiviert Hermes und aktualisiert Navigation und Routen sofort", async () => {
    const save = vi.spyOn(apiClient, "saveHermesSettings").mockResolvedValue({ enabled: true });
    const client = renderSettings(false);
    const toggle = screen.getByRole("switch", { name: /Hermes aktivieren/ });
    fireEvent.click(toggle);
    await waitFor(() => expect(save).toHaveBeenCalledWith({ enabled: true }));
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
    expect(getHostCapabilities().hermes).toBe(true);
    expect(client.getQueryData(wraptQueries.hermesSettings().queryKey)).toEqual({ enabled: true });
  });

  it("deaktiviert Hermes ohne Daten zu löschen", async () => {
    const save = vi.spyOn(apiClient, "saveHermesSettings").mockResolvedValue({ enabled: false });
    applyHostCapabilities({ opencodeWeb: false, hermes: true });
    renderSettings(true);
    const toggle = screen.getByRole("switch", { name: /Hermes aktivieren/ });
    fireEvent.click(toggle);
    await waitFor(() => expect(save).toHaveBeenCalledWith({ enabled: false }));
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("false"));
    expect(getHostCapabilities().hermes).toBe(false);
  });
});
