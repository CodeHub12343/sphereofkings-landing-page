import { Button, EmailShell, EyebrowBar, Fine, H1, Lead, Muted } from "./shell";

export type ContestVerifyEmailProps = {
  contestTitle: string;
  /** "vote" or "invention" — decides what the email says happens next. */
  kind: "vote" | "invention";
  verifyUrl: string;
  rulesUrl: string;
};

/**
 * Confirms a contest entrant's email address.
 *
 * An entry only counts once this link is clicked: one-entry-per-person
 * is enforced against a confirmed address, and the winner notification
 * has to reach a real inbox.
 */
export default function ContestVerifyEmail({
  contestTitle, kind, verifyUrl, rulesUrl,
}: ContestVerifyEmailProps) {
  return (
    <EmailShell previewText="Confirm your email to complete your contest entry.">
      <EyebrowBar>The Ultimate Spherical Game Board Challenge</EyebrowBar>
      <h1 style={H1}>Confirm your entry.</h1>
      <p style={Lead}>
        You asked to take part in <strong>{contestTitle}</strong>. Confirm your
        email address and your entry is complete.
      </p>
      <Button href={verifyUrl}>Confirm my entry</Button>
      <p style={Muted}>
        {kind === "vote"
          ? "Once confirmed, your vote is counted and you are in the pool for the random draw of 50 free game boards. One entry per person."
          : "Once confirmed, your invention is entered for judging. One entry per person."}
      </p>
      <p style={Muted}>
        Having trouble with the button? Paste this URL into your browser:
        <br />
        <span style={{ wordBreak: "break-all", color: "#f0c040" }}>{verifyUrl}</span>
      </p>
      <p style={Fine}>
        Entry is free and no purchase is necessary. Eligibility, prize
        fulfilment and all other terms are governed by the official rules:{" "}
        <a href={rulesUrl} style={{ color: "#f0c040" }}>{rulesUrl}</a>.
        If you did not enter, ignore this email and nothing will be recorded.
      </p>
    </EmailShell>
  );
}
