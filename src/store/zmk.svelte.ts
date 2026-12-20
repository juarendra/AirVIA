import { ZmkStudioClient } from '../device/zmk';
import { ZmkGattTransport } from '../ble/zmk-gatt';
import { ZmkSerialTransport } from '../serial/zmk-serial';
import { ZmkSimulatorTransport } from '../device/zmk-simulator';
import {
  ZmkLockState,
  type ZmkDeviceInfo,
  type ZmkPhysicalLayouts,
  type ZmkKeymap,
  type ZmkBehaviorDetails,
  type ZmkBehaviorBinding,
} from '../core/zmk-protobuf';

export type ZmkConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

let client = $state<ZmkStudioClient | null>(null);
let simulator = $state<ZmkSimulatorTransport | null>(null);
let connectionState = $state<ZmkConnectionState>('disconnected');
let transportKind = $state<'ble' | 'serial' | 'simulator' | null>(null);
let deviceInfo = $state<ZmkDeviceInfo | null>(null);
let lockState = $state<ZmkLockState>(ZmkLockState.Locked);
let physicalLayouts = $state<ZmkPhysicalLayouts | null>(null);
let keymap = $state<ZmkKeymap | null>(null);
let behaviors = $state<ZmkBehaviorDetails[]>([]);
let activeLayerIndex = $state(0);
let selectedKeyPosition = $state<number | null>(null);
let unsavedChanges = $state(false);
let busy = $state(false);
let error = $state('');
let message = $state('');

export function getZmkConnectionState(): ZmkConnectionState { return connectionState; }
export function getZmkTransportKind(): 'ble' | 'serial' | 'simulator' | null { return transportKind; }
export function getZmkDeviceInfo(): ZmkDeviceInfo | null { return deviceInfo; }
export function getZmkLockState(): ZmkLockState { return lockState; }
export function getZmkPhysicalLayouts(): ZmkPhysicalLayouts | null { return physicalLayouts; }
export function getZmkKeymap(): ZmkKeymap | null { return keymap; }
export function getZmkBehaviors(): ZmkBehaviorDetails[] { return behaviors; }
export function getZmkActiveLayerIndex(): number { return activeLayerIndex; }
export function setZmkActiveLayerIndex(idx: number) { activeLayerIndex = idx; }
export function getZmkSelectedKeyPosition(): number | null { return selectedKeyPosition; }
export function setZmkSelectedKeyPosition(pos: number | null) { selectedKeyPosition = pos; }
export function getZmkUnsavedChanges(): boolean { return unsavedChanges; }
export function getZmkBusy(): boolean { return busy; }
export function getZmkError(): string { return error; }
export function getZmkMessage(): string { return message; }
export function getZmkIsSimulator(): boolean { return simulator !== null; }

function clearState() {
  client = null;
  simulator = null;
  connectionState = 'disconnected';
  transportKind = null;
  deviceInfo = null;
  lockState = ZmkLockState.Locked;
  physicalLayouts = null;
  keymap = null;
  behaviors = [];
  activeLayerIndex = 0;
  selectedKeyPosition = null;
  unsavedChanges = false;
  busy = false;
  error = '';
  message = '';
}

async function syncUnlockedSubsystems(activeClient: ZmkStudioClient): Promise<void> {
  const [layouts, km, behaviorIds, hasUnsaved] = await Promise.all([
    activeClient.getPhysicalLayouts(),
    activeClient.getKeymap(),
    activeClient.listAllBehaviors(),
    activeClient.checkUnsavedChanges(),
  ]);

  const details: ZmkBehaviorDetails[] = [];
  for (const id of behaviorIds) {
    try {
      details.push(await activeClient.getBehaviorDetails(id));
    } catch {
      // Skip individual behavior errors gracefully
    }
  }

  physicalLayouts = layouts;
  keymap = km;
  behaviors = details;
  unsavedChanges = hasUnsaved;
  if (activeLayerIndex >= km.layers.length) activeLayerIndex = 0;
}

async function attachClient(newClient: ZmkStudioClient, sim: ZmkSimulatorTransport | null): Promise<void> {
  client = newClient;
  simulator = sim;
  transportKind = newClient.transport.transportKind;
  connectionState = 'connected';
  error = '';

  newClient.onDisconnect = () => {
    clearState();
  };

  newClient.onNotification = (notif) => {
    if (notif.core?.lockStateChanged !== undefined) {
      lockState = notif.core.lockStateChanged;
      if (lockState === ZmkLockState.Unlocked && client) {
        message = 'ZMK Studio unlocked — loading keymap & behaviors...';
        void syncUnlockedSubsystems(client)
          .then(() => { message = 'ZMK Studio ready'; })
          .catch((e) => { error = e instanceof Error ? e.message : 'Sync failed'; });
      }
    }
    if (notif.keymap?.unsavedChangesStatusChanged !== undefined) {
      unsavedChanges = notif.keymap.unsavedChangesStatusChanged;
    }
  };

  busy = true;
  try {
    deviceInfo = await newClient.getDeviceInfo();
    lockState = await newClient.getLockState();
    if (lockState === ZmkLockState.Unlocked) {
      await syncUnlockedSubsystems(newClient);
      message = `Connected to ${deviceInfo.name}`;
    } else {
      message = `Connected to ${deviceInfo.name} — unlock keyboard to edit`;
    }
  } catch (e) {
    error = e instanceof Error ? e.message : 'Failed to synchronize ZMK device';
    connectionState = 'error';
  } finally {
    busy = false;
  }
}

export async function connectZmkBle(): Promise<void> {
  await disconnectZmk();
  connectionState = 'connecting';
  error = '';
  try {
    const t = new ZmkGattTransport();
    await t.connect();
    await attachClient(new ZmkStudioClient(t), null);
  } catch (e) {
    connectionState = 'error';
    error = e instanceof Error ? e.message : 'ZMK BLE connection failed';
    throw e;
  }
}

export async function connectZmkSerial(): Promise<void> {
  await disconnectZmk();
  connectionState = 'connecting';
  error = '';
  try {
    const t = new ZmkSerialTransport();
    await t.connect();
    await attachClient(new ZmkStudioClient(t), null);
  } catch (e) {
    connectionState = 'error';
    error = e instanceof Error ? e.message : 'ZMK USB Serial connection failed';
    throw e;
  }
}

export async function connectZmkSimulator(startUnlocked = false): Promise<void> {
  await disconnectZmk();
  connectionState = 'connecting';
  error = '';
  const sim = new ZmkSimulatorTransport({ startUnlocked });
  await attachClient(new ZmkStudioClient(sim), sim);
}

export function triggerZmkSimulatorUnlock(): void {
  simulator?.simulatePhysicalUnlock();
}

export async function disconnectZmk(): Promise<void> {
  const prev = client;
  clearState();
  if (prev) {
    try { await prev.disconnect(); } catch { /* ignore */ }
  }
}

export async function zmkSetBinding(layerId: number, keyPosition: number, binding: ZmkBehaviorBinding): Promise<void> {
  if (!client || !keymap) return;
  busy = true;
  error = '';
  try {
    await client.setLayerBinding(layerId, keyPosition, binding);
    keymap = {
      ...keymap,
      layers: keymap.layers.map((l) =>
        l.id === layerId
          ? { ...l, bindings: l.bindings.map((b, i) => (i === keyPosition ? { ...binding } : b)) }
          : l,
      ),
    };
    unsavedChanges = true;
  } catch (e) {
    error = e instanceof Error ? e.message : 'Failed to update ZMK binding';
  } finally {
    busy = false;
  }
}

export async function zmkSwitchPhysicalLayout(index: number): Promise<void> {
  if (!client || !physicalLayouts) return;
  busy = true;
  error = '';
  try {
    const nextKm = await client.setActivePhysicalLayout(index);
    physicalLayouts = { ...physicalLayouts, activeLayoutIndex: index };
    keymap = nextKm;
    unsavedChanges = true;
    message = `Switched layout to ${physicalLayouts.layouts[index]?.name ?? index}`;
  } catch (e) {
    error = e instanceof Error ? e.message : 'Failed to switch physical layout';
  } finally {
    busy = false;
  }
}

export async function zmkAddLayer(): Promise<void> {
  if (!client || !keymap) return;
  busy = true;
  error = '';
  try {
    const added = await client.addLayer();
    keymap = { ...keymap, layers: [...keymap.layers, added.layer] };
    activeLayerIndex = added.index;
    unsavedChanges = true;
    message = `Added layer "${added.layer.name}"`;
  } catch (e) {
    error = e instanceof Error ? e.message : 'Failed to add layer';
  } finally {
    busy = false;
  }
}

export async function zmkRemoveLayer(index: number): Promise<void> {
  if (!client || !keymap) return;
  busy = true;
  error = '';
  try {
    await client.removeLayer(index);
    const next = keymap.layers.filter((_, i) => i !== index);
    keymap = { ...keymap, layers: next };
    activeLayerIndex = Math.max(0, Math.min(activeLayerIndex, next.length - 1));
    unsavedChanges = true;
    message = 'Layer removed';
  } catch (e) {
    error = e instanceof Error ? e.message : 'Failed to remove layer';
  } finally {
    busy = false;
  }
}

export async function zmkMoveLayer(startIndex: number, destIndex: number): Promise<void> {
  if (!client || !keymap) return;
  busy = true;
  error = '';
  try {
    const nextKm = await client.moveLayer(startIndex, destIndex);
    keymap = nextKm;
    activeLayerIndex = destIndex;
    unsavedChanges = true;
  } catch (e) {
    error = e instanceof Error ? e.message : 'Failed to reorder layer';
  } finally {
    busy = false;
  }
}

export async function zmkRenameLayer(layerId: number, name: string): Promise<void> {
  if (!client || !keymap) return;
  busy = true;
  error = '';
  try {
    await client.setLayerProps(layerId, name);
    keymap = {
      ...keymap,
      layers: keymap.layers.map((l) => (l.id === layerId ? { ...l, name } : l)),
    };
    unsavedChanges = true;
  } catch (e) {
    error = e instanceof Error ? e.message : 'Failed to rename layer';
  } finally {
    busy = false;
  }
}

export async function zmkSaveChanges(): Promise<void> {
  if (!client) return;
  busy = true;
  error = '';
  try {
    await client.saveChanges();
    unsavedChanges = false;
    message = 'Saved changes to ZMK flash';
  } catch (e) {
    error = e instanceof Error ? e.message : 'Save failed';
  } finally {
    busy = false;
  }
}

export async function zmkDiscardChanges(): Promise<void> {
  if (!client) return;
  busy = true;
  error = '';
  try {
    await client.discardChanges();
    keymap = await client.getKeymap();
    unsavedChanges = false;
    message = 'Discarded unsaved changes';
  } catch (e) {
    error = e instanceof Error ? e.message : 'Discard failed';
  } finally {
    busy = false;
  }
}

export async function zmkLockDevice(): Promise<void> {
  if (!client) return;
  try {
    await client.lock();
    lockState = ZmkLockState.Locked;
    message = 'Keyboard locked';
  } catch (e) {
    error = e instanceof Error ? e.message : 'Lock failed';
  }
}

export async function zmkResetSettings(): Promise<void> {
  if (!client) return;
  busy = true;
  error = '';
  try {
    await client.resetSettings();
    keymap = await client.getKeymap();
    unsavedChanges = false;
    message = 'Settings reset to firmware defaults';
  } catch (e) {
    error = e instanceof Error ? e.message : 'Reset failed';
  } finally {
    busy = false;
  }
}
