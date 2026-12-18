"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import styled from "styled-components";
import {
  FInput, FTextarea, FSelect, FLabel, FField, FBanner, FBtnGold,
} from "@/components/feature/primitives";

const CATEGORIES = [
  "Strategy", "Puzzle", "Educational", "Family",
  "Adventure", "Memory", "Sports", "Other",
] as const;

const MAX_FILES = 10;

interface Uploaded { id: string; filename: string; url: string; bytes: number }

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "error"; message: string; field?: string }
  | { kind: "done"; message: string; alreadySubmitted: boolean; needsConfirmation: boolean };

/**
 * Entry form for the Spherical Game Invention Challenge.
 *
 * Every field the brief specifies is here and required, except the
 * supporting files, which are optional — an inventor with a good idea
 * and no sketch should still be able to enter.
 */
export default function InventForm({ open, closedReason }: { open: boolean; closedReason?: string }) {
  const [form, setForm] = useState({
    fullName: "", email: "", gameName: "", category: "Strategy",
    players: "", concept: "", rules: "", pieces: "", printing: "",
  });
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [ipDeclaration, setIpDeclaration] = useState(false);
  const [age13Plus, setAge13Plus] = useState(false);
  const [agreeRules, setAgreeRules] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const fileInput = useRef<HTMLInputElement>(null);

  const set = (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    if (picked.length === 0) return;
    setUploadError(null);
    setUploading(true);
    try {
      for (const file of picked) {
        if (files.length >= MAX_FILES) {
          setUploadError(`You can attach up to ${MAX_FILES} files.`);
          break;
        }
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result));
          r.onerror = () => reject(new Error("read failed"));
          r.readAsDataURL(file);
        });
        const res = await fetch("/api/contests/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dataUrl, filename: file.name }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setUploadError(data.error ?? `${file.name} could not be uploaded.`);
          continue;
        }
        setFiles((prev) => [...prev, {
          id: data.id, filename: data.filename, url: data.url, bytes: data.bytes,
        }]);
      }
    } catch {
      setUploadError("That file could not be read. Try a different one.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus({ kind: "sending" });
    try {
      const res = await fetch("/api/contests/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          assetUrls: files.map((f) => f.url),
          ipDeclaration, age13Plus, agreeRules,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus({
          kind: "error",
          message: data.error ?? "Something went wrong. Please try again.",
          field: data.field,
        });
        return;
      }
      setStatus({
        kind: "done",
        message: data.message ?? "Your invention is recorded.",
        alreadySubmitted: Boolean(data.alreadySubmitted),
        needsConfirmation: Boolean(data.needsConfirmation),
      });
    } catch {
      setStatus({
        kind: "error",
        message: "We could not reach the server. Check your connection and try again.",
      });
    }
  }

  if (status.kind === "done") {
    return (
      <FBanner $tone={status.alreadySubmitted ? "info" : "success"}>
        <strong>{status.alreadySubmitted ? "Already entered." : "Invention received."}</strong>{" "}
        {status.message}
        {status.needsConfirmation && (
          <p style={{ marginTop: 10 }}>
            Your entry does not count until you click the link in that email. If it
            does not arrive within a few minutes, check your spam folder.
          </p>
        )}
        <p style={{ marginTop: 10 }}>
          <Link href="/contests" style={{ color: "var(--gold-light,#f0c040)" }}>
            Back to the contests →
          </Link>
        </p>
      </FBanner>
    );
  }

  const err = status.kind === "error" ? status : null;

  return (
    <form onSubmit={submit} noValidate>
      {!open && (
        <FBanner $tone="info" style={{ marginBottom: 20 }}>
          <strong>Entries are not open yet.</strong>{" "}
          {closedReason ?? "The official rules are being finalised."}
        </FBanner>
      )}

      <fieldset disabled={!open || status.kind === "sending"} style={{ border: 0, padding: 0, margin: 0 }}>
        <Section>
          <SectionTitle>About you</SectionTitle>
          <Two>
            <FField>
              <FLabel htmlFor="i-name">Full name</FLabel>
              <FInput id="i-name" value={form.fullName} onChange={set("fullName")}
                      placeholder="Your full name" autoComplete="name" />
            </FField>
            <FField>
              <FLabel htmlFor="i-email">Email address</FLabel>
              <FInput id="i-email" type="email" required value={form.email}
                      onChange={set("email")} placeholder="you@example.com"
                      autoComplete="email" $invalid={err?.field === "email"}
                      aria-invalid={err?.field === "email" || undefined} />
            </FField>
          </Two>
          <Hint>One entry per person. We email you a link to confirm it.</Hint>
        </Section>

        <Section>
          <SectionTitle>Your invention</SectionTitle>
          <Two>
            <FField>
              <FLabel htmlFor="i-game">Name of your game</FLabel>
              <FInput id="i-game" value={form.gameName} onChange={set("gameName")}
                      placeholder="Give your invention a name"
                      $invalid={err?.field === "gameName"}
                      aria-invalid={err?.field === "gameName" || undefined} />
            </FField>
            <FField>
              <FLabel htmlFor="i-cat">Game category</FLabel>
              <FSelect id="i-cat" value={form.category} onChange={set("category")}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </FSelect>
            </FField>
          </Two>

          <FField>
            <FLabel htmlFor="i-players">Number of players</FLabel>
            <FInput id="i-players" value={form.players} onChange={set("players")}
                    placeholder="e.g. 2–4 players" $invalid={err?.field === "players"}
                      aria-invalid={err?.field === "players" || undefined} />
          </FField>

          <FField>
            <FLabel htmlFor="i-concept">Describe your spherical game board idea</FLabel>
            <FTextarea id="i-concept" value={form.concept} onChange={set("concept")}
                       placeholder="What makes your game unique? Why does it need to be a sphere?"
                       $invalid={err?.field === "concept"}
                      aria-invalid={err?.field === "concept" || undefined} />
          </FField>

          <FField>
            <FLabel htmlFor="i-rules">How do you play, and how do you win?</FLabel>
            <FTextarea id="i-rules" value={form.rules} onChange={set("rules")}
                       placeholder="Explain the rules, the turn order and the winning objective."
                       $invalid={err?.field === "rules"}
                      aria-invalid={err?.field === "rules" || undefined} />
          </FField>

          <FField>
            <FLabel htmlFor="i-pieces">Game pieces and accessories</FLabel>
            <FTextarea id="i-pieces" value={form.pieces} onChange={set("pieces")}
                       placeholder="Magnets, pegs, dice, moving pieces, cards…"
                       $invalid={err?.field === "pieces"}
                      aria-invalid={err?.field === "pieces" || undefined} />
          </FField>

          <FField>
            <FLabel htmlFor="i-print">How could your game be 3D printed?</FLabel>
            <FTextarea id="i-print" value={form.printing} onChange={set("printing")}
                       placeholder="Describe the physical design, the components and how they fit together."
                       $invalid={err?.field === "printing"}
                      aria-invalid={err?.field === "printing" || undefined} />
          </FField>
        </Section>

        <Section>
          <SectionTitle>Sketches and supporting files (optional)</SectionTitle>
          <Hint id="invention-files-hint">
            PNG, JPG, WEBP, GIF, PDF, STL, STEP, OBJ or 3MF. Up to {MAX_FILES} files.
          </Hint>
          <UploadRow>
            {/* The section title is a heading, not a label, so a screen
                reader reached this control with no name at all. id +
                aria-describedby ties it to the heading and the format
                hint the sighted user reads above it. */}
            <input ref={fileInput} id="invention-files" type="file" multiple
                   onChange={onFiles}
                   aria-label="Attach sketches and supporting files"
                   aria-describedby="invention-files-hint"
                   accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.stl,.step,.stp,.obj,.3mf"
                   style={{ color: "var(--text-muted,#a89880)", fontSize: 13 }} />
            {uploading && <Uploading>Uploading…</Uploading>}
          </UploadRow>
          {uploadError && (
            <FBanner $tone="danger" style={{ marginTop: 10 }} role="alert">{uploadError}</FBanner>
          )}
          {files.length === 0 ? (
            <Empty>No files attached. That is fine — a clear description is what we judge.</Empty>
          ) : (
            <FileList>
              {files.map((f) => (
                <li key={f.id}>
                  <span>{f.filename}</span>
                  <small>{(f.bytes / 1024).toFixed(0)} KB</small>
                  <RemoveBtn type="button"
                             onClick={() => setFiles((prev) => prev.filter((x) => x.id !== f.id))}>
                    Remove
                  </RemoveBtn>
                </li>
              ))}
            </FileList>
          )}
        </Section>

        <Section>
          <SectionTitle>Declarations</SectionTitle>
          <Check>
            <input type="checkbox" checked={ipDeclaration}
                   onChange={(e) => setIpDeclaration(e.target.checked)} />
            <span>
              This is my own original game concept, or I have permission to submit it.
              I keep ownership of my concept. I grant Sphere of Kings permission to read,
              evaluate and judge this entry. Any commercial production of a winning
              invention would be arranged under a separate written agreement.
            </span>
          </Check>
          <Check>
            <input type="checkbox" checked={age13Plus}
                   onChange={(e) => setAge13Plus(e.target.checked)} />
            <span>I am 13 or older. If I am under 18, a parent or guardian has agreed to my entry.</span>
          </Check>
          <Check>
            <input type="checkbox" checked={agreeRules}
                   onChange={(e) => setAgreeRules(e.target.checked)} />
            <span>
              I agree to the{" "}
              <Link href="/contests/rules" style={{ color: "var(--gold-light,#f0c040)" }}>
                official rules
              </Link>. Entry is free and no purchase is necessary.
            </span>
          </Check>
        </Section>

        {err && (
          <FBanner $tone="danger" style={{ marginTop: 16 }} role="alert">{err.message}</FBanner>
        )}

        <FBtnGold type="submit" style={{ marginTop: 18 }}>
          {status.kind === "sending" ? "Submitting your invention…" : "Submit my invention"}
        </FBtnGold>
      </fieldset>
    </form>
  );
}

const Section = styled.section`
  background: var(--bg2, #0d0b08);
  border: 1px solid var(--border, #2a2218);
  border-radius: 10px;
  padding: 20px;
  margin-bottom: 18px;
`;

const SectionTitle = styled.h2`
  font-family: "Cinzel", Georgia, serif;
  color: var(--gold-light, #f0c040);
  font-size: 1rem;
  margin: 0 0 14px;
`;

const Two = styled.div`
  display: grid;
  gap: 0 16px;
  grid-template-columns: 1fr 1fr;
  @media (max-width: 640px) { grid-template-columns: 1fr; }
`;

const Hint = styled.p`
  color: #8a7c66;
  font-size: 0.8rem;
  margin: 0 0 8px;
  line-height: 1.5;
`;

const UploadRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 8px;
`;

const Uploading = styled.span`
  color: var(--gold-light, #f0c040);
  font-size: 0.82rem;
`;

const Empty = styled.p`
  color: #5a4a38;
  font-size: 0.82rem;
  font-style: italic;
  margin: 12px 0 0;
`;

const FileList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 12px 0 0;

  li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border: 1px solid var(--border, #2a2218);
    border-radius: 6px;
    margin-bottom: 6px;
    color: var(--text, #f5f0e8);
    font-size: 0.84rem;
  }
  li span { flex: 1; word-break: break-all; }
  li small { color: #8a7c66; flex: none; }
`;

const RemoveBtn = styled.button`
  flex: none;
  background: transparent;
  border: 1px solid var(--border, #2a2218);
  color: var(--text-muted, #a89880);
  border-radius: 999px;
  padding: 3px 12px;
  font-size: 0.74rem;
  cursor: pointer;
  &:hover { border-color: #7a3030; color: #e08080; }
`;

const Check = styled.label`
  display: flex;
  gap: 10px;
  align-items: flex-start;
  color: var(--text-muted, #a89880);
  font-size: 0.86rem;
  line-height: 1.5;
  margin-top: 12px;
  cursor: pointer;

  input { margin-top: 3px; flex: none; accent-color: #c9a227; }
`;
