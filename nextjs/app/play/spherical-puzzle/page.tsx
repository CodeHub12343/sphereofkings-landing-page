import type { Metadata } from "next";
import { currentPlayer } from "@/lib/auth/player-session";
import FeaturePage from "@/components/feature/FeaturePage";
import BoardClient from "./BoardClient";
import { getGame } from "@/lib/games/catalog";

const game = getGame("spherical-puzzle")!;

export const metadata: Metadata = {
  title: `${game.name} · Play online · Sphere of Kings`,
  description: game.blurb,
};
export const dynamic = "force-dynamic";

export default async function SphericalPuzzlePage() {
  const me = await currentPlayer();
  return (
    <FeaturePage eyebrow="Play online" title={game.name} subtitle={game.tagline}>
      <BoardClient signedIn={!!me} />
    </FeaturePage>
  );
}
