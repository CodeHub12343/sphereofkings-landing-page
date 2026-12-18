"use client";

import dynamic from "next/dynamic";

/** Client-only boundary: WebRTC and the realtime client never SSR. */
const VideoCall = dynamic(() => import("./VideoCall"), { ssr: false });
export default VideoCall;
