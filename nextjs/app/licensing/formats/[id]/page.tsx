import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner, FCard, FGrid, FSectionTitle } from "@/components/feature/primitives";
import {
  CONCEPT_FORMATS, CONCEPT_STATUS, conceptFormat,
} from "@/lib/licensing/studio";
import IpNotice from "../../IpNotice";
import InterestButton from "../../InterestButton";

export function generateStaticParams() {
  return CONCEPT_FORMATS.map((f) => ({ id: f.id }));
}

export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> },
): Promise<Metadata> {
  const { id } = await params;
  const f = conceptFormat(id);
  return {
    title: f ? `${f.name} · Licensing · Sphere of Kings` : "Licensing · Sphere of Kings",
    description: f?.summary,
    // Self-referencing, and only for a format that exists: a canonical
    // on an unknown id would advertise a URL that 404s.
    ...(f ? { alternates: { canonical: `/licensing/formats/${f.id}` } } : {}),
  };
}

export default async function FormatPage({
  params,
}: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = conceptFormat(id);
  if (!f) notFound();

  const others = CONCEPT_FORMATS.filter((x) => x.id !== f.id).slice(0, 4);

  return (
    <FeaturePage
      eyebrow={`Format ${String(f.number).padStart(2, "0")} · Licensing Studio`}
      title={f.name}
      subtitle={f.summary}
      narrow
    >
      <FBanner $tone="info">
        <strong>{CONCEPT_STATUS["concept-only"].label}.</strong>{" "}
        {CONCEPT_STATUS["concept-only"].meaning}
      </FBanner>

      <section style={{ marginTop: 32 }}>
        <FSectionTitle>How a brand becomes this</FSectionTitle>
        <FCard>
          <p>{f.howBrandingWorks}</p>
          <p style={{ marginTop: 12 }}>
            <strong style={{ color: "var(--text,#f5f0e8)" }}>Suits:</strong> {f.suits}
          </p>
        </FCard>
      </section>

      <section style={{ marginTop: 32 }}>
        <FSectionTitle>Would you like to see this made?</FSectionTitle>
        <InterestButton kind="format" id={f.id} label={f.name} />
      </section>

      <section style={{ marginTop: 32 }}>
        <FSectionTitle>The other formats</FSectionTitle>
        <FGrid $min="200px">
          {others.map((o) => (
            <FCard key={o.id}>
              <h3 style={{ color: o.accent }}>{o.name}</h3>
              <p>{o.summary}</p>
              <p style={{ marginTop: 10, fontSize: 13 }}>
                <Link href={`/licensing/formats/${o.id}`}
                      style={{ color: "var(--gold-light,#f0c040)" }}>
                  Look at it →
                </Link>
              </p>
            </FCard>
          ))}
        </FGrid>
        <p style={{ marginTop: 16 }}>
          <Link href="/licensing" style={{ color: "var(--gold-light,#f0c040)" }}>
            ← All ten formats
          </Link>
        </p>
      </section>

      <IpNotice />
    </FeaturePage>
  );
}
