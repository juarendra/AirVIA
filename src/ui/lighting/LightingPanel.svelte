<script lang="ts">
  import {
    getDefinition,
    getLighting,
    getLightingChannel,
    setLightingBrightness,
    setLightingEffect,
    setLightingSpeed,
    setLightingHue,
    setLightingSaturation,
    markDirty,
  } from '../../store/app.svelte';
  import { getVialRgb, saveVialRgb } from '../../store/vial.svelte';
  import { VIALRGB_EFFECT_NAMES } from '../../core/vial-protocol';
  import type { ViaMenuControl, ViaMenuSection } from '../../core/v3-definition';
  import { Protocol } from '../../core/protocol';
  import { sendViaCommand } from '../../ble/dispatch';
  import { onDestroy } from 'svelte';
  import { toast } from '../shared/Toast.svelte';

  let timers: Record<string, ReturnType<typeof setTimeout>> = {};
  let customValues = $state<Record<string, number>>({});

  const def = $derived(getDefinition());
  const lighting = $derived(getLighting());
  const lightingChannel = $derived(getLightingChannel());
  const vialRgb = $derived(getVialRgb());
  const customMenus = $derived(def?.menus ?? []);

  // Flatten custom menu controls to read/write via VIA V3 `id_custom_get_value`/`id_custom_set_value`
  function collectControls(sections: ViaMenuSection[]): ViaMenuControl[] {
    const out: ViaMenuControl[] = [];
    for (const sec of sections) {
      for (const item of sec.content ?? []) {
        if ('type' in item) out.push(item as ViaMenuControl);
        else if ('content' in item) out.push(...collectControls([item as ViaMenuSection]));
      }
    }
    return out;
  }

  const allCustomControls = $derived(collectControls(customMenus));

  $effect(() => {
    if (allCustomControls.length === 0) return;
    for (const ctrl of allCustomControls) {
      const [key, ch, valId] = ctrl.content;
      if (customValues[key] !== undefined) continue;
      void sendViaCommand(Protocol.getCustomValue(ch, valId))
        .then((resp) => {
          customValues = { ...customValues, [key]: resp[3] ?? 0 };
        })
        .catch(() => { /* ignore unsupported custom value */ });
    }
  });

  async function updateCustomControl(ctrl: ViaMenuControl, nextVal: number) {
    const [key, ch, valId] = ctrl.content;
    customValues = { ...customValues, [key]: nextVal };
    try {
      await sendViaCommand(Protocol.setCustomValueBytes(ch, valId, nextVal & 0xff));
      await sendViaCommand(Protocol.saveCustomValue(ch));
      markDirty();
    } catch {
      toast(`Failed to update ${ctrl.label}`, 'error');
    }
  }

  async function syncLightValue(subId: number, v1: number, v2: number, commitLocalState: () => void, key: string) {
    if (timers[key]) clearTimeout(timers[key]);
    timers[key] = setTimeout(async () => {
      try {
        const ch = lightingChannel;
        if (ch === 0x08) {
          // AirVIA legacy protocol: channel 0x08, sub 0x01..0x05, value in byte 4 (0x00, v1)
          await sendViaCommand(Protocol.setCustomValue(0x08, subId, 0x00, v1));
        } else if (subId === 0x04) {
          // Standard QMK VIA v3 color: [0x07, ch, 0x04, hue, sat]
          await sendViaCommand(Protocol.setCustomValue(ch, 0x04, v1, v2));
        } else {
          // Standard QMK VIA v3 scalar: [0x07, ch, subId, v1]
          await sendViaCommand(Protocol.setCustomValue(ch, subId, v1, 0));
        }
        commitLocalState();
        markDirty();
      } catch (err) {
        console.error('Lighting sync failed', err);
      }
    }, 150);
  }

  function updateVialRgb(patch: Partial<{ mode: number; speed: number; hue: number; saturation: number; brightness: number }>) {
    if (!vialRgb) return;
    const next = {
      mode: patch.mode ?? vialRgb.mode,
      speed: patch.speed ?? vialRgb.speed,
      hue: patch.hue ?? vialRgb.hue,
      saturation: patch.saturation ?? vialRgb.saturation,
      brightness: patch.brightness ?? vialRgb.brightness,
    };
    if (timers['vialrgb']) clearTimeout(timers['vialrgb']);
    timers['vialrgb'] = setTimeout(async () => {
      try {
        await saveVialRgb(next);
      } catch {
        toast('Failed to update VialRGB', 'error');
      }
    }, 120);
  }

  onDestroy(() => {
    for (const key of Object.keys(timers)) clearTimeout(timers[key]);
  });

  const sliders = [
    { key: 'brightness', label: 'Brightness', min: 0, max: 255, get: () => lighting?.brightness ?? 0, set: (v: number) => syncLightValue(0x01, v, 0, () => setLightingBrightness(v), 'brightness') },
    { key: 'effect',     label: 'Effect',     min: 0, max: 42,  get: () => lighting?.effect ?? 0,     set: (v: number) => syncLightValue(0x02, v, 0, () => setLightingEffect(v), 'effect') },
    { key: 'speed',      label: 'Speed',      min: 0, max: 255, get: () => lighting?.speed ?? 0,      set: (v: number) => syncLightValue(0x03, v, 0, () => setLightingSpeed(v), 'speed') },
    { key: 'hue',        label: 'Hue',        min: 0, max: 255, get: () => lighting?.hue ?? 0,        set: (v: number) => syncLightValue(0x04, v, lighting?.saturation ?? 255, () => setLightingHue(v), 'hue') },
    { key: 'saturation', label: 'Saturation', min: 0, max: 255, get: () => lighting?.saturation ?? 0, set: (v: number) => syncLightValue(lightingChannel === 0x08 ? 0x05 : 0x04, lightingChannel === 0x08 ? v : (lighting?.hue ?? 0), v, () => setLightingSaturation(v), 'saturation') },
  ];

  const previewColor = $derived.by(() => {
    const h = vialRgb ? vialRgb.hue : (lighting?.hue ?? 0);
    const s = vialRgb ? vialRgb.saturation : (lighting?.saturation ?? 255);
    const b = vialRgb ? vialRgb.brightness : (lighting?.brightness ?? 180);
    const deg = Math.round((h / 255) * 360);
    const satPct = Math.round((s / 255) * 100);
    const lightPct = Math.round((b / 255) * 50);
    return `hsl(${deg}, ${satPct}%, ${lightPct}%)`;
  });
</script>

<div class="flex flex-col h-full p-4 gap-5 overflow-y-auto">
  {#if vialRgb}
    <div class="bg-surface-dark border border-surface-raised rounded-xl p-6 space-y-5 max-w-xl w-full mx-auto">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-sm font-semibold text-text-primary">VialRGB Lighting</h3>
          <p class="text-xs text-text-dimmed">Protocol v{vialRgb.version} &middot; {vialRgb.supportedEffects.length} supported effects</p>
        </div>
        <div class="w-8 h-8 rounded-full border border-white/20 shadow-inner" style="background: {previewColor}"></div>
      </div>

      <label class="block space-y-1.5">
        <span class="text-xs font-medium text-text-muted">Effect</span>
        <select
          value={vialRgb.mode}
          onchange={(e) => updateVialRgb({ mode: Number(e.currentTarget.value) })}
          class="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-surface-raised text-sm text-text-primary"
        >
          {#each vialRgb.supportedEffects as eff}
            <option value={eff}>{VIALRGB_EFFECT_NAMES[eff] ?? `Effect #${eff}`}</option>
          {/each}
        </select>
      </label>

      {#each [
        { key: 'brightness', label: 'Brightness', val: vialRgb.brightness, max: vialRgb.maxBrightness },
        { key: 'speed', label: 'Effect Speed', val: vialRgb.speed, max: 255 },
        { key: 'hue', label: 'Hue', val: vialRgb.hue, max: 255 },
        { key: 'saturation', label: 'Saturation', val: vialRgb.saturation, max: 255 },
      ] as row}
        <div class="space-y-1.5">
          <div class="flex justify-between text-xs">
            <span class="text-text-muted font-medium">{row.label}</span>
            <span class="text-text-dimmed font-mono tabular-nums">{row.val}</span>
          </div>
          <input
            type="range"
            min="0"
            max={row.max}
            value={row.val}
            oninput={(e) => updateVialRgb({ [row.key]: Number(e.currentTarget.value) })}
            class="w-full h-2 rounded-full appearance-none cursor-pointer bg-surface-raised accent-accent-cyan"
          />
        </div>
      {/each}
    </div>
  {:else if lighting !== null}
    <div class="bg-surface-dark border border-surface-raised rounded-xl p-6 space-y-5 max-w-xl w-full mx-auto">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-sm font-semibold text-text-primary">VIA Lighting Control</h3>
          <p class="text-xs text-text-dimmed">Channel 0x{lightingChannel.toString(16).padStart(2, '0').toUpperCase()}</p>
        </div>
        <div class="w-7 h-7 rounded-full border border-white/20" style="background: {previewColor}"></div>
      </div>

      {#each sliders as s}
        <div class="space-y-1.5">
          <div class="flex justify-between items-baseline">
            <label for="slider-{s.key}" class="text-sm font-medium text-text-muted">{s.label}</label>
            <span class="text-xs text-text-dimmed tabular-nums">{s.get()}</span>
          </div>
          <input
            id="slider-{s.key}"
            type="range"
            min={s.min}
            max={s.max}
            value={s.get()}
            oninput={(e) => s.set(Number(e.currentTarget.value))}
            class="w-full h-2 rounded-full appearance-none cursor-pointer bg-surface-raised accent-accent-cyan"
          />
        </div>
      {/each}
    </div>
  {:else if customMenus.length === 0}
    <div class="bg-surface-dark border border-surface-raised rounded-xl p-8 text-center text-text-dimmed text-sm italic max-w-xl w-full mx-auto">
      <p>Configuration is not supported or not loaded for this device</p>
    </div>
  {/if}

  <!-- VIA V3 Dynamic Custom Menus -->
  {#if allCustomControls.length > 0}
    <div class="bg-surface-dark border border-surface-raised rounded-xl p-6 space-y-4 max-w-xl w-full mx-auto">
      <h3 class="text-sm font-semibold text-text-primary">VIA V3 Custom Menus</h3>
      {#each allCustomControls as ctrl}
        {@const key = ctrl.content[0]}
        {@const val = customValues[key] ?? 0}
        <div class="flex items-center justify-between gap-4 p-3 rounded-lg bg-surface-elevated border border-surface-raised">
          <span class="text-sm text-text-primary">{ctrl.label}</span>
          {#if ctrl.type === 'toggle'}
            <input
              type="checkbox"
              checked={val !== 0}
              onchange={(e) => updateCustomControl(ctrl, e.currentTarget.checked ? 1 : 0)}
              class="accent-accent-cyan w-4 h-4 cursor-pointer"
            />
          {:else if ctrl.type === 'range' && Array.isArray(ctrl.options)}
            <div class="flex items-center gap-2 w-48">
              <input
                type="range"
                min={Number(ctrl.options[0] ?? 0)}
                max={Number(ctrl.options[1] ?? 255)}
                value={val}
                oninput={(e) => updateCustomControl(ctrl, Number(e.currentTarget.value))}
                class="flex-1 accent-accent-cyan"
              />
              <span class="text-xs font-mono text-text-dimmed w-8 text-right">{val}</span>
            </div>
          {:else if ctrl.type === 'dropdown' && Array.isArray(ctrl.options)}
            <select
              value={val}
              onchange={(e) => updateCustomControl(ctrl, Number(e.currentTarget.value))}
              class="px-2.5 py-1 rounded bg-surface-dark border border-surface-raised text-xs text-text-primary"
            >
              {#each ctrl.options as opt, oi}
                <option value={oi}>{Array.isArray(opt) ? opt[0] : String(opt)}</option>
              {/each}
            </select>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</div>
