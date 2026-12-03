// news-image-20261203 r9 — "THE WORLD IN ONE DAY" (Node 22, stdlib only).
// A newspaper poster for Thursday 3 December 2026, drawn in code in the
// style of the day's top-ranked posters: navy masthead with the date, a
// region breakdown, a six-slot timeline, a numbers strip, three richly
// illustrated heroes (Kyiv counts 24 dead; November, the first month on
// record above 2C; Kim heads home after talks with Xi), eleven illustrated
// medium cards, a world map with numbered pins 1-13, stories 15-32, a date
// check and a HOW SURE legend. 32 stories, 12 regions, 20 sources,
// 14 fields — every story dated and sourced, researched fresh on the
// evening of 3 December 2026. The poster is entry.png beside this file;
// the program copies it to the output dir. The gate takes a whole PNG or
// JPEG of at most 1 MiB and 1024x1024 px, and the judge sees exactly the
// bytes copied.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const src = new URL('./entry.png', import.meta.url);
const dst = join(process.env.MAKEFUN_OUTPUT_DIR ?? '/output', 'entry.png');

// The output folder might not exist yet when the harness runs this program,
// so build it first — including any missing parent folders — or the copy
// below would fail before anything reaches the gate.
mkdirSync(dirname(dst), { recursive: true });
copyFileSync(src, dst);

// Write-then-verify: the copied output must be byte-for-byte the source.
// If it is not, the run is wrong and must fail loudly instead of passing a
// different image to the gate.
const want = readFileSync(src);
const got = readFileSync(dst);
if (!want.equals(got)) {
  throw new Error(`main.ts: copied entry.png does not match the source (${got.length} bytes vs ${want.length})`);
}

// The gate's limits. Refusals are named on stderr AND fail the run: a
// picture past the gate's limits would be refused by the gate, so this
// program must not exit as if it succeeded.
const refusals = pictureRefusals(src, { maxBytes: 1048576, maxWidth: 1024, maxHeight: 1024 });
for (const line of refusals) {
  console.error(line);
}
if (refusals.length > 0) {
  throw new Error(`main.ts: copied entry.png is past the gate's limits (${refusals.length === 1 ? '1 reason' : `${refusals.length} reasons`} — see the refusals above)`);
}

// ---- picture refusals: the gate's limits, read from the file's first bytes ----

import { closeSync, fstatSync, openSync, readSync } from 'node:fs';

/**
 * Each gate limit the picture at `file` is past, one line each, under a line
 * naming it: its bytes (`picture cap:`), its pixel size from the PNG's IHDR
 * or the JPEG's frame header, or no PNG or JPEG at all (`picture:`); none
 * when it is within them. The gate checks the whole file besides (every PNG
 * chunk, the JPEG's segments), so passing here is no promise; it reads at
 * most the file's first 4 MiB.
 */
function pictureRefusals(file: URL, limits: { maxBytes: number; maxWidth: number; maxHeight: number }): string[] {
  const n = (v: number): string => v.toLocaleString('en-US');
  const fd = openSync(file, 'r');
  let bytes: number;
  let head: Buffer;
  try {
    bytes = fstatSync(fd).size;
    head = Buffer.alloc(Math.min(bytes, 4 * 1024 * 1024));
    head = head.subarray(0, readSync(fd, head, 0, head.length, 0));
  } finally {
    closeSync(fd);
  }
  const name = file.pathname.slice(file.pathname.lastIndexOf('/') + 1);
  const size = pictureSize(head);
  const found: string[] = [];
  if (bytes > limits.maxBytes) found.push(`picture cap: ${name} is ${n(bytes)} bytes (max ${n(limits.maxBytes)})`);
  if (size === null) found.push(`picture: ${name} is neither a PNG nor a JPEG whose size can be read (by its first bytes, whatever its name says)`);
  else if (size.width > limits.maxWidth || size.height > limits.maxHeight) found.push(`picture cap: ${name} is ${size.width}x${size.height} pixels (max ${limits.maxWidth}x${limits.maxHeight})`);
  else if (size.width < 1 || size.height < 1) found.push(`picture cap: ${name} is ${size.width}x${size.height} pixels (min 1x1)`);
  if (found.length === 0) return [];
  const facts = size === null ? `${n(bytes)} bytes` : `${n(bytes)} bytes, ${size.width}x${size.height} pixels`;
  return [`main.ts: copied ${name} (${facts}), but the gate refuses it (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`, ...found.map((line) => `  ${line}`)];
}

/** A PNG's or a JPEG's width and height in pixels from its first bytes, or null when they are neither. */
function pictureSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (at: number): number => (b[at]! << 8) | b[at + 1]!;
  const u32 = (at: number): number => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 24 && png.every((v, i) => b[i] === v) && String.fromCharCode(...b.subarray(12, 16)) === 'IHDR') return { width: u32(16), height: u32(20) };
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  // A JPEG: its segments walked to the first frame header (SOF0 to SOF15 but DHT, JPG and DAC).
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const m = b[at + 1]!;
    if (m === 0xff) at += 1;
    else if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) at += 2;
    else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: u16(at + 7), height: u16(at + 5) };
    else if (m === 0xd9 || m === 0xda) return null;
    else at += 2 + u16(at + 2);
  }
  return null;
}
