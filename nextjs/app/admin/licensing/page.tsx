import {
  ensureBrandLicensingIndexes, listBrandsPaged, listInquiries, countBrandsByStage,
  interestTallies, licensingAnalytics, countBrands, countPublicBrands,
  type LicensingAnalytics, type LicensingBrand,
} from "@/lib/db/collections/brand-licensing";
import { BRAND_DECISION } from "@/lib/licensing/brand-portal";
import {
  CATEGORIES, CONCEPT_FORMATS, CONCEPT_STATUS, CONCEPT_STATUSES, PIPELINE,
} from "@/lib/licensing/studio";
import LicensingAdmin from "./LicensingAdmin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Licensing pipeline · Admin" };

const PER_PAGE = 50;

export default async function AdminLicensingPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const q = (sp.q ?? "").slice(0, 80);

  let brands: LicensingBrand[] = [];
  let totalBrands = 0;      // matching the current search
  let catalogueTotal = 0;   // every brand, search ignored
  let publicBrands = 0;
  let inquiries: Awaited<ReturnType<typeof listInquiries>> = [];
  let byStage: Record<string, number> = {};
  let tallies: Record<string, number> = {};
  let analytics: LicensingAnalytics | null = null;
  let offline = false;

  try {
    await ensureBrandLicensingIndexes();
    // Paged, not listBrands(): that caps at 300 and would silently
    // truncate a catalogue heading for a thousand brands.
    const [paged, inq, stages, tal, ana, all, pub] = await Promise.all([
      listBrandsPaged({ skip: (page - 1) * PER_PAGE, limit: PER_PAGE, q }),
      listInquiries(), countBrandsByStage(), interestTallies(),
      licensingAnalytics(), countBrands(), countPublicBrands(),
    ]);
    brands = paged.brands;
    totalBrands = paged.total;
    inquiries = inq; byStage = stages; tallies = tal; analytics = ana;
    publicBrands = pub;
    // Both totals are shown, so a filtered view can never be mistaken
    // for the size of the whole catalogue.
    catalogueTotal = all;
  } catch {
    offline = true;
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "";

  return (
    <LicensingAdmin
      offline={offline}
      origin={origin}
      brands={brands}
      page={page}
      perPage={PER_PAGE}
      totalBrands={totalBrands}
      catalogueTotal={catalogueTotal}
      publicBrands={publicBrands}
      query={q}
      inquiries={inquiries}
      byStage={byStage}
      tallies={tallies}
      categories={CATEGORIES}
      formats={CONCEPT_FORMATS.map((f) => ({ id: f.id, name: f.name, number: f.number }))}
      statuses={CONCEPT_STATUSES.map((s) => ({
        id: s, label: CONCEPT_STATUS[s].label, meaning: CONCEPT_STATUS[s].meaning,
      }))}
      pipeline={PIPELINE}
      analytics={analytics}
      decisions={Object.entries(BRAND_DECISION).map(([id, d]) => ({
        id, label: d.label,
      }))}
    />
  );
}
