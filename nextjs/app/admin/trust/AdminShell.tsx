import Link from "next/link";
import type React from "react";

/** Shared chrome for the three trust surfaces. */
export default function AdminTrustShell({
  title, active, children, intro,
}: {
  title: string;
  active: "verifications" | "sanctions" | "appeals";
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  const tabs = [
    { key: "verifications", href: "/admin/trust", label: "Verifications" },
    { key: "sanctions", href: "/admin/trust/sanctions", label: "Sanctions" },
    { key: "appeals", href: "/admin/trust/appeals", label: "Appeals" },
  ] as const;

  return (
    <main style={{ padding: "100px 20px 60px", maxWidth: 1180, margin: "0 auto" }}>
      <header style={{ marginBottom: 18 }}>
        <p style={{ color: "var(--gold,#c9a227)", fontSize: 12, letterSpacing: ".12em",
                    textTransform: "uppercase", margin: "0 0 6px" }}>Trust &amp; safety</p>
        <h1 style={{ margin: 0, color: "var(--text,#f5f0e8)", fontSize: 24 }}>{title}</h1>
        {intro && (
          <p style={{ color: "var(--text-muted,#a89880)", fontSize: 13, marginTop: 8, maxWidth: "76ch" }}>
            {intro}
          </p>
        )}
      </header>
      <nav style={{ display: "flex", gap: 8, marginBottom: 22, flexWrap: "wrap" }}>
        <Link href="/admin/reports" style={tabStyle(false)}>Report queue</Link>
        {tabs.map((t) => (
          <Link key={t.key} href={t.href} style={tabStyle(t.key === active)}>{t.label}</Link>
        ))}
      </nav>
      {children}
    </main>
  );
}

function tabStyle(on: boolean): React.CSSProperties {
  return {
    padding: "6px 12px", fontSize: 12.5, borderRadius: 6, textDecoration: "none",
    border: `1px solid ${on ? "var(--gold,#c9a227)" : "var(--border,#2a2218)"}`,
    background: on ? "rgba(201,162,39,.12)" : "var(--bg2,#0d0b08)",
    color: on ? "var(--gold-light,#f0c040)" : "var(--text-muted,#a89880)",
  };
}

export const cardStyle: React.CSSProperties = {
  padding: 14, background: "var(--bg2,#0d0b08)",
  border: "1px solid var(--border,#2a2218)", borderRadius: 8,
  display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap",
};
export const listStyle: React.CSSProperties = {
  listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10,
};
export const metaStyle: React.CSSProperties = {
  fontSize: 12, color: "var(--text-muted,#a89880)", marginTop: 6,
};
