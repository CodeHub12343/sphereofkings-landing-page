import type { Metadata } from "next";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner } from "@/components/feature/primitives";
import { CATEGORIES, CONCEPT_FORMATS } from "@/lib/licensing/studio";
import { ensureBrandLicensingIndexes, interestTallies } from "@/lib/db/collections/brand-licensing";
import IpNotice from "../IpNotice";
import DirectoryClient from "./DirectoryClient";

export const metadata: Metadata = {
  alternates: { canonical: "/licensing/directory" },
  title: "Licensing directory · Sphere of Kings",
  description:
    "Search the industries we are open to, and tell us which spherical formats you would " +
    "like to see made. Concept showcase only.",
};
export const dynamic = "force-dynamic";

export default async function DirectoryPage() {
  // Public counts of expressed interest. If the database is away the
  // page still renders — with no numbers, never invented ones.
  let tallies: Record<string, number> = {};
  try {
    await ensureBrandLicensingIndexes();
    tallies = await interestTallies();
  } catch {
    tallies = {};
  }

  return (
    <FeaturePage
      eyebrow="Licensing & Innovation Studio"
      title="What would you like to see made?"
      subtitle={
        <>Search the industries we are open to and the formats we build. Tell us what you
        want and we will know where to spend our design time.</>
      }
    >
      <FBanner $tone="info" style={{ marginBottom: 26 }}>
        <strong>No brands are listed here, by design.</strong> We do not publish the rights
        holders we are approaching — a company should hear from us before it reads about
        itself on a website.
      </FBanner>

      <DirectoryClient
        categories={CATEGORIES}
        formats={CONCEPT_FORMATS.map((f) => ({
          id: f.id, name: f.name, summary: f.summary, accent: f.accent, number: f.number,
        }))}
        tallies={tallies}
      />

      <IpNotice />
    </FeaturePage>
  );
}
