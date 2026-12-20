<script lang="ts">
  import Modal from '../shared/Modal.svelte';
  import {
    getZmkBehaviors,
    getZmkKeymap,
    getZmkActiveLayerIndex,
    getZmkSelectedKeyPosition,
    setZmkSelectedKeyPosition,
    zmkSetBinding,
  } from '../../store/zmk.svelte';
  import { ZMK_HID_ENTRIES, formatZmkHidUsage, zmkHidUsage, HID_PAGE_KEYBOARD } from '../../core/zmk-hid';
  import type { ZmkParamValueDescription } from '../../core/zmk-protobuf';

  const behaviors = $derived(getZmkBehaviors());
  const keymap = $derived(getZmkKeymap());
  const activeLayerIdx = $derived(getZmkActiveLayerIndex());
  const selectedPos = $derived(getZmkSelectedKeyPosition());
  const activeLayer = $derived(keymap?.layers[activeLayerIdx] ?? null);
  const currentBinding = $derived(
    activeLayer && selectedPos !== null ? activeLayer.bindings[selectedPos] ?? null : null,
  );

  let chosenBehaviorId = $state(1);
  let param1 = $state(0);
  let param2 = $state(0);
  let hidSearch1 = $state('');
  let hidSearch2 = $state('');

  $effect(() => {
    if (currentBinding && selectedPos !== null) {
      chosenBehaviorId = currentBinding.behaviorId;
      param1 = currentBinding.param1;
      param2 = currentBinding.param2;
      hidSearch1 = '';
      hidSearch2 = '';
    }
  });

  const behaviorDetails = $derived(behaviors.find((b) => b.id === chosenBehaviorId) ?? behaviors[0] ?? null);

  const activeParamSet = $derived.by(() => {
    if (!behaviorDetails || behaviorDetails.metadata.length === 0) return null;
    for (const set of behaviorDetails.metadata) {
      const p1Matches = set.param1.some((d) => d.kind === 'constant' && d.constant === param1);
      if (p1Matches) return set;
    }
    return behaviorDetails.metadata[0]!;
  });

  const allParam1Descs = $derived(behaviorDetails?.metadata.flatMap((m) => m.param1) ?? []);
  const activeParam2Descs = $derived(activeParamSet?.param2 ?? []);

  function filterHid(query: string) {
    const q = query.toLowerCase().trim();
    if (!q) return ZMK_HID_ENTRIES.slice(0, 64);
    return ZMK_HID_ENTRIES.filter(
      (e) => e.label.toLowerCase().includes(q) || e.short.toLowerCase().includes(q),
    );
  }

  const filteredHid1 = $derived(filterHid(hidSearch1));
  const filteredHid2 = $derived(filterHid(hidSearch2));

  function selectBehavior(id: number) {
    chosenBehaviorId = id;
    const det = behaviors.find((b) => b.id === id);
    const firstP1 = det?.metadata[0]?.param1[0];
    const firstP2 = det?.metadata[0]?.param2[0];

    if (!firstP1 || firstP1.kind === 'nil') param1 = 0;
    else if (firstP1.kind === 'constant') param1 = firstP1.constant;
    else if (firstP1.kind === 'range') param1 = firstP1.min;
    else if (firstP1.kind === 'layerId') param1 = 0;
    else if (firstP1.kind === 'hidUsage') {
      // If Mod-Tap (&mt), default param1 to LCTRL; otherwise Key A
      param1 = det?.displayName.includes('&mt')
        ? zmkHidUsage(HID_PAGE_KEYBOARD, 0xe0)
        : zmkHidUsage(HID_PAGE_KEYBOARD, 0x04);
    }

    if (!firstP2 || firstP2.kind === 'nil') param2 = 0;
    else if (firstP2.kind === 'constant') param2 = firstP2.constant;
    else if (firstP2.kind === 'range') param2 = firstP2.min;
    else if (firstP2.kind === 'hidUsage') param2 = zmkHidUsage(HID_PAGE_KEYBOARD, 0x04);
  }

  function hasKind(list: ZmkParamValueDescription[], kind: ZmkParamValueDescription['kind']): boolean {
    return list.some((d) => d.kind === kind);
  }

  async function apply() {
    if (!activeLayer || selectedPos === null) return;
    await zmkSetBinding(activeLayer.id, selectedPos, {
      behaviorId: chosenBehaviorId,
      param1,
      param2,
    });
    setZmkSelectedKeyPosition(null);
  }
</script>

<Modal
  show={selectedPos !== null}
  title={selectedPos !== null ? `Edit ZMK Key #${selectedPos}` : 'Edit ZMK Behavior'}
  onclose={() => setZmkSelectedKeyPosition(null)}
>
  <div class="space-y-3">
    <!-- Behavior Selector -->
    <div class="space-y-1.5">
      <div class="text-xs text-text-muted font-medium">Behavior</div>
      <div class="flex flex-wrap gap-1.5">
        {#each behaviors as beh}
          <button
            onclick={() => selectBehavior(beh.id)}
            class="px-2.5 py-1 rounded-lg text-xs font-medium transition-colors
                   {chosenBehaviorId === beh.id
                     ? 'bg-accent-cyan text-bg-dark font-semibold'
                     : 'bg-surface-raised text-text-muted hover:text-text-primary'}"
          >
            {beh.displayName}
          </button>
        {/each}
      </div>
    </div>

    <!-- Param 1 Editor -->
    {#if allParam1Descs.length > 0 && !hasKind(allParam1Descs, 'nil')}
      <div class="space-y-2 p-3 rounded-xl bg-surface-elevated border border-surface-raised">
        <div class="flex items-center justify-between">
          <span class="text-xs text-text-dimmed font-medium">Parameter 1</span>
          {#if hasKind(allParam1Descs, 'hidUsage')}
            <span class="text-xs font-mono text-accent-cyan">{formatZmkHidUsage(param1)}</span>
          {/if}
        </div>

        {#if hasKind(allParam1Descs, 'constant')}
          <div class="flex flex-wrap gap-1.5">
            {#each allParam1Descs as desc}
              {#if desc.kind === 'constant'}
                <button
                  onclick={() => (param1 = desc.constant)}
                  class="px-2.5 py-1 rounded text-xs font-mono
                         {param1 === desc.constant ? 'bg-accent-violet text-white font-semibold' : 'bg-surface-dark text-text-muted'}"
                >
                  {desc.name}
                </button>
              {/if}
            {/each}
          </div>
        {:else if hasKind(allParam1Descs, 'layerId') && keymap}
          <select
            bind:value={param1}
            class="w-full px-3 py-1.5 rounded bg-surface-dark border border-surface-raised text-sm text-text-primary"
          >
            {#each keymap.layers as l, idx}
              <option value={idx}>{idx}: {l.name}</option>
            {/each}
          </select>
        {:else if hasKind(allParam1Descs, 'hidUsage')}
          <input
            type="text"
            bind:value={hidSearch1}
            placeholder="Filter Parameter 1 HID keys (A, SPACE, LCTRL, C_MUTE)..."
            class="w-full px-3 py-1.5 rounded bg-surface-dark border border-surface-raised text-xs text-text-primary"
          />
          <div class="grid grid-cols-5 sm:grid-cols-7 gap-1 max-h-28 overflow-y-auto">
            {#each filteredHid1 as k}
              <button
                onclick={() => (param1 = k.value)}
                class="px-1.5 py-1 rounded text-[11px] font-mono border transition-colors
                       {param1 === k.value
                         ? 'bg-accent-cyan text-bg-dark border-accent-cyan font-bold'
                         : 'bg-surface-dark text-text-primary border-surface-raised hover:border-accent-cyan'}"
              >
                {k.short}
              </button>
            {/each}
          </div>
        {:else}
          <input
            type="number"
            bind:value={param1}
            class="w-32 px-2.5 py-1 rounded bg-surface-dark border border-surface-raised text-sm font-mono text-text-primary"
          />
        {/if}
      </div>
    {/if}

    <!-- Param 2 Editor -->
    {#if activeParam2Descs.length > 0 && !hasKind(activeParam2Descs, 'nil')}
      <div class="space-y-2 p-3 rounded-xl bg-surface-elevated border border-surface-raised">
        <div class="flex items-center justify-between">
          <span class="text-xs text-text-dimmed font-medium">Parameter 2</span>
          {#if hasKind(activeParam2Descs, 'hidUsage')}
            <span class="text-xs font-mono text-accent-lime">{formatZmkHidUsage(param2)}</span>
          {/if}
        </div>
        {#if hasKind(activeParam2Descs, 'range')}
          {@const rng = activeParam2Descs.find((d) => d.kind === 'range')}
          {#if rng && rng.kind === 'range'}
            <div class="flex items-center gap-3">
              <input
                type="range"
                min={rng.min}
                max={rng.max}
                bind:value={param2}
                class="flex-1 accent-accent-cyan"
              />
              <span class="font-mono text-sm text-accent-cyan w-10 text-right">{param2}</span>
            </div>
          {/if}
        {:else if hasKind(activeParam2Descs, 'hidUsage')}
          <input
            type="text"
            bind:value={hidSearch2}
            placeholder="Filter Parameter 2 HID keys (ESC, SPACE, A, ENTER)..."
            class="w-full px-3 py-1.5 rounded bg-surface-dark border border-surface-raised text-xs text-text-primary"
          />
          <div class="grid grid-cols-5 sm:grid-cols-7 gap-1 max-h-28 overflow-y-auto">
            {#each filteredHid2 as k}
              <button
                onclick={() => (param2 = k.value)}
                class="px-1.5 py-1 rounded text-[11px] font-mono border transition-colors
                       {param2 === k.value
                         ? 'bg-accent-lime text-bg-dark border-accent-lime font-bold'
                         : 'bg-surface-dark text-text-primary border-surface-raised hover:border-accent-lime'}"
              >
                {k.short}
              </button>
            {/each}
          </div>
        {:else}
          <input
            type="number"
            bind:value={param2}
            class="w-32 px-2.5 py-1 rounded bg-surface-dark border border-surface-raised text-sm font-mono text-text-primary"
          />
        {/if}
      </div>
    {/if}

    <div class="flex justify-end gap-2 pt-2 border-t border-surface-raised sticky bottom-0 bg-surface-dark">
      <button
        onclick={() => setZmkSelectedKeyPosition(null)}
        class="px-4 py-2 rounded-lg bg-surface-raised text-xs text-text-muted hover:text-text-primary"
      >
        Cancel
      </button>
      <button
        onclick={apply}
        class="px-4 py-2 rounded-lg bg-accent-cyan text-bg-dark text-xs font-semibold hover:opacity-90"
      >
        Apply Binding
      </button>
    </div>
  </div>
</Modal>
