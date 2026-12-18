import type { Metadata } from "next";
import Link from "next/link";
import { currentBrand } from "@/lib/licensing/session";
import { CONCEPT_FORMATS, CONCEPT_STATUS } from "@/lib/licensing/studio";
import {
  BRAND_DECISION, TERMS_DISCLAIMER, dashboardHeadline, hasTerms, termsAreExecuted,
} from "@/lib/licensing/brand-portal";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner } from "@/components/feature/primitives";
import IpNotice from "../IpNotice";
import BrandDashboard from "./BrandDashboard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Your licensing dashboard · Sphere of Kings",
  robots: { index: false, follow: false, nocache: true },
};

export default async function BrandDashboardPage() {
  const brand = await currentBrand();

  if (!brand) {
    return (
      <FeaturePage
        compact
        eyebrow="Licensing Studio"
        title="This dashboard needs your link"
        subtitle="Open the private link we sent you and you will land here signed in."
      >
        <FBanner $tone="warn">
          If your link has stopped working, it was either reissued or switched off.{" "}
          <Link href="/licensing/apply" style={{ color: "var(--gold-light,#f0c040)" }}>
            Write to us
          </Link>{" "}
          and we will send a new one.
        </FBanner>
        <IpNotice compact />
      </FeaturePage>
    );
  }

  const concepts = CONCEPT_FORMATS.map((f) => {
    const c = brand.concepts.find((x) => x.formatId === f.id);
    return {
      formatId: f.id,
      number: f.number,
      name: f.name,
      summary: f.summary,
      howBrandingWorks: f.howBrandingWorks,
      accent: f.accent,
      drawn: !!c,
      // Our licensing status, in their words.
      statusLabel: c ? CONCEPT_STATUS[c.status].label : null,
      statusMeaning: c ? CONCEPT_STATUS[c.status].meaning : null,
      // Their own decision.
      decision: c?.decision ?? "undecided",
      decisionLabel: BRAND_DECISION[c?.decision ?? "undecided"].label,
      feedback: c?.feedback ?? "",
    };
  });

  const drawn = concepts.filter((c) => c.drawn);

  return (
    <FeaturePage
      eyebrow="Private dashboard"
      title={brand.name}
      subtitle={dashboardHeadline(
        drawn.map((c) => ({ formatId: c.formatId, decision: c.decision as never })),
        CONCEPT_FORMATS.length,
      )}
    >
      <BrandDashboard
        brandName={brand.name}
        concepts={concepts}
        decisions={Object.entries(BRAND_DECISION).map(([id, d]) => ({
          id, label: d.label, meaning: d.meaning,
        }))}
        terms={brand.terms ?? null}
        hasTerms={hasTerms(brand.terms)}
        executed={termsAreExecuted(brand.terms)}
        termsDisclaimer={TERMS_DISCLAIMER}
        assets={(brand.assets ?? []).map((a) => ({
          id: a.id, filename: a.filename, bytes: a.bytes, uploadedISO: a.uploadedISO,
        }))}
        messages={(brand.messages ?? []).map((m) => ({
          id: m.id, from: m.from, by: m.by, body: m.body, at: m.at,
        }))}
      />
      <IpNotice />
    </FeaturePage>
  );
}
