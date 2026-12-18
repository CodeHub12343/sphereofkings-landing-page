import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { ALL_DESIGNS, TEXTURE_DIR, type PuzzleDesign } from "./designs";

/* Which product designs actually have artwork on disk.
 *
 * Checked at request time rather than hard-coded, so dropping
 * `earth.jpg` into public/textures/puzzle makes Earth playable on the
 * next page load with no code change and no deploy flag to remember.
 */

const EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];

let cache: { at: number; designs: PuzzleDesign[] } | null = null;
const CACHE_MS = 30_000;

async function resolveFile(slug: string): Promise<string | null> {
  const dir = path.join(process.cwd(), "public", ...TEXTURE_DIR.split("/").filter(Boolean));
  for (const ext of EXTENSIONS) {
    const full = path.join(dir, `${slug}${ext}`);
    try {
      const stat = await fs.stat(full);
      if (stat.isFile() && stat.size > 0) return `${TEXTURE_DIR}/${slug}${ext}`;
    } catch {
      /* not this extension */
    }
  }
  return null;
}

export async function resolveDesigns(): Promise<PuzzleDesign[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.designs;

  const designs = await Promise.all(
    ALL_DESIGNS.map(async (d) => {
      if (d.kind !== "artwork") return { ...d, available: true };
      const file = await resolveFile(d.slug);
      return { ...d, file: file ?? d.file, available: !!file };
    }),
  );
  cache = { at: Date.now(), designs };
  return designs;
}

export async function resolveDesign(slug: string): Promise<PuzzleDesign | null> {
  const all = await resolveDesigns();
  return all.find((d) => d.slug === slug) ?? null;
}

/** Playable designs only, patterns last so real artwork leads. */
export async function playable(): Promise<PuzzleDesign[]> {
  const all = await resolveDesigns();
  return all.filter((d) => d.available);
}
