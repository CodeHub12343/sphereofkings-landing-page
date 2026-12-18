"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* =================================================================== *
 * 1:1 WebRTC calling for a match, signalled over the match's private
 * Pusher channel.
 *
 * Deliberate choices:
 *   · the local stream is only requested AFTER the player consents, so
 *     the camera light never comes on speculatively
 *   · the caller is always the offerer; the callee answers. No glare
 *     handling needed because exactly one session can be open per match
 *   · every exit path (hangup, peer hangup, match end, unmount, page
 *     hide for >60s) tears the stream down and releases the devices
 *   · errors are surfaced as plain sentences; "it just spins" is not an
 *     acceptable failure mode for a call
 * =================================================================== */

export type CallPhase =
  | "idle"          // no call
  | "calling"       // we rang, waiting for an answer
  | "ringing"       // they rang us
  | "connecting"    // both consented, negotiating
  | "live"
  | "ended"
  | "error";

export interface CallState {
  phase: CallPhase;
  sessionId: string | null;
  peerName: string | null;
  error: string | null;
  /** True when no TURN relay is configured — calls may fail on strict NAT. */
  relayWarning: boolean;
  micOn: boolean;
  camOn: boolean;
  /** Seconds the call has been live. */
  seconds: number;
}

interface SignalEvent {
  sessionId: string;
  fromPlayerId: string;
  kind: "offer" | "answer" | "candidate" | "renegotiate";
  payload: unknown;
}

const PUSHER_KEY = process.env.NEXT_PUBLIC_PUSHER_KEY;
const PUSHER_CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;

export function useVideoCall(opts: {
  matchId: string;
  myPlayerId: string;
  opponentName: string;
  /** Called when the local or remote stream changes, to attach <video>. */
  onStream?: (which: "local" | "remote", stream: MediaStream | null) => void;
}) {
  const { matchId, myPlayerId, opponentName, onStream } = opts;

  const [state, setState] = useState<CallState>({
    phase: "idle", sessionId: null, peerName: null, error: null,
    relayWarning: false, micOn: true, camOn: true, seconds: 0,
  });

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<string | null>(null);
  const isCallerRef = useRef(false);
  const channelRef = useRef<{ unbind: () => void } | null>(null);
  const pendingCandidates = useRef<RTCIceCandidateInit[]>([]);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const patch = useCallback((p: Partial<CallState>) => {
    setState((s) => ({ ...s, ...p }));
  }, []);

  /* ----------------------------- teardown ------------------------- */

  const teardown = useCallback((phase: CallPhase = "ended", error: string | null = null) => {
    if (tickRef.current) { clearInterval(tickRef.current); tickRef.current = null; }
    pcRef.current?.getSenders().forEach((s) => { try { s.track?.stop(); } catch { /* noop */ } });
    try { pcRef.current?.close(); } catch { /* noop */ }
    pcRef.current = null;
    localRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    pendingCandidates.current = [];
    onStream?.("local", null);
    onStream?.("remote", null);
    sessionRef.current = null;
    isCallerRef.current = false;
    setState((s) => ({
      ...s, phase, error, sessionId: null, seconds: 0, micOn: true, camOn: true,
    }));
  }, [onStream]);

  /* ---------------------------- signalling ------------------------ */

  const send = useCallback(async (kind: SignalEvent["kind"], payload: unknown) => {
    const sessionId = sessionRef.current;
    if (!sessionId) return;
    await fetch("/api/video/signal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, kind, payload }),
    }).catch(() => { /* a dropped candidate is survivable */ });
  }, []);

  const buildPeer = useCallback(async (): Promise<RTCPeerConnection | null> => {
    const iceRes = await fetch("/api/video/ice", { cache: "no-store" });
    if (!iceRes.ok) {
      const j = (await iceRes.json().catch(() => ({}))) as { error?: string };
      patch({ phase: "error", error: j.error ?? "Video is not available on your account." });
      return null;
    }
    const ice = (await iceRes.json()) as {
      iceServers: RTCIceServer[]; hasRelay: boolean;
    };
    patch({ relayWarning: !ice.hasRelay });

    const pc = new RTCPeerConnection({ iceServers: ice.iceServers, iceCandidatePoolSize: 4 });
    pc.onicecandidate = (e) => { if (e.candidate) void send("candidate", e.candidate.toJSON()); };
    pc.ontrack = (e) => {
      const [stream] = e.streams;
      if (stream) onStream?.("remote", stream);
    };
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === "connected") {
        patch({ phase: "live", error: null });
        if (sessionRef.current) {
          void fetch("/api/video/live", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: sessionRef.current }),
          }).catch(() => {});
        }
        if (!tickRef.current) {
          tickRef.current = setInterval(
            () => setState((s) => ({ ...s, seconds: s.seconds + 1 })), 1000,
          );
        }
      } else if (st === "failed") {
        patch({
          phase: "error",
          error: ice.hasRelay
            ? "The call could not connect. Your opponent's network may be blocking it."
            : "The call could not connect. This network needs a relay server, which is not configured on this site yet.",
        });
      } else if (st === "disconnected") {
        patch({ error: "Connection unstable — trying to recover." });
      }
    };
    pcRef.current = pc;
    return pc;
  }, [onStream, patch, send]);

  const attachLocalMedia = useCallback(async (pc: RTCPeerConnection): Promise<boolean> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      localRef.current = stream;
      onStream?.("local", stream);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      return true;
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      patch({
        phase: "error",
        error:
          name === "NotAllowedError"
            ? "Camera and microphone access was blocked. Allow it in your browser's site settings to take calls."
            : name === "NotFoundError"
              ? "No camera or microphone was found on this device."
              : "Your camera could not be started.",
      });
      return false;
    }
  }, [onStream, patch]);

  /* ------------------------------ actions ------------------------- */

  const startCall = useCallback(async () => {
    patch({ phase: "calling", error: null, peerName: opponentName });
    const res = await fetch("/api/video/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ matchId }),
    });
    const j = (await res.json().catch(() => ({}))) as {
      ok?: boolean; sessionId?: string; error?: string; remedyHref?: string;
    };
    if (!res.ok || !j.sessionId) {
      patch({ phase: "error", error: j.error ?? "The call could not be started." });
      return;
    }
    sessionRef.current = j.sessionId;
    isCallerRef.current = true;
    patch({ sessionId: j.sessionId });
  }, [matchId, opponentName, patch]);

  const acceptCall = useCallback(async () => {
    const sessionId = sessionRef.current;
    if (!sessionId) return;
    patch({ phase: "connecting", error: null });
    const res = await fetch("/api/video/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    });
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      teardown("error", j.error ?? "That call is no longer available.");
      return;
    }
    // The callee waits for the caller's offer; the caller starts
    // negotiating as soon as it sees the call-accepted event.
    const pc = await buildPeer();
    if (!pc) return;
    if (!(await attachLocalMedia(pc))) return;
  }, [attachLocalMedia, buildPeer, patch, teardown]);

  const declineCall = useCallback(async () => {
    const sessionId = sessionRef.current;
    if (sessionId) {
      await fetch("/api/video/decline", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      }).catch(() => {});
    }
    teardown("idle");
  }, [teardown]);

  const hangUp = useCallback(async () => {
    const sessionId = sessionRef.current;
    if (sessionId) {
      await fetch("/api/video/end", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, reason: "hangup" }),
      }).catch(() => {});
    }
    teardown("idle");
  }, [teardown]);

  const toggleMic = useCallback(() => {
    const track = localRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    patch({ micOn: track.enabled });
  }, [patch]);

  const toggleCam = useCallback(() => {
    const track = localRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    patch({ camOn: track.enabled });
  }, [patch]);

  /* --------------------------- channel wiring --------------------- */

  useEffect(() => {
    if (!PUSHER_KEY || !PUSHER_CLUSTER) {
      patch({ error: null });
      return;
    }
    let cancelled = false;
    let disconnect: (() => void) | null = null;

    (async () => {
      try {
        const mod = await import("pusher-js");
        if (cancelled) return;
        const Pusher = mod.default;
        const p = new Pusher(PUSHER_KEY, {
          cluster: PUSHER_CLUSTER,
          channelAuthorization: { endpoint: "/api/realtime/auth", transport: "ajax" },
        });
        const name = `private-rtc-${matchId}`;
        const channel = p.subscribe(name);

        channel.bind("call-request", (d: { sessionId: string; fromPlayerId: string; fromDisplayName: string }) => {
          if (d.fromPlayerId === myPlayerId) return;
          sessionRef.current = d.sessionId;
          isCallerRef.current = false;
          patch({ phase: "ringing", sessionId: d.sessionId, peerName: d.fromDisplayName, error: null });
        });

        channel.bind("call-accepted", async (d: { sessionId: string; byPlayerId: string }) => {
          if (d.byPlayerId === myPlayerId) return;
          if (!isCallerRef.current) return;
          sessionRef.current = d.sessionId;
          patch({ phase: "connecting" });
          const pc = await buildPeer();
          if (!pc) return;
          if (!(await attachLocalMedia(pc))) return;
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          void send("offer", offer);
        });

        channel.bind("call-declined", (d: { byPlayerId: string }) => {
          if (d.byPlayerId === myPlayerId) return;
          teardown("idle", `${opponentName} declined the call.`);
        });

        channel.bind("call-ended", (d: { byPlayerId?: string; reason?: string }) => {
          if (d.byPlayerId === myPlayerId) return;
          teardown("idle", d.reason === "match-ended" ? null : `${opponentName} ended the call.`);
        });

        channel.bind("signal", async (d: SignalEvent) => {
          if (d.fromPlayerId === myPlayerId) return;
          const pc = pcRef.current;
          if (!pc) return;
          try {
            if (d.kind === "offer") {
              await pc.setRemoteDescription(new RTCSessionDescription(d.payload as RTCSessionDescriptionInit));
              for (const c of pendingCandidates.current) await pc.addIceCandidate(c).catch(() => {});
              pendingCandidates.current = [];
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              void send("answer", answer);
            } else if (d.kind === "answer") {
              await pc.setRemoteDescription(new RTCSessionDescription(d.payload as RTCSessionDescriptionInit));
              for (const c of pendingCandidates.current) await pc.addIceCandidate(c).catch(() => {});
              pendingCandidates.current = [];
            } else if (d.kind === "candidate") {
              const cand = d.payload as RTCIceCandidateInit;
              if (!pc.remoteDescription) pendingCandidates.current.push(cand);
              else await pc.addIceCandidate(cand).catch(() => {});
            }
          } catch {
            patch({ phase: "error", error: "The call failed while connecting." });
          }
        });

        channelRef.current = { unbind: () => channel.unbind_all() };
        disconnect = () => { channel.unbind_all(); p.unsubscribe(name); p.disconnect(); };
      } catch {
        /* Realtime unavailable; calling stays disabled and the UI says so. */
      }
    })();

    return () => { cancelled = true; disconnect?.(); channelRef.current = null; };
  }, [matchId, myPlayerId, opponentName, attachLocalMedia, buildPeer, patch, send, teardown]);

  // Release the camera if the tab is hidden for a minute — nobody
  // expects a forgotten background tab to keep their webcam on.
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else hiddenAt = 0;
    };
    const check = setInterval(() => {
      if (hiddenAt && Date.now() - hiddenAt > 60_000 && pcRef.current) {
        void hangUp();
      }
    }, 10_000);
    document.addEventListener("visibilitychange", onVis);
    return () => { document.removeEventListener("visibilitychange", onVis); clearInterval(check); };
  }, [hangUp]);

  // Always release devices on unmount.
  useEffect(() => () => {
    pcRef.current?.close();
    localRef.current?.getTracks().forEach((t) => t.stop());
    if (tickRef.current) clearInterval(tickRef.current);
  }, []);

  const realtimeReady = !!PUSHER_KEY && !!PUSHER_CLUSTER;

  return {
    state, realtimeReady,
    startCall, acceptCall, declineCall, hangUp, toggleMic, toggleCam,
  };
}
