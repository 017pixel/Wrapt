import { expect, test } from "@playwright/test";
import { workbenchUrl } from "./helpers/environment";

test.use({ extraHTTPHeaders: { "tailscale-user-login": "user@example.com" } });

test("keeps the information-dense desktop shell without a topbar", async ({ page }) => {
  await page.goto("/wrapt/");
  const shell = page.locator(".app-shell");
  await expect(shell).toHaveAttribute("data-shell-mode", "desktop");
  await expect(page.locator(".workspace-sidebar")).toBeVisible();
  await expect(page.locator(".status-bar")).toBeVisible();
  await expect(page.getByRole("button", { name: "Navigation öffnen" })).toHaveCount(0);

  for (const route of ["", "projects", "usage", "settings", "files", "previews", "t3-code", "code-editor"]) {
    await page.goto(`/wrapt/${route}`);
    await expect(page.locator(".topbar")).toHaveCount(0);
    await expect(page.locator("#topbar-tool-actions")).toHaveCount(0);
    await expect(page.locator(".breadcrumb")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Quick Note öffnen" })).toHaveCount(0);
    const bounds = await page.locator(".app-shell").evaluate((element) => ({ client: element.clientWidth, scroll: element.scrollWidth }));
    expect(bounds.scroll, route).toBeLessThanOrEqual(bounds.client + 1);
  }
});

test("beginnt Werkzeuginhalte direkt am oberen Rand der Hauptfläche", async ({ page }) => {
  await page.goto("/wrapt/t3-code");
  const mainBox = await page.locator("#main-content").boundingBox();
  const contentBox = await page.locator(".standalone-tool-content").boundingBox();
  expect(mainBox).not.toBeNull();
  expect(contentBox).not.toBeNull();
  expect(contentBox!.y).toBeCloseTo(mainBox!.y, 0);
  expect(contentBox!.height).toBeCloseTo(mainBox!.height, 0);
});

test("öffnet Schnellaktionen auf freien Bereichen der Shell", async ({ page }) => {
  await page.goto("/wrapt/files");
  const menu = page.locator('.global-context-menu[data-surface="host.context-menu.empty"]');
  const main = page.locator("#main-content");
  await expect(main).toBeVisible();
  await main.click({ button: "right", position: { x: 20, y: 20 } });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  const statusBar = page.locator(".status-bar");
  await expect(statusBar).toBeVisible();
  await statusBar.click({ button: "right", position: { x: 10, y: 20 } });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});

test("öffnet Schnellaktionen im freien Bereich der linken Sidebar", async ({ page }) => {
  await page.goto("/wrapt/files");
  await page.getByRole("button", { name: "Allgemein einklappen" }).click();
  await page.getByRole("button", { name: "Werkzeuge einklappen" }).click();

  const menu = page.locator('.global-context-menu[data-surface="host.context-menu.empty"]');
  await page.locator(".sidebar-scroll").click({ button: "right", position: { x: 120, y: 300 } });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});

test("zeigt Plugin-Topbar und globale Werkzeugaktionen nirgends", async ({ page }) => {
  for (const route of ["files", "settings", "previews", "t3-code", "code-editor"]) {
    await page.goto(`/wrapt/${route}`);
    await expect(page.locator(".plugin-topbar-stack")).toHaveCount(0);
    await expect(page.locator(".topbar-right-actions")).toHaveCount(0);
    await expect(page.locator(".topbar")).toHaveCount(0);
  }
});

test("nutzt Werkzeugmenüs ohne globale Werkzeugleiste", async ({ page, request }) => {
  const origin = new URL(workbenchUrl).origin;
  const servicesResponse = await request.get(`${origin}/api/v1/services`, {
    headers: { "tailscale-user-login": "user@example.com" },
  });
  await expect(servicesResponse).toBeOK();
  const services = await servicesResponse.json() as { services: Array<{ id: string; state: string }> };
  const editorRunning = services.services.some((service) => service.id === "code-server" && service.state === "active");

  await page.goto("/wrapt/t3-code");
  await expect(page.locator(".panel-standalone-actions")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Werkzeugaktionen" })).toHaveCount(0);
  await expect(page.locator("#topbar-tool-actions")).toHaveCount(0);

  await page.getByRole("link", { name: "Code-Server" }).click();
  await expect(page).toHaveURL(/\/wrapt\/code-editor$/);
  if (editorRunning) {
    await expect(page.locator('iframe[title="Editor"]')).toBeVisible();
    await expect(page.locator(".editor-actions-fab")).toHaveCount(0);
    await expect(page.locator(".panel-standalone-actions")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Werkzeugaktionen" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Editor-Aktionen" })).toHaveCount(0);
  } else {
    await expect(page.getByText(/Code-Server (läuft auf diesem Gerät nicht|ist derzeit nicht erreichbar|Status ist noch nicht verfügbar)/)).toBeVisible();
    await expect(page.locator('iframe[title="Editor"]')).toHaveCount(0);
  }
  await expect(page.locator(".topbar")).toHaveCount(0);
  await expect(page.locator("#topbar-tool-actions")).toHaveCount(0);
});
