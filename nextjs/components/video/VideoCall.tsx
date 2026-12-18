"use client";

import { useCallback, useRef, useState } from "react";
import styled from "styled-components";
import { useVideoCall } from "./useVideoCall";

/* The in-match video panel. Collapsed to a single button until a call
 * is actually happening, so it never competes with the board. */

interface Props {
  matchId: string;
  myPlayerId: string;
  opponentName: string;
  /** False when the viewer is not allowed to call — we explain why. */
  allowed: boolean;
  deniedReason?: string | null;
  remedyHref?: string | null;
}

export default function VideoCall(props: Props) {
  const localVideo = useRef<HTMLVideoElement | null>(null);
  const remoteVideo = useRef<HTMLVideoElement | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reportNote, setReportNote] = useState("");
  const [reportDone, setReportDone] = useState(false);

  const onStream = useCallback((which: "local" | "remote", stream: MediaStream | null) => {
    const el = which === "local" ? localVideo.current : remoteVideo.current;
    if (el) el.srcObject = stream;
  }, []);

  const call = useVideoCall({
    matchId: props.matchId,
    myPlayerId: props.myPlayerId,
    opponentName: props.opponentName,
    onStream,
  });
  const { state } = call;

  const submitReport = async () => {
    if (!state.sessionId) return;
    await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subjectKind: "video-session",
        subjectId: state.sessionId,
        reason: reportNote.trim() || "Reported during a video call",
        category: "harassment",
        alsoBlock: true,
      }),
    }).catch(() => {});
    setReportDone(true);
    setReporting(false);
    await call.hangUp();
  };

  if (!props.allowed) {
    return (
      <Panel>
        <Head>Video call</Head>
        <Muted>
          {props.deniedReason ??
            "Video calling is available to verified players aged 18 and over."}
          {props.remedyHref && (
            <>
              {" "}
              <a href={props.remedyHref}>Set it up</a>
            </>
          )}
        </Muted>
      </Panel>
    );
  }

  if (!call.realtimeReady) {
    return (
      <Panel>
        <Head>Video call</Head>
        <Muted>Video calling is not enabled on this environment yet.</Muted>
      </Panel>
    );
  }

  return (
    <Panel>
      <Head>
        Video call
        {state.phase === "live" && <Timer>{fmtSeconds(state.seconds)}</Timer>}
      </Head>

      {state.error && <Error role="alert">{state.error}</Error>}
      {reportDone && (
        <Notice>
          Reported, and the call was ended. Our moderators look at video reports first. You will not
          be matched with this player again.
        </Notice>
      )}

      {(state.phase === "connecting" || state.phase === "live") && (
        <Stage>
          <Remote ref={remoteVideo} autoPlay playsInline />
          <Local ref={localVideo} autoPlay playsInline muted />
          {state.phase === "connecting" && <Connecting>Connecting…</Connecting>}
        </Stage>
      )}

      {state.relayWarning && (state.phase === "connecting" || state.phase === "calling") && (
        <Muted>
          No relay server is configured, so calls can fail on some mobile and office networks.
        </Muted>
      )}

      {state.phase === "idle" && (
        <>
          <Row>
            <Primary type="button" onClick={call.startCall}>Call {props.opponentName}</Primary>
          </Row>
          <Muted>
            Both players must accept before any camera turns on. Nothing is recorded — the stream
            goes directly between the two of you.
          </Muted>
        </>
      )}

      {state.phase === "calling" && (
        <Row>
          <Muted style={{ flex: 1 }}>Ringing {props.opponentName}…</Muted>
          <Ghost type="button" onClick={call.hangUp}>Cancel</Ghost>
        </Row>
      )}

      {state.phase === "ringing" && (
        <>
          <Muted>
            <strong>{state.peerName ?? props.opponentName}</strong> would like to start a video call.
          </Muted>
          <Row>
            <Primary type="button" onClick={call.acceptCall}>Accept</Primary>
            <Ghost type="button" onClick={call.declineCall}>Decline</Ghost>
          </Row>
        </>
      )}

      {(state.phase === "connecting" || state.phase === "live") && (
        <>
          <Row>
            <Ghost type="button" onClick={call.toggleMic} aria-pressed={!state.micOn}>
              {state.micOn ? "Mute" : "Unmute"}
            </Ghost>
            <Ghost type="button" onClick={call.toggleCam} aria-pressed={!state.camOn}>
              {state.camOn ? "Camera off" : "Camera on"}
            </Ghost>
            <Ghost type="button" onClick={() => setReporting((v) => !v)}>Report</Ghost>
            <Danger type="button" onClick={call.hangUp}>End call</Danger>
          </Row>
          {reporting && (
            <ReportBox>
              <label htmlFor="rtc-report">What is happening? This ends the call immediately.</label>
              <textarea
                id="rtc-report"
                rows={3}
                maxLength={500}
                value={reportNote}
                onChange={(e) => setReportNote(e.target.value)}
                placeholder="Describe what you saw or heard."
              />
              <Row>
                <Danger type="button" onClick={submitReport}>Report and end call</Danger>
                <Ghost type="button" onClick={() => setReporting(false)}>Cancel</Ghost>
              </Row>
            </ReportBox>
          )}
        </>
      )}

      {state.phase === "error" && (
        <Row>
          <Ghost type="button" onClick={call.hangUp}>Dismiss</Ghost>
        </Row>
      )}
    </Panel>
  );
}

function fmtSeconds(n: number): string {
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const Panel = styled.section`
  margin-top: 16px; padding: 14px; border: 1px solid var(--border, #2a2218);
  border-radius: 10px; background: var(--bg2, #0d0b08); display: grid; gap: 10px;
`;
const Head = styled.h3`
  margin: 0; font-family: 'Cinzel', serif; font-size: 13px; letter-spacing: .1em;
  text-transform: uppercase; color: var(--gold, #c9a227);
  display: flex; justify-content: space-between; align-items: center;
`;
const Timer = styled.span`
  font-family: SFMono-Regular, Menlo, monospace; font-size: 12px; color: var(--text-muted, #a89880);
`;
const Muted = styled.p`
  margin: 0; font-size: 12.5px; line-height: 1.6; color: var(--text-muted, #a89880);
  a { color: var(--gold-light, #f0c040); }
`;
const Error = styled.p`
  margin: 0; font-size: 12.5px; line-height: 1.55; color: #ff6b7a;
`;
const Notice = styled.p`
  margin: 0; font-size: 12.5px; line-height: 1.55; color: #8fd18f;
`;
const Stage = styled.div`
  position: relative; width: 100%; aspect-ratio: 4 / 3; border-radius: 8px;
  overflow: hidden; background: #000;
`;
const Remote = styled.video`width: 100%; height: 100%; object-fit: cover;`;
const Local = styled.video`
  position: absolute; right: 8px; bottom: 8px; width: 28%; max-width: 140px;
  border-radius: 6px; border: 1px solid rgba(255,255,255,.25); object-fit: cover; background: #111;
`;
const Connecting = styled.div`
  position: absolute; inset: 0; display: grid; place-items: center;
  color: #f0c040; font-size: 13px; background: rgba(0,0,0,.45);
`;
const Row = styled.div`display: flex; gap: 8px; flex-wrap: wrap; align-items: center;`;
const Primary = styled.button`
  background: var(--gold, #c9a227); color: #0a0a0a; border: none; border-radius: 6px;
  padding: 7px 14px; font-size: 12.5px; font-weight: 700; cursor: pointer;
`;
const Ghost = styled.button`
  background: transparent; color: var(--text, #f5f0e8); border: 1px solid var(--border, #2a2218);
  border-radius: 6px; padding: 7px 12px; font-size: 12.5px; cursor: pointer;
  &[aria-pressed="true"] { border-color: #ff6b7a; color: #ff6b7a; }
`;
const Danger = styled.button`
  background: #ff6b7a; color: #000; border: none; border-radius: 6px;
  padding: 7px 12px; font-size: 12.5px; font-weight: 700; cursor: pointer;
`;
const ReportBox = styled.div`
  display: grid; gap: 8px; padding: 10px; border: 1px solid #ff6b7a33; border-radius: 8px;
  label { font-size: 12px; color: var(--text-muted, #a89880); }
  textarea {
    width: 100%; background: var(--bg3, #111009); color: var(--text, #f5f0e8);
    border: 1px solid var(--border, #2a2218); border-radius: 6px; padding: 8px; font-size: 12.5px;
    font-family: inherit; resize: vertical;
  }
`;
