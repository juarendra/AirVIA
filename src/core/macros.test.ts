import { describe, it, expect } from 'vitest';
import {
  decodeSingleMacro,
  encodeSingleMacro,
  decodeMacroBuffer,
  encodeMacroBuffer,
  formatMacroPreview,
  type MacroAction,
} from './macros';

describe('VIA v2 & Vial v5 Macro Codec', () => {
  it('round-trips VIA v2 text, key tap/down/up, and ASCII ms delays', () => {
    const actions: MacroAction[] = [
      { type: 'text', text: 'hello' },
      { type: 'tap', keycode: 0x0028 },
      { type: 'delay', ms: 250 },
      { type: 'down', keycode: 0x00e0 },
      { type: 'tap', keycode: 0x0006 },
      { type: 'up', keycode: 0x00e0 },
    ];

    const bytes = encodeSingleMacro(actions, 'via-v2');
    const decoded = decodeSingleMacro(bytes, 'via-v2');
    expect(decoded).toEqual(actions);
  });

  it('round-trips Vial v5 extended 2-byte keycodes (including zero low-byte) and binary delays', () => {
    const actions: MacroAction[] = [
      { type: 'tap', keycode: 0x0104 }, // LCTL(KC_A)
      { type: 'tap', keycode: 0x5200 }, // MO(0) -> low byte is 0x00, must not embed null terminator!
      { type: 'delay', ms: 600 },
      { type: 'text', text: 'ok' },
    ];

    const bytes = encodeSingleMacro(actions, 'vial');
    expect(bytes.includes(0x00)).toBe(false);
    const decoded = decodeSingleMacro(bytes, 'vial');
    expect(decoded).toEqual(actions);
  });

  it('encodes and decodes multi-slot macro EEPROM buffer with zero padding', () => {
    const slots: MacroAction[][] = [
      [{ type: 'text', text: 'M0' }],
      [{ type: 'tap', keycode: 0x0029 }],
      [],
      [{ type: 'delay', ms: 40 }],
    ];
    const buf = encodeMacroBuffer(slots, 4, 64, 'vial');
    expect(buf.length).toBe(64);
    const decoded = decodeMacroBuffer(buf, 4, 'vial');
    expect(decoded).toEqual(slots);
  });

  it('throws on macro buffer overflow', () => {
    const huge: MacroAction[][] = [[{ type: 'text', text: 'a'.repeat(100) }]];
    expect(() => encodeMacroBuffer(huge, 1, 32, 'via-v2')).toThrow('overflow');
  });

  it('formats readable preview string', () => {
    const preview = formatMacroPreview([
      { type: 'text', text: 'hi' },
      { type: 'delay', ms: 50 },
      { type: 'tap', keycode: 0x0028 },
    ]);
    expect(preview).toBe('"hi" → Delay(50ms) → Tap(ENTER)');
  });
});
