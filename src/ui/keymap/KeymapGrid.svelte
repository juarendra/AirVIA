<script lang="ts">
  import {
    getDefinition,
    getActiveLayer,
    getLayoutOptions,
    getSyncPhase,
    getSyncProgress,
    getPendingChanges,
    getSelectedTarget,
    setSelectedTarget,
  } from '../../store/app.svelte';
  import { getIsVial, getVialUnlockStatus, setVialUnlockModalOpen } from '../../store/vial.svelte';
  import { resolveActiveKeys } from '../../core/kle-parser';
  import KeymapCell from './KeymapCell.svelte';

  const def = $derived(getDefinition());
  const activeLayer = $derived(getActiveLayer());
  const layoutOptions = $derived(getLayoutOptions());
  const selected = $derived(getSelectedTarget());
  const isVial = $derived(getIsVial());
  const unlockStatus = $derived(getVialUnlockStatus());
  const CELL = 52;

  const positions = $derived.by(() => {
    if (!def) return [];
    const active = resolveActiveKeys(def.layouts.keymap, def.layouts.labels, layoutOptions);
    return active.map((k) => ({
      ...k,
      row: k.row,
      col: k.col,
    }));
  });

  const unlockKeySet = $derived.by(() => {
    const s = new Set<string>();
    if (isVial && unlockStatus && !unlockStatus.unlocked) {
      for (const k of unlockStatus.keys) s.add(`${k.row},${k.col}`);
    }
    return s;
  });

  const containerStyle = $derived.by(() => {
    if (!def || !positions.length) return '';
    const maxX = Math.max(...positions.map((p) => p.x + (p.w ?? 1)));
    const maxY = Math.max(...positions.map((p) => p.y + (p.h ?? 1)));
    return `width: ${maxX * CELL}px; height: ${maxY * CELL}px; position: relative;`;
  });

  function handleKeydown(e: KeyboardEvent) {
    if (!def || !selected || selected.type !== 'key') return;
    const currentIndex = positions.findIndex((k) => k.row === selected.row && k.col === selected.col);
    if (currentIndex === -1) return;
    const currentKey = positions[currentIndex];
    if (!currentKey) return;

    let nextKey: typeof currentKey | undefined;
    switch (e.key) {
      case 'ArrowRight':
        nextKey = positions[currentIndex + 1];
        break;
      case 'ArrowLeft':
        nextKey = positions[currentIndex - 1];
        break;
      case 'ArrowUp':
        nextKey = positions
          .slice()
          .sort((a, b) => {
            const dyA = a.y - (currentKey.y - 1);
            const dxA = a.x - currentKey.x;
            const dyB = b.y - (currentKey.y - 1);
            const dxB = b.x - currentKey.x;
            return dxA * dxA + dyA * dyA - (dxB * dxB + dyB * dyB);
          })
          .find((k) => k.y < currentKey.y);
        break;
      case 'ArrowDown':
        nextKey = positions
          .slice()
          .sort((a, b) => {
            const dyA = a.y - (currentKey.y + 1);
            const dxA = a.x - currentKey.x;
            const dyB = b.y - (currentKey.y + 1);
            const dxB = b.x - currentKey.x;
            return dxA * dxA + dyA * dyA - (dxB * dxB + dyB * dyB);
          })
          .find((k) => k.y > currentKey.y);
        break;
      default:
        return;
    }

    if (nextKey) {
      e.preventDefault();
      setSelectedTarget({ type: 'key', layer: selected.layer, row: nextKey.row, col: nextKey.col });
      setTimeout(() => {
        const el = document.getElementById(`cell-${selected.layer}-${nextKey.row}-${nextKey.col}`);
        if (el) el.focus();
      }, 0);
    }
  }
</script>

{#if def}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="p-4 overflow-x-auto min-w-max relative" style="max-height: calc(100dvh - 200px)" onkeydown={handleKeydown} tabindex="0">
    {#if isVial && unlockStatus && !unlockStatus.unlocked}
      <div class="mb-3 max-w-2xl mx-auto px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 text-xs">
        <span class="text-amber-300">
          Vial Security Lock active — hold highlighted keys to unlock sensitive actions (Bootloader, Macros, Matrix Tester).
        </span>
        <button
          onclick={() => setVialUnlockModalOpen(true)}
          class="px-3 py-1 rounded-lg bg-amber-400 text-[#060912] font-semibold hover:opacity-90 shrink-0"
        >
          Unlock Keyboard
        </button>
      </div>
    {/if}

    {#if getSyncPhase() !== 'ready'}
      <div class="absolute inset-0 bg-[#060912]/80 backdrop-blur-sm flex items-center justify-center z-10 rounded-[var(--air-radius-lg)]">
        <span class="text-[var(--air-text-muted)] font-medium text-sm">
          {getSyncPhase() === 'syncing' ? getSyncProgress() : 'Connect and sync to edit'}
        </span>
      </div>
    {/if}

    <div class="mx-auto" style={containerStyle}>
      {#each positions as pos, idx (`${pos.row}-${pos.col}-${idx}`)}
        {@const style = `position:absolute;left:${pos.x * CELL}px;top:${pos.y * CELL}px;width:${(pos.w ?? 1) * CELL - 4}px;height:${(pos.h ?? 1) * CELL - 4}px;`}
        {@const isUnlockKey = unlockKeySet.has(`${pos.row},${pos.col}`)}
        {#if (pos.r ?? 0) !== 0}
          {@const rx = ((pos.rx ?? 0) - pos.x) * CELL}
          {@const ry = ((pos.ry ?? 0) - pos.y) * CELL}
          <div style={`${style}transform:rotate(${pos.r}deg);transform-origin:${rx}px ${ry}px`} class={isUnlockKey ? 'ring-2 ring-amber-400 rounded-md' : ''}>
            <KeymapCell layer={activeLayer} row={pos.row} col={pos.col} />
          </div>
        {:else}
          <div style={style} class="p-0.5 {isUnlockKey ? 'ring-2 ring-amber-400 rounded-md' : ''}">
            <KeymapCell layer={activeLayer} row={pos.row} col={pos.col} />
          </div>
        {/if}
      {/each}
    </div>

    <div class="text-xs text-[var(--air-text-dimmed)] text-center mt-3">
      {def.name} &mdash; {def.matrix.rows}&times;{def.matrix.cols} matrix
      {#if def.format}
        <span class="ml-1.5 px-1.5 py-0.5 rounded bg-surface-raised text-[10px] uppercase">{def.format}</span>
      {/if}
    </div>
    {#if getPendingChanges() > 0}
      <div class="text-xs text-orange-500 text-center mt-1">
        {getPendingChanges()} pending changes &mdash; Save to persist
      </div>
    {/if}
  </div>
{:else}
  <div class="flex items-center justify-center h-64">
    <div class="text-center text-[var(--air-text-dimmed)]">
      <p class="text-lg mb-2">No definition loaded</p>
      <p class="text-sm">Load a VIA V2/V3 KLE JSON definition, connect a Vial USB keyboard (auto-loads definition), or launch a virtual demo device.</p>
    </div>
  </div>
{/if}
