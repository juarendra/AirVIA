export type QmkSettingField =
  | { type: 'boolean'; title: string; qsid: number; width?: number; bit?: number }
  | { type: 'integer'; title: string; qsid: number; min: number; max: number; width: number };

export type QmkSettingTab = {
  name: string;
  fields: QmkSettingField[];
};

/**
 * Upstream Vial QMK Settings catalog (`vial-gui/src/main/resources/base/qmk_settings.json`).
 * Enables live runtime tuning of QMK firmware parameters without recompiling.
 */
export const QMK_SETTINGS_TABS: QmkSettingTab[] = [
  {
    name: 'Magic',
    fields: [
      { type: 'boolean', title: 'Swap Caps Lock and Left Control', qsid: 21, width: 4, bit: 0 },
      { type: 'boolean', title: 'Treat Caps Lock as Control', qsid: 21, width: 4, bit: 1 },
      { type: 'boolean', title: 'Swap Left Alt and GUI', qsid: 21, width: 4, bit: 2 },
      { type: 'boolean', title: 'Swap Right Alt and GUI', qsid: 21, width: 4, bit: 3 },
      { type: 'boolean', title: 'Disable the GUI keys', qsid: 21, width: 4, bit: 4 },
      { type: 'boolean', title: 'Swap ` and Escape', qsid: 21, width: 4, bit: 5 },
      { type: 'boolean', title: 'Swap \\ and Backspace', qsid: 21, width: 4, bit: 6 },
      { type: 'boolean', title: 'Enable N-key rollover', qsid: 21, width: 4, bit: 7 },
      { type: 'boolean', title: 'Swap Left Control and GUI', qsid: 21, width: 4, bit: 8 },
      { type: 'boolean', title: 'Swap Right Control and GUI', qsid: 21, width: 4, bit: 9 },
    ],
  },
  {
    name: 'Grave Escape',
    fields: [
      { type: 'boolean', title: 'Always send Escape if Alt is pressed', qsid: 1, bit: 0 },
      { type: 'boolean', title: 'Always send Escape if Control is pressed', qsid: 1, bit: 1 },
      { type: 'boolean', title: 'Always send Escape if GUI is pressed', qsid: 1, bit: 2 },
      { type: 'boolean', title: 'Always send Escape if Shift is pressed', qsid: 1, bit: 3 },
    ],
  },
  {
    name: 'Tap-Hold',
    fields: [
      { type: 'integer', title: 'Tapping Term (ms)', qsid: 7, min: 0, max: 10000, width: 2 },
      { type: 'boolean', title: 'Permissive Hold (Legacy)', qsid: 8, bit: 0 },
      { type: 'boolean', title: 'Ignore Mod Tap Interrupt', qsid: 8, bit: 1 },
      { type: 'boolean', title: 'Tapping Force Hold', qsid: 8, bit: 2 },
      { type: 'boolean', title: 'Retro Tapping (Legacy)', qsid: 8, bit: 3 },
      { type: 'boolean', title: 'Permissive Hold', qsid: 22 },
      { type: 'boolean', title: 'Hold On Other Key Press', qsid: 23 },
      { type: 'boolean', title: 'Retro Tapping', qsid: 24 },
      { type: 'integer', title: 'Quick Tap Term (ms)', qsid: 25, min: 0, max: 10000, width: 2 },
      { type: 'integer', title: 'Tap Code Delay (ms)', qsid: 18, min: 0, max: 1000, width: 2 },
      { type: 'integer', title: 'Tap Hold Caps Delay (ms)', qsid: 19, min: 0, max: 1000, width: 2 },
      { type: 'integer', title: 'Tapping Toggle (taps)', qsid: 20, min: 0, max: 100, width: 1 },
      { type: 'boolean', title: 'Chordal Hold', qsid: 26 },
      { type: 'integer', title: 'Flow Tap (ms)', qsid: 27, min: 0, max: 10000, width: 2 },
    ],
  },
  {
    name: 'Auto Shift',
    fields: [
      { type: 'boolean', title: 'Enable Auto Shift', qsid: 3, bit: 0 },
      { type: 'boolean', title: 'Enable for modifiers', qsid: 3, bit: 1 },
      { type: 'integer', title: 'Timeout (ms)', qsid: 4, min: 0, max: 1000, width: 2 },
      { type: 'boolean', title: 'Do not Auto Shift special keys', qsid: 3, bit: 2 },
      { type: 'boolean', title: 'Do not Auto Shift numeric keys', qsid: 3, bit: 3 },
      { type: 'boolean', title: 'Do not Auto Shift alpha characters', qsid: 3, bit: 4 },
      { type: 'boolean', title: 'Enable keyrepeat', qsid: 3, bit: 5 },
      { type: 'boolean', title: 'Disable keyrepeat when timeout exceeded', qsid: 3, bit: 6 },
    ],
  },
  {
    name: 'Combo',
    fields: [
      { type: 'integer', title: 'Time out period for combos (ms)', qsid: 2, min: 0, max: 10000, width: 2 },
    ],
  },
  {
    name: 'One Shot Keys',
    fields: [
      { type: 'integer', title: 'Tapping count to lock key', qsid: 5, min: 0, max: 50, width: 1 },
      { type: 'integer', title: 'Release timeout (ms)', qsid: 6, min: 0, max: 60000, width: 2 },
    ],
  },
  {
    name: 'Mouse Keys',
    fields: [
      { type: 'integer', title: 'Cursor movement delay (ms)', qsid: 9, min: 0, max: 10000, width: 2 },
      { type: 'integer', title: 'Cursor interval (ms)', qsid: 10, min: 0, max: 10000, width: 2 },
      { type: 'integer', title: 'Step size', qsid: 11, min: 0, max: 1000, width: 2 },
      { type: 'integer', title: 'Max cursor speed', qsid: 12, min: 0, max: 1000, width: 2 },
      { type: 'integer', title: 'Time to max speed (ms)', qsid: 13, min: 0, max: 1000, width: 2 },
      { type: 'integer', title: 'Wheel delay (ms)', qsid: 14, min: 0, max: 10000, width: 2 },
      { type: 'integer', title: 'Wheel interval (ms)', qsid: 15, min: 0, max: 10000, width: 2 },
      { type: 'integer', title: 'Max wheel speed', qsid: 16, min: 0, max: 1000, width: 2 },
      { type: 'integer', title: 'Time to max wheel speed (ms)', qsid: 17, min: 0, max: 1000, width: 2 },
    ],
  },
];

export function qsidWidth(qsid: number): number {
  for (const tab of QMK_SETTINGS_TABS) {
    for (const f of tab.fields) {
      if (f.qsid === qsid) return f.width ?? 1;
    }
  }
  return 1;
}

export function decodeQmkSettingInt(bytes: number[], width: number): number {
  let val = 0;
  for (let i = 0; i < width && i < bytes.length; i++) {
    val |= (bytes[i]! & 0xff) << (8 * i);
  }
  return val >>> 0;
}

export function encodeQmkSettingInt(value: number, width: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < width; i++) {
    out.push((value >>> (8 * i)) & 0xff);
  }
  return out;
}
