# Identity verification — setup and operations

Referenced from `lib/verification/persona.ts`. Read this before setting any credential.

---

## 0. Do not set the credentials yet

Identity verification is **blocked on an owner decision**, not on engineering.

`content/policy/child-safety.md` §5 says Sphere of Kings does not collect *"facial, biometric, or
ID data (unless a future verification tier is approved for prize comps)"*. Persona collects exactly
that, and the build uses it to gate video calling as well as prize competition — which §5 did not
contemplate.

**Setting `PERSONA_API_KEY` before §5 is amended puts the platform outside its own signed
child-safety policy.** The decision is written up as item 6 in
[`content/rules/DECISIONS-PENDING.md`](../content/rules/DECISIONS-PENDING.md).

Everything below is ready to run the moment that is signed.

---

## 1. What this is for

Three capabilities require a verified identity, and nothing else does:

| Capability | Why verification |
|---|---|
| Video calling | Both parties, 18+. The highest-risk surface on the platform |
| Paid tournament entry | Money in; jurisdiction must be known |
| Receiving a prize | Money out; paid to a named, verified account holder |

A player who never wants those three never sees a verification prompt.

---

## 2. What is stored, and what is not

**Stored by Sphere of Kings** — six fields, on `playerVerifications`:

- over 18 (true/false)
- over 21 (true/false) — reserved, no gate uses it
- country code (ISO-3166-1 alpha-2)
- name matched the account (true/false)
- date verified
- re-check due (24 months out)

**Never stored by Sphere of Kings:** the document image, the selfie, the document number, the full
date of birth, the address. Those stay with the provider under their retention policy.

The player is told this on `/me/verify` in plain words, before they start.

---

## 3. Provider setup

```bash
PERSONA_API_KEY=            # server-side key
PERSONA_TEMPLATE_ID=        # itmpl_... the inquiry template
PERSONA_WEBHOOK_SECRET=     # wbhsec_... signature secret
PERSONA_ENVIRONMENT_ID=     # optional: pins sandbox vs production
```

1. Build an inquiry template that collects **government ID + selfie** and returns a birthdate and a
   country. Nothing more — the template defines what the provider asks for, and asking for more
   than §2 lists creates data we have promised not to hold.
2. Register the webhook at `POST https://your-site/api/verification/persona/webhook`, subscribed to
   the `inquiry.*` events.
3. Set the four variables and redeploy.

**Sandbox first.** With a sandbox key the whole flow runs end to end against the provider's test
documents, which is the right place to confirm the template returns what §2 expects.

---

## 4. How the flow works

```
player presses Verify on /me/verify
      ↓
POST /api/verification/start      row written, inquiry created, one-time link minted
      ↓
provider's hosted flow            ID + selfie, never touching our servers
      ↓
POST /api/verification/persona/webhook
      signature verified BEFORE the body is parsed
      ↓
outcome applied                   approved / declined / needs-review
      ↓
/me/verify polls and updates; the badge appears on the profile
```

Three things worth knowing:

- **The link is one-time.** A leaked URL is inert after first use.
- **The webhook is verified first.** `Persona-Signature` is an HMAC over `timestamp.body` with a
  five-minute replay window. An unsigned payload never touches a trust row.
- **Outcomes are idempotent.** The provider retries on any non-2xx; replaying the same outcome does
  not re-notify or re-audit.

### The age cross-check

If an account that declared itself adult verifies as **under 18**, the verification is **held for
human review**, not auto-approved and not auto-declined. A typo should not nuke an account, and a
lie must not keep adult capabilities. Held cases appear at `/admin/trust`.

---

## 5. Mock mode

With no credentials set, the flow runs locally through `/me/verify/simulate`, which lets you choose
the outcome. That page **returns 404 the moment real credentials exist**, so there is no path to
self-approve on production.

Use it to exercise the gates — video calling, paid entry, prize payout — without a provider
account. Nothing in the UI claims to have verified anyone while it is in use.

---

## 6. Day-to-day operations

| Where | What |
|---|---|
| `/admin/trust` | Verifications held for review, and recent activity |
| `/admin/trust` → approve / decline | A human verdict on a held case, audited with the admin's id |
| `POST /api/verification/reconcile` | Re-pulls every in-flight inquiry from the provider — the safety net for a webhook lost while the site was down |

**Cost.** The provider bills per inquiry. Because verification gates video calling, every player
who wants to make a call costs a verification. That is a product-economics decision, not a
technical one; the gate is one entry in `LEVEL_REQUIRED` in `lib/trust/policy.ts` if it should move.

---

## 7. Deletion

A player may ask for their verification record to be deleted. Deleting it removes the verified
badge and every capability it unlocked — video calling, paid entry, prize eligibility — which is
the honest consequence and should be said when they ask.

`child-safety.md` §8 gives 30 days for deletion requests. The provider holds its own copy under its
own retention policy; a full deletion request has to go to both.
