import type { Metadata } from "next";
import { shipmentByToken, tokenUsable } from "@/lib/tournaments/prize-address";
import PrizeAddressForm from "./PrizeAddressForm";

export const metadata: Metadata = { title: "Where should we send the prize? · Sphere of Kings" };
export const dynamic = "force-dynamic";

/* The parent-facing page for a posted prize won by a 13–17-year-old.
 * Decision item 11. The child never sees this page and never enters an
 * address — child-safety.md §5. */

export default async function PrizeAddressPage(
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const shipment = await shipmentByToken(token).catch(() => null);

  if (!shipment) {
    return (
      <Shell title="That link is not valid">
        It may have been copied incompletely. If you were expecting to confirm a delivery address,
        reply to the email we sent and a person will help.
      </Shell>
    );
  }
  if (shipment.status === "confirmed" || shipment.status === "sent") {
    return (
      <Shell title="Thank you — that is all we needed">
        We have the address and the prize is on its way to being posted. We delete the address once
        the parcel has been sent; it is not added to your child&rsquo;s account.
      </Shell>
    );
  }
  if (shipment.status === "declined") {
    return (
      <Shell title="Understood — nothing will be sent">
        We have recorded that you would rather we did not post this, and nobody will ask again. The
        title and badge your child won stay on their profile.
      </Shell>
    );
  }
  if (!tokenUsable(shipment)) {
    return (
      <Shell title="That link has expired">
        Links last 30 days. Reply to the email we sent and we will send a fresh one.
      </Shell>
    );
  }

  return (
    <main style={{ padding: "110px 20px 80px", maxWidth: 620, margin: "0 auto" }}>
      <p style={{ color: "var(--gold,#c9a227)", fontSize: 12, letterSpacing: ".12em",
                  textTransform: "uppercase", margin: "0 0 8px" }}>
        A prize for your child
      </p>
      <h1 style={{ margin: 0, color: "var(--text,#f5f0e8)", fontSize: 26 }}>
        Where should we send it?
      </h1>
      <p style={{ color: "var(--text-muted,#a89880)", fontSize: 14.5, lineHeight: 1.7,
                  marginTop: 14 }}>
        Your child won a prize in a Sphere of Kings tournament. Because they are under 18 we do not
        hold a delivery address for them and we will not ask them for one — so we are asking you.
      </p>
      <ul style={{ color: "var(--text-muted,#a89880)", fontSize: 13.5, lineHeight: 1.8,
                   marginTop: 4, paddingLeft: 20 }}>
        <li>The address is used for <strong>this parcel only</strong>.</li>
        <li>It is <strong>deleted once the parcel has been sent</strong>.</li>
        <li>It is <strong>not</strong> stored on your child&rsquo;s account.</li>
        <li>You can say no, and the prizes that need no address stay theirs either way.</li>
      </ul>

      <PrizeAddressForm token={token} />
    </main>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main style={{ padding: "120px 20px 80px", maxWidth: 600, margin: "0 auto" }}>
      <h1 style={{ margin: 0, color: "var(--text,#f5f0e8)", fontSize: 25 }}>{title}</h1>
      <p style={{ color: "var(--text-muted,#a89880)", fontSize: 15, lineHeight: 1.7,
                  marginTop: 14 }}>
        {children}
      </p>
    </main>
  );
}
