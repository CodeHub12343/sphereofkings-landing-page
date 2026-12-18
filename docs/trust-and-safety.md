# Trust and safety policy, as implemented

This is the policy the code enforces. It is referenced from `lib/db/collections/trust.ts` and
`lib/trust/policy.ts`, and it should be updated in the same change as any alteration to those
files — a policy document that drifts from the software is worse than none.

---

## 1. Trust levels

| Level | Means | How it is reached |
|---|---|---|
| `anonymous` | No account | — |
| `registered` | Email and password, nothing proven | Sign-up |
| `email` | Email round-trip proven | Parental consent mail completed |
| `identity` | Government ID and selfie matched | Persona verification approved |
| `trusted` | Verified, clean record, 90+ days | Automatic |

Levels are **ordered**. A gate asks for a minimum.

## 2. What each capability requires

| Capability | Minimum level | Minors | Notes |
|---|---|---|---|
| `sign-in` | registered | yes | Blocked by suspension or ban |
| `play-online` | registered | with consent | |
| `send-challenge` | registered | with consent | Also blocked by a block in either direction |
| `accept-challenge` | registered | with consent | |
| `chat` | registered | with consent | Moderated; blocked by `chat-mute` |
| `direct-message` | registered | with consent | Moderated; blocked by `chat-mute` |
| `video-call` | **identity** | **never** | Both parties; adults only |
| `enter-tournament` | registered | with consent | Free events |
| `enter-paid-tournament` | **identity** | **never** | |
| `receive-prize` | **identity** | **never** | Re-checked at payout |
| `publish-public-profile` | registered | with consent | Minors default to private |
| `appear-on-leaderboard` | registered | with consent | |
| `publish-creation` | email | with consent | |

Three capabilities are **adults-only regardless of parental consent**: video calling, paid
tournament entry, and receiving a prize. Consent cannot unlock them. They open by themselves once
the account's declared birth year makes the holder eligible.

## 3. Sanctions

| Kind | Blocks | Default duration | Strike weight |
|---|---|---|---|
| `warning` | nothing | permanent record | 1 |
| `chat-mute` | chat, direct messages | 3 days | 1 |
| `video-ban` | video calls | 30 days | 2 |
| `match-ban` | matchmaking, challenges | 7 days | 2 |
| `tournament-ban` | tournaments, prizes | 30 days | 2 |
| `suspension` | everything except appealing | 7 days | 3 |
| `ban` | everything except appealing | indefinite | 5 |

**Escalation ladder** (pre-selected in the admin UI, overridable): 0 strikes → warning;
1 → 3-day chat mute; 2 → 7-day suspension; 3 → 30-day suspension; 4+ → ban. Strikes are counted
over a trailing 365 days and ignore lifted sanctions.

A suspension or ban ends the player's **already-open session**, not just the next sign-in. This is
done with a denormalised `accountStatus` on the profile so the check costs no extra query; the
authoritative rows are always `playerSanctions`.

Every sanction emails the player the exact reason the moderator typed, with a link to appeal.

## 4. Reporting

Report priority, highest first:

1. `urgent` — any report categorised `age` (child safety), and **every** report about a video call
2. `high` — harassment
3. `normal` — cheating, uncategorised
4. `low` — spam

Three distinct complainants with an open report against one account auto-escalates it.

Guards against abuse of the report system: 12 reports per reporter per rolling 24 hours, one report
per subject per reporter per 24 hours, no self-reporting, and evidence snapshotted at filing time
so it cannot be edited away.

A report about a live video call **ends that call immediately**. The reporter does not sit in it
waiting for a moderator.

## 5. Appeals

Every sanction can be appealed once. A banned account retains access to `/me/appeal` — a right of
reply that the restriction removes is not a right.

Overturning an appeal lifts the underlying sanction in the same operation. Upholding it still sends
the player a reply. Every appeal gets an answer.

## 6. Blocks

Player-to-player blocks are self-service, instant and **silent** — the blocked player is never told.
A block in either direction prevents challenges, invites and messages. Refusals are deliberately
generic ("that player is not accepting challenges right now") so nobody can probe another account's
age, verification state or sanctions by sending challenges at it.

## 7. Data retention in verification

We receive a verification result from the provider and store **four derived facts**:

- over 18 (boolean)
- over 21 (boolean)
- country code (ISO-3166-1 alpha-2)
- name matched the account (boolean)

plus the approval date and an expiry 24 months out.

We do **not** store: document images, document numbers, full dates of birth, addresses, or the
selfie. Those stay with the provider under their retention policy.

A player may request deletion of their verification record. Deleting it removes the verified badge
and every capability it unlocked.

## 8. Video calls

- Media is peer-to-peer. It never traverses our servers and is never recorded.
- We log: session id, match id, both participant ids, both consent timestamps (and the IP each
  consent came from), start time, end time, who ended it and why, and any reports raised during it.
- A call requires explicit consent from **both** sides, **per call**. The camera is requested only
  after consent.
- A call ends when: either side hangs up, the match ends, the tab is hidden for 60 seconds, the page
  unmounts, or a report is filed.

## 9. Age policy

- Minimum account age: 13.
- Under 18 is a minor; minors default to a private profile that cannot be made public.
- A minor needs parental consent before online play, chat, messaging, tournaments, leaderboard
  appearance or a public profile.
- No minor gets video calling, paid tournaments or prizes, under any circumstances.
- An ID that verifies as under 18 on an account that claimed to be adult is **held for human
  review**, not auto-declined — a typo should not nuke an account, and a lie must not keep adult
  capabilities.

## 10. Where to change things

| Change | File |
|---|---|
| Which capability needs which level | `lib/trust/policy.ts` → `LEVEL_REQUIRED` |
| Which sanction blocks what | `lib/trust/policy.ts` → `SANCTION_BLOCKS` |
| Adults-only list | `lib/trust/policy.ts` → `ADULT_ONLY` |
| Consent-required list | `lib/trust/policy.ts` → `CONSENT_REQUIRED` |
| Escalation ladder | `lib/trust/policy.ts` → `recommendedSanction` |
| Strike weights and durations | `lib/trust/sanctions.ts` / `app/admin/reports/actions.ts` |
| Report rate limits and priority | `lib/trust/reports.ts` |
| Verification retention | `lib/verification/persona.ts` → `normalizeInquiry` |
