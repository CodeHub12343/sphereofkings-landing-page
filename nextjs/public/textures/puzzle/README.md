# Puzzle artwork

Drop one flat **equirectangular** image here per design. The server checks this folder at request
time, so a file added here becomes playable on the next page load — no code change, no deploy flag.

| File | Design |
|---|---|
| `earth.jpg` | Earth |
| `galaxy.jpg` | Galaxy |
| `lion.jpg` | Lion |
| `moon.jpg` | Moon |
| `ocean.jpg` | Ocean |

`.jpg`, `.jpeg`, `.png` and `.webp` all work.

## What "equirectangular" means here

The flat map that wraps around the sphere — the same reference sheet that ships in the box, and the
one shown beside the globe on the product photography.

- **Aspect ratio 2:1.** Width is longitude (0° to 360°), height is latitude (north pole at the top,
  south pole at the bottom).
- **2048 × 1024 minimum**; 4096 × 2048 is better for the 240-piece sphere.
- **The left and right edges must join.** They meet at the seam on the back of the sphere, and a
  mismatch is visible as a stripe.
- Anything that is not 2:1 is centre-cropped to fit, so supply the right ratio rather than relying
  on that.

This is the same artwork the manufacturer prints from, so the file that produced the physical
sphere is the file you want here.

## While a file is missing

The design picker lists it as awaiting artwork and it cannot be selected. The game stays playable
on the two built-in patterns, which are drawn in code and labelled as Sphere of Kings patterns —
they never stand in for a product design.
