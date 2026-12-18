import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FCard, FGrid, FSectionTitle, FBanner, FChip } from "@/components/feature/primitives";
import {
  MTitle, MKicker, MLede, MSection, MPanel, MPull, MStatRow, MStat,
  MStatNum, MStatLabel, MFacts, MAction, MActionGhost, MActions,
} from "@/components/feature/mobile";
import { BoardRail } from "@/components/feature/BoardRail";
import ContestCountdown from "./ContestCountdown";
import ContestVideo from "./ContestVideo";
import { Suspense } from "react";
import PartnerRefTracker from "@/components/PartnerRefTracker";
import { VIDEOS } from "@/lib/videos";
import { bootstrapContests, participationTotals, voteStats } from "@/lib/contests/service";
import {
  CONTESTS, BOARD_WINNER_COUNT, INVENTION_WINNER_COUNT, TOTAL_WINNER_COUNT,
  SELECTION_DELAY_DAYS, contestClosesAt, winnerSelectionAt, formatContestDate,
  ballot,
} from "@/lib/contests/config";

export const metadata: Metadata = {
  alternates: { canonical: "/contests" },
  title: "The Ultimate Spherical Game Board Challenge · Sphere of Kings",
  description:
    "Two contests, 60 winning spots. Vote for your favourite Sphere of Kings game board, or invent an entirely new one. Free entry, no purchase necessary.",
};
export const dynamic = "force-dynamic";

export default async function ContestsHubPage() {
  const closes = contestClosesAt();
  const selection = winnerSelectionAt();
  const boards = ballot();
  // Renders only once the video file is actually configured.
  const contestVideo = VIDEOS.find((v) => v.id === "contest-challenge");

  // Public participation counters. The hub must still render if the
  // database is unreachable, so a failure shows no numbers rather than
  // a 500 or, worse, a fabricated count.
  let totals: Awaited<ReturnType<typeof participationTotals>> | null = null;
  let leaderName: string | null = null;
  try {
    // Creates the two contest rows on first visit if they are missing.
    await bootstrapContests();
    totals = await participationTotals();
    const stats = await voteStats();
    const top = stats.boards[0];
    leaderName = top && top.votes > 0 ? top.name : null;
  } catch {
    totals = null;
  }

  return (
    <FeaturePage
      eyebrow={`Two contests · ${TOTAL_WINNER_COUNT} winning spots`}
      title="The Ultimate Spherical Game Board Challenge"
      subtitle={
        <>Vote. Create. Win. Shape the future of gaming. Entry is free and no
        purchase is necessary to participate in either contest.</>
      }
      centered
    >
      {/* Partner links land here; the visit is counted once per browser. */}
      <Suspense fallback={null}><PartnerRefTracker /></Suspense>

      <FBanner $tone="info" style={{ marginBottom: 28 }}>
        <strong>Official rules are being finalised.</strong> Entries open once the
        rules for both contests have been reviewed and published. Nothing on this
        page is a final commitment of eligibility, prize fulfilment or dates.
      </FBanner>

      <section style={{ marginBottom: 40 }}>
        <FSectionTitle>Time remaining</FSectionTitle>
        <ContestCountdown closesAt={closes} />
      </section>

      {totals && (
        <section style={{ marginBottom: 40 }}>
          <FSectionTitle>Taking part so far</FSectionTitle>
          {/* One row of numerals. Three stacked cards used most of a
              phone screen to say "0, 0, 0". */}
          <MStatRow>
            <MStat>
              <MStatNum>{totals.voters.toLocaleString()}</MStatNum>
              <MStatLabel>{totals.voters === 1 ? "vote" : "votes"} cast</MStatLabel>
            </MStat>
            <MStat>
              <MStatNum>{totals.inventors.toLocaleString()}</MStatNum>
              <MStatLabel>{totals.inventors === 1 ? "invention" : "inventions"}</MStatLabel>
            </MStat>
            <MStat>
              <MStatNum>{totals.conceptVotes.toLocaleString()}</MStatNum>
              <MStatLabel>idea votes</MStatLabel>
            </MStat>
          </MStatRow>
          <p style={{ color: "#8a7c66", fontSize: 13, marginTop: 10 }}>
            {totals.total.toLocaleString()} confirmed{" "}
            {totals.total === 1 ? "entry" : "entries"} across both contests.
          </p>
          {leaderName && (
            <p style={{ color: "var(--text-muted,#a89880)", fontSize: 14, marginTop: 14 }}>
              Leading the vote right now: <strong style={{ color: "var(--gold-light,#f0c040)" }}>
                {leaderName}
              </strong>. The crown is decided when entries close — and the 50 free boards
              are a separate random draw, so this does not affect anyone&apos;s odds.
            </p>
          )}
        </section>
      )}

      {/* The two contests are what the page is for, so on a phone they
          get the full width, their own colour and a tap target the size
          of a thumb — not two more rounded rectangles in the stack. */}
      <FGrid $min="320px">
        {CONTESTS.map((c, i) => {
          const accent = c.kind === "vote" ? "#e0a94a" : "#4a9ae0";
          const winners = c.kind === "vote" ? BOARD_WINNER_COUNT : INVENTION_WINNER_COUNT;
          return (
            <MPanel key={c.id} $accent={accent}>
              <MKicker style={{ color: accent }}>{c.label}</MKicker>
              <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                <span style={{ fontFamily: "Cinzel, Georgia, serif", fontWeight: 900,
                               fontSize: "2.6rem", lineHeight: 1, color: accent,
                               fontVariantNumeric: "tabular-nums" }}>
                  {winners}
                </span>
                <span style={{ color: "#8a7c66", fontSize: "0.72rem",
                               letterSpacing: "0.12em", textTransform: "uppercase",
                               lineHeight: 1.3 }}>
                  {c.kind === "vote" ? "free game\u00a0boards" : "inventions\u00a0built"}
                </span>
              </div>
              <MPull style={{ marginTop: 14 }}>{c.title}</MPull>
              <p style={{ color: "var(--text-muted,#a89880)", fontSize: "0.93rem",
                          lineHeight: 1.6, margin: 0 }}>
                {c.blurb}
              </p>
              <MActions>
                {i === 0 ? (
                  <MAction as={Link} href={c.href}>Go to the ballot →</MAction>
                ) : (
                  <>
                    <MAction as={Link} href="/contests/concepts">
                      Vote on the ideas →
                    </MAction>
                    <MActionGhost as={Link} href={c.href}>
                      Submit your own →
                    </MActionGhost>
                  </>
                )}
              </MActions>
            </MPanel>
          );
        })}
      </FGrid>

      {contestVideo?.src ? (
        <section style={{ marginTop: 48 }}>
          <MTitle>Watch the challenge</MTitle>
          <ContestVideo
            src={contestVideo.src}
            poster={contestVideo.poster}
            title={contestVideo.title}
          />
          {/* The video's narration describes the earlier "first fifty
              voters" idea. The rules replaced it with a random draw, and
              a visitor who watches the video must not be left believing
              the older version — so the page says which one governs,
              right under the player. */}
          <FBanner $tone="info" style={{ marginTop: 14 }}>
            <strong>The rules are what govern this contest.</strong> The video describes
            an earlier version of the prize draw. The fifty board winners are drawn{" "}
            <strong>completely at random from every eligible entrant</strong> — voting
            early, or voting for the board that wins, does not change your chances.{" "}
            <Link href="/contests/rules" style={{ color: "var(--gold-light,#f0c040)" }}>
              Read the official rules
            </Link>.
          </FBanner>
        </section>
      ) : null}

      <section style={{ marginTop: 48 }}>
        <MTitle>Print it, pin it, pass it on</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", maxWidth: 760, lineHeight: 1.7 }}>
          The poster below carries the whole collection, both contests and the Kickstarter
          date on one sheet. Shops, clubs, libraries and classrooms are welcome to print it.
        </p>
        <FGrid $min="280px" style={{ marginTop: 18, alignItems: "start" }}>
          <a
            href="/downloads/sphere-of-kings-contest-poster.jpg"
            download
            style={{ display: "block", borderRadius: 12, overflow: "hidden",
                     border: "1px solid var(--border,#2a2218)",
                     boxShadow: "0 18px 44px rgba(0,0,0,0.45)" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/downloads/sphere-of-kings-contest-poster.jpg"
              alt="The Ultimate Spherical Game Board Challenge poster: the full Sphere of Kings collection, both contests, and the Kickstarter launch date of 19 January 2027."
              style={{ display: "block", width: "100%", height: "auto" }}
            />
          </a>
          <FCard>
            <h3>Contest poster</h3>
            <p>
              Full colour and print quality, sized for A4 or A3. Click the poster to
              download it, or use the button below.
            </p>
            <p style={{ marginTop: 14 }}>
              <a
                href="/downloads/sphere-of-kings-contest-poster.jpg"
                download
                style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}
              >
                Download the poster
              </a>
            </p>
            <p style={{ fontSize: "0.86rem" }}>
              The poster shows the earlier &ldquo;first fifty voters&rdquo; wording. The{" "}
              <Link href="/contests/rules" style={{ color: "var(--gold-light,#f0c040)" }}>
                official rules
              </Link>{" "}
              are what govern the contest: the fifty winners are drawn at random.
            </p>
          </FCard>
        </FGrid>
      </section>

      <section style={{ marginTop: 48 }}>
        <MTitle>How winners are chosen</MTitle>
        {/* The dates and counts are the part people scan for, so they
            come first as a table rather than being buried mid-paragraph. */}
        <MFacts style={{ marginBottom: 22 }}>
          <div><dt>Free game boards, drawn at random</dt><dd>{BOARD_WINNER_COUNT}</dd></div>
          <div><dt>Inventions designed and 3D printed</dt><dd>{INVENTION_WINNER_COUNT}</dd></div>
          <div><dt>Both contests close</dt><dd>{formatContestDate(closes)}</dd></div>
          <div><dt>Winners selected</dt><dd>{formatContestDate(selection)}</dd></div>
          <div><dt>Cost to enter</dt><dd>Free</dd></div>
        </MFacts>
        <FGrid $min="260px">
          <FCard>
            <h3>{BOARD_WINNER_COUNT} free game boards</h3>
            <p>
              The board with the most verified votes is crowned People&apos;s Choice
              Champion. Separately, <strong>{BOARD_WINNER_COUNT} winners are drawn
              completely at random from every eligible participant</strong> once
              entries close — not the first to vote, and not only those who voted for
              the winning board. Each winner receives one free Sphere of Kings game board.
            </p>
          </FCard>
          <FCard>
            <h3>{INVENTION_WINNER_COUNT} invention winners</h3>
            <p>
              Entries are scored against published criteria — originality, 3D-printing
              feasibility, gameplay, commercial potential, spherical design integration
              and ease of assembly. The {INVENTION_WINNER_COUNT} highest-scoring
              inventions are designed, developed and 3D printed as physical prototypes
              at no development cost to the inventor.
            </p>
          </FCard>
          <FCard>
            <h3>The schedule</h3>
            <p>
              Both contests close the day our Kickstarter campaign ends —{" "}
              <strong>{formatContestDate(closes)}</strong>. Winner selection takes place{" "}
              {SELECTION_DELAY_DAYS} days after that date —{" "}
              <strong>{formatContestDate(selection)}</strong>. Every draw is recorded
              with the exact pool it was drawn from, so the result can be audited.
            </p>
          </FCard>
        </FGrid>
      </section>

      <section style={{ marginTop: 48 }}>
        <MTitle>The boards on the ballot</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", marginBottom: 16 }}>
          Every Sphere of Kings game board is spherical, and every one of them is on
          the ballot — {boards.length} titles in all.
        </p>
        {/* A swipeable gallery of the real boards. This was thirteen
            identical text cards — roughly 1,300px of stacked grey
            rectangles on a phone, with no photograph of a product whose
            whole appeal is that it is a sphere. */}
        <BoardRail linkLabel="See it" />
      </section>

      <section style={{ marginTop: 48 }}>
        <FSectionTitle>Teachers, clubs and youth programmes</FSectionTitle>
        <FCard>
          <p>
            The invention challenge is open to students, and we have put together a letter
            and a printable flyer for anyone who wants to bring it to a classroom, a club
            or a library. A student under 18 needs a parent or guardian&apos;s agreement
            before entering.
          </p>
          <p style={{ marginTop: 12 }}>
            <Link href="/schools" style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
              Read the Student Innovation Challenge →
            </Link>
          </p>
        </FCard>
      </section>

      <section style={{ marginTop: 48 }}>
        <FSectionTitle>Before you enter</FSectionTitle>
        <FCard>
          <p>
            Entry to both contests is free and no purchase is necessary. Eligibility,
            geographic restrictions, age requirements, prize fulfilment and any
            shipping arrangements are governed by the{" "}
            <Link href="/contests/rules" style={{ color: "var(--gold-light,#f0c040)" }}>
              official rules
            </Link>.
          </p>
          <p style={{ marginTop: 12 }}>
            Inventors keep ownership of their original concepts. Submitting an entry
            grants Sphere of Kings permission to evaluate it; any commercial production
            of a winning invention would be arranged under a separate agreement.
          </p>
          <p style={{ marginTop: 12 }}>
            Are you a teacher, school or youth programme? Our Student Innovation
            Challenge materials are being prepared and will be published here.
          </p>
        </FCard>
      </section>

      <p style={{ marginTop: 32, fontSize: 14 }}>
        <Link href="/contests/winners"
              style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
          Winners and the draw record →
        </Link>
      </p>
    </FeaturePage>
  );
}
