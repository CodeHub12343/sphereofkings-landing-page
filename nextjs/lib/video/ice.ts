import "server-only";

/* =================================================================== *
 * ICE configuration for the peer-to-peer video layer.
 *
 * STUN alone works for most home networks. Symmetric NAT and many
 * mobile carriers need a TURN relay, so TURN is configurable three
 * ways, in order of preference:
 *
 *   1. TURN_URLS + TURN_USERNAME + TURN_CREDENTIAL   (static creds)
 *   2. TURN_SECRET + TURN_URLS                       (coturn REST auth,
 *      time-limited credentials minted per call — the recommended
 *      production setup: a leaked credential expires in minutes)
 *   3. nothing                                       (STUN only; calls
 *      will fail for roughly 8-15% of peer pairs, and the client says
 *      so instead of spinning forever)
 * =================================================================== */

import { createHmac } from "crypto";
import { TURN_CREDENTIAL_TTL_SECONDS } from "./policy";

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface IceConfig {
  iceServers: IceServer[];
  /** True when a relay is available — the client warns the user if not. */
  hasRelay: boolean;
  /** Seconds until the minted credentials stop working. */
  ttlSeconds: number;
}

const DEFAULT_STUN = [
  "stun:stun.l.google.com:19302",
  "stun:global.stun.twilio.com:3478",
];

const TTL_SECONDS = TURN_CREDENTIAL_TTL_SECONDS;

function turnUrls(): string[] {
  const raw = process.env.TURN_URLS ?? "";
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

/**
 * Build the ICE config for one player. `identity` is embedded in REST
 * credentials so a relay session can be traced back to an account in
 * the TURN server's own logs — necessary for abuse response.
 */
export function iceConfig(identity: string): IceConfig {
  const stun = (process.env.STUN_URLS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const servers: IceServer[] = [{ urls: stun.length ? stun : DEFAULT_STUN }];

  const urls = turnUrls();
  const secret = process.env.TURN_SECRET;
  const staticUser = process.env.TURN_USERNAME;
  const staticCred = process.env.TURN_CREDENTIAL;

  if (urls.length && secret) {
    // coturn `use-auth-secret` scheme: username is "<expiry>:<identity>"
    // and the credential is base64(HMAC-SHA1(username, secret)).
    const expiry = Math.floor(Date.now() / 1000) + TTL_SECONDS;
    const username = `${expiry}:${identity}`;
    const credential = createHmac("sha1", secret).update(username).digest("base64");
    servers.push({ urls, username, credential });
    return { iceServers: servers, hasRelay: true, ttlSeconds: TTL_SECONDS };
  }

  if (urls.length && staticUser && staticCred) {
    servers.push({ urls, username: staticUser, credential: staticCred });
    return { iceServers: servers, hasRelay: true, ttlSeconds: TTL_SECONDS };
  }

  return { iceServers: servers, hasRelay: false, ttlSeconds: TTL_SECONDS };
}

export function hasTurn(): boolean {
  const urls = turnUrls();
  return urls.length > 0 && (!!process.env.TURN_SECRET ||
    (!!process.env.TURN_USERNAME && !!process.env.TURN_CREDENTIAL));
}
