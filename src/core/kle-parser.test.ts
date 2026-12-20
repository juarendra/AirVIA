import { describe, it, expect } from 'vitest';
import {
  isKleKeymap,
  parseKleKeymap,
  decodeLayoutOptionFields,
  setLayoutOptionValue,
  resolveActiveKeys,
} from './kle-parser';
import { parseV3Definition } from './v3-definition';

describe('KLE Parser & Dynamic Layout Options', () => {
  it('detects KLE vs legacy flat keymap arrays', () => {
    expect(isKleKeymap([['0,0', '0,1']])).toBe(true);
    expect(isKleKeymap([{ x: 0, y: 0, matrix: [0, 0] }])).toBe(false);
  });

  it('parses VIA V3 & Vial KLE layout with widths, offsets, option tags, and encoders', () => {
    const rows = [
      ['0,0', { w: 2 }, '0,1\n\n\n0,0', { x: 0.5 }, '0,0\n\n\n\n\n\n\n\n\ne', '0,1\n\n\n\n\n\n\n\n\ne'],
      [{ x: 1, y: -1 }, '0,1\n\n\n0,1', '0,2\n\n\n0,1'],
    ];

    const res = parseKleKeymap(rows);
    expect(res.keys.length).toBe(4);
    expect(res.encoderCount).toBe(1);
    expect(res.encoders.length).toBe(2);

    const wideBs = res.keys[1]!;
    expect(wideBs.w).toBe(2);
    expect(wideBs.optionGroup).toBe(0);
    expect(wideBs.optionChoice).toBe(0);

    const splitBs = res.keys[3]!;
    expect(splitBs.row).toBe(0);
    expect(splitBs.col).toBe(2);
    expect(splitBs.optionGroup).toBe(0);
    expect(splitBs.optionChoice).toBe(1);
  });

  it('decodes and updates MSB-to-LSB packed VIA/Vial layout option bitmasks', () => {
    const labels = ['Split Backspace', ['Bottom Row', 'ANSI', 'Split', 'Tsangan']];
    // Bottom Row has 3 choices -> 2 bits (offset 0..1); Split Backspace -> 1 bit (offset 2)
    let mask = 0;
    mask = setLayoutOptionValue(labels, mask, 0, 1); // bit 2 = 1 -> 0b100 = 4
    expect(mask).toBe(4);

    mask = setLayoutOptionValue(labels, mask, 1, 2); // bits 0..1 = 2 -> 0b110 = 6
    expect(mask).toBe(6);

    const fields = decodeLayoutOptionFields(labels, mask);
    expect(fields[0]?.value).toBe(1);
    expect(fields[1]?.value).toBe(2);
    expect(fields[1]?.choices).toEqual(['ANSI', 'Split', 'Tsangan']);
  });

  it('morphs visible keys according to active layout options', () => {
    const labels = ['Split Backspace'];
    const keys = [
      { x: 0, y: 0, row: 0, col: 0 },
      { x: 1, y: 0, row: 0, col: 1, optionGroup: 0, optionChoice: 0 },
      { x: 1, y: 0, row: 0, col: 1, optionGroup: 0, optionChoice: 1 },
      { x: 2, y: 0, row: 0, col: 2, optionGroup: 0, optionChoice: 1 },
    ];

    expect(resolveActiveKeys(keys, labels, 0).length).toBe(2);
    expect(resolveActiveKeys(keys, labels, 1).length).toBe(3);
  });

  it('parses full Official VIA V3 JSON including usb.vid/pid, customKeycodes, and menus', () => {
    const officialV3 = JSON.stringify({
      name: 'Official VIA V3 Board',
      usb: { vid: '0x1234', pid: '0x5678' },
      lighting: 'qmk_rgb_matrix',
      matrix: { rows: 2, cols: 3 },
      customKeycodes: [{ name: 'MY_CUSTOM', title: 'My Action', shortName: 'MYC' }],
      menus: [
        {
          label: 'Custom Feature',
          content: [{ label: 'OLED Enable', type: 'toggle', content: ['id_oled', 0, 1] }],
        },
      ],
      layouts: {
        labels: ['Split Enter'],
        keymap: [['0,0', '0,1', '0,2'], ['1,0', '1,1', '1,2']],
      },
    });

    const def = parseV3Definition(officialV3);
    expect(def.name).toBe('Official VIA V3 Board');
    expect(def.vendorId).toBe('0x1234');
    expect(def.productId).toBe('0x5678');
    expect(def.format).toBe('via-v3');
    expect(def.customKeycodes?.[0]?.shortName).toBe('MYC');
    expect(def.menus?.length).toBe(1);
    expect(def.layouts.keymap.length).toBe(6);
  });
});
