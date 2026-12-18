"use client";

import { useState, useTransition } from "react";
import styled from "styled-components";
import { formatDate, formatDateTime } from "@/lib/format-date";
import {
  createBrandAction, discardAiDraftAction, draftConceptAction, keepAiDraftAction,
  publishBrandAction, unpublishBrandAction,
  previewBrandImportAction, importBrandsAction,
  replyAction, rotateShareAction, setConceptStatusAction, setInquiryStatusAction,
  setNotesAction, setShareAction, setStageAction, setTermsAction,
} from "./actions";

interface Concept {
  formatId: string; status: string; note?: string; updatedAt: string;
  decision?: string; feedback?: string;
  aiDraft?: { prompt: string; draft: string; createdISO: string; by: string };
  aiApprovedISO?: string; aiApprovedBy?: string;
}
interface Analytics {
  brands: number; conceptsDrawn: number;
  conceptsByStatus: Record<string, number>;
  conceptsByDecision: Record<string, number>;
  sharesLive: number; brandsSignedIn: number;
  inquiries: number; inquiriesByStatus: Record<string, number>;
  interestTotal: number; topInterest: { key: string; n: number }[];
  aiDraftsAwaitingApproval: number;
}
interface Brand {
  id: string; name: string; categoryId: string; stage: string;
  concepts: Concept[]; shareToken: string; shareEnabled: boolean;
  contactName?: string; contactEmail?: string; notes?: string;
  history: { from: string; to: string; at: string; by: string }[];
  createdAt: string; updatedAt: string;
  terms?: {
    royalties: { rate: string; basis: string; reportingCadence?: string }[];
    territories: { territory: string; exclusive: boolean }[];
    agreementSignedISO?: string; agreementReference?: string;
    updatedISO: string; updatedBy: string;
  };
  messages?: { id: string; from: string; by: string; body: string; at: string }[];
  lastSeenISO?: string;
  /** Public showcase state. */
  publicEnabled?: boolean;
  publicSlug?: string;
  publicBlurb?: string;
  publishedAt?: string;
}
interface Inquiry {
  id: string; fullName: string; brandName: string; email: string; role: string;
  categoryId?: string; interest: string; vision: string; status: string;
  adminNotes?: string; createdAt: string;
}

/** The admin brand list's own URL for a page, keeping any search. */
function pageHref(page: number, query: string): string {
  const p = new URLSearchParams();
  if (page > 1) p.set("page", String(page));
  if (query) p.set("q", query);
  const s = p.toString();
  return s ? `/admin/licensing?${s}` : "/admin/licensing";
}

export default function LicensingAdmin({
  offline, origin, brands, inquiries, byStage, tallies, categories, formats, statuses,
  pipeline, analytics, decisions,
  page, perPage, totalBrands, catalogueTotal, publicBrands, query,
}: {
  offline: boolean; origin: string;
  page: number; perPage: number;
  /** Brands matching the current search. */
  totalBrands: number;
  /** Every brand, search ignored. */
  catalogueTotal: number;
  publicBrands: number;
  query: string;
  brands: Brand[]; inquiries: Inquiry[];
  byStage: Record<string, number>; tallies: Record<string, number>;
  categories: { id: string; name: string }[];
  formats: { id: string; name: string; number: number }[];
  statuses: { id: string; label: string; meaning: string }[];
  pipeline: { id: string; n: number; label: string; note: string }[];
  analytics: Analytics | null;
  decisions: { id: string; label: string }[];
}) {
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<string | null>(null);
  const [newBrand, setNewBrand] = useState({ name: "", categoryId: "", contactName: "", contactEmail: "" });
  const [angle, setAngle] = useState<Record<string, string>>({});
  const [draftEdit, setDraftEdit] = useState<Record<string, string>>({});
  const [reply, setReply] = useState<Record<string, string>>({});
  const [importText, setImportText] = useState("");
  const [importPreview, setImportPreview] = useState<{
    rows: number; errors: { line: number; text: string; why: string }[];
  } | null>(null);
  const [pub, setPub] = useState<Record<string, { blurb: string; slug: string }>>({});

  const run = (fn: () => Promise<{ ok: true; message: string } | { error: string }>) =>
    start(async () => {
      const r = await fn();
      setMsg("error" in r ? { tone: "bad", text: r.error } : { tone: "ok", text: r.message });
    });

  if (offline) {
    return (
      <Wrap>
        <Note $bad role="alert">
          The database is not reachable, so nothing can be shown or changed here.
        </Note>
      </Wrap>
    );
  }

  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;

  return (
    <Wrap>
      <Head>
        <h1>Licensing pipeline</h1>
        <p>
          Brands here are <b>private</b>. None of this appears on the public site — a rights
          holder is named only on its own showcase page, behind the link you issue.
        </p>
      </Head>

      {msg ? <Note $bad={msg.tone === "bad"} role="status">{msg.text}</Note> : null}

      {/* ------------------------- pipeline ------------------------- */}
      <Stages>
        {pipeline.map((p) => (
          <Stage key={p.id} title={p.note}>
            <b>{byStage[p.id] ?? 0}</b>
            <span>{p.n}. {p.label}</span>
          </Stage>
        ))}
      </Stages>

      {/* ------------------------- analytics ------------------------ */}
      {analytics ? (
        <Panel>
          <h2>Where things stand</h2>
          <Figures>
            <Fig><b>{analytics.brands}</b><span>brands</span></Fig>
            <Fig><b>{analytics.conceptsDrawn}</b><span>concepts drawn</span></Fig>
            <Fig><b>{analytics.sharesLive}</b><span>links live</span></Fig>
            <Fig><b>{analytics.brandsSignedIn}</b><span>have signed in</span></Fig>
            <Fig><b>{analytics.inquiries}</b><span>inquiries</span></Fig>
            <Fig><b>{analytics.interestTotal}</b><span>interest noted</span></Fig>
          </Figures>

          {analytics.aiDraftsAwaitingApproval > 0 ? (
            <Note $bad={false} role="status">
              {analytics.aiDraftsAwaitingApproval} assembled draft
              {analytics.aiDraftsAwaitingApproval === 1 ? "" : "s"} nobody has read yet.
              Until someone keeps one, it reaches no rights holder.
            </Note>
          ) : null}

          {analytics.conceptsDrawn > 0 ? (
            <Breakdown>
              <div>
                <h3>Our licensing status</h3>
                <ul>
                  {statuses.map((st) => (
                    <li key={st.id}>
                      <b>{analytics.conceptsByStatus[st.id] ?? 0}</b> {st.label}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>What the brands think</h3>
                <ul>
                  {decisions.map((d) => (
                    <li key={d.id}>
                      <b>{analytics.conceptsByDecision[d.id] ?? 0}</b> {d.label}
                    </li>
                  ))}
                </ul>
              </div>
            </Breakdown>
          ) : (
            <small>
              Nothing drawn yet, so there is nothing to break down. These figures are
              counted from the database — an empty pipeline reads as zero.
            </small>
          )}
        </Panel>
      ) : null}

      {/* --------------------------- add ---------------------------- */}
      <Panel>
        <h2>Add a brand</h2>
        <Row>
          <input placeholder="Rights holder" value={newBrand.name}
                 onChange={(e) => setNewBrand({ ...newBrand, name: e.target.value })} />
          <select value={newBrand.categoryId}
                  onChange={(e) => setNewBrand({ ...newBrand, categoryId: e.target.value })}>
            <option value="">Industry…</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input placeholder="Contact (optional)" value={newBrand.contactName}
                 onChange={(e) => setNewBrand({ ...newBrand, contactName: e.target.value })} />
          <input placeholder="Email (optional)" value={newBrand.contactEmail}
                 onChange={(e) => setNewBrand({ ...newBrand, contactEmail: e.target.value })} />
          <Go type="button" disabled={pending}
              onClick={() => run(async () => {
                const r = await createBrandAction(newBrand);
                if ("ok" in r) setNewBrand({ name: "", categoryId: "", contactName: "", contactEmail: "" });
                return r;
              })}>Add</Go>
        </Row>
      </Panel>

      {/* ----------------------- bulk import ------------------------ */}
      <Panel>
        <h2>Import a list <small>{catalogueTotal} in the catalogue</small></h2>
        <Field>
          <label>One brand per line, &ldquo;Name, category&rdquo;</label>
          <textarea
            rows={6}
            value={importText}
            placeholder={"Northgate Rovers, sport\nThe Harbour Museum, education\n# lines starting with # are ignored"}
            onChange={(e) => { setImportText(e.target.value); setImportPreview(null); }}
            style={{
              width: "100%", padding: "9px 11px", background: "#0b0a07",
              border: "1px solid #2a2218", borderRadius: 8, color: "#f5f0e8",
              fontSize: 13, fontFamily: "ui-monospace, monospace", resize: "vertical",
            }}
          />
          <small>
            Categories: {categories.map((c) => c.id).join(", ")}. Every imported
            brand arrives <strong>private</strong> — importing a thousand names
            puts none of them on a public page.
          </small>
        </Field>

        {importPreview ? (
          <Field>
            <label>{importPreview.rows} ready to import</label>
            {importPreview.errors.length > 0 ? (
              <small>
                {importPreview.errors.length} line(s) need fixing:{" "}
                {importPreview.errors.slice(0, 6)
                  .map((e) => `line ${e.line} (${e.why})`).join("; ")}
                {importPreview.errors.length > 6 ? "…" : ""}
              </small>
            ) : <small>Every line reads cleanly.</small>}
          </Field>
        ) : null}

        <Row>
          <Ghost type="button" disabled={pending || !importText.trim()}
                 onClick={() => run(async () => {
                   const form = new FormData();
                   form.set("list", importText);
                   const r = await previewBrandImportAction(null, form);
                   if ("ok" in r) setImportPreview({ rows: r.rows, errors: r.errors });
                   return "ok" in r ? { ok: true as const, message: r.message } : r;
                 })}>Check the list</Ghost>
          <Go type="button" disabled={pending || !importText.trim()}
              onClick={() => run(async () => {
                const form = new FormData();
                form.set("list", importText);
                const r = await importBrandsAction(null, form);
                if ("ok" in r) { setImportText(""); setImportPreview(null); }
                return r;
              })}>Import</Go>
        </Row>
      </Panel>

      {/* -------------------------- brands -------------------------- */}
      <Panel>
        <h2>
          Brands{" "}
          <small>
            {query
              ? `${totalBrands} matching “${query}” of ${catalogueTotal}`
              : `${catalogueTotal} total`}
            {" · "}{publicBrands} public
          </small>
        </h2>

        <form method="get" action="/admin/licensing">
          <Row>
            <input name="q" defaultValue={query} placeholder="Search by name"
                   aria-label="Search brands" />
            <Go type="submit">Search</Go>
            {query ? <Ghost as="a" href="/admin/licensing">Clear</Ghost> : null}
          </Row>
        </form>

        {brands.length === 0 ? (
          <Empty>No brands yet. Add one above to start a pipeline.</Empty>
        ) : brands.map((b) => {
          const isOpen = open === b.id;
          const stage = pipeline.find((p) => p.id === b.stage);
          const link = `${origin}/licensing/showcase/${b.shareToken}`;
          return (
            <Card key={b.id}>
              <CardHead onClick={() => setOpen(isOpen ? null : b.id)}>
                <div>
                  <h3>{b.name}</h3>
                  <small>
                    {catName(b.categoryId)} · {stage?.n}. {stage?.label} ·{" "}
                    {b.concepts.length} of {formats.length} concepts
                  </small>
                </div>
                <Pill $on={b.shareEnabled}>
                  {b.shareEnabled ? "link live" : "link off"}
                </Pill>
              </CardHead>

              {isOpen ? (
                <CardBody>
                  {/* stage */}
                  <Field>
                    <label>Pipeline stage</label>
                    <select value={b.stage} disabled={pending}
                            onChange={(e) => run(() => setStageAction(b.id, b.stage, e.target.value))}>
                      {pipeline.map((p) => (
                        <option key={p.id} value={p.id}>{p.n}. {p.label}</option>
                      ))}
                    </select>
                    <small>{stage?.note}</small>
                  </Field>

                  {/* share link */}
                  <Field>
                    <label>Private showcase</label>
                    <Row>
                      <code>{link}</code>
                      <Go type="button" disabled={pending}
                          onClick={() => run(() => setShareAction(b.id, !b.shareEnabled))}>
                        {b.shareEnabled ? "Turn off" : "Turn on"}
                      </Go>
                      <Ghost type="button" disabled={pending}
                             onClick={() => run(() => rotateShareAction(b.id))}>
                        Reissue
                      </Ghost>
                    </Row>
                    <small>
                      Only someone holding this link can see {b.name}&rsquo;s concepts.
                      Reissuing kills every link you have already sent.
                    </small>
                  </Field>

                  {/* public showcase */}
                  <Field>
                    <label>
                      Public showcase{" "}
                      {b.publicEnabled
                        ? `— live at /licensing/brands/${b.publicSlug}`
                        : "— not published"}
                    </label>
                    <input
                      placeholder="Public description (at least 20 characters)"
                      value={pub[b.id]?.blurb ?? b.publicBlurb ?? ""}
                      onChange={(e) => setPub({
                        ...pub,
                        [b.id]: { blurb: e.target.value, slug: pub[b.id]?.slug ?? b.publicSlug ?? "" },
                      })}
                    />
                    <input
                      placeholder={`Web address (default: from the name)`}
                      value={pub[b.id]?.slug ?? b.publicSlug ?? ""}
                      onChange={(e) => setPub({
                        ...pub,
                        [b.id]: { blurb: pub[b.id]?.blurb ?? b.publicBlurb ?? "", slug: e.target.value },
                      })}
                    />
                    <Row>
                      <Go type="button" disabled={pending}
                          onClick={() => run(() => {
                            const form = new FormData();
                            form.set("brandId", b.id);
                            form.set("blurb", pub[b.id]?.blurb ?? b.publicBlurb ?? "");
                            form.set("slug", pub[b.id]?.slug ?? b.publicSlug ?? "");
                            return publishBrandAction(null, form);
                          })}>
                        {b.publicEnabled ? "Update the public page" : "Publish publicly"}
                      </Go>
                      {b.publicEnabled ? (
                        <Ghost type="button" disabled={pending}
                               onClick={() => run(() => {
                                 const form = new FormData();
                                 form.set("brandId", b.id);
                                 return unpublishBrandAction(null, form);
                               })}>Take it down</Ghost>
                      ) : null}
                    </Row>
                    <small>
                      Publishing puts <strong>{b.name}</strong> on a page anyone can
                      see, with its {b.concepts.length} concept(s) and their licensing
                      status, and lets visitors vote on them. The internal notes are
                      never published. Taking it down keeps the votes on record.
                    </small>
                  </Field>

                  {/* concepts */}
                  <Field>
                    <label>Concepts</label>
                    <Concepts>
                      {formats.map((f) => {
                        const c = b.concepts.find((x) => x.formatId === f.id);
                        const key = `${b.id}:${f.id}`;
                        const awaiting = !!c?.aiDraft && !c?.aiApprovedISO;
                        return (
                          <ConceptBlock key={f.id}>
                            <ConceptRow>
                              <span>
                                {String(f.number).padStart(2, "0")} {f.name}
                                {c?.decision && c.decision !== "undecided" ? (
                                  <Their>
                                    them: {decisions.find((d) => d.id === c.decision)?.label}
                                  </Their>
                                ) : null}
                              </span>
                              <select value={c?.status ?? ""} disabled={pending}
                                      onChange={(e) => run(() =>
                                        setConceptStatusAction(b.id, f.id, e.target.value))}>
                                <option value="">Not drawn</option>
                                {statuses.map((s) => (
                                  <option key={s.id} value={s.id}>{s.label}</option>
                                ))}
                              </select>
                            </ConceptRow>

                            {c?.feedback ? (
                              <Feedback>They asked for: {c.feedback}</Feedback>
                            ) : null}

                            {awaiting ? (
                              <Draft>
                                <b>Assembled draft — nobody has read this yet.</b>
                                <textarea
                                  rows={4}
                                  defaultValue={draftEdit[key] ?? c!.aiDraft!.draft}
                                  onChange={(e) =>
                                    setDraftEdit({ ...draftEdit, [key]: e.target.value })}
                                />
                                <Row>
                                  <Go type="button" disabled={pending}
                                      onClick={() => run(() => keepAiDraftAction(
                                        b.id, f.id, draftEdit[key] ?? c!.aiDraft!.draft))}>
                                    I have read it — keep
                                  </Go>
                                  <Ghost type="button" disabled={pending}
                                         onClick={() => run(() =>
                                           discardAiDraftAction(b.id, f.id))}>
                                    Throw away
                                  </Ghost>
                                </Row>
                              </Draft>
                            ) : (
                              <Row>
                                <input placeholder="Angle to pursue (optional)"
                                       value={angle[key] ?? ""}
                                       onChange={(e) =>
                                         setAngle({ ...angle, [key]: e.target.value })} />
                                <Ghost type="button" disabled={pending}
                                       onClick={() => run(() => draftConceptAction({
                                         brandId: b.id, formatId: f.id, angle: angle[key],
                                       }))}>
                                  Draft it
                                </Ghost>
                              </Row>
                            )}

                            {c?.aiApprovedISO ? (
                              <Kept>
                                Draft read and kept by {c.aiApprovedBy} on{" "}
                                {formatDate(c.aiApprovedISO)}.
                              </Kept>
                            ) : null}
                          </ConceptBlock>
                        );
                      })}
                    </Concepts>
                    <small>
                      Two separate things: the dropdown is OUR licensing status, and a
                      status the stage does not support is refused. &ldquo;them:&rdquo; is
                      the rights holder&rsquo;s opinion of the drawing, which grants
                      nothing. A drafted concept goes nowhere until someone reads it.
                    </small>
                  </Field>

                  {/* terms */}
                  <Field>
                    <label>Terms, as recorded</label>
                    {b.terms && (b.terms.royalties.length || b.terms.territories.length) ? (
                      <Terms>
                        {b.terms.royalties.map((r, i) => (
                          <li key={`r${i}`}>{r.rate} — {r.basis}</li>
                        ))}
                        {b.terms.territories.map((t, i) => (
                          <li key={`t${i}`}>
                            {t.territory} — {t.exclusive ? "exclusive" : "non-exclusive"}
                          </li>
                        ))}
                        <li>
                          {b.terms.agreementSignedISO
                            ? `Signed ${formatDate(b.terms.agreementSignedISO)}`
                            : "Not marked signed — notes of a conversation."}
                        </li>
                      </Terms>
                    ) : (
                      <small>Nothing recorded. Add a royalty or a territory below.</small>
                    )}
                    <TermsForm b={b} pending={pending} run={run} />
                  </Field>

                  {/* messages */}
                  <Field>
                    <label>Messages</label>
                    {b.messages?.length ? (
                      <Terms>
                        {b.messages.slice(-6).map((m) => (
                          <li key={m.id}>
                            <b>{m.from === "them" ? m.by : "us"}:</b> {m.body}
                          </li>
                        ))}
                      </Terms>
                    ) : <small>Nothing yet.</small>}
                    <Row>
                      <input placeholder="Reply…" value={reply[b.id] ?? ""}
                             onChange={(e) => setReply({ ...reply, [b.id]: e.target.value })} />
                      <Go type="button" disabled={pending || !(reply[b.id] ?? "").trim()}
                          onClick={() => run(async () => {
                            const r = await replyAction(b.id, reply[b.id] ?? "");
                            if ("ok" in r) setReply({ ...reply, [b.id]: "" });
                            return r;
                          })}>Send</Go>
                    </Row>
                  </Field>

                  {/* notes */}
                  <Field>
                    <label>Notes</label>
                    <textarea defaultValue={b.notes ?? ""} rows={3}
                              onBlur={(e) => run(() => setNotesAction(b.id, e.target.value))} />
                  </Field>

                  {b.contactEmail || b.contactName ? (
                    <Field>
                      <label>Contact</label>
                      <small>{b.contactName} {b.contactEmail}</small>
                    </Field>
                  ) : null}

                  {b.history.length ? (
                    <Field>
                      <label>History</label>
                      <History>
                        {b.history.slice().reverse().map((h, i) => (
                          <li key={i}>
                            {h.from} → {h.to} · {formatDateTime(h.at)} · {h.by}
                          </li>
                        ))}
                      </History>
                    </Field>
                  ) : null}
                </CardBody>
              ) : null}
            </Card>
          );
        })}

        {/*
          Paging, because this list is built for a thousand brands. The
          page number travels in the URL rather than in state, so an
          admin can link to, bookmark and reload a page of the list.
        */}
        {totalBrands > perPage ? (
          <Row style={{ justifyContent: "center", marginTop: 14 }}>
            {page > 1 ? (
              <Ghost as="a" href={pageHref(page - 1, query)}>← Previous</Ghost>
            ) : null}
            <small style={{ alignSelf: "center" }}>
              {(page - 1) * perPage + 1}–{Math.min(page * perPage, totalBrands)} of{" "}
              {totalBrands}
            </small>
            {page * perPage < totalBrands ? (
              <Ghost as="a" href={pageHref(page + 1, query)}>Next →</Ghost>
            ) : null}
          </Row>
        ) : null}
      </Panel>

      {/* ------------------------ inquiries ------------------------- */}
      <Panel>
        <h2>Inquiries <small>{inquiries.length}</small></h2>
        {inquiries.length === 0 ? (
          <Empty>Nobody has written in yet.</Empty>
        ) : inquiries.map((q) => (
          <Card key={q.id}>
            <CardHead as="div">
              <div>
                <h3>{q.brandName}</h3>
                <small>
                  {q.fullName} · {q.role} · {q.email} · {q.interest} ·{" "}
                  {formatDate(q.createdAt)}
                </small>
              </div>
              <select value={q.status} disabled={pending}
                      onChange={(e) => run(() => setInquiryStatusAction(q.id, e.target.value))}>
                {["new", "reviewing", "replied", "closed"].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </CardHead>
            <Vision>{q.vision}</Vision>
            {q.adminNotes ? <Flag>{q.adminNotes}</Flag> : null}
          </Card>
        ))}
      </Panel>

      {/* ------------------------- interest ------------------------- */}
      <Panel>
        <h2>What visitors have asked for</h2>
        {Object.keys(tallies).length === 0 ? (
          <Empty>Nobody has registered interest yet.</Empty>
        ) : (
          <Tallies>
            {Object.entries(tallies).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
              <li key={k}><b>{n}</b> {k.replace(":", " · ")}</li>
            ))}
          </Tallies>
        )}
        <small>
          Interest, not approval. It says where to spend design time; it commits nobody.
        </small>
      </Panel>
    </Wrap>
  );
}

/**
 * Record a royalty and a territory.
 *
 * Every field is typed. There is no suggested rate and no default
 * territory anywhere in this form — a commercial term we invented
 * would be an agreement nobody made.
 */
function TermsForm({
  b, pending, run,
}: {
  b: Brand; pending: boolean;
  run: (fn: () => Promise<{ ok: true; message: string } | { error: string }>) => void;
}) {
  const [rate, setRate] = useState("");
  const [basis, setBasis] = useState("");
  const [territory, setTerritory] = useState("");
  const [exclusive, setExclusive] = useState(false);
  const [signed, setSigned] = useState(b.terms?.agreementSignedISO?.slice(0, 10) ?? "");

  return (
    <Row>
      <input placeholder="Royalty, e.g. 8% of net receipts" value={rate}
             onChange={(e) => setRate(e.target.value)} />
      <input placeholder="On what basis" value={basis}
             onChange={(e) => setBasis(e.target.value)} />
      <input placeholder="Territory" value={territory}
             onChange={(e) => setTerritory(e.target.value)} />
      <label style={{ color: "#8a7c66", fontSize: "0.76rem", display: "flex",
                      gap: 6, alignItems: "center" }}>
        <input type="checkbox" checked={exclusive} style={{ width: 16, flex: "none" }}
               onChange={(e) => setExclusive(e.target.checked)} />
        exclusive
      </label>
      <input type="date" value={signed} title="Date the agreement was signed, if it was"
             onChange={(e) => setSigned(e.target.value)} />
      <Go type="button" disabled={pending}
          onClick={() => run(() => setTermsAction(b.id, {
            royalties: [
              ...(b.terms?.royalties ?? []),
              ...(rate.trim() && basis.trim() ? [{ rate, basis }] : []),
            ],
            territories: [
              ...(b.terms?.territories ?? []),
              ...(territory.trim() ? [{ territory, exclusive }] : []),
            ],
            ...(signed ? { agreementSignedISO: new Date(signed).toISOString() } : {}),
          }))}>
        Record
      </Go>
    </Row>
  );
}

const Wrap = styled.div`
  padding: 24px 20px 60px; max-width: 960px; margin: 0 auto;
  display: flex; flex-direction: column; gap: 20px;
  input, select, textarea {
    background: #000; color: #f5f0e8; border: 1px solid #2a2218;
    border-radius: 5px; padding: 8px 10px; font-size: 0.85rem; font-family: inherit;
  }
`;

const Head = styled.div`
  h1 { margin: 0 0 6px; font-family: "Cinzel", Georgia, serif; font-size: 1.3rem; color: #f0c040; }
  p { margin: 0; color: #a89880; font-size: 0.88rem; line-height: 1.6;
      b { color: #f0c040; font-weight: 600; } }
`;

const Note = styled.p<{ $bad: boolean }>`
  margin: 0; padding: 11px 14px; border-radius: 8px; font-size: 0.86rem;
  border: 1px solid ${(p) => (p.$bad ? "#ff6b7a" : "#4fb07d")};
  color: ${(p) => (p.$bad ? "#ff6b7a" : "#4fb07d")};
  background: ${(p) => (p.$bad ? "rgba(255,107,122,.07)" : "rgba(79,176,125,.07)")};
`;


const Stages = styled.div`display:flex;gap:7px;flex-wrap:wrap;`;

const Stage = styled.div`
  flex: 1 1 110px; background: #0d0b08; border: 1px solid #2a2218;
  border-radius: 8px; padding: 10px 11px; display: flex; flex-direction: column; gap: 2px;
  b { color: #f0c040; font-size: 1.1rem; }
  span { color: #8a7c66; font-size: 0.7rem; line-height: 1.35; }
`;

const Panel = styled.section`
  background: #0d0b08; border: 1px solid #2a2218; border-radius: 10px; padding: 15px 17px;
  display: flex; flex-direction: column; gap: 10px;
  > h2 { margin: 0; font-family: "Cinzel", serif; font-size: 0.78rem; letter-spacing: .14em;
         text-transform: uppercase; color: #c9a227;
         small { color: #8a7c66; margin-left: 7px; letter-spacing: 0; } }
  > small { color: #8a7c66; font-size: 0.76rem; line-height: 1.5; }
`;

const Figures = styled.div`display:flex;gap:7px;flex-wrap:wrap;`;

const Fig = styled.div`
  flex: 1 1 96px; background: #000; border: 1px solid #2a2218; border-radius: 8px;
  padding: 9px 11px; display: flex; flex-direction: column; gap: 1px;
  b { color: #f0c040; font-size: 1.15rem; }
  span { color: #8a7c66; font-size: 0.68rem; }
`;

const Breakdown = styled.div`
  display: grid; gap: 16px; grid-template-columns: 1fr 1fr;
  @media (max-width: 560px) { grid-template-columns: 1fr; }
  h3 { margin: 0 0 6px; color: #c9a227; font-size: 0.68rem; letter-spacing: .12em;
       text-transform: uppercase; font-family: "Cinzel", serif; }
  ul { margin: 0; padding-left: 16px; }
  li { color: #a89880; font-size: 0.8rem; line-height: 1.65;
       b { color: #f5f0e8; margin-right: 5px; } }
`;

const Row = styled.div`
  display: flex; gap: 8px; flex-wrap: wrap; align-items: center;
  input, select { flex: 1 1 150px; min-width: 0; }
  code { flex: 1 1 260px; min-width: 0; overflow-wrap: anywhere; color: #8a7c66;
         font-size: 0.72rem; }
`;

const Go = styled.button`
  flex: none; cursor: pointer; background: #c9a227; color: #15110a; border: none;
  border-radius: 5px; padding: 8px 15px; font-size: 0.72rem; font-weight: 700;
  letter-spacing: .08em; text-transform: uppercase; font-family: "Cinzel", serif;
  &:disabled { opacity: .55; cursor: default; }
`;

const Ghost = styled(Go)`
  background: transparent; color: #a89880; border: 1px solid #2a2218;
`;

const Card = styled.article`
  border: 1px solid #2a2218; border-radius: 9px; background: #000;
`;

const CardHead = styled.button`
  all: unset; box-sizing: border-box; cursor: pointer; width: 100%;
  display: flex; gap: 12px; align-items: center; justify-content: space-between;
  padding: 11px 13px;
  h3 { margin: 0 0 3px; font-family: "Cinzel", serif; font-size: 0.9rem; color: #f5f0e8; }
  small { color: #8a7c66; font-size: 0.76rem; }
`;

const Pill = styled.span<{ $on: boolean }>`
  flex: none; font-size: 0.6rem; letter-spacing: .12em; text-transform: uppercase;
  padding: 3px 9px; border-radius: 10px; border: 1px solid;
  color: ${(p) => (p.$on ? "#4fb07d" : "#8a7c66")};
  border-color: ${(p) => (p.$on ? "#4fb07d" : "#2a2218")};
`;

const CardBody = styled.div`
  border-top: 1px solid #2a2218; padding: 13px;
  display: flex; flex-direction: column; gap: 14px;
`;

const Field = styled.div`
  display: flex; flex-direction: column; gap: 6px;
  label { color: #c9a227; font-size: 0.7rem; letter-spacing: .12em; text-transform: uppercase; }
  small { color: #8a7c66; font-size: 0.75rem; line-height: 1.5; }
  textarea { width: 100%; resize: vertical; }
`;

const Concepts = styled.div`display:flex;flex-direction:column;gap:10px;`;

const ConceptBlock = styled.div`
  display: flex; flex-direction: column; gap: 6px;
  padding-bottom: 9px; border-bottom: 1px solid #1a160f;
  &:last-child { border-bottom: none; padding-bottom: 0; }
`;

const Their = styled.span`
  && { color: #8e6fd8; font-size: 0.7rem; margin-left: 8px; }
`;

const Feedback = styled.p`
  margin: 0; color: #e0a94a; font-size: 0.76rem; line-height: 1.5;
`;

const Draft = styled.div`
  display: flex; flex-direction: column; gap: 7px;
  border: 1px solid #e0a94a; border-radius: 7px; padding: 10px 12px;
  background: rgba(224,169,74,.05);
  b { color: #e0a94a; font-size: 0.76rem; font-weight: 600; }
  textarea { width: 100%; resize: vertical; }
`;

const Kept = styled.p`
  margin: 0; color: #4fb07d; font-size: 0.74rem;
`;

const Terms = styled.ul`
  margin: 0; padding-left: 16px;
  li { color: #a89880; font-size: 0.8rem; line-height: 1.65;
       b { color: #c9a227; font-weight: 400; } }
`;

const ConceptRow = styled.div`
  display: flex; gap: 10px; align-items: center; justify-content: space-between;
  span { color: #a89880; font-size: 0.8rem; }
  select { flex: 0 0 180px; }
  @media (max-width: 520px) { flex-direction: column; align-items: stretch;
                               select { flex: 1 1 auto; } }
`;

const History = styled.ul`
  margin: 0; padding-left: 16px;
  li { color: #8a7c66; font-size: 0.75rem; line-height: 1.6; }
`;

const Vision = styled.p`
  margin: 0; padding: 0 13px 13px; color: #a89880; font-size: 0.84rem; line-height: 1.6;
  white-space: pre-wrap;
`;

const Flag = styled.p`
  margin: 0 13px 13px; padding: 8px 11px; border-radius: 6px;
  border: 1px solid #e0a94a; color: #e0a94a; font-size: 0.76rem; line-height: 1.5;
  background: rgba(224,169,74,.07);
`;

const Tallies = styled.ul`
  margin: 0; padding-left: 16px;
  li { color: #a89880; font-size: 0.82rem; line-height: 1.7;
       b { color: #f0c040; margin-right: 6px; } }
`;

const Empty = styled.p`
  margin: 0; color: #8a7c66; font-size: 0.84rem;
  border: 1px dashed #2a2218; border-radius: 8px; padding: 16px;
`;
