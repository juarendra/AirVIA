// ZMK 32-bit HID Usage encoding:
// Bits 24..31: Implicit modifier mask (LCTL=0x01, LSFT=0x02, LALT=0x04, LGUI=0x08, RCTL=0x10, RSFT=0x20, RALT=0x40, RGUI=0x80)
// Bits 16..23: HID Usage Page (0x07 = Keyboard/Keypad, 0x0C = Consumer)
// Bits  0..15: HID Usage ID

export const HID_PAGE_KEYBOARD = 0x07;
export const HID_PAGE_CONSUMER = 0x0c;

export type ZmkHidEntry = {
  value: number;
  label: string;
  short: string;
  category: 'letter' | 'number' | 'nav' | 'mod' | 'function' | 'media';
};

export function zmkHidUsage(page: number, id: number, mods = 0): number {
  return (((mods & 0xff) << 24) | ((page & 0xff) << 16) | (id & 0xffff)) >>> 0;
}

function buildZmkHidEntries(): ZmkHidEntry[] {
  const list: ZmkHidEntry[] = [];

  for (let i = 0; i < 26; i++) {
    const ch = String.fromCharCode(65 + i);
    list.push({ value: zmkHidUsage(HID_PAGE_KEYBOARD, 0x04 + i), label: ch, short: ch, category: 'letter' });
  }
  for (let i = 0; i < 10; i++) {
    const digit = String((i + 1) % 10);
    list.push({ value: zmkHidUsage(HID_PAGE_KEYBOARD, 0x1e + i), label: `N${digit}`, short: digit, category: 'number' });
  }

  const nav: Array<[number, string, string]> = [
    [0x28, 'RET', 'Enter'],
    [0x29, 'ESC', 'Esc'],
    [0x2a, 'BSPC', 'Bksp'],
    [0x2b, 'TAB', 'Tab'],
    [0x2c, 'SPACE', 'Space'],
    [0x2d, 'MINUS', '-'],
    [0x2e, 'EQUAL', '='],
    [0x2f, 'LBKT', '['],
    [0x30, 'RBKT', ']'],
    [0x31, 'BSLH', '\\'],
    [0x33, 'SEMI', ';'],
    [0x34, 'SQT', "'"],
    [0x35, 'GRAVE', '`'],
    [0x36, 'COMMA', ','],
    [0x37, 'DOT', '.'],
    [0x38, 'FSLH', '/'],
    [0x39, 'CAPS', 'Caps'],
    [0x49, 'INS', 'Ins'],
    [0x4a, 'HOME', 'Home'],
    [0x4b, 'PG_UP', 'PgUp'],
    [0x4c, 'DEL', 'Del'],
    [0x4d, 'END', 'End'],
    [0x4e, 'PG_DN', 'PgDn'],
    [0x4f, 'RIGHT', '→'],
    [0x50, 'LEFT', '←'],
    [0x51, 'DOWN', '↓'],
    [0x52, 'UP', '↑'],
  ];
  for (const [id, label, short] of nav) {
    list.push({ value: zmkHidUsage(HID_PAGE_KEYBOARD, id), label, short, category: 'nav' });
  }

  for (let i = 1; i <= 12; i++) {
    list.push({ value: zmkHidUsage(HID_PAGE_KEYBOARD, 0x39 + i), label: `F${i}`, short: `F${i}`, category: 'function' });
  }

  const mods: Array<[number, string, string]> = [
    [0xe0, 'LCTRL', 'LCtl'],
    [0xe1, 'LSHFT', 'LSft'],
    [0xe2, 'LALT', 'LAlt'],
    [0xe3, 'LGUI', 'LGui'],
    [0xe4, 'RCTRL', 'RCtl'],
    [0xe5, 'RSHFT', 'RSft'],
    [0xe6, 'RALT', 'RAlt'],
    [0xe7, 'RGUI', 'RGui'],
  ];
  for (const [id, label, short] of mods) {
    list.push({ value: zmkHidUsage(HID_PAGE_KEYBOARD, id), label, short, category: 'mod' });
  }

  const media: Array<[number, string, string]> = [
    [0x00e2, 'C_MUTE', 'Mute'],
    [0x00e9, 'C_VOL_UP', 'Vol+'],
    [0x00ea, 'C_VOL_DN', 'Vol-'],
    [0x00b5, 'C_NEXT', 'Next'],
    [0x00b6, 'C_PREV', 'Prev'],
    [0x00cd, 'C_PP', 'Play'],
    [0x006f, 'C_BRI_UP', 'Bri+'],
    [0x0070, 'C_BRI_DN', 'Bri-'],
  ];
  for (const [id, label, short] of media) {
    list.push({ value: zmkHidUsage(HID_PAGE_CONSUMER, id), label, short, category: 'media' });
  }

  return list;
}

export const ZMK_HID_ENTRIES: ZmkHidEntry[] = buildZmkHidEntries();
const _byVal = new Map<number, ZmkHidEntry>(ZMK_HID_ENTRIES.map((e) => [e.value, e]));

export function formatZmkHidUsage(raw: number): string {
  const mods = (raw >>> 24) & 0xff;
  const base = raw & 0x00ffffff;
  const entry = _byVal.get(base);
  const baseText = entry ? entry.short : `0x${base.toString(16).toUpperCase()}`;
  if (!mods) return baseText;

  const prefixes: string[] = [];
  if (mods & 0x01) prefixes.push('LC');
  if (mods & 0x02) prefixes.push('LS');
  if (mods & 0x04) prefixes.push('LA');
  if (mods & 0x08) prefixes.push('LG');
  if (mods & 0x10) prefixes.push('RC');
  if (mods & 0x20) prefixes.push('RS');
  if (mods & 0x40) prefixes.push('RA');
  if (mods & 0x80) prefixes.push('RG');
  return `${prefixes.join('+')}(${baseText})`;
}
