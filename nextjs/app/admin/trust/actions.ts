"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, readSessionToken } from "@/lib/auth/token";
import { applyOutcome } from "@/lib/verification/service";
import { issueSanction, liftSanctionWithAudit, resolveAppeal } from "@/lib/trust/sanctions";
import type { SanctionKind } from "@/lib/db/collections/trust";
import { findPlayerByUsername } from "@/lib/db/collections/players";

async function requireAdmin() {
  const jar = await cookies();
  const admin = await readSessionToken(jar.get(ADMIN_SESSION_COOKIE)?.value, "admin");
  if (!admin) throw new Error("admin only");
  return admin;
}

/** Manual verdict on a verification that the provider sent to review. */
export async function decideVerificationAction(opts: {
  verificationId: string;
  outcome: "approved" | "declined";
  reason?: string;
}) {
  const admin = await requireAdmin();
  await applyOutcome(
    { verificationId: opts.verificationId },
    {
      status: opts.outcome,
      reason: opts.reason?.trim() || (opts.outcome === "declined" ? "Declined on manual review" : undefined),
      adminId: admin.id,
    },
  );
  revalidatePath("/admin/trust");
}

/** Issue a sanction directly, without a report behind it. */
export async function issueSanctionAction(opts: {
  username: string;
  kind: SanctionKind;
  reason: string;
  days?: number;
}) {
  const admin = await requireAdmin();
  const player = await findPlayerByUsername(opts.username);
  if (!player) throw new Error("No player with that username");
  if (opts.reason.trim().length < 5) throw new Error("Give a reason the player can understand");
  await issueSanction({
    playerId: player.id,
    kind: opts.kind,
    reason: opts.reason,
    days: opts.days,
    issuedByAdminId: admin.id,
  });
  revalidatePath("/admin/trust/sanctions");
}

export async function liftSanctionAction(opts: { sanctionId: string; reason: string }) {
  const admin = await requireAdmin();
  if (opts.reason.trim().length < 5) throw new Error("Give a reason for lifting this");
  await liftSanctionWithAudit({
    sanctionId: opts.sanctionId,
    adminId: admin.id,
    reason: opts.reason,
  });
  revalidatePath("/admin/trust/sanctions");
}

export async function decideAppealAction(opts: {
  appealId: string;
  status: "upheld" | "overturned";
  note?: string;
}) {
  const admin = await requireAdmin();
  await resolveAppeal({
    appealId: opts.appealId,
    status: opts.status,
    adminId: admin.id,
    note: opts.note,
  });
  revalidatePath("/admin/trust/appeals");
  revalidatePath("/admin/trust/sanctions");
}
