<script lang="ts">
  import {
    getZmkConnectionState,
    getZmkTransportKind,
    getZmkDeviceInfo,
    getZmkLockState,
    getZmkPhysicalLayouts,
    getZmkKeymap,
    getZmkBehaviors,
    getZmkActiveLayerIndex,
    setZmkActiveLayerIndex,
    setZmkSelectedKeyPosition,
    getZmkUnsavedChanges,
    getZmkBusy,
    getZmkError,
    getZmkMessage,
    getZmkIsSimulator,
    connectZmkBle,
    connectZmkSerial,
    connectZmkSimulator,
    triggerZmkSimulatorUnlock,
    disconnectZmk,
    zmkSwitchPhysicalLayout,
    zmkAddLayer,
    zmkRemoveLayer,
    zmkMoveLayer,
    zmkRenameLayer,
    zmkSaveChanges,
    zmkDiscardChanges,
    zmkLockDevice,
    zmkResetSettings,
  } from '../../store/zmk.svelte';
  import { ZmkLockState, type ZmkBehaviorBinding } from '../../core/zmk-protobuf';
  import { formatZmkHidUsage } from '../../core/zmk-hid';
  import ZmkBehaviorPicker from './ZmkBehaviorPicker.svelte';

  let { onBeforeConnect }: { onBeforeConnect?: () => Promise<void> } = $props();

  async function startZmkBle() {
    await onBeforeConnect?.();
    await connectZmkBle().catch(() => {});
  }

  async function startZmkSerial() {
    await onBeforeConnect?.();
    await connectZmkSerial().catch(() => {});
  }

  async function startZmkDemo() {
    await onBeforeConnect?.();
    await connectZmkSimulator(false);
  }

  const connState = $derived(getZmkConnectionState());
  const transportKind = $derived(getZmkTransportKind());
  const info = $derived(getZmkDeviceInfo());
  const lockState = $derived(getZmkLockState());
  const layouts = $derived(getZmkPhysicalLayouts());
  const keymap = $derived(getZmkKeymap());
  const behaviors = $derived(getZmkBehaviors());
  const activeLayerIdx = $derived(getZmkActiveLayerIndex());
  const unsaved = $derived(getZmkUnsavedChanges());
  const busy = $derived(getZmkBusy());
  const error = $derived(getZmkError());
  const message = $derived(getZmkMessage());
  const isSim = $derived(getZmkIsSimulator());

  const activeLayout = $derived(layouts?.layouts[layouts.activeLayoutIndex] ?? null);
  const activeLayer = $derived(keymap?.layers[activeLayerIdx] ?? null);

  let renamingLayerId = $state<number | null>(null);
  let renameDraft = $state('');

  const CELL = 44;

  const containerStyle = $derived.by(() => {
    if (!activeLayout || activeLayout.keys.length === 0) return '';
    let maxX = 0;
    let maxY = 0;
    for (const k of activeLayout.keys) {
      const x0 = k.x / 100;
      const y0 = k.y / 100;
      const w = k.width / 100;
      const h = k.height / 100;
      if (k.r === 0) {
        maxX = Math.max(maxX, x0 + w);
        maxY = Math.max(maxY, y0 + h);
      } else {
        const rad = ((k.r / 100) * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const ox = k.rx / 100;
        const oy = k.ry / 100;
        for (const [cx, cy] of [
          [x0, y0],
          [x0 + w, y0],
          [x0, y0 + h],
          [x0 + w, y0 + h],
        ]) {
          const rxp = ox + (cx! - ox) * cos - (cy! - oy) * sin;
          const ryp = oy + (cx! - ox) * sin + (cy! - oy) * cos;
          maxX = Math.max(maxX, rxp);
          maxY = Math.max(maxY, ryp);
        }
      }
    }
    return `width: ${Math.ceil(maxX * CELL + 4)}px; height: ${Math.ceil(maxY * CELL + 8)}px; position: relative;`;
  });

  function formatBinding(b: ZmkBehaviorBinding | undefined): { top: string; main: string; role: 'alpha' | 'mod' | 'accent' | 'empty' } {
    if (!b) return { top: '', main: '—', role: 'empty' };
    const det = behaviors.find((x) => x.id === b.behaviorId);
    const shortBeh = det?.displayName.match(/\(([^)]+)\)/)?.[1] ?? det?.displayName ?? `#${b.behaviorId}`;

    if (shortBeh === '&kp') {
      const label = formatZmkHidUsage(b.param1);
      const compact = label === 'Space' ? 'Spc' : label === 'Enter' ? 'Ent' : label;
      if (label === 'Esc') return { top: '', main: 'Esc', role: 'accent' };
      const isMod = ['LCtl', 'LSft', 'LAlt', 'LGui', 'RCtl', 'RSft', 'RAlt', 'RGui', 'Tab', 'Bksp', 'Enter', 'Caps'].includes(label);
      return { top: '', main: compact, role: isMod ? 'mod' : 'alpha' };
    }
    if (shortBeh === '&trans') return { top: '', main: '▽', role: 'empty' };
    if (shortBeh === '&none') return { top: '', main: '∅', role: 'empty' };
    if (shortBeh === '&studio_unlock') return { top: 'SYS', main: 'UNLK', role: 'accent' };
    if (shortBeh === '&mo' || shortBeh === '&tog' || shortBeh === '&to') {
      const targetName = keymap?.layers[b.param1]?.name ?? `L${b.param1}`;
      return { top: shortBeh.replace('&', '').toUpperCase(), main: targetName.slice(0, 5), role: 'mod' };
    }
    if (shortBeh === '&mt') {
      return { top: formatZmkHidUsage(b.param1), main: formatZmkHidUsage(b.param2), role: 'mod' };
    }
    if (shortBeh === '&lt') {
      return { top: `L${b.param1}`, main: formatZmkHidUsage(b.param2), role: 'mod' };
    }
    const constMatch = det?.metadata.flatMap((m) => m.param1).find((d) => d.kind === 'constant' && d.constant === b.param1);
    if (constMatch) {
      return { top: shortBeh.replace('&', '').toUpperCase(), main: b.param2 ? `${constMatch.name} ${b.param2}` : constMatch.name, role: 'mod' };
    }
    return { top: shortBeh, main: b.param1 ? String(b.param1) : '', role: 'mod' };
  }

  function startRename(layerId: number, currentName: string) {
    renamingLayerId = layerId;
    renameDraft = currentName;
  }

  async function commitRename() {
    if (renamingLayerId === null) return;
    const id = renamingLayerId;
    renamingLayerId = null;
    await zmkRenameLayer(id, renameDraft.trim() || `Layer ${id}`);
  }
</script>

<div class="p-5 h-full overflow-y-auto space-y-4">
  <!-- Connection & Action Bar -->
  <div class="bg-white border border-[#d2d8e0] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
    <div class="space-y-0.5">
      <div class="flex items-center gap-2">
        <span class="w-2 h-2 rounded-full {connState === 'connected' ? 'bg-[#15803d]' : connState === 'connecting' ? 'bg-[#b45309] animate-pulse' : 'bg-[#9aa3af]'}"></span>
        <span class="text-sm font-semibold text-[#14171c]">
          {info?.name ?? 'ZMK Studio (BLE & USB Serial)'}
        </span>
        {#if transportKind}
          <span class="px-2 py-0.5 rounded bg-[#eceef1] border border-[#d2d8e0] text-[10px] font-mono font-medium text-[#4b5563]">{transportKind}</span>
        {/if}
        {#if connState === 'connected'}
          <span class="px-2 py-0.5 rounded text-[11px] font-medium {lockState === ZmkLockState.Unlocked ? 'bg-[#dcfce7] text-[#15803d]' : 'bg-[#fffbeb] border border-[#f5d08a] text-[#92400e]'}">
            {lockState === ZmkLockState.Unlocked ? 'Unlocked' : 'Locked'}
          </span>
        {/if}
      </div>
      {#if message}
        <div class="text-xs text-[#4b5563]">{message}</div>
      {/if}
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if connState !== 'connected'}
        <button
          onclick={startZmkBle}
          class="px-3.5 py-2 rounded-md bg-[#14171c] text-white text-xs font-semibold hover:bg-[#262b34] transition-colors"
        >
          Connect ZMK BLE
        </button>
        <button
          onclick={startZmkSerial}
          class="px-3.5 py-2 rounded-md bg-white border border-[#c7cfd9] text-[#14171c] text-xs font-medium hover:border-[#14171c] transition-colors"
        >
          Connect ZMK USB Serial
        </button>
        <button
          onclick={startZmkDemo}
          class="px-3.5 py-2 rounded-md bg-[#e84b1a] text-white text-xs font-semibold hover:bg-[#d14014] transition-colors"
        >
          Try Demo ZMK Corne
        </button>
      {:else}
        {#if unsaved}
          <button
            onclick={zmkDiscardChanges}
            disabled={busy}
            class="px-3 py-1.5 rounded-md bg-white border border-[#c7cfd9] text-xs text-[#4b5563] hover:text-[#14171c]"
          >
            Discard
          </button>
          <button
            onclick={zmkSaveChanges}
            disabled={busy}
            class="px-3.5 py-1.5 rounded-md bg-[#15803d] text-white text-xs font-semibold hover:bg-[#166534]"
          >
            Save to flash
          </button>
        {/if}
        {#if lockState === ZmkLockState.Unlocked}
          <button onclick={zmkLockDevice} class="px-3 py-1.5 rounded-md bg-white border border-[#c7cfd9] text-xs text-[#4b5563] hover:text-[#14171c]">
            Lock
          </button>
          <button onclick={zmkResetSettings} class="px-3 py-1.5 rounded-md bg-white border border-[#f5c2c2] text-xs text-[#c82829] hover:bg-[#fef2f2]">
            Reset
          </button>
        {/if}
        <button onclick={disconnectZmk} class="px-3 py-1.5 rounded-md bg-[#eceef1] text-xs text-[#374151] hover:bg-[#e1e5ea]">
          Disconnect
        </button>
      {/if}
    </div>
  </div>

  {#if error}
    <div class="p-3 rounded-lg bg-[#fef2f2] border border-[#f5c2c2] text-xs text-[#c82829]">{error}</div>
  {/if}

  {#if connState !== 'connected'}
    <div class="bg-white border border-[#d2d8e0] rounded-lg p-8 space-y-3 max-w-xl mx-auto">
      <h2 class="text-base font-semibold text-[#14171c]">Native ZMK Studio RPC support</h2>
      <p class="text-sm text-[#4b5563] leading-relaxed">
        Connect to any ZMK Studio keyboard over Bluetooth LE (GATT) or USB Serial.
        AirVIA speaks the official ZMK Protobuf RPC protocol with self-describing physical layouts, dynamic behavior discovery, layer management, Studio Lock/Unlock security, and flash-safe Save/Discard.
      </p>
      <p class="text-xs text-[#6b7685]">No ZMK board plugged in? Click <strong>Try Demo ZMK Corne</strong> above to test the complete workflow.</p>
    </div>
  {:else if lockState === ZmkLockState.Locked}
    <div class="bg-[#fffbeb] border border-[#f5d08a] rounded-lg p-7 space-y-4 max-w-lg mx-auto">
      <div class="text-[#92400e] text-sm font-semibold">Keyboard is locked</div>
      <p class="text-xs text-[#78350f] leading-relaxed">
        Trigger your keyboard's <code class="px-1 py-0.5 rounded bg-white/80 font-mono">&amp;studio_unlock</code> binding to unlock runtime editing. AirVIA listens automatically for the real-time unlock notification.
      </p>
      {#if isSim}
        <button
          onclick={triggerZmkSimulatorUnlock}
          class="px-4 py-2 rounded-md bg-[#b45309] text-white text-xs font-semibold hover:bg-[#92400e] transition-colors"
        >
          Simulate pressing &amp;studio_unlock
        </button>
      {/if}
    </div>
  {:else if keymap && activeLayout}
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <!-- Left controls: Physical Layout & Layer Manager -->
      <div class="lg:col-span-4 bg-white border border-[#d2d8e0] rounded-lg p-4 space-y-4">
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-semibold text-[#4b5563]">Physical layout</h3>
            <span class="text-[11px] font-mono text-[#6b7685]">{activeLayout.keys.length} keys</span>
          </div>
          {#if layouts && layouts.layouts.length > 0}
            <select
              value={layouts.activeLayoutIndex}
              onchange={(e) => zmkSwitchPhysicalLayout(Number(e.currentTarget.value))}
              class="w-full px-3 py-2 rounded-md bg-[#f8f9fa] border border-[#c7cfd9] text-sm text-[#14171c]"
            >
              {#each layouts.layouts as pl, idx}
                <option value={idx}>{pl.name}</option>
              {/each}
            </select>
          {/if}
        </div>

        <div class="pt-3 border-t border-[#e2e6eb] space-y-2">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-semibold text-[#4b5563]">
              Layers ({keymap.layers.length}/{keymap.availableLayers})
            </h3>
            <button
              onclick={zmkAddLayer}
              disabled={busy || keymap.layers.length >= keymap.availableLayers}
              class="px-2.5 py-1 rounded-md bg-[#14171c] text-white text-[11px] font-medium hover:bg-[#262b34] disabled:opacity-40"
            >
              + Add layer
            </button>
          </div>

          <div class="space-y-1">
            {#each keymap.layers as layer, idx}
              <div
                class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border transition-colors
                       {activeLayerIdx === idx
                         ? 'bg-[#fff7ed] border-[#fdba74] text-[#9a3412]'
                         : 'bg-[#f8f9fa] border-[#e2e6eb] text-[#4b5563]'}"
              >
                {#if renamingLayerId === layer.id}
                  <input
                    type="text"
                    bind:value={renameDraft}
                    onkeydown={(e) => { if (e.key === 'Enter') void commitRename(); }}
                    onblur={() => void commitRename()}
                    class="flex-1 px-1.5 py-0.5 rounded bg-white border border-[#c7cfd9] text-xs text-[#14171c]"
                  />
                {:else}
                  <button
                    onclick={() => setZmkActiveLayerIndex(idx)}
                    class="flex-1 text-left text-xs font-medium truncate"
                  >
                    {idx}: {layer.name || `Layer ${layer.id}`}
                  </button>
                {/if}
                <button onclick={() => startRename(layer.id, layer.name)} class="text-[11px] px-1 hover:text-[#14171c]" title="Rename">✎</button>
                <button onclick={() => zmkMoveLayer(idx, idx - 1)} disabled={idx === 0} class="text-[11px] px-1 disabled:opacity-30" title="Move up">&uarr;</button>
                <button onclick={() => zmkMoveLayer(idx, idx + 1)} disabled={idx === keymap.layers.length - 1} class="text-[11px] px-1 disabled:opacity-30" title="Move down">&darr;</button>
                <button onclick={() => zmkRemoveLayer(idx)} disabled={keymap.layers.length <= 1} class="text-[11px] px-1 text-[#c82829] disabled:opacity-30" title="Remove">&times;</button>
              </div>
            {/each}
          </div>
        </div>
      </div>

      <!-- Right CNC Hardware Deck -->
      <div class="lg:col-span-8 flex flex-col items-center overflow-x-auto">
        <div class="cnc-case">
          <div class="flex items-center justify-between px-1 pb-2.5 text-[11px] font-mono text-[#9ca6b4]">
            <span>Layer: <strong class="text-white">{activeLayer?.name}</strong></span>
            {#if unsaved}
              <span class="px-2 py-0.5 rounded bg-[#f59e0b]/20 text-[#fbbf24] text-[10px] font-semibold">Unsaved changes</span>
            {:else}
              <span>{activeLayout.name}</span>
            {/if}
          </div>

          <div class="cnc-plate">
            <div style={containerStyle}>
              {#each activeLayout.keys as k, pos}
                {@const binding = activeLayer?.bindings[pos]}
                {@const disp = formatBinding(binding)}
                {@const left = (k.x / 100) * CELL}
                {@const top = (k.y / 100) * CELL}
                {@const width = (k.width / 100) * CELL - 4}
                {@const height = (k.height / 100) * CELL - 6}
                {@const rot = k.r / 100}
                {@const rx = ((k.rx - k.x) / 100) * CELL}
                {@const ry = ((k.ry - k.y) / 100) * CELL}
                <button
                  onclick={() => setZmkSelectedKeyPosition(pos)}
                  style={`position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;${rot !== 0 ? `transform:rotate(${rot}deg);transform-origin:${rx}px ${ry}px;` : ''}`}
                  class="keycap keycap-{disp.role} flex flex-col items-center justify-center p-0.5 text-center overflow-hidden"
                >
                  {#if disp.top}
                    <span class="text-[8px] font-mono font-semibold leading-none truncate max-w-full {disp.role === 'accent' ? 'text-white/80' : 'text-[#2563eb]'}">{disp.top}</span>
                  {/if}
                  <span class="text-[10px] font-mono font-medium leading-tight truncate max-w-full">{disp.main}</span>
                </button>
              {/each}
            </div>
          </div>
        </div>
      </div>
    </div>
  {/if}
</div>

<ZmkBehaviorPicker />
