import { expect, test, type Page } from "@playwright/test";
import { resetSidebarPreferences } from "./helpers/ui-settings";

test.use({ extraHTTPHeaders: { "tailscale-user-login": process.env.WRAPT_E2E_USER ?? "user@example.com" } });

const SIDEBAR_PREFERENCES_KEY = "wrapt.sidebar-preferences.v1";

async function startWithDefaultSidebarPreferences(page: Page) {
  await resetSidebarPreferences();
  await page.addInitScript((key) => {
    const resetMarker = `${key}.test-reset`;
    if (window.sessionStorage.getItem(resetMarker)) return;
    window.localStorage.removeItem(key);
    window.sessionStorage.setItem(resetMarker, "1");
  }, SIDEBAR_PREFERENCES_KEY);
}

function settingsSection(page: Page, title: string) {
  return page.locator("section").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
}

async function openSurfaceTab(page: Page) {
  await page.goto("/wrapt/settings");
  await page.getByRole("button", { name: "Navigation", exact: true }).click();
}

test("schaltet Seiten in Sidebar und Navigation um und behält die Auswahl nach Reload", async ({ page }) => {
  await startWithDefaultSidebarPreferences(page);
  await openSurfaceTab(page);

  const visibility = settingsSection(page, "Seiten-Sichtbarkeit");
  const skills = visibility.getByRole("switch", { name: "KI-Skills", exact: true });

  await expect(skills).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".workspace-sidebar").getByRole("link", { name: "KI-Skills", exact: true })).toBeVisible();

  await skills.click();
  await expect(skills).toHaveAttribute("aria-checked", "false");
  await expect(page.locator(".workspace-sidebar").getByRole("link", { name: "KI-Skills", exact: true })).toHaveCount(0);

  await page.reload();
  await expect(visibility.getByRole("switch", { name: "KI-Skills", exact: true })).toHaveAttribute("aria-checked", "false");
  await expect(page.locator(".workspace-sidebar").getByRole("link", { name: "KI-Skills", exact: true })).toHaveCount(0);

  await visibility.getByRole("switch", { name: "KI-Skills", exact: true }).click();
  await page.reload();
  await expect(page.locator(".workspace-sidebar").getByRole("link", { name: "KI-Skills", exact: true })).toBeVisible();
});
