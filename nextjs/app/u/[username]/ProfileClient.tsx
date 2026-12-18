"use client";

import dynamic from "next/dynamic";

export const ChallengeButton = dynamic(() => import("@/components/game/ChallengeButton"), { ssr: false });
export const ReportButton = dynamic(() => import("@/components/ReportButton"), { ssr: false });
// child-safety.md §7 — every profile carries both.
export const BlockButton = dynamic(() => import("@/components/BlockButton"), { ssr: false });
