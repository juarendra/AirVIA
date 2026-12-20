<script lang="ts">
  import { getDefinition, getLayoutOptions, getSyncPhase } from '../../store/app.svelte';
  import { resolveActiveKeys } from '../../core/kle-parser';
  import { Protocol, decodeMatrixState } from '../../core/protocol';
  import { sendViaCommand } from '../../ble/dispatch';
  import { onDestroy } from 'svelte';

  const def = $derived(getDefinition());
  const layoutOptions = $derived(getLayoutOptions());
  const syncReady = $derived(getSyncPhase() === 'ready');

  let mode = $state<'keyboard' | 'matrix'>('keyboard');
  let activeOsKeys = $state<Set<string>>(new Set());
  let testedOsKeys = $state<Set<string>>(new Set());
  let lastEvent = $state<{ key: string; code: string; location: number } | null>(null);

  let matrixPolling = $state(false);
  let matrixError = $state('');
  let activeMatrix = $state<Set<string>>(new Set());
  let testedMatrix = $state<Set<string>>(new Set());
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  const CELL = 48;
  const positions = $derived.by(() => {
    if (!def) return [];
    return resolveActiveKeys(def.layouts.keymap, def.layouts.labels, layoutOptions);
  });

  const containerStyle = $derived.by(() => {
    if (!positions.length) return '';
    const maxX = Math.max(...positions.map((p) => p.x + (p.w ?? 1)));
    const maxY = Math.max(...positions.map((p) => p.y + (p.h ?? 1)));
    return `width: ${maxX * CELL}px; height: ${maxY * CELL}px; position: relative;`;
  });

  function onKeyDown(e: KeyboardEvent) {
    if (mode !== 'keyboard') return;
    lastEvent = { key: e.key, code: e.code, location: e.location };
    activeOsKeys = new Set([...activeOsKeys, e.code]);
    testedOsKeys = new Set([...testedOsKeys, e.code]);
  }

  function onKeyUp(e: KeyboardEvent) {
    if (mode !== 'keyboard') return;
    const next = new Set(activeOsKeys);
    next.delete(e.code);
    activeOsKeys = next;
  }

  function startMatrixPoll() {
    if (!def || !syncReady || pollTimer) return;
    matrixError = '';
    matrixPolling = true;
    pollTimer = setInterval(async () => {
      if (!def) return;
      try {
        const resp = await sendViaCommand(Protocol.getMatrixState(0), 500);
        const grid = decodeMatrixState(resp, def.matrix.rows, def.matrix.cols);
        const nextActive = new Set<string>();
        const nextTested = new Set(testedMatrix);
        for (let r = 0; r < grid.length; r++) {
          for (let c = 0; c < grid[r]!.length; c++) {
            if (grid[r]![c]) {
              const id = `${r},${c}`;
              nextActive.add(id);
              nextTested.add(id);
            }
          }
        }
        activeMatrix = nextActive;
        testedMatrix = nextTested;
      } catch (err) {
        matrixError = err instanceof Error ? err.message : 'Matrix state unsupported or device locked';
        stopMatrixPoll();
      }
    }, 60);
  }

  function stopMatrixPoll() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    matrixPolling = false;
  }

  function resetTested() {
    testedOsKeys = new Set();
    activeOsKeys = new Set();
    testedMatrix = new Set();
    activeMatrix = new Set();
    lastEvent = null;
  }

  onDestroy(() => stopMatrixPoll());
</script>

<svelte:window onkeydown={onKeyDown} onkeyup={onKeyUp} />

<div class="p-5 h-full overflow-y-auto space-y-4 max-w-4xl mx-auto">
  <div class="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#d2d8e0] rounded-lg p-3">
    <div class="inline-flex gap-1 p-0.5 rounded-md bg-[#eceef1] border border-[#d2d8e0]">
      <button
        onclick={() => { stopMatrixPoll(); mode = 'keyboard'; }}
        class="px-3 py-1.5 rounded text-xs font-medium transition-colors
               {mode === 'keyboard' ? 'bg-[#14171c] text-white' : 'text-[#4b5563] hover:text-[#14171c]'}"
      >
        OS Key Tester
      </button>
      <button
        onclick={() => (mode = 'matrix')}
        class="px-3 py-1.5 rounded text-xs font-medium transition-colors
               {mode === 'matrix' ? 'bg-[#14171c] text-white' : 'text-[#4b5563] hover:text-[#14171c]'}"
      >
        Hardware Matrix Tester
      </button>
    </div>

    <div class="flex items-center gap-2">
      {#if mode === 'matrix'}
        {#if !matrixPolling}
          <button
            onclick={startMatrixPoll}
            disabled={!syncReady || !def}
            class="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#15803d] text-white hover:bg-[#166534] disabled:opacity-40"
          >
            Start matrix polling
          </button>
        {:else}
          <button
            onclick={stopMatrixPoll}
            class="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#c82829] text-white"
          >
            Stop polling
          </button>
        {/if}
      {/if}
      <button onclick={resetTested} class="px-3 py-1.5 rounded-md text-xs bg-[#eceef1] text-[#374151] hover:bg-[#e1e5ea]">
        Reset tested
      </button>
    </div>
  </div>

  {#if mode === 'keyboard'}
    <div class="bg-white border border-[#d2d8e0] rounded-lg p-5 space-y-4">
      <p class="text-xs text-[#4b5563]">Press any key on your keyboard to inspect OS key events and track tested switches.</p>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="p-3 rounded-md bg-[#f8f9fa] border border-[#e2e6eb]">
          <div class="text-xs text-[#6b7685]">Last key</div>
          <div class="text-lg font-mono font-semibold text-[#e84b1a] mt-0.5">{lastEvent?.key ?? '—'}</div>
        </div>
        <div class="p-3 rounded-md bg-[#f8f9fa] border border-[#e2e6eb]">
          <div class="text-xs text-[#6b7685]">Event code</div>
          <div class="text-lg font-mono font-semibold text-[#14171c] mt-0.5">{lastEvent?.code ?? '—'}</div>
        </div>
        <div class="p-3 rounded-md bg-[#f8f9fa] border border-[#e2e6eb]">
          <div class="text-xs text-[#6b7685]">Keys tested</div>
          <div class="text-lg font-mono font-semibold text-[#15803d] mt-0.5">{testedOsKeys.size}</div>
        </div>
      </div>

      <div class="space-y-1.5">
        <div class="text-xs font-medium text-[#4b5563]">Tested key history</div>
        <div class="flex flex-wrap gap-1.5 min-h-14 p-3 rounded-md bg-[#f8f9fa] border border-[#e2e6eb]">
          {#if testedOsKeys.size === 0}
            <span class="text-xs text-[#6b7685]">Waiting for keystrokes...</span>
          {:else}
            {#each Array.from(testedOsKeys) as code}
              <span class="px-2 py-1 rounded text-xs font-mono font-medium transition-colors
                {activeOsKeys.has(code) ? 'bg-[#e84b1a] text-white' : 'bg-[#dcfce7] text-[#15803d] border border-[#86efac]'}">
                {code}
              </span>
            {/each}
          {/if}
        </div>
      </div>
    </div>
  {:else}
    <div class="bg-white border border-[#d2d8e0] rounded-lg p-5 space-y-4">
      <div class="flex items-center justify-between text-xs">
        <span class="text-[#4b5563]">Polls physical switch matrix via VIA <code class="font-mono">id_switch_matrix_state</code>. Vial boards require unlock first.</span>
        <span class="font-mono font-semibold text-[#15803d]">{testedMatrix.size} / {positions.length} tested</span>
      </div>

      {#if matrixError}
        <div class="p-3 rounded-md bg-[#fef2f2] border border-[#f5c2c2] text-xs text-[#c82829]">
          {matrixError}
        </div>
      {/if}

      {#if def && positions.length > 0}
        <div class="flex justify-center overflow-x-auto py-2">
          <div class="cnc-case">
            <div class="cnc-plate">
              <div style={containerStyle}>
                {#each positions as pos, idx (`${pos.row}-${pos.col}-${idx}`)}
                  {@const id = `${pos.row},${pos.col}`}
                  {@const isDown = activeMatrix.has(id)}
                  {@const isTested = testedMatrix.has(id)}
                  <div
                    style={`position:absolute;left:${pos.x * CELL}px;top:${pos.y * CELL}px;width:${(pos.w ?? 1) * CELL - 4}px;height:${(pos.h ?? 1) * CELL - 4}px;`}
                    class="rounded-md border flex items-center justify-center text-[10px] font-mono transition-colors
                      {isDown
                        ? 'bg-[#e84b1a] text-white border-[#f25929] font-bold'
                        : isTested
                          ? 'bg-[#15803d] text-white border-[#22c55e]'
                          : 'bg-[#252a33] text-[#8b95a5] border-[#38404d]'}"
                  >
                    <span>{pos.row},{pos.col}</span>
                  </div>
                {/each}
              </div>
            </div>
          </div>
        </div>
      {:else}
        <p class="text-xs text-[#6b7685] text-center py-6">Connect a VIA or Vial device with a loaded layout to use the Hardware Matrix Tester.</p>
      {/if}
    </div>
  {/if}
</div>
