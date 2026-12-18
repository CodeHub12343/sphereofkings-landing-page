/**
 * Render the outreach documents to print-quality PDFs, straight into
 * the app's public/downloads/ directory.
 *
 * The HTML beside this script is the source of truth: it is reviewable
 * in a diff, and anyone can change a sentence and rebuild. Re-run this
 * after editing either document.
 *
 *   node docs/outreach/build-downloads.mjs
 *
 * If chromium is not installed for playwright yet:
 *   cd nextjs && npx playwright install chromium
 */
import { chromium } from "../../nextjs/node_modules/playwright/index.mjs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "..", "nextjs", "public", "downloads");

const jobs = [
  {
    html: path.join(here, "student-innovation-challenge-letter.html"),
    pdf: path.join(out, "sphere-of-kings-student-innovation-challenge.pdf"),
    label: "Student Innovation Challenge letter",
  },
  {
    html: path.join(here, "contest-flyer.html"),
    pdf: path.join(out, "sphere-of-kings-contest-flyer.pdf"),
    label: "Contest flyer (A4, print-ready)",
  },
];

await mkdir(out, { recursive: true });
const browser = await chromium.launch();
try {
  for (const job of jobs) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(job.html).href, { waitUntil: "networkidle" });
    await page.emulateMedia({ media: "print" });
    await page.pdf({
      path: job.pdf,
      format: "A4",
      printBackground: true,
      margin: { top: "0mm", right: "0mm", bottom: "0mm", left: "0mm" },
      preferCSSPageSize: true,
    });
    await ctx.close();
    const { size } = await stat(job.pdf);
    console.log(`${job.label} → ${path.basename(job.pdf)} (${Math.round(size / 1024)} KB)`);
  }
} finally {
  await browser.close();
}
