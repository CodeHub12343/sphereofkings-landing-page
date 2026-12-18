"use server";

import { revalidatePath } from "next/cache";
import { getSponsorSession } from "@/lib/auth/sponsor-session";
import {
  updateSponsorBrandAssets, setSponsorBoardChoices,
} from "@/lib/db/collections/sponsorships";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { SPONSOR_BOARD_COUNT } from "@/lib/sponsorship";
import { ballot } from "@/lib/contests/config";

export type BrandAssetsInput = {
  logoUrl?: string;
  description?: string;
  linkUrl?: string;
};

export type UpdateBrandResult =
  | { ok: true }
  | { ok: false; message: string };

function clean(x: string | undefined, max: number): string | undefined {
  const v = typeof x === "string" ? x.trim().slice(0, max) : "";
  return v || undefined;
}

export async function updateSponsorBrandAssetsAction(
  input: BrandAssetsInput,
): Promise<UpdateBrandResult> {
  const row = await getSponsorSession();
  if (!row) return { ok: false, message: "You are signed out." };

  const patch = {
    logoUrl: clean(input.logoUrl, 500),
    description: clean(input.description, 1000),
    linkUrl: clean(input.linkUrl, 500),
  };

  try {
    await updateSponsorBrandAssets(row.ref, patch);
    await recordAuditEvent({
      actor: { kind: "system" },
      action: "sponsor.brandAssets.updated",
      target: { collection: "sponsorships", id: row.ref },
      summary: `Sponsor ${row.businessName} updated brand assets`,
      details: patch,
    }).catch(() => {});
    revalidatePath("/sponsor");
    revalidatePath("/admin/sponsorships");
    return { ok: true };
  } catch {
    return { ok: false, message: "Could not save. Please try again." };
  }
}

export type ChooseBoardsResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

/**
 * Record which three boards a sponsor wants.
 *
 * The board ids are checked against the catalog here rather than
 * trusted from the form, and the names are stored alongside them, so
 * what the sponsor is owed cannot drift if a board is later renamed.
 *
 * A sponsor whose boards have already shipped cannot change the
 * selection — fulfilment has acted on it.
 */
export async function chooseSponsorBoardsAction(
  boardIds: string[],
): Promise<ChooseBoardsResult> {
  const row = await getSponsorSession();
  if (!row) return { ok: false, message: "You are signed out." };
  if (row.state !== "paid") {
    return { ok: false, message: "Board selection opens once your sponsorship is paid." };
  }
  if (row.boardFulfilment) {
    return {
      ok: false,
      message:
        "Your boards have already been sent, so the selection is locked. " +
        "Email us if something is wrong and we will sort it out.",
    };
  }

  const catalog = ballot();
  const unique = Array.from(new Set(boardIds.filter((x) => typeof x === "string")));
  if (unique.length !== SPONSOR_BOARD_COUNT) {
    return {
      ok: false,
      message: `Choose exactly ${SPONSOR_BOARD_COUNT} different boards.`,
    };
  }
  const chosenISO = new Date().toISOString();
  const choices = [];
  for (const id of unique) {
    const board = catalog.find((b) => b.boardId === id);
    if (!board) return { ok: false, message: "One of those boards is not in the catalog." };
    choices.push({ boardId: board.boardId, boardName: board.name, chosenISO });
  }

  try {
    await setSponsorBoardChoices(row.ref, choices, SPONSOR_BOARD_COUNT);
  } catch (e) {
    return { ok: false, message: (e as Error).message || "Could not save your choice." };
  }

  await recordAuditEvent({
    actor: { kind: "system" },
    action: "sponsor.boards.chosen",
    target: { collection: "sponsorships", id: row.ref },
    summary: `Sponsor ${row.businessName} chose ${choices.map((c) => c.boardName).join(", ")}`,
    details: { boardIds: choices.map((c) => c.boardId) },
  }).catch(() => {});

  revalidatePath("/sponsor");
  revalidatePath("/admin/sponsorships");
  return { ok: true, message: "Your boards are recorded." };
}
