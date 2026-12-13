// Generates SplitCircle's app icons with no dependencies (Node >= 22: zlib.crc32).
//   node scripts/generate-icons.mjs   (or: npm run icons)
// Outputs (Next.js metadata file conventions):
//   src/app/icon.svg       modern browsers
//   src/app/favicon.ico    legacy browsers / default /favicon.ico request (16, 32, 48 px PNG-in-ICO)
//   src/app/apple-icon.png iOS home screen (180 px, opaque, square; iOS rounds the corners)
// The mark is drawn on a 64x64 grid. Keep it in sync with src/components/brand/brand-logo.tsx.
import { writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
import { fileURLToPath } from "node:url";

const INDIGO = [0x4f, 0x46, 0xe5];
const AMBER = [0xf5, 0x9e, 0x0b];
const WHITE = [0xff, 0xff, 0xff];

const GRID = 64;
const CORNER = 14; // rounded-square radius
const CX = 32;
const CY = 32;
const R = 19; // circle radius
const LEFT_EDGE = 30; // left half: x <= 30
const RIGHT_EDGE = 34; // right half: x >= 34 (4-unit gap = the "split")

const chordHalf = Math.sqrt(R * R - (CX - LEFT_EDGE) ** 2);
const top = (CY - chordHalf).toFixed(3);
const bottom = (CY + chordHalf).toFixed(3);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID} ${GRID}">
  <rect width="${GRID}" height="${GRID}" rx="${CORNER}" fill="#4F46E5"/>
  <path d="M${LEFT_EDGE} ${top}A${R} ${R} 0 0 0 ${LEFT_EDGE} ${bottom}Z" fill="#FFFFFF"/>
  <path d="M${RIGHT_EDGE} ${top}A${R} ${R} 0 0 1 ${RIGHT_EDGE} ${bottom}Z" fill="#F59E0B"/>
</svg>
`;

function insideRoundedSquare(x, y) {
  const qx = Math.max(CORNER - x, 0, x - (GRID - CORNER));
  const qy = Math.max(CORNER - y, 0, y - (GRID - CORNER));
  return qx * qx + qy * qy <= CORNER * CORNER;
}

/** Colour of one sample point on the 64-unit grid, or null when transparent. */
function sample(x, y, rounded) {
  if (rounded && !insideRoundedSquare(x, y)) return null;
  if ((x - CX) ** 2 + (y - CY) ** 2 <= R * R) {
    if (x <= LEFT_EDGE) return WHITE;
    if (x >= RIGHT_EDGE) return AMBER;
  }
  return INDIGO;
}

/** Rasterises the mark to RGBA with 8x8 supersampling for smooth edges. */
function rasterise(size, rounded) {
  const SS = 8;
  const px = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let pxl = 0; pxl < size; pxl++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = ((pxl + (sx + 0.5) / SS) / size) * GRID;
          const y = ((py + (sy + 0.5) / SS) / size) * GRID;
          const c = sample(x, y, rounded);
          if (c) { r += c[0]; g += c[1]; b += c[2]; a += 1; }
        }
      }
      const i = (py * size + pxl) * 4;
      if (a > 0) {
        px[i] = Math.round(r / a);
        px[i + 1] = Math.round(g / a);
        px[i + 2] = Math.round(b / a);
      }
      px[i + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  return px;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function encodeIco(pngs) {
  const header = Buffer.alloc(6 + 16 * pngs.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + i * 16;
    header[e] = size >= 256 ? 0 : size;
    header[e + 1] = size >= 256 ? 0 : size;
    header.writeUInt16LE(1, e + 4); // colour planes
    header.writeUInt16LE(32, e + 6); // bits per pixel
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...pngs.map((p) => p.data)]);
}

const out = (rel) => fileURLToPath(new URL(`../${rel}`, import.meta.url));

writeFileSync(out("src/app/icon.svg"), svg);
writeFileSync(
  out("src/app/favicon.ico"),
  encodeIco([16, 32, 48].map((size) => ({ size, data: encodePng(size, rasterise(size, true)) }))),
);
writeFileSync(out("src/app/apple-icon.png"), encodePng(180, rasterise(180, false)));
console.log("Generated src/app/icon.svg, src/app/favicon.ico, src/app/apple-icon.png");
