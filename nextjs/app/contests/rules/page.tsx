import type { Metadata } from "next";
import { readFile } from "fs/promises";
import path from "path";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner, FChip } from "@/components/feature/primitives";
import { renderMarkdown } from "@/lib/markdown";
import RulesBody from "./RulesBody";
import {
  CONTEST_RULES_VERSION, contestClosesAt, winnerSelectionAt, formatContestDate,
} from "@/lib/contests/config";

export const metadata: Metadata = {
  alternates: { canonical: "/contests/rules" },
  title: "Official contest rules · Sphere of Kings",
  description:
    "The official rules for the Sphere of Kings board vote and Spherical Game Invention Challenge.",
};
export const dynamic = "force-dynamic";

/**
 * The rules are a versioned Markdown file under content/, not copy
 * embedded in a component — so the document counsel reviews is the
 * document the site publishes, and a change to it is a reviewable diff.
 */
async function loadRules(): Promise<string | null> {
  // Inside the app root first: on Vercel only files under nextjs/ are
  // traced into the serverless bundle, so the copy that actually ships
  // is this one. The repository root is a development fallback.
  const candidates = [
    path.join(process.cwd(), "content", "contests", "official-rules.md"),
    path.join(process.cwd(), "..", "content", "contests", "official-rules.md"),
  ];
  for (const file of candidates) {
    try { return await readFile(file, "utf8"); } catch { /* try the next one */ }
  }
  return null;
}

/**
 * Push every heading in the rules document down one level.
 *
 * FeaturePage already renders the page's <h1>, and the Markdown file
 * opens with one of its own. Two <h1>s on a page is an accessibility
 * defect: a screen reader announces two document titles and the outline
 * has no single root. Demoting here keeps the Markdown file readable on
 * its own (where its `#` is correct) without touching the shared
 * renderer, which other pages rely on.
 *
 * Deepest first, so a tag this loop has already rewritten is not
 * rewritten a second time.
 */
function demoteHeadings(html: string): string {
  let out = html;
  for (let level = 5; level >= 1; level -= 1) {
    out = out
      .replaceAll(`<h${level}>`, `<h${level + 1}>`)
      .replaceAll(`</h${level}>`, `</h${level + 1}>`);
  }
  return out;
}

export default async function ContestRulesPage() {
  const md = await loadRules();
  const isDraft = CONTEST_RULES_VERSION.includes("draft");

  return (
    <FeaturePage
      eyebrow="The Ultimate Spherical Game Board Challenge"
      title="Official rules"
      subtitle={
        <>Version {CONTEST_RULES_VERSION}. Entries close{" "}
        {formatContestDate(contestClosesAt())}; winners are selected{" "}
        {formatContestDate(winnerSelectionAt())}.</>
      }
      narrow
    >
      {isDraft && (
        <FBanner $tone="info" style={{ marginBottom: 24 }}>
          <strong>This is a draft.</strong> These rules have not been reviewed by
          counsel. They are published here so entrants can see the mechanics in
          advance; entries do not open until a reviewed version replaces this one.
          <FChip style={{ marginLeft: 8 }}>v{CONTEST_RULES_VERSION}</FChip>
        </FBanner>
      )}

      {md ? (
        <RulesBody html={demoteHeadings(renderMarkdown(md))} />
      ) : (
        <FBanner $tone="danger">
          <strong>The rules document could not be loaded.</strong> Please email{" "}
          <a href="mailto:hello@sphereofkings.com" style={{ color: "var(--gold-light,#f0c040)" }}>
            hello@sphereofkings.com
          </a>{" "}
          and we will send you a copy.
        </FBanner>
      )}

      <p style={{ marginTop: 32 }}>
        <Link href="/contests" style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
          Back to the contests →
        </Link>
      </p>
    </FeaturePage>
  );
}
