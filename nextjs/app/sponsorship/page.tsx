import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Wrap } from "@/components/shared";
import SponsorshipPanel from "@/components/sponsorship/SponsorshipPanel";
import { allTiers, KICKSTARTER_LAUNCH_DATE } from "@/lib/sponsorship";
import { getSponsorshipAvailability } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Official Annual Sponsorship · Sphere of Kings",
  description:
    "Become an official Sphere of Kings Game Boards sponsor for $1,500 a year — about $4.11 a day. A 12-month promotional partnership: logo and business listing on our website and sponsor directory, year-round social media and video promotion, and recognition through our December 15, 2026 Kickstarter campaign.",
};

export default async function SponsorshipPage() {
  const availability = await getSponsorshipAvailability();
  const tiers = allTiers();
  return (
    <>
      <Header />
      <main style={{ background: "#0a0a0a" }}>
        <section
          style={{
            padding: "clamp(48px, 7vw, 96px) 0 clamp(32px, 5vw, 64px)",
            borderBottom: "1px solid #1a1510",
            background:
              "radial-gradient(ellipse at top, rgba(201,162,39,0.08), transparent 60%), #0a0a0a",
          }}
        >
          <Wrap>
            <div
              style={{
                maxWidth: 820,
                margin: "0 auto",
                textAlign: "center",
              }}
            >
              <p
                style={{
                  color: "#c9a227",
                  fontFamily: "'Cinzel', serif",
                  fontSize: "0.78rem",
                  letterSpacing: "0.22em",
                  textTransform: "uppercase",
                  margin: "0 0 12px",
                }}
              >
                Official Annual Sponsorship
              </p>
              <h1
                style={{
                  fontFamily: "'Cinzel', Georgia, serif",
                  fontSize: "clamp(2rem, 4.4vw, 3.2rem)",
                  fontWeight: 900,
                  margin: "0 0 18px",
                  background:
                    "linear-gradient(90deg,#c9a227 0%,#f0c040 50%,#c9a227 100%)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                  lineHeight: 1.1,
                }}
              >
                Become an official Sphere&nbsp;of&nbsp;Kings sponsor.
              </h1>
              <p
                style={{
                  fontFamily: "'Inter', sans-serif",
                  color: "#a89880",
                  fontSize: "1.05rem",
                  lineHeight: 1.6,
                  margin: 0,
                }}
              >
                One flat <strong style={{ color: "#f5f0e8" }}>$1,500 a year</strong>{" "}
                — about{" "}
                <strong style={{ color: "#f5f0e8" }}>$4.11 a day</strong>. A
                12-month promotional partnership: your logo, business
                description and link on our website and sponsor directory,
                year-round social media and video promotion, and recognition
                through our Kickstarter launch on{" "}
                <strong style={{ color: "#f5f0e8" }}>
                  {KICKSTARTER_LAUNCH_DATE}
                </strong>
                . Join before launch for{" "}
                <strong style={{ color: "#f5f0e8" }}>
                  Founding Sponsor
                </strong>{" "}
                recognition.
              </p>
            </div>
          </Wrap>
        </section>

        <section
          style={{
            padding: "clamp(48px, 6vw, 80px) 0 clamp(64px, 8vw, 112px)",
          }}
        >
          <Wrap>
            <SponsorshipPanel availability={availability} tiers={tiers} />

            <div
              style={{
                marginTop: 56,
                padding: "32px clamp(24px, 4vw, 40px)",
                background:
                  "linear-gradient(180deg, rgba(201,162,39,0.08), #0e0c09)",
                border: "1.5px solid #c9a227",
                borderRadius: 14,
                display: "flex",
                flexDirection: "column",
                gap: 16,
                alignItems: "center",
                textAlign: "center",
                maxWidth: 820,
                margin: "56px auto 0",
              }}
            >
              <p
                style={{
                  color: "#c9a227",
                  fontFamily: "'Cinzel', serif",
                  fontSize: "0.72rem",
                  letterSpacing: "0.22em",
                  textTransform: "uppercase",
                  margin: 0,
                }}
              >
                Investment Partners · By Application
              </p>
              <h2
                style={{
                  margin: 0,
                  fontFamily: "'Cinzel', Georgia, serif",
                  color: "#f5f0e8",
                  fontSize: "clamp(1.3rem, 2.4vw, 1.75rem)",
                  fontWeight: 800,
                  lineHeight: 1.25,
                }}
              >
                Larger investments. Dividend-eligible. Bigger ROI.
              </h2>
              <p
                style={{
                  margin: 0,
                  color: "#a89880",
                  fontFamily: "'Inter', sans-serif",
                  fontSize: "0.98rem",
                  lineHeight: 1.6,
                  maxWidth: 640,
                }}
              >
                Beyond the $1,500 Annual Sponsorship above, Sphere of Kings
                runs a private track for strategic investors and sponsorship
                partners — equity, revenue-share and naming-rights structures
                with dividend eligibility and bigger-ROI terms, negotiated
                directly with James.
              </p>
              <Link
                href="/sponsorship/investment-partners"
                style={{
                  display: "inline-block",
                  background:
                    "linear-gradient(90deg,#c9a227 0%,#f0c040 50%,#c9a227 100%)",
                  color: "#1a1510",
                  fontFamily: "'Cinzel', serif",
                  fontWeight: 800,
                  fontSize: "0.95rem",
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  padding: "14px 32px",
                  borderRadius: 4,
                  textDecoration: "none",
                  boxShadow: "0 6px 24px rgba(201,162,39,0.25)",
                }}
              >
                Portal for Investment Partners
              </Link>
              <p
                style={{
                  margin: 0,
                  color: "#5a4a38",
                  fontFamily: "'Inter', sans-serif",
                  fontSize: "0.78rem",
                }}
              >
                Apply to receive the Investment Partners deck and schedule a
                direct call.
              </p>
            </div>

            <p
              style={{
                textAlign: "center",
                color: "#5a4a38",
                fontSize: "0.78rem",
                lineHeight: 1.55,
                margin: "48px auto 0",
                maxWidth: 760,
              }}
            >
              All promotional deliverables, schedules, advertising budgets,
              content approvals and placement terms are confirmed in a
              written sponsorship agreement delivered after payment.
              Audience reach, sales and Kickstarter funding results are not
              guaranteed. Paid advertising costs are separate unless
              specifically included in the agreement.
            </p>
          </Wrap>
        </section>
      </main>
      <Footer />
    </>
  );
}
