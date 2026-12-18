import type { Metadata } from "next";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner } from "@/components/feature/primitives";
import { CATEGORIES } from "@/lib/licensing/studio";
import IpNotice from "../IpNotice";
import InquiryForm from "./InquiryForm";

export const metadata: Metadata = {
  alternates: { canonical: "/licensing/apply" },
  title: "Start a licensing conversation · Sphere of Kings",
  description:
    "If you hold the rights to a brand, character, team or catalogue, tell us what you " +
    "would like to see made on a sphere.",
};

export default function LicensingApplyPage() {
  return (
    <FeaturePage
      compact
      eyebrow="Licensing & Innovation Studio"
      title="Bring your brand to life"
      subtitle="Tell us what you hold the rights to and what you would like to see made."
    >
      <FBanner $tone="info" style={{ marginBottom: 24 }}>
        <strong>This goes to a person, not a database you can see.</strong> What you write
        here is private. We do not publish the brands we are talking to.
      </FBanner>

      <InquiryForm categories={CATEGORIES.map((c) => ({ id: c.id, name: c.name }))} />

      <IpNotice compact />
    </FeaturePage>
  );
}
