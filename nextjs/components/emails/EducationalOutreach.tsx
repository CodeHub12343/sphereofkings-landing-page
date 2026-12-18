import { Button, EmailShell, EyebrowBar, Fine, H1, H2, Lead, Muted, Panel } from "./shell";

export type EducationalOutreachProps = {
  /** The organisation's name, where it is known. Falls back to a neutral greeting. */
  organisation?: string;
  siteUrl?: string;
};

/**
 * Outreach to educational organisations about the Student Innovation
 * Challenge.
 *
 * Two things this email deliberately does NOT do, both of them
 * conditions of the student path:
 *
 *   • It does not solicit Kickstarter pledges. There is no "back us",
 *     no pledge link, no reward tiers. The campaign is mentioned only
 *     where it sets the closing date, because that is a fact an
 *     educator needs in order to plan.
 *   • It does not ask the recipient to put anything in front of a
 *     student without consent. It states the parental-consent
 *     requirement in the body, not in small print.
 *
 * It is prepared here for an operator to send deliberately, to named
 * recipients. Nothing sends it automatically.
 */
export default function EducationalOutreach({
  organisation,
  siteUrl = "https://sphereofkings.com",
}: EducationalOutreachProps) {
  const base = siteUrl.replace(/\/$/, "");
  return (
    <EmailShell previewText="A free global invention challenge for your students — ten winning concepts built at no cost.">
      <EyebrowBar>Sphere of Kings Game Boards · Creative Design Networks</EyebrowBar>

      <h1 style={H1}>What if your student invented the next board game?</h1>

      <p style={Lead}>
        {organisation ? `Dear ${organisation},` : "Dear Educational Leaders and Community Partners,"}
      </p>

      <p style={Lead}>
        We design spherical game boards — strategy games and puzzles with no edges and no
        corners, where the whole surface is the board. We are inviting students to imagine
        what else a sphere could become, and we would be grateful for your help reaching them.
      </p>

      <Panel>
        <p style={{ ...Lead, margin: 0 }}>
          <strong>We will select ten winning concepts and develop them free of charge</strong>
          {" "}— 3D modelling, spherical engineering, game-piece design, help writing the
          rules, and one physical 3D-printed prototype for each winner.
        </p>
      </Panel>

      <p style={Muted}>
        There is no entry fee, no purchase of any kind, and no cost to a school or a family
        at any stage. Students do not need to be engineers or designers. An idea, explained
        clearly — what the game is called, how it is played, how a player wins, and how it
        could be printed — is the whole entry.
      </p>

      <h2 style={H2}>Students keep their ideas</h2>
      <p style={Muted}>
        Entering grants us permission to read and judge an entry, and to contact the entrant
        about it. It grants nothing else. The student keeps ownership of their concept. If we
        ever wished to produce a winning invention commercially, that would be arranged
        separately and in writing with the student and their family — never as a condition of
        entering or of winning.
      </p>

      <h2 style={H2}>Before a student enters</h2>
      <p style={Muted}>
        <strong>A student under 18 needs a parent or guardian&apos;s agreement.</strong> Where
        a school, class or programme takes part, the programme is responsible for obtaining
        that consent first. We ask for a name and an email address and nothing more, we use it
        only to run the challenge, and an entry can be withdrawn and deleted at any time.
      </p>

      <h2 style={H2}>If you are willing to help</h2>
      <p style={Muted}>
        There is no financial commitment and nothing to sign. Sharing the flyer with your
        network, including it in a newsletter, or forwarding this message to another
        educational leader would each make a real difference.
      </p>

      <Button href={`${base}/schools`}>Read the challenge and download the flyer</Button>

      <p style={Muted}>
        Entries close on the day our Kickstarter campaign ends and winners are selected
        fifteen days later; the exact dates are published at {base}/contests as soon as they
        are confirmed.
      </p>

      <p style={Lead}>
        Somewhere there is a student with an extraordinary idea who simply needs someone to
        ask for it. One email, one flyer, one classroom could be all it takes.
      </p>

      <p style={Muted}>
        With gratitude,<br />
        <strong>James Scott Bowser</strong><br />
        Founder &amp; CEO, Creative Design Networks · Sphere of Kings Game Boards
      </p>

      <p style={Fine}>
        You are receiving this because your organisation works with students or young
        inventors. Reply with &ldquo;no thank you&rdquo; and we will not write again.
        Full terms and privacy provisions: {base}/contests/rules
      </p>
    </EmailShell>
  );
}
