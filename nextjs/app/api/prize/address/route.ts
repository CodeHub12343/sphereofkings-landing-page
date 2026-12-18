import { NextResponse } from "next/server";
import {
  confirmPrizeAddress, declinePrizeAddress, type PrizeAddress,
} from "@/lib/tournaments/prize-address";

export const runtime = "nodejs";

/* The parent's submission for a posted prize won by a minor (decision
 * item 11). Authorised by the one-time token in the emailed link and
 * nothing else — the person answering is deliberately not a user of the
 * platform, so there is no account to sign in to.
 *
 * The address never touches the child's account; see
 * lib/tournaments/prize-address.ts for where it lives and when it is
 * deleted. */

export async function POST(req: Request) {
  let body: { token?: string; address?: PrizeAddress; decline?: boolean };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  if (!body.token) return NextResponse.json({ error: "token required" }, { status: 400 });

  if (body.decline) {
    const out = await declinePrizeAddress(body.token);
    return out.ok
      ? NextResponse.json({ ok: true, declined: true })
      : NextResponse.json({ error: out.reason }, { status: 409 });
  }

  if (!body.address) return NextResponse.json({ error: "address required" }, { status: 400 });

  const out = await confirmPrizeAddress(body.token, body.address);
  if (!out.ok) return NextResponse.json({ error: out.reason }, { status: 409 });
  return NextResponse.json({ ok: true });
}
