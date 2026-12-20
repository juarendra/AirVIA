<script lang="ts">
  import { getIsVial, getVialTapDances, saveVialTapDance } from '../../store/vial.svelte';
  import { getKeycodeLabel, openKeycodePickerFor } from '../../store/app.svelte';
  import type { VialTapDanceEntry } from '../../core/vial-protocol';
  import { toast } from '../shared/Toast.svelte';

  const isVial = $derived(getIsVial());
  const entries = $derived(getVialTapDances());
  let selected = $state(0);
  let saving = $state(false);

  const current = $derived(entries[selected]);

  async function updateField(patch: Partial<VialTapDanceEntry>) {
    if (!current) return;
    saving = true;
    try {
      await saveVialTapDance(selected, { ...current, ...patch });
      toast(`TD(${selected}) updated`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save Tap Dance', 'error');
    } finally {
      saving = false;
    }
  }

  function pickFor(field: 'onTap' | 'onHold' | 'onDoubleTap' | 'onTapHold', label: string) {
    openKeycodePickerFor((code) => {
      void updateField({ [field]: code });
    }, `TD(${selected}) — ${label}`);
  }
</script>

<div class="p-4 h-full overflow-y-auto max-w-3xl mx-auto space-y-4">
  {#if !isVial || entries.length === 0}
    <div class="p-8 rounded-xl bg-surface-dark border border-surface-raised text-center text-sm text-text-dimmed italic">
      Connect a Vial keyboard (USB WebHID or Demo Vial65) with Tap Dance enabled to edit dynamic Tap Dance entries.
    </div>
  {:else}
    <div class="flex flex-wrap gap-1.5">
      {#each entries as td, i}
        {@const used = td.onTap || td.onHold || td.onDoubleTap || td.onTapHold}
        <button
          onclick={() => (selected = i)}
          class="px-3 py-1 rounded-full text-xs font-mono transition-colors
                 {selected === i
                   ? 'bg-accent-cyan text-bg-dark font-semibold'
                   : used
                     ? 'bg-surface-elevated text-accent-lime border border-accent-lime/30'
                     : 'bg-surface-raised text-text-muted hover:text-text-primary'}"
        >
          TD({i})
        </button>
      {/each}
    </div>

    {#if current}
      <div class="bg-surface-dark border border-surface-raised rounded-xl p-5 space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-sm font-semibold text-text-primary">Tap Dance Slot TD({selected})</h3>
            <p class="text-xs text-text-dimmed">Assign <code>TD({selected})</code> in the Keymap tab to use this slot.</p>
          </div>
          {#if saving}
            <span class="text-xs text-accent-cyan">Writing...</span>
          {/if}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {#each [
            ['onTap', 'On Tap', current.onTap],
            ['onHold', 'On Hold', current.onHold],
            ['onDoubleTap', 'On Double Tap', current.onDoubleTap],
            ['onTapHold', 'On Tap + Hold', current.onTapHold],
          ] as [field, label, code]}
            <button
              onclick={() => pickFor(field as 'onTap' | 'onHold' | 'onDoubleTap' | 'onTapHold', label as string)}
              class="flex flex-col items-start gap-1 p-3 rounded-lg bg-surface-elevated border border-surface-raised hover:border-accent-cyan text-left transition-colors"
            >
              <span class="text-xs text-text-dimmed">{label}</span>
              <span class="text-sm font-mono text-accent-cyan">{getKeycodeLabel(code as number)}</span>
            </button>
          {/each}
        </div>

        <div class="flex items-center gap-3 pt-2 border-t border-surface-raised">
          <label class="text-xs text-text-muted flex items-center gap-2">
            Tapping Term (ms):
            <input
              type="number"
              min="50"
              max="2000"
              value={current.tappingTerm}
              onchange={(e) => updateField({ tappingTerm: Number(e.currentTarget.value) })}
              class="w-24 px-2.5 py-1 rounded bg-surface-elevated border border-surface-raised text-sm font-mono text-text-primary"
            />
          </label>
          <div class="flex-1"></div>
          <button
            onclick={() => updateField({ onTap: 0, onHold: 0, onDoubleTap: 0, onTapHold: 0, tappingTerm: 200 })}
            class="px-3 py-1.5 rounded-lg text-xs text-accent-red hover:bg-accent-red/10"
          >
            Clear Slot
          </button>
        </div>
      </div>
    {/if}
  {/if}
</div>
