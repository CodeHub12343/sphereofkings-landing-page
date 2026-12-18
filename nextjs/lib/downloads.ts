import { stat } from "fs/promises";
import path from "path";

/* =================================================================== *
 * The download manifest.
 *
 * One list describing every file the outreach pages offer. Two rules
 * shape it:
 *
 *   • File sizes are read from disk at request time, never written
 *     here by hand. A stated size that does not match the file is a
 *     small lie that erodes trust in everything beside it.
 *   • An item whose file is not in the repository is listed as
 *     AWAITED and is not offered as a link. We do not invent an asset
 *     the owner has not supplied, and we do not hide the gap either.
 * =================================================================== */

export type DownloadAudience = "educators" | "retailers" | "everyone";

export interface DownloadItem {
  id: string;
  title: string;
  description: string;
  /** Served path under public/. Absent while the file is still awaited. */
  href?: string;
  /** What the file is, in words a non-technical reader understands. */
  format: string;
  audience: DownloadAudience;
  /**
   * Shown to the reader when the file is not published yet. Written for
   * a school leader or a shopkeeper, not for a developer.
   */
  awaiting?: string;
  /** Never rendered. Notes for whoever has to publish the file. */
  internalNote?: string;
  /** Where the source lives, for whoever has to change it later. */
  source?: string;
}

export const DOWNLOADS: DownloadItem[] = [
  {
    id: "student-innovation-challenge",
    title: "Student Innovation Challenge letter",
    description:
      "The invitation to schools, homeschool communities, STEM programmes, museums, " +
      "libraries and youth organisations. Explains the challenge, how entries are judged, " +
      "that students keep ownership of their ideas, and the parental-consent requirement.",
    href: "/downloads/sphere-of-kings-student-innovation-challenge.pdf",
    format: "PDF · 3 pages · A4",
    audience: "educators",
    source: "docs/outreach/student-innovation-challenge-letter.html",
  },
  {
    id: "contest-flyer",
    title: "Contest flyer",
    description:
      "A single print-ready sheet for a shop window, a classroom wall or a noticeboard. " +
      "States both contests, how to take part, and that the fifty board winners are drawn " +
      "at random from every eligible entrant.",
    href: "/downloads/sphere-of-kings-contest-flyer.pdf",
    format: "PDF · 1 page · A4",
    audience: "retailers",
    source: "docs/outreach/contest-flyer.html",
  },
  {
    id: "contest-poster",
    title: "Contest poster — the full-colour artwork",
    description:
      "The Ultimate Spherical Game Board Challenge poster: the whole collection, both " +
      "contests and the Kickstarter date on one sheet. Print it at A4 or A3 for a shop " +
      "window, a club noticeboard or a classroom wall, or share the image online.",
    href: "/downloads/sphere-of-kings-contest-poster.jpg",
    format: "JPG · full colour · print quality",
    audience: "everyone",
    internalNote:
      "Owner-supplied artwork, added 2026-12-17. IT STATES THE SUPERSEDED “first 50 " +
      "eligible voters” MECHANIC, which contradicts content/contests/official-rules.md " +
      "(random draw from every eligible entrant). The pages that offer it say which " +
      "document governs, but the artwork itself needs correcting before it is printed " +
      "at scale or handed to shops. This is Q2.",
  },
  {
    id: "schools-poster",
    title: "Schools poster — bring it to your district",
    description:
      "A one-page case for education leaders: what the programme teaches, how a school " +
      "contest runs, and what it offers a district. Made to forward to a principal, a " +
      "STEM coordinator or a CTE director.",
    href: "/downloads/sphere-of-kings-schools-poster.jpg",
    format: "JPG · full colour · print quality",
    audience: "educators",
    internalNote:
      "Owner-supplied artwork, added 2026-12-17. Carries a QR code pointing at " +
      "SphereOfKings.com — check it resolves before printing at scale.",
  },
];

export interface ResolvedDownload extends DownloadItem {
  /** Size in bytes, read from disk. Null when the file is missing. */
  bytes: number | null;
  /** "412 KB". Null when the file is missing. */
  sizeLabel: string | null;
  /** False when href is set but the file is not actually there. */
  present: boolean;
}

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * The manifest with each file's real size. A listed file that is not on
 * disk comes back `present: false` rather than throwing, so a missing
 * asset degrades the page by one row instead of breaking it.
 */
export async function resolveDownloads(
  filter?: DownloadAudience,
): Promise<ResolvedDownload[]> {
  const items = filter ? DOWNLOADS.filter((d) => d.audience === filter) : DOWNLOADS;
  return Promise.all(items.map(async (item) => {
    if (!item.href) {
      return { ...item, bytes: null, sizeLabel: null, present: false };
    }
    try {
      const { size } = await stat(path.join(process.cwd(), "public", item.href));
      return { ...item, bytes: size, sizeLabel: humanSize(size), present: size > 0 };
    } catch {
      return { ...item, bytes: null, sizeLabel: null, present: false };
    }
  }));
}
