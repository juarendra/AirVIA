import type {
  VialKeyboardId,
  VialUnlockStatus,
  VialDynamicCounts,
  VialTapDanceEntry,
  VialComboEntry,
  VialKeyOverrideEntry,
  VialAltRepeatKeyEntry,
  VialRgbInfo,
} from '../core/vial-protocol';
import type { VialSnapshot } from '../device/vial';
import {
  writeVialTapDance,
  writeVialCombo,
  writeVialKeyOverride,
  writeVialAltRepeatKey,
  writeVialQmkSetting,
  resetVialQmkSettings,
  writeVialRgbMode,
  lockVialDevice,
  startVialUnlock,
  pollVialUnlock,
} from '../device/vial';

let isVial = $state(false);
let keyboardId = $state<VialKeyboardId | null>(null);
let unlockStatus = $state<VialUnlockStatus | null>(null);
let unlockModalOpen = $state(false);
let unlockCounter = $state(0);
let dynamicCounts = $state<VialDynamicCounts>({
  tapDance: 0,
  combo: 0,
  keyOverride: 0,
  altRepeatKey: 0,
  capsWordSupported: false,
  layerLockSupported: false,
});
let tapDances = $state<VialTapDanceEntry[]>([]);
let combos = $state<VialComboEntry[]>([]);
let keyOverrides = $state<VialKeyOverrideEntry[]>([]);
let altRepeatKeys = $state<VialAltRepeatKeyEntry[]>([]);
let supportedQsids = $state<number[]>([]);
let qmkSettings = $state<Record<number, number>>({});
let vialRgb = $state<VialRgbInfo | null>(null);

export function getIsVial(): boolean { return isVial; }
export function getVialKeyboardId(): VialKeyboardId | null { return keyboardId; }
export function getVialUnlockStatus(): VialUnlockStatus | null { return unlockStatus; }
export function getVialUnlockModalOpen(): boolean { return unlockModalOpen; }
export function setVialUnlockModalOpen(open: boolean) { unlockModalOpen = open; }
export function getVialUnlockCounter(): number { return unlockCounter; }
export function getVialDynamicCounts(): VialDynamicCounts { return dynamicCounts; }
export function getVialTapDances(): VialTapDanceEntry[] { return tapDances; }
export function getVialCombos(): VialComboEntry[] { return combos; }
export function getVialKeyOverrides(): VialKeyOverrideEntry[] { return keyOverrides; }
export function getVialAltRepeatKeys(): VialAltRepeatKeyEntry[] { return altRepeatKeys; }
export function getVialSupportedQsids(): number[] { return supportedQsids; }
export function getVialQmkSettings(): Record<number, number> { return qmkSettings; }
export function getVialRgb(): VialRgbInfo | null { return vialRgb; }

export function applyVialSnapshot(snapshot: VialSnapshot) {
  isVial = true;
  keyboardId = snapshot.keyboardId;
  unlockStatus = snapshot.unlockStatus;
  dynamicCounts = snapshot.dynamicCounts;
  tapDances = snapshot.tapDances.map((e) => ({ ...e }));
  combos = snapshot.combos.map((e) => ({ input: [...e.input] as [number, number, number, number], output: e.output }));
  keyOverrides = snapshot.keyOverrides.map((e) => ({ ...e }));
  altRepeatKeys = snapshot.altRepeatKeys.map((e) => ({ ...e }));
  supportedQsids = [...snapshot.supportedQsids];
  qmkSettings = { ...snapshot.qmkSettings };
  vialRgb = snapshot.vialRgb ? { ...snapshot.vialRgb, supportedEffects: [...snapshot.vialRgb.supportedEffects] } : null;
}

export function resetVialState() {
  isVial = false;
  keyboardId = null;
  unlockStatus = null;
  unlockModalOpen = false;
  unlockCounter = 0;
  dynamicCounts = {
    tapDance: 0,
    combo: 0,
    keyOverride: 0,
    altRepeatKey: 0,
    capsWordSupported: false,
    layerLockSupported: false,
  };
  tapDances = [];
  combos = [];
  keyOverrides = [];
  altRepeatKeys = [];
  supportedQsids = [];
  qmkSettings = {};
  vialRgb = null;
}

export async function saveVialTapDance(index: number, entry: VialTapDanceEntry): Promise<void> {
  await writeVialTapDance(index, entry);
  tapDances = tapDances.map((item, i) => (i === index ? { ...entry } : item));
}

export async function saveVialCombo(index: number, entry: VialComboEntry): Promise<void> {
  await writeVialCombo(index, entry);
  combos = combos.map((item, i) =>
    i === index ? { input: [...entry.input] as [number, number, number, number], output: entry.output } : item,
  );
}

export async function saveVialKeyOverride(index: number, entry: VialKeyOverrideEntry): Promise<void> {
  await writeVialKeyOverride(index, entry);
  keyOverrides = keyOverrides.map((item, i) => (i === index ? { ...entry } : item));
}

export async function saveVialAltRepeatKey(index: number, entry: VialAltRepeatKeyEntry): Promise<void> {
  await writeVialAltRepeatKey(index, entry);
  altRepeatKeys = altRepeatKeys.map((item, i) => (i === index ? { ...entry } : item));
}

export async function saveVialQmkSetting(qsid: number, value: number): Promise<void> {
  await writeVialQmkSetting(qsid, value);
  qmkSettings = { ...qmkSettings, [qsid]: value };
}

export async function resetAllVialQmkSettings(): Promise<void> {
  await resetVialQmkSettings();
}

export async function saveVialRgb(next: {
  mode: number;
  speed: number;
  hue: number;
  saturation: number;
  brightness: number;
}): Promise<void> {
  await writeVialRgbMode(next.mode, next.speed, next.hue, next.saturation, next.brightness);
  if (vialRgb) {
    vialRgb = { ...vialRgb, ...next };
  }
}

export async function beginVialUnlockFlow(): Promise<void> {
  await startVialUnlock();
  unlockModalOpen = true;
  if (unlockStatus) {
    unlockStatus = { ...unlockStatus, inProgress: true };
  }
}

export async function pollVialUnlockOnce(): Promise<boolean> {
  const res = await pollVialUnlock();
  unlockCounter = res.counter;
  if (unlockStatus) {
    unlockStatus = { ...unlockStatus, unlocked: res.unlocked, inProgress: res.inProgress };
  }
  if (res.unlocked) {
    unlockModalOpen = false;
  }
  return res.unlocked;
}

export async function lockVial(): Promise<void> {
  await lockVialDevice();
  if (unlockStatus) {
    unlockStatus = { ...unlockStatus, unlocked: false, inProgress: false };
  }
}
