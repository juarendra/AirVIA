<script lang="ts">
  import { getIsVial, getVialAltRepeatKeys, saveVialAltRepeatKey } from '../../store/vial.svelte';
  import { getKeycodeLabel, openKeycodePickerFor } from '../../store/app.svelte';
  import {
    VIAL_AREP_ENABLED,
    VIAL_AREP_OPT_DEFAULT,
    VIAL_AREP_OPT_BIDIRECTIONAL,
    VIAL_AREP_OPT_IGNORE_HAND,
    type VialAltRepeatKeyEntry,
  } from '../../core/vial-protocol';
  import { toast } from '../shared/Toast.svelte';

  const isVial = $derived(getIsVial());
  const entries = $derived(getVialAltRepeatKeys());
  let selected = $state(0);
  const current = $derived(entries[selected]);

  const MOD_BITS = [
    { bit: 0, label: 'LCtl' },
    { bit: 1, label: 'LSft' },
    { bit: 2, label: 'LAlt' },
    { bit: 3, label: 'LGui' },
    { bit: 4, label: 'RCtl' },
    { bit: 5, label: 'RSft' },
    { bit: 6, label: 'RAlt' },
    { bit: 7, label: 'RGui' },
  ];

  async function commit(patch: Partial<VialAltRepeatKeyEntry>) {
    if (!current) return;
    try {
      await saveVialAltRepeatKey(selected, { ...current, ...patch });
      toast(`Alt Repeat #${selected} saved`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save Alt Repeat entry', 'error');
    }
  }
</script>

<div class="p-4 h-full overflow-y-auto max-w-3xl mx-auto space-y-4">
  {#if !isVial || entries.length === 0}
    <div class="p-8 rounded-xl bg-surface-dark border border-surface-raised text-center text-sm text-text-dimmed italic">
      Connect a Vial v6 keyboard with Alt Repeat Key enabled to edit dynamic alternate repeat pairs.
    </div>
  {:else}
    <div class="flex flex-wrap gap-1.5">
      {#each entries as ar, i}
        {@const enabled = (ar.options & VIAL_AREP_ENABLED) !== 0}
        <button
          onclick={() => (selected = i)}
          class="px-3 py-1 rounded-full text-xs font-mono transition-colors
                 {selected === i
                   ? 'bg-[#14171c] text-white font-semibold'
                   : enabled
                     ? 'bg-[#dcfce7] text-[#15803d] border border-[#86efac]'
                     : 'bg-white border border-[#d2d8e0] text-[#4b5563] hover:text-[#14171c]'}"
        >
          AREP {i}
        </button>
      {/each}
    </div>

    {#if current}
      <div class="bg-surface-dark border border-surface-raised rounded-xl p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-text-primary">Alt Repeat Key #{selected}</h3>
          <label class="inline-flex items-center gap-2 text-xs text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={(current.options & VIAL_AREP_ENABLED) !== 0}
              onchange={() => commit({ options: current.options ^ VIAL_AREP_ENABLED })}
              class="accent-accent-lime w-4 h-4"
            />
            Enabled
          </label>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onclick={() => openKeycodePickerFor((code) => void commit({ keycode: code }), `Alt Repeat #${selected} Last Key`)}
            class="flex flex-col items-start gap-1 p-3 rounded-lg bg-surface-elevated border border-surface-raised hover:border-accent-cyan"
          >
            <span class="text-xs text-text-dimmed">Last Key Pressed</span>
            <span class="text-sm font-mono text-accent-cyan">{getKeycodeLabel(current.keycode)}</span>
          </button>
          <button
            onclick={() => openKeycodePickerFor((code) => void commit({ altKeycode: code }), `Alt Repeat #${selected} Alt Key`)}
            class="flex flex-col items-start gap-1 p-3 rounded-lg bg-surface-elevated border border-surface-raised hover:border-accent-cyan"
          >
            <span class="text-xs text-text-dimmed">Alternate Output (QK_AREP)</span>
            <span class="text-sm font-mono text-accent-lime">{getKeycodeLabel(current.altKeycode)}</span>
          </button>
        </div>

        <div class="space-y-1.5">
          <div class="text-xs text-text-muted font-medium">Allowed Modifiers</div>
          <div class="flex flex-wrap gap-1.5">
            {#each MOD_BITS as mb}
              {@const active = (current.allowedMods & (1 << mb.bit)) !== 0}
              <button
                onclick={() => commit({ allowedMods: current.allowedMods ^ (1 << mb.bit) })}
                class="px-2.5 py-1 rounded text-xs font-mono transition-colors
                       {active ? 'bg-[#e84b1a] text-white font-semibold' : 'bg-[#f3f5f8] border border-[#d2d8e0] text-[#4b5563]'}"
              >
                {mb.label}
              </button>
            {/each}
          </div>
        </div>

        <div class="space-y-1.5 pt-2 border-t border-surface-raised">
          {#each [
            [VIAL_AREP_OPT_DEFAULT, 'Default to this alt key when no other entry matches'],
            [VIAL_AREP_OPT_BIDIRECTIONAL, 'Bidirectional (Alt key also maps back to Key)'],
            [VIAL_AREP_OPT_IGNORE_HAND, 'Ignore modifier handedness (Left/Right equivalent)'],
          ] as [bit, label]}
            <label class="flex items-center gap-2 text-xs text-text-muted cursor-pointer">
              <input
                type="checkbox"
                checked={(current.options & (bit as number)) !== 0}
                onchange={() => commit({ options: current.options ^ (bit as number) })}
                class="accent-accent-cyan"
              />
              {label}
            </label>
          {/each}
        </div>
      </div>
    {/if}
  {/if}
</div>
