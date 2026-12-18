import { Button, EmailShell, EyebrowBar, Fine, H1, Lead, Muted, Panel, KV } from "./shell";

export type ContestWinnerEmailProps = {
  contestTitle: string;
  kind: "vote" | "invention";
  /** What the winner is being told they have won, in plain words. */
  prize: string;
  /** The entry's name, for an invention winner. */
  gameName?: string;
  claimUrl: string;
  rulesUrl: string;
  /** The audit fingerprint of the pool this winner was drawn from. */
  poolHash: string;
  poolSize: number;
  respondByDays: number;
};

/**
 * Tells a winner they have won.
 *
 * It states the pool fingerprint and size, because the rules promise
 * that the draw can be audited — a winner who can see the same hash
 * that is published on the winners page can check the two agree.
 *
 * It does not promise a delivery date. Fulfilment depends on the
 * campaign funding and on manufacturing, and the rules say so.
 */
export default function ContestWinnerEmail({
  contestTitle, kind, prize, gameName, claimUrl, rulesUrl,
  poolHash, poolSize, respondByDays,
}: ContestWinnerEmailProps) {
  return (
    <EmailShell previewText={`You are a winner in ${contestTitle}.`}>
      <EyebrowBar>The Ultimate Spherical Game Board Challenge</EyebrowBar>
      <h1 style={H1}>You won.</h1>
      <p style={Lead}>
        {kind === "vote" ? (
          <>Your entry was drawn in <strong>{contestTitle}</strong>. You are one of the
          winners of a free Sphere of Kings game board.</>
        ) : (
          <>Your invention{gameName ? <> — <strong>{gameName}</strong></> : null} is one of
          the winning entries in <strong>{contestTitle}</strong>.</>
        )}
      </p>

      <Panel>
        <KV k="What you have won" v={prize} />
        <KV k="Drawn from a pool of" v={`${poolSize.toLocaleString()} eligible entrants`} />
        <KV k="Pool fingerprint" v={poolHash.slice(0, 32) + "…"} mono />
      </Panel>

      <Button href={claimUrl}>Claim your prize</Button>

      <p style={Muted}>
        Please reply or claim within <strong>{respondByDays} days</strong>. After that your
        place may be redrawn from the remaining eligible entrants, as the official rules say.
      </p>
      <p style={Muted}>
        {kind === "vote"
          ? "Your board is made and shipped after our Kickstarter campaign funds and manufacturing completes. We will keep you posted at every step."
          : "We will be in touch about developing your concept: 3D modelling, game pieces, rules and one physical prototype, at no development cost to you. You keep ownership of your idea."}
      </p>

      <p style={Fine}>
        The same pool fingerprint is published on our winners page, so anyone can check that
        the draw matches the pool it was drawn from. Full terms:{" "}
        <a href={rulesUrl} style={{ color: "#f0c040" }}>the official rules</a>.
      </p>
    </EmailShell>
  );
}
