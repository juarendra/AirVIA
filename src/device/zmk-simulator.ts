import { encodeZmkFrame, ZmkFrameDecoder } from '../core/zmk-framing';
import {
  encodeZmkResponse,
  ZmkLockState,
  ZmkErrorCondition,
  type ZmkBehaviorDetails,
  type ZmkKeymap,
  type ZmkPhysicalLayouts,
  type ZmkStudioResponse,
  type ZmkBehaviorBinding,
  type ZmkLayer,
} from '../core/zmk-protobuf';
import { zmkHidUsage, HID_PAGE_KEYBOARD, HID_PAGE_CONSUMER } from '../core/zmk-hid';
import type { ZmkRawTransport } from '../ble/zmk-gatt';

// Minimal Proto3 request decoder strictly for the simulator's inbound requests
function readVarint(data: Uint8Array, ref: { pos: number }): number {
  let shift = 0;
  let res = 0n;
  while (ref.pos < data.byteLength) {
    const b = data[ref.pos++]!;
    res |= BigInt(b & 0x7f) << BigInt(shift);
    if ((b & 0x80) === 0) break;
    shift += 7;
  }
  return Number(BigInt.asUintN(32, res));
}

function readBytes(data: Uint8Array, ref: { pos: number }): Uint8Array {
  const len = readVarint(data, ref);
  const s = data.subarray(ref.pos, ref.pos + len);
  ref.pos += len;
  return s;
}

function skipWire(data: Uint8Array, ref: { pos: number }, wire: number): void {
  if (wire === 0) readVarint(data, ref);
  else if (wire === 1) ref.pos += 8;
  else if (wire === 2) ref.pos += readVarint(data, ref);
  else if (wire === 5) ref.pos += 4;
}

function parseFieldMap(data: Uint8Array): Map<number, { wire: number; varint?: number; bytes?: Uint8Array }> {
  const map = new Map<number, { wire: number; varint?: number; bytes?: Uint8Array }>();
  const ref = { pos: 0 };
  while (ref.pos < data.byteLength) {
    const tag = readVarint(data, ref);
    const field = tag >>> 3;
    const wire = tag & 7;
    if (wire === 0) map.set(field, { wire, varint: readVarint(data, ref) });
    else if (wire === 2) map.set(field, { wire, bytes: readBytes(data, ref) });
    else skipWire(data, ref, wire);
  }
  return map;
}

function decodeZigZag(u: number): number {
  return (u >>> 1) ^ -(u & 1);
}

const DEMO_BEHAVIORS: ZmkBehaviorDetails[] = [
  {
    id: 1,
    displayName: 'Key Press (&kp)',
    metadata: [{ param1: [{ name: 'Key', kind: 'hidUsage', keyboardMax: 0xff, consumerMax: 0xfff }], param2: [] }],
  },
  {
    id: 2,
    displayName: 'Mod-Tap (&mt)',
    metadata: [{
      param1: [{ name: 'Hold Mod', kind: 'hidUsage', keyboardMax: 0xff, consumerMax: 0 }],
      param2: [{ name: 'Tap Key', kind: 'hidUsage', keyboardMax: 0xff, consumerMax: 0 }],
    }],
  },
  {
    id: 3,
    displayName: 'Layer-Tap (&lt)',
    metadata: [{
      param1: [{ name: 'Hold Layer', kind: 'layerId' }],
      param2: [{ name: 'Tap Key', kind: 'hidUsage', keyboardMax: 0xff, consumerMax: 0 }],
    }],
  },
  {
    id: 4,
    displayName: 'Momentary Layer (&mo)',
    metadata: [{ param1: [{ name: 'Layer', kind: 'layerId' }], param2: [] }],
  },
  {
    id: 5,
    displayName: 'Toggle Layer (&tog)',
    metadata: [{ param1: [{ name: 'Layer', kind: 'layerId' }], param2: [] }],
  },
  {
    id: 6,
    displayName: 'To Layer (&to)',
    metadata: [{ param1: [{ name: 'Layer', kind: 'layerId' }], param2: [] }],
  },
  {
    id: 7,
    displayName: 'Bluetooth (&bt)',
    metadata: [
      {
        param1: [{ name: 'BT_CLR', kind: 'constant', constant: 0 }, { name: 'BT_NXT', kind: 'constant', constant: 1 }, { name: 'BT_PRV', kind: 'constant', constant: 2 }],
        param2: [],
      },
      {
        param1: [{ name: 'BT_SEL', kind: 'constant', constant: 3 }],
        param2: [{ name: 'Profile', kind: 'range', min: 0, max: 4 }],
      },
    ],
  },
  {
    id: 8,
    displayName: 'Output Select (&out)',
    metadata: [{
      param1: [
        { name: 'OUT_USB', kind: 'constant', constant: 0 },
        { name: 'OUT_BLE', kind: 'constant', constant: 1 },
        { name: 'OUT_TOG', kind: 'constant', constant: 2 },
      ],
      param2: [],
    }],
  },
  {
    id: 9,
    displayName: 'Transparent (&trans)',
    metadata: [{ param1: [], param2: [] }],
  },
  {
    id: 10,
    displayName: 'None (&none)',
    metadata: [{ param1: [], param2: [] }],
  },
  {
    id: 11,
    displayName: 'Studio Unlock (&studio_unlock)',
    metadata: [{ param1: [], param2: [] }],
  },
];

function kp(usage: number, page = HID_PAGE_KEYBOARD): ZmkBehaviorBinding {
  return { behaviorId: 1, param1: zmkHidUsage(page, usage), param2: 0 };
}

function buildSplit42Layouts(): ZmkPhysicalLayouts {
  const splitKeys = [];
  // Left 3x6 (x: 0..600)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      splitKeys.push({ width: 100, height: 100, x: c * 100, y: r * 100, r: 0, rx: 0, ry: 0 });
    }
  }
  // Right 3x6 (x: 850..1450)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      splitKeys.push({ width: 100, height: 100, x: 850 + c * 100, y: r * 100, r: 0, rx: 0, ry: 0 });
    }
  }
  // 6 Non-overlapping ergonomic thumb keys mirrored around center x=725
  splitKeys.push(
    { width: 100, height: 100, x: 310, y: 315, r: 0, rx: 0, ry: 0 },
    { width: 100, height: 100, x: 440, y: 325, r: 1000, rx: 440, ry: 325 },
    { width: 100, height: 140, x: 600, y: 335, r: 1800, rx: 600, ry: 335 },
    { width: 100, height: 140, x: 750, y: 335, r: -1800, rx: 850, ry: 335 },
    { width: 100, height: 100, x: 910, y: 325, r: -1000, rx: 1010, ry: 325 },
    { width: 100, height: 100, x: 1040, y: 315, r: 0, rx: 0, ry: 0 },
  );

  // Compact unibody ortho alternative physical layout (same 42 keys)
  const orthoKeys = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 12; c++) {
      orthoKeys.push({ width: 100, height: 100, x: c * 100, y: r * 100, r: 0, rx: 0, ry: 0 });
    }
  }
  for (let c = 0; c < 6; c++) {
    orthoKeys.push({ width: 100, height: 100, x: (3 + c) * 100, y: 300, r: 0, rx: 0, ry: 0 });
  }

  return {
    activeLayoutIndex: 0,
    layouts: [
      { name: 'Corne 42 Split', keys: splitKeys },
      { name: 'Unibody Ortho 42', keys: orthoKeys },
    ],
  };
}

function buildInitialKeymap(): ZmkKeymap {
  const baseBindings: ZmkBehaviorBinding[] = [
    // Left 3x6
    kp(0x2b), kp(0x14), kp(0x1a), kp(0x08), kp(0x15), kp(0x17),
    kp(0xe0), kp(0x04), kp(0x16), kp(0x07), kp(0x09), kp(0x0a),
    kp(0xe1), kp(0x1d), kp(0x1b), kp(0x06), kp(0x19), kp(0x05),
    // Right 3x6
    kp(0x1c), kp(0x18), kp(0x0c), kp(0x12), kp(0x13), kp(0x2a),
    kp(0x0b), kp(0x0d), kp(0x0e), kp(0x0f), kp(0x33), kp(0x34),
    kp(0x11), kp(0x10), kp(0x36), kp(0x37), kp(0x38), kp(0x29),
    // 6 Thumbs
    kp(0xe3), { behaviorId: 4, param1: 1, param2: 0 }, kp(0x2c),
    kp(0x28), { behaviorId: 4, param1: 2, param2: 0 }, kp(0xe2),
  ];

  const lowerBindings: ZmkBehaviorBinding[] = Array.from({ length: 42 }, (_, idx) => {
    if (idx === 0) return { behaviorId: 11, param1: 0, param2: 0 }; // &studio_unlock
    if (idx >= 1 && idx <= 5) return kp(0x1e + (idx - 1)); // 1..5
    if (idx >= 18 && idx <= 22) return kp(0x23 + (idx - 18)); // 6..0
    if (idx === 24) return kp(0x50); // LEFT
    if (idx === 25) return kp(0x51); // DOWN
    if (idx === 26) return kp(0x52); // UP
    if (idx === 27) return kp(0x4f); // RIGHT
    return { behaviorId: 9, param1: 0, param2: 0 }; // &trans
  });

  const raiseBindings: ZmkBehaviorBinding[] = Array.from({ length: 42 }, (_, idx) => {
    if (idx === 0) return { behaviorId: 7, param1: 0, param2: 0 }; // BT_CLR
    if (idx === 1) return { behaviorId: 7, param1: 3, param2: 0 }; // BT_SEL 0
    if (idx === 2) return { behaviorId: 7, param1: 3, param2: 1 }; // BT_SEL 1
    if (idx === 3) return { behaviorId: 8, param1: 2, param2: 0 }; // OUT_TOG
    if (idx === 18) return kp(0x00e2, HID_PAGE_CONSUMER); // MUTE
    if (idx === 19) return kp(0x00ea, HID_PAGE_CONSUMER); // VOL_DN
    if (idx === 20) return kp(0x00e9, HID_PAGE_CONSUMER); // VOL_UP
    if (idx === 21) return kp(0x00cd, HID_PAGE_CONSUMER); // PLAY
    return { behaviorId: 9, param1: 0, param2: 0 };
  });

  return {
    availableLayers: 8,
    maxLayerNameLength: 16,
    layers: [
      { id: 0, name: 'Default', bindings: baseBindings },
      { id: 1, name: 'Lower', bindings: lowerBindings },
      { id: 2, name: 'Raise', bindings: raiseBindings },
    ],
  };
}

/**
 * Full-featured in-memory ZMK Studio virtual keyboard speaking real framed
 * Protobuf3 RPC messages (`0xAB/0xAC/0xAD` + `studio.proto`/`core.proto`/
 * `behaviors.proto`/`keymap.proto`). Supports Lock/Unlock notifications,
 * Physical Layout switching, Layer CRUD, Behaviors, and Save/Discard.
 */
export class ZmkSimulatorTransport implements ZmkRawTransport {
  label = 'AirVIA Demo ZMK Corne';
  transportKind: 'simulator' = 'simulator';
  onChunk: ((chunk: Uint8Array) => void) | null = null;
  onDisconnect: (() => void) | null = null;

  #decoder = new ZmkFrameDecoder();
  #lockState: ZmkLockState;
  #physicalLayouts: ZmkPhysicalLayouts = buildSplit42Layouts();
  #savedKeymap: ZmkKeymap = buildInitialKeymap();
  #workingKeymap: ZmkKeymap = structuredClone(this.#savedKeymap);
  #unsavedChanges = false;
  #nextLayerId = 3;

  constructor(options?: { startUnlocked?: boolean }) {
    this.#lockState = options?.startUnlocked ? ZmkLockState.Unlocked : ZmkLockState.Locked;
  }

  /** Simulates pressing `&studio_unlock` on the physical ZMK keyboard. */
  simulatePhysicalUnlock(): void {
    this.#lockState = ZmkLockState.Unlocked;
    this.#emit({ notification: { core: { lockStateChanged: ZmkLockState.Unlocked } } });
  }

  #emit(resp: ZmkStudioResponse): void {
    const encoded = encodeZmkResponse(resp);
    const framed = encodeZmkFrame(encoded);
    queueMicrotask(() => this.onChunk?.(framed));
  }

  #setUnsaved(val: boolean): void {
    if (this.#unsavedChanges !== val) {
      this.#unsavedChanges = val;
      this.#emit({ notification: { keymap: { unsavedChangesStatusChanged: val } } });
    }
  }

  async write(data: Uint8Array): Promise<void> {
    for (const raw of this.#decoder.push(data)) {
      this.#handleRequest(raw);
    }
  }

  #handleRequest(raw: Uint8Array): void {
    const root = parseFieldMap(raw);
    const requestId = root.get(1)?.varint ?? 0;

    if (root.has(3)) {
      const core = parseFieldMap(root.get(3)!.bytes!);
      if (core.has(1)) {
        this.#emit({
          requestResponse: {
            requestId,
            core: { getDeviceInfo: { name: this.label, serialNumber: new Uint8Array([0x5a, 0x4d, 0x4b, 0x01]) } },
          },
        });
        return;
      }
      if (core.has(2)) {
        this.#emit({ requestResponse: { requestId, core: { getLockState: this.#lockState } } });
        return;
      }
      if (core.has(3)) {
        this.#lockState = ZmkLockState.Locked;
        this.#emit({ requestResponse: { requestId, core: { getLockState: this.#lockState } } });
        this.#emit({ notification: { core: { lockStateChanged: ZmkLockState.Locked } } });
        return;
      }
      if (core.has(4)) {
        if (this.#lockState !== ZmkLockState.Unlocked) {
          this.#emit({ requestResponse: { requestId, meta: { simpleError: ZmkErrorCondition.UnlockRequired } } });
          return;
        }
        this.#savedKeymap = buildInitialKeymap();
        this.#workingKeymap = structuredClone(this.#savedKeymap);
        this.#setUnsaved(false);
        this.#emit({ requestResponse: { requestId, core: { resetSettings: true } } });
        return;
      }
    }

    // Secured subsystems require Unlock
    if (this.#lockState !== ZmkLockState.Unlocked) {
      this.#emit({ requestResponse: { requestId, meta: { simpleError: ZmkErrorCondition.UnlockRequired } } });
      return;
    }

    if (root.has(4)) {
      const beh = parseFieldMap(root.get(4)!.bytes!);
      if (beh.has(1)) {
        this.#emit({
          requestResponse: { requestId, behaviors: { listAllBehaviors: DEMO_BEHAVIORS.map((b) => b.id) } },
        });
        return;
      }
      if (beh.has(2)) {
        const sub = parseFieldMap(beh.get(2)!.bytes!);
        const id = sub.get(1)?.varint ?? 0;
        const found = DEMO_BEHAVIORS.find((b) => b.id === id);
        if (found) {
          this.#emit({ requestResponse: { requestId, behaviors: { getBehaviorDetails: found } } });
        } else {
          this.#emit({ requestResponse: { requestId, meta: { simpleError: ZmkErrorCondition.Generic } } });
        }
        return;
      }
    }

    if (root.has(5)) {
      const km = parseFieldMap(root.get(5)!.bytes!);
      if (km.has(1)) {
        this.#emit({ requestResponse: { requestId, keymap: { getKeymap: structuredClone(this.#workingKeymap) } } });
        return;
      }
      if (km.has(2)) {
        const sb = parseFieldMap(km.get(2)!.bytes!);
        const layerId = sb.get(1)?.varint ?? 0;
        const pos = (sb.get(2)?.varint ?? 0) | 0;
        const bf = parseFieldMap(sb.get(3)!.bytes!);
        const binding: ZmkBehaviorBinding = {
          behaviorId: decodeZigZag(bf.get(1)?.varint ?? 0),
          param1: bf.get(2)?.varint ?? 0,
          param2: bf.get(3)?.varint ?? 0,
        };
        const layer = this.#workingKeymap.layers.find((l) => l.id === layerId);
        if (!layer || pos < 0 || pos >= layer.bindings.length) {
          this.#emit({ requestResponse: { requestId, keymap: { setLayerBinding: 1 } } });
          return;
        }
        layer.bindings[pos] = binding;
        this.#setUnsaved(true);
        this.#emit({ requestResponse: { requestId, keymap: { setLayerBinding: 0 } } });
        return;
      }
      if (km.has(3)) {
        this.#emit({ requestResponse: { requestId, keymap: { checkUnsavedChanges: this.#unsavedChanges } } });
        return;
      }
      if (km.has(4)) {
        this.#savedKeymap = structuredClone(this.#workingKeymap);
        this.#setUnsaved(false);
        this.#emit({ requestResponse: { requestId, keymap: { saveChanges: { ok: true } } } });
        return;
      }
      if (km.has(5)) {
        this.#workingKeymap = structuredClone(this.#savedKeymap);
        this.#setUnsaved(false);
        this.#emit({ requestResponse: { requestId, keymap: { discardChanges: true } } });
        return;
      }
      if (km.has(6)) {
        this.#emit({ requestResponse: { requestId, keymap: { getPhysicalLayouts: structuredClone(this.#physicalLayouts) } } });
        return;
      }
      if (km.has(7)) {
        const idx = km.get(7)?.varint ?? 0;
        if (idx < 0 || idx >= this.#physicalLayouts.layouts.length) {
          this.#emit({ requestResponse: { requestId, keymap: { setActivePhysicalLayout: { err: 2 } } } });
          return;
        }
        this.#physicalLayouts.activeLayoutIndex = idx;
        this.#setUnsaved(true);
        this.#emit({
          requestResponse: { requestId, keymap: { setActivePhysicalLayout: { ok: structuredClone(this.#workingKeymap) } } },
        });
        return;
      }
      if (km.has(8)) {
        const mv = parseFieldMap(km.get(8)!.bytes!);
        const start = mv.get(1)?.varint ?? 0;
        const dest = mv.get(2)?.varint ?? 0;
        if (start >= this.#workingKeymap.layers.length || dest >= this.#workingKeymap.layers.length) {
          this.#emit({ requestResponse: { requestId, keymap: { moveLayer: { err: 2 } } } });
          return;
        }
        const [moved] = this.#workingKeymap.layers.splice(start, 1);
        this.#workingKeymap.layers.splice(dest, 0, moved!);
        this.#setUnsaved(true);
        this.#emit({ requestResponse: { requestId, keymap: { moveLayer: { ok: structuredClone(this.#workingKeymap) } } } });
        return;
      }
      if (km.has(9)) {
        if (this.#workingKeymap.layers.length >= this.#workingKeymap.availableLayers) {
          this.#emit({ requestResponse: { requestId, keymap: { addLayer: { err: 2 } } } });
          return;
        }
        const id = this.#nextLayerId++;
        const keyCount = this.#physicalLayouts.layouts[this.#physicalLayouts.activeLayoutIndex]?.keys.length ?? 42;
        const layer: ZmkLayer = {
          id,
          name: `Layer ${id}`,
          bindings: Array.from({ length: keyCount }, () => ({ behaviorId: 9, param1: 0, param2: 0 })),
        };
        this.#workingKeymap.layers.push(layer);
        this.#setUnsaved(true);
        this.#emit({
          requestResponse: { requestId, keymap: { addLayer: { ok: { index: this.#workingKeymap.layers.length - 1, layer } } } },
        });
        return;
      }
      if (km.has(10)) {
        const rm = parseFieldMap(km.get(10)!.bytes!);
        const idx = rm.get(1)?.varint ?? 0;
        if (idx >= this.#workingKeymap.layers.length || this.#workingKeymap.layers.length <= 1) {
          this.#emit({ requestResponse: { requestId, keymap: { removeLayer: { err: 2 } } } });
          return;
        }
        this.#workingKeymap.layers.splice(idx, 1);
        this.#setUnsaved(true);
        this.#emit({ requestResponse: { requestId, keymap: { removeLayer: { ok: true } } } });
        return;
      }
      if (km.has(12)) {
        const sp = parseFieldMap(km.get(12)!.bytes!);
        const layerId = sp.get(1)?.varint ?? 0;
        const name = new TextDecoder().decode(sp.get(2)?.bytes ?? new Uint8Array(0));
        const layer = this.#workingKeymap.layers.find((l) => l.id === layerId);
        if (!layer) {
          this.#emit({ requestResponse: { requestId, keymap: { setLayerProps: 2 } } });
          return;
        }
        layer.name = name.slice(0, this.#workingKeymap.maxLayerNameLength);
        this.#setUnsaved(true);
        this.#emit({ requestResponse: { requestId, keymap: { setLayerProps: 0 } } });
        return;
      }
    }

    this.#emit({ requestResponse: { requestId, meta: { simpleError: ZmkErrorCondition.RpcNotFound } } });
  }

  async disconnect(): Promise<void> {
    this.onDisconnect?.();
  }
}
