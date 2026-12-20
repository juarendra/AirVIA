<script lang="ts">
  import { exportProfileBlob, parseProfile, type KeyboardProfile } from '../../store/profile';
  import {
    getKeymap,
    getDeviceName,
    getDefinition,
    getLayerCount,
    getEncoderCount,
    getEncoderMap,
    getLighting,
    getLayoutOptions,
    getMacroCount,
    getMacroBuffer,
    setKeycodeAt,
    setEncoderKeycode,
    setLayoutOptions,
  } from '../../store/app.svelte';
  import {
    getIsVial,
    getVialKeyboardId,
    getVialTapDances,
    getVialCombos,
    getVialKeyOverrides,
    getVialAltRepeatKeys,
    getVialQmkSettings,
    saveVialTapDance,
    saveVialCombo,
    saveVialKeyOverride,
    saveVialAltRepeatKey,
    saveVialQmkSetting,
  } from '../../store/vial.svelte';
  import type { VilBackup } from '../../core/vial-protocol';
  import { decodeMacroBuffer } from '../../core/macros';
  import { parseKeycodeExpression } from '../../core/keycodes';
  import { Protocol } from '../../core/protocol';
  import { sendViaCommand } from '../../ble/dispatch';
  import { toast } from '../shared/Toast.svelte';
  import ProfileApplier from './ProfileApplier.svelte';

  let pendingProfile = $state<KeyboardProfile | null>(null);
  let importingVil = $state(false);

  const deviceName = $derived(getDeviceName() || 'No device');
  const isVial = $derived(getIsVial());
  const def = $derived(getDefinition());

  function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExport() {
    const profile: KeyboardProfile = {
      version: 1,
      name: getDeviceName() || 'Backup',
      timestamp: Date.now(),
      keymap: getKeymap(),
      encoders: getEncoderCount() > 0 ? (getEncoderMap() || undefined) : undefined,
      lighting: getLighting() || undefined,
      layoutOptions: getLayoutOptions() ?? undefined,
    };
    downloadBlob(exportProfileBlob(profile), `airvia-${profile.name}-${profile.timestamp}.json`);
  }

  function handleExportVil() {
    if (!def) {
      toast('Load or connect a keyboard before exporting .vil', 'error');
      return;
    }
    const rows = def.matrix.rows;
    const cols = def.matrix.cols;
    const layers = getLayerCount();
    const km = getKeymap();
    const layout: number[][][] = [];
    for (let l = 0; l < layers; l++) {
      const layerRows: number[][] = [];
      for (let r = 0; r < rows; r++) {
        const rowArr: number[] = [];
        for (let c = 0; c < cols; c++) {
          rowArr.push(km[l * rows * cols + r * cols + c] ?? 0);
        }
        layerRows.push(rowArr);
      }
      layout.push(layerRows);
    }

    const encCount = getEncoderCount();
    const encMap = getEncoderMap();
    const encoder_layout: Array<Array<[number, number]>> = [];
    if (encCount > 0 && encMap) {
      for (let l = 0; l < layers; l++) {
        const lEnc: Array<[number, number]> = [];
        for (let e = 0; e < encCount; e++) {
          const base = l * encCount * 2 + e * 2;
          lEnc.push([encMap[base] ?? 0, encMap[base + 1] ?? 0]);
        }
        encoder_layout.push(lEnc);
      }
    }

    const mCount = getMacroCount() ?? 0;
    const mBuf = getMacroBuffer() ?? [];
    const macros = mCount > 0 ? decodeMacroBuffer(mBuf, mCount, isVial ? 'vial' : 'via-v2') : [];

    const vil: VilBackup = {
      version: 1,
      uid: getVialKeyboardId()?.uid,
      vial_protocol: getVialKeyboardId()?.protocolVersion ?? 6,
      via_protocol: 9,
      layout,
      encoder_layout,
      layout_options: getLayoutOptions() ?? -1,
      macro: macros.map((slot) =>
        slot.map((a) => (a.type === 'text' ? ['text', a.text] : a.type === 'delay' ? ['delay', a.ms] : [a.type, a.keycode])),
      ),
      tap_dance: getVialTapDances().map((td) => [td.onTap, td.onHold, td.onDoubleTap, td.onTapHold, td.tappingTerm]),
      combo: getVialCombos().map((cb) => [cb.input[0], cb.input[1], cb.input[2], cb.input[3], cb.output]),
      key_override: getVialKeyOverrides().map((ko) => ({
        trigger: ko.trigger,
        replacement: ko.replacement,
        layers: ko.layers,
        trigger_mods: ko.triggerMods,
        negative_mod_mask: ko.negativeModMask,
        suppressed_mods: ko.suppressedMods,
        options: ko.options,
      })),
      alt_repeat_key: getVialAltRepeatKeys().map((ar) => ({
        keycode: ar.keycode,
        alt_keycode: ar.altKeycode,
        allowed_mods: ar.allowedMods,
        options: ar.options,
      })),
      settings: Object.fromEntries(Object.entries(getVialQmkSettings()).map(([k, v]) => [String(k), v])),
    };

    const blob = new Blob([JSON.stringify(vil, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `${deviceName.replace(/\s+/g, '_')}.vil`);
    toast('Exported Vial .vil backup', 'success');
  }

  function resolveCode(val: number | string): number {
    if (typeof val === 'number') return val & 0xffff;
    return parseKeycodeExpression(val, def?.customKeycodes) ?? 0;
  }

  async function applyVilBackup(vil: VilBackup) {
    if (!def) {
      toast('Connect a keyboard first before importing .vil', 'error');
      return;
    }
    importingVil = true;
    try {
      const rows = def.matrix.rows;
      const cols = def.matrix.cols;
      for (let l = 0; l < vil.layout.length && l < getLayerCount(); l++) {
        for (let r = 0; r < vil.layout[l]!.length && r < rows; r++) {
          for (let c = 0; c < vil.layout[l]![r]!.length && c < cols; c++) {
            const code = resolveCode(vil.layout[l]![r]![c]!);
            await sendViaCommand(Protocol.setKeycode(l, r, c, code >> 8, code & 0xff));
            setKeycodeAt(l, r, c, code);
          }
        }
      }

      if (vil.layout_options !== undefined && vil.layout_options >= 0) {
        await sendViaCommand(Protocol.setLayoutOptions(vil.layout_options));
        setLayoutOptions(vil.layout_options);
      }

      if (isVial) {
        if (vil.tap_dance) {
          for (let i = 0; i < vil.tap_dance.length; i++) {
            const [onTap, onHold, onDoubleTap, onTapHold, tappingTerm] = vil.tap_dance[i]!;
            await saveVialTapDance(i, {
              onTap: resolveCode(onTap),
              onHold: resolveCode(onHold),
              onDoubleTap: resolveCode(onDoubleTap),
              onTapHold: resolveCode(onTapHold),
              tappingTerm: Number(tappingTerm) || 200,
            });
          }
        }
        if (vil.combo) {
          for (let i = 0; i < vil.combo.length; i++) {
            const [k0, k1, k2, k3, out] = vil.combo[i]!;
            await saveVialCombo(i, {
              input: [resolveCode(k0), resolveCode(k1), resolveCode(k2), resolveCode(k3)],
              output: resolveCode(out),
            });
          }
        }
        if (vil.key_override) {
          for (let i = 0; i < vil.key_override.length; i++) {
            const ko = vil.key_override[i]!;
            await saveVialKeyOverride(i, {
              trigger: resolveCode(ko.trigger),
              replacement: resolveCode(ko.replacement),
              layers: ko.layers,
              triggerMods: ko.trigger_mods,
              negativeModMask: ko.negative_mod_mask,
              suppressedMods: ko.suppressed_mods,
              options: ko.options,
            });
          }
        }
        if (vil.alt_repeat_key) {
          for (let i = 0; i < vil.alt_repeat_key.length; i++) {
            const ar = vil.alt_repeat_key[i]!;
            await saveVialAltRepeatKey(i, {
              keycode: resolveCode(ar.keycode),
              altKeycode: resolveCode(ar.alt_keycode),
              allowedMods: ar.allowed_mods,
              options: ar.options,
            });
          }
        }
        if (vil.settings) {
          for (const [k, v] of Object.entries(vil.settings)) {
            await saveVialQmkSetting(Number(k), Number(v));
          }
        }
      }
      if (vil.encoder_layout && getEncoderCount() > 0) {
        for (let l = 0; l < vil.encoder_layout.length; l++) {
          for (let e = 0; e < vil.encoder_layout[l]!.length; e++) {
            const [ccw, cw] = vil.encoder_layout[l]![e]!;
            setEncoderKeycode(l, e, false, resolveCode(ccw));
            setEncoderKeycode(l, e, true, resolveCode(cw));
          }
        }
      }
      toast('Vial .vil backup applied successfully', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to apply .vil backup', 'error');
    } finally {
      importingVil = false;
    }
  }

  function handleImport(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (Array.isArray(parsed.layout)) {
          void applyVilBackup(parsed as unknown as VilBackup);
        } else {
          pendingProfile = parseProfile(text);
        }
      } catch {
        toast('Failed to load profile or .vil file', 'error');
      }
    };
    reader.readAsText(file);
    input.value = '';
  }
</script>

<div class="flex flex-col h-full p-4 gap-6 overflow-y-auto max-w-2xl mx-auto">
  <section class="bg-surface-dark border border-surface-raised rounded-xl p-4 space-y-3">
    <h2 class="text-sm font-semibold text-text-muted">Current Backup</h2>
    <div class="flex items-center justify-between">
      <span class="text-text-primary font-medium">{deviceName}</span>
      {#if isVial}
        <span class="px-2 py-0.5 rounded bg-accent-violet/20 text-accent-violet text-[11px] font-mono">Vial .vil Ready</span>
      {/if}
    </div>
    <p class="text-xs text-text-dimmed">
      Export saves keymap, encoders, lighting, layout options — plus Tap Dance, Combos, Key Overrides, Alt Repeat, Macros, and QMK Settings in Vial <code>.vil</code> format.
    </p>
  </section>

  <section class="grid grid-cols-1 sm:grid-cols-3 gap-3">
    <button onclick={handleExport} class="px-4 py-3 bg-[#14171c] text-white text-sm font-medium rounded-lg hover:bg-[#262b34] transition-colors">
      Export AirVIA (.json)
    </button>
    <button onclick={handleExportVil} class="px-4 py-3 bg-[#e84b1a] text-white text-sm font-medium rounded-lg hover:bg-[#d14014] transition-colors">
      Export Vial (.vil)
    </button>
    <label>
      <span class="block px-4 py-3 bg-white border border-[#c7cfd9] text-[#14171c] text-sm font-medium rounded-lg text-center cursor-pointer hover:border-[#14171c] transition-colors">
        {importingVil ? 'Applying .vil...' : 'Import (.json / .vil)'}
      </span>
      <input type="file" accept=".json,.vil" onchange={handleImport} class="hidden" />
    </label>
  </section>

  <section class="bg-surface-dark border border-surface-raised rounded-xl p-4">
    <h3 class="text-sm font-semibold text-text-muted mb-2">Apply Stored Profile</h3>
    {#if !pendingProfile}
      <p class="text-sm text-text-dimmed">Import an AirVIA <code>.json</code> profile (diff-based preview) or Vial <code>.vil</code> full backup above.</p>
    {/if}
  </section>
</div>

{#if pendingProfile}
  <ProfileApplier profile={pendingProfile} onclose={() => (pendingProfile = null)} />
{/if}
