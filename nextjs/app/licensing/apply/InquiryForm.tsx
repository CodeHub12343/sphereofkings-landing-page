"use client";

import { useState } from "react";
import styled from "styled-components";
import {
  FBanner, FField, FLabel, FInput, FSelect, FTextarea, FBtnGold,
} from "@/components/feature/primitives";

const INTERESTS = [
  "Licensing partnership",
  "An exclusive product collection",
  "Promotional merchandise",
  "A custom prototype",
  "Distribution",
  "Something else",
];

export default function InquiryForm({
  categories,
}: { categories: { id: string; name: string }[] }) {
  const [f, setF] = useState({
    fullName: "", brandName: "", email: "", role: "",
    categoryId: "", interest: "", vision: "",
  });
  const [err, setErr] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const set = (k: keyof typeof f) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setF({ ...f, [k]: e.target.value });

  const badEmail = touched && !!f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    setErr(null);
    if (!f.fullName.trim()) return setErr("Tell us your name.");
    if (!f.brandName.trim()) return setErr("Which brand or company do you represent?");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) {
      return setErr("That email address does not look right.");
    }
    if (!f.role.trim()) return setErr("What is your role there?");
    if (!f.interest) return setErr("Choose what you are interested in.");
    if (f.vision.trim().length < 20) {
      return setErr("A sentence or two about what you have in mind, please.");
    }

    setBusy(true);
    try {
      const res = await fetch("/api/licensing/inquiry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(f),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(data.error ?? "Something went wrong. Try again."); return; }
      setSent(true);
    } catch {
      setErr("We could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <FBanner $tone="success" role="status">
        <strong>Thank you — that reached us.</strong> Someone will read it properly and
        write back. If what you described fits, the next thing you see will be ten concepts
        designed for you, shown to you privately before anyone else.
      </FBanner>
    );
  }

  return (
    <Form onSubmit={submit} noValidate>
      {err ? <FBanner $tone="danger" role="alert">{err}</FBanner> : null}

      <Two>
        <FField>
          <FLabel htmlFor="l-name">Your name</FLabel>
          <FInput id="l-name" value={f.fullName} onChange={set("fullName")}
                  autoComplete="name" $invalid={touched && !f.fullName.trim()} />
        </FField>
        <FField>
          <FLabel htmlFor="l-brand">Brand or company</FLabel>
          <FInput id="l-brand" value={f.brandName} onChange={set("brandName")}
                  autoComplete="organization" $invalid={touched && !f.brandName.trim()} />
        </FField>
      </Two>

      <Two>
        <FField>
          <FLabel htmlFor="l-email">Business email</FLabel>
          <FInput id="l-email" type="email" value={f.email} onChange={set("email")}
                  onBlur={() => setTouched(true)} autoComplete="email"
                  $invalid={badEmail} aria-invalid={badEmail || undefined} />
        </FField>
        <FField>
          <FLabel htmlFor="l-role">Your role</FLabel>
          <FInput id="l-role" value={f.role} onChange={set("role")}
                  placeholder="Brand owner, licensing manager, agent…"
                  $invalid={touched && !f.role.trim()} />
        </FField>
      </Two>

      <Two>
        <FField>
          <FLabel htmlFor="l-cat">Industry (optional)</FLabel>
          <FSelect id="l-cat" value={f.categoryId} onChange={set("categoryId")}>
            <option value="">—</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </FSelect>
        </FField>
        <FField>
          <FLabel htmlFor="l-int">What interests you</FLabel>
          <FSelect id="l-int" value={f.interest} onChange={set("interest")}
                   $invalid={touched && !f.interest}>
            <option value="">Choose one…</option>
            {INTERESTS.map((i) => <option key={i} value={i}>{i}</option>)}
          </FSelect>
        </FField>
      </Two>

      <FField>
        <FLabel htmlFor="l-vision">What would you like us to make?</FLabel>
        <FTextarea id="l-vision" value={f.vision} onChange={set("vision")}
                   placeholder="The characters, teams, places or products you hold, and what you imagine on a sphere."
                   $invalid={touched && f.vision.trim().length < 20} />
        <Hint>{f.vision.trim().length} characters · a couple of sentences is plenty.</Hint>
      </FField>

      <FBtnGold type="submit" disabled={busy}>
        {busy ? "Sending…" : "Send it"}
      </FBtnGold>
    </Form>
  );
}

const Form = styled.form`
  display: flex; flex-direction: column; gap: 4px; max-width: 620px;
`;

const Two = styled.div`
  display: grid; gap: 14px; grid-template-columns: 1fr 1fr;
  @media (max-width: 560px) { grid-template-columns: 1fr; }
`;

const Hint = styled.p`margin:0;color:#8a7c66;font-size:0.78rem;`;
