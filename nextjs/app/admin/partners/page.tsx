import {
  countByStage, ensureBoardPartnershipIndexes, listPartnerships,
} from "@/lib/db/collections/board-partnerships";
import { STAGE_ORDER, STAGE_LABEL, TERMINAL_STAGES } from "@/lib/creator-kingdom/board-programme";
import PartnerAdmin, { type PartnerRow } from "./PartnerAdmin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Creator partners · Admin" };

export default async function AdminPartnersPage() {
  await ensureBoardPartnershipIndexes().catch(() => {});

  const [all, counts] = await Promise.all([
    listPartnerships(undefined, 300).catch(() => []),
    countByStage().catch(() => ({} as Record<string, number>)),
  ]);

  const rows: PartnerRow[] = all.map((p) => ({
    id: p.id,
    displayName: p.displayName,
    email: p.email,
    platform: p.platform,
    profileUrl: p.profileUrl,
    followers: p.followers,
    boardName: p.boardName,
    stage: p.stage,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    referralCode: p.referralCode,
    referralClicks: p.referralClicks,
    agreementVersion: p.agreement.version,
    agreementAcceptedAt: p.agreement.acceptedAt,
    adminNotes: p.adminNotes ?? "",
    rejectionReason: p.rejectionReason,
    fulfilment: p.fulfilment
      ? { recordedAt: p.fulfilment.recordedAt, recordedBy: p.fulfilment.recordedBy,
          carrier: p.fulfilment.carrier, tracking: p.fulfilment.tracking }
      : undefined,
    videos: p.videos.map((v) => ({
      n: v.n, normalizedUrl: v.normalizedUrl, platform: v.platform,
      submittedAt: v.submittedAt, approved: v.approved,
      reviewNote: v.reviewNote, boostStartedAt: v.boostStartedAt,
    })),
    historyCount: p.history.length,
  }));

  const summary = [...STAGE_ORDER, ...TERMINAL_STAGES]
    .map((s) => ({ stage: s, label: STAGE_LABEL[s], n: counts[s] ?? 0 }))
    .filter((s) => s.n > 0);

  return <PartnerAdmin rows={rows} summary={summary} total={rows.length} />;
}
