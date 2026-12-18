# Moderation runbook

> The operating document for `/admin/reports`. It implements
> `content/policy/child-safety.md` §6 (Moderation) and §7 (Blocking and Reporting). That policy is
> owner-approved; **if this runbook disagrees with it, this runbook is wrong.**
>
> The machine-checked half lives in `nextjs/lib/trust/moderation-policy.ts` and is verified by
> `nextjs/lib/trust/moderation.test.mjs` (`npm run test:rules`). Every number quoted below comes
> from that module, so changing a number here without changing it there will fail the suite.

---

## 0. Before this phase is live

**Resolved 2026-11-30, except for one address.**

1. **The named moderator** was already in the signed policy: `child-safety.md` §10 makes the
   fulfillment admin the owner of day-to-day moderation decisions, escalating ambiguous cases to
   the project owner. Item 9 was asking a question the policy had answered.
2. **The response-time commitment** is now recorded in `child-safety.md` §6 — 1 hour to a
   moderator claiming an urgent item, 24 hours high, 72 normal, 7 days low, 72 hours for an
   appeal — and measured in the queue header.
3. **`MODERATION_NOTIFY_EMAIL` is still unset**, and it is the one thing here that cannot be
   chosen from inside the repository. It should be a shared inbox rather than a personal address,
   so the rota can change without a deploy.

Until that variable is set the platform **sends no moderation email at all**. Reports are still
filed, triaged and enforceable, but nobody is told they arrived — the queue is seen only by
whoever opens `/admin/reports`. That is the one thing about this phase that code cannot fix.

---

## 1. What lands in the queue

| Source | How it gets there |
|---|---|
| A player's **Report** button | `POST /api/reports` → `lib/trust/reports.ts` |
| An **automatic §6 review** | any direct message between a minor and an adult (below) |
| A **pile-on** | 3 distinct complainants with open reports against one account auto-escalates it |

A report is not just a row. At filing time the platform resolves **who it is about** (so a sanction
is possible at all), **snapshots the evidence** (so it cannot be edited away afterwards), and
**rate-limits** the reporter to 12 a day and one per subject per day, so reporting cannot be used
as a weapon.

A **video-session** report also **ends the call immediately**. The reporter is not left in it
waiting for a human.

### The automatic review (§6)

> "Any text message between a minor and an adult triggers an automatic review."

This is unconditional and it is deliberately not about the words. Perspective API scores
hostility; the risk this sentence exists for reads as perfectly polite to a classifier. So the
trigger is *who is talking*:

- exactly one side a minor → a review is queued, **high** priority
- the automated pass also flagged the text → **urgent**
- the message was blocked outright → nothing to review, no item
- adult↔adult, minor↔minor → no item

It is filed under `system:auto-review`, one item per conversation per day (a moderator reads the
thread either way, and one item per message is a queue nobody reads). The account put under review
is the **adult** side. Nobody is notified when such an item is resolved, because nobody reported it.

---

## 2. Triage and the response commitment

The queue sorts itself: urgent first, then oldest. Anything past its target and still unclaimed
shows as **overdue** in the queue header.

| Lane | What lands there | Target to a human **claiming** it |
|---|---|---|
| **Urgent** | child-safety (`age`) reports · any live video report · flagged messages to a minor | **1 hour** |
| **High** | harassment · inappropriate content · every minor↔adult message | 24 hours |
| **Normal** | impersonation · cheating · anything uncategorised | 72 hours |
| **Low** | spam | 7 days |

The target is to **claiming**, not to resolving. Claiming is the "I have this" button; it exists so
two moderators do not act on the same report and so the clock stops honestly.

**Appeals: a decision within 72 hours.** An appeal is a player disputing a restriction already in
force, so the clock matters as much as it does on the way in.

Uncategorised free text lands in **normal**, never at the bottom. A reporter who could not find
the right box has not thereby waived their complaint.

---

## 3. Deciding

§6 gives a moderator three actions. All three exist:

| Action | Button | What it actually does |
|---|---|---|
| **Redact** | `Redact` | Removes the content, leaves the account alone. The message body is replaced with a marker and its status set to `blocked`, which drops it out of every reader's thread at once. The original is kept in `redactedBody` for the audit trail and any appeal; it is never shown to a player. For a profile report it clears the bio. Available for messages, threads and profiles — **not** yet for match chat, calls or creations, where the button is hidden rather than offered and doing nothing. |
| **Suspend** (and the rest of the ladder) | `Apply restriction` | Creates a **sanction row**, which is what every capability gate reads. Warning · chat-mute · video-ban · match-ban · tournament-ban · suspension · ban. A reason of at least five characters is required because the player is emailed it. |
| **Dismiss** | `Dismiss` | Resolves with no action and no restriction. The reporter is told it was looked at. |

Redaction does not resolve the report — redact first, then decide — and both steps are audited.

### Defaults, and why

| Sanction | Default | Reasoning |
|---|---|---|
| Warning | no expiry | It does not restrict anything; it accumulates toward the next step |
| Chat mute | 3 days | The lightest real restriction |
| Match ban | 7 days | |
| Suspension | 7 days | Losing the whole account is heavier than losing one surface, so it must not outlast them |
| Video ban | 30 days | |
| Tournament ban | 30 days | Long enough to miss an event |
| Ban | permanent | |

Everything except a warning and a ban **expires by itself**. An indefinite restriction nobody
remembers to lift is a ban by neglect, and the suite enforces that.

The queue preselects a step from the account's live strike count. It is a suggestion; the
moderator picks.

### Reports with no account attached

A `creation` or bare `message` report may not resolve to an offender. The controls say so, and
choosing a restriction anyway writes a loud `report.unenforceable` audit event rather than letting
a moderator believe they acted.

---

## 4. Blocking (§7)

Separate from reporting and entirely self-service: every profile carries a **Block** button beside
**Report**, and the report form offers "also block this player". Blocking is instant, mutual for
visibility purposes (`isBlockedEitherWay` gates messages and challenges both ways), reversible from
the same button — and **the blocked player is never told**. Nothing in the moderation flow notifies
them either.

---

## 5. The dry run, before this is called done

On staging, with `MODERATION_NOTIFY_EMAIL` pointed at a real inbox:

1. File a report from one account about another. Confirm it appears with the right priority, the
   evidence snapshot is there, and the email arrives.
2. Send a message between a minor-aged and an adult-aged test account. Confirm an automatic
   §6 item appears with no human reporter.
3. **Claim** it. Confirm the overdue clock stops.
4. **Redact** a message. Confirm it leaves the thread for *both* sides and that
   `report.redacted` is in the audit log with a count.
5. **Suspend** the account. Sign in as it: the sign-in must be refused with the moderator's reason
   and a link to appeal.
6. **Appeal** from that account, then **overturn** the appeal. The sanction must lift and the
   account must sign in again.
7. Read every email that arrived in order and check it reads like a person wrote it.

Steps 1–6 are code and are covered by the suite. Step 7 is why this phase has a human gate.

---

## 6. Known gaps

Reported as "open" by `npm run test:rules` rather than hidden:

- **No image moderation provider.** §6 step 1 names AWS Rekognition or Hive; `moderateImage()` is
  a stub. Nothing uploads a user image today — §3 blocks minors from the public gallery entirely,
  which is what satisfies §6's second minor-interaction bullet — so nothing is going unmoderated.
  A provider must be chosen before the first upload surface opens (Phase 7 merch artwork).
- **Redaction does not reach** match chat, video sessions or published creations.
- **`MODERATION_NOTIFY_EMAIL` is unset** — §0, above. The moderator and the targets are settled.
