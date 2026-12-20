<script lang="ts">
  import { getIsVial, getVialCombos, saveVialCombo } from '../../store/vial.svelte';
  import { getKeycodeLabel, openKeycodePickerFor } from '../../store/app.svelte';
  import type { VialComboEntry } from '../../core/vial-protocol';
  import { toast } from '../shared/Toast.svelte';

  const isVial = $derived(getIsVial());
  const combos = $derived(getVialCombos());
  let selected = $state(0);

  const current = $derived(combos[selected]);

  async function commit(next: VialComboEntry) {
    try {
      await saveVialCombo(selected, next);
      toast(`Combo #${selected} saved`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save combo', 'error');
    }
  }

  function pickInput(slotIdx: number) {
    if (!current) return;
    openKeycodePickerFor((code) => {
      const nextInput = [...current.input] as [number, number, number, number];
      nextInput[slotIdx] = code;
      void commit({ input: nextInput, output: current.output });
    }, `Combo #${selected} — Trigger Key ${slotIdx + 1}`);
  }

  function pickOutput() {
    if (!current) return;
    openKeycodePickerFor((code) => {
      void commit({ input: [...current.input] as [number, number, number, number], output: code });
    }, `Combo #${selected} — Output Key`);
  }
</script>

<div class="p-4 h-full overflow-y-auto max-w-3xl mx-auto space-y-4">
  {#if !isVial || combos.length === 0}
    <div class="p-8 rounded-xl bg-surface-dark border border-surface-raised text-center text-sm text-text-dimmed italic">
      Connect a Vial keyboard (USB WebHID or Demo Vial65) with Combos enabled to edit dynamic Combos.
    </div>
  {:else}
    <div class="flex flex-wrap gap-1.5">
      {#each combos as cb, i}
        {@const used = cb.output !== 0 && cb.input.some((k) => k !== 0)}
        <button
          onclick={() => (selected = i)}
          class="px-3 py-1 rounded-full text-xs font-mono transition-colors
                 {selected === i
                   ? 'bg-accent-cyan text-bg-dark font-semibold'
                   : used
                     ? 'bg-surface-elevated text-accent-lime border border-accent-lime/30'
                     : 'bg-surface-raised text-text-muted hover:text-text-primary'}"
        >
          Combo {i}
        </button>
      {/each}
    </div>

    {#if current}
      <div class="bg-surface-dark border border-surface-raised rounded-xl p-5 space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-sm font-semibold text-text-primary">Combo #{selected}</h3>
            <p class="text-xs text-text-dimmed">Press up to 4 trigger keys simultaneously to emit the Output key.</p>
          </div>
          <button
            onclick={() => commit({ input: [0, 0, 0, 0], output: 0 })}
            class="px-3 py-1 rounded-lg text-xs text-accent-red hover:bg-accent-red/10"
          >
            Clear
          </button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {#each current.input as kc, idx}
            <button
              onclick={() => pickInput(idx)}
              class="flex flex-col items-start gap-1 p-3 rounded-lg bg-surface-elevated border border-surface-raised hover:border-accent-cyan text-left"
            >
              <span class="text-[11px] text-text-dimmed">Key {idx + 1}</span>
              <span class="text-sm font-mono text-text-primary">{getKeycodeLabel(kc)}</span>
            </button>
          {/each}
        </div>

        <div class="pt-3 border-t border-surface-raised">
          <button
            onclick={pickOutput}
            class="w-full flex items-center justify-between p-3.5 rounded-lg bg-accent-cyan/10 border border-accent-cyan/40 hover:bg-accent-cyan/15"
          >
            <span class="text-xs font-semibold text-accent-cyan uppercase tracking-wider">Output Key</span>
            <span class="text-sm font-mono font-bold text-text-primary">{getKeycodeLabel(current.output)}</span>
          </button>
        </div>
      </div>
    {/if}
  {/if}
</div>
