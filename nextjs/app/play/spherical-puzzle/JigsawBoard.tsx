"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { Piece } from "@/lib/games/spherical-puzzle/jigsaw";

/* =================================================================== *
 * The sphere itself.
 *
 * Each piece is its own partial-sphere mesh, exactly the patch of
 * surface it owns. An empty slot renders as a recessed dark socket on
 * the frame; a placed piece sits proud of it, textured with its own
 * part of the picture — the same arrangement as the physical product,
 * where pieces clip onto a moulded ball.
 *
 * three.js gives a PARTIAL sphere UVs that span 0..1 across the patch,
 * not across the globe, so every piece would show the whole picture
 * squeezed into it. remapUVs fixes that: each piece's UVs are scaled
 * and offset into its own window of the equirectangular image, which
 * is what makes the picture line up across the whole sphere.
 * =================================================================== */

const FRAME_RADIUS = 0.93;
const SOCKET_RADIUS = 0.965;
const PIECE_RADIUS = 1;
const POP_MS = 260;
/**
 * Shrink each tile slightly inside its own cell so the dark frame shows
 * between pieces. Without this the tiles meet exactly and the sphere
 * reads as one painted ball rather than a jigsaw of separate pieces.
 */
const SEAM = 0.085;

interface Props {
  pieces: Piece[];
  placed: boolean[];
  /** Tray piece the player is holding, if any. */
  heldPiece: number | null;
  /** Slot the hint is pointing at. */
  hintSlot: number | null;
  /**
   * Show the picture faintly on empty sockets.
   *
   * Without this the sphere is 240 identical brown holes and the only
   * way to know where a piece goes is to already know — which is not a
   * puzzle, it is a lottery. The physical product gets this for free:
   * you hold the piece and see the whole ball at once, at a resolution
   * no thumbnail can match. On a screen the guide is what restores it.
   */
  guide: boolean;
  /** Slot that was just refused, flashed red where the player clicked. */
  wrongSlot: number | null;
  /** The design, already rasterised. */
  source: HTMLCanvasElement | null;
  onPlace: (slotId: number) => void;
  /** Spin gently until the first piece goes in. */
  idle: boolean;
}

export default function JigsawBoard(props: Props) {
  return (
    <Canvas
      camera={{ position: [0, 0, 3.1], fov: 42 }}
      dpr={[1, 2]}
      style={{
        width: "100%",
        aspectRatio: "1 / 1",
        maxHeight: "46vh",
        background: "radial-gradient(circle at 50% 40%, #16120a 0%, #0a0a0a 70%)",
        borderRadius: 12,
        border: "1px solid var(--border, #2a2218)",
        touchAction: "none",
      }}
    >
      <ambientLight intensity={1.05} />
      <directionalLight position={[4, 6, 5]} intensity={1.5} />
      <directionalLight position={[-5, -3, -4]} intensity={0.55} color="#f0c040" />
      <pointLight position={[0, 0, 3]} intensity={0.6} />
      <Scene {...props} />
      <OrbitControls
        enablePan={false}
        enableZoom
        minDistance={2.1}
        maxDistance={5.5}
        rotateSpeed={0.8}
        autoRotate={props.idle && props.hintSlot === null}
        autoRotateSpeed={0.9}
      />
    </Canvas>
  );
}

function Scene({ pieces, placed, heldPiece, hintSlot, guide, wrongSlot, source, onPlace }: Props) {
  const texture = useMemo(() => {
    if (!source) return null;
    const t = new THREE.CanvasTexture(source);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }, [source]);

  useEffect(() => () => texture?.dispose(), [texture]);

  // One material for every placed piece — they all read the same image,
  // only their UV windows differ.
  const pieceMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: texture ?? undefined,
        roughness: 0.55,
        metalness: 0.08,
      }),
    [texture],
  );
  useEffect(() => () => pieceMaterial.dispose(), [pieceMaterial]);

  /**
   * Empty sockets. Four shared materials rather than one per piece,
   * because a 240-piece sphere would otherwise build 240 materials.
   *
   * MeshStandardMaterial multiplies `map` by `color`, so a dark colour
   * over the picture gives a recessed, dimmed version of what belongs
   * there — visible enough to aim at, far too dim to be mistaken for a
   * placed piece.
   */
  const socketMaterials = useMemo(() => {
    const make = (color: string, emissive: string, intensity: number) =>
      new THREE.MeshStandardMaterial({
        map: guide ? texture ?? undefined : undefined,
        // With the guide on the map is also the emissive map, so a dark
        // design (Night Sphere) still reads. Multiplying a dark image by
        // a dim colour and relying on scene lighting gave a black ball,
        // which is the failure this guide exists to fix.
        emissiveMap: guide ? texture ?? undefined : undefined,
        color,
        emissive,
        emissiveIntensity: intensity,
        roughness: 0.9,
        metalness: 0.15,
      });
    return {
      // With the guide on, the colour is the dimmer; with it off, it is
      // the whole of what the socket shows. A socket must stay clearly
      // dimmer than a placed piece, or the player cannot see progress.
      idle: make(guide ? "#8e8779" : "#3d352b", guide ? "#4a463d" : "#141008", guide ? 0.55 : 0.3),
      holding: make(guide ? "#b3ab99" : "#4a4134", guide ? "#5f594b" : "#1d170c", guide ? 0.7 : 0.45),
      hint: make(guide ? "#d8bb6a" : "#8a6a1c", "#f0c040", 0.85),
      wrong: make("#a8463c", "#ff5a46", 0.95),
    };
  }, [guide, texture]);

  useEffect(
    () => () => Object.values(socketMaterials).forEach((m) => m.dispose()),
    [socketMaterials],
  );

  // Drag detection: OrbitControls and "click a socket" share the same
  // pointer, so a rotate must not drop a piece.
  const down = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);

  // A hint that lights a socket on the far side of the sphere is no
  // help, so the sphere turns to bring it to the player.
  //
  // It has to aim at the CAMERA, not at a fixed axis: the sphere idles
  // with the camera orbiting, so "+Z" stops being "the front" within a
  // second or two. Aiming at a fixed axis is what made the first
  // version light a socket off to the side.
  const groupRef = useRef<THREE.Group>(null);
  const localDir = useRef<THREE.Vector3 | null>(null);
  const { camera } = useThree();

  useEffect(() => {
    if (hintSlot === null) { localDir.current = null; return; }
    const piece = pieces.find((p) => p.id === hintSlot);
    if (!piece) { localDir.current = null; return; }
    const phi = piece.phiStart + piece.phiLength / 2;
    const theta = piece.thetaStart + piece.thetaLength / 2;
    // Matches three.js SphereGeometry's own parameterisation.
    localDir.current = new THREE.Vector3(
      -Math.cos(phi) * Math.sin(theta),
      Math.cos(theta),
      Math.sin(phi) * Math.sin(theta),
    ).normalize();
  }, [hintSlot, pieces]);

  const wanted = useMemo(() => new THREE.Quaternion(), []);
  const camDir = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g || !localDir.current) return;
    // The face of the sphere pointing at the camera.
    camDir.copy(camera.position).normalize();
    wanted.setFromUnitVectors(localDir.current, camDir);
    g.quaternion.slerp(wanted, Math.min(1, delta * 5));
  });

  return (
    <group
      ref={groupRef}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        down.current = { x: e.clientX, y: e.clientY };
        dragged.current = false;
      }}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        if (!down.current) return;
        const dx = e.clientX - down.current.x;
        const dy = e.clientY - down.current.y;
        if (dx * dx + dy * dy > 36) dragged.current = true;
      }}
    >
      {/* The moulded frame the pieces clip onto. */}
      <mesh>
        <sphereGeometry args={[FRAME_RADIUS, 48, 32]} />
        <meshStandardMaterial color="#0c0a06" roughness={0.95} metalness={0.1} />
      </mesh>

      {pieces.map((piece) => (
        <PieceMesh
          key={piece.id}
          piece={piece}
          placed={!!placed[piece.id]}
          material={pieceMaterial}
          socketMaterials={socketMaterials}
          isHint={hintSlot === piece.id}
          isWrong={wrongSlot === piece.id}
          holding={heldPiece !== null}
          onSelect={() => {
            if (dragged.current) return;
            onPlace(piece.id);
          }}
        />
      ))}

      {/* The stand, so it reads as the product rather than a floating ball. */}
      <mesh position={[0, -1.22, 0]}>
        <cylinderGeometry args={[0.42, 0.52, 0.09, 36]} />
        <meshStandardMaterial color="#0f0d09" roughness={0.8} metalness={0.3} />
      </mesh>
      <mesh position={[0, -1.1, 0]}>
        <cylinderGeometry args={[0.1, 0.14, 0.16, 24]} />
        <meshStandardMaterial color="#0f0d09" roughness={0.8} metalness={0.3} />
      </mesh>
    </group>
  );
}

function PieceMesh({
  piece, placed, material, socketMaterials, isHint, isWrong, holding, onSelect,
}: {
  piece: Piece;
  placed: boolean;
  material: THREE.Material;
  socketMaterials: {
    idle: THREE.Material; holding: THREE.Material;
    hint: THREE.Material; wrong: THREE.Material;
  };
  isHint: boolean;
  isWrong: boolean;
  holding: boolean;
  onSelect: () => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const poppedAt = useRef<number | null>(null);
  const wasPlaced = useRef(placed);
  const [hovered, setHovered] = useState(false);

  const geometry = useMemo(() => {
    // Segment counts scale with the piece's angular size so a 24-piece
    // sphere stays smooth and a 240-piece one stays cheap.
    const wSeg = Math.max(3, Math.round(piece.phiLength * 9));
    const hSeg = Math.max(2, Math.round(piece.thetaLength * 9));
    const phiInset = piece.phiLength * SEAM;
    const thetaInset = piece.thetaLength * SEAM;
    const geo = new THREE.SphereGeometry(
      PIECE_RADIUS, wSeg, hSeg,
      piece.phiStart + phiInset / 2, piece.phiLength - phiInset,
      piece.thetaStart + thetaInset / 2, piece.thetaLength - thetaInset,
    );
    remapUVs(geo, piece);
    return geo;
  }, [piece]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  // A refused drop is shown at the socket the player actually clicked.
  // The banner above the sphere was the only feedback before, and on a
  // tall layout it lands off-screen — so the game read as "nothing
  // happens when I click".
  const socketMaterial = isWrong
    ? socketMaterials.wrong
    : isHint
    ? socketMaterials.hint
    : holding
    ? socketMaterials.holding
    : socketMaterials.idle;

  useEffect(() => {
    if (placed && !wasPlaced.current) poppedAt.current = performance.now();
    wasPlaced.current = placed;
  }, [placed]);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    let scale = placed ? 1 : SOCKET_RADIUS / PIECE_RADIUS;
    if (placed && poppedAt.current !== null) {
      const t = (performance.now() - poppedAt.current) / POP_MS;
      if (t >= 1) poppedAt.current = null;
      else scale = 1 + Math.sin(Math.min(1, t) * Math.PI) * 0.06;
    }
    if (!placed && (hovered || isHint) && holding) scale += 0.012;
    // A short wobble, so the refusal is felt as well as seen.
    if (isWrong) scale += Math.sin(performance.now() / 45) * 0.03;
    mesh.scale.setScalar(scale);
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={placed ? material : socketMaterial}
      onPointerUp={(e: ThreeEvent<PointerEvent>) => {
        if (placed) return;
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        if (placed) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = holding ? "pointer" : "grab";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "";
      }}
    />
  );
}

/**
 * Scale and offset a partial sphere's UVs into the piece's window of
 * the equirectangular image.
 *
 * three.js gives v = 1 at the patch's top edge. A canvas texture is
 * flipped (flipY), so v = 1 is the image's first row — which is why the
 * vertical term is (1 - y - h) + v * h rather than y + v * h.
 */
function remapUVs(geo: THREE.BufferGeometry, piece: Piece): void {
  const uv = geo.getAttribute("uv");
  if (!uv) return;
  const { x, y, w, h } = piece.uv;
  for (let i = 0; i < uv.count; i += 1) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, x + u * w, 1 - y - h + v * h);
  }
  uv.needsUpdate = true;
}
