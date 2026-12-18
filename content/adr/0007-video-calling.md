# ADR-0007 — Player-to-Player Video Calling

| Field | Value |
|---|---|
| Status | **Accepted** 2026-11-30 |
| Date drafted | 2026-11-30 |
| Adopted by | Repository owner, on engineering's recommendation — **pending James Scott Bowser's counter-signature** |
| Addresses roadmap decision | D5 |
| Companion | `content/policy/child-safety.md` §9, adopted the same day |

> **Accepted, and in force as policy.** Adopted on the instruction of the repository owner, who
> asked for the recommended option on every open decision so that no phase stayed blocked. This is
> not James Scott Bowser's signature and does not claim to be; if he reads any clause differently,
> this document is what changes and the code follows it.
>
> **`FEATURE_VIDEO_CALLS` still requires two operational things** that no document can supply: a
> TURN relay deployed, and identity verification in service. Until both exist the flag stays off
> and five of the seven `/api/video/*` endpoints answer 404 — not because the policy is unsettled,
> but because a call that cannot connect or cannot verify its participants should not be offered.
>
> The machine-checked half of this document is `nextjs/lib/video/policy.ts`, verified by
> `nextjs/lib/video/conformance.test.mjs` (`npm run test:rules`). If that code disagrees with this
> ADR, the code is wrong.

## Context

The client brief asks for player-to-player video chat. It is the highest-risk feature on the
platform, and the risk is not evenly distributed: it is live, it is unrecorded, it is between people
who met in a game rather than in life, and `content/adr/0005-minimum-age-13.md` puts 13-year-olds on
the platform.

When this ADR was drafted, `content/policy/child-safety.md` — the document that governs "every
surface where a child under 18 could reach the Sphere of Kings digital platform" — **did not mention
video or audio anywhere.** It now carries §9, adopted alongside this ADR.
The engineering for calling is complete and has been since Phase 2. Shipping it against a
child-safety policy that is silent on it is precisely the failure the Phase 0 governance work was
set up to prevent, which is why this ADR exists before the flag is flipped rather than after.

The two failure modes are not symmetric. A call that should not have happened cannot be undone. A
call that failed to connect is an annoyance. Everything below therefore fails closed.

## Decision

### 1. Who may be in a call

- **18+, with no exception.** Not with parental consent, not with a verified identity, not at a
  parent's written request. `child-safety.md` §3 lists A/V alongside payment forms in the "Not
  available until 18" column, and a parent cannot consent a 15-year-old into a video call with a
  stranger.
- **A live identity verification on both sides.** Not the caller only. A verified adult must not be
  able to ring an account that may not take calls.
- **Both must be parties to the same active match.** There is no directory, no "call anyone", no
  calling from a profile. A call is a thing that happens inside a game in progress, and it ends when
  the game does.
- **Neither may have blocked the other** (`child-safety.md` §7).
- A **refusal must not leak the other account's state.** The caller is told "your opponent cannot
  take video calls", never that they are a minor, unverified, or sanctioned.

### 2. Consent is per call, and mutual

- Consent is **never a setting**. A player who took a call yesterday has consented to nothing today.
- No camera opens until **both** sides have accepted *this* call. The session only reaches
  `connecting` at 2/2, and media may only be declared flowing from `connecting` — so the stored
  record is evidence that consent preceded the camera.
- The ring **expires in 45 seconds**, which is the number the callee is shown, so it is also the
  number acceptance is judged against (plus ten seconds for clock skew, and no more).
- Either side may hang up at any time, and hanging up is **never gated by the feature flag**.
  Turning the flag off is an emergency stop; an emergency stop that leaves people unable to leave a
  call is not a safety control.

### 3. Nothing is recorded

- The stream is **peer-to-peer**. It does not pass through our servers, and we hold **no media of
  any kind** — no recording, no transcript, no still frame, no audio.
- The server sees only SDP and ICE candidates, which it forwards on the match's private channel
  (`ADR-0004`), size-capped so the signalling channel cannot be repurposed as a side chat.
- There is therefore nothing to subpoena, nothing to leak, and nothing to mis-retain. This is a
  deliberate trade: it also means **a moderator answering a report has no media to look at**, which
  is why §4 exists.

### 4. Moderation

- A **report filed from inside a call ends the call immediately** and files as `urgent` — the
  one-hour lane in `child-safety.md` §6. The reporter is not left in the call waiting for a human.
- A moderator can see **which calls are open, who is in them, consent state, duration and how each
  ended**, at `/admin/trust/calls`. With no recording, that metadata is the whole of what they have.
- A **ban, suspension or video-ban ends any call the account is in**, at the moment it is issued. A
  ban that leaves the banned account talking to somebody is not a ban.
- A call never outlives its match.

### 5. What is kept, and for how long

Retained per call, exhaustively: session id, match id, the two participant ids, each side's consent
timestamp and IP, status, started/ended timestamps, who ended it, why, and any report ids.

- **90 days**, then purged. Long enough that a report filed days later still has something behind
  it; short enough that the platform is not keeping a permanent record of who spoke to whom.
- A session **referenced by a moderation report is kept** until that report is resolved. Evidence
  outlives the window.
- The purge is an audited admin action (`POST /api/video/retention`), not a silent background timer.
  A retention job nobody watches is how a retention promise quietly becomes untrue in either
  direction.

### 6. The relay

- TURN is required for roughly one peer pair in eight (symmetric NAT, many mobile carriers).
- Preferred setup is **coturn with REST auth**: credentials minted per call, tied to the player id
  so a relay session is traceable in the TURN server's own logs for abuse response, and expiring in
  two hours so a leaked credential dies on its own.
- With no relay configured the client is **told**, not left spinning — but this is an advisory, not
  a gate. A pair that can connect directly still should.

## Consequences

- `FEATURE_VIDEO_CALLS` is the enforcement point. Both documents are now adopted, so what remains
  is operational: a TURN relay, and identity verification in service.
- Calling is 18+ forever under this ADR. If a supervised under-18 calling tier is ever wanted, it is
  a new ADR and a policy amendment, not a flag.
- Identity verification becomes load-bearing for A/V, which couples this to the §5 amendment in
  decision item 6: no verification, no calling.
- The no-recording decision permanently limits what moderation can establish about a call. We accept
  that, and compensate with the immediate end-on-report and the metadata view.

## Alternatives considered

**Record calls for moderation.** Rejected. It would mean holding video of adults — and, if the age
gate ever failed, of minors — creating exactly the data that must never exist. The storage of it
would be a larger risk than the behaviour it is meant to police.

**Audio only.** Rejected as a false economy: it carries nearly all of the same risk, and players
asked for video.

**Server-relayed media (SFU) for keyword or image scanning.** Rejected: it puts the media on our
infrastructure, which is the thing §3 exists to avoid, and the scanning would be weak against the
actual risk anyway.

**Allow calling from profiles rather than inside a match.** Rejected. "Only inside an active match"
is a meaningful constraint: it bounds who can reach whom, and it gives every call a natural end.

**Ship it behind the flag and write the policy later.** Rejected — that is the Phase 0 failure. The
flag is the compromise: built, inert, and waiting on a signature.
