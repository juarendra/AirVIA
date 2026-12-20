import { describe, it, expect, beforeEach } from 'vitest';
import { VialSimulatorTransport } from '../ble/simulator';
import { setTransport } from '../ble/dispatch';
import {
  probeVialDevice,
  fetchVialDefinition,
  syncVialState,
  writeVialTapDance,
  writeVialCombo,
  writeVialKeyOverride,
  writeVialAltRepeatKey,
  writeVialQmkSetting,
  writeVialRgbMode,
  startVialUnlock,
  pollVialUnlock,
  lockVialDevice,
} from '../device/vial';
import { Protocol, decodeMatrixState } from './protocol';
import { sendViaCommand } from '../ble/dispatch';
import { VIAL_KO_ENABLED, VIAL_AREP_ENABLED, decompressVialDefinition } from './vial-protocol';
import { parseV3Definition } from './v3-definition';

describe('Vial v6 Protocol End-to-End (against VialSimulatorTransport)', () => {
  let sim: VialSimulatorTransport;

  beforeEach(async () => {
    sim = new VialSimulatorTransport();
    await sim.connect();
    setTransport(sim);
  });

  it('probes keyboard ID, downloads self-describing KLE definition, and syncs all Vial features', async () => {
    const id = await probeVialDevice();
    expect(id).not.toBeNull();
    expect(id!.protocolVersion).toBe(6);
    expect(id!.vialRgbSupported).toBe(true);

    const def = await fetchVialDefinition();
    expect(def.name).toBe('AirVIA Demo Vial65');
    expect(def.format).toBe('vial');
    expect(def.encoders).toBe(1);
    expect(def.customKeycodes?.length).toBe(2);

    const snap = await syncVialState(id!, def);
    expect(snap.unlockStatus.unlocked).toBe(false);
    expect(snap.unlockStatus.keys.length).toBe(2);
    expect(snap.dynamicCounts.tapDance).toBe(4);
    expect(snap.dynamicCounts.combo).toBe(4);
    expect(snap.dynamicCounts.keyOverride).toBe(4);
    expect(snap.dynamicCounts.altRepeatKey).toBe(4);
    expect(snap.dynamicCounts.capsWordSupported).toBe(true);
    expect(snap.qmkSettings[7]).toBe(200); // Tapping term
    expect(snap.vialRgb?.mode).toBe(13);
  });

  it('completes Vial security unlock and re-lock flow', async () => {
    await startVialUnlock();
    let unlocked = false;
    for (let i = 0; i < 6; i++) {
      const poll = await pollVialUnlock();
      if (poll.unlocked) {
        unlocked = true;
        break;
      }
    }
    expect(unlocked).toBe(true);

    await lockVialDevice();
    const id = await probeVialDevice();
    const def = await fetchVialDefinition();
    const snap = await syncVialState(id!, def);
    expect(snap.unlockStatus.unlocked).toBe(false);
  });

  it('persists Tap Dance, Combos, Key Overrides, Alt Repeat, QMK Settings, and VialRGB edits', async () => {
    await writeVialTapDance(2, { onTap: 0x0004, onHold: 0x00e0, onDoubleTap: 0x0005, onTapHold: 0, tappingTerm: 175 });
    await writeVialCombo(2, { input: [0x0004, 0x0005, 0, 0], output: 0x0028 });
    await writeVialKeyOverride(1, {
      trigger: 0x0029,
      replacement: 0x0035,
      layers: 0x0001,
      triggerMods: 0x02,
      negativeModMask: 0,
      suppressedMods: 0x02,
      options: VIAL_KO_ENABLED,
    });
    await writeVialAltRepeatKey(1, {
      keycode: 0x0004,
      altKeycode: 0x0005,
      allowedMods: 0x02,
      options: VIAL_AREP_ENABLED,
    });
    await writeVialQmkSetting(7, 165);
    await writeVialRgbMode(6, 200, 90, 240, 180);

    const id = await probeVialDevice();
    const def = await fetchVialDefinition();
    const snap = await syncVialState(id!, def);

    expect(snap.tapDances[2]).toEqual({ onTap: 0x0004, onHold: 0x00e0, onDoubleTap: 0x0005, onTapHold: 0, tappingTerm: 175 });
    expect(snap.combos[2]).toEqual({ input: [0x0004, 0x0005, 0, 0], output: 0x0028 });
    expect(snap.keyOverrides[1]?.replacement).toBe(0x0035);
    expect(snap.altRepeatKeys[1]?.altKeycode).toBe(0x0005);
    expect(snap.qmkSettings[7]).toBe(165);
    expect(snap.vialRgb?.mode).toBe(6);
    expect(snap.vialRgb?.hue).toBe(90);
  });

  it('decodes hardware switch matrix state for Matrix Tester', async () => {
    sim.setMatrixKeyPressed(1, 3, true);
    sim.setMatrixKeyPressed(3, 10, true);
    const resp = await sendViaCommand(Protocol.getMatrixState(0));
    const grid = decodeMatrixState(resp, 4, 12);
    expect(grid[1]![3]).toBe(true);
    expect(grid[3]![10]).toBe(true);
    expect(grid[0]![0]).toBe(false);
  });

  it('decompresses real XZ-compressed Vial firmware definitions (vial_generate_definition.py format)', async () => {
    const xzBytes = new Uint8Array([
      253, 55, 122, 88, 90, 0, 0, 4, 230, 214, 180, 70, 2, 0, 33, 1, 22, 0, 0, 0,
      116, 47, 229, 163, 224, 0, 77, 0, 75, 93, 0, 61, 136, 137, 198, 84, 54, 195,
      23, 79, 228, 233, 19, 55, 115, 194, 221, 224, 208, 246, 106, 238, 54, 233,
      190, 157, 230, 74, 223, 56, 177, 10, 134, 48, 40, 89, 193, 180, 254, 132,
      69, 152, 147, 223, 74, 127, 62, 112, 105, 17, 171, 63, 207, 15, 110, 40,
      199, 206, 30, 135, 156, 177, 141, 237, 187, 126, 183, 166, 233, 0, 138, 112,
      115, 26, 74, 87, 0, 0, 254, 180, 253, 102, 70, 34, 103, 138, 0, 1, 103, 78,
      220, 36, 94, 155, 31, 182, 243, 125, 1, 0, 0, 0, 0, 4, 89, 90,
    ]);
    const json = await decompressVialDefinition(xzBytes);
    const def = parseV3Definition(json);
    expect(def.name).toBe('XZBoard');
    expect(def.matrix).toEqual({ rows: 1, cols: 1 });
    expect(def.layouts.keymap.length).toBe(1);
  });
});
