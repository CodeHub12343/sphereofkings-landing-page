"use client";

import dynamic from "next/dynamic";

const Board = dynamic(() => import("@/components/game/MindSphereBoard"), { ssr: false });
export default Board;
