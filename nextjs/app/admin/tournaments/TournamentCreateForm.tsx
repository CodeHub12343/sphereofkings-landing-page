"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import { createTournamentAction } from "./actions";

export default function TournamentCreateForm({ paidAllowed = false }: { paidAllowed?: boolean }) {
  const [state, formAction, pending] = useActionState(
    createTournamentAction, {} as { error?: string; ok?: boolean; slug?: string },
  );
  const router = useRouter();
  if (state?.ok && state.slug) {
    setTimeout(() => router.push(`/tournaments/${state.slug}`), 300);
  }
  return (
    <Form action={formAction}>
      <Row>
        <Field>
          <label>Name</label>
          <input name="name" required maxLength={80} />
        </Field>
        <Field>
          <label>Slug</label>
          <input name="slug" required pattern="^[a-z0-9-]{3,60}$" placeholder="e.g. autumn-cup-2026" />
        </Field>
      </Row>
      <Row>
        <Field>
          <label>Game</label>
          <select name="game" defaultValue="royal-checkers">
            <option value="royal-checkers">Royal Checkers</option>
            <option value="imperial-kings">Imperial Kings</option>
          </select>
        </Field>
        <Field>
          <label>Size</label>
          <select name="size" defaultValue="16">
            <option>4</option><option>8</option><option>16</option><option>32</option>
          </select>
        </Field>
        <Field>
          <label>Region</label>
          <select name="region" defaultValue="global">
            <option value="global">Global</option>
            <option value="na">North America</option>
            <option value="sa">South America</option>
            <option value="eu">Europe</option>
            <option value="africa">Africa</option>
            <option value="asia">Asia</option>
            <option value="oceania">Oceania</option>
          </select>
        </Field>
      </Row>
      <Row>
        <Field>
          <label>Registration opens</label>
          <input name="registrationOpensAt" type="datetime-local" required />
        </Field>
        <Field>
          <label>Registration closes</label>
          <input name="registrationClosesAt" type="datetime-local" required />
        </Field>
        <Field>
          <label>Starts</label>
          <input name="startsAt" type="datetime-local" required />
        </Field>
      </Row>
      <Field>
        <label>Description (optional)</label>
        <textarea name="description" rows={3} maxLength={2000} />
      </Field>

      <Legend>Entry and prizes</Legend>
      {paidAllowed ? (
        <Note>
          Any fee makes this a paid, prize-bearing competition: 18+, identity verification required,
          and the excluded-jurisdiction list applies. The rules page is generated from these
          settings, and entrants accept that exact version.
        </Note>
      ) : (
        <Locked>
          <strong>Entry is free. Prizes are non-cash.</strong> ADR-0003 (accepted, 2026-10-19) holds
          paid competition until three things exist: external legal review per jurisdiction, written
          Stripe approval to run prize contests, and a tax reporting workflow. Stripe&rsquo;s
          acceptable-use policy restricts prize contests, and a suspension would freeze shop revenue
          too. Describe the prize below instead — free product, a shop discount code, or the title.
        </Locked>
      )}
      <Row>
        <Field>
          <label>Entry fee (USD)</label>
          <input
            name="entryFee" type="number" min="0" step="0.5" defaultValue="0"
            disabled={!paidAllowed}
            title={paidAllowed ? undefined : "Locked at $0 by ADR-0003"}
          />
        </Field>
        <Field>
          <label>Prize pool (USD, blank = from fees)</label>
          <input
            name="prizePool" type="number" min="0" step="1" placeholder={paidAllowed ? "auto" : "n/a"}
            disabled={!paidAllowed}
            title={paidAllowed ? undefined : "Locked at $0 by ADR-0003"}
          />
        </Field>
      </Row>
      <Row>
        <Field>
          <label>Non-cash prize (optional)</label>
          <input name="prizeDescription" maxLength={500} placeholder="e.g. a signed Collector's sphere" />
        </Field>
        <Field>
          <label>Prize sponsor (optional)</label>
          <input name="prizeSponsor" maxLength={120} />
        </Field>
      </Row>
      <Row>
        <Field>
          <label>Rating floor (optional)</label>
          <input name="minRating" type="number" min="0" max="3000" placeholder="none" />
        </Field>
        <Field>
          <label>Rating ceiling (optional)</label>
          <input name="maxRating" type="number" min="0" max="3000" placeholder="none" />
        </Field>
      </Row>
      <Check>
        <label>
          <input type="checkbox" name="verifiedOnly" /> Require identity verification (forced on for
          paid events)
        </label>
        {paidAllowed && (
          <label>
            <input type="checkbox" name="freeEntryAvailable" /> Offer a free alternative method of
            entry alongside the paid one
          </label>
        )}
      </Check>
      {state?.error && <Err>{state.error}</Err>}
      {state?.ok && <Ok>Created — opening tournament…</Ok>}
      <Submit disabled={pending}>{pending ? "Creating…" : "Create"}</Submit>
    </Form>
  );
}

const Form = styled.form`
  display:flex;flex-direction:column;gap:12px;
  padding:16px;background:var(--bg2,#0d0b08);
  border:1px solid var(--border,#2a2218);border-radius:8px;max-width:720px;
`;
const Row = styled.div`display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;`;
const Field = styled.div`
  display:flex;flex-direction:column;gap:4px;
  label{font-size:12px;color:var(--text-muted,#a89880);text-transform:uppercase;letter-spacing:.05em;}
  input,select,textarea{
    background:var(--bg3,#111009);color:var(--text,#f5f0e8);
    border:1px solid var(--border,#2a2218);border-radius:5px;padding:7px 9px;font-size:13px;font-family:inherit;
  }
`;
const Locked = styled.p`
  margin:0;padding:10px 12px;border-radius:7px;font-size:11.5px;line-height:1.6;
  color:var(--text-muted,#a89880);background:rgba(240,192,64,.06);
  border:1px solid rgba(240,192,64,.3);
  strong{color:var(--gold-light,#f0c040);}
`;
const Legend = styled.h3`
  margin:14px 0 0;font-family:'Cinzel',serif;font-size:12px;letter-spacing:.12em;
  text-transform:uppercase;color:var(--gold,#c9a227);
`;
const Note = styled.p`
  margin:0;font-size:11.5px;line-height:1.6;color:var(--text-muted,#a89880);
`;
const Check = styled.div`
  display:grid;gap:6px;
  label{display:flex;gap:8px;align-items:flex-start;font-size:12.5px;color:var(--text,#f5f0e8);
        line-height:1.5;}
  input{margin-top:2px;}
`;
const Submit = styled.button`
  align-self:flex-start;background:var(--gold,#c9a227);color:#000;border:none;border-radius:6px;
  padding:9px 14px;font-size:14px;font-weight:600;cursor:pointer;
  &:hover{background:var(--gold-light,#f0c040);} &:disabled{opacity:.6;}
`;
const Err = styled.div`
  padding:8px;border-radius:5px;color:var(--status-urgent,#ff6b7a);
  background:rgba(255,107,122,.08);border:1px solid var(--status-urgent,#ff6b7a);font-size:13px;
`;
const Ok = styled.div`
  padding:8px;border-radius:5px;color:var(--status-online,#4fb07d);
  background:rgba(79,176,125,.08);border:1px solid var(--status-online,#4fb07d);font-size:13px;
`;
