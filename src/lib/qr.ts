/**
 * Minimal, pure-TypeScript ISO/IEC 18004 QR Code Matrix Generator (Byte mode, EC Level L).
 * Supports Versions 1–6 (up to 134 UTF-8 bytes) — ideal for compact emergency handoff payloads
 * with zero external dependencies and 100% offline execution.
 */

type VersionSpec = {
  version: number;
  size: number;
  dataCodewords: number;
  ecCodewords: number;
  blocks: number; // single-group versions 1-5, 2 blocks for v6
  alignCenters: number[];
};

const VERSIONS: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecCodewords: 7, blocks: 1, alignCenters: [] },
  { version: 2, size: 25, dataCodewords: 34, ecCodewords: 10, blocks: 1, alignCenters: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecCodewords: 15, blocks: 1, alignCenters: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecCodewords: 20, blocks: 1, alignCenters: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecCodewords: 26, blocks: 1, alignCenters: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, ecCodewords: 18, blocks: 2, alignCenters: [6, 34] },
];

// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: number[], ecLen: number): number[] {
  const gen = rsGenerator(ecLen);
  const msg = [...data, ...new Array(ecLen).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const coef = msg[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        msg[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return msg.slice(data.length);
}

function encodeBits(bytes: Uint8Array, spec: VersionSpec): number[] {
  const bits: number[] = [];
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  // Byte mode indicator: 0100
  push(0b0100, 4);
  // Character count (8 bits for versions 1-9)
  push(bytes.length, 8);
  for (const b of bytes) push(b, 8);

  const maxBits = spec.dataCodewords * 8;
  const terminator = Math.min(4, maxBits - bits.length);
  push(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    codewords.push(byte);
  }
  let padIdx = 0;
  const pads = [0xec, 0x11];
  while (codewords.length < spec.dataCodewords) {
    codewords.push(pads[padIdx % 2]);
    padIdx++;
  }
  return codewords;
}

function interleaveWithEC(dataCW: number[], spec: VersionSpec): number[] {
  if (spec.blocks === 1) {
    return [...dataCW, ...rsRemainder(dataCW, spec.ecCodewords)];
  }
  const blockSize = spec.dataCodewords / spec.blocks;
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataCW.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, spec.ecCodewords));
  }
  const out: number[] = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.blocks; b++) out.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecCodewords; i++) {
    for (let b = 0; b < spec.blocks; b++) out.push(ecBlocks[b][i]);
  }
  return out;
}

// BCH format information for EC Level L (01) and mask 0..7
const FORMAT_INFO_L = [
  0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
];

function createBaseMatrix(spec: VersionSpec) {
  const n = spec.size;
  const m: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  const reserved: boolean[][] = Array.from({ length: n }, () => new Array(n).fill(false));

  const set = (r: number, c: number, val: number) => {
    m[r][c] = val;
    reserved[r][c] = true;
  };

  const placeFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const border = inBox && (dr === 0 || dr === 6 || dc === 0 || dc === 6);
        const center = inBox && dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        set(r, c, border || center ? 1 : 0);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // Alignment patterns
  const centers = spec.alignCenters;
  for (const r0 of centers) {
    for (const c0 of centers) {
      if (reserved[r0][c0]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          set(r0 + dr, c0 + dc, dark ? 1 : 0);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    set(6, i, i % 2 === 0 ? 1 : 0);
    set(i, 6, i % 2 === 0 ? 1 : 0);
  }

  // Dark module
  set(n - 8, 8, 1);

  // Reserve format info areas
  for (let i = 0; i <= 8; i++) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 1 - i] = true;
  }
  for (let i = 0; i < 7; i++) {
    reserved[n - 1 - i][8] = true;
  }

  return { m, reserved };
}

function writeFormatInfo(m: number[][], n: number, mask: number) {
  const bits = FORMAT_INFO_L[mask];
  // Top-left horizontal & vertical
  for (let i = 0; i <= 5; i++) m[8][i] = (bits >>> (14 - i)) & 1;
  m[8][7] = (bits >>> 8) & 1;
  m[8][8] = (bits >>> 7) & 1;
  m[7][8] = (bits >>> 6) & 1;
  for (let i = 0; i <= 5; i++) m[5 - i][8] = (bits >>> (5 - i)) & 1;

  // Bottom-left vertical & top-right horizontal
  for (let i = 0; i < 7; i++) m[n - 1 - i][8] = (bits >>> (14 - i)) & 1;
  for (let i = 0; i < 8; i++) m[8][n - 8 + i] = (bits >>> (7 - i)) & 1;
}

function maskFn(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function placeData(m: number[][], reserved: boolean[][], n: number, codewords: number[], mask: number) {
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let col = n - 1;
  let goingUp = true;

  while (col > 0) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const r = goingUp ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        if (maskFn(mask, r, c)) bit ^= 1;
        m[r][c] = bit;
      }
    }
    goingUp = !goingUp;
    col -= 2;
  }
}

function penalty(m: number[][], n: number): number {
  let score = 0;
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (m[r][c] === m[r][c - 1]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (m[r][c] === m[r - 1][c]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
    }
  }
  return score;
}

export function generateQrMatrix(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSIONS.find((v) => bytes.length <= v.dataCodewords - 2);
  if (!spec) return null;

  const dataCW = encodeBits(bytes, spec);
  const finalCW = interleaveWithEC(dataCW, spec);
  const { m: base, reserved } = createBaseMatrix(spec);

  let bestScore = Infinity;
  let bestMatrix: number[][] | null = null;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.map((row) => [...row]);
    placeData(candidate, reserved, spec.size, finalCW, mask);
    writeFormatInfo(candidate, spec.size, mask);
    const s = penalty(candidate, spec.size);
    if (s < bestScore) {
      bestScore = s;
      bestMatrix = candidate;
    }
  }

  return bestMatrix ? bestMatrix.map((row) => row.map((v) => v === 1)) : null;
}
