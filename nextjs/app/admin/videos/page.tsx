import {
  campaignStatus, campaignProgress, CAMPAIGN_SIZE,
  PURPOSE_LABEL, WINDOW_LABEL, type CampaignWindow,
} from "@/lib/video-campaign";
import CampaignBoard from "./CampaignBoard";

export const dynamic = "force-static";
export const metadata = { title: "Video campaign · Admin" };

export default function AdminVideoCampaignPage() {
  const rows = campaignStatus();
  const progress = campaignProgress();

  const order: CampaignWindow[] = ["pre-launch", "launch-week", "during", "closing"];
  const groups = order.map((w) => ({
    window: w,
    label: WINDOW_LABEL[w],
    slots: rows.filter((r) => r.window === w).map((r) => ({
      order: r.order,
      title: r.title,
      purpose: PURPOSE_LABEL[r.purpose],
      audience: r.audience,
      callToAction: r.callToAction,
      needs: r.needs,
      videoId: r.videoId ?? null,
      published: r.published,
      listedNotPlayable: r.listedNotPlayable,
    })),
  }));

  return <CampaignBoard groups={groups} progress={progress} size={CAMPAIGN_SIZE} />;
}
