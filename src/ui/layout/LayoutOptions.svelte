<script lang="ts">
  import { getDefinition, getLayoutOptions, setLayoutOptions, markDirty } from '../../store/app.svelte';
  import { decodeLayoutOptionFields, setLayoutOptionValue } from '../../core/kle-parser';
  import { Protocol } from '../../core/protocol';
  import { sendViaCommand } from '../../ble/dispatch';
  import { toast } from '../shared/Toast.svelte';

  const def = $derived(getDefinition());
  const options = $derived(getLayoutOptions() ?? 0);
  const hex = $derived('0x' + options.toString(16).padStart(8, '0').toUpperCase());
  const decodedFields = $derived(decodeLayoutOptionFields(def?.layouts.labels, options));

  async function commitOptions(next: number) {
    if (getLayoutOptions() === null) return;
    try {
      await sendViaCommand(Protocol.setLayoutOptions(next));
      setLayoutOptions(next);
      markDirty();
    } catch {
      toast('Failed to update layout options', 'error');
    }
  }

  async function toggleBit(bit: number) {
    await commitOptions((options ^ (1 << bit)) >>> 0);
  }

  async function changeNamedOption(optionIdx: number, nextValue: number) {
    const next = setLayoutOptionValue(def?.layouts.labels, options, optionIdx, nextValue);
    await commitOptions(next);
  }
</script>

<div class="p-4 max-w-2xl mx-auto">
  <div class="bg-surface-dark border border-surface-raised rounded-xl p-5 space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h3 class="text-sm font-semibold text-text-primary">Layout Options</h3>
        <p class="text-xs text-text-dimmed">Switch physical variants (ANSI/ISO, Split Backspace, Split Spacebar). Changes morph the Keymap view immediately.</p>
      </div>
      {#if getLayoutOptions() !== null}
        <code class="text-xs text-accent-cyan bg-accent-cyan/10 px-2.5 py-1 rounded-full font-mono">{hex}</code>
      {/if}
    </div>

    {#if getLayoutOptions() === null}
      <div class="p-8 text-center text-text-dimmed text-sm italic">
        <p>Configuration is not supported or not loaded for this device</p>
      </div>
    {:else if decodedFields.length > 0}
      <div class="space-y-3">
        {#each decodedFields as field}
          <div class="flex items-center justify-between gap-4 p-3 rounded-lg bg-surface-elevated border border-surface-raised">
            <span class="text-sm text-text-primary font-medium">{field.name}</span>
            {#if field.choices === null}
              <label class="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={field.value === 1}
                  onchange={(e) => changeNamedOption(field.index, e.currentTarget.checked ? 1 : 0)}
                  class="accent-accent-cyan w-4 h-4 cursor-pointer"
                />
                <span class="text-xs text-text-muted">{field.value === 1 ? 'Enabled' : 'Disabled'}</span>
              </label>
            {:else}
              <select
                value={field.value}
                onchange={(e) => changeNamedOption(field.index, Number(e.currentTarget.value))}
                class="px-3 py-1.5 rounded-lg bg-surface-dark border border-surface-raised text-sm text-text-primary"
              >
                {#each field.choices as choice, ci}
                  <option value={ci}>{choice}</option>
                {/each}
              </select>
            {/if}
          </div>
        {/each}
      </div>
    {:else}
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {#each Array.from({ length: 16 }, (_, i) => i) as i}
          <label class="flex items-center gap-1.5 text-sm text-text-muted cursor-pointer hover:text-text-primary transition-colors select-none">
            <input
              type="checkbox"
              checked={!!(options & (1 << i))}
              onchange={() => toggleBit(i)}
              class="accent-accent-cyan rounded cursor-pointer"
            />
            Option {i}
          </label>
        {/each}
      </div>
    {/if}
  </div>
</div>
