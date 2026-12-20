import { isKleKeymap, parseKleKeymap } from './kle-parser';

export type V3KeyPosition = {
  x: number;
  y: number;
  w?: number;
  h?: number;
  x2?: number;
  y2?: number;
  w2?: number;
  h2?: number;
  r?: number;
  rx?: number;
  ry?: number;
  row: number;
  col: number;
  optionGroup?: number;
  optionChoice?: number;
  encoderIndex?: number;
  decal?: boolean;
};

export type V3CustomKeycode = {
  name: string;
  title?: string;
  shortName?: string;
};

export type ViaMenuControl = {
  label: string;
  type: 'toggle' | 'range' | 'dropdown' | 'color' | 'keycode' | 'button';
  options?: unknown;
  content: [string, number, number, ...number[]];
  showIf?: string;
};

export type ViaMenuSection = {
  label: string;
  content: Array<ViaMenuSection | ViaMenuControl>;
  showIf?: string;
};

export type V3Layout = {
  keymap: V3KeyPosition[];
  labels?: (string | string[])[];
};

export type V3Definition = {
  name: string;
  vendorId: string;
  productId: string;
  matrix: { rows: number; cols: number };
  layouts: V3Layout;
  encoders?: number;
  lighting?:
    | 'none'
    | 'qmk_backlight'
    | 'qmk_rgblight'
    | 'qmk_backlight_rgblight'
    | 'qmk_rgb_matrix'
    | 'qmk_led_matrix'
    | 'vialrgb'
    | 'wt_mono'
    | 'wt_rgb'
    | 'v2'
    | 'v3';
  customKeycodes?: V3CustomKeycode[];
  menus?: ViaMenuSection[];
  vial?: {
    vibl?: boolean;
    midi?: string;
  };
  format?: 'airvia-flat' | 'via-v2' | 'via-v3' | 'vial';
};

export class V3ParseError extends Error {
  name = 'V3ParseError';
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new V3ParseError(message);
}

const KNOWN_LIGHTING = new Set([
  'none',
  'qmk_backlight',
  'qmk_rgblight',
  'qmk_backlight_rgblight',
  'qmk_rgb_matrix',
  'qmk_led_matrix',
  'vialrgb',
  'wt_mono',
  'wt_rgb',
  'v2',
  'v3',
]);

function normalizeId(raw: unknown): string | null {
  if (typeof raw === 'string' && raw.length > 0) return raw;
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0) {
    return `0x${raw.toString(16).toUpperCase().padStart(4, '0')}`;
  }
  return null;
}

/**
 * Parses:
 *  - Official VIA V3 KLE JSON (including `menus`, `customKeycodes`, `lighting`, `usb.vid/pid`)
 *  - Official VIA V2 & Vial KLE JSON (self-describing firmware payloads or sideloads)
 *  - AirVIA legacy flat-coordinate V3 JSON (`{ x, y, w?, h?, matrix?: [r, c] }[]`)
 */
export function parseV3Definition(json: string): V3Definition {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new V3ParseError('Invalid JSON');
  }

  assert(raw != null && typeof raw === 'object', 'Root must be an object');
  const obj = raw as Record<string, unknown>;

  const name = typeof obj.name === 'string' ? obj.name : '';
  assert(name.length > 0, 'Missing or empty "name"');

  const usb = (obj.usb && typeof obj.usb === 'object') ? (obj.usb as Record<string, unknown>) : null;
  const vendorId = normalizeId(obj.vendorId) ?? normalizeId(usb?.vid);
  const productId = normalizeId(obj.productId) ?? normalizeId(usb?.pid);
  // Vial firmware definitions sometimes omit vendorId/productId because Vial identifies by UID
  const isVialLike = obj.vial !== undefined || (Array.isArray((obj.layouts as Record<string, unknown> | undefined)?.keymap) && isKleKeymap((obj.layouts as Record<string, unknown>).keymap as unknown[]));

  if (!isVialLike) {
    assert(vendorId !== null, 'Missing or empty "vendorId"');
    assert(productId !== null, 'Missing or empty "productId"');
  }

  const matrix = obj['matrix'];
  assert(matrix != null && typeof matrix === 'object', 'Missing "matrix"');
  const m = matrix as Record<string, unknown>;
  assert(typeof m.rows === 'number' && Number.isInteger(m.rows) && m.rows > 0, 'matrix.rows must be positive integer');
  assert(typeof m.cols === 'number' && Number.isInteger(m.cols) && m.cols > 0, 'matrix.cols must be positive integer');
  assert(m.rows <= 32, 'matrix.rows exceeds max 32');
  assert(m.cols <= 32, 'matrix.cols exceeds max 32');

  const layouts = obj['layouts'];
  assert(layouts != null && typeof layouts === 'object', 'Missing "layouts"');
  const l = layouts as Record<string, unknown>;
  assert(Array.isArray(l.keymap) && l.keymap.length > 0, 'layouts.keymap must be non-empty array');

  const rows = m.rows as number;
  const cols = m.cols as number;
  let keymap: V3KeyPosition[];
  let detectedEncoders = 0;
  let format: V3Definition['format'] = 'airvia-flat';

  if (isKleKeymap(l.keymap as unknown[])) {
    // Official VIA V2 / V3 / Vial KLE format
    const kle = parseKleKeymap(l.keymap as unknown[]);
    assert(kle.keys.length > 0, 'KLE keymap contains no valid keys');
    detectedEncoders = kle.encoderCount;
    keymap = kle.keys.map((k) => {
      if (!k.decal) {
        assert(k.row >= 0 && k.row < rows, `KLE key row ${k.row} out of bounds [0, ${rows - 1}]`);
        assert(k.col >= 0 && k.col < cols, `KLE key col ${k.col} out of bounds [0, ${cols - 1}]`);
      }
      const entry: V3KeyPosition = { x: k.x, y: k.y, row: k.row, col: k.col };
      if (k.w !== 1) entry.w = k.w;
      if (k.h !== 1) entry.h = k.h;
      if (k.x2 !== undefined) entry.x2 = k.x2;
      if (k.y2 !== undefined) entry.y2 = k.y2;
      if (k.w2 !== undefined) entry.w2 = k.w2;
      if (k.h2 !== undefined) entry.h2 = k.h2;
      if (k.r !== 0) entry.r = k.r;
      if (k.rx !== 0) entry.rx = k.rx;
      if (k.ry !== 0) entry.ry = k.ry;
      if (k.optionGroup !== undefined) entry.optionGroup = k.optionGroup;
      if (k.optionChoice !== undefined) entry.optionChoice = k.optionChoice;
      if (k.encoderIndex !== undefined) entry.encoderIndex = k.encoderIndex;
      if (k.decal) entry.decal = true;
      return entry;
    });
    if (obj.vial !== undefined || obj.lighting === 'vialrgb') format = 'vial';
    else if (Array.isArray(obj.menus)) format = 'via-v3';
    else format = 'via-v2';
  } else {
    // Legacy AirVIA flat V3 coordinate array
    assert(
      l.keymap.length <= rows * cols,
      'layouts.keymap must be non-empty array and length cannot exceed max keys (rows * cols)',
    );

    const seen = new Set<number>();

    for (let i = 0; i < l.keymap.length; i++) {
      const p = (l.keymap as unknown[])[i];
      assert(p != null && typeof p === 'object', `keymap[${i}] must be an object`);
      const kp = p as Record<string, unknown>;
      assert(typeof kp.x === 'number' && Number.isFinite(kp.x), `keymap[${i}].x must be a finite number`);
      assert(typeof kp.y === 'number' && Number.isFinite(kp.y), `keymap[${i}].y must be a finite number`);
      assert(
        kp.w === undefined || (typeof kp.w === 'number' && Number.isFinite(kp.w) && kp.w > 0),
        `keymap[${i}].w must be a finite number greater than 0 if present`,
      );
      assert(
        kp.h === undefined || (typeof kp.h === 'number' && Number.isFinite(kp.h) && kp.h > 0),
        `keymap[${i}].h must be a finite number greater than 0 if present`,
      );
      assert(kp.r === undefined || typeof kp.r === 'number', `keymap[${i}].r must be a number if present`);
      assert(kp.rx === undefined || typeof kp.rx === 'number', `keymap[${i}].rx must be a number if present`);
      assert(kp.ry === undefined || typeof kp.ry === 'number', `keymap[${i}].ry must be a number if present`);

      if (kp.matrix !== undefined) {
        assert(
          Array.isArray(kp.matrix) &&
            kp.matrix.length === 2 &&
            typeof kp.matrix[0] === 'number' &&
            Number.isInteger(kp.matrix[0]) &&
            typeof kp.matrix[1] === 'number' &&
            Number.isInteger(kp.matrix[1]),
          `keymap[${i}].matrix must be [row, col]`,
        );
        const mRow = kp.matrix[0] as number;
        const mCol = kp.matrix[1] as number;
        assert(mRow >= 0 && mRow < rows, `keymap[${i}].matrix row ${mRow} out of bounds [0, ${rows - 1}]`);
        assert(mCol >= 0 && mCol < cols, `keymap[${i}].matrix col ${mCol} out of bounds [0, ${cols - 1}]`);
      }
    }

    keymap = (l.keymap as unknown[]).map((p, i) => {
      const kp = p as Record<string, unknown>;
      let row: number;
      let col: number;
      if (kp.matrix !== undefined) {
        row = (kp.matrix as number[])[0]!;
        col = (kp.matrix as number[])[1]!;
      } else {
        row = Math.floor(i / cols);
        col = i % cols;
        assert(row < rows, `implicit matrix coordinate [${row},${col}] at keymap index ${i} out of bounds [0, ${rows - 1}]`);
      }
      const key = row * cols + col;
      assert(!seen.has(key), `Duplicate matrix coordinate [${row},${col}] at keymap index ${i}`);
      seen.add(key);
      const entry: V3KeyPosition = { x: kp.x as number, y: kp.y as number, row, col };
      if (typeof kp.w === 'number') entry.w = kp.w;
      if (typeof kp.h === 'number') entry.h = kp.h;
      if (typeof kp.r === 'number') entry.r = kp.r;
      if (typeof kp.rx === 'number') entry.rx = kp.rx;
      if (typeof kp.ry === 'number') entry.ry = kp.ry;
      return entry;
    });
  }

  const layout: V3Layout = { keymap };

  if (l.labels !== undefined) {
    assert(Array.isArray(l.labels), 'layouts.labels must be an array if present');
    const labels = l.labels as unknown[];
    for (let i = 0; i < labels.length; i++) {
      const label = labels[i];
      assert(
        typeof label === 'string' || (Array.isArray(label) && label.every((s) => typeof s === 'string')),
        `layouts.labels[${i}] must be string or string[]`,
      );
    }
    layout.labels = labels as (string | string[])[];
  }

  const def: V3Definition = {
    name,
    vendorId: vendorId ?? '0x0000',
    productId: productId ?? '0x0000',
    matrix: { rows, cols },
    layouts: layout,
    format,
  };

  if (obj.encoders !== undefined) {
    assert(
      typeof obj.encoders === 'number' && Number.isInteger(obj.encoders) && obj.encoders >= 0,
      'encoders must be non-negative integer',
    );
    def.encoders = obj.encoders;
  } else if (detectedEncoders > 0) {
    def.encoders = detectedEncoders;
  }

  if (obj.lighting !== undefined) {
    if (typeof obj.lighting === 'string') {
      assert(KNOWN_LIGHTING.has(obj.lighting), 'lighting must be a known string value');
      def.lighting = obj.lighting as V3Definition['lighting'];
    } else if (typeof obj.lighting === 'object' && obj.lighting !== null) {
      // VIA V2/V3 sometimes supplies an object descriptor for custom lighting
      def.lighting = 'v3';
    }
  }

  if (Array.isArray(obj.customKeycodes)) {
    const custom: V3CustomKeycode[] = [];
    for (const item of obj.customKeycodes) {
      if (item && typeof item === 'object') {
        const c = item as Record<string, unknown>;
        if (typeof c.name === 'string') {
          custom.push({
            name: c.name,
            title: typeof c.title === 'string' ? c.title : undefined,
            shortName: typeof c.shortName === 'string' ? c.shortName : undefined,
          });
        }
      }
    }
    if (custom.length > 0) def.customKeycodes = custom;
  }

  if (Array.isArray(obj.menus)) {
    def.menus = obj.menus as ViaMenuSection[];
  }

  if (obj.vial && typeof obj.vial === 'object') {
    const v = obj.vial as Record<string, unknown>;
    def.vial = {
      vibl: typeof v.vibl === 'boolean' ? v.vibl : undefined,
      midi: typeof v.midi === 'string' ? v.midi : undefined,
    };
  }

  return def;
}
