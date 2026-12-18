import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { MTitle } from "@/components/feature/mobile";
import IpNotice from "../IpNotice";
import { CONCEPT_STATUS, CONCEPT_STATUSES, CONCEPTS_PER_BRAND } from "@/lib/licensing/studio";

export const metadata: Metadata = {
  alternates: { canonical: "/licensing/faq" },
  title: "Licensing questions · Sphere of Kings Licensing Studio",
  description:
    "What the Sphere of Kings Licensing Studio is, what a published concept " +
    "does and does not mean, and how a rights holder can have one changed " +
    "or taken down.",
};

/**
 * The licensing FAQ — the blueprint's third missing address.
 *
 * Deliberately plain about the awkward parts. A rights holder who
 * finds their name here should be able to establish, in one read, that
 * nothing is being sold, that no endorsement is implied, and exactly
 * how to have it removed.
 */
const QA: { q: string; a: React.ReactNode }[] = [
  {
    q: "Is anything here for sale?",
    a: <>No. Nothing in the Licensing Studio is offered for sale, at any status,
       including the ones marked licensed. These are design studies and
       licensing proposals. Our products for sale are on{" "}
       <Link href="/shop" style={{ color: "var(--gold-light,#f0c040)" }}>the shop</Link>.</>,
  },
  {
    q: "Does a concept here mean the brand is working with you?",
    a: <>Not unless the concept says so. Each one carries its status publicly,
       and only “under development”, “officially licensed” and “production
       approved” mean a rights holder has authorised anything in writing.
       Everything else is our own unsolicited design study and implies no
       endorsement, sponsorship or affiliation.</>,
  },
  {
    q: "What does the voting do?",
    a: <>It tells us which concepts people would like to see made. It is not an
       approval and it commits no rights holder to anything. A concept with
       many votes is a concept we would raise in a conversation — nothing
       more. One vote per visitor per concept.</>,
  },
  {
    q: "I represent a brand shown here. How do I have it changed or removed?",
    a: <>Write to us through{" "}
       <Link href="/licensing/apply" style={{ color: "var(--gold-light,#f0c040)" }}>
         the contact form
       </Link>{" "}
       and say what you would like changed. We will act on it. You do not need
       to explain yourself or send anything formal first.</>,
  },
  {
    q: "How many concepts does a brand get?",
    a: <>Up to {CONCEPTS_PER_BRAND} — one per format in the{" "}
       <Link href="/licensing/gallery" style={{ color: "var(--gold-light,#f0c040)" }}>
         concept gallery
       </Link>. A showcase may have fewer while the drawings are in progress.</>,
  },
  {
    q: "Can I buy a prototype of one of these?",
    a: <>No. Prototypes are not sold, and an unlicensed concept cannot be
       manufactured or sold at all. Where a licence is executed, any product
       that results would be sold through the ordinary shop, on its own terms.</>,
  },
];

export default function LicensingFaqPage() {
  return (
    <FeaturePage
      eyebrow="Licensing Studio"
      title="Questions about the Licensing Studio"
      subtitle={<>What a published concept does and does not mean.</>}
      centered
      narrow
    >
      <IpNotice />

      {QA.map(({ q, a }) => (
        <section key={q} style={{ marginBottom: 24 }}>
          <MTitle>{q}</MTitle>
          <p style={{
            color: "var(--text-muted,#a89880)", lineHeight: 1.7, fontSize: "0.96rem",
            margin: 0,
          }}>{a}</p>
        </section>
      ))}

      <section style={{ marginTop: 34 }}>
        <MTitle>What each status means</MTitle>
        <dl style={{ margin: 0 }}>
          {CONCEPT_STATUSES.map((s) => (
            <div key={s} style={{ marginBottom: 12 }}>
              <dt style={{
                fontFamily: '"Cinzel", Georgia, serif', fontSize: "0.88rem",
                color: CONCEPT_STATUS[s].licensed
                  ? "var(--gold-light,#f0c040)" : "var(--text,#f5f0e8)",
              }}>{CONCEPT_STATUS[s].label}</dt>
              <dd style={{
                margin: "3px 0 0", color: "var(--text-muted,#a89880)",
                fontSize: "0.88rem", lineHeight: 1.6,
              }}>
                {CONCEPT_STATUS[s].meaning}{" "}
                <em style={{ color: "#8a7c66" }}>Not for sale.</em>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </FeaturePage>
  );
}
