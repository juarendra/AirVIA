<script lang="ts">
  import { getIsVial, getVialKeyOverrides, saveVialKeyOverride } from '../../store/vial.svelte';
  import { getKeycodeLabel, openKeycodePickerFor } from '../../store/app.svelte';
  import {
    VIAL_KO_ENABLED,
    VIAL_KO_OPT_TRIGGER_DOWN,
    VIAL_KO_OPT_MOD_DOWN,
    VIAL_KO_OPT_NEG_MOD_UP,
    VIAL_KO_OPT_ONE_MOD,
    VIAL_KO_OPT_NO_REREGISTER,
    VIAL_KO_OPT_NO_UNREGISTER_OTHER,
    type VialKeyOverrideEntry,
  } from '../../core/vial-protocol';
  import { toast } from '../shared/Toast.svelte';

  const isVial = $derived(getIsVial());
  const overrides = $derived(getVialKeyOverrides());
  let selected = $state(0);
  const current = $derived(overrides[selected]);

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

  const OPTION_FLAGS = [
    { bit: VIAL_KO_OPT_TRIGGER_DOWN, label: 'Activate when trigger key is pressed down' },
    { bit: VIAL_KO_OPT_MOD_DOWN, label: 'Activate when required modifier is pressed down' },
    { bit: VIAL_KO_OPT_NEG_MOD_UP, label: 'Activate when negative modifier is released' },
    { bit: VIAL_KO_OPT_ONE_MOD, label: 'Activate on one modifier (instead of all)' },
    { bit: VIAL_KO_OPT_NO_REREGISTER, label: 'Do not re-register trigger after deactivation' },
    { bit: VIAL_KO_OPT_NO_UNREGISTER_OTHER, label: 'Do not unregister override when another key is pressed' },
  ];

  async function commit(patch: Partial<VialKeyOverrideEntry>) {
    if (!current) return;
    try {
      await saveVialKeyOverride(selected, { ...current, ...patch });
      toast(`Key Override #${selected} saved`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save key override', 'error');
    }
  }
</script>

<div class="p-4 h-full overflow-y-auto max-w-3xl mx-auto space-y-4">
  {#if !isVial || overrides.length === 0}
    <div class="p-8 rounded-xl bg-surface-dark border border-surface-raised text-center text-sm text-text-dimmed italic">
      Connect a Vial v5+ keyboard with Key Overrides enabled to configure dynamic modifier overrides.
    </div>
  {:else}
    <div class="flex flex-wrap gap-1.5">
      {#each overrides as ko, i}
        {@const enabled = (ko.options & VIAL_KO_ENABLED) !== 0}
        <button
          onclick={() => (selected = i)}
          class="px-3 py-1 rounded-full text-xs font-mono transition-colors
                 {selected === i
                   ? 'bg-[#14171c] text-white font-semibold'
                   : enabled
                     ? 'bg-[#dcfce7] text-[#15803d] border border-[#86efac]'
                     : 'bg-white border border-[#d2d8e0] text-[#4b5563] hover:text-[#14171c]'}"
        >
          KO {i}
        </button>
      {/each}
    </div>

    {#if current}
      <div class="bg-surface-dark border border-surface-raised rounded-xl p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-text-primary">Key Override #{selected}</h3>
          <label class="inline-flex items-center gap-2 text-xs text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={(current.options & VIAL_KO_ENABLED) !== 0}
              onchange={(e) =>
                commit({
                  options: e.currentTarget.checked
                    ? current.options | VIAL_KO_ENABLED
                    : current.options & ~VIAL_KO_ENABLED,
                })}
              class="accent-accent-lime w-4 h-4"
            />
            Enabled
          </label>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onclick={() => openKeycodePickerFor((code) => void commit({ trigger: code }), `KO #${selected} Trigger`)}
            class="flex flex-col items-start gap-1 p-3 rounded-lg bg-surface-elevated border border-surface-raised hover:border-accent-cyan"
          >
            <span class="text-xs text-text-dimmed">Trigger Key</span>
            <span class="text-sm font-mono text-accent-cyan">{getKeycodeLabel(current.trigger)}</span>
          </button>
          <button
            onclick={() => openKeycodePickerFor((code) => void commit({ replacement: code }), `KO #${selected} Replacement`)}
            class="flex flex-col items-start gap-1 p-3 rounded-lg bg-surface-elevated border border-surface-raised hover:border-accent-cyan"
          >
            <span class="text-xs text-text-dimmed">Replacement Key</span>
            <span class="text-sm font-mono text-accent-lime">{getKeycodeLabel(current.replacement)}</span>
          </button>
        </div>

        {#each [
          ['triggerMods', 'Trigger Modifiers', current.triggerMods],
          ['negativeModMask', 'Negative Modifiers (must NOT be held)', current.negativeModMask],
          ['suppressedMods', 'Suppressed Modifiers', current.suppressedMods],
        ] as [field, title, mask]}
          <div class="space-y-1.5">
            <div class="text-xs text-text-muted font-medium">{title}</div>
            <div class="flex flex-wrap gap-1.5">
              {#each MOD_BITS as mb}
                {@const active = ((mask as number) & (1 << mb.bit)) !== 0}
                <button
                  onclick={() => commit({ [field as string]: (mask as number) ^ (1 << mb.bit) })}
                  class="px-2.5 py-1 rounded text-xs font-mono transition-colors
                         {active ? 'bg-[#e84b1a] text-white font-semibold' : 'bg-[#f3f5f8] border border-[#d2d8e0] text-[#4b5563] hover:text-[#14171c]'}"
                >
                  {mb.label}
                </button>
              {/each}
            </div>
          </div>
        {/each}

        <div class="space-y-1.5 pt-2 border-t border-surface-raised">
          <div class="text-xs text-text-muted font-medium">Active Layers</div>
          <div class="flex flex-wrap gap-1">
            {#each Array.from({ length: 16 }, (_, l) => l) as l}
              {@const active = (current.layers & (1 << l)) !== 0}
              <button
                onclick={() => commit({ layers: current.layers ^ (1 << l) })}
                class="w-7 h-7 rounded text-xs font-mono transition-colors
                       {active ? 'bg-accent-violet text-white font-semibold' : 'bg-surface-elevated text-text-dimmed'}"
              >
                {l}
              </button>
            {/each}
          </div>
        </div>

        <div class="space-y-1.5 pt-2 border-t border-surface-raised">
          <div class="text-xs text-text-muted font-medium">Options</div>
          {#each OPTION_FLAGS as opt}
            <label class="flex items-center gap-2 text-xs text-text-muted cursor-pointer">
              <input
                type="checkbox"
                checked={(current.options & opt.bit) !== 0}
                onchange={() => commit({ options: current.options ^ opt.bit })}
                class="accent-accent-cyan"
              />
              {opt.label}
            </label>
          {/each}
        </div>
      </div>
    {/if}
  {/if}
</div>
