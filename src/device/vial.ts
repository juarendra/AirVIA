import {
  VialProtocol,
  decompressVialDefinition,
  type VialKeyboardId,
  type VialUnlockStatus,
  type VialDynamicCounts,
  type VialTapDanceEntry,
  type VialComboEntry,
  type VialKeyOverrideEntry,
  type VialAltRepeatKeyEntry,
  type VialRgbInfo,
} from '../core/vial-protocol';
import { qsidWidth, decodeQmkSettingInt, encodeQmkSettingInt } from '../core/qmk-settings';
import { parseV3Definition, type V3Definition } from '../core/v3-definition';
import { sendRawCommand, sendViaCommand } from '../ble/dispatch';
import { PACKET_SIZE } from '../core/protocol';

export type VialSnapshot = {
  keyboardId: VialKeyboardId;
  definition: V3Definition;
  unlockStatus: VialUnlockStatus;
  dynamicCounts: VialDynamicCounts;
  tapDances: VialTapDanceEntry[];
  combos: VialComboEntry[];
  keyOverrides: VialKeyOverrideEntry[];
  altRepeatKeys: VialAltRepeatKeyEntry[];
  supportedQsids: number[];
  qmkSettings: Record<number, number>;
  vialRgb: VialRgbInfo | null;
};

/**
 * Probes the connected VIA/HID transport to detect whether the keyboard runs
 * Vial-QMK firmware (`0xFE 0x00`). Returns `VialKeyboardId` if Vial is present,
 * or `null` for standard VIA keyboards.
 */
export async function probeVialDevice(): Promise<VialKeyboardId | null> {
  try {
    const resp = await sendRawCommand(VialProtocol.getKeyboardId(), 800);
    // Standard VIA returns 0xFF (unhandled) at byte 0 when receiving 0xFE
    if (resp[0] === 0xff) return null;
    const id = VialProtocol.decodeKeyboardId(resp);
    // Vial protocol versions range from 0..10; bogus values (> 100) indicate non-Vial
    if (id.protocolVersion > 100) return null;
    return id;
  } catch {
    return null;
  }
}

/**
 * Downloads and decompresses the self-describing Vial definition JSON stored
 * inside the keyboard's flash memory.
 */
export async function fetchVialDefinition(): Promise<V3Definition> {
  const sizeResp = await sendRawCommand(VialProtocol.getSize(), 1500);
  const totalSize = VialProtocol.decodeSize(sizeResp);
  if (totalSize === 0 || totalSize > 1024 * 1024) {
    throw new Error(`Invalid Vial definition size: ${totalSize} bytes`);
  }

  const compressed = new Uint8Array(totalSize);
  let offset = 0;
  let page = 0;

  while (offset < totalSize) {
    const block = await sendRawCommand(VialProtocol.getDefinitionPage(page), 1500);
    const take = Math.min(PACKET_SIZE, totalSize - offset);
    for (let i = 0; i < take; i++) {
      compressed[offset + i] = block[i] ?? 0;
    }
    offset += take;
    page += 1;
  }

  const json = await decompressVialDefinition(compressed);
  return parseV3Definition(json);
}

/**
 * Reads all Vial-specific capabilities and entries (Unlock status, Tap Dance,
 * Combos, Key Overrides, Alt Repeat Key, QMK Settings, VialRGB).
 */
export async function syncVialState(
  keyboardId: VialKeyboardId,
  definition: V3Definition,
  onProgress?: (msg: string) => void,
): Promise<VialSnapshot> {
  onProgress?.('Reading Vial unlock status');
  const unlockResp = await sendRawCommand(VialProtocol.getUnlockStatus(), 1000);
  const unlockStatus = VialProtocol.decodeUnlockStatus(unlockResp);

  let dynamicCounts: VialDynamicCounts = {
    tapDance: 0,
    combo: 0,
    keyOverride: 0,
    altRepeatKey: 0,
    capsWordSupported: false,
    layerLockSupported: false,
  };
  const tapDances: VialTapDanceEntry[] = [];
  const combos: VialComboEntry[] = [];
  const keyOverrides: VialKeyOverrideEntry[] = [];
  const altRepeatKeys: VialAltRepeatKeyEntry[] = [];

  if (keyboardId.protocolVersion >= 4) {
    onProgress?.('Reading Vial dynamic entries');
    try {
      const cntResp = await sendRawCommand(VialProtocol.getDynamicEntryCounts(), 1000);
      dynamicCounts = VialProtocol.decodeDynamicEntryCounts(cntResp);

      for (let i = 0; i < dynamicCounts.tapDance; i++) {
        const resp = await sendRawCommand(VialProtocol.getTapDance(i), 1000);
        tapDances.push(VialProtocol.decodeTapDance(resp));
      }

      for (let i = 0; i < dynamicCounts.combo; i++) {
        const resp = await sendRawCommand(VialProtocol.getCombo(i), 1000);
        combos.push(VialProtocol.decodeCombo(resp));
      }

      if (keyboardId.protocolVersion >= 5) {
        for (let i = 0; i < dynamicCounts.keyOverride; i++) {
          const resp = await sendRawCommand(VialProtocol.getKeyOverride(i), 1000);
          keyOverrides.push(VialProtocol.decodeKeyOverride(resp));
        }
      }

      if (keyboardId.protocolVersion >= 6) {
        for (let i = 0; i < dynamicCounts.altRepeatKey; i++) {
          const resp = await sendRawCommand(VialProtocol.getAltRepeatKey(i), 1000);
          altRepeatKeys.push(VialProtocol.decodeAltRepeatKey(resp));
        }
      }
    } catch {
      // Dynamic entries optional if unsupported
    }
  }

  // QMK Settings (Vial protocol >= 4)
  const supportedQsids: number[] = [];
  const qmkSettings: Record<number, number> = {};
  if (keyboardId.protocolVersion >= 4) {
    onProgress?.('Reading QMK settings');
    try {
      let cur = 0;
      const seen = new Set<number>();
      while (cur < 0xffff) {
        const qResp = await sendRawCommand(VialProtocol.qmkSettingsQuery(cur), 1000);
        const ids = VialProtocol.decodeQmkSettingsQuery(qResp);
        if (ids.length === 0) break;
        for (const id of ids) {
          if (!seen.has(id)) {
            seen.add(id);
            supportedQsids.push(id);
          }
          if (id > cur) cur = id;
        }
        if (ids.length < 16) break;
      }

      for (const qsid of supportedQsids) {
        const gResp = await sendRawCommand(VialProtocol.qmkSettingsGet(qsid), 1000);
        if (gResp[0] === 0) {
          qmkSettings[qsid] = decodeQmkSettingInt(gResp.slice(1), qsidWidth(qsid));
        }
      }
    } catch {
      // QMK Settings optional
    }
  }

  // VialRGB
  let vialRgb: VialRgbInfo | null = null;
  if (keyboardId.vialRgbSupported || definition.lighting === 'vialrgb') {
    onProgress?.('Reading VialRGB');
    try {
      const infoResp = await sendViaCommand(VialProtocol.vialRgbGetInfo(), 1000);
      const version = (infoResp[2] ?? 0) | ((infoResp[3] ?? 0) << 8);
      const maxBrightness = infoResp[4] ?? 255;

      const supportedEffects = new Set<number>([0]);
      let maxEff = 0;
      while (maxEff < 0xffff) {
        const sResp = await sendViaCommand(VialProtocol.vialRgbGetSupported(maxEff), 1000);
        let found = false;
        for (let x = 2; x + 1 < sResp.length; x += 2) {
          const val = (sResp[x] ?? 0) | ((sResp[x + 1] ?? 0) << 8);
          if (val === 0xffff) {
            maxEff = 0xffff;
            break;
          }
          supportedEffects.add(val);
          if (val > maxEff) {
            maxEff = val;
            found = true;
          }
        }
        if (!found) break;
      }

      const modeResp = await sendViaCommand(VialProtocol.vialRgbGetMode(), 1000);
      const mode = (modeResp[2] ?? 0) | ((modeResp[3] ?? 0) << 8);
      const speed = modeResp[4] ?? 128;
      const hue = modeResp[5] ?? 0;
      const saturation = modeResp[6] ?? 255;
      const brightness = modeResp[7] ?? maxBrightness;

      vialRgb = {
        version,
        maxBrightness,
        supportedEffects: Array.from(supportedEffects).sort((a, b) => a - b),
        mode,
        speed,
        hue,
        saturation,
        brightness,
      };
    } catch {
      vialRgb = null;
    }
  }

  return {
    keyboardId,
    definition,
    unlockStatus,
    dynamicCounts,
    tapDances,
    combos,
    keyOverrides,
    altRepeatKeys,
    supportedQsids,
    qmkSettings,
    vialRgb,
  };
}

export async function writeVialTapDance(index: number, entry: VialTapDanceEntry): Promise<void> {
  await sendRawCommand(VialProtocol.setTapDance(index, entry));
}

export async function writeVialCombo(index: number, entry: VialComboEntry): Promise<void> {
  await sendRawCommand(VialProtocol.setCombo(index, entry));
}

export async function writeVialKeyOverride(index: number, entry: VialKeyOverrideEntry): Promise<void> {
  await sendRawCommand(VialProtocol.setKeyOverride(index, entry));
}

export async function writeVialAltRepeatKey(index: number, entry: VialAltRepeatKeyEntry): Promise<void> {
  await sendRawCommand(VialProtocol.setAltRepeatKey(index, entry));
}

export async function writeVialQmkSetting(qsid: number, value: number): Promise<void> {
  const bytes = encodeQmkSettingInt(value, qsidWidth(qsid));
  await sendRawCommand(VialProtocol.qmkSettingsSet(qsid, bytes));
}

export async function resetVialQmkSettings(): Promise<void> {
  await sendRawCommand(VialProtocol.qmkSettingsReset());
}

export async function writeVialRgbMode(
  mode: number,
  speed: number,
  hue: number,
  saturation: number,
  brightness: number,
): Promise<void> {
  await sendViaCommand(VialProtocol.vialRgbSetMode(mode, speed, hue, saturation, brightness));
}

export async function writeVialEncoder(layer: number, idx: number, direction: 0 | 1, keycode: number): Promise<void> {
  await sendRawCommand(VialProtocol.setEncoder(layer, idx, direction, keycode));
}

export async function startVialUnlock(): Promise<void> {
  await sendRawCommand(VialProtocol.unlockStart());
}

export async function pollVialUnlock() {
  const resp = await sendRawCommand(VialProtocol.unlockPoll());
  return VialProtocol.decodeUnlockPoll(resp);
}

export async function lockVialDevice(): Promise<void> {
  await sendRawCommand(VialProtocol.lock());
}
