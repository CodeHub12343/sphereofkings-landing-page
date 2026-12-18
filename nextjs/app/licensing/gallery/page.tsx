import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FChip } from "@/components/feature/primitives";
import { MMosaic, MCount, MTitle } from "@/components/feature/mobile";
import IpNotice from "../IpNotice";
import InterestButton from "../InterestButton";
import { CONCEPT_FORMATS, INTEREST_DISCLAIMER } from "@/lib/licensing/studio";

export const metadata: Metadata = {
  alternates: { canonical: "/licensing/gallery" },
  title: "Concept gallery · Sphere of Kings Licensing Studio",
  description:
    "The ten concept formats every Sphere of Kings brand showcase is built " +
    "from. Concept designs for licensing discussion, not products for sale.",
};

/**
 * The concept gallery.
 *
 * One of the three addresses the supplied blueprint names that had no
 * page: /licensing/gallery. It was reachable only as ten separate
 * /licensing/formats/[id] pages, so anyone following the blueprint's
 * own URL hit a 404.
 */
export default function GalleryPage() {
  return (
    <FeaturePage
      eyebrow="Licensing Studio · Concept gallery"
      title="The ten formats"
      subtitle={
        <>Every brand showcase is built from these ten. Tell us which you would
        most like to see a brand take on.</>
      }
      centered
    >
      <IpNotice />

      <MCount>{CONCEPT_FORMATS.length} formats</MCount>
      <MMosaic $lead={false}>
        {CONCEPT_FORMATS.map((f) => (
          <article key={f.id} style={{
            background: "var(--bg3,#111009)", border: "1px solid var(--border,#2a2218)",
            borderRadius: 14, padding: "14px 15px 16px",
            display: "flex", flexDirection: "column", gap: 8,
          }}>
            <FChip $tone="gold">{String(f.number).padStart(2, "0")}</FChip>
            <h2 style={{
              margin: 0, fontFamily: '"Cinzel", Georgia, serif', fontSize: "0.95rem",
              color: "var(--text,#f5f0e8)",
            }}>{f.name}</h2>
            <p style={{
              margin: 0, color: "var(--text-muted,#a89880)", fontSize: "0.84rem",
              lineHeight: 1.5, flex: 1,
            }}>{f.blurb}</p>
            <InterestButton kind="format" id={f.id} label={f.name} compact />
            <Link href={`/licensing/formats/${f.id}`} style={{
              color: "var(--gold-light,#f0c040)", fontSize: "0.78rem",
              fontWeight: 600, textDecoration: "none",
            }}>More on this format →</Link>
          </article>
        ))}
      </MMosaic>

      <p style={{
        color: "#8a7c66", fontSize: "0.82rem", lineHeight: 1.6,
        maxWidth: "52ch", margin: "18px auto 0",
      }}>{INTEREST_DISCLAIMER}</p>

      <section style={{ marginTop: 40 }}>
        <MTitle>Concepts drawn for a brand</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7, fontSize: "0.96rem" }}>
          Where we have drawn these formats for a named rights holder and
          published them, they appear in the{" "}
          <Link href="/licensing/brands" style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
            brand showcases
          </Link>
          , where you can vote on each concept individually.
        </p>
      </section>
    </FeaturePage>
  );
}
