/* =================================================================== *
 * Dates that read the same on the server and in the browser.
 *
 * `new Date(x).toLocaleString()` is a hydration bug waiting to happen:
 * Node formats with the server's locale and timezone, the browser with
 * the visitor's, and React throws when the two strings differ. It had
 * exactly that effect on the licensing dashboard.
 *
 * These helpers pin both. Record timestamps — audit rows, decisions,
 * messages — are shown in UTC and SAID to be UTC, which is also the
 * right thing for a record two parties may later disagree about.
 *
 * Pure. Safe anywhere.
 * =================================================================== */

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function parts(iso: string | Date): {
  d: number; m: number; y: number; hh: string; mm: string;
} | null {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return {
    d: date.getUTCDate(),
    m: date.getUTCMonth(),
    y: date.getUTCFullYear(),
    hh: String(date.getUTCHours()).padStart(2, "0"),
    mm: String(date.getUTCMinutes()).padStart(2, "0"),
  };
}

/** "17 Dec 2026" — same string everywhere. */
export function formatDate(iso: string | Date | undefined | null): string {
  if (!iso) return "—";
  const p = parts(iso);
  return p ? `${p.d} ${MONTHS[p.m]} ${p.y}` : "—";
}

/** "17 Dec 2026, 11:00 UTC" — same string everywhere, and unambiguous. */
export function formatDateTime(iso: string | Date | undefined | null): string {
  if (!iso) return "—";
  const p = parts(iso);
  return p ? `${p.d} ${MONTHS[p.m]} ${p.y}, ${p.hh}:${p.mm} UTC` : "—";
}

/**
 * "1,234" — same string everywhere.
 *
 * `Number.toLocaleString()` has the same hydration problem as the date
 * one: a visitor whose browser groups with spaces or full stops gets a
 * different string from the one the server rendered.
 */
export function formatCount(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const neg = n < 0;
  const digits = Math.abs(Math.trunc(n)).toString();
  let out = "";
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ",";
    out += digits[i];
  }
  return neg ? `-${out}` : out;
}
