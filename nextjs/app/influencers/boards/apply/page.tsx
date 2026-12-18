import { redirect } from "next/navigation";
import FeaturePage from "@/components/feature/FeaturePage";
import { currentPlayer } from "@/lib/auth/player-session";
import { ballot } from "@/lib/contests/config";
import {
  ensureBoardPartnershipIndexes, getPartnershipByPlayer,
} from "@/lib/db/collections/board-partnerships";
import PartnerApplyForm from "./PartnerApplyForm";

export const metadata = { title: "Apply · Two videos, one board · Sphere of Kings" };
export const dynamic = "force-dynamic";

export default async function PartnerApplyPage() {
  const me = await currentPlayer();
  if (!me) redirect("/signin?next=/influencers/boards/apply");

  await ensureBoardPartnershipIndexes();
  if (await getPartnershipByPlayer(me.id)) redirect("/influencers/boards/dashboard");

  return (
    <FeaturePage
      compact
      eyebrow="Creator partnerships"
      title="Apply to the programme"
      subtitle="Two videos, one board of your choice. No follower minimum."
    >
      <PartnerApplyForm
        boards={ballot().map((b) => ({ id: b.boardId, name: b.name, tagline: b.tagline }))}
      />
    </FeaturePage>
  );
}
