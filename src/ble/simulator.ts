import type { RawPacket } from '../core/protocol';
import type { CommandRequest } from '../core/commands';
import type { Transport, TransportState } from './transport';
import {
  CMD_VIA_VIAL_PREFIX,
  VialSubcommand,
  VialDynamicOp,
  VIALRGB_GET_INFO,
  VIALRGB_GET_MODE,
  VIALRGB_GET_SUPPORTED,
  VIALRGB_SET_MODE,
  VIAL_KO_ENABLED,
  VIAL_AREP_ENABLED,
  type VialTapDanceEntry,
  type VialComboEntry,
  type VialKeyOverrideEntry,
  type VialAltRepeatKeyEntry,
} from '../core/vial-protocol';
import { encodeMacroBuffer } from '../core/macros';

const FRAME = 32;

export type SimulatorConfig = {
  name?: string;
  firmwareVersion?: number;
  rows?: number;
  cols?: number;
  layers?: number;
  encoders?: number;
  keymap?: number[];
  encoderMap?: number[];
  layoutOptions?: number;
  lighting?: { brightness: number; effect: number; speed: number; hue: number; saturation: number };
  macroCount?: number;
  macroBufferSize?: number;
  macroBuffer?: number[];
};

/**
 * In-memory model of a 0x000D (v13) VIA device speaking fixed 32-byte frames,
 * mirroring VIA_Protocol.cpp response layouts. Used for UI development,
 * automated tests, and interactive Demo Mode without hardware.
 */
export class SimulatorTransport implements Transport {
  state: TransportState = 'connected';
  onResponse: ((pkt: RawPacket) => void) | null = null;
  onStateChange: ((s: TransportState) => void) | null = null;

  protected name: string;
  protected firmwareVersion: number;
  protected protocolVersion: number;
  protected rows: number;
  protected cols: number;
  protected layers: number;
  protected encoders: number;
  protected keymap: number[];
  protected encoderMap: number[];
  protected layoutOptions: number;
  protected lighting: { brightness: number; effect: number; speed: number; hue: number; saturation: number };
  protected macroCount: number;
  protected macroBuffer: number[];
  protected customValues = new Map<string, number[]>();
  protected pressedKeys = new Set<string>();

  constructor(config: SimulatorConfig = {}) {
    this.name = config.name ?? 'AirVIA Sim';
    this.firmwareVersion = config.firmwareVersion ?? 0x00010000;
    this.protocolVersion = 0x000d;
    this.rows = config.rows ?? 5;
    this.cols = config.cols ?? 6;
    this.layers = config.layers ?? 3;
    this.encoders = config.encoders ?? 1;

    const keyCount = this.layers * this.rows * this.cols;
    this.keymap = (config.keymap ?? new Array(keyCount).fill(0)).slice();
    while (this.keymap.length < keyCount) this.keymap.push(0);

    const encCount = this.layers * this.encoders * 2;
    this.encoderMap = (config.encoderMap ?? new Array(encCount).fill(0)).slice();
    while (this.encoderMap.length < encCount) this.encoderMap.push(0);

    this.layoutOptions = config.layoutOptions ?? 0;
    this.lighting = config.lighting ?? { brightness: 128, effect: 0, speed: 64, hue: 0, saturation: 255 };
    this.macroCount = config.macroCount ?? 0;
    const mSize = config.macroBufferSize ?? (this.macroCount > 0 ? 128 : 0);
    this.macroBuffer = (config.macroBuffer ?? new Array<number>(mSize).fill(0)).slice();
    while (this.macroBuffer.length < mSize) this.macroBuffer.push(0);
  }

  /** Simulate a physical switch press/release for hardware Matrix Tester demos & tests. */
  setMatrixKeyPressed(row: number, col: number, pressed: boolean): void {
    const key = `${row},${col}`;
    if (pressed) this.pressedKeys.add(key);
    else this.pressedKeys.delete(key);
  }

  protected frame(...bytes: number[]): RawPacket {
    const p = new Array<number>(FRAME).fill(0);
    for (let i = 0; i < bytes.length && i < FRAME; i++) p[i] = bytes[i]!;
    return p;
  }

  protected beU32(v: number): number[] {
    return [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
  }

  protected keyIndex(layer: number, row: number, col: number): number {
    return (layer * this.rows + row) * this.cols + col;
  }

  protected encIndex(layer: number, enc: number, cw: number): number {
    return (layer * this.encoders + enc) * 2 + cw;
  }

  async readInfo(): Promise<RawPacket | null> {
    const p = new Array<number>(FRAME).fill(0);
    const ver = this.beU32(this.firmwareVersion);
    for (let i = 0; i < 4; i++) p[i] = ver[i]!;
    const nameBytes = Array.from(this.name).map((c) => c.charCodeAt(0) & 0xff);
    for (let i = 0; i < nameBytes.length && 4 + i < FRAME; i++) p[4 + i] = nameBytes[i]!;
    return p;
  }

  async connect(): Promise<void> {
    this.state = 'connected';
    this.onStateChange?.(this.state);
  }

  async disconnect(): Promise<void> {
    this.state = 'disconnected';
    this.onStateChange?.(this.state);
  }

  protected handle(data: number[]): RawPacket {
    const cmd = data[0]!;
    switch (cmd) {
      case 0x01: // get protocol version
        return this.frame(0x01, (this.protocolVersion >>> 8) & 0xff, this.protocolVersion & 0xff);

      case 0x02: { // get keyboard value
        const sub = data[1]!;
        if (sub === 0x01) return this.frame(0x02, 0x01, 0, 0, 0, 0); // uptime
        if (sub === 0x02) return this.frame(0x02, 0x02, ...this.beU32(this.layoutOptions));
        if (sub === 0x03) {
          // switch matrix state
          const bytesPerRow = Math.ceil(this.cols / 8);
          const out = this.frame(0x02, 0x03);
          for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
              if (this.pressedKeys.has(`${r},${c}`)) {
                const byteIdx = 2 + r * bytesPerRow + (bytesPerRow - 1 - Math.floor(c / 8));
                if (byteIdx < FRAME) out[byteIdx] = (out[byteIdx] ?? 0) | (1 << (c % 8));
              }
            }
          }
          return out;
        }
        if (sub === 0x04) return this.frame(0x02, 0x04, ...this.beU32(this.firmwareVersion));
        if (sub === 0x06) return this.frame(0x02, 0x06, 0, 0, 0, 11); // QMK keycodes 0.0.11
        return this.frame(0xff);
      }

      case 0x03: { // set keyboard value
        const sub = data[1]!;
        if (sub === 0x02) {
          this.layoutOptions = (((data[2]! << 24) | (data[3]! << 16) | (data[4]! << 8) | data[5]!) >>> 0);
          return this.frame(0x03, 0x02, data[2]!, data[3]!, data[4]!, data[5]!);
        }
        if (sub === 0x05) return this.frame(0x03, 0x05, data[2]!);
        return this.frame(0xff);
      }

      case 0x04: { // get keycode
        const layer = data[1]!; const row = data[2]!; const col = data[3]!;
        if (layer >= this.layers || row >= this.rows || col >= this.cols) return this.frame(0xff);
        const code = this.keymap[this.keyIndex(layer, row, col)]!;
        return this.frame(0x04, layer, row, col, (code >>> 8) & 0xff, code & 0xff);
      }

      case 0x05: { // set keycode
        const layer = data[1]!; const row = data[2]!; const col = data[3]!;
        if (layer >= this.layers || row >= this.rows || col >= this.cols) return this.frame(0xff);
        this.keymap[this.keyIndex(layer, row, col)] = (((data[4]! << 8) | data[5]!) >>> 0);
        return this.frame(0x05, layer, row, col, data[4]!, data[5]!);
      }

      case 0x06: // reset keymap
        this.keymap.fill(0);
        return this.frame(0x06);

      case 0x07: { // set custom value
        const ch = data[1]!;
        const sub = data[2]!;
        if (ch === 0x08 || ch === 0x02 || ch === 0x03) {
          const val = ch === 0x08 ? (data[4] ?? data[3] ?? 0) : (data[3] ?? 0);
          if (sub === 0x01) this.lighting.brightness = val;
          else if (sub === 0x02) this.lighting.effect = val;
          else if (sub === 0x03) this.lighting.speed = val;
          else if (sub === 0x04) {
            if (ch === 0x08) this.lighting.hue = val;
            else {
              this.lighting.hue = data[3] ?? 0;
              this.lighting.saturation = data[4] ?? 255;
            }
          } else if (sub === 0x05 && ch === 0x08) this.lighting.saturation = val;
          return this.frame(...data);
        }
        this.customValues.set(`${ch}:${sub}`, data.slice(3));
        return this.frame(...data);
      }

      case 0x08: { // get custom value
        const ch = data[1]!;
        const sub = data[2]!;
        if (ch === 0x08) {
          const value =
            sub === 0x01 ? this.lighting.brightness :
            sub === 0x02 ? this.lighting.effect :
            sub === 0x03 ? this.lighting.speed :
            sub === 0x04 ? this.lighting.hue :
            sub === 0x05 ? this.lighting.saturation :
            0;
          if (sub < 0x01 || sub > 0x05) return this.frame(0xff);
          return this.frame(0x08, ch, sub, 0x00, value);
        }
        if (ch === 0x02 || ch === 0x03) {
          if (sub === 0x01) return this.frame(0x08, ch, sub, this.lighting.brightness);
          if (sub === 0x02) return this.frame(0x08, ch, sub, this.lighting.effect);
          if (sub === 0x03) return this.frame(0x08, ch, sub, this.lighting.speed);
          if (sub === 0x04) return this.frame(0x08, ch, sub, this.lighting.hue, this.lighting.saturation);
          return this.frame(0xff);
        }
        const stored = this.customValues.get(`${ch}:${sub}`) ?? [0, 0];
        return this.frame(0x08, ch, sub, ...stored.slice(0, 28));
      }

      case 0x09: // custom save
        return this.frame(0x09, data[1]!);

      case 0x0a: // factory reset
        this.keymap.fill(0);
        return this.frame(0x0a);

      case 0x0b: // bootloader jump
        return this.frame(0x0b);

      case 0x0c: return this.frame(0x0c, this.macroCount);
      case 0x0d: return this.frame(0x0d, (this.macroBuffer.length >>> 8) & 0xff, this.macroBuffer.length & 0xff);

      case 0x0e: { // get macro buffer
        const offset = (data[1]! << 8) | data[2]!;
        const size = Math.min(data[3]!, 28);
        const bytes = this.macroBuffer.slice(offset, offset + size);
        while (bytes.length < size) bytes.push(0);
        return this.frame(0x0e, data[1]!, data[2]!, bytes.length, ...bytes);
      }

      case 0x0f: { // set macro buffer
        const offset = (data[1]! << 8) | data[2]!;
        const size = Math.min(data[3]!, 28);
        for (let i = 0; i < size && offset + i < this.macroBuffer.length; i++) {
          this.macroBuffer[offset + i] = data[4 + i] ?? 0;
        }
        return this.frame(0x0f, data[1]!, data[2]!, size);
      }

      case 0x10: // reset macros
        this.macroBuffer.fill(0);
        return this.frame(0x10);

      case 0x11: return this.frame(0x11, this.layers);

      case 0x12: { // get keymap buffer
        const offset = (data[1]! << 8) | data[2]!;
        const requested = Math.min(data[3]!, 28);
        const bytes: number[] = [];
        for (let i = 0; i < requested; i++) {
          const byteIdx = offset + i;
          const codeIdx = byteIdx >> 1;
          if (codeIdx >= this.keymap.length) {
            bytes.push(0);
            continue;
          }
          const code = this.keymap[codeIdx]!;
          bytes.push(byteIdx & 1 ? code & 0xff : (code >>> 8) & 0xff);
        }
        return this.frame(0x12, data[1]!, data[2]!, bytes.length, ...bytes);
      }

      case 0x13: { // set keymap buffer
        const offset = (data[1]! << 8) | data[2]!;
        const size = Math.min(data[3]!, 28);
        for (let i = 0; i + 1 < size; i += 2) {
          const codeIdx = (offset + i) >> 1;
          if (codeIdx >= this.keymap.length) break;
          this.keymap[codeIdx] = ((data[4 + i]! << 8) | (data[4 + i + 1]!)) >>> 0;
        }
        return this.frame(0x13, data[1]!, data[2]!, size);
      }

      case 0x14: { // get encoder keycode
        const layer = data[1]!; const enc = data[2]!; const cw = data[3]!;
        if (layer >= this.layers || enc >= this.encoders || cw > 1) return this.frame(0xff);
        const code = this.encoderMap[this.encIndex(layer, enc, cw)]!;
        return this.frame(0x14, layer, enc, cw, (code >>> 8) & 0xff, code & 0xff);
      }

      case 0x15: { // set encoder keycode
        const layer = data[1]!; const enc = data[2]!; const cw = data[3]!;
        if (layer >= this.layers || enc >= this.encoders || cw > 1) return this.frame(0xff);
        this.encoderMap[this.encIndex(layer, enc, cw)] = ((data[4]! << 8) | data[5]!) >>> 0;
        return this.frame(0x15, layer, enc, cw, data[4]!, data[5]!);
      }

      default:
        return this.frame(0xff);
    }
  }

  async sendPacket(data: number[]): Promise<RawPacket> {
    return this.handle(data);
  }

  async writePacket(packet: RawPacket): Promise<void> {
    const response = await this.sendPacket(packet);
    this.onResponse?.(response);
  }

  async sendCommand(request: CommandRequest): Promise<RawPacket> {
    const response = await this.sendPacket(request.packet);
    this.onResponse?.(response);
    return response;
  }
}

/** Built-in KLE Vial demo definition (4x12 ortho/60% hybrid with layout options & encoder). */
export const DEMO_VIAL_DEFINITION = {
  name: 'AirVIA Demo Vial65',
  vendorId: '0xFEED',
  productId: '0x6065',
  lighting: 'vialrgb',
  matrix: { rows: 4, cols: 12 },
  customKeycodes: [
    { name: 'CUSTOM_EMAIL', title: 'Insert Work Email', shortName: 'EMAIL' },
    { name: 'CUSTOM_SNIP', title: 'Screenshot Snip', shortName: 'SNIP' },
  ],
  layouts: {
    labels: [
      'Split Backspace',
      ['Bottom Row', 'ANSI 6.25u', 'Split Spacebar'],
    ],
    keymap: [
      ['0,0', '0,1', '0,2', '0,3', '0,4', '0,5', '0,6', '0,7', '0,8', '0,9', { w: 2 }, '0,10\n\n\n0,0', { x: 0.25 }, '0,0\n\n\n\n\n\n\n\n\ne', '0,1\n\n\n\n\n\n\n\n\ne'],
      [{ x: 10, y: -1 }, '0,10\n\n\n0,1', '0,11\n\n\n0,1'],
      [{ w: 1.25 }, '1,0', '1,1', '1,2', '1,3', '1,4', '1,5', '1,6', '1,7', '1,8', '1,9', { w: 1.75 }, '1,10'],
      [{ w: 1.5 }, '2,0', '2,1', '2,2', '2,3', '2,4', '2,5', '2,6', '2,7', '2,8', '2,9', { w: 1.5 }, '2,10'],
      [{ w: 1.25 }, '3,0', { w: 1.25 }, '3,1', { w: 1.25 }, '3,2', { w: 4.5 }, '3,3\n\n\n1,0', { w: 1.25 }, '3,8', { w: 1.25 }, '3,9', { w: 1.25 }, '3,10'],
      [{ x: 3.75, y: -1, w: 2.25 }, '3,3\n\n\n1,1', { w: 2.25 }, '3,5\n\n\n1,1'],
    ],
  },
};

/**
 * Full-featured in-memory Vial v6 keyboard simulator speaking exact VIA v9 +
 * Vial `0xFE` packets (self-describing definition, Unlock combo with countdown,
 * Tap Dance, Combos, Key Overrides, Alt Repeat Key, QMK Settings, VialRGB,
 * Encoders, Macros, and Matrix Tester).
 */
export class VialSimulatorTransport extends SimulatorTransport {
  private defBytes: Uint8Array;
  private vialProtocol = 6;
  private uid = [0x41, 0x49, 0x52, 0x56, 0x49, 0x41, 0x00, 0x06];
  private unlocked = false;
  private unlockInProgress = false;
  private unlockCounter = 5;
  private unlockKeys: Array<[number, number]> = [[0, 0], [0, 10]];

  private tapDances: VialTapDanceEntry[] = [
    { onTap: 0x0029, onHold: 0x00e0, onDoubleTap: 0x0039, onTapHold: 0x0000, tappingTerm: 200 },
    { onTap: 0x002c, onHold: 0x5201, onDoubleTap: 0x0028, onTapHold: 0x0000, tappingTerm: 180 },
    { onTap: 0, onHold: 0, onDoubleTap: 0, onTapHold: 0, tappingTerm: 200 },
    { onTap: 0, onHold: 0, onDoubleTap: 0, onTapHold: 0, tappingTerm: 200 },
  ];

  private combos: VialComboEntry[] = [
    { input: [0x0009, 0x000d, 0, 0], output: 0x0029 }, // F + J -> Esc
    { input: [0x0007, 0x000e, 0, 0], output: 0x002a }, // D + K -> Backspace
    { input: [0, 0, 0, 0], output: 0 },
    { input: [0, 0, 0, 0], output: 0 },
  ];

  private keyOverrides: VialKeyOverrideEntry[] = [
    {
      trigger: 0x002a, // Shift + Backspace -> Delete
      replacement: 0x004c,
      layers: 0xffff,
      triggerMods: 0x22, // LShift | RShift
      negativeModMask: 0x00,
      suppressedMods: 0x22,
      options: VIAL_KO_ENABLED | 0x01,
    },
    { trigger: 0, replacement: 0, layers: 0xffff, triggerMods: 0, negativeModMask: 0, suppressedMods: 0, options: 0 },
    { trigger: 0, replacement: 0, layers: 0xffff, triggerMods: 0, negativeModMask: 0, suppressedMods: 0, options: 0 },
    { trigger: 0, replacement: 0, layers: 0xffff, triggerMods: 0, negativeModMask: 0, suppressedMods: 0, options: 0 },
  ];

  private altRepeatKeys: VialAltRepeatKeyEntry[] = [
    { keycode: 0x0028, altKeycode: 0x002a, allowedMods: 0, options: VIAL_AREP_ENABLED },
    { keycode: 0, altKeycode: 0, allowedMods: 0, options: 0 },
    { keycode: 0, altKeycode: 0, allowedMods: 0, options: 0 },
    { keycode: 0, altKeycode: 0, allowedMods: 0, options: 0 },
  ];

  private qmkSettings = new Map<number, number[]>([
    [1, [0x03]],             // Grave Escape flags
    [2, [50, 0]],            // Combo term 50ms
    [3, [0x01]],             // Auto Shift flags
    [4, [175, 0]],           // Auto Shift timeout 175ms
    [5, [5]],                // One-shot tap toggle
    [6, [0x88, 0x13]],       // One-shot timeout 5000ms
    [7, [200, 0]],           // Tapping Term 200ms
    [8, [0x01]],             // Tap-Hold legacy flags
    [18, [0, 0]],            // Tap code delay
    [21, [0x80, 0, 0, 0]],   // Magic: NKRO enabled
    [22, [1]],               // Permissive Hold
    [23, [0]],               // Hold On Other Key Press
    [24, [0]],               // Retro Tapping
    [25, [120, 0]],          // Quick Tap Term 120ms
    [26, [1]],               // Chordal Hold
    [27, [150, 0]],          // Flow Tap 150ms
  ]);

  private vialRgb = {
    version: 1,
    maxBrightness: 255,
    mode: 13, // Cycle All
    speed: 128,
    hue: 160,
    saturation: 230,
    brightness: 200,
    supported: [0, 1, 2, 6, 13, 14, 16, 20, 26, 29, 30, 32, 39],
  };

  constructor(definition: Record<string, unknown> = DEMO_VIAL_DEFINITION) {
    const rows = (definition.matrix as { rows: number; cols: number }).rows;
    const cols = (definition.matrix as { rows: number; cols: number }).cols;
    const layers = 4;

    // Realistic QWERTY base keymap for 4x12 demo
    const baseRow0 = [0x0029, 0x0014, 0x001a, 0x0008, 0x0015, 0x0017, 0x001c, 0x0018, 0x000c, 0x0012, 0x002a, 0x004c];
    const baseRow1 = [0x002b, 0x0004, 0x0016, 0x0007, 0x0009, 0x000a, 0x000b, 0x000d, 0x000e, 0x000f, 0x0028, 0x0000];
    const baseRow2 = [0x00e1, 0x001d, 0x001b, 0x0006, 0x0019, 0x0005, 0x0011, 0x0010, 0x0036, 0x0037, 0x0038, 0x0000];
    const baseRow3 = [0x00e0, 0x00e3, 0x00e2, 0x002c, 0x0000, 0x5201, 0x0000, 0x0000, 0x5700, 0x7700, 0x5201, 0x0000];
    const keymap = new Array<number>(layers * rows * cols).fill(0x0001);
    const baseRows = [baseRow0, baseRow1, baseRow2, baseRow3];
    for (let r = 0; r < rows && r < baseRows.length; r++) {
      for (let c = 0; c < cols && c < baseRows[r]!.length; c++) {
        keymap[r * cols + c] = baseRows[r]![c]!;
      }
    }
    // Layer 1 numbers + arrows
    for (let c = 0; c < 10 && c < cols; c++) {
      keymap[rows * cols + c] = 0x001e + c;
    }

    const demoMacros = encodeMacroBuffer(
      [
        [{ type: 'text', text: 'git status' }, { type: 'tap', keycode: 0x0028 }],
        [{ type: 'down', keycode: 0x00e0 }, { type: 'tap', keycode: 0x0006 }, { type: 'up', keycode: 0x00e0 }, { type: 'delay', ms: 50 }],
      ],
      8,
      256,
      'vial',
    );

    super({
      name: String(definition.name ?? 'AirVIA Demo Vial65'),
      rows,
      cols,
      layers,
      encoders: 1,
      keymap,
      encoderMap: [0x0084, 0x0083, 0x004e, 0x004b, 0x0050, 0x004f, 0, 0],
      macroCount: 8,
      macroBufferSize: 256,
      macroBuffer: demoMacros,
    });

    this.protocolVersion = 0x0009; // Vial uses VIA v9
    this.defBytes = new TextEncoder().encode(JSON.stringify(definition));
  }

  protected override handle(data: number[]): RawPacket {
    const cmd = data[0]!;

    // Handle VialRGB over 0x08 / 0x07
    if (cmd === 0x08 && data[1] === VIALRGB_GET_INFO) {
      return this.frame(0x08, VIALRGB_GET_INFO, this.vialRgb.version & 0xff, (this.vialRgb.version >> 8) & 0xff, this.vialRgb.maxBrightness);
    }
    if (cmd === 0x08 && data[1] === VIALRGB_GET_MODE) {
      return this.frame(
        0x08, VIALRGB_GET_MODE,
        this.vialRgb.mode & 0xff, (this.vialRgb.mode >> 8) & 0xff,
        this.vialRgb.speed, this.vialRgb.hue, this.vialRgb.saturation, this.vialRgb.brightness,
      );
    }
    if (cmd === 0x08 && data[1] === VIALRGB_GET_SUPPORTED) {
      const gt = (data[2] ?? 0) | ((data[3] ?? 0) << 8);
      const next = this.vialRgb.supported.filter((e) => e > gt);
      const out = this.frame(0x08, VIALRGB_GET_SUPPORTED);
      let pos = 2;
      for (const eff of next) {
        if (pos + 2 > FRAME) break;
        out[pos++] = eff & 0xff;
        out[pos++] = (eff >> 8) & 0xff;
      }
      while (pos + 2 <= FRAME) {
        out[pos++] = 0xff;
        out[pos++] = 0xff;
      }
      return out;
    }
    if (cmd === 0x07 && data[1] === VIALRGB_SET_MODE) {
      this.vialRgb.mode = (data[2] ?? 0) | ((data[3] ?? 0) << 8);
      this.vialRgb.speed = data[4] ?? this.vialRgb.speed;
      this.vialRgb.hue = data[5] ?? this.vialRgb.hue;
      this.vialRgb.saturation = data[6] ?? this.vialRgb.saturation;
      this.vialRgb.brightness = data[7] ?? this.vialRgb.brightness;
      return this.frame(...data);
    }

    if (cmd !== CMD_VIA_VIAL_PREFIX) {
      return super.handle(data);
    }

    const sub = data[1]!;
    switch (sub) {
      case VialSubcommand.GetKeyboardId:
        return this.frame(
          this.vialProtocol & 0xff, (this.vialProtocol >> 8) & 0xff, (this.vialProtocol >> 16) & 0xff, (this.vialProtocol >> 24) & 0xff,
          ...this.uid,
          1, // vialrgb enabled
        );

      case VialSubcommand.GetSize: {
        const sz = this.defBytes.byteLength;
        return this.frame(sz & 0xff, (sz >> 8) & 0xff, (sz >> 16) & 0xff, (sz >> 24) & 0xff);
      }

      case VialSubcommand.GetDefinition: {
        const page = (data[2] ?? 0) | ((data[3] ?? 0) << 8);
        const start = page * FRAME;
        const slice = this.defBytes.slice(start, start + FRAME);
        return this.frame(...Array.from(slice));
      }

      case VialSubcommand.GetEncoder: {
        const layer = data[2] ?? 0;
        const idx = data[3] ?? 0;
        const ccw = this.encoderMap[this.encIndex(layer, idx, 0)] ?? 0;
        const cw = this.encoderMap[this.encIndex(layer, idx, 1)] ?? 0;
        return this.frame((ccw >> 8) & 0xff, ccw & 0xff, (cw >> 8) & 0xff, cw & 0xff);
      }

      case VialSubcommand.SetEncoder: {
        const layer = data[2] ?? 0;
        const idx = data[3] ?? 0;
        const dir = data[4] ?? 0;
        const kc = ((data[5] ?? 0) << 8) | (data[6] ?? 0);
        this.encoderMap[this.encIndex(layer, idx, dir)] = kc;
        return this.frame(0);
      }

      case VialSubcommand.GetUnlockStatus: {
        const out = new Array<number>(FRAME).fill(0xff);
        out[0] = this.unlocked ? 1 : 0;
        out[1] = this.unlockInProgress ? 1 : 0;
        this.unlockKeys.forEach(([r, c], i) => {
          out[2 + i * 2] = r;
          out[2 + i * 2 + 1] = c;
        });
        return out;
      }

      case VialSubcommand.UnlockStart:
        this.unlockInProgress = true;
        this.unlockCounter = 5;
        return this.frame(0);

      case VialSubcommand.UnlockPoll:
        if (this.unlockInProgress) {
          this.unlockCounter = Math.max(0, this.unlockCounter - 1);
          if (this.unlockCounter === 0) {
            this.unlockInProgress = false;
            this.unlocked = true;
          }
        }
        return this.frame(this.unlocked ? 1 : 0, this.unlockInProgress ? 1 : 0, this.unlockCounter);

      case VialSubcommand.Lock:
        this.unlocked = false;
        this.unlockInProgress = false;
        return this.frame(0);

      case VialSubcommand.QmkSettingsQuery: {
        const gt = (data[2] ?? 0) | ((data[3] ?? 0) << 8);
        const ids = Array.from(this.qmkSettings.keys()).filter((id) => id > gt).sort((a, b) => a - b);
        const out = new Array<number>(FRAME).fill(0xff);
        let pos = 0;
        for (const id of ids) {
          if (pos + 2 > FRAME) break;
          out[pos++] = id & 0xff;
          out[pos++] = (id >> 8) & 0xff;
        }
        return out;
      }

      case VialSubcommand.QmkSettingsGet: {
        const qsid = (data[2] ?? 0) | ((data[3] ?? 0) << 8);
        const val = this.qmkSettings.get(qsid);
        if (!val) return this.frame(0xff);
        return this.frame(0x00, ...val);
      }

      case VialSubcommand.QmkSettingsSet: {
        const qsid = (data[2] ?? 0) | ((data[3] ?? 0) << 8);
        const prev = this.qmkSettings.get(qsid);
        if (!prev) return this.frame(0xff);
        this.qmkSettings.set(qsid, data.slice(4, 4 + prev.length));
        return this.frame(0x00);
      }

      case VialSubcommand.QmkSettingsReset:
        this.qmkSettings.set(7, [200, 0]);
        return this.frame(0x00);

      case VialSubcommand.DynamicEntryOp: {
        const op = data[2]!;
        const idx = data[3] ?? 0;
        switch (op) {
          case VialDynamicOp.GetNumberOfEntries: {
            const out = this.frame(
              this.tapDances.length,
              this.combos.length,
              this.keyOverrides.length,
              this.altRepeatKeys.length,
            );
            out[FRAME - 1] = 0x03; // Caps Word + Layer Lock supported
            return out;
          }
          case VialDynamicOp.TapDanceGet: {
            const td = this.tapDances[idx];
            if (!td) return this.frame(0xff);
            return this.frame(
              0,
              td.onTap & 0xff, td.onTap >> 8,
              td.onHold & 0xff, td.onHold >> 8,
              td.onDoubleTap & 0xff, td.onDoubleTap >> 8,
              td.onTapHold & 0xff, td.onTapHold >> 8,
              td.tappingTerm & 0xff, td.tappingTerm >> 8,
            );
          }
          case VialDynamicOp.TapDanceSet: {
            if (idx >= this.tapDances.length) return this.frame(0xff);
            this.tapDances[idx] = {
              onTap: (data[4]! | (data[5]! << 8)) >>> 0,
              onHold: (data[6]! | (data[7]! << 8)) >>> 0,
              onDoubleTap: (data[8]! | (data[9]! << 8)) >>> 0,
              onTapHold: (data[10]! | (data[11]! << 8)) >>> 0,
              tappingTerm: (data[12]! | (data[13]! << 8)) >>> 0,
            };
            return this.frame(0);
          }
          case VialDynamicOp.ComboGet: {
            const cb = this.combos[idx];
            if (!cb) return this.frame(0xff);
            return this.frame(
              0,
              cb.input[0] & 0xff, cb.input[0] >> 8,
              cb.input[1] & 0xff, cb.input[1] >> 8,
              cb.input[2] & 0xff, cb.input[2] >> 8,
              cb.input[3] & 0xff, cb.input[3] >> 8,
              cb.output & 0xff, cb.output >> 8,
            );
          }
          case VialDynamicOp.ComboSet: {
            if (idx >= this.combos.length) return this.frame(0xff);
            this.combos[idx] = {
              input: [
                (data[4]! | (data[5]! << 8)) >>> 0,
                (data[6]! | (data[7]! << 8)) >>> 0,
                (data[8]! | (data[9]! << 8)) >>> 0,
                (data[10]! | (data[11]! << 8)) >>> 0,
              ],
              output: (data[12]! | (data[13]! << 8)) >>> 0,
            };
            return this.frame(0);
          }
          case VialDynamicOp.KeyOverrideGet: {
            const ko = this.keyOverrides[idx];
            if (!ko) return this.frame(0xff);
            return this.frame(
              0,
              ko.trigger & 0xff, ko.trigger >> 8,
              ko.replacement & 0xff, ko.replacement >> 8,
              ko.layers & 0xff, ko.layers >> 8,
              ko.triggerMods, ko.negativeModMask, ko.suppressedMods, ko.options,
            );
          }
          case VialDynamicOp.KeyOverrideSet: {
            if (idx >= this.keyOverrides.length) return this.frame(0xff);
            this.keyOverrides[idx] = {
              trigger: (data[4]! | (data[5]! << 8)) >>> 0,
              replacement: (data[6]! | (data[7]! << 8)) >>> 0,
              layers: (data[8]! | (data[9]! << 8)) >>> 0,
              triggerMods: data[10] ?? 0,
              negativeModMask: data[11] ?? 0,
              suppressedMods: data[12] ?? 0,
              options: data[13] ?? 0,
            };
            return this.frame(0);
          }
          case VialDynamicOp.AltRepeatKeyGet: {
            const ar = this.altRepeatKeys[idx];
            if (!ar) return this.frame(0xff);
            return this.frame(
              0,
              ar.keycode & 0xff, ar.keycode >> 8,
              ar.altKeycode & 0xff, ar.altKeycode >> 8,
              ar.allowedMods, ar.options,
            );
          }
          case VialDynamicOp.AltRepeatKeySet: {
            if (idx >= this.altRepeatKeys.length) return this.frame(0xff);
            this.altRepeatKeys[idx] = {
              keycode: (data[4]! | (data[5]! << 8)) >>> 0,
              altKeycode: (data[6]! | (data[7]! << 8)) >>> 0,
              allowedMods: data[8] ?? 0,
              options: data[9] ?? 0,
            };
            return this.frame(0);
          }
          default:
            return this.frame(0xff);
        }
      }

      default:
        return this.frame(0xff);
    }
  }
}
