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
    <div class="space-y-1.5">
      <div class="text-xs font-medium text-[#4b5563]">Behavior</div>
      <div class="flex flex-wrap gap-1.5">
        {#each behaviors as beh}
          <button
            onclick={() => selectBehavior(beh.id)}
            class="px-2.5 py-1 rounded-md text-xs font-medium transition-colors
                   {chosenBehaviorId === beh.id
                     ? 'bg-[#e84b1a] text-white font-semibold'
                     : 'bg-[#eceef1] text-[#374151] hover:bg-[#e1e5ea]'}"
          >
            {beh.displayName}
          </button>
        {/each}
      </div>
    </div>

    {#if allParam1Descs.length > 0 && !hasKind(allParam1Descs, 'nil')}
      <div class="space-y-2 p-3 rounded-lg bg-[#f6f7f9] border border-[#d2d8e0]">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-[#4b5563]">Parameter 1</span>
          {#if hasKind(allParam1Descs, 'hidUsage')}
            <span class="text-xs font-mono font-semibold text-[#e84b1a]">{formatZmkHidUsage(param1)}</span>
          {/if}
        </div>

        {#if hasKind(allParam1Descs, 'constant')}
          <div class="flex flex-wrap gap-1.5">
            {#each allParam1Descs as desc}
              {#if desc.kind === 'constant'}
                <button
                  onclick={() => (param1 = desc.constant)}
                  class="px-2.5 py-1 rounded-md text-xs font-mono
                         {param1 === desc.constant ? 'bg-[#14171c] text-white font-semibold' : 'bg-white border border-[#c7cfd9] text-[#374151]'}"
                >
                  {desc.name}
                </button>
              {/if}
            {/each}
          </div>
        {:else if hasKind(allParam1Descs, 'layerId') && keymap}
          <select
            bind:value={param1}
            class="w-full px-3 py-1.5 rounded-md bg-white border border-[#c7cfd9] text-sm text-[#14171c]"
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
            class="w-full px-3 py-1.5 rounded-md bg-white border border-[#c7cfd9] text-xs text-[#14171c]"
          />
          <div class="grid grid-cols-5 sm:grid-cols-7 gap-1 max-h-28 overflow-y-auto">
            {#each filteredHid1 as k}
              <button
                onclick={() => (param1 = k.value)}
                class="px-1.5 py-1 rounded text-[11px] font-mono border transition-colors
                       {param1 === k.value
                         ? 'bg-[#e84b1a] text-white border-[#e84b1a] font-semibold'
                         : 'bg-white text-[#14171c] border-[#d2d8e0] hover:border-[#14171c]'}"
              >
                {k.short}
              </button>
            {/each}
          </div>
        {:else}
          <input
            type="number"
            bind:value={param1}
            class="w-32 px-2.5 py-1 rounded-md bg-white border border-[#c7cfd9] text-sm font-mono text-[#14171c]"
          />
        {/if}
      </div>
    {/if}

    {#if activeParam2Descs.length > 0 && !hasKind(activeParam2Descs, 'nil')}
      <div class="space-y-2 p-3 rounded-lg bg-[#f6f7f9] border border-[#d2d8e0]">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-[#4b5563]">Parameter 2</span>
          {#if hasKind(activeParam2Descs, 'hidUsage')}
            <span class="text-xs font-mono font-semibold text-[#2563eb]">{formatZmkHidUsage(param2)}</span>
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
                class="flex-1"
              />
              <span class="font-mono text-sm font-semibold text-[#14171c] w-10 text-right">{param2}</span>
            </div>
          {/if}
        {:else if hasKind(activeParam2Descs, 'hidUsage')}
          <input
            type="text"
            bind:value={hidSearch2}
            placeholder="Filter Parameter 2 HID keys (ESC, SPACE, A, ENTER)..."
            class="w-full px-3 py-1.5 rounded-md bg-white border border-[#c7cfd9] text-xs text-[#14171c]"
          />
          <div class="grid grid-cols-5 sm:grid-cols-7 gap-1 max-h-28 overflow-y-auto">
            {#each filteredHid2 as k}
              <button
                onclick={() => (param2 = k.value)}
                class="px-1.5 py-1 rounded text-[11px] font-mono border transition-colors
                       {param2 === k.value
                         ? 'bg-[#2563eb] text-white border-[#2563eb] font-semibold'
                         : 'bg-white text-[#14171c] border-[#d2d8e0] hover:border-[#14171c]'}"
              >
                {k.short}
              </button>
            {/each}
          </div>
        {:else}
          <input
            type="number"
            bind:value={param2}
            class="w-32 px-2.5 py-1 rounded-md bg-white border border-[#c7cfd9] text-sm font-mono text-[#14171c]"
          />
        {/if}
      </div>
    {/if}

    <div class="flex justify-end gap-2 pt-2 border-t border-[#e2e6eb] sticky bottom-0 bg-white">
      <button
        onclick={() => setZmkSelectedKeyPosition(null)}
        class="px-4 py-2 rounded-md bg-[#eceef1] text-xs font-medium text-[#374151] hover:bg-[#e1e5ea]"
      >
        Cancel
      </button>
      <button
        onclick={apply}
        class="px-4 py-2 rounded-md bg-[#e84b1a] text-white text-xs font-semibold hover:bg-[#d14014]"
      >
        Apply binding
      </button>
    </div>
  </div>
</Modal>
