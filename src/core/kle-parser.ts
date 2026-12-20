export type KleKey = {
  x: number;
  y: number;
  w: number;
  h: number;
  x2?: number;
  y2?: number;
  w2?: number;
  h2?: number;
  r: number;
  rx: number;
  ry: number;
  row: number;
  col: number;
  decal?: boolean;
  /** Layout option group index (from KLE bottom-left/bottom-right "group,choice"). */
  optionGroup?: number;
  /** Layout option choice index within optionGroup. */
  optionChoice?: number;
  /** Encoder index if this KLE item is an encoder knob/action. */
  encoderIndex?: number;
  /** Encoder direction: 0 = CCW, 1 = CW. */
  encoderDir?: number;
  color?: string;
  labels: string[];
};

export type KleParseResult = {
  keys: KleKey[];
  encoders: KleKey[];
  encoderCount: number;
};

/**
 * Alignment maps from Keyboard Layout Editor (KLE) `a` property to 12-slot
 * canonical label positions:
 * 0:TL, 1:TC, 2:TR, 3:CL, 4:CC, 5:CR, 6:BL, 7:BC, 8:BR, 9:FL, 10:FC, 11:FR
 */
const LABEL_MAP: number[][] = [
  [0, 6, 2, 8, 9, 11, 3, 5, 1, 4, 7, 10], // 0: default
  [1, 7, -1, -1, 9, 11, 4, -1, -1, -1, -1, 10], // 1: center x
  [3, -1, 5, -1, 9, 11, -1, -1, 4, -1, -1, 10], // 2: center y
  [4, -1, -1, -1, 9, 11, -1, -1, -1, -1, -1, 10], // 3: center x+y
  [0, 6, 2, 8, 10, -1, 3, 5, 1, 4, 7, -1], // 4: center front
  [1, 7, -1, -1, 10, -1, 4, -1, -1, -1, -1, -1], // 5: center x + front
  [3, -1, 5, -1, 10, -1, -1, -1, 4, -1, -1, -1], // 6: center y + front
  [4, -1, -1, -1, 10, -1, -1, -1, -1, -1, -1, -1], // 7: center x+y + front
];

function mapLabels(raw: string, align: number): string[] {
  const parts = raw.split('\n');
  const map = LABEL_MAP[align] ?? LABEL_MAP[0]!;
  const out = new Array<string>(12).fill('');
  for (let i = 0; i < parts.length && i < map.length; i++) {
    const slot = map[i]!;
    if (slot >= 0) out[slot] = parts[i] ?? '';
  }
  return out;
}

function parsePair(text: string): [number, number] | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(',');
  if (parts.length !== 2) return null;
  const a = Number(parts[0]!.trim());
  const b = Number(parts[1]!.trim());
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return null;
  return [a, b];
}

/**
 * Checks whether a `layouts.keymap` array is standard KLE (array of rows,
 * where rows are arrays of strings/metadata objects) versus AirVIA's legacy
 * flat key-position array (`{ x, y, matrix }[]`).
 */
export function isKleKeymap(keymap: unknown[]): boolean {
  if (keymap.length === 0) return false;
  return keymap.some((item) => Array.isArray(item));
}

/**
 * Parses official VIA V2, VIA V3, and Vial KLE JSON `layouts.keymap` rows into
 * normalized key & encoder coordinates, matrix indices, and layout option tags.
 */
export function parseKleKeymap(rows: unknown[]): KleParseResult {
  const keys: KleKey[] = [];
  const encoders: KleKey[] = [];
  let encoderCount = 0;

  let x = 0;
  let y = 0;
  let r = 0;
  let rx = 0;
  let ry = 0;
  let align = 4; // KLE default alignment
  let color = '#cccccc';

  let nextW = 1;
  let nextH = 1;
  let nextX2: number | undefined;
  let nextY2: number | undefined;
  let nextW2: number | undefined;
  let nextH2: number | undefined;
  let nextDecal = false;

  for (const rowItem of rows) {
    // Top-level metadata object (KLE keyboard metadata) — skip cleanly
    if (!Array.isArray(rowItem)) continue;

    for (const item of rowItem) {
      if (typeof item === 'object' && item !== null) {
        const meta = item as Record<string, unknown>;
        if (typeof meta.r === 'number') r = meta.r;
        if (typeof meta.rx === 'number') {
          rx = meta.rx;
          x = rx;
          y = ry;
        }
        if (typeof meta.ry === 'number') {
          ry = meta.ry;
          x = rx;
          y = ry;
        }
        if (typeof meta.x === 'number') x += meta.x;
        if (typeof meta.y === 'number') y += meta.y;
        if (typeof meta.w === 'number') nextW = meta.w;
        if (typeof meta.h === 'number') nextH = meta.h;
        if (typeof meta.x2 === 'number') nextX2 = meta.x2;
        if (typeof meta.y2 === 'number') nextY2 = meta.y2;
        if (typeof meta.w2 === 'number') nextW2 = meta.w2;
        if (typeof meta.h2 === 'number') nextH2 = meta.h2;
        if (typeof meta.d === 'boolean') nextDecal = meta.d;
        if (typeof meta.a === 'number' && meta.a >= 0 && meta.a <= 7) align = meta.a;
        if (typeof meta.c === 'string') color = meta.c;
      } else if (typeof item === 'string') {
        const labels = mapLabels(item, align);
        const topLeft = labels[0] ?? '';
        const center = labels[4] ?? '';
        const bottomRight = labels[8] ?? '';
        const centerLeft = labels[3] ?? '';
        const frontLeft = labels[9] ?? '';
        const frontCenter = labels[10] ?? '';

        // Option tag: official KLE puts "group,choice" at parts[3] -> labels[8] (bottom-right) or labels[3]
        const rawParts = item.split('\n');
        const optPair =
          parsePair(bottomRight) ??
          parsePair(centerLeft) ??
          (rawParts[8] ? parsePair(rawParts[8]) : null);

        // VIA V3 encoder marker: front-left label "e0", "e1" etc.
        const viaEncMatch = /^e(\d+)$/i.exec(frontLeft.trim()) ?? /^e(\d+)$/i.exec(frontCenter.trim());
        // Vial encoder marker: canonical labels[4] == "e" (parts[9]) or shorthand parts[4] == "e"
        const isVialEncoder =
          center.trim().toLowerCase() === 'e' ||
          frontLeft.trim().toLowerCase() === 'e' ||
          frontCenter.trim().toLowerCase() === 'e';

        if (isVialEncoder) {
          const encPair = parsePair(topLeft);
          if (encPair) {
            const [encIdx, encDir] = encPair;
            encoderCount = Math.max(encoderCount, encIdx + 1);
            const encKey: KleKey = {
              x, y, w: nextW, h: nextH, r, rx, ry,
              row: 0, col: 0,
              encoderIndex: encIdx,
              encoderDir: encDir,
              color,
              labels,
            };
            if (optPair) {
              encKey.optionGroup = optPair[0];
              encKey.optionChoice = optPair[1];
            }
            encoders.push(encKey);
          }
        } else {
          const matrixPair = parsePair(topLeft);
          if (viaEncMatch) {
            const encIdx = Number(viaEncMatch[1]);
            encoderCount = Math.max(encoderCount, encIdx + 1);
          }
          if (matrixPair && !nextDecal) {
            const key: KleKey = {
              x, y, w: nextW, h: nextH, r, rx, ry,
              row: matrixPair[0],
              col: matrixPair[1],
              color,
              labels,
            };
            if (nextX2 !== undefined) key.x2 = nextX2;
            if (nextY2 !== undefined) key.y2 = nextY2;
            if (nextW2 !== undefined) key.w2 = nextW2;
            if (nextH2 !== undefined) key.h2 = nextH2;
            if (viaEncMatch) key.encoderIndex = Number(viaEncMatch[1]);
            if (optPair) {
              key.optionGroup = optPair[0];
              key.optionChoice = optPair[1];
            }
            keys.push(key);
          } else if (nextDecal) {
            const key: KleKey = {
              x, y, w: nextW, h: nextH, r, rx, ry,
              row: 0, col: 0,
              decal: true,
              color,
              labels,
            };
            if (optPair) {
              key.optionGroup = optPair[0];
              key.optionChoice = optPair[1];
            }
            keys.push(key);
          }
        }

        x += nextW;
        nextW = 1;
        nextH = 1;
        nextX2 = undefined;
        nextY2 = undefined;
        nextW2 = undefined;
        nextH2 = undefined;
        nextDecal = false;
      }
    }

    x = rx;
    y += 1;
  }

  return { keys, encoders, encoderCount };
}

export type LayoutLabelSpec = string | string[];

export type DecodedLayoutOption = {
  index: number;
  name: string;
  choices: string[] | null; // null => boolean toggle
  bits: number;
  bitOffset: number; // shift from LSB
  value: number;
};

/**
 * Decodes VIA/Vial packed layout options bitmask using `layouts.labels`.
 * Per VIA/Vial spec, labels are packed MSB-to-LSB: the last label occupies the
 * lowest bits, and each multi-choice label (`[name, choice0, choice1, ...]`)
 * uses `ceil(log2(choices.length))` bits while a string label uses 1 bit.
 */
export function decodeLayoutOptionFields(
  labels: LayoutLabelSpec[] | undefined,
  bitmask: number,
): DecodedLayoutOption[] {
  if (!labels || labels.length === 0) return [];

  // Calculate bit width for each label
  const widths = labels.map((label) => {
    if (typeof label === 'string') return 1;
    const choiceCount = Math.max(2, label.length - 1);
    return Math.max(1, Math.ceil(Math.log2(choiceCount)));
  });

  // Pack MSB-to-LSB: index `labels.length - 1` is at bitOffset 0
  const offsets = new Array<number>(labels.length).fill(0);
  let shift = 0;
  for (let i = labels.length - 1; i >= 0; i--) {
    offsets[i] = shift;
    shift += widths[i]!;
  }

  return labels.map((label, index) => {
    const bits = widths[index]!;
    const bitOffset = offsets[index]!;
    const mask = (1 << bits) - 1;
    const value = (bitmask >>> bitOffset) & mask;
    if (typeof label === 'string') {
      return { index, name: label, choices: null, bits, bitOffset, value: value ? 1 : 0 };
    }
    return {
      index,
      name: label[0] ?? `Option ${index}`,
      choices: label.slice(1),
      bits,
      bitOffset,
      value,
    };
  });
}

/**
 * Updates a single layout option value inside the packed 32-bit VIA/Vial bitmask.
 */
export function setLayoutOptionValue(
  labels: LayoutLabelSpec[] | undefined,
  bitmask: number,
  optionIndex: number,
  nextValue: number,
): number {
  const fields = decodeLayoutOptionFields(labels, bitmask);
  const field = fields[optionIndex];
  if (!field) return bitmask;
  const mask = ((1 << field.bits) - 1) << field.bitOffset;
  const clamped = nextValue & ((1 << field.bits) - 1);
  return ((bitmask & ~mask) | (clamped << field.bitOffset)) >>> 0;
}

/**
 * Filters a key list according to the currently selected layout option choices.
 * Keys with no `optionGroup` are always visible; keys with `optionGroup` are
 * visible only when their `optionChoice` matches the decoded option value.
 */
export function resolveActiveKeys<T extends { optionGroup?: number; optionChoice?: number; decal?: boolean }>(
  keys: T[],
  labels: LayoutLabelSpec[] | undefined,
  bitmask: number | null,
): T[] {
  const fields = decodeLayoutOptionFields(labels, bitmask ?? 0);
  const choiceByGroup = new Map<number, number>();
  for (const f of fields) choiceByGroup.set(f.index, f.value);

  return keys.filter((k) => {
    if (k.decal) return false;
    if (k.optionGroup === undefined) return true;
    const selected = choiceByGroup.get(k.optionGroup) ?? 0;
    return (k.optionChoice ?? 0) === selected;
  });
}
