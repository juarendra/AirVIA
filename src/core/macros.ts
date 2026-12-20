import { keycodeLabel } from './keycodes';

export const SS_QMK_PREFIX = 0x01;
export const SS_TAP_CODE = 0x01;
export const SS_DOWN_CODE = 0x02;
export const SS_UP_CODE = 0x03;
export const SS_DELAY_CODE = 0x04;
export const VIAL_MACRO_EXT_TAP = 0x05;
export const VIAL_MACRO_EXT_DOWN = 0x06;
export const VIAL_MACRO_EXT_UP = 0x07;

export type MacroAction =
  | { type: 'text'; text: string }
  | { type: 'tap'; keycode: number }
  | { type: 'down'; keycode: number }
  | { type: 'up'; keycode: number }
  | { type: 'delay'; ms: number };

export type MacroFormat = 'via-v2' | 'vial';

/**
 * Decodes a single null-terminated macro byte slice into structured actions.
 * Supports both VIA v2 (`0x01 0x04 <digits>|` delays) and Vial v2/v5
 * (`0x01 0x04 <lo> <hi>` delays + `0x01 0x05..0x07 <u16 LE>` 2-byte keycodes).
 */
export function decodeSingleMacro(bytes: number[], format: MacroFormat = 'via-v2'): MacroAction[] {
  const actions: MacroAction[] = [];
  let textBuf = '';

  const flushText = () => {
    if (textBuf.length > 0) {
      actions.push({ type: 'text', text: textBuf });
      textBuf = '';
    }
  };

  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i]!;
    if (b === 0x00) break;

    if (b === SS_QMK_PREFIX && i + 1 < bytes.length) {
      const code = bytes[i + 1]!;
      if (code === SS_TAP_CODE || code === SS_DOWN_CODE || code === SS_UP_CODE) {
        if (i + 2 < bytes.length) {
          flushText();
          const kc = bytes[i + 2]!;
          const type = code === SS_TAP_CODE ? 'tap' : code === SS_DOWN_CODE ? 'down' : 'up';
          actions.push({ type, keycode: kc });
          i += 3;
          continue;
        }
      } else if (
        code === VIAL_MACRO_EXT_TAP ||
        code === VIAL_MACRO_EXT_DOWN ||
        code === VIAL_MACRO_EXT_UP
      ) {
        if (i + 3 < bytes.length) {
          flushText();
          let kc = (bytes[i + 2]! | (bytes[i + 3]! << 8)) & 0xFFFF;
          // Undo QMK/Vial zero-byte escape (0xFF00 | hi -> hi << 8)
          if ((kc & 0xFF00) === 0xFF00) {
            kc = (kc & 0x00FF) << 8;
          }
          const type = code === VIAL_MACRO_EXT_TAP ? 'tap' : code === VIAL_MACRO_EXT_DOWN ? 'down' : 'up';
          actions.push({ type, keycode: kc });
          i += 4;
          continue;
        }
      } else if (code === SS_DELAY_CODE) {
        flushText();
        if (format === 'vial') {
          if (i + 3 < bytes.length) {
            const lo = (bytes[i + 2]! - 1) & 0xFF;
            const hi = (bytes[i + 3]! - 1) & 0xFF;
            actions.push({ type: 'delay', ms: lo + hi * 255 });
            i += 4;
            continue;
          }
        } else {
          // VIA v2: ASCII digits terminated by '|'
          let j = i + 2;
          let digits = '';
          while (j < bytes.length && bytes[j] !== 0x7C && bytes[j] !== 0x00) {
            digits += String.fromCharCode(bytes[j]!);
            j++;
          }
          const ms = parseInt(digits, 10);
          if (!Number.isNaN(ms)) {
            actions.push({ type: 'delay', ms });
            i = j < bytes.length && bytes[j] === 0x7C ? j + 1 : j;
            continue;
          }
        }
      }
    }

    // Legacy VIA v1 single-byte control codes (0x01/0x02/0x03 without prefix) fallback
    textBuf += String.fromCharCode(b);
    i++;
  }

  flushText();
  return actions;
}

/**
 * Encodes structured macro actions into a byte array (without trailing 0x00 terminator).
 */
export function encodeSingleMacro(actions: MacroAction[], format: MacroFormat = 'via-v2'): number[] {
  const out: number[] = [];

  for (const act of actions) {
    if (act.type === 'text') {
      for (let i = 0; i < act.text.length; i++) {
        const ch = act.text.charCodeAt(i) & 0xFF;
        if (ch !== 0x00) out.push(ch);
      }
    } else if (act.type === 'delay') {
      const clamped = Math.max(0, Math.min(65000, Math.round(act.ms)));
      if (format === 'vial') {
        out.push(SS_QMK_PREFIX, SS_DELAY_CODE, (clamped % 255) + 1, Math.floor(clamped / 255) + 1);
      } else {
        out.push(SS_QMK_PREFIX, SS_DELAY_CODE);
        const digits = String(clamped);
        for (let i = 0; i < digits.length; i++) out.push(digits.charCodeAt(i));
        out.push(0x7C); // '|'
      }
    } else {
      const kc = act.keycode & 0xFFFF;
      if (kc <= 0xFF) {
        const op = act.type === 'tap' ? SS_TAP_CODE : act.type === 'down' ? SS_DOWN_CODE : SS_UP_CODE;
        out.push(SS_QMK_PREFIX, op, kc);
      } else {
        const op =
          act.type === 'tap' ? VIAL_MACRO_EXT_TAP : act.type === 'down' ? VIAL_MACRO_EXT_DOWN : VIAL_MACRO_EXT_UP;
        // Vial/QMK avoids embedding 0x00 inside null-terminated macro buffer
        const wireKc = (kc & 0xFF) === 0 ? (0xFF00 | (kc >> 8)) : kc;
        out.push(SS_QMK_PREFIX, op, wireKc & 0xFF, (wireKc >> 8) & 0xFF);
      }
    }
  }

  return out;
}

/**
 * Splits a full QMK/VIA/Vial macro EEPROM buffer into `count` structured macros.
 */
export function decodeMacroBuffer(
  buffer: number[],
  count: number,
  format: MacroFormat = 'via-v2',
): MacroAction[][] {
  const result: MacroAction[][] = [];
  let cursor = 0;

  for (let slot = 0; slot < count; slot++) {
    const start = cursor;
    while (cursor < buffer.length && buffer[cursor] !== 0x00) {
      cursor++;
    }
    const slice = buffer.slice(start, cursor);
    result.push(decodeSingleMacro(slice, format));
    if (cursor < buffer.length && buffer[cursor] === 0x00) {
      cursor++;
    }
  }

  return result;
}

/**
 * Serializes `count` structured macros into a fixed-size `totalBytes` zero-padded buffer.
 * Throws if encoded bytes exceed `totalBytes`.
 */
export function encodeMacroBuffer(
  macros: MacroAction[][],
  count: number,
  totalBytes: number,
  format: MacroFormat = 'via-v2',
): number[] {
  const out: number[] = [];
  for (let slot = 0; slot < count; slot++) {
    const actions = macros[slot] ?? [];
    const encoded = encodeSingleMacro(actions, format);
    out.push(...encoded, 0x00);
  }
  if (out.length > totalBytes) {
    throw new Error(`Macro buffer overflow: ${out.length} bytes exceeds device limit of ${totalBytes} bytes`);
  }
  while (out.length < totalBytes) out.push(0x00);
  return out;
}

/**
 * Human-readable preview string of a macro action list (e.g. `Tap(KC_C) · Delay(100ms) · "hello"`).
 */
export function formatMacroPreview(actions: MacroAction[]): string {
  if (actions.length === 0) return '(Empty)';
  return actions
    .map((a) => {
      if (a.type === 'text') return `"${a.text}"`;
      if (a.type === 'delay') return `Delay(${a.ms}ms)`;
      const name = keycodeLabel(a.keycode).replace(/^KC_/, '');
      const verb = a.type === 'tap' ? 'Tap' : a.type === 'down' ? 'Down' : 'Up';
      return `${verb}(${name})`;
    })
    .join(' → ');
}
