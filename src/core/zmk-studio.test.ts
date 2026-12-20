import { describe, it, expect } from 'vitest';
import { encodeZmkFrame, ZmkFrameDecoder, ZMK_FRAMING_SOF, ZMK_FRAMING_ESC, ZMK_FRAMING_EOF } from './zmk-framing';
import { ZmkLockState, ZmkErrorCondition } from './zmk-protobuf';
import { formatZmkHidUsage, zmkHidUsage, HID_PAGE_KEYBOARD } from './zmk-hid';
import { ZmkStudioClient, ZmkRpcError } from '../device/zmk';
import { ZmkSimulatorTransport } from '../device/zmk-simulator';

describe('ZMK Studio Framing, Proto3 Wire Codec & RPC Client', () => {
  it('escapes and decodes special framing bytes across fragmented BLE chunks', () => {
    const payload = new Uint8Array([0x01, ZMK_FRAMING_SOF, 0x02, ZMK_FRAMING_ESC, 0x03, ZMK_FRAMING_EOF, 0xff]);
    const framed = encodeZmkFrame(payload);
    expect(framed[0]).toBe(ZMK_FRAMING_SOF);
    expect(framed[framed.length - 1]).toBe(ZMK_FRAMING_EOF);

    const decoder = new ZmkFrameDecoder();
    const out: Uint8Array[] = [];
    // Feed 2 bytes at a time like BLE MTU fragmentation
    for (let i = 0; i < framed.length; i += 2) {
      out.push(...decoder.push(framed.subarray(i, i + 2)));
    }
    expect(out.length).toBe(1);
    expect(Array.from(out[0]!)).toEqual(Array.from(payload));
  });

  it('formats ZMK 32-bit HID usages with modifiers', () => {
    expect(formatZmkHidUsage(zmkHidUsage(HID_PAGE_KEYBOARD, 0x04))).toBe('A');
    expect(formatZmkHidUsage(zmkHidUsage(HID_PAGE_KEYBOARD, 0x06, 0x01))).toBe('LC(C)');
  });

  it('enforces Studio Lock security and unlocks via real-time notification', async () => {
    const sim = new ZmkSimulatorTransport({ startUnlocked: false });
    const client = new ZmkStudioClient(sim);

    const info = await client.getDeviceInfo();
    expect(info.name).toBe('AirVIA Demo ZMK Corne');
    expect(await client.getLockState()).toBe(ZmkLockState.Locked);

    // Locked keyboard must reject keymap access with UnlockRequired
    await expect(client.getKeymap()).rejects.toThrow(ZmkRpcError);
    try {
      await client.getKeymap();
    } catch (e) {
      expect((e as ZmkRpcError).condition).toBe(ZmkErrorCondition.UnlockRequired);
    }

    // Listen for unlock notification
    let notifState: ZmkLockState | undefined;
    client.onNotification = (n) => {
      if (n.core?.lockStateChanged !== undefined) notifState = n.core.lockStateChanged;
    };

    sim.simulatePhysicalUnlock();
    await new Promise((r) => setTimeout(r, 10));
    expect(notifState).toBe(ZmkLockState.Unlocked);
    expect(await client.getLockState()).toBe(ZmkLockState.Unlocked);
  });

  it('supports physical layout switch, behavior details, binding edits, layer CRUD, and Save/Discard', async () => {
    const sim = new ZmkSimulatorTransport({ startUnlocked: true });
    const client = new ZmkStudioClient(sim);

    const layouts = await client.getPhysicalLayouts();
    expect(layouts.layouts.length).toBe(2);
    expect(layouts.layouts[0]!.keys.length).toBe(42);

    const behaviorIds = await client.listAllBehaviors();
    expect(behaviorIds.length).toBeGreaterThanOrEqual(10);
    const kpDetails = await client.getBehaviorDetails(1);
    expect(kpDetails.displayName).toContain('&kp');

    // Edit binding
    const newBinding = { behaviorId: 1, param1: zmkHidUsage(HID_PAGE_KEYBOARD, 0x1d), param2: 0 };
    await client.setLayerBinding(0, 0, newBinding);
    expect(await client.checkUnsavedChanges()).toBe(true);

    // Discard reverts edit
    await client.discardChanges();
    expect(await client.checkUnsavedChanges()).toBe(false);
    const afterDiscard = await client.getKeymap();
    expect(afterDiscard.layers[0]!.bindings[0]!.param1).not.toBe(newBinding.param1);

    // Edit + Save persists
    await client.setLayerBinding(0, 0, newBinding);
    await client.saveChanges();
    expect(await client.checkUnsavedChanges()).toBe(false);

    // Layer CRUD: Add -> Rename -> Move -> Remove
    const added = await client.addLayer();
    expect(added.layer.id).toBe(3);
    await client.setLayerProps(added.layer.id, 'Gaming');
    const moved = await client.moveLayer(3, 1);
    expect(moved.layers[1]!.name).toBe('Gaming');
    await client.removeLayer(1);
    const finalKm = await client.getKeymap();
    expect(finalKm.layers.length).toBe(3);

    // Switch physical layout
    await client.setActivePhysicalLayout(1);
    const updatedLayouts = await client.getPhysicalLayouts();
    expect(updatedLayouts.activeLayoutIndex).toBe(1);
  });
});
