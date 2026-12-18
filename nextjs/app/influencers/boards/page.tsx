import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner, FCard, FGrid, FSectionTitle } from "@/components/feature/primitives";
import { MTitle, MSteps, MStep, MStepsWrap } from "@/components/feature/mobile";
import { BoardRail } from "@/components/feature/BoardRail";
import { ballot } from "@/lib/contests/config";
import { PARTNER_AGREEMENT_VERSION } from "@/lib/creator-kingdom/board-programme";

export const metadata: Metadata = {
  alternates: { canonical: "/influencers/boards" },
  title: "Two videos, one game board · Sphere of Kings",
  description:
    "Make two videos about Sphere of Kings and choose a spherical game board as your " +
    "reward. No minimum following. Open to creators everywhere.",
};

export default function BoardProgrammePage() {
  const boards = ballot();
  return (
    <FeaturePage
      eyebrow="Creator partnerships"
      title="Two videos. One game board."
      subtitle={
        <>Make one video about our contests, choose any board you like, and make a second
        video once it reaches you. No minimum following.</>
      }
      narrow
    >
      <FBanner $tone="info">
        <strong>This is a separate track from Creator Kingdom.</strong> Credits, tiers and
        assignments carry on exactly as they are — joining this does not touch a balance,
        and you can be in both.{" "}
        <Link href="/influencers" style={{ color: "var(--gold-light,#f0c040)" }}>
          See Creator Kingdom
        </Link>
      </FBanner>

      <section style={{ marginTop: 36 }}>
        <MTitle>How it works</MTitle>
        {/* A numbered thread rather than six separate cards: on a phone
            the six cards were six identical boxes with no sense that
            they were one sequence in order. */}
        <MStepsWrap>
          <MSteps>
            <MStep>
              <h3>Apply</h3>
              <p>Tell us where you publish and which board you would like. We look at your channel and come back to you. There is no follower minimum.</p>
            </MStep>
            <MStep>
              <h3>Make your first video</h3>
              <p>Introduce the two contests to your audience and send us the link. Any of TikTok, Instagram, Facebook or YouTube.</p>
            </MStep>
            <MStep>
              <h3>We boost it</h3>
              <p>Approved videos receive promotional support from us, with your permission, putting your work in front of people who have not found you yet.</p>
            </MStep>
            <MStep>
              <h3>Your board is made</h3>
              <p>Boards are manufactured and sent after a successful campaign. We will tell you when yours is on its way.</p>
            </MStep>
            <MStep>
              <h3>Make your second video</h3>
              <p>Unbox it, play it, review it. Say what you actually think — a positive review is not a condition of anything.</p>
            </MStep>
            <MStep>
              <h3>We boost that too</h3>
              <p>The second video gets the same promotional support, and you keep the board.</p>
            </MStep>
          </MSteps>
        </MStepsWrap>
      </section>

      <section style={{ marginTop: 36 }}>
        <MTitle>Choose your board</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7, fontSize: "0.98rem",
                     marginBottom: 16 }}>
          Any one of the {boards.length} boards below. You pick on the application form and
          we record it with your partnership.
        </p>
        {/* You are choosing a physical object to be sent to you, so you
            should be able to see it. This was a list of names. */}
        <BoardRail linkLabel="Look closer" />
      </section>

      <section style={{ marginTop: 36 }}>
        <MTitle>What we ask of you</MTitle>
        <FCard>
          <ul style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.75,
                        fontSize: "0.95rem", paddingLeft: 20, margin: 0 }}>
            <li>Both videos are your own work and publicly visible.</li>
            <li>
              <strong style={{ color: "var(--text,#f5f0e8)" }}>
                You disclose that the board was a gift
              </strong>{" "}
              in both videos, clearly enough that a viewer cannot miss it.
            </li>
            <li>Your review is honest. We do not ask for, or expect, a positive one.</li>
            <li>
              You allow us to put advertising spend behind the videos we boost. You can
              decline boosting and keep the partnership.
            </li>
            <li>One board per person.</li>
          </ul>
          <p style={{ marginTop: 14, fontSize: "0.86rem", color: "#8a7c66" }}>
            You accept this as version {PARTNER_AGREEMENT_VERSION} of the partner agreement
            when you apply, and we record which version you accepted and when.
          </p>
        </FCard>
      </section>

      <FBanner $tone="warn" style={{ marginTop: 28 }}>
        <strong>No delivery date is promised.</strong> Boards are manufactured and shipped
        after a successful campaign. If the campaign does not fund, there is no board — and
        we would rather say that here than discover it together later.
      </FBanner>

      <section style={{ marginTop: 32, textAlign: "center" }}>
        <Link href="/influencers/boards/apply" style={{
          display: "inline-block", background: "var(--gold,#c9a227)", color: "#15110a",
          fontFamily: "Cinzel, serif", fontWeight: 700, letterSpacing: "0.08em",
          textTransform: "uppercase", fontSize: "0.82rem", padding: "13px 26px",
          borderRadius: 6, textDecoration: "none",
        }}>
          Apply to the programme
        </Link>
        <p style={{ marginTop: 14, fontSize: "0.86rem" }}>
          <Link href="/influencers/boards/leaderboard"
                style={{ color: "var(--gold-light,#f0c040)" }}>
            See who has got furthest →
          </Link>
        </p>
      </section>
    </FeaturePage>
  );
}
