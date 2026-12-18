import type { Metadata } from "next";
import Link from "next/link";
import { GAMES_BY_STATUS, type CatalogGame } from "@/lib/games/catalog";
import FeaturePage from "@/components/feature/FeaturePage";
import { FCard, FChip, FGrid } from "@/components/feature/primitives";

export const metadata: Metadata = {
  title: "All games · Sphere of Kings",
  description:
    "Every Sphere of Kings title. Royal Checkers, Imperial Kings, Spherical Puzzle and the two creation studios play in the browser worldwide; the rest are physical sets, and we say which is which.",
};

const MODE_LABEL: Record<string, string> = {
  board: "Board game",
  "solo-solve": "Timed solve",
  studio: "Creation studio",
  dexterity: "Dexterity",
  physical: "Physical set",
};

const CHIP_TONE: Record<string, "success" | "info" | "muted" | "gold"> = {
  playable: "success",
  studio: "gold",
  planned: "info",
  "physical-only": "muted",
};

const CHIP_LABEL: Record<string, string> = {
  playable: "Playable now",
  // Honest label: there is nothing to win in a studio, and calling it
  // "playable" is what inflated the count of games on this platform.
  studio: "Tool, not a game",
  planned: "Not playable yet",
  "physical-only": "Physical product",
};

function GameCard({ g, group }: { g: CatalogGame; group: string }) {
  return (
    <FCard>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
        <h3 style={{ margin: 0, fontFamily: "'Cinzel',serif", fontSize: 19, color: g.accent }}>
          {g.name}
        </h3>
        <FChip $tone={CHIP_TONE[group] ?? "muted"}>{CHIP_LABEL[group] ?? group}</FChip>
      </div>
      <p style={{ margin: "6px 0 2px", fontSize: 13, fontStyle: "italic",
                  color: "var(--gold-light,#f0c040)" }}>
        {g.tagline}
      </p>
      <p style={{ margin: "8px 0 12px", fontSize: 13.5, lineHeight: 1.65,
                  color: "var(--text-muted)" }}>
        {g.blurb}
      </p>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        <FChip $tone="muted">{MODE_LABEL[g.mode] ?? g.mode}</FChip>
        {g.solo && <FChip $tone="muted">Solo</FChip>}
        {g.online && <FChip $tone="muted">Online</FChip>}
        {g.ranked && <FChip $tone="gold">Ranked</FChip>}
        {g.tournamentReady && <FChip $tone="info">Tournaments</FChip>}
      </div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <Link href={g.href} style={{ fontSize: 13, color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
          {group === "studio" ? "Open the studio →" : g.digital ? "Play →" : "See in the shop →"}
        </Link>
        {/* A "How to play" link for a title with no rules document would
            drop the reader at the top of a page that never mentions it.
            Planned titles get no link until their rules are written. */}
        {group !== "planned" && (
          <Link href={g.rulesHref} style={{ fontSize: 13, color: "var(--text-muted)" }}>
            How to play
          </Link>
        )}
      </div>
    </FCard>
  );
}

export default function AllGamesPage() {
  // The catalog already says which titles are digital and which are not;
  // this page groups that rather than deciding it again. A title the
  // shop sells and the platform cannot run is listed as such instead of
  // being left off the page, which is how six of them went unmentioned.
  const groups = GAMES_BY_STATUS.filter((grp) => grp.games.length > 0);
  const playable = GAMES_BY_STATUS.find((g) => g.status === "playable")?.games.length ?? 0;
  const studios = GAMES_BY_STATUS.find((g) => g.status === "studio")?.games.length ?? 0;
  const total = GAMES_BY_STATUS.reduce((n, g) => n + g.games.length, 0);

  return (
    <FeaturePage
      eyebrow="The collection"
      title="Every Sphere of Kings title"
      subtitle={`${total} titles in the range. ${playable} are games you can play in your browser right now and ${studios} are creation studios — tools rather than games. The rest are physical sets, and we say which is which on the card instead of letting you find out after you click.`}
    >
      {groups.map((grp) => (
        <section key={grp.status} style={{ marginBottom: 34 }}>
          <h2 style={{ fontFamily: "'Cinzel',serif", fontSize: 20, margin: "0 0 4px",
                       color: "var(--gold-light,#f0c040)" }}>
            {grp.label}
            <span style={{ fontFamily: "inherit", fontSize: 14, fontWeight: 400,
                           color: "var(--text-muted)", marginLeft: 8 }}>
              {grp.games.length}
            </span>
          </h2>
          <p style={{ margin: "0 0 14px", fontSize: 13.5, color: "var(--text-muted)" }}>
            {grp.note}
          </p>
          <FGrid $min="300px">
            {grp.games.map((g) => <GameCard key={g.id} g={g} group={grp.status} />)}
          </FGrid>
        </section>
      ))}
    </FeaturePage>
  );
}
