# Video calling — runbook

> The operating document for player-to-player A/V. It implements `content/adr/0007-video-calling.md`
> and the drafted §9 of `content/policy/child-safety.md`.
>
> **Both are adopted as of 2026-11-30.** `FEATURE_VIDEO_CALLS` nonetheless stays off until a relay
> is deployed and identity verification is in service — see §0 below. The machine-checked half lives in `nextjs/lib/video/policy.ts` and is verified by
> `nextjs/lib/video/conformance.test.mjs` (`npm run test:rules`). Every number quoted here comes
> from that module, so changing one here without changing it there fails the suite.

---

## 0. Do not flip the flag yet

Four things must be true first. Three are not engineering.

| | Gate | Status |
|---|---|---|
| 1 | **ADR-0007 accepted** | ✅ **Accepted 2026-11-30.** |
| 2 | **`child-safety.md` §9 (Audio and Video) signed** | ✅ **Adopted 2026-11-30** — the draft is now §9 of the policy. |
| 3 | **Identity verification in service** | §5.1 adopted 2026-11-30, naming the tier and what it stores. Still needs `PERSONA_API_KEY`. |
| 4 | **A TURN relay deployed** | Supported in code, nothing provisioned. §4 below. |

The governance gate is closed: the policy now says what A/V is and who may use it. What holds the
flag off is operational — a relay, and verification in service. A call that cannot connect, or
cannot verify who is on it, should not be offered.

While the flag is off, five endpoints answer `404`:

```
/api/video/request   /api/video/accept   /api/video/signal
/api/video/live      /api/video/ice
```

Two answer regardless of the flag, on purpose:

```
/api/video/end   /api/video/decline
```

Turning the flag off is an emergency stop. An emergency stop that leaves people unable to hang up,
with sessions stuck open in the database, is not a safety control.

---

## 1. Who can call whom

Every one of these is checked server-side on **both** sides, at request **and** again at accept —
a sanction can land between the ring and the answer.

- **18+.** No exception, no parental override.
- **A live identity verification**, on both parties.
- **Both in the same `active` match.** There is no directory and no calling from a profile.
- **Neither has blocked the other.**
- **No `video-ban`, `suspension` or `ban`** on either account.

A refusal about the *other* player is deliberately generic — "Your opponent cannot take video
calls. You can still use match chat." The caller must not be able to learn an opponent's age,
verification state or sanctions by trying to ring them.

---

## 2. The call, step by step

| Step | What happens | State |
|---|---|---|
| Caller presses call | Caller's consent recorded with timestamp and IP; callee is rung on the match's private channel | `requested` |
| Callee accepts | Consent recorded; gates re-checked | `connecting` at 2/2 |
| SDP + ICE exchanged | Server forwards signalling only, 16 KB cap per message | `connecting` |
| Media flows | Client reports it; **refused unless the session is `connecting`** | `live` |
| Either hangs up | Audited with duration | `ended` |

**The ring expires in 45 seconds** — the number the callee is shown — plus ten seconds for clock
skew and no more. It previously allowed four ring timeouts: three minutes on a request the callee
had been told expired in forty-five seconds.

**`live` is only reachable from `connecting`.** This is the single most important transition in the
system: the stored record is the evidence that consent preceded the camera, so a caller must not be
able to drive their own session from `requested` straight to `live` and leave an audit trail saying
the other side agreed.

A call never outlives its match — finishing or resigning a game ends any open call.

---

## 3. Nothing is recorded

The stream is peer-to-peer and never reaches our servers. There is no recording, no transcript, no
still frame, no audio — and no technical ability to produce one. The server sees only SDP and ICE
candidates, which it forwards on the match's private Pusher channel (ADR-0004), size-capped so the
signalling channel cannot be used as a side chat.

**What is kept, exhaustively:** session id, match id, the two participant ids, each side's consent
timestamp and IP, status, started/ended timestamps, who ended it, why, and any report ids.

**For 90 days**, then purged — `POST /api/video/retention` (admin session; `GET` reports what would
go without deleting anything). Sessions attached to a report are never purged: evidence outlives the
window. Every run is audited. It is deliberately a request rather than a background timer, because
a retention job nobody watches is how a retention promise quietly becomes untrue in either
direction.

---

## 4. The relay

STUN alone fails for symmetric NAT and many mobile carriers — roughly **one peer pair in eight**.

Preferred production setup is **coturn with REST auth**:

```
TURN_URLS=turn:turn.sphereofkings.com:3478,turns:turn.sphereofkings.com:5349
TURN_SECRET=<the coturn static-auth-secret>
```

Credentials are then minted per call as `<expiry>:<playerId>` + base64 HMAC-SHA1, valid for two
hours. The player id is in the username on purpose: a relay session can be traced back to an
account in coturn's own logs, which is what makes abuse response possible at all. A leaked
credential expires on its own.

Static credentials (`TURN_USERNAME` + `TURN_CREDENTIAL`) also work and are worse — they do not
expire and are not traceable to an account.

With neither set, `hasRelay` is false and the client **says so** instead of spinning. That is an
advisory, not a gate: a pair that can connect directly still should.

---

## 5. Moderation

With no recording, metadata is the whole of what a moderator has.

- **A report from inside a call ends the call immediately** and files as `urgent` — the one-hour
  lane in `child-safety.md` §6, the same rota as decision item 9. The reporter is not left in the
  call waiting for a human.
- **`/admin/trust/calls`** shows calls in progress and recent ones: who, consent state, duration,
  how each ended, which were reported, and which records are past retention. Before this page the
  data existed and nothing read it, so a moderator with an hour to act could not see whether the
  call was still running.
- **A ban, suspension or video-ban ends any call the account is in**, at the moment it is issued,
  and the count is recorded on the sanction's audit event. A ban that leaves the banned account
  talking to somebody is not a ban.

---

## 6. The dry run, before this is called done

With the flag on in staging, two verified adult test accounts, and a relay configured:

1. Start a match between them. Confirm the call control appears for both, and **not** on a profile.
2. Ring, and let it expire. Confirm it cannot be accepted afterwards.
3. Ring and accept. Confirm the camera opens on **neither** side until the second acceptance.
4. Try `POST /api/video/live` on a `requested` session. It must answer 409.
5. Try `POST /api/video/end` with a session id from a third account. It must refuse, and the audit
   log must not name that account as having ended anything.
6. Report from inside the call. The call must drop on both sides and the report must appear as
   `urgent` in `/admin/reports` within seconds.
7. Issue a `video-ban` to one account while a second call is live. The call must drop.
8. Finish the match while a call is live. The call must drop.
9. Check `/admin/trust/calls` shows all of the above with the right consent counts and durations.
10. Run `POST /api/video/retention` and confirm reported sessions survive it.

Steps 2–8 are covered by the conformance suite at the policy level; the dry run is what confirms
the wiring. **Step 9 and 10 are the ones nobody will think to check later.**

---

## 7. Known gaps

Reported as "open" by `npm run test:rules` rather than hidden:

- **No TURN relay is provisioned** — ops. The one thing between this and a live call.
- **The signalling path has not been load-tested.** Nothing has measured what concurrent calls cost
  in Pusher messages, and the plan asks for it before launch.
