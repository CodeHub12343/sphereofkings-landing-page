"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Counts a visit that arrived from a partner's ?ref= link.
 *
 * Fire-and-forget, once per page load. A failure is silent: a visitor
 * who blocks the request, or arrives with no code, sees nothing
 * different, and nothing on the page depends on the result.
 */
export default function PartnerRefTracker() {
  const params = useSearchParams();
  const code = params.get("ref");

  useEffect(() => {
    if (!code) return;
    const ctl = new AbortController();
    fetch("/api/partners/ref", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
      signal: ctl.signal,
      keepalive: true,
    }).catch(() => {});
    return () => ctl.abort();
  }, [code]);

  return null;
}
