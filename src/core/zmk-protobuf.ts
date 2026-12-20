// Zero-dependency Proto3 wire encoder & decoder for ZMK Studio RPC messages.
// Field numbers strictly match `github.com/zmkfirmware/zmk-studio-messages`:
// studio.proto, meta.proto, core.proto, behaviors.proto, keymap.proto.

export const enum ZmkLockState {
  Locked = 0,
  Unlocked = 1,
}

export const enum ZmkErrorCondition {
  Generic = 0,
  UnlockRequired = 1,
  RpcNotFound = 2,
  MsgDecodeFailed = 3,
  MsgEncodeFailed = 4,
}

export type ZmkDeviceInfo = {
  name: string;
  serialNumber: Uint8Array;
};

export type ZmkBehaviorBinding = {
  behaviorId: number;
  param1: number;
  param2: number;
};

export type ZmkLayer = {
  id: number;
  name: string;
  bindings: ZmkBehaviorBinding[];
};

export type ZmkKeymap = {
  layers: ZmkLayer[];
  availableLayers: number;
  maxLayerNameLength: number;
};

export type ZmkKeyPhysicalAttrs = {
  width: number;  // centi-u (100 = 1u)
  height: number; // centi-u (100 = 1u)
  x: number;
  y: number;
  r: number;      // centi-degrees (100 = 1 deg)
  rx: number;
  ry: number;
};

export type ZmkPhysicalLayout = {
  name: string;
  keys: ZmkKeyPhysicalAttrs[];
};

export type ZmkPhysicalLayouts = {
  activeLayoutIndex: number;
  layouts: ZmkPhysicalLayout[];
};

export type ZmkParamValueDescription =
  | { name: string; kind: 'nil' }
  | { name: string; kind: 'constant'; constant: number }
  | { name: string; kind: 'range'; min: number; max: number }
  | { name: string; kind: 'hidUsage'; keyboardMax: number; consumerMax: number }
  | { name: string; kind: 'layerId' };

export type ZmkBehaviorParamSet = {
  param1: ZmkParamValueDescription[];
  param2: ZmkParamValueDescription[];
};

export type ZmkBehaviorDetails = {
  id: number;
  displayName: string;
  metadata: ZmkBehaviorParamSet[];
};

export type ZmkStudioRequest = {
  requestId: number;
  core?:
    | { getDeviceInfo: true }
    | { getLockState: true }
    | { lock: true }
    | { resetSettings: true };
  behaviors?:
    | { listAllBehaviors: true }
    | { getBehaviorDetails: { behaviorId: number } };
  keymap?:
    | { getKeymap: true }
    | { setLayerBinding: { layerId: number; keyPosition: number; binding: ZmkBehaviorBinding } }
    | { checkUnsavedChanges: true }
    | { saveChanges: true }
    | { discardChanges: true }
    | { getPhysicalLayouts: true }
    | { setActivePhysicalLayout: number }
    | { moveLayer: { startIndex: number; destIndex: number } }
    | { addLayer: true }
    | { removeLayer: { layerIndex: number } }
    | { restoreLayer: { layerId: number; atIndex: number } }
    | { setLayerProps: { layerId: number; name: string } };
};

export type ZmkStudioRequestResponse = {
  requestId: number;
  meta?: { noResponse?: boolean; simpleError?: ZmkErrorCondition };
  core?: {
    getDeviceInfo?: ZmkDeviceInfo;
    getLockState?: ZmkLockState;
    resetSettings?: boolean;
  };
  behaviors?: {
    listAllBehaviors?: number[];
    getBehaviorDetails?: ZmkBehaviorDetails;
  };
  keymap?: {
    getKeymap?: ZmkKeymap;
    setLayerBinding?: number;
    checkUnsavedChanges?: boolean;
    saveChanges?: { ok?: boolean; err?: number };
    discardChanges?: boolean;
    getPhysicalLayouts?: ZmkPhysicalLayouts;
    setActivePhysicalLayout?: { ok?: ZmkKeymap; err?: number };
    moveLayer?: { ok?: ZmkKeymap; err?: number };
    addLayer?: { ok?: { index: number; layer: ZmkLayer }; err?: number };
    removeLayer?: { ok?: boolean; err?: number };
    restoreLayer?: { ok?: ZmkLayer; err?: number };
    setLayerProps?: number;
  };
};

export type ZmkStudioNotification = {
  core?: { lockStateChanged?: ZmkLockState };
  keymap?: { unsavedChangesStatusChanged?: boolean };
};

export type ZmkStudioResponse = {
  requestResponse?: ZmkStudioRequestResponse;
  notification?: ZmkStudioNotification;
};

// ---------------- Low-level Proto3 Wire Helpers ----------------

class ProtoWriter {
  #buf: number[] = [];

  varint(val: number): this {
    let v = val >>> 0;
    while (v >= 0x80) {
      this.#buf.push((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    this.#buf.push(v);
    return this;
  }

  sint32(val: number): this {
    const zz = ((val << 1) ^ (val >> 31)) >>> 0;
    return this.varint(zz);
  }

  int32(val: number): this {
    if (val >= 0) return this.varint(val);
    // 64-bit two's complement varint for negative int32
    let big = BigInt.asUintN(64, BigInt(val));
    while (big >= 0x80n) {
      this.#buf.push(Number((big & 0x7fn) | 0x80n));
      big >>= 7n;
    }
    this.#buf.push(Number(big));
    return this;
  }

  tag(field: number, wireType: number): this {
    return this.varint((field << 3) | wireType);
  }

  uint32Field(field: number, val: number, emitZero = false): this {
    if (val === 0 && !emitZero) return this;
    return this.tag(field, 0).varint(val);
  }

  sint32Field(field: number, val: number, emitZero = false): this {
    if (val === 0 && !emitZero) return this;
    return this.tag(field, 0).sint32(val);
  }

  int32Field(field: number, val: number, emitZero = false): this {
    if (val === 0 && !emitZero) return this;
    return this.tag(field, 0).int32(val);
  }

  boolField(field: number, val: boolean, emitFalse = false): this {
    if (!val && !emitFalse) return this;
    return this.tag(field, 0).varint(val ? 1 : 0);
  }

  bytesField(field: number, data: Uint8Array, emitEmpty = false): this {
    if (data.byteLength === 0 && !emitEmpty) return this;
    this.tag(field, 2).varint(data.byteLength);
    for (let i = 0; i < data.byteLength; i++) this.#buf.push(data[i]!);
    return this;
  }

  stringField(field: number, text: string, emitEmpty = false): this {
    const bytes = new TextEncoder().encode(text);
    return this.bytesField(field, bytes, emitEmpty);
  }

  finish(): Uint8Array {
    return new Uint8Array(this.#buf);
  }
}

class ProtoReader {
  #pos = 0;
  constructor(private readonly data: Uint8Array) {}

  get eof(): boolean {
    return this.#pos >= this.data.byteLength;
  }

  varint(): number {
    let shift = 0;
    let res = 0n;
    while (this.#pos < this.data.byteLength) {
      const b = this.data[this.#pos++]!;
      res |= BigInt(b & 0x7f) << BigInt(shift);
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    return Number(BigInt.asUintN(32, res));
  }

  int32(): number {
    return this.varint() | 0;
  }

  sint32(): number {
    const u = this.varint();
    return (u >>> 1) ^ -(u & 1);
  }

  bytes(): Uint8Array {
    const len = this.varint();
    const slice = this.data.subarray(this.#pos, this.#pos + len);
    this.#pos += len;
    return slice;
  }

  string(): string {
    return new TextDecoder().decode(this.bytes());
  }

  skip(wireType: number): void {
    if (wireType === 0) this.varint();
    else if (wireType === 1) this.#pos += 8;
    else if (wireType === 2) {
      const len = this.varint();
      this.#pos += len;
    } else if (wireType === 5) this.#pos += 4;
  }
}

// ---------------- Encoders ----------------

function encodeBinding(b: ZmkBehaviorBinding): Uint8Array {
  return new ProtoWriter()
    .sint32Field(1, b.behaviorId, true)
    .uint32Field(2, b.param1)
    .uint32Field(3, b.param2)
    .finish();
}

export function encodeZmkRequest(req: ZmkStudioRequest): Uint8Array {
  const w = new ProtoWriter();
  w.uint32Field(1, req.requestId, true);

  if (req.core) {
    const cw = new ProtoWriter();
    if ('getDeviceInfo' in req.core) cw.boolField(1, true, true);
    else if ('getLockState' in req.core) cw.boolField(2, true, true);
    else if ('lock' in req.core) cw.boolField(3, true, true);
    else if ('resetSettings' in req.core) cw.boolField(4, true, true);
    w.bytesField(3, cw.finish(), true);
  } else if (req.behaviors) {
    const bw = new ProtoWriter();
    if ('listAllBehaviors' in req.behaviors) {
      bw.boolField(1, true, true);
    } else if ('getBehaviorDetails' in req.behaviors) {
      const dw = new ProtoWriter().uint32Field(1, req.behaviors.getBehaviorDetails.behaviorId, true);
      bw.bytesField(2, dw.finish(), true);
    }
    w.bytesField(4, bw.finish(), true);
  } else if (req.keymap) {
    const kw = new ProtoWriter();
    if ('getKeymap' in req.keymap) kw.boolField(1, true, true);
    else if ('setLayerBinding' in req.keymap) {
      const sw = new ProtoWriter()
        .uint32Field(1, req.keymap.setLayerBinding.layerId, true)
        .int32Field(2, req.keymap.setLayerBinding.keyPosition, true)
        .bytesField(3, encodeBinding(req.keymap.setLayerBinding.binding), true);
      kw.bytesField(2, sw.finish(), true);
    } else if ('checkUnsavedChanges' in req.keymap) kw.boolField(3, true, true);
    else if ('saveChanges' in req.keymap) kw.boolField(4, true, true);
    else if ('discardChanges' in req.keymap) kw.boolField(5, true, true);
    else if ('getPhysicalLayouts' in req.keymap) kw.boolField(6, true, true);
    else if ('setActivePhysicalLayout' in req.keymap) kw.uint32Field(7, req.keymap.setActivePhysicalLayout, true);
    else if ('moveLayer' in req.keymap) {
      const mw = new ProtoWriter()
        .uint32Field(1, req.keymap.moveLayer.startIndex, true)
        .uint32Field(2, req.keymap.moveLayer.destIndex, true);
      kw.bytesField(8, mw.finish(), true);
    } else if ('addLayer' in req.keymap) {
      kw.bytesField(9, new Uint8Array(0), true);
    } else if ('removeLayer' in req.keymap) {
      const rw = new ProtoWriter().uint32Field(1, req.keymap.removeLayer.layerIndex, true);
      kw.bytesField(10, rw.finish(), true);
    } else if ('restoreLayer' in req.keymap) {
      const rsw = new ProtoWriter()
        .uint32Field(1, req.keymap.restoreLayer.layerId, true)
        .uint32Field(2, req.keymap.restoreLayer.atIndex, true);
      kw.bytesField(11, rsw.finish(), true);
    } else if ('setLayerProps' in req.keymap) {
      const pw = new ProtoWriter()
        .uint32Field(1, req.keymap.setLayerProps.layerId, true)
        .stringField(2, req.keymap.setLayerProps.name, true);
      kw.bytesField(12, pw.finish(), true);
    }
    w.bytesField(5, kw.finish(), true);
  }

  return w.finish();
}

// ---------------- Decoders ----------------

function decodeBinding(data: Uint8Array): ZmkBehaviorBinding {
  const r = new ProtoReader(data);
  const out: ZmkBehaviorBinding = { behaviorId: 0, param1: 0, param2: 0 };
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) out.behaviorId = r.sint32();
    else if (field === 2) out.param1 = r.varint();
    else if (field === 3) out.param2 = r.varint();
    else r.skip(wire);
  }
  return out;
}

function decodeLayer(data: Uint8Array): ZmkLayer {
  const r = new ProtoReader(data);
  const out: ZmkLayer = { id: 0, name: '', bindings: [] };
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) out.id = r.varint();
    else if (field === 2) out.name = r.string();
    else if (field === 3) out.bindings.push(decodeBinding(r.bytes()));
    else r.skip(wire);
  }
  return out;
}

function decodeKeymap(data: Uint8Array): ZmkKeymap {
  const r = new ProtoReader(data);
  const out: ZmkKeymap = { layers: [], availableLayers: 0, maxLayerNameLength: 16 };
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) out.layers.push(decodeLayer(r.bytes()));
    else if (field === 2) out.availableLayers = r.varint();
    else if (field === 3) out.maxLayerNameLength = r.varint();
    else r.skip(wire);
  }
  return out;
}

function decodeKeyAttrs(data: Uint8Array): ZmkKeyPhysicalAttrs {
  const r = new ProtoReader(data);
  const out: ZmkKeyPhysicalAttrs = { width: 100, height: 100, x: 0, y: 0, r: 0, rx: 0, ry: 0 };
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) out.width = r.sint32();
    else if (field === 2) out.height = r.sint32();
    else if (field === 3) out.x = r.sint32();
    else if (field === 4) out.y = r.sint32();
    else if (field === 5) out.r = r.sint32();
    else if (field === 6) out.rx = r.sint32();
    else if (field === 7) out.ry = r.sint32();
    else r.skip(wire);
  }
  return out;
}

function decodePhysicalLayout(data: Uint8Array): ZmkPhysicalLayout {
  const r = new ProtoReader(data);
  const out: ZmkPhysicalLayout = { name: '', keys: [] };
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) out.name = r.string();
    else if (field === 2) out.keys.push(decodeKeyAttrs(r.bytes()));
    else r.skip(wire);
  }
  return out;
}

function decodePhysicalLayouts(data: Uint8Array): ZmkPhysicalLayouts {
  const r = new ProtoReader(data);
  const out: ZmkPhysicalLayouts = { activeLayoutIndex: 0, layouts: [] };
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) out.activeLayoutIndex = r.varint();
    else if (field === 2) out.layouts.push(decodePhysicalLayout(r.bytes()));
    else r.skip(wire);
  }
  return out;
}

function decodeParamValueDescription(data: Uint8Array): ZmkParamValueDescription {
  const r = new ProtoReader(data);
  let name = '';
  let result: ZmkParamValueDescription = { name: '', kind: 'nil' };
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) {
      name = r.string();
    } else if (field === 2) {
      r.bytes();
      result = { name, kind: 'nil' };
    } else if (field === 3) {
      result = { name, kind: 'constant', constant: r.varint() };
    } else if (field === 4) {
      const rr = new ProtoReader(r.bytes());
      let min = 0;
      let max = 0;
      while (!rr.eof) {
        const t = rr.varint();
        const f = t >>> 3;
        if (f === 1) min = rr.int32();
        else if (f === 2) max = rr.int32();
        else rr.skip(t & 7);
      }
      result = { name, kind: 'range', min, max };
    } else if (field === 5) {
      const hr = new ProtoReader(r.bytes());
      let keyboardMax = 0xff;
      let consumerMax = 0xfff;
      while (!hr.eof) {
        const t = hr.varint();
        const f = t >>> 3;
        if (f === 1) keyboardMax = hr.varint();
        else if (f === 2) consumerMax = hr.varint();
        else hr.skip(t & 7);
      }
      result = { name, kind: 'hidUsage', keyboardMax, consumerMax };
    } else if (field === 6) {
      r.bytes();
      result = { name, kind: 'layerId' };
    } else {
      r.skip(wire);
    }
  }
  result.name = name;
  return result;
}

function decodeBehaviorParamSet(data: Uint8Array): ZmkBehaviorParamSet {
  const r = new ProtoReader(data);
  const out: ZmkBehaviorParamSet = { param1: [], param2: [] };
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) out.param1.push(decodeParamValueDescription(r.bytes()));
    else if (field === 2) out.param2.push(decodeParamValueDescription(r.bytes()));
    else r.skip(wire);
  }
  return out;
}

function decodeBehaviorDetails(data: Uint8Array): ZmkBehaviorDetails {
  const r = new ProtoReader(data);
  const out: ZmkBehaviorDetails = { id: 0, displayName: '', metadata: [] };
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) out.id = r.varint();
    else if (field === 2) out.displayName = r.string();
    else if (field === 3) out.metadata.push(decodeBehaviorParamSet(r.bytes()));
    else r.skip(wire);
  }
  return out;
}

function decodeMetaResponse(data: Uint8Array): NonNullable<ZmkStudioRequestResponse['meta']> {
  const r = new ProtoReader(data);
  const out: NonNullable<ZmkStudioRequestResponse['meta']> = {};
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) out.noResponse = r.varint() !== 0;
    else if (field === 2) out.simpleError = r.varint() as ZmkErrorCondition;
    else r.skip(wire);
  }
  return out;
}

function decodeCoreResponse(data: Uint8Array): NonNullable<ZmkStudioRequestResponse['core']> {
  const r = new ProtoReader(data);
  const out: NonNullable<ZmkStudioRequestResponse['core']> = {};
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) {
      const ir = new ProtoReader(r.bytes());
      const info: ZmkDeviceInfo = { name: '', serialNumber: new Uint8Array(0) };
      while (!ir.eof) {
        const t = ir.varint();
        const f = t >>> 3;
        if (f === 1) info.name = ir.string();
        else if (f === 2) info.serialNumber = ir.bytes();
        else ir.skip(t & 7);
      }
      out.getDeviceInfo = info;
    } else if (field === 2) {
      out.getLockState = r.varint() as ZmkLockState;
    } else if (field === 4) {
      out.resetSettings = r.varint() !== 0;
    } else {
      r.skip(wire);
    }
  }
  return out;
}

function decodeBehaviorsResponse(data: Uint8Array): NonNullable<ZmkStudioRequestResponse['behaviors']> {
  const r = new ProtoReader(data);
  const out: NonNullable<ZmkStudioRequestResponse['behaviors']> = {};
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) {
      const lr = new ProtoReader(r.bytes());
      const ids: number[] = [];
      while (!lr.eof) {
        const t = lr.varint();
        const f = t >>> 3;
        const w = t & 7;
        if (f === 1 && w === 2) {
          // packed repeated uint32
          const pr = new ProtoReader(lr.bytes());
          while (!pr.eof) ids.push(pr.varint());
        } else if (f === 1 && w === 0) {
          ids.push(lr.varint());
        } else {
          lr.skip(w);
        }
      }
      out.listAllBehaviors = ids;
    } else if (field === 2) {
      out.getBehaviorDetails = decodeBehaviorDetails(r.bytes());
    } else {
      r.skip(wire);
    }
  }
  return out;
}

function decodeKeymapResponse(data: Uint8Array): NonNullable<ZmkStudioRequestResponse['keymap']> {
  const r = new ProtoReader(data);
  const out: NonNullable<ZmkStudioRequestResponse['keymap']> = {};
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    switch (field) {
      case 1: out.getKeymap = decodeKeymap(r.bytes()); break;
      case 2: out.setLayerBinding = r.varint(); break;
      case 3: out.checkUnsavedChanges = r.varint() !== 0; break;
      case 4: {
        const sr = new ProtoReader(r.bytes());
        const res: { ok?: boolean; err?: number } = {};
        while (!sr.eof) {
          const t = sr.varint();
          const f = t >>> 3;
          if (f === 1) res.ok = sr.varint() !== 0;
          else if (f === 2) res.err = sr.varint();
          else sr.skip(t & 7);
        }
        out.saveChanges = res;
        break;
      }
      case 5: out.discardChanges = r.varint() !== 0; break;
      case 6: out.getPhysicalLayouts = decodePhysicalLayouts(r.bytes()); break;
      case 7: {
        const lr = new ProtoReader(r.bytes());
        const res: { ok?: ZmkKeymap; err?: number } = {};
        while (!lr.eof) {
          const t = lr.varint();
          const f = t >>> 3;
          if (f === 1) res.ok = decodeKeymap(lr.bytes());
          else if (f === 2) res.err = lr.varint();
          else lr.skip(t & 7);
        }
        out.setActivePhysicalLayout = res;
        break;
      }
      case 8: {
        const mr = new ProtoReader(r.bytes());
        const res: { ok?: ZmkKeymap; err?: number } = {};
        while (!mr.eof) {
          const t = mr.varint();
          const f = t >>> 3;
          if (f === 1) res.ok = decodeKeymap(mr.bytes());
          else if (f === 2) res.err = mr.varint();
          else mr.skip(t & 7);
        }
        out.moveLayer = res;
        break;
      }
      case 9: {
        const ar = new ProtoReader(r.bytes());
        const res: { ok?: { index: number; layer: ZmkLayer }; err?: number } = {};
        while (!ar.eof) {
          const t = ar.varint();
          const f = t >>> 3;
          if (f === 1) {
            const dr = new ProtoReader(ar.bytes());
            let index = 0;
            let layer: ZmkLayer = { id: 0, name: '', bindings: [] };
            while (!dr.eof) {
              const dt = dr.varint();
              const df = dt >>> 3;
              if (df === 1) index = dr.varint();
              else if (df === 2) layer = decodeLayer(dr.bytes());
              else dr.skip(dt & 7);
            }
            res.ok = { index, layer };
          } else if (f === 2) res.err = ar.varint();
          else ar.skip(t & 7);
        }
        out.addLayer = res;
        break;
      }
      case 10: {
        const rr = new ProtoReader(r.bytes());
        const res: { ok?: boolean; err?: number } = {};
        while (!rr.eof) {
          const t = rr.varint();
          const f = t >>> 3;
          if (f === 1) { rr.bytes(); res.ok = true; }
          else if (f === 2) res.err = rr.varint();
          else rr.skip(t & 7);
        }
        out.removeLayer = res;
        break;
      }
      case 11: {
        const rsr = new ProtoReader(r.bytes());
        const res: { ok?: ZmkLayer; err?: number } = {};
        while (!rsr.eof) {
          const t = rsr.varint();
          const f = t >>> 3;
          if (f === 1) res.ok = decodeLayer(rsr.bytes());
          else if (f === 2) res.err = rsr.varint();
          else rsr.skip(t & 7);
        }
        out.restoreLayer = res;
        break;
      }
      case 12: out.setLayerProps = r.varint(); break;
      default: r.skip(wire);
    }
  }
  return out;
}

export function decodeZmkResponse(data: Uint8Array): ZmkStudioResponse {
  const r = new ProtoReader(data);
  const out: ZmkStudioResponse = {};
  while (!r.eof) {
    const tag = r.varint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) {
      const rr = new ProtoReader(r.bytes());
      const reqResp: ZmkStudioRequestResponse = { requestId: 0 };
      while (!rr.eof) {
        const t = rr.varint();
        const f = t >>> 3;
        const w = t & 7;
        if (f === 1) reqResp.requestId = rr.varint();
        else if (f === 2) reqResp.meta = decodeMetaResponse(rr.bytes());
        else if (f === 3) reqResp.core = decodeCoreResponse(rr.bytes());
        else if (f === 4) reqResp.behaviors = decodeBehaviorsResponse(rr.bytes());
        else if (f === 5) reqResp.keymap = decodeKeymapResponse(rr.bytes());
        else rr.skip(w);
      }
      out.requestResponse = reqResp;
    } else if (field === 2) {
      const nr = new ProtoReader(r.bytes());
      const notif: ZmkStudioNotification = {};
      while (!nr.eof) {
        const t = nr.varint();
        const f = t >>> 3;
        const w = t & 7;
        if (f === 2) {
          const cr = new ProtoReader(nr.bytes());
          while (!cr.eof) {
            const ct = cr.varint();
            if ((ct >>> 3) === 1) notif.core = { lockStateChanged: cr.varint() as ZmkLockState };
            else cr.skip(ct & 7);
          }
        } else if (f === 5) {
          const kr = new ProtoReader(nr.bytes());
          while (!kr.eof) {
            const kt = kr.varint();
            if ((kt >>> 3) === 1) notif.keymap = { unsavedChangesStatusChanged: kr.varint() !== 0 };
            else kr.skip(kt & 7);
          }
        } else {
          nr.skip(w);
        }
      }
      out.notification = notif;
    } else {
      r.skip(wire);
    }
  }
  return out;
}

// Export wire encoder for simulator/tests to build binary Responses directly
export function encodeZmkResponse(resp: ZmkStudioResponse): Uint8Array {
  const w = new ProtoWriter();
  if (resp.requestResponse) {
    const rr = resp.requestResponse;
    const rw = new ProtoWriter().uint32Field(1, rr.requestId, true);
    if (rr.meta) {
      const mw = new ProtoWriter();
      if (rr.meta.noResponse) mw.boolField(1, true, true);
      if (rr.meta.simpleError !== undefined) mw.uint32Field(2, rr.meta.simpleError, true);
      rw.bytesField(2, mw.finish(), true);
    }
    if (rr.core) {
      const cw = new ProtoWriter();
      if (rr.core.getDeviceInfo) {
        const iw = new ProtoWriter()
          .stringField(1, rr.core.getDeviceInfo.name, true)
          .bytesField(2, rr.core.getDeviceInfo.serialNumber);
        cw.bytesField(1, iw.finish(), true);
      }
      if (rr.core.getLockState !== undefined) cw.uint32Field(2, rr.core.getLockState, true);
      if (rr.core.resetSettings !== undefined) cw.boolField(4, rr.core.resetSettings, true);
      rw.bytesField(3, cw.finish(), true);
    }
    if (rr.behaviors) {
      const bw = new ProtoWriter();
      if (rr.behaviors.listAllBehaviors) {
        const lw = new ProtoWriter();
        for (const id of rr.behaviors.listAllBehaviors) lw.uint32Field(1, id, true);
        bw.bytesField(1, lw.finish(), true);
      }
      if (rr.behaviors.getBehaviorDetails) {
        const d = rr.behaviors.getBehaviorDetails;
        const dw = new ProtoWriter().uint32Field(1, d.id, true).stringField(2, d.displayName, true);
        for (const set of d.metadata) {
          const sw = new ProtoWriter();
          const encParam = (p: ZmkParamValueDescription) => {
            const pw = new ProtoWriter().stringField(1, p.name);
            if (p.kind === 'nil') pw.bytesField(2, new Uint8Array(0), true);
            else if (p.kind === 'constant') pw.uint32Field(3, p.constant, true);
            else if (p.kind === 'range') {
              const rrw = new ProtoWriter().int32Field(1, p.min, true).int32Field(2, p.max, true);
              pw.bytesField(4, rrw.finish(), true);
            } else if (p.kind === 'hidUsage') {
              const hw = new ProtoWriter().uint32Field(1, p.keyboardMax, true).uint32Field(2, p.consumerMax, true);
              pw.bytesField(5, hw.finish(), true);
            } else if (p.kind === 'layerId') pw.bytesField(6, new Uint8Array(0), true);
            return pw.finish();
          };
          for (const p1 of set.param1) sw.bytesField(1, encParam(p1), true);
          for (const p2 of set.param2) sw.bytesField(2, encParam(p2), true);
          dw.bytesField(3, sw.finish(), true);
        }
        bw.bytesField(2, dw.finish(), true);
      }
      rw.bytesField(4, bw.finish(), true);
    }
    if (rr.keymap) {
      const km = rr.keymap;
      const kw = new ProtoWriter();
      const encLayer = (l: ZmkLayer) => {
        const lw = new ProtoWriter().uint32Field(1, l.id, true).stringField(2, l.name, true);
        for (const b of l.bindings) lw.bytesField(3, encodeBinding(b), true);
        return lw.finish();
      };
      const encKeymap = (k: ZmkKeymap) => {
        const kmw = new ProtoWriter();
        for (const l of k.layers) kmw.bytesField(1, encLayer(l), true);
        kmw.uint32Field(2, k.availableLayers, true).uint32Field(3, k.maxLayerNameLength, true);
        return kmw.finish();
      };
      if (km.getKeymap) kw.bytesField(1, encKeymap(km.getKeymap), true);
      if (km.setLayerBinding !== undefined) kw.uint32Field(2, km.setLayerBinding, true);
      if (km.checkUnsavedChanges !== undefined) kw.boolField(3, km.checkUnsavedChanges, true);
      if (km.saveChanges) {
        const sw = new ProtoWriter();
        if (km.saveChanges.ok !== undefined) sw.boolField(1, km.saveChanges.ok, true);
        if (km.saveChanges.err !== undefined) sw.uint32Field(2, km.saveChanges.err, true);
        kw.bytesField(4, sw.finish(), true);
      }
      if (km.discardChanges !== undefined) kw.boolField(5, km.discardChanges, true);
      if (km.getPhysicalLayouts) {
        const plw = new ProtoWriter().uint32Field(1, km.getPhysicalLayouts.activeLayoutIndex, true);
        for (const pl of km.getPhysicalLayouts.layouts) {
          const lw = new ProtoWriter().stringField(1, pl.name, true);
          for (const k of pl.keys) {
            const kaw = new ProtoWriter()
              .sint32Field(1, k.width, true)
              .sint32Field(2, k.height, true)
              .sint32Field(3, k.x)
              .sint32Field(4, k.y)
              .sint32Field(5, k.r)
              .sint32Field(6, k.rx)
              .sint32Field(7, k.ry);
            lw.bytesField(2, kaw.finish(), true);
          }
          plw.bytesField(2, lw.finish(), true);
        }
        kw.bytesField(6, plw.finish(), true);
      }
      if (km.setActivePhysicalLayout) {
        const sw = new ProtoWriter();
        if (km.setActivePhysicalLayout.ok) sw.bytesField(1, encKeymap(km.setActivePhysicalLayout.ok), true);
        if (km.setActivePhysicalLayout.err !== undefined) sw.uint32Field(2, km.setActivePhysicalLayout.err, true);
        kw.bytesField(7, sw.finish(), true);
      }
      if (km.moveLayer) {
        const mw = new ProtoWriter();
        if (km.moveLayer.ok) mw.bytesField(1, encKeymap(km.moveLayer.ok), true);
        if (km.moveLayer.err !== undefined) mw.uint32Field(2, km.moveLayer.err, true);
        kw.bytesField(8, mw.finish(), true);
      }
      if (km.addLayer) {
        const aw = new ProtoWriter();
        if (km.addLayer.ok) {
          const dw = new ProtoWriter()
            .uint32Field(1, km.addLayer.ok.index, true)
            .bytesField(2, encLayer(km.addLayer.ok.layer), true);
          aw.bytesField(1, dw.finish(), true);
        }
        if (km.addLayer.err !== undefined) aw.uint32Field(2, km.addLayer.err, true);
        kw.bytesField(9, aw.finish(), true);
      }
      if (km.removeLayer) {
        const rmw = new ProtoWriter();
        if (km.removeLayer.ok) rmw.bytesField(1, new Uint8Array(0), true);
        if (km.removeLayer.err !== undefined) rmw.uint32Field(2, km.removeLayer.err, true);
        kw.bytesField(10, rmw.finish(), true);
      }
      if (km.setLayerProps !== undefined) kw.uint32Field(12, km.setLayerProps, true);
      rw.bytesField(5, kw.finish(), true);
    }
    w.bytesField(1, rw.finish(), true);
  }
  if (resp.notification) {
    const nw = new ProtoWriter();
    if (resp.notification.core?.lockStateChanged !== undefined) {
      const cw = new ProtoWriter().uint32Field(1, resp.notification.core.lockStateChanged, true);
      nw.bytesField(2, cw.finish(), true);
    }
    if (resp.notification.keymap?.unsavedChangesStatusChanged !== undefined) {
      const kw = new ProtoWriter().boolField(1, resp.notification.keymap.unsavedChangesStatusChanged, true);
      nw.bytesField(5, kw.finish(), true);
    }
    w.bytesField(2, nw.finish(), true);
  }
  return w.finish();
}
