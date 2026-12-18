import { chromium } from "../../nextjs/node_modules/playwright/index.mjs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.join(here, "SOK_Sponsorship_Letter_v3.html");
const pdf  = path.join(here, "SOK_Sponsorship_Letter_v3.pdf");

const browser = await chromium.launch();
try {
  const ctx  = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(pathToFileURL(html).href, { waitUntil: "networkidle" });
  await page.emulateMedia({ media: "print" });
  await page.pdf({
    path: pdf,
    width:  "8.5in",
    height: "11in",
    printBackground: true,
    margin: { top: "0mm", right: "0mm", bottom: "0mm", left: "0mm" },
    preferCSSPageSize: true,
  });
  await ctx.close();
  console.log(`Sponsorship letter v3 (front+back) → ${pdf}`);
} finally {
  await browser.close();
}
