"use client";

import type { Piece } from "./jigsaw";
import type { PuzzleDesign } from "./designs";

/* =================================================================== *
 * Turning a design into pixels.
 *
 * Everything downstream — the sphere texture and every tray thumbnail —
 * is cut from ONE canvas, so a piece's thumbnail and the patch it fills
 * on the sphere can never disagree.
 *
 * The canvas is equirectangular: x is longitude 0..2π, y is latitude
 * north pole to south. That is exactly how three.js maps a sphere's
 * default UVs, so no manual UV work is needed anywhere.
 * =================================================================== */

export const TEXTURE_W = 2048;
export const TEXTURE_H = 1024;

export async function buildDesignCanvas(design: PuzzleDesign): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_W;
  canvas.height = TEXTURE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");

  if (design.kind === "artwork" && design.file) {
    await drawImageFile(ctx, design.file);
    return canvas;
  }
  if (design.pattern === "starfield") drawStarfield(ctx);
  else drawGeneratedWorld(ctx);
  return canvas;
}

/** Build the canvas from a painted 14x8 Creation Station grid. */
export function buildGridCanvas(grid: string[][]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_W;
  canvas.height = TEXTURE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  const rows = grid.length || 1;
  const cols = grid[0]?.length || 1;
  const cw = TEXTURE_W / cols;
  const ch = TEXTURE_H / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = grid[r][c] || "#1a1612";
      ctx.fillRect(c * cw, r * ch, Math.ceil(cw), Math.ceil(ch));
    }
  }
  return canvas;
}

async function drawImageFile(ctx: CanvasRenderingContext2D, src: string): Promise<void> {
  const img = await loadImage(src);
  // Cover-fit so a file that is not exactly 2:1 still wraps cleanly.
  const scale = Math.max(TEXTURE_W / img.width, TEXTURE_H / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, (TEXTURE_W - w) / 2, (TEXTURE_H - h) / 2, w, h);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${src}`));
    img.src = src;
  });
}

/* ---------------------------- Generators --------------------------- */

/**
 * Noise resolution. The planet is generated at half the texture size
 * and upscaled: five octaves over two million pixels would stall the
 * main thread, and a sphere this size shows no difference.
 */
const NOISE_W = 1024;
const NOISE_H = 512;

/* --- 3D value noise -------------------------------------------------
 *
 * Sampled on the sphere's SURFACE rather than on the flat image, which
 * buys two things for free: the seam where longitude wraps is
 * invisible, and the poles do not smear, because there is no
 * projection involved at the point the noise is evaluated.
 */

function hash3(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), xf);
  const x10 = lerp(c(0, 1, 0), c(1, 1, 0), xf);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), xf);
  const x11 = lerp(c(0, 1, 1), c(1, 1, 1), xf);
  return lerp(lerp(x00, x10, yf), lerp(x01, x11, yf), zf);
}

function fbm(x: number, y: number, z: number, octaves = 5): number {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise3(x * freq, y * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;   // not exactly 2, so octaves do not line up
  }
  return sum / norm;
}

/**
 * Kings' World — a generated planet: oceans, coastlines, continents,
 * mountains and ice caps.
 *
 * This is a PLACEHOLDER for the real product artwork, and it is the
 * shape a placeholder has to take. A jigsaw only works if every piece
 * looks different from every other piece; the repeating lattice that
 * was here before made all 240 pieces identical, which is not a puzzle
 * at all. A planet gives every region its own colour and coastline, so
 * a piece can actually be placed by looking at it.
 */
function drawGeneratedWorld(ctx: CanvasRenderingContext2D): void {
  const small = document.createElement("canvas");
  small.width = NOISE_W;
  small.height = NOISE_H;
  const sctx = small.getContext("2d");
  if (!sctx) return;

  const img = sctx.createImageData(NOISE_W, NOISE_H);
  const data = img.data;

  for (let py = 0; py < NOISE_H; py += 1) {
    const theta = (py / NOISE_H) * Math.PI;      // 0 = north pole
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    for (let px = 0; px < NOISE_W; px += 1) {
      const lon = (px / NOISE_W) * Math.PI * 2;
      const sx = sinT * Math.cos(lon);
      const sy = cosT;
      const sz = sinT * Math.sin(lon);

      // Continents at low frequency, detail on top.
      const base = fbm(sx * 1.9, sy * 1.9, sz * 1.9, 5);
      const detail = fbm(sx * 7.3 + 11, sy * 7.3 + 11, sz * 7.3 + 11, 3);
      const h = base * 0.82 + detail * 0.18;

      // Latitude drives climate, so the poles freeze and the tropics
      // are dry — large-scale colour bands make pieces easier to place.
      const lat = Math.abs(cosT);
      const polar = Math.max(0, (lat - 0.72) / 0.28);

      let r: number, g: number, b: number;
      if (h < 0.46) {
        // Deep ocean to shelf.
        const t = h / 0.46;
        r = 8 + t * 14; g = 26 + t * 50; b = 62 + t * 86;
      } else if (h < 0.485) {
        r = 40; g = 96; b = 150;                 // shallows
      } else if (h < 0.5) {
        r = 190; g = 176; b = 124;               // beach
      } else if (h < 0.58) {
        const t = (h - 0.5) / 0.08;
        const arid = Math.max(0, 1 - lat * 1.9); // tropics run sandy
        r = 86 + t * 24 + arid * 70;
        g = 122 + t * 22 - arid * 12;
        b = 58 + t * 12 - arid * 18;
      } else if (h < 0.66) {
        const t = (h - 0.58) / 0.08;
        r = 96 + t * 28; g = 92 + t * 18; b = 66 + t * 14;   // highland
      } else {
        const t = Math.min(1, (h - 0.66) / 0.14);
        r = 126 + t * 110; g = 120 + t * 112; b = 112 + t * 116; // peaks
      }

      // Ice caps blended, not stamped, so the edge is irregular.
      if (polar > 0) {
        const ice = Math.min(1, polar * (0.65 + detail * 0.7));
        r += (236 - r) * ice; g += (242 - g) * ice; b += (250 - b) * ice;
      }

      const i = (py * NOISE_W + px) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  }

  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0, 0, TEXTURE_W, TEXTURE_H);
}

/**
 * Night Sphere — a star field with large coloured nebulae. The nebulae
 * are the point: they give each region of the sphere its own cast, so
 * pieces remain tellable apart. Deterministic, so the same puzzle looks
 * the same for everyone.
 */
function drawStarfield(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#05060e";
  ctx.fillRect(0, 0, TEXTURE_W, TEXTURE_H);

  let s = 123456789;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };

  const hues = [265, 200, 330, 180, 285, 20];
  for (let i = 0; i < 30; i += 1) {
    const x = rand() * TEXTURE_W;
    const y = rand() * TEXTURE_H;
    const r = 140 + rand() * 320;
    const hue = hues[Math.floor(rand() * hues.length)];
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `hsla(${hue} 75% 62% / .42)`);
    grad.addColorStop(0.45, `hsla(${hue} 72% 46% / .18)`);
    grad.addColorStop(1, "hsla(0 0% 0% / 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // Mirror anything crossing the seam so the wrap is invisible.
    if (x < r || x > TEXTURE_W - r) {
      const mx = x < r ? x + TEXTURE_W : x - TEXTURE_W;
      const g2 = ctx.createRadialGradient(mx, y, 0, mx, y, r);
      g2.addColorStop(0, `hsla(${hue} 75% 62% / .42)`);
      g2.addColorStop(0.45, `hsla(${hue} 72% 46% / .18)`);
      g2.addColorStop(1, "hsla(0 0% 0% / 0)");
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(mx, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (let i = 0; i < 3000; i += 1) {
    const x = rand() * TEXTURE_W;
    const y = rand() * TEXTURE_H;
    const r = rand() * 1.7 + 0.3;
    const bright = 0.35 + rand() * 0.65;
    ctx.fillStyle = `rgba(255,255,255,${bright.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 60; i += 1) {
    const x = rand() * TEXTURE_W;
    const y = rand() * TEXTURE_H;
    const r = 3 + rand() * 3.5;
    const hue = 30 + rand() * 190;
    ctx.fillStyle = `hsl(${hue} 90% 86%)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `hsla(${hue} 90% 80% / .55)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - r * 4.5, y); ctx.lineTo(x + r * 4.5, y);
    ctx.moveTo(x, y - r * 4.5); ctx.lineTo(x, y + r * 4.5);
    ctx.stroke();
  }
}

/* ---------------------------- Thumbnails --------------------------- */

const thumbCache = new WeakMap<HTMLCanvasElement, Map<number, string>>();

/**
 * Cut one piece's patch out of the design canvas as a data URL for the
 * tray. Cached per canvas, because a 240-piece puzzle would otherwise
 * re-cut every thumbnail on each render.
 */
export function pieceThumbnail(
  source: HTMLCanvasElement, piece: Piece, size = 96,
): string {
  let cache = thumbCache.get(source);
  if (!cache) { cache = new Map(); thumbCache.set(source, cache); }
  const hit = cache.get(piece.id);
  if (hit) return hit;

  const sx = piece.uv.x * source.width;
  const sy = piece.uv.y * source.height;
  const sw = Math.max(1, piece.uv.w * source.width);
  const sh = Math.max(1, piece.uv.h * source.height);

  const out = document.createElement("canvas");
  const ratio = sw / sh;
  out.width = Math.max(24, Math.round(ratio >= 1 ? size : size * ratio));
  out.height = Math.max(24, Math.round(ratio >= 1 ? size / ratio : size));
  const ctx = out.getContext("2d");
  if (!ctx) return "";
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, out.width, out.height);

  const url = out.toDataURL("image/png");
  cache.set(piece.id, url);
  return url;
}
