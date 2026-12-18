# Child-Safety Policy

> Status: **owner-approved** (Phase 0 sign-off, 2026-10-19).
> This document is the operating standard for every surface where a child under 18 could reach the Sphere of Kings digital platform. It drives engineering defaults, admin workflows, and vendor selection.

---

## 1. Applicable Regimes

Sphere of Kings is operated from the United States and serves a global audience. The following child-protection regimes have been identified as applicable; this is not legal advice and the policy will be re-reviewed before each phase that expands social features.

| Regime | Jurisdiction | Protects | Age floor |
|---|---|---|---|
| COPPA (Children's Online Privacy Protection Act) | United States | Users under 13 | 13 |
| GDPR-K (child-specific GDPR provisions) | European Union | Users under 13–16 (per member state) | 13 (member-state floor; some set higher) |
| UK Age Appropriate Design Code | United Kingdom | Users under 18 | 18 (standards apply to all under-18 users) |
| PIPEDA + provincial privacy laws | Canada | Users under 13 | 13 |

**Operating decision**: Sphere of Kings will apply the strictest commonly-encountered floor — **13** — as the global minimum self-attested age, with additional UK-style standards for anyone attesting 13–17.

---

## 2. Age Collection and Verification

### What is collected
At account creation, the user supplies:
- **Year of birth only**. No full date, no month, no day. This is the minimum data required to apply age-based rules and the maximum we store.

### How it is used
- Derive `isMinor` (true when `currentYear − birthYear < 18`).
- Derive `isUnder13` (true when `currentYear − birthYear < 13`).
- Store the derived flags; recompute on each sign-in to catch 13th-birthday crossovers.

### What happens for `isUnder13 === true`
- **Account creation is refused.** The user is shown a friendly explanation and offered a parental-controlled Puzzle-Only mode in a future phase (not included in launch).

### What happens for `isMinor === true` (13–17)
- Account is created with `consentStatus = "parental-pending"`.
- Routed to the parental consent flow (see §4).
- Account is **inactive** (cannot play ranked, cannot chat, cannot be found in search) until consent is granted.

### Honesty-at-signup
We do **not** attempt to verify age technically beyond the self-attestation. We do document the attestation + timestamp + IP in the audit log so a knowingly-false claim is recoverable.

---

## 3. Safe Defaults for Minors (13–17)

Any account where `isMinor === true` ships with:

> **Clarified 2026-11-30.** Parental consent is recorded **per capability**, not as one switch.
> A parent who approves online play has not thereby approved private messaging, and the consent
> record stores which capabilities were approved. Until messaging is approved specifically, a
> minor's direct messages stay closed even with consent granted — the §4 flow shows the parent each
> capability being requested, and this makes the record match what they were shown.


| Setting | Default | Can override? |
|---|---|---|
| `profileVisibility` | `connections` | Yes, but no higher than `connections` without parent approval |
| `allowMessages` | `none` | Opt-in requires parent approval **for messaging specifically** |
| `allowChallenges` | `connections` | Opt-in to `anyone` requires parent approval |
| `showRanking` | `false` | Opt-in requires account holder confirmation only |
| `showHistory` | `false` | Same as above |
| Puzzle uploads to public gallery | Disabled | Not available until 18 |
| Replay publishing to public gallery | Disabled | Not available until 18 |
| Tournament entry (state scope) | Allowed with parental consent | — |
| Tournament entry (national scope) | Allowed with parental consent | — |
| Tournament entry (worldwide) | Blocked | Not available until 18 at launch |
| Payment forms (shop checkout, prize entry) | Blocked | Not available until 18 |
| In-app purchases | Blocked | Not available until 18 |

Admin can relax a specific default **per-account** via a documented override action that is audited.

---

## 4. Verifiable Parental Consent — Method

**Approved method**: email + refunded credit-card micro-charge.

### Flow
1. Minor creates account → attests age 13–17 → provides a parent/guardian email address.
2. System emails the parent a unique consent link.
3. Parent clicks the link → sees the account summary (child's chosen username, year of birth, requested capabilities) + the Sphere of Kings privacy practices digest.
4. Parent enters a credit card. System charges **$0.50** (or local-currency equivalent) via Stripe and immediately refunds it.
5. On successful charge + refund, `consentStatus` becomes `"parental-granted"` and the audit log records the consent event with Stripe charge id + refund id as the paper trail.

### Why this method
- Named explicitly by the FTC as a COPPA-acceptable mechanism (payment-system verification).
- Uses infrastructure already present (Stripe) rather than onboarding a new vendor.
- The 50¢ charge is below any gift-card-fraud threshold, and the full refund keeps the parent whole.

### Fallback
If a parent cannot or will not use a credit card, admin can process a **manual document-verified consent** out-of-band (government ID + consent form sent to a verified operator inbox). This is slower and will be rare; it is specified so no parent is turned away.

### Revocation
A parent can revoke consent at any time. Revocation disables the minor's account within 24 hours (child-privacy best practice) and purges messages, uploaded puzzles, and recorded gameplay on request.

---

## 5. Data Minimisation

For every account (minor or adult), we collect only:
- Username.
- Email.
- Password hash.
- Year of birth.
- Country + state (self-declared, used for regional rankings — see roadmap §9).
- Optional: display name, avatar, bio.

We do **not** collect:
- Full date of birth.
- Phone number.
- Home address (except through the physical-product checkout, which is a distinct commerce workflow).
- Precise geolocation.
- Facial, biometric, or ID data, **except through the approved verification tier in §5.1**.

Minor accounts additionally **cannot upload a facial avatar** at launch; they must use a generated monogram or an officially provided avatar from a safe gallery.

### 5.1 Approved identity-verification tier

> **Adopted 2026-11-30.** The clause above previously permitted ID data only "for prize comps",
> while the platform also uses verification to gate video calling — a use this section did not
> contemplate. This subsection names the tier, and bounds it.

Identity verification is carried out by a third-party provider (Persona). It is required for, and
only for, three capabilities, all of them adults-only:

1. **Taking a video call** (§9).
2. **Entering a paid-entry competition**, if one is ever approved (ADR-0003).
3. **Receiving a prize** of material value.

**What the provider sees** is the user's government ID and a selfie. **What Sphere of Kings
stores** is only the six derived facts needed to operate the gate:

| Stored | Not stored |
|---|---|
| Over 18 (true/false) | The document image |
| Over 21 (true/false) | The selfie |
| Country code | The document number |
| Name matched (true/false) | Full date of birth |
| Date verified | Residential address |
| Re-check due | Anything biometric |

No document image, selfie, document number, full date of birth or address ever reaches a Sphere of
Kings database or log. The provider holds those under its own retention policy; we hold the six
booleans and dates above.

A user may decline verification. The consequence is that those three capabilities stay closed —
never that their account is restricted, and never that they are asked again unprompted. A
verification record is deleted on account deletion under §8, and a user may ask for it to be
deleted on its own, which closes the three capabilities again.

**No minor is ever verified.** All three capabilities are 18+ regardless, so there is no
circumstance in which a 13–17-year-old is asked for an ID.

---

## 6. Moderation

Every user-generated artefact — bios, usernames, custom puzzles, uploaded images, recorded gameplay, direct messages — passes through a two-step moderation pipeline:

1. **Automated first pass**:
   - Images → AWS Rekognition or Hive (unsafe content detection).
   - Text → Perspective API (toxicity / insult / threat scoring).
   - Immediate rejection above hard thresholds; soft flag between thresholds for human review.
2. **Human review queue** at `/admin/reports`, with a recorded response-time commitment —
   **adopted 2026-11-30**, measured to a moderator *claiming* an item, not to resolving it:

   | Lane | What lands there | Target |
   |---|---|---|
   | Urgent | child-safety reports · live A/V reports · flagged messages to a minor | **1 hour** |
   | High | harassment · inappropriate content · every minor↔adult message | 24 hours |
   | Normal | impersonation · cheating · uncategorised | 72 hours |
   | Low | spam | 7 days |
   | Appeals | a player disputing a restriction already in force | 72 hours |

   Day-to-day moderation is owned by the fulfillment admin named in §10. Anything past its target
   and unclaimed is counted as overdue in the queue header.


   - Any user can report any content with a one-click button.
   - Reports create entries in `moderationReports` with context.
   - Admin can suspend, redact, or dismiss. Every decision is audited.

Moderation for minor-interactions is **stricter**:
- Any text message between a minor and an adult triggers an automatic review.
- Any image uploaded by a minor is reviewed before being made visible to any other user.

---

## 7. Blocking and Reporting

- Every player profile has a **Block** button and a **Report** button.
- Block hides the blocker from the blocked user's search, challenge, and messaging surfaces.
- Reports go to the moderation queue with a required reason category (harassment, spam, inappropriate content, impersonation, cheating, other) and optional free text.

Blocking a user does **not** notify them.

---

## 8. Account Deletion and Data Export

A player (or a parent of a minor) can request:
- **Account deletion**: soft-delete immediately, hard-delete after 30 days.
- **Data export**: a machine-readable JSON of all data associated with the account (profile, matches, puzzles, messages, replays).

Both are honoured within 30 days per GDPR Article 17 timelines.

---

## 9. Audio and Video

> **Adopted 2026-11-30.** This policy previously did not mention audio or video anywhere, while
> live one-to-one calling was fully built behind a feature flag. It travels with
> `content/adr/0007-video-calling.md`, which records the engineering gates.

Sphere of Kings offers live one-to-one video calling between players, inside a match in progress.
It is the highest-risk surface on the platform and is governed more tightly than any other.

### 9.1 Age

**Audio and video calling is not available to any account under 18.** This is absolute. It is not
unlocked by parental consent, by identity verification, or at a parent's written request. §3's
table lists it in the "Not available until 18" column alongside payment forms.

A parent cannot consent a 13–17-year-old into a live video call with someone they met in a game,
and the platform does not offer them the option.

### 9.2 Verification

Both participants must hold a **live identity verification** at the moment of the call — not the
caller alone. The tier and the data it retains are bounded by §5.1.

### 9.3 Context

A call can only happen **between two players in the same active match**. There is no directory, no
calling from a profile, and no calling anyone who is not currently your opponent. A call ends when
the match ends.

### 9.4 Consent

Consent to a call is **per call and mutual**. It is never a profile setting, and never implied by
having accepted a previous call. No camera or microphone opens until both players have accepted
*that* call, and each acceptance is recorded with a timestamp.

A call request expires after 45 seconds. Either player may end a call at any moment, for any reason
or none, and ending a call remains possible even when calling is disabled platform-wide.

### 9.5 No recording

**No call is recorded in any form.** The video and audio travel directly between the two players'
devices and never reach Sphere of Kings servers. We hold no recording, no transcript, no still
frame and no audio of any call, and we have no technical ability to produce one.

What we keep, for **90 days**, is the fact of the call: who was in it, when, how long it lasted,
who ended it and why, and whether it was reported — nothing about what was said or shown. A record
attached to a report is kept until that report is resolved.

### 9.6 Reporting a call

Every call carries a **report control, visible throughout**. Using it **ends the call immediately**
— the player does not have to stay in it while waiting for a human — and files the report in the
highest-priority moderation lane under §6, with a one-hour response target.

Because there is no recording, a moderator answering a call report acts on the account's history,
the reporter's account, the call metadata and the reporter's own description. **Moderators are
instructed to resolve that uncertainty in favour of the person who reported.**

A ban, suspension or video restriction issued against an account **ends any call that account is in
at that moment.**

### 9.7 If a minor is found on a call

Any report that a participant may be under 18 is treated under §6 as a child-safety matter — the
urgent lane — and the account's calling access is removed **before** the investigation, not after.

---

## 10. Workflow Owners

| Workflow | Owner |
|---|---|
| Policy updates | Project owner (James Scott Bowser) |
| Day-to-day moderation decisions | Fulfillment admin (Benjamin Osei), escalates ambiguous cases to project owner |
| Legal review before each phase that expands social surfaces | External counsel (to be engaged before Phase 6) |
| Incident response | Project owner + fulfillment admin |

---

## 11. Change Log

| Date | Change | Approved by |
|---|---|---|
| 2026-10-19 | Initial policy sign-off; minimum age 13; credit-card micro-charge consent | James Scott Bowser |
| 2026-11-30 | §5.1 added: the approved identity-verification tier, naming the three adults-only capabilities it gates and the six derived facts stored. The old §5 permitted ID data only "for prize comps" while verification also gates video calling. | Repository owner, on engineering's recommendation — **pending James Scott Bowser's counter-signature** |
| 2026-11-30 | §9 added: Audio and Video. The policy previously did not mention A/V at all while live calling was built. 18+ with no parental override, both sides verified, only inside an active match, per-call mutual consent, no recording, 90-day metadata retention, report ends the call. | Repository owner, on engineering's recommendation — **pending James Scott Bowser's counter-signature** |
| 2026-11-30 | §3 clarified: parental consent is recorded **per capability**, not as a single switch, and a minor's direct messages stay closed until messaging is specifically approved. | Repository owner, on engineering's recommendation — **pending James Scott Bowser's counter-signature** |
| 2026-11-30 | §6 response-time commitment recorded: 1 hour to a moderator claiming an urgent item (child-safety, live A/V), 24 hours high, 72 normal, 7 days low, and 72 hours for an appeal decision. | Repository owner, on engineering's recommendation — **pending James Scott Bowser's counter-signature** |

> **About the 2026-11-30 rows.** They were adopted on the instruction of the repository owner, who
> asked for the recommended option on every open item so that no phase stayed blocked. The
> alternatives considered are in [../rules/DECISIONS-PENDING.md](../rules/DECISIONS-PENDING.md).
> They are **not** James Scott Bowser's signature and do not claim to be.

Updates to this policy require a new row above with the explicit reason for the change.
