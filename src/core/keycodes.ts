import type { V3CustomKeycode } from './v3-definition';

export type KeycodeCategory =
  | 'basic'
  | 'modifier'
  | 'layer'
  | 'boot'
  | 'media'
  | 'system'
  | 'macro'
  | 'custom'
  | 'mouse'
  | 'quantum'
  | 'lighting'
  | 'tapdance'
  | 'oneshot';

export interface KeycodeEntry {
  code: number;
  label: string;
  shortLabel?: string;
  title?: string;
  category: KeycodeCategory;
}

export enum KeycodeType {
  None = 0,
  Transparent = 1,
  Basic = 2,
  Modifier = 3,
  Layer = 4,
  Boot = 5,
  Unsupported = 0xFF,
}

// QMK modifier bitmask (used in QK_MODS 0x0100..0x1FFF, QK_MOD_TAP 0x2000..0x3FFF, QK_ONE_SHOT_MOD 0x5500..0x551F)
export const QMK_MOD_LCTL = 0x01;
export const QMK_MOD_LSFT = 0x02;
export const QMK_MOD_LALT = 0x04;
export const QMK_MOD_LGUI = 0x08;
export const QMK_MOD_RMOD = 0x10;
export const QMK_MOD_RCTL = 0x11;
export const QMK_MOD_RSFT = 0x12;
export const QMK_MOD_RALT = 0x14;
export const QMK_MOD_RGUI = 0x18;

export const QK_MOD_TAP = 0x2000;
export const QK_MOD_TAP_MAX = 0x3FFF;
export const QK_LAYER_TAP = 0x4000;
export const QK_LAYER_TAP_MAX = 0x4FFF;
export const QK_ONE_SHOT_MOD = 0x5500;
export const QK_ONE_SHOT_MOD_MAX = 0x551F;
export const QK_TAP_DANCE = 0x5700;
export const QK_TAP_DANCE_MAX = 0x57FF;
export const QK_MACRO = 0x7700;
export const QK_MACRO_MAX = 0x77FF;
export const QK_KB_0 = 0x7E00;
export const QK_USER_0 = 0x7E40;

export function classifyKeycode(code: number): KeycodeType {
  if (code === 0x0000) return KeycodeType.None;
  if (code === 0x0001) return KeycodeType.Transparent;
  if (code >= 0x00E0 && code <= 0x00E7) return KeycodeType.Modifier;
  if (code >= 0x0004 && code <= 0x00DF) return KeycodeType.Basic;
  if (code >= 0x0100 && code < 0x2000) return KeycodeType.Modifier;
  if ((code & 0xFF00) === 0x5200) return KeycodeType.Layer;
  if (code === 0x7C00) return KeycodeType.Boot;
  return KeycodeType.Unsupported;
}

export function extractBasicUsage(code: number): number {
  return code & 0xFF;
}

export function extractModifierMask(code: number): number {
  if (code >= 0xE0 && code <= 0xE7) return code - 0xE0;
  return (code >> 8) & 0x1F;
}

export function extractQkMods(code: number): { hidUsage: number; modMask: number } | null {
  if (code < 0x0100 || code >= 0x2000) return null;
  return { hidUsage: code & 0xFF, modMask: (code >> 8) & 0x1F };
}

export function extractLayerAction(code: number): { action: number; layer: number } | null {
  if ((code & 0xFF00) !== 0x5200) return null;
  return { action: (code >> 5) & 0x0F, layer: code & 0x1F };
}

export function encodeModKey(modMask: number, basicCode: number): number {
  return (((modMask & 0x1F) << 8) | (basicCode & 0xFF)) & 0x1FFF;
}

export function encodeModTap(modMask: number, basicCode: number): number {
  return QK_MOD_TAP | ((modMask & 0x1F) << 8) | (basicCode & 0xFF);
}

export function decodeModTap(code: number): { modMask: number; basicCode: number } | null {
  if (code < QK_MOD_TAP || code > QK_MOD_TAP_MAX) return null;
  return { modMask: (code >> 8) & 0x1F, basicCode: code & 0xFF };
}

export function encodeLayerTap(layer: number, basicCode: number): number {
  return QK_LAYER_TAP | ((layer & 0x0F) << 8) | (basicCode & 0xFF);
}

export function decodeLayerTap(code: number): { layer: number; basicCode: number } | null {
  if (code < QK_LAYER_TAP || code > QK_LAYER_TAP_MAX) return null;
  return { layer: (code >> 8) & 0x0F, basicCode: code & 0xFF };
}

export function formatModMask(mask: number): string {
  const isRight = (mask & QMK_MOD_RMOD) !== 0;
  const side = isRight ? 'R' : 'L';
  const low = mask & 0x0F;
  if (low === 0x07) return isRight ? 'RMEH' : 'MEH';
  if (low === 0x0F) return isRight ? 'RHYPR' : 'HYPR';
  const parts: string[] = [];
  if (low & 0x01) parts.push(`${side}CTL`);
  if (low & 0x02) parts.push(`${side}SFT`);
  if (low & 0x04) parts.push(`${side}ALT`);
  if (low & 0x08) parts.push(`${side}GUI`);
  return parts.join('+') || 'NONE';
}

function buildEntries(): KeycodeEntry[] {
  const e: KeycodeEntry[] = [];

  for (let i = 0; i < 26; i++) {
    e.push({ code: 0x0004 + i, label: `KC_${String.fromCharCode(65 + i)}`, category: 'basic' });
  }

  for (let i = 0; i < 10; i++) {
    e.push({ code: 0x001E + i, label: `KC_${(i + 1) % 10}`, category: 'basic' });
  }

  for (let i = 0; i < 12; i++) {
    e.push({ code: 0x003A + i, label: `KC_F${i + 1}`, category: 'basic' });
  }

  for (let i = 0; i < 12; i++) {
    e.push({ code: 0x0068 + i, label: `KC_F${i + 13}`, category: 'basic' });
  }

  const navKeys: [number, string][] = [
    [0x0028, 'KC_ENTER'],
    [0x0029, 'KC_ESCAPE'],
    [0x002A, 'KC_BSPACE'],
    [0x002B, 'KC_TAB'],
    [0x002C, 'KC_SPACE'],
    [0x002D, 'KC_MINUS'],
    [0x002E, 'KC_EQUAL'],
    [0x002F, 'KC_LBRACKET'],
    [0x0030, 'KC_RBRACKET'],
    [0x0031, 'KC_BSLASH'],
    [0x0032, 'KC_NONUS_HASH'],
    [0x0033, 'KC_SCOLON'],
    [0x0034, 'KC_QUOTE'],
    [0x0035, 'KC_GRAVE'],
    [0x0036, 'KC_COMMA'],
    [0x0037, 'KC_DOT'],
    [0x0038, 'KC_SLASH'],
    [0x0039, 'KC_CAPSLOCK'],
    [0x0046, 'KC_PSCREEN'],
    [0x0047, 'KC_SCROLLLOCK'],
    [0x0048, 'KC_PAUSE'],
    [0x0049, 'KC_INSERT'],
    [0x004A, 'KC_HOME'],
    [0x004B, 'KC_PGUP'],
    [0x004C, 'KC_DELETE'],
    [0x004D, 'KC_END'],
    [0x004E, 'KC_PGDOWN'],
    [0x004F, 'KC_RIGHT'],
    [0x0050, 'KC_LEFT'],
    [0x0051, 'KC_DOWN'],
    [0x0052, 'KC_UP'],
    [0x0053, 'KC_NUMLOCK'],
    [0x0064, 'KC_NONUS_BSLASH'],
    [0x0065, 'KC_APPLICATION'],
  ];
  for (const [code, label] of navKeys) {
    e.push({ code, label, category: 'basic' });
  }

  e.push({ code: 0x0054, label: 'KC_KP_SLASH', category: 'basic' });
  e.push({ code: 0x0055, label: 'KC_KP_ASTERISK', category: 'basic' });
  e.push({ code: 0x0056, label: 'KC_KP_MINUS', category: 'basic' });
  e.push({ code: 0x0057, label: 'KC_KP_PLUS', category: 'basic' });
  e.push({ code: 0x0058, label: 'KC_KP_ENTER', category: 'basic' });
  for (let i = 0; i < 10; i++) {
    e.push({ code: 0x0059 + i, label: `KC_KP_${(i + 1) % 10}`, category: 'basic' });
  }
  e.push({ code: 0x0063, label: 'KC_KP_DOT', category: 'basic' });
  e.push({ code: 0x0067, label: 'KC_KP_EQUAL', category: 'basic' });

  // International & Language keys
  for (let i = 1; i <= 9; i++) {
    e.push({ code: 0x0087 + (i - 1), label: `KC_INT${i}`, category: 'basic' });
  }
  for (let i = 1; i <= 9; i++) {
    e.push({ code: 0x0090 + (i - 1), label: `KC_LNG${i}`, category: 'basic' });
  }

  const modKeys: [number, string][] = [
    [0x00E0, 'KC_LCTL'],
    [0x00E1, 'KC_LSFT'],
    [0x00E2, 'KC_LALT'],
    [0x00E3, 'KC_LGUI'],
    [0x00E4, 'KC_RCTL'],
    [0x00E5, 'KC_RSFT'],
    [0x00E6, 'KC_RALT'],
    [0x00E7, 'KC_RGUI'],
  ];
  for (const [code, label] of modKeys) {
    e.push({ code, label, category: 'modifier' });
  }

  const mediaKeys: [number, string][] = [
    [0x0082, 'KC_MUTE'],
    [0x0083, 'KC_VOLU'],
    [0x0084, 'KC_VOLD'],
    [0x00B5, 'KC_MNXT'],
    [0x00B6, 'KC_MPRV'],
    [0x00B7, 'KC_MSTP'],
    [0x00CD, 'KC_MPLY'],
  ];
  for (const [code, label] of mediaKeys) {
    e.push({ code, label, category: 'media' });
  }

  e.push({ code: 0x0066, label: 'KC_POWER', category: 'system' });

  // Core 4 layer actions (128 entries: MO/TG/TO/DF for 0..31)
  const layerActions: [string, number][] = [['MO', 0], ['TG', 1], ['TO', 2], ['DF', 3]];
  for (const [prefix, action] of layerActions) {
    for (let n = 0; n < 32; n++) {
      e.push({ code: 0x5200 | (action << 5) | n, label: `${prefix}(${n})`, category: 'layer' });
    }
  }

  e.push({ code: 0x7C00, label: 'QK_BOOT', category: 'boot' });
  e.push({ code: 0x0000, label: 'KC_NO', category: 'basic' });
  e.push({ code: 0x0001, label: 'KC_TRNS', category: 'basic' });

  // Macro slots M0..M15 (QK_MACRO_0 = 0x7700)
  for (let m = 0; m < 16; m++) {
    e.push({ code: 0x7700 + m, label: `M${m}`, category: 'macro' });
  }

  // Zeopad V3 BLE-MIDI custom keycodes (QK_KB_0 = 0x7E00)
  for (let bank = 1; bank <= 11; bank++) {
    e.push({ code: 0x7E00 + (bank - 1), label: `MIDI_CC${bank}`, category: 'custom' });
  }
  const midiEncKeys: [number, string][] = [
    [0x7E0B, 'MIDI_E1_CW'],
    [0x7E0C, 'MIDI_E1_CCW'],
    [0x7E0D, 'MIDI_E2_CW'],
    [0x7E0E, 'MIDI_E2_CCW'],
    [0x7E0F, 'MIDI_E3_CW'],
    [0x7E10, 'MIDI_E3_CCW'],
    [0x7E11, 'MIDI_E4_CW'],
    [0x7E12, 'MIDI_E4_CCW'],
  ];
  for (const [code, label] of midiEncKeys) {
    e.push({ code, label, category: 'custom' });
  }

  // Mouse Keys (QMK v0.0.11+ & standard USB extended range)
  const mouseKeys: [number, string][] = [
    [0x00CD, 'KC_MPLY'], // preserve media mapping in KEYCODE_MAP; mouse uses QMK v0.0.11 0x00CC+ / 0x00D0+
  ];
  void mouseKeys;
  const qmkMouse: [number, string][] = [
    [0x00D0, 'KC_MS_U'],
    [0x00D1, 'KC_MS_D'],
    [0x00D2, 'KC_MS_L'],
    [0x00D3, 'KC_MS_R'],
    [0x00D4, 'KC_BTN1'],
    [0x00D5, 'KC_BTN2'],
    [0x00D6, 'KC_BTN3'],
    [0x00D7, 'KC_BTN4'],
    [0x00D8, 'KC_BTN5'],
    [0x00D9, 'KC_WH_U'],
    [0x00DA, 'KC_WH_D'],
    [0x00DB, 'KC_WH_L'],
    [0x00DC, 'KC_WH_R'],
    [0x00DD, 'KC_ACL0'],
    [0x00DE, 'KC_ACL1'],
    [0x00DF, 'KC_ACL2'],
  ];
  for (const [code, label] of qmkMouse) {
    e.push({ code, label, category: 'mouse' });
  }

  // Quantum special keys (QMK v0.0.11+ VIA/Vial standard)
  const quantumKeys: [number, string, string?][] = [
    [0x7C01, 'QK_DEBUG_TOGGLE', 'Toggle debug output'],
    [0x7C02, 'QK_CLEAR_EEPROM', 'Clear EEPROM'],
    [0x7C03, 'QK_MAKE', 'Send qmk flash'],
    [0x7C16, 'QK_REBOOT', 'Soft reboot'],
    [0x7C73, 'CW_TOGG', 'Caps Word Toggle'],
    [0x7C74, 'QK_LAYER_LOCK', 'Layer Lock'],
    [0x7C79, 'QK_REP', 'Repeat Key'],
    [0x7C7A, 'QK_AREP', 'Alternate Repeat Key'],
    [0x7C1C, 'QK_GESC', 'Grave Escape'],
    [0x7C58, 'QK_LEAD', 'Leader Key'],
    [0x7C52, 'AS_ON', 'Auto Shift On'],
    [0x7C53, 'AS_OFF', 'Auto Shift Off'],
    [0x7C54, 'AS_TOGG', 'Auto Shift Toggle'],
    [0x7C55, 'AS_UP', 'Auto Shift Timeout Up'],
    [0x7C56, 'AS_DOWN', 'Auto Shift Timeout Down'],
    [0x7C59, 'OS_TOGG', 'One Shot Toggle'],
    [0x7C75, 'NK_TOGG', 'NKRO Toggle'],
    [0x7C76, 'NK_ON', 'NKRO On'],
    [0x7C77, 'NK_OFF', 'NKRO Off'],
    [0x5280, 'OSL(0)', 'One-Shot Layer 0'],
    [0x5281, 'OSL(1)', 'One-Shot Layer 1'],
    [0x5282, 'OSL(2)', 'One-Shot Layer 2'],
    [0x5283, 'OSL(3)', 'One-Shot Layer 3'],
    [0x52C0, 'TT(0)', 'Tap-Toggle Layer 0'],
    [0x52C1, 'TT(1)', 'Tap-Toggle Layer 1'],
    [0x52C2, 'TT(2)', 'Tap-Toggle Layer 2'],
    [0x52C3, 'TT(3)', 'Tap-Toggle Layer 3'],
  ];
  for (const [code, label, title] of quantumKeys) {
    e.push({ code, label, title, category: 'quantum' });
  }

  // Lighting & Audio (QMK v0.0.11+ VIA/Vial standard)
  const lightingKeys: [number, string][] = [
    [0x7800, 'BL_ON'],
    [0x7801, 'BL_OFF'],
    [0x7802, 'BL_DOWN'],
    [0x7803, 'BL_UP'],
    [0x7804, 'BL_TOGG'],
    [0x7805, 'BL_STEP'],
    [0x7806, 'BL_BRTG'],
    [0x7820, 'RGB_TOG'],
    [0x7821, 'RGB_MOD'],
    [0x7822, 'RGB_RMOD'],
    [0x7823, 'RGB_HUI'],
    [0x7824, 'RGB_HUD'],
    [0x7825, 'RGB_SAI'],
    [0x7826, 'RGB_SAD'],
    [0x7827, 'RGB_VAI'],
    [0x7828, 'RGB_VAD'],
    [0x7829, 'RGB_SPI'],
    [0x782A, 'RGB_SPD'],
    [0x7480, 'AU_ON'],
    [0x7481, 'AU_OFF'],
    [0x7482, 'AU_TOGG'],
    [0x748A, 'CK_TOGG'],
  ];
  for (const [code, label] of lightingKeys) {
    e.push({ code, label, category: 'lighting' });
  }

  // Tap Dance TD(0..31) (Vial/QMK QK_TAP_DANCE = 0x5700)
  for (let td = 0; td < 32; td++) {
    e.push({ code: QK_TAP_DANCE + td, label: `TD(${td})`, category: 'tapdance' });
  }

  // One-Shot Modifiers OSM(MOD_*) (0x5500..0x551F)
  const osmEntries: [number, string][] = [
    [0x5501, 'OSM(LCTL)'],
    [0x5502, 'OSM(LSFT)'],
    [0x5504, 'OSM(LALT)'],
    [0x5508, 'OSM(LGUI)'],
    [0x5511, 'OSM(RCTL)'],
    [0x5512, 'OSM(RSFT)'],
    [0x5514, 'OSM(RALT)'],
    [0x5518, 'OSM(RGUI)'],
    [0x5507, 'OSM(MEH)'],
    [0x550F, 'OSM(HYPR)'],
  ];
  for (const [code, label] of osmEntries) {
    e.push({ code, label, category: 'oneshot' });
  }

  return e;
}

const _entries = buildEntries();

const _map = new Map<number, KeycodeEntry>();
const _byLabel = new Map<string, number>();
const _byCategory: Record<KeycodeCategory, KeycodeEntry[]> = {
  basic: [],
  modifier: [],
  layer: [],
  boot: [],
  media: [],
  system: [],
  macro: [],
  custom: [],
  mouse: [],
  quantum: [],
  lighting: [],
  tapdance: [],
  oneshot: [],
};

for (const entry of _entries) {
  _map.set(entry.code, entry);
  _byLabel.set(entry.label.toUpperCase(), entry.code);
  _byCategory[entry.category].push(entry);
}

// Common QMK alias lookup for expression parsing
const ALIASES: Record<string, number> = {
  KC_ENT: 0x0028,
  KC_ESC: 0x0029,
  KC_BSPC: 0x002A,
  KC_SPC: 0x002C,
  KC_MINS: 0x002D,
  KC_EQL: 0x002E,
  KC_LBRC: 0x002F,
  KC_RBRC: 0x0030,
  KC_BSLS: 0x0031,
  KC_SCLN: 0x0033,
  KC_QUOT: 0x0034,
  KC_GRV: 0x0035,
  KC_COMM: 0x0036,
  KC_SLSH: 0x0038,
  KC_CAPS: 0x0039,
  KC_PSCR: 0x0046,
  KC_SLCK: 0x0047,
  KC_PAUS: 0x0048,
  KC_INS: 0x0049,
  KC_DEL: 0x004C,
  KC_PGDN: 0x004E,
  KC_RGHT: 0x004F,
  KC_LCTRL: 0x00E0,
  KC_LSHIFT: 0x00E1,
  KC_RCTRL: 0x00E4,
  KC_RSHIFT: 0x00E5,
  KC_TRNS: 0x0001,
  '_______': 0x0001,
  'XXXXXXX': 0x0000,
  EE_CLR: 0x7C02,
  RESET: 0x7C00,
};

export const KEYCODE_MAP: ReadonlyMap<number, KeycodeEntry> = _map;
export const KEYCODES_BY_CATEGORY: Readonly<Record<KeycodeCategory, KeycodeEntry[]>> = _byCategory;

export const CATEGORY_LABELS: Record<KeycodeCategory, string> = {
  basic: 'Basic',
  modifier: 'Modifier',
  layer: 'Layer',
  quantum: 'Quantum',
  oneshot: 'One-Shot',
  tapdance: 'Tap Dance',
  macro: 'Macro',
  media: 'Media',
  mouse: 'Mouse',
  lighting: 'Lighting',
  system: 'System',
  boot: 'Boot',
  custom: 'Custom',
};

/**
 * Formats any 16-bit QMK / VIA / Vial keycode into a human-readable label.
 * Optionally resolves board-specific `customKeycodes` from a V3/Vial definition.
 */
export function keycodeLabel(code: number, customKeycodes?: V3CustomKeycode[]): string {
  // Definition-provided custom keycodes take precedence in QK_KB_0 (0x7E00+) range
  if (customKeycodes && code >= QK_KB_0 && code < QK_KB_0 + customKeycodes.length) {
    const custom = customKeycodes[code - QK_KB_0];
    if (custom) return custom.shortName ?? custom.name;
  }

  const entry = KEYCODE_MAP.get(code);
  if (entry) return entry.label;

  // Mod-wrapped basic key (0x0100..0x1FFF)
  const qkMods = extractQkMods(code);
  if (qkMods) {
    const baseEntry = KEYCODE_MAP.get(qkMods.hidUsage);
    const baseLabel = baseEntry ? baseEntry.label : `0x${qkMods.hidUsage.toString(16).toUpperCase().padStart(4, '0')}`;
    return `${baseLabel}(MOD ${qkMods.modMask})`;
  }

  // Mod-Tap (0x2000..0x3FFF)
  const mt = decodeModTap(code);
  if (mt) {
    const baseEntry = KEYCODE_MAP.get(mt.basicCode);
    const baseLabel = baseEntry ? baseEntry.label.replace(/^KC_/, '') : `0x${mt.basicCode.toString(16).toUpperCase()}`;
    return `${formatModMask(mt.modMask)}_T(${baseLabel})`;
  }

  // Layer-Tap (0x4000..0x4FFF)
  const lt = decodeLayerTap(code);
  if (lt) {
    const baseEntry = KEYCODE_MAP.get(lt.basicCode);
    const baseLabel = baseEntry ? baseEntry.label.replace(/^KC_/, '') : `0x${lt.basicCode.toString(16).toUpperCase()}`;
    return `LT(${lt.layer},${baseLabel})`;
  }

  // Extended layer codes (OSL 0x5280..0x529F, TT 0x52C0..0x52DF)
  const layerAct = extractLayerAction(code);
  if (layerAct) {
    if (layerAct.action === 4) return `OSL(${layerAct.layer})`;
    if (layerAct.action === 6) return `TT(${layerAct.layer})`;
  }

  // Vial/VIA extended Macros (M0..M255)
  if (code >= QK_MACRO && code <= QK_MACRO_MAX) {
    return `M${code - QK_MACRO}`;
  }

  // Tap Dance (TD(0)..TD(255))
  if (code >= QK_TAP_DANCE && code <= QK_TAP_DANCE_MAX) {
    return `TD(${code - QK_TAP_DANCE})`;
  }

  // One-Shot Mods
  if (code >= QK_ONE_SHOT_MOD && code <= QK_ONE_SHOT_MOD_MAX) {
    return `OSM(${formatModMask(code & 0x1F)})`;
  }

  return `0x${code.toString(16).toUpperCase().padStart(4, '0')}`;
}

function parseModName(mod: string): number | null {
  switch (mod.toUpperCase()) {
    case 'LCTL': case 'MOD_LCTL': case 'C': return QMK_MOD_LCTL;
    case 'LSFT': case 'MOD_LSFT': case 'S': return QMK_MOD_LSFT;
    case 'LALT': case 'MOD_LALT': case 'A': case 'LOPT': return QMK_MOD_LALT;
    case 'LGUI': case 'MOD_LGUI': case 'G': case 'LCMD': case 'LWIN': return QMK_MOD_LGUI;
    case 'RCTL': case 'MOD_RCTL': return QMK_MOD_RCTL;
    case 'RSFT': case 'MOD_RSFT': return QMK_MOD_RSFT;
    case 'RALT': case 'MOD_RALT': case 'ALGR': return QMK_MOD_RALT;
    case 'RGUI': case 'MOD_RGUI': return QMK_MOD_RGUI;
    case 'MEH': case 'MOD_MEH': return QMK_MOD_LCTL | QMK_MOD_LSFT | QMK_MOD_LALT;
    case 'HYPR': case 'MOD_HYPR': return QMK_MOD_LCTL | QMK_MOD_LSFT | QMK_MOD_LALT | QMK_MOD_LGUI;
    case 'C_S': case 'LCS': return QMK_MOD_LCTL | QMK_MOD_LSFT;
    case 'LCA': return QMK_MOD_LCTL | QMK_MOD_LALT;
    case 'LSA': return QMK_MOD_LSFT | QMK_MOD_LALT;
    case 'SGUI': case 'LSG': return QMK_MOD_LSFT | QMK_MOD_LGUI;
    case 'LCG': return QMK_MOD_LCTL | QMK_MOD_LGUI;
    case 'LAG': return QMK_MOD_LALT | QMK_MOD_LGUI;
    default: return null;
  }
}

/**
 * Parses QMK/VIA/Vial `ANY` keycode expressions or raw hex/decimal codes into a
 * 16-bit QMK keycode. Examples: `0x422C`, `KC_A`, `LCTL(KC_C)`, `LCTL_T(KC_ESC)`,
 * `LT(2, KC_SPC)`, `MO(1)`, `TD(0)`, `M3`, `OSM(MOD_LSFT)`.
 */
export function parseKeycodeExpression(input: string, customKeycodes?: V3CustomKeycode[]): number | null {
  const raw = input.trim();
  if (!raw) return null;

  // Hex literal (0x...)
  if (/^0x[0-9a-fA-F]{1,4}$/.test(raw)) {
    return parseInt(raw, 16) & 0xFFFF;
  }

  // Decimal literal
  if (/^\d+$/.test(raw)) {
    const num = Number(raw);
    return num >= 0 && num <= 0xFFFF ? num : null;
  }

  const upper = raw.toUpperCase();

  // Check definition customKeycodes
  if (customKeycodes) {
    const idx = customKeycodes.findIndex(
      (c) => c.name.toUpperCase() === upper || c.shortName?.toUpperCase() === upper,
    );
    if (idx >= 0) return QK_KB_0 + idx;
  }

  // Exact map or alias
  if (_byLabel.has(upper)) return _byLabel.get(upper)!;
  if (ALIASES[upper] !== undefined) return ALIASES[upper]!;
  if (!upper.startsWith('KC_') && _byLabel.has(`KC_${upper}`)) return _byLabel.get(`KC_${upper}`)!;
  if (!upper.startsWith('KC_') && ALIASES[`KC_${upper}`] !== undefined) return ALIASES[`KC_${upper}`]!;

  // Macro shorthand M0..M255
  const macroMatch = /^M(\d+)$/.exec(upper);
  if (macroMatch) {
    const n = Number(macroMatch[1]);
    return n >= 0 && n <= 255 ? QK_MACRO + n : null;
  }

  // Tap Dance TD(n)
  const tdMatch = /^TD\(\s*(\d+)\s*\)$/.exec(upper);
  if (tdMatch) {
    const n = Number(tdMatch[1]);
    return n >= 0 && n <= 255 ? QK_TAP_DANCE + n : null;
  }

  // Layer actions: MO(n), TG(n), TO(n), DF(n), OSL(n), TT(n)
  const layerMatch = /^(MO|TG|TO|DF|OSL|TT)\(\s*(\d+)\s*\)$/.exec(upper);
  if (layerMatch) {
    const n = Number(layerMatch[2]);
    if (n < 0 || n > 31) return null;
    const actionMap: Record<string, number> = { MO: 0, TG: 1, TO: 2, DF: 3, OSL: 4, TT: 6 };
    return 0x5200 | (actionMap[layerMatch[1]!]! << 5) | n;
  }

  // Layer-Tap: LT(layer, kc)
  const ltMatch = /^LT\(\s*(\d+)\s*,\s*([^)]+)\s*\)$/.exec(upper);
  if (ltMatch) {
    const layer = Number(ltMatch[1]);
    const inner = parseKeycodeExpression(ltMatch[2]!, customKeycodes);
    if (layer < 0 || layer > 15 || inner === null || inner > 0xFF) return null;
    return encodeLayerTap(layer, inner);
  }

  // Mod-Tap: LCTL_T(kc), LSFT_T(kc), MT(MOD_LCTL, kc), etc.
  const mtShortMatch = /^([A-Z_]+)_T\(\s*([^)]+)\s*\)$/.exec(upper);
  if (mtShortMatch) {
    const mod = parseModName(mtShortMatch[1]!);
    const inner = parseKeycodeExpression(mtShortMatch[2]!, customKeycodes);
    if (mod === null || inner === null || inner > 0xFF) return null;
    return encodeModTap(mod, inner);
  }

  const mtFullMatch = /^MT\(\s*([^,]+)\s*,\s*([^)]+)\s*\)$/.exec(upper);
  if (mtFullMatch) {
    const modParts = mtFullMatch[1]!.split('|').map((s) => s.trim());
    let mask = 0;
    for (const p of modParts) {
      const m = parseModName(p);
      if (m === null) return null;
      mask |= m;
    }
    const inner = parseKeycodeExpression(mtFullMatch[2]!, customKeycodes);
    if (inner === null || inner > 0xFF) return null;
    return encodeModTap(mask, inner);
  }

  // One-Shot Mod: OSM(MOD_LCTL)
  const osmMatch = /^OSM\(\s*([^)]+)\s*\)$/.exec(upper);
  if (osmMatch) {
    const mod = parseModName(osmMatch[1]!);
    return mod !== null ? QK_ONE_SHOT_MOD | mod : null;
  }

  // Modified basic key: LCTL(kc), LSFT(kc), MEH(kc), HYPR(kc), C(kc), or nested LCTL(LSFT(KC_C))
  const modWrapMatch = /^([A-Z_]+)\(\s*(.+)\s*\)$/.exec(upper);
  if (modWrapMatch) {
    const mod = parseModName(modWrapMatch[1]!);
    const inner = parseKeycodeExpression(modWrapMatch[2]!, customKeycodes);
    if (mod !== null && inner !== null) {
      // Allow nesting e.g. LCTL(LSFT(KC_A))
      const base = inner & 0xFF;
      const existingMask = (inner >> 8) & 0x1F;
      return encodeModKey(mod | existingMask, base);
    }
  }

  return null;
}

/**
 * Generates Custom Keycode entries from a V3/Vial definition.
 */
export function buildCustomKeycodeEntries(customKeycodes: V3CustomKeycode[] | undefined): KeycodeEntry[] {
  if (!customKeycodes || customKeycodes.length === 0) return [];
  return customKeycodes.map((c, idx) => ({
    code: QK_KB_0 + idx,
    label: c.shortName ?? c.name,
    title: c.title ?? c.name,
    category: 'custom',
  }));
}
