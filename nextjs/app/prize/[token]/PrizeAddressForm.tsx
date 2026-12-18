"use client";

import { useState } from "react";
import styled from "styled-components";

/* The parent enters the address here and nowhere else. No account, no
 * sign-in: the one-time link in the email is the authorisation, and the
 * person we are asking is deliberately not a user of the platform. */

const FIELDS = [
  { key: "name", label: "Name for the parcel", required: true },
  { key: "line1", label: "Street address", required: true },
  { key: "line2", label: "Flat, apartment or building (optional)", required: false },
  { key: "city", label: "Town or city", required: true },
  { key: "state", label: "County, state or province (optional)", required: false },
  { key: "postal", label: "Postcode or ZIP", required: true },
  { key: "country", label: "Country (two-letter code, e.g. GB or US)", required: true },
] as const;

type Key = (typeof FIELDS)[number]["key"];

export default function PrizeAddressForm({ token }: { token: string }) {
  const [values, setValues] = useState<Record<Key, string>>({
    name: "", line1: "", line2: "", city: "", state: "", postal: "", country: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "sent" | "declined">("idle");

  const complete = FIELDS.every((f) => !f.required || values[f.key].trim().length >= 2);

  const submit = async (decline = false) => {
    setBusy(true); setError(null);
    const res = await fetch("/api/prize/address", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        decline
          ? { token, decline: true }
          : { token, address: { ...values, country: values.country.trim().toUpperCase() } },
      ),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError((data as { error?: string }).error ?? "That did not go through.");
      return;
    }
    setState(decline ? "declined" : "sent");
  };

  if (state === "sent") {
    return (
      <Ok>
        Thank you — that is all we needed. We will post the prize and then delete the address.
      </Ok>
    );
  }
  if (state === "declined") {
    return (
      <Ok>
        Understood, nothing will be sent and nobody will ask again. The title and badge your child
        won stay on their profile.
      </Ok>
    );
  }

  return (
    <Wrap>
      {FIELDS.map((f) => (
        <Field key={f.key}>
          <label htmlFor={`addr-${f.key}`}>{f.label}</label>
          <input
            id={`addr-${f.key}`}
            value={values[f.key]}
            autoComplete={autoCompleteFor(f.key)}
            maxLength={f.key === "country" ? 2 : 120}
            onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
          />
        </Field>
      ))}
      {error && <Err>{error}</Err>}
      <Row>
        <Primary onClick={() => submit(false)} disabled={busy || !complete}>
          {busy ? "Sending…" : "Send the prize to this address"}
        </Primary>
        <Secondary onClick={() => submit(true)} disabled={busy}>
          No thank you
        </Secondary>
      </Row>
    </Wrap>
  );
}

function autoCompleteFor(key: Key): string {
  switch (key) {
    case "name": return "name";
    case "line1": return "address-line1";
    case "line2": return "address-line2";
    case "city": return "address-level2";
    case "state": return "address-level1";
    case "postal": return "postal-code";
    case "country": return "country";
  }
}

const Wrap = styled.div`display:flex;flex-direction:column;gap:12px;margin-top:26px;`;
const Field = styled.div`
  display:flex;flex-direction:column;gap:5px;
  label{font-size:12.5px;color:var(--text-muted,#a89880);}
  input{
    background:var(--bg2,#0d0b08);color:var(--text,#f5f0e8);
    border:1px solid var(--border,#2a2218);border-radius:7px;
    padding:10px 12px;font-size:15px;font-family:inherit;
  }
  input:focus{outline:none;border-color:var(--gold,#c9a227);}
`;
const Row = styled.div`display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;`;
const Primary = styled.button`
  background:var(--gold,#c9a227);color:#000;border:none;border-radius:7px;
  padding:12px 16px;font-size:15px;font-weight:600;cursor:pointer;
  &:disabled{opacity:.5;cursor:not-allowed;}
`;
const Secondary = styled.button`
  background:transparent;color:var(--text-muted,#a89880);
  border:1px solid var(--border,#2a2218);border-radius:7px;
  padding:12px 16px;font-size:14px;cursor:pointer;
  &:disabled{opacity:.5;cursor:not-allowed;}
`;
const Err = styled.div`
  padding:9px 11px;color:var(--status-urgent,#ff6b7a);background:rgba(255,107,122,.08);
  border:1px solid var(--status-urgent,#ff6b7a);border-radius:7px;font-size:13.5px;
`;
const Ok = styled.div`
  margin-top:26px;padding:16px;color:var(--status-online,#4fb07d);
  background:rgba(79,176,125,.08);border:1px solid var(--status-online,#4fb07d);
  border-radius:8px;font-size:14.5px;line-height:1.7;
`;
