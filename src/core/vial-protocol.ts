import { XzReadableStream } from 'xz-decompress';
import { createPacket, type RawPacket } from './protocol';

export const CMD_VIA_VIAL_PREFIX = 0xFE;

export const enum VialSubcommand {
  GetKeyboardId = 0x00,
  GetSize = 0x01,
  GetDefinition = 0x02,
  GetEncoder = 0x03,
  SetEncoder = 0x04,
  GetUnlockStatus = 0x05,
  UnlockStart = 0x06,
  UnlockPoll = 0x07,
  Lock = 0x08,
  QmkSettingsQuery = 0x09,
  QmkSettingsGet = 0x0A,
  QmkSettingsSet = 0x0B,
  QmkSettingsReset = 0x0C,
  DynamicEntryOp = 0x0D,
}

export const enum VialDynamicOp {
  GetNumberOfEntries = 0x00,
  TapDanceGet = 0x01,
  TapDanceSet = 0x02,
  ComboGet = 0x03,
  ComboSet = 0x04,
  KeyOverrideGet = 0x05,
  KeyOverrideSet = 0x06,
  AltRepeatKeyGet = 0x07,
  AltRepeatKeySet = 0x08,
}

export const VIALRGB_GET_INFO = 0x40;
export const VIALRGB_GET_MODE = 0x41;
export const VIALRGB_GET_SUPPORTED = 0x42;
export const VIALRGB_SET_MODE = 0x41;

export type VialKeyboardId = {
  protocolVersion: number;
  uid: string;
  vialRgbSupported: boolean;
};

export type VialUnlockStatus = {
  unlocked: boolean;
  inProgress: boolean;
  keys: Array<{ row: number; col: number }>;
};

export type VialUnlockPoll = {
  unlocked: boolean;
  inProgress: boolean;
  counter: number;
};

export type VialDynamicCounts = {
  tapDance: number;
  combo: number;
  keyOverride: number;
  altRepeatKey: number;
  capsWordSupported: boolean;
  layerLockSupported: boolean;
};

export type VialTapDanceEntry = {
  onTap: number;
  onHold: number;
  onDoubleTap: number;
  onTapHold: number;
  tappingTerm: number;
};

export type VialComboEntry = {
  input: [number, number, number, number];
  output: number;
};

export const VIAL_KO_OPT_TRIGGER_DOWN = 1 << 0;
export const VIAL_KO_OPT_MOD_DOWN = 1 << 1;
export const VIAL_KO_OPT_NEG_MOD_UP = 1 << 2;
export const VIAL_KO_OPT_ONE_MOD = 1 << 3;
export const VIAL_KO_OPT_NO_REREGISTER = 1 << 4;
export const VIAL_KO_OPT_NO_UNREGISTER_OTHER = 1 << 5;
export const VIAL_KO_ENABLED = 1 << 7;

export type VialKeyOverrideEntry = {
  trigger: number;
  replacement: number;
  layers: number;
  triggerMods: number;
  negativeModMask: number;
  suppressedMods: number;
  options: number;
};

export const VIAL_AREP_OPT_DEFAULT = 1 << 0;
export const VIAL_AREP_OPT_BIDIRECTIONAL = 1 << 1;
export const VIAL_AREP_OPT_IGNORE_HAND = 1 << 2;
export const VIAL_AREP_ENABLED = 1 << 3;

export type VialAltRepeatKeyEntry = {
  keycode: number;
  altKeycode: number;
  allowedMods: number;
  options: number;
};

export type VialRgbInfo = {
  version: number;
  maxBrightness: number;
  supportedEffects: number[];
  mode: number;
  speed: number;
  hue: number;
  saturation: number;
  brightness: number;
};

export const VIALRGB_EFFECT_NAMES: Record<number, string> = {
  0: 'Off',
  1: 'Direct',
  2: 'Solid Color',
  3: 'Alphas Mods',
  4: 'Gradient Up/Down',
  5: 'Gradient Left/Right',
  6: 'Breathing',
  7: 'Band Sat',
  8: 'Band Val',
  9: 'Band Pinwheel Sat',
  10: 'Band Pinwheel Val',
  11: 'Band Spiral Sat',
  12: 'Band Spiral Val',
  13: 'Cycle All',
  14: 'Cycle Left/Right',
  15: 'Cycle Up/Down',
  16: 'Rainbow Moving Chevron',
  17: 'Cycle Out/In',
  18: 'Cycle Out/In Dual',
  19: 'Cycle Pinwheel',
  20: 'Cycle Spiral',
  21: 'Dual Beacon',
  22: 'Rainbow Beacon',
  23: 'Rainbow Pinwheels',
  24: 'Raindrops',
  25: 'Jellybean Raindrops',
  26: 'Hue Breathing',
  27: 'Hue Pendulum',
  28: 'Hue Wave',
  29: 'Typing Heatmap',
  30: 'Digital Rain',
  31: 'Solid Reactive Simple',
  32: 'Solid Reactive',
  33: 'Solid Reactive Wide',
  34: 'Solid Reactive Multiwide',
  35: 'Solid Reactive Cross',
  36: 'Solid Reactive Multicross',
  37: 'Solid Reactive Nexus',
  38: 'Solid Reactive Multinexus',
  39: 'Splash',
  40: 'Multisplash',
  41: 'Solid Splash',
  42: 'Solid Multisplash',
};

function u16LE(pkt: RawPacket, off: number): number {
  return ((pkt[off] ?? 0) | ((pkt[off + 1] ?? 0) << 8)) >>> 0;
}

function u32LE(pkt: RawPacket, off: number): number {
  return (
    ((pkt[off] ?? 0) |
      ((pkt[off + 1] ?? 0) << 8) |
      ((pkt[off + 2] ?? 0) << 16) |
      ((pkt[off + 3] ?? 0) << 24)) >>>
    0
  );
}

export class VialProtocol {
  static getKeyboardId(): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.GetKeyboardId);
  }

  static decodeKeyboardId(resp: RawPacket): VialKeyboardId {
    const protocolVersion = u32LE(resp, 0);
    const uidHex = resp
      .slice(4, 12)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const vialRgbSupported = (resp[12] ?? 0) === 1;
    return { protocolVersion, uid: uidHex, vialRgbSupported };
  }

  static getSize(): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.GetSize);
  }

  static decodeSize(resp: RawPacket): number {
    return u32LE(resp, 0);
  }

  static getDefinitionPage(page: number): RawPacket {
    return createPacket(
      CMD_VIA_VIAL_PREFIX,
      VialSubcommand.GetDefinition,
      page & 0xff,
      (page >>> 8) & 0xff,
    );
  }

  static getEncoder(layer: number, idx: number): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.GetEncoder, layer, idx);
  }

  static decodeEncoder(resp: RawPacket): { ccw: number; cw: number } {
    return {
      ccw: (((resp[0] ?? 0) << 8) | (resp[1] ?? 0)) >>> 0,
      cw: (((resp[2] ?? 0) << 8) | (resp[3] ?? 0)) >>> 0,
    };
  }

  static setEncoder(layer: number, idx: number, direction: 0 | 1, keycode: number): RawPacket {
    return createPacket(
      CMD_VIA_VIAL_PREFIX,
      VialSubcommand.SetEncoder,
      layer,
      idx,
      direction,
      (keycode >>> 8) & 0xff,
      keycode & 0xff,
    );
  }

  static getUnlockStatus(): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.GetUnlockStatus);
  }

  static decodeUnlockStatus(resp: RawPacket): VialUnlockStatus {
    const unlocked = (resp[0] ?? 0) === 1;
    const inProgress = (resp[1] ?? 0) === 1;
    const keys: Array<{ row: number; col: number }> = [];
    for (let i = 2; i + 1 < resp.length; i += 2) {
      const row = resp[i]!;
      const col = resp[i + 1]!;
      if (row === 0xff && col === 0xff) break;
      keys.push({ row, col });
    }
    return { unlocked, inProgress, keys };
  }

  static unlockStart(): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.UnlockStart);
  }

  static unlockPoll(): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.UnlockPoll);
  }

  static decodeUnlockPoll(resp: RawPacket): VialUnlockPoll {
    return {
      unlocked: (resp[0] ?? 0) === 1,
      inProgress: (resp[1] ?? 0) === 1,
      counter: resp[2] ?? 0,
    };
  }

  static lock(): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.Lock);
  }

  static getDynamicEntryCounts(): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.DynamicEntryOp, VialDynamicOp.GetNumberOfEntries);
  }

  static decodeDynamicEntryCounts(resp: RawPacket): VialDynamicCounts {
    const flags = resp[resp.length - 1] ?? 0;
    return {
      tapDance: resp[0] ?? 0,
      combo: resp[1] ?? 0,
      keyOverride: resp[2] ?? 0,
      altRepeatKey: resp[3] ?? 0,
      capsWordSupported: (flags & (1 << 0)) !== 0,
      layerLockSupported: (flags & (1 << 1)) !== 0,
    };
  }

  static getTapDance(index: number): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.DynamicEntryOp, VialDynamicOp.TapDanceGet, index);
  }

  static decodeTapDance(resp: RawPacket): VialTapDanceEntry {
    return {
      onTap: u16LE(resp, 1),
      onHold: u16LE(resp, 3),
      onDoubleTap: u16LE(resp, 5),
      onTapHold: u16LE(resp, 7),
      tappingTerm: u16LE(resp, 9),
    };
  }

  static setTapDance(index: number, entry: VialTapDanceEntry): RawPacket {
    return createPacket(
      CMD_VIA_VIAL_PREFIX,
      VialSubcommand.DynamicEntryOp,
      VialDynamicOp.TapDanceSet,
      index,
      entry.onTap & 0xff, (entry.onTap >>> 8) & 0xff,
      entry.onHold & 0xff, (entry.onHold >>> 8) & 0xff,
      entry.onDoubleTap & 0xff, (entry.onDoubleTap >>> 8) & 0xff,
      entry.onTapHold & 0xff, (entry.onTapHold >>> 8) & 0xff,
      entry.tappingTerm & 0xff, (entry.tappingTerm >>> 8) & 0xff,
    );
  }

  static getCombo(index: number): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.DynamicEntryOp, VialDynamicOp.ComboGet, index);
  }

  static decodeCombo(resp: RawPacket): VialComboEntry {
    return {
      input: [u16LE(resp, 1), u16LE(resp, 3), u16LE(resp, 5), u16LE(resp, 7)],
      output: u16LE(resp, 9),
    };
  }

  static setCombo(index: number, entry: VialComboEntry): RawPacket {
    return createPacket(
      CMD_VIA_VIAL_PREFIX,
      VialSubcommand.DynamicEntryOp,
      VialDynamicOp.ComboSet,
      index,
      entry.input[0] & 0xff, (entry.input[0] >>> 8) & 0xff,
      entry.input[1] & 0xff, (entry.input[1] >>> 8) & 0xff,
      entry.input[2] & 0xff, (entry.input[2] >>> 8) & 0xff,
      entry.input[3] & 0xff, (entry.input[3] >>> 8) & 0xff,
      entry.output & 0xff, (entry.output >>> 8) & 0xff,
    );
  }

  static getKeyOverride(index: number): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.DynamicEntryOp, VialDynamicOp.KeyOverrideGet, index);
  }

  static decodeKeyOverride(resp: RawPacket): VialKeyOverrideEntry {
    return {
      trigger: u16LE(resp, 1),
      replacement: u16LE(resp, 3),
      layers: u16LE(resp, 5),
      triggerMods: resp[7] ?? 0,
      negativeModMask: resp[8] ?? 0,
      suppressedMods: resp[9] ?? 0,
      options: resp[10] ?? 0,
    };
  }

  static setKeyOverride(index: number, entry: VialKeyOverrideEntry): RawPacket {
    return createPacket(
      CMD_VIA_VIAL_PREFIX,
      VialSubcommand.DynamicEntryOp,
      VialDynamicOp.KeyOverrideSet,
      index,
      entry.trigger & 0xff, (entry.trigger >>> 8) & 0xff,
      entry.replacement & 0xff, (entry.replacement >>> 8) & 0xff,
      entry.layers & 0xff, (entry.layers >>> 8) & 0xff,
      entry.triggerMods & 0xff,
      entry.negativeModMask & 0xff,
      entry.suppressedMods & 0xff,
      entry.options & 0xff,
    );
  }

  static getAltRepeatKey(index: number): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.DynamicEntryOp, VialDynamicOp.AltRepeatKeyGet, index);
  }

  static decodeAltRepeatKey(resp: RawPacket): VialAltRepeatKeyEntry {
    return {
      keycode: u16LE(resp, 1),
      altKeycode: u16LE(resp, 3),
      allowedMods: resp[5] ?? 0,
      options: resp[6] ?? 0,
    };
  }

  static setAltRepeatKey(index: number, entry: VialAltRepeatKeyEntry): RawPacket {
    return createPacket(
      CMD_VIA_VIAL_PREFIX,
      VialSubcommand.DynamicEntryOp,
      VialDynamicOp.AltRepeatKeySet,
      index,
      entry.keycode & 0xff, (entry.keycode >>> 8) & 0xff,
      entry.altKeycode & 0xff, (entry.altKeycode >>> 8) & 0xff,
      entry.allowedMods & 0xff,
      entry.options & 0xff,
    );
  }

  static qmkSettingsQuery(greaterThan: number): RawPacket {
    return createPacket(
      CMD_VIA_VIAL_PREFIX,
      VialSubcommand.QmkSettingsQuery,
      greaterThan & 0xff,
      (greaterThan >>> 8) & 0xff,
    );
  }

  static decodeQmkSettingsQuery(resp: RawPacket): number[] {
    const ids: number[] = [];
    for (let i = 0; i + 1 < resp.length; i += 2) {
      const id = u16LE(resp, i);
      if (id === 0xffff) break;
      ids.push(id);
    }
    return ids;
  }

  static qmkSettingsGet(qsid: number): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.QmkSettingsGet, qsid & 0xff, (qsid >>> 8) & 0xff);
  }

  static qmkSettingsSet(qsid: number, bytes: number[]): RawPacket {
    return createPacket(
      CMD_VIA_VIAL_PREFIX,
      VialSubcommand.QmkSettingsSet,
      qsid & 0xff,
      (qsid >>> 8) & 0xff,
      ...bytes,
    );
  }

  static qmkSettingsReset(): RawPacket {
    return createPacket(CMD_VIA_VIAL_PREFIX, VialSubcommand.QmkSettingsReset);
  }

  // VialRGB over VIA lighting commands (0x08 / 0x07)
  static vialRgbGetInfo(): RawPacket {
    return createPacket(0x08, VIALRGB_GET_INFO);
  }

  static vialRgbGetMode(): RawPacket {
    return createPacket(0x08, VIALRGB_GET_MODE);
  }

  static vialRgbGetSupported(greaterThan: number): RawPacket {
    return createPacket(0x08, VIALRGB_GET_SUPPORTED, greaterThan & 0xff, (greaterThan >>> 8) & 0xff);
  }

  static vialRgbSetMode(mode: number, speed: number, hue: number, sat: number, val: number): RawPacket {
    return createPacket(
      0x07,
      VIALRGB_SET_MODE,
      mode & 0xff,
      (mode >>> 8) & 0xff,
      speed & 0xff,
      hue & 0xff,
      sat & 0xff,
      val & 0xff,
    );
  }
}

/**
 * Decompresses a Vial firmware definition payload.
 * Real Vial-QMK firmware compresses minified JSON with XZ (`FD 37 7A 58 5A 00`).
 * If a test/simulator supplies plain UTF-8 JSON (starts with `{`), returns it directly.
 */
export async function decompressVialDefinition(raw: Uint8Array): Promise<string> {
  if (raw.byteLength === 0) throw new Error('Empty Vial definition payload');

  // Uncompressed JSON fast path (useful for deterministic simulators & tests)
  if (raw[0] === 0x7b /* '{' */) {
    return new TextDecoder().decode(raw);
  }

  // Standard XZ stream (`FD 37 7A 58 5A 00`)
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(raw);
      controller.close();
    },
  });
  const decompressed = new XzReadableStream(source);
  const reader = decompressed.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(merged);
}

/**
 * Vial `.vil` backup format (interoperable with Vial desktop/web app).
 */
export type VilBackup = {
  version: number;
  uid?: number | string;
  layout: Array<Array<Array<number | string>>>;
  encoder_layout?: Array<Array<[number | string, number | string]>>;
  layout_options?: number;
  macro?: Array<Array<unknown>>;
  vial_protocol?: number;
  via_protocol?: number;
  tap_dance?: Array<[number, number, number, number, number]>;
  combo?: Array<[number, number, number, number, number]>;
  key_override?: Array<{
    trigger: number;
    replacement: number;
    layers: number;
    trigger_mods: number;
    negative_mod_mask: number;
    suppressed_mods: number;
    options: number;
  }>;
  alt_repeat_key?: Array<{
    keycode: number;
    alt_keycode: number;
    allowed_mods: number;
    options: number;
  }>;
  settings?: Record<string, number>;
};
