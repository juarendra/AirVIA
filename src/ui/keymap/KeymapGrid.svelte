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
    return `width: ${maxX * CELL}px; height: ${maxY * CELL + 4}px; position: relative;`;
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
  <div class="h-full overflow-auto p-6 flex flex-col items-center justify-center relative" onkeydown={handleKeydown} tabindex="0">
    {#if isVial && unlockStatus && !unlockStatus.unlocked}
      <div class="mb-5 w-full max-w-2xl px-4 py-2.5 rounded-lg bg-[#fffbeb] border border-[#f5d08a] flex items-center justify-between gap-3 text-xs">
        <span class="text-[#92400e] font-medium">
          Vial security lock is active. Hold the highlighted keys to unlock bootloader, macros, and matrix tester.
        </span>
        <button
          onclick={() => setVialUnlockModalOpen(true)}
          class="px-3 py-1.5 rounded-md bg-[#b45309] text-white font-semibold hover:bg-[#92400e] shrink-0 transition-colors"
        >
          Unlock keyboard
        </button>
      </div>
    {/if}

    <div class="relative inline-block">
      {#if getSyncPhase() !== 'ready'}
        <div class="absolute inset-0 bg-[#eceef1]/80 backdrop-blur-[2px] flex items-center justify-center z-10 rounded-[14px]">
          <span class="px-4 py-2 rounded-md bg-white border border-[#d2d8e0] text-[#374151] font-medium text-sm shadow-sm">
            {getSyncPhase() === 'syncing' ? getSyncProgress() : 'Connect and sync to edit'}
          </span>
        </div>
      {/if}

      <!-- Machined Anodized CNC Keyboard Chassis -->
      <div class="cnc-case">
        <div class="flex items-center justify-between px-1 pb-2.5 text-[11px] font-mono text-[#9ca6b4]">
          <span class="font-medium text-[#e2e6eb]">{def.name}</span>
          <span class="flex items-center gap-3">
            <span>{def.matrix.rows}×{def.matrix.cols}</span>
            {#if def.format}
              <span class="px-1.5 py-0.5 rounded bg-[#14171c] text-[#cfd6e0] text-[10px]">{def.format}</span>
            {/if}
          </span>
        </div>

        <div class="cnc-plate">
          <div style={containerStyle}>
            {#each positions as pos, idx (`${pos.row}-${pos.col}-${idx}`)}
              {@const style = `position:absolute;left:${pos.x * CELL}px;top:${pos.y * CELL}px;width:${(pos.w ?? 1) * CELL - 5}px;height:${(pos.h ?? 1) * CELL - 7}px;`}
              {@const isUnlockKey = unlockKeySet.has(`${pos.row},${pos.col}`)}
              {#if (pos.r ?? 0) !== 0}
                {@const rx = ((pos.rx ?? 0) - pos.x) * CELL}
                {@const ry = ((pos.ry ?? 0) - pos.y) * CELL}
                <div style={`${style}transform:rotate(${pos.r}deg);transform-origin:${rx}px ${ry}px`} class={isUnlockKey ? 'ring-2 ring-[#f59e0b] rounded-[7px]' : ''}>
                  <KeymapCell layer={activeLayer} row={pos.row} col={pos.col} />
                </div>
              {:else}
                <div style={style} class={isUnlockKey ? 'ring-2 ring-[#f59e0b] rounded-[7px]' : ''}>
                  <KeymapCell layer={activeLayer} row={pos.row} col={pos.col} />
                </div>
              {/if}
            {/each}
          </div>
        </div>
      </div>
    </div>

    <div class="flex items-center gap-4 mt-4 text-xs text-[#6b7685]">
      <span>Click any key or use arrow keys + Enter to remap</span>
      {#if getPendingChanges() > 0}
        <span class="font-medium text-[#b45309]">
          {getPendingChanges()} unsaved {getPendingChanges() === 1 ? 'change' : 'changes'}
        </span>
      {/if}
    </div>
  </div>
{:else}
  <div class="flex items-center justify-center h-64">
    <div class="text-center text-[#6b7685]">
      <p class="text-base font-medium text-[#14171c] mb-1">No definition loaded</p>
      <p class="text-sm">Load a VIA V2/V3 KLE JSON definition, connect a Vial USB keyboard, or launch a demo board.</p>
    </div>
  </div>
{/if}
