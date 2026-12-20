import { describe, it, expect } from 'vitest';
import {
  encodeModKey,
  encodeModTap,
  decodeModTap,
  encodeLayerTap,
  decodeLayerTap,
  parseKeycodeExpression,
  keycodeLabel,
  QMK_MOD_LCTL,
  QMK_MOD_LSFT,
} from './keycodes';

describe('Extended QMK Keycode Engine & ANY Parser', () => {
  it('encodes and decodes Mod-Tap & Layer-Tap accurately', () => {
    const mt = encodeModTap(QMK_MOD_LCTL, 0x0029); // LCTL_T(KC_ESC)
    expect(decodeModTap(mt)).toEqual({ modMask: QMK_MOD_LCTL, basicCode: 0x0029 });
    expect(keycodeLabel(mt)).toBe('LCTL_T(ESCAPE)');

    const lt = encodeLayerTap(2, 0x002c); // LT(2, KC_SPC)
    expect(decodeLayerTap(lt)).toEqual({ layer: 2, basicCode: 0x002c });
    expect(keycodeLabel(lt)).toBe('LT(2,SPACE)');
  });

  it('parses QMK ANY expressions and hex literals', () => {
    expect(parseKeycodeExpression('0x422C')).toBe(0x422c);
    expect(parseKeycodeExpression('LCTL_T(KC_ESC)')).toBe(encodeModTap(QMK_MOD_LCTL, 0x0029));
    expect(parseKeycodeExpression('LT(2, KC_SPC)')).toBe(encodeLayerTap(2, 0x002c));
    expect(parseKeycodeExpression('LCTL(LSFT(KC_C))')).toBe(encodeModKey(QMK_MOD_LCTL | QMK_MOD_LSFT, 0x0006));
    expect(parseKeycodeExpression('TD(3)')).toBe(0x5703);
    expect(parseKeycodeExpression('M5')).toBe(0x7705);
    expect(parseKeycodeExpression('OSM(MOD_LSFT)')).toBe(0x5502);
    expect(parseKeycodeExpression('MO(4)')).toBe(0x5204);
    expect(parseKeycodeExpression('TT(1)')).toBe(0x52c1);
  });

  it('resolves definition customKeycodes in both label and expression parsing', () => {
    const custom = [
      { name: 'MY_SNIP', title: 'Snipping Tool', shortName: 'SNIP' },
      { name: 'MY_MAIL', title: 'Work Mail' },
    ];
    expect(keycodeLabel(0x7e00, custom)).toBe('SNIP');
    expect(keycodeLabel(0x7e01, custom)).toBe('MY_MAIL');
    expect(parseKeycodeExpression('MY_SNIP', custom)).toBe(0x7e00);
    expect(parseKeycodeExpression('SNIP', custom)).toBe(0x7e00);
  });
});
