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

  // Hardware Matrix Tester (`id_switch_matrix_state` 0x02 0x03)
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

<div class="p-4 h-full overflow-y-auto space-y-4">
  <div class="flex flex-wrap items-center justify-between gap-3 bg-surface-dark border border-surface-raised rounded-xl p-3">
    <div class="flex gap-1.5">
      <button
        onclick={() => { stopMatrixPoll(); mode = 'keyboard'; }}
        class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
               {mode === 'keyboard' ? 'bg-accent-cyan text-bg-dark font-semibold' : 'bg-surface-raised text-text-muted hover:text-text-primary'}"
      >
        OS Key Tester
      </button>
      <button
        onclick={() => (mode = 'matrix')}
        class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
               {mode === 'matrix' ? 'bg-accent-cyan text-bg-dark font-semibold' : 'bg-surface-raised text-text-muted hover:text-text-primary'}"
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
            class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-accent-lime text-bg-dark disabled:opacity-40"
          >
            Start Matrix Polling
          </button>
        {:else}
          <button
            onclick={stopMatrixPoll}
            class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-accent-red text-white"
          >
            Stop Polling
          </button>
        {/if}
      {/if}
      <button onclick={resetTested} class="px-3 py-1.5 rounded-lg text-xs bg-surface-raised text-text-muted hover:text-text-primary">
        Reset Tested
      </button>
    </div>
  </div>

  {#if mode === 'keyboard'}
    <div class="bg-surface-dark border border-surface-raised rounded-xl p-5 space-y-4">
      <p class="text-xs text-text-muted">Press any key on your physical keyboard to verify OS keycodes &amp; verify all switches register cleanly.</p>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="p-3 rounded-lg bg-surface-elevated border border-surface-raised">
          <div class="text-[11px] text-text-dimmed uppercase">Last Key</div>
          <div class="text-lg font-mono text-accent-cyan mt-0.5">{lastEvent?.key ?? '—'}</div>
        </div>
        <div class="p-3 rounded-lg bg-surface-elevated border border-surface-raised">
          <div class="text-[11px] text-text-dimmed uppercase">Event Code</div>
          <div class="text-lg font-mono text-text-primary mt-0.5">{lastEvent?.code ?? '—'}</div>
        </div>
        <div class="p-3 rounded-lg bg-surface-elevated border border-surface-raised">
          <div class="text-[11px] text-text-dimmed uppercase">Keys Tested</div>
          <div class="text-lg font-mono text-accent-lime mt-0.5">{testedOsKeys.size}</div>
        </div>
      </div>

      <div class="space-y-1.5">
        <div class="text-xs text-text-dimmed">Tested Key History</div>
        <div class="flex flex-wrap gap-1.5 min-h-12 p-3 rounded-lg bg-surface-elevated border border-surface-raised">
          {#if testedOsKeys.size === 0}
            <span class="text-xs text-text-dimmed italic">Waiting for keystrokes...</span>
          {:else}
            {#each Array.from(testedOsKeys) as code}
              <span class="px-2 py-1 rounded text-xs font-mono transition-colors
                {activeOsKeys.has(code) ? 'bg-accent-cyan text-bg-dark font-bold' : 'bg-accent-lime/15 text-accent-lime border border-accent-lime/30'}">
                {code}
              </span>
            {/each}
          {/if}
        </div>
      </div>
    </div>
  {:else}
    <div class="bg-surface-dark border border-surface-raised rounded-xl p-5 space-y-4">
      <div class="flex items-center justify-between text-xs">
        <span class="text-text-muted">Polls hardware switch matrix directly via VIA <code>id_switch_matrix_state</code> (0x02 0x03). Vial keyboards must be unlocked first.</span>
        <span class="font-mono text-accent-lime">{testedMatrix.size} / {positions.length} tested</span>
      </div>

      {#if matrixError}
        <div class="p-3 rounded-lg bg-accent-red/10 border border-accent-red/30 text-xs text-accent-red">
          {matrixError}
        </div>
      {/if}

      {#if def && positions.length > 0}
        <div class="overflow-x-auto py-2">
          <div class="mx-auto" style={containerStyle}>
            {#each positions as pos, idx (`${pos.row}-${pos.col}-${idx}`)}
              {@const id = `${pos.row},${pos.col}`}
              {@const isDown = activeMatrix.has(id)}
              {@const isTested = testedMatrix.has(id)}
              <div
                style={`position:absolute;left:${pos.x * CELL}px;top:${pos.y * CELL}px;width:${(pos.w ?? 1) * CELL - 4}px;height:${(pos.h ?? 1) * CELL - 4}px;`}
                class="rounded-md border flex flex-col items-center justify-center text-[10px] font-mono transition-colors
                  {isDown
                    ? 'bg-accent-cyan text-bg-dark border-accent-cyan font-bold'
                    : isTested
                      ? 'bg-accent-lime/20 text-accent-lime border-accent-lime/50'
                      : 'bg-surface-elevated text-text-dimmed border-surface-raised'}"
              >
                <span>{pos.row},{pos.col}</span>
              </div>
            {/each}
          </div>
        </div>
      {:else}
        <p class="text-xs text-text-dimmed italic text-center py-6">Connect a VIA or Vial device with a loaded layout to use the Hardware Matrix Tester.</p>
      {/if}
    </div>
  {/if}
</div>
