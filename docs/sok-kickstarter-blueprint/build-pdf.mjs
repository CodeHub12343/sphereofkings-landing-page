// Render the Sphere of Kings Kickstarter Campaign Investment Blueprint to a
// print-quality A4 PDF using the Playwright already installed in the nextjs app.
//
// Usage (from repo root):
//   node docs/sok-kickstarter-blueprint/build-pdf.mjs
//
// If chromium is not yet installed for playwright:
//   cd nextjs && npx playwright install chromium

import { chromium } from "../../nextjs/node_modules/playwright/index.mjs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const name = "SOK_Kickstarter_Investment_Blueprint_v1.0";
const htmlPath = path.join(here, `${name}.html`);
const pdfPath = path.join(here, `${name}.pdf`);

const browser = await chromium.launch();
const page = await browser.newPage();

await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
await page.emulateMedia({ media: "print" });

await page.pdf({
  path: pdfPath,
  format: "A4",
  printBackground: true,
  preferCSSPageSize: true,
});

await browser.close();
console.log("PDF written to", pdfPath);
