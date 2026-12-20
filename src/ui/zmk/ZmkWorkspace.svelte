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

  function formatBinding(b: ZmkBehaviorBinding | undefined): { top: string; main: string } {
    if (!b) return { top: '', main: '—' };
    const det = behaviors.find((x) => x.id === b.behaviorId);
    const shortBeh = det?.displayName.match(/\(([^)]+)\)/)?.[1] ?? det?.displayName ?? `#${b.behaviorId}`;

    // Parameter-aware display
    if (shortBeh === '&kp') return { top: '', main: formatZmkHidUsage(b.param1) };
    if (shortBeh === '&trans') return { top: '', main: '▽' };
    if (shortBeh === '&none') return { top: '', main: '∅' };
    if (shortBeh === '&studio_unlock') return { top: 'SYS', main: 'UNLOCK' };
    if (shortBeh === '&mo' || shortBeh === '&tog' || shortBeh === '&to') {
      const targetName = keymap?.layers[b.param1]?.name ?? `L${b.param1}`;
      return { top: shortBeh.replace('&', '').toUpperCase(), main: targetName };
    }
    if (shortBeh === '&mt') {
      return { top: formatZmkHidUsage(b.param1), main: formatZmkHidUsage(b.param2) };
    }
    if (shortBeh === '&lt') {
      return { top: `L${b.param1}`, main: formatZmkHidUsage(b.param2) };
    }
    // Check constant metadata name
    const constMatch = det?.metadata.flatMap((m) => m.param1).find((d) => d.kind === 'constant' && d.constant === b.param1);
    if (constMatch) {
      return { top: shortBeh.replace('&', '').toUpperCase(), main: b.param2 ? `${constMatch.name} ${b.param2}` : constMatch.name };
    }
    return { top: shortBeh, main: b.param1 ? String(b.param1) : '' };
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

<div class="p-4 h-full overflow-y-auto space-y-4">
  <!-- Connection & Action Bar -->
  <div class="bg-surface-dark border border-surface-raised rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
    <div class="space-y-0.5">
      <div class="flex items-center gap-2">
        <span class="w-2 h-2 rounded-full {connState === 'connected' ? 'bg-accent-lime' : connState === 'connecting' ? 'bg-amber-400 animate-pulse' : 'bg-text-dimmed'}"></span>
        <span class="text-sm font-semibold text-text-primary">
          {info?.name ?? 'ZMK Studio (BLE & USB Serial)'}
        </span>
        {#if transportKind}
          <span class="px-2 py-0.5 rounded bg-surface-raised text-[10px] font-mono uppercase text-accent-cyan">{transportKind}</span>
        {/if}
        {#if connState === 'connected'}
          <span class="px-2 py-0.5 rounded text-[10px] font-mono uppercase {lockState === ZmkLockState.Unlocked ? 'bg-accent-lime/15 text-accent-lime' : 'bg-amber-500/20 text-amber-300'}">
            {lockState === ZmkLockState.Unlocked ? 'Unlocked' : 'Locked'}
          </span>
        {/if}
      </div>
      {#if message}
        <div class="text-xs text-text-muted">{message}</div>
      {/if}
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if connState !== 'connected'}
        <button
          onclick={startZmkBle}
          class="px-3.5 py-2 rounded-lg bg-accent-cyan text-bg-dark text-xs font-semibold hover:opacity-90"
        >
          Connect ZMK BLE
        </button>
        <button
          onclick={startZmkSerial}
          class="px-3.5 py-2 rounded-lg bg-surface-raised text-text-primary text-xs font-medium hover:bg-surface-elevated"
        >
          Connect ZMK USB Serial
        </button>
        <button
          onclick={startZmkDemo}
          class="px-3.5 py-2 rounded-lg bg-accent-violet/20 border border-accent-violet/40 text-accent-violet text-xs font-medium hover:bg-accent-violet/30"
        >
          Try Demo ZMK Corne
        </button>
      {:else}
        {#if unsaved}
          <button
            onclick={zmkDiscardChanges}
            disabled={busy}
            class="px-3 py-1.5 rounded-lg bg-surface-raised text-xs text-text-muted hover:text-text-primary"
          >
            Discard
          </button>
          <button
            onclick={zmkSaveChanges}
            disabled={busy}
            class="px-3.5 py-1.5 rounded-lg bg-accent-lime text-bg-dark text-xs font-semibold hover:opacity-90"
          >
            Save to Flash
          </button>
        {/if}
        {#if lockState === ZmkLockState.Unlocked}
          <button onclick={zmkLockDevice} class="px-3 py-1.5 rounded-lg bg-surface-raised text-xs text-text-muted hover:text-text-primary">
            Lock
          </button>
          <button onclick={zmkResetSettings} class="px-3 py-1.5 rounded-lg bg-surface-raised text-xs text-accent-red hover:bg-accent-red/10">
            Reset
          </button>
        {/if}
        <button onclick={disconnectZmk} class="px-3 py-1.5 rounded-lg bg-surface-raised text-xs text-text-muted hover:text-text-primary">
          Disconnect
        </button>
      {/if}
    </div>
  </div>

  {#if error}
    <div class="p-3 rounded-xl bg-accent-red/10 border border-accent-red/30 text-xs text-accent-red">{error}</div>
  {/if}

  {#if connState !== 'connected'}
    <div class="bg-surface-dark border border-surface-raised rounded-xl p-8 text-center space-y-3 max-w-xl mx-auto">
      <h2 class="text-base font-bold text-text-primary">Native ZMK Studio Protocol Support</h2>
      <p class="text-xs text-text-muted leading-relaxed">
        Connect directly to any ZMK Studio-enabled keyboard over <strong>Bluetooth LE (GATT)</strong> or <strong>USB Serial</strong>.
        AirVIA speaks the official ZMK Protobuf RPC protocol (`0xAB/0xAC/0xAD` framing) with self-describing physical layouts, dynamic behavior introspection, layer CRUD, Studio Lock/Unlock security, and flash-safe Save/Discard.
      </p>
      <p class="text-xs text-text-dimmed">No physical ZMK board handy? Click <strong>Try Demo ZMK Corne</strong> above to test the complete workflow.</p>
    </div>
  {:else if lockState === ZmkLockState.Locked}
    <div class="bg-surface-dark border border-amber-500/40 rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto">
      <div class="text-amber-300 text-sm font-semibold">Keyboard is Locked (ZMK Studio Security)</div>
      <p class="text-xs text-text-muted leading-relaxed">
        Press your keyboard's <code>&amp;studio_unlock</code> key binding to grant runtime edit access. AirVIA listens automatically for the real-time BLE/USB unlock notification.
      </p>
      {#if isSim}
        <button
          onclick={triggerZmkSimulatorUnlock}
          class="px-5 py-2.5 rounded-xl bg-amber-400 text-bg-dark text-xs font-bold hover:opacity-90"
        >
          Simulate Pressing &amp;studio_unlock
        </button>
      {/if}
    </div>
  {:else if keymap && activeLayout}
    <!-- Physical Layout Selector + Layer Manager -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div class="bg-surface-dark border border-surface-raised rounded-xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-text-dimmed">Physical Layout</h3>
          <span class="text-[11px] font-mono text-text-dimmed">{activeLayout.keys.length} keys</span>
        </div>
        {#if layouts && layouts.layouts.length > 0}
          <select
            value={layouts.activeLayoutIndex}
            onchange={(e) => zmkSwitchPhysicalLayout(Number(e.currentTarget.value))}
            class="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-surface-raised text-sm text-text-primary"
          >
            {#each layouts.layouts as pl, idx}
              <option value={idx}>{pl.name}</option>
            {/each}
          </select>
        {/if}

        <div class="pt-3 border-t border-surface-raised space-y-2">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-text-dimmed">
              Layers ({keymap.layers.length}/{keymap.availableLayers})
            </h3>
            <button
              onclick={zmkAddLayer}
              disabled={busy || keymap.layers.length >= keymap.availableLayers}
              class="px-2.5 py-1 rounded bg-accent-cyan/15 text-accent-cyan text-[11px] font-semibold hover:bg-accent-cyan/25 disabled:opacity-40"
            >
              + Add Layer
            </button>
          </div>

          <div class="space-y-1">
            {#each keymap.layers as layer, idx}
              <div
                class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors
                       {activeLayerIdx === idx
                         ? 'bg-accent-cyan/10 border-accent-cyan/50 text-accent-cyan'
                         : 'bg-surface-elevated border-surface-raised text-text-muted'}"
              >
                {#if renamingLayerId === layer.id}
                  <input
                    type="text"
                    bind:value={renameDraft}
                    onkeydown={(e) => { if (e.key === 'Enter') void commitRename(); }}
                    onblur={() => void commitRename()}
                    class="flex-1 px-1.5 py-0.5 rounded bg-surface-dark text-xs text-text-primary"
                  />
                {:else}
                  <button
                    onclick={() => setZmkActiveLayerIndex(idx)}
                    class="flex-1 text-left text-xs font-medium truncate"
                  >
                    {idx}: {layer.name || `Layer ${layer.id}`}
                  </button>
                {/if}
                <button onclick={() => startRename(layer.id, layer.name)} class="text-[11px] px-1 hover:text-text-primary" title="Rename">✎</button>
                <button onclick={() => zmkMoveLayer(idx, idx - 1)} disabled={idx === 0} class="text-[11px] px-1 disabled:opacity-30" title="Move up">&uarr;</button>
                <button onclick={() => zmkMoveLayer(idx, idx + 1)} disabled={idx === keymap.layers.length - 1} class="text-[11px] px-1 disabled:opacity-30" title="Move down">&darr;</button>
                <button onclick={() => zmkRemoveLayer(idx)} disabled={keymap.layers.length <= 1} class="text-[11px] px-1 text-accent-red disabled:opacity-30" title="Remove">&times;</button>
              </div>
            {/each}
          </div>
        </div>
      </div>

      <!-- Visual ZMK Keymap Canvas -->
      <div class="lg:col-span-2 bg-surface-dark border border-surface-raised rounded-xl p-4 overflow-x-auto">
        <div class="flex items-center justify-between mb-3">
          <span class="text-xs text-text-muted">
            Editing Layer <strong class="text-accent-cyan">{activeLayer?.name}</strong> — click any key to edit ZMK behavior &amp; parameters
          </span>
          {#if unsaved}
            <span class="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-medium">Unsaved Changes</span>
          {/if}
        </div>

        <div class="mx-auto" style={containerStyle}>
          {#each activeLayout.keys as k, pos}
            {@const binding = activeLayer?.bindings[pos]}
            {@const disp = formatBinding(binding)}
            {@const left = (k.x / 100) * CELL}
            {@const top = (k.y / 100) * CELL}
            {@const width = (k.width / 100) * CELL - 4}
            {@const height = (k.height / 100) * CELL - 4}
            {@const rot = k.r / 100}
            {@const rx = ((k.rx - k.x) / 100) * CELL}
            {@const ry = ((k.ry - k.y) / 100) * CELL}
            <button
              onclick={() => setZmkSelectedKeyPosition(pos)}
              style={`position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;${rot !== 0 ? `transform:rotate(${rot}deg);transform-origin:${rx}px ${ry}px;` : ''}`}
              class="rounded-lg bg-surface-elevated border border-[#1f3554] hover:border-accent-cyan hover:bg-surface-raised transition-colors flex flex-col items-center justify-center p-1 text-center overflow-hidden"
            >
              {#if disp.top}
                <span class="text-[8px] text-accent-violet font-mono leading-none truncate max-w-full">{disp.top}</span>
              {/if}
              <span class="text-[10px] text-text-primary font-mono font-semibold leading-tight truncate max-w-full">{disp.main}</span>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {/if}
</div>

<ZmkBehaviorPicker />
