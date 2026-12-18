import { redirect } from "next/navigation";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBtnGoldLink } from "@/components/feature/primitives";
import { currentPlayer } from "@/lib/auth/player-session";
import {
  ensureBoardPartnershipIndexes, getPartnershipByPlayer,
} from "@/lib/db/collections/board-partnerships";
import PartnerDashboard from "./PartnerDashboard";

export const metadata = { title: "Your partnership · Sphere of Kings" };
export const dynamic = "force-dynamic";

export default async function PartnerDashboardPage() {
  const me = await currentPlayer();
  if (!me) redirect("/signin?next=/influencers/boards/dashboard");

  await ensureBoardPartnershipIndexes();
  const p = await getPartnershipByPlayer(me.id);

  if (!p) {
    return (
      <FeaturePage
        compact
        eyebrow="Creator partnerships"
        title="You are not in the programme yet"
        subtitle="Two videos, one board of your choice. No follower minimum."
      >
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7, marginBottom: 20 }}>
          If you are looking for Creator Kingdom credits instead, they are{" "}
          <Link href="/influencers" style={{ color: "var(--gold-light,#f0c040)" }}>
            over here
          </Link>{" "}
          and unaffected by this programme.
        </p>
        <FBtnGoldLink href="/influencers/boards">Read how it works</FBtnGoldLink>
      </FeaturePage>
    );
  }

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sphereofkings.com";

  return (
    <FeaturePage
      compact
      eyebrow="Creator partnerships"
      title={`Your partnership, ${p.displayName}`}
      subtitle="Two videos, one board. Here is where you are."
    >
      <PartnerDashboard
        partnership={{
          stage: p.stage,
          boardName: p.boardName,
          platform: p.platform,
          profileUrl: p.profileUrl,
          referralCode: p.referralCode,
          referralClicks: p.referralClicks,
          agreementVersion: p.agreement.version,
          agreementAcceptedAt: p.agreement.acceptedAt,
          rejectionReason: p.rejectionReason,
          fulfilment: p.fulfilment
            ? {
                recordedAt: p.fulfilment.recordedAt,
                carrier: p.fulfilment.carrier,
                tracking: p.fulfilment.tracking,
              }
            : undefined,
          videos: p.videos.map((v) => ({
            n: v.n, normalizedUrl: v.normalizedUrl, platform: v.platform,
            submittedAt: v.submittedAt, approved: v.approved,
            reviewNote: v.reviewNote, boostStartedAt: v.boostStartedAt,
          })),
        }}
        siteUrl={site}
      />
    </FeaturePage>
  );
}
