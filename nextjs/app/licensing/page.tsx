import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner, FCard, FGrid, FSectionTitle } from "@/components/feature/primitives";
import {
  MTitle, MMosaic, MCount, MTile, MTileBody, MTileLink,
} from "@/components/feature/mobile";
import {
  CATEGORIES, CONCEPT_FORMATS, CONCEPTS_PER_BRAND, CONCEPT_STATUS, CONCEPT_STATUSES,
} from "@/lib/licensing/studio";
import IpNotice from "./IpNotice";

export const metadata: Metadata = {
  alternates: { canonical: "/licensing" },
  title: "Licensing & Innovation Studio · Sphere of Kings",
  description:
    "Your brand, as an object people want to own. Ten spherical product formats open to " +
    "licensing partners. Concept showcase only — nothing here is for sale.",
};

export default function LicensingHome() {
  return (
    <FeaturePage
      eyebrow="Licensing & Innovation Studio"
      title="Your brand, in another dimension"
      subtitle={
        <>We turn identities into spherical games, puzzles and collectible objects.
        Ten formats, one shape nobody else is making.</>
      }
      centered
    >
      <FBanner $tone="info" style={{ marginBottom: 30 }}>
        <strong>A concept showcase, not a shop.</strong> Everything here is our own design
        work, shown to start conversations with rights holders. Nothing on this page is for
        sale, and nothing here is presented as licensed by anyone.
      </FBanner>

      {/* --------------------------- formats --------------------------- */}
      <section style={{ marginTop: 10 }}>
        <MTitle>The {CONCEPTS_PER_BRAND} formats</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7,
                     fontSize: "0.98rem", marginBottom: 18 }}>
          Every licensing partner starts from the same ten. They are ours — engineered,
          printable and ready — so a conversation begins with a shape, not a brief.
        </p>
        {/* A swipeable set of ten. Stacked, they were ten more identical
            boxes; here the numeral does the work and each format keeps
            its own colour. */}
        <MCount>All {CONCEPT_FORMATS.length}, in order</MCount>
        <MMosaic>
          {CONCEPT_FORMATS.map((f) => (
            <MTile key={f.id} $accent={f.accent}>
              <MTileBody style={{ paddingTop: 18 }}>
                <span style={{ fontFamily: "Cinzel, Georgia, serif", fontWeight: 900,
                               fontSize: "2.1rem", lineHeight: 1, color: f.accent,
                               fontVariantNumeric: "tabular-nums", display: "block",
                               marginBottom: 4 }}>
                  {String(f.number).padStart(2, "0")}
                </span>
                <h3>{f.name}</h3>
                <p>{f.summary}</p>
                <MTileLink href={`/licensing/formats/${f.id}`}>
                  How branding works →
                </MTileLink>
              </MTileBody>
            </MTile>
          ))}
        </MMosaic>
      </section>

      {/* -------------------------- categories ------------------------- */}
      <section style={{ marginTop: 44 }}>
        <MTitle>Who we are open to</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7,
                     fontSize: "0.98rem", marginBottom: 18 }}>
          Described by kind rather than by name. We do not publish the rights holders we
          are approaching — that conversation is theirs to have first.
        </p>
        <FGrid $min="210px">
          {CATEGORIES.slice(0, 6).map((c) => (
            <FCard key={c.id}>
              <h3>{c.name}</h3>
              <p>{c.blurb}</p>
            </FCard>
          ))}
        </FGrid>
        <p style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
          <Link href="/licensing/brands"
                style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
            Brand concept showcases — vote for the ones you want made →
          </Link>
          <Link href="/licensing/gallery"
                style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
            The ten concept formats →
          </Link>
          <Link href="/licensing/directory"
                style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
            See all {CATEGORIES.length} categories and tell us what you would like →
          </Link>
          <Link href="/licensing/faq"
                style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
            Questions about the Licensing Studio →
          </Link>
        </p>
      </section>

      {/* --------------------------- statuses -------------------------- */}
      <section style={{ marginTop: 44 }}>
        <MTitle>Every concept says where it stands</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7,
                     fontSize: "0.98rem", marginBottom: 18 }}>
          You should never have to guess whether something is licensed. Each concept we
          show carries one of these, and none of them means it is for sale.
        </p>
        <FGrid $min="230px">
          {CONCEPT_STATUSES.map((s) => (
            <FCard key={s}>
              <h3>{CONCEPT_STATUS[s].label}</h3>
              <p>{CONCEPT_STATUS[s].meaning}</p>
            </FCard>
          ))}
        </FGrid>
      </section>

      {/* ----------------------------- CTA ----------------------------- */}
      <section style={{ marginTop: 44 }}>
        <MTitle>If you hold the rights to something</MTitle>
        <FCard>
          <p>
            Tell us what you would like to see made and we will design it — ten concepts,
            specific to you, shown to you privately before anyone else sees them.
          </p>
          <p style={{ marginTop: 12 }}>
            <Link href="/licensing/apply"
                  style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
              Start a licensing conversation →
            </Link>
          </p>
        </FCard>
      </section>

      <IpNotice />
    </FeaturePage>
  );
}
