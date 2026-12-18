import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner } from "@/components/feature/primitives";
import Board from "./BoardClient";

export const metadata: Metadata = {
  title: "Play MindSphere Quest · Sphere of Kings",
  description:
    "Memory matching in 360°. Lift a cover, remember where the symbol was, and find its partner anywhere on the sphere. Solo or up to four players, no account needed.",
};

export default function PlayMindSphereQuestPage() {
  return (
    <FeaturePage
      eyebrow="Digital preview"
      title="MindSphere Quest"
      subtitle="Every socket on the sphere hides a symbol under a stacked cover. Lift two: a match is yours and you go again, a miss covers back up and the turn passes. The sphere only shows half its sockets at once, so a symbol has to be remembered as a place on a globe."
    >
      <FBanner $tone="info" style={{ marginBottom: 18 }}>
        <strong>Preview.</strong> The rules for this title are drafted and not yet signed off —
        the repeat turn on a match, the four-second peek, the symbol artwork and the board sizes
        are all engineering&rsquo;s proposals, listed in{" "}
        <Link href="/how-to-play#mindsphere-quest" style={{ color: "var(--gold-light,#f0c040)" }}>
          how to play
        </Link>
        . Nothing here is ranked or tournament-eligible until they are.
      </FBanner>
      <Board />
    </FeaturePage>
  );
}
