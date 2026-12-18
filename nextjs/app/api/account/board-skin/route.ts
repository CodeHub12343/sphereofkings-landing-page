import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { updatePlayer } from "@/lib/db/collections/players";
import { entitlementSlugs } from "@/lib/store/entitlements";
import { availableSkins, isSkinId, ownsSkin } from "@/lib/store/gates";

export const runtime = "nodejs";

/* Choose a board skin. The enforcement point for the `skin.*`
 * entitlements (lib/store/gates.ts) — a skin the account does not own
 * cannot be selected here, and `effectiveSkin` falls back to the
 * classic board at render time if an entitlement later lapses. */

export async function GET() {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });
  const entitlements = await entitlementSlugs(me.id).catch(() => [] as string[]);
  return NextResponse.json({
    current: me.boardSkin ?? "classic",
    available: availableSkins(entitlements),
  });
}

export async function POST(req: Request) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  let body: { skin?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  if (!isSkinId(body.skin)) {
    return NextResponse.json({ error: "unknown skin" }, { status: 400 });
  }

  const entitlements = await entitlementSlugs(me.id).catch(() => [] as string[]);
  if (!ownsSkin(entitlements, body.skin)) {
    return NextResponse.json(
      {
        error: "That board skin is not on your account yet.",
        code: "needs-entitlement",
        remedyHref: `/store#skin-${body.skin}`,
      },
      { status: 402 },
    );
  }

  await updatePlayer(me.id, { boardSkin: body.skin });
  return NextResponse.json({ ok: true, current: body.skin });
}
