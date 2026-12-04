#!/usr/bin/env node
// Erzeugt die GitHub-Social-Preview (1280 x 640) aus dem aktuellen README-Hero.
// Das Skript benötigt keine laufende Workbench und keine Fixture.
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { scaleImage } from "./lib/screenshot-scale.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const portrait = join(repositoryRoot, "docs-webseite/assets/benjamin.png");
const dashboard = join(repositoryRoot, "docs-webseite/assets/readme-dashboard.png");
const font = join(repositoryRoot, "Landing Page/assets/fonts/dm-sans-latin-wght-normal.woff2");
const output = join(repositoryRoot, ".github/social-preview.png");
const temporaryHtml = join(tmpdir(), `wrapt-social-preview-${process.pid}.html`);

const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<style>
  @font-face {
    font-family: "DM Sans";
    src: url("${pathToFileURL(font).href}") format("woff2");
    font-weight: 100 900;
    font-display: block;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; width: 1280px; height: 640px; overflow: hidden; }
  body {
    background: #0a0a0a;
    color: #f5f5f5;
    font-family: "DM Sans", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .stage { position: relative; width: 1280px; height: 640px; overflow: hidden; }
  .glow {
    position: absolute; width: 760px; height: 760px; border-radius: 50%;
    background: #1b2436; opacity: .55; filter: blur(120px);
    right: -180px; top: 40px;
  }
  .left { position: absolute; left: 64px; top: 78px; width: 480px; }
  .portrait {
    display: block; width: 128px; height: auto; image-rendering: pixelated;
    margin-bottom: 42px;
  }
  h1 { margin: 0; font-size: 98px; line-height: .92; font-weight: 600; letter-spacing: -.055em; }
  .sub { margin: 28px 0 0; font-size: 30px; line-height: 1.2; color: #d7d7d7; letter-spacing: -.02em; }
  .companion { margin: 30px 0 0; font-size: 18px; color: #ededed; }
  .footer {
    position: absolute; left: 64px; bottom: 58px; margin: 0;
    font: 13px/1.4 "JetBrains Mono", monospace; color: #858585; letter-spacing: .01em;
  }
  .shot {
    position: absolute; right: 28px; top: 96px; width: 700px;
    border: 1px solid #2a2a2a; border-radius: 9px; overflow: hidden;
    background: #111; box-shadow: 0 35px 90px rgb(0 0 0 / .72), 0 0 0 1px rgb(255 255 255 / .02);
  }
  .chrome {
    display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 12px;
    border-bottom: 1px solid #252525; background: #151515;
    color: #737373; font: 11px/1 "JetBrains Mono", monospace;
  }
  .dots { display: flex; gap: 4px; margin-right: 8px; }
  .dots span { width: 6px; height: 6px; border-radius: 50%; background: #3a3a3a; }
  .shot img { display: block; width: 100%; height: 430px; object-fit: cover; object-position: top left; }
</style>
</head>
<body>
  <div class="stage">
    <div class="glow"></div>
    <div class="left">
      <img class="portrait" src="${pathToFileURL(portrait).href}" alt="">
      <h1>Wrapt</h1>
      <p class="sub">Dein privater Arbeitsplatz im Browser.</p>
      <p class="companion">Companion-App zu T3 Code</p>
    </div>
    <p class="footer">github.com/017pixel/Wrapt&nbsp;&nbsp;·&nbsp;&nbsp;Open Source · MIT</p>
    <div class="shot">
      <div class="chrome"><span class="dots"><span></span><span></span><span></span></span>wrapt / dashboard</div>
      <img src="${pathToFileURL(dashboard).href}" alt="">
    </div>
  </div>
</body>
</html>`;

await writeFile(temporaryHtml, html);
await mkdir(dirname(output), { recursive: true });

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 2, colorScheme: "dark" });
  await page.goto(pathToFileURL(temporaryHtml).href, { waitUntil: "load" });
  await page.waitForTimeout(500);
  await page.screenshot({ path: output });
} finally {
  await browser.close();
  await unlink(temporaryHtml).catch(() => undefined);
}

await scaleImage(output, 1280, 640);
console.log(`Social Preview geschrieben: ${output}`);
