import type { Metadata } from "next";
import Link from "next/link";
import { confirmEmailByToken } from "@/lib/auth/email-confirm";

export const metadata: Metadata = { title: "Confirm your email · Sphere of Kings" };
export const dynamic = "force-dynamic";

/* The landing page for the confirmation link. Confirming raises the
 * account to the "email" trust level — see lib/trust/state.ts and
 * DECISIONS-PENDING.md item 8. */

export default async function ConfirmEmailPage(
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const result = await confirmEmailByToken(token).catch(
    () => ({ ok: false, reason: "unknown-token" }) as const,
  );

  const good = result.ok;
  const title = good
    ? result.alreadyDone
      ? "Already confirmed"
      : "Thank you — that is confirmed"
    : result.reason === "expired"
      ? "That link has expired"
      : "That link is not valid";

  const body = good
    ? result.alreadyDone
      ? "This address was already confirmed, so there is nothing more to do."
      : "Your email address is confirmed. You can now publish designs to the public gallery, and we can reach you about a moderation decision or a prize."
    : result.reason === "expired"
      ? "Confirmation links last 72 hours. Open your account page and ask for a fresh one."
      : "The link may have been used already, or copied incompletely. Open your account page and ask for a fresh one.";

  return (
    <main style={{ padding: "120px 20px 80px", maxWidth: 640, margin: "0 auto" }}>
      <p style={{ color: "var(--gold,#c9a227)", fontSize: 12, letterSpacing: ".12em",
                  textTransform: "uppercase", margin: "0 0 8px" }}>
        Your account
      </p>
      <h1 style={{ margin: 0, color: "var(--text,#f5f0e8)", fontSize: 26 }}>{title}</h1>
      <p style={{ color: "var(--text-muted,#a89880)", fontSize: 15, lineHeight: 1.7, marginTop: 14 }}>
        {body}
      </p>
      <p style={{ marginTop: 22, fontSize: 14 }}>
        <Link href="/me" style={{ color: "var(--gold-light,#f0c040)" }}>Go to your account →</Link>
      </p>
      {!good && (
        <p style={{ marginTop: 10, fontSize: 13, color: "var(--text-muted,#a89880)" }}>
          Nothing about your account has changed, and you can keep playing either way.
        </p>
      )}
    </main>
  );
}
