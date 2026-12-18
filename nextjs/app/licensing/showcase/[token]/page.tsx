import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner, FCard, FGrid, FSectionTitle } from "@/components/feature/primitives";
import { getBrandByShareToken } from "@/lib/db/collections/brand-licensing";
import {
  CONCEPT_FORMATS, CONCEPT_STATUS, category, conceptFormat, isLicensed,
} from "@/lib/licensing/studio";
import IpNotice from "../../IpNotice";

/**
 * A brand's private showcase.
 *
 * Reachable ONLY with the unguessable token an administrator issued,
 * and only while that share is enabled. This is the one page in the
 * portal where a rights holder's name appears, which is exactly the
 * arrangement Q7 settles: the people who see a brand's name are the
 * people it was sent to.
 *
 * It is not indexed, not linked from anywhere, and not listed.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Private licensing showcase · Sphere of Kings",
  robots: { index: false, follow: false, nocache: true },
};

export default async function ShowcasePage({
  params,
}: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  let brand: Awaited<ReturnType<typeof getBrandByShareToken>> = null;
  try {
    brand = await getBrandByShareToken(token);
  } catch {
    brand = null;
  }
  // A wrong token and a revoked one look identical from out here.
  if (!brand) notFound();

  const cat = category(brand.categoryId);
  const shown = CONCEPT_FORMATS.map((f) => ({
    format: f,
    concept: brand.concepts.find((c) => c.formatId === f.id) ?? null,
  }));
  const designed = shown.filter((s) => s.concept).length;

  return (
    <FeaturePage
      eyebrow="Private showcase · prepared for you"
      title={brand.name}
      subtitle={
        <>What {brand.name} could become on a sphere. {designed} of{" "}
        {CONCEPT_FORMATS.length} concepts drawn so far.</>
      }
    >
      <FBanner $tone="warn" style={{ marginBottom: 26 }}>
        <strong>This page is private and unlisted.</strong> It exists at a link we sent you
        and nowhere else — it is not on our website, not in our directory and not indexed by
        search engines. Nothing on it is for sale, and nothing here is presented as licensed
        by you unless it says so explicitly.
      </FBanner>

      {cat ? (
        <p style={{ color: "var(--text-muted,#a89880)", fontSize: "0.9rem",
                     marginBottom: 24 }}>
          Prepared as a {cat.name.toLowerCase()} partnership.
        </p>
      ) : null}

      <section>
        <FSectionTitle>The concepts</FSectionTitle>
        <FGrid $min="250px">
          {shown.map(({ format, concept }) => {
            const st = concept ? CONCEPT_STATUS[concept.status] : null;
            return (
              <FCard key={format.id}>
                <h3 style={{ color: format.accent }}>
                  {String(format.number).padStart(2, "0")} · {format.name}
                </h3>
                <p>{format.summary}</p>
                <p style={{ marginTop: 10, fontSize: 13,
                             color: "var(--text,#f5f0e8)" }}>
                  {format.howBrandingWorks}
                </p>
                <p style={{
                  marginTop: 12,
                  fontFamily: '"Cinzel", Georgia, serif',
                  fontSize: "0.68rem",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: concept && isLicensed(concept.status) ? "#4fb07d" : "#8a7c66",
                }}>
                  {st ? st.label : "Not yet drawn"}
                </p>
                <p style={{ marginTop: 6, fontSize: 12,
                             color: "var(--text-muted,#8a7c66)" }}>
                  {st ? st.meaning
                      : "We have not designed this one for you yet. Say the word and we will."}
                </p>
              </FCard>
            );
          })}
        </FGrid>
      </section>

      <section style={{ marginTop: 36 }}>
        <FSectionTitle>What happens next</FSectionTitle>
        <FCard>
          <p>
            Tell us which of these interest you and which do not. We will redraw, drop or
            add — including an eleventh concept if none of these is quite it.
          </p>
          <p style={{ marginTop: 12 }}>
            Nothing is manufactured, sold or shown publicly without a signed agreement with
            you. Until then every concept above stays exactly where it is: on this page,
            behind this link.
          </p>
        </FCard>
      </section>

      <IpNotice />
    </FeaturePage>
  );
}
