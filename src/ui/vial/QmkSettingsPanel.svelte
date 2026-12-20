<script lang="ts">
  import {
    getIsVial,
    getVialSupportedQsids,
    getVialQmkSettings,
    saveVialQmkSetting,
    resetAllVialQmkSettings,
  } from '../../store/vial.svelte';
  import { QMK_SETTINGS_TABS, type QmkSettingField } from '../../core/qmk-settings';
  import { toast } from '../shared/Toast.svelte';

  const isVial = $derived(getIsVial());
  const supported = $derived(new Set(getVialSupportedQsids()));
  const values = $derived(getVialQmkSettings());

  const visibleTabs = $derived(
    QMK_SETTINGS_TABS.map((tab) => ({
      ...tab,
      fields: tab.fields.filter((f) => supported.has(f.qsid)),
    })).filter((tab) => tab.fields.length > 0),
  );

  let activeTabIndex = $state(0);
  const currentTab = $derived(visibleTabs[activeTabIndex] ?? visibleTabs[0]);

  function getBool(f: Extract<QmkSettingField, { type: 'boolean' }>): boolean {
    const raw = values[f.qsid] ?? 0;
    const bit = f.bit ?? 0;
    return ((raw >>> bit) & 1) !== 0;
  }

  async function toggleBool(f: Extract<QmkSettingField, { type: 'boolean' }>, checked: boolean) {
    const raw = values[f.qsid] ?? 0;
    const bit = f.bit ?? 0;
    const next = checked ? (raw | (1 << bit)) >>> 0 : (raw & ~(1 << bit)) >>> 0;
    try {
      await saveVialQmkSetting(f.qsid, next);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update QMK setting', 'error');
    }
  }

  async function setInteger(f: Extract<QmkSettingField, { type: 'integer' }>, next: number) {
    const clamped = Math.max(f.min, Math.min(f.max, Math.round(next)));
    try {
      await saveVialQmkSetting(f.qsid, clamped);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update QMK setting', 'error');
    }
  }

  async function handleReset() {
    try {
      await resetAllVialQmkSettings();
      toast('QMK Settings reset to firmware defaults', 'success');
    } catch {
      toast('Reset failed', 'error');
    }
  }
</script>

<div class="p-4 h-full overflow-y-auto max-w-3xl mx-auto space-y-4">
  {#if !isVial || visibleTabs.length === 0}
    <div class="p-8 rounded-xl bg-surface-dark border border-surface-raised text-center text-sm text-text-dimmed italic">
      Connect a Vial v4+ keyboard with QMK Settings enabled to tune Tapping Term, Permissive Hold, Auto Shift, Combos, and Mouse Keys live.
    </div>
  {:else}
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap gap-1.5">
        {#each visibleTabs as tab, idx}
          <button
            onclick={() => (activeTabIndex = idx)}
            class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
                   {activeTabIndex === idx
                     ? 'bg-[#14171c] text-white font-semibold'
                     : 'bg-white border border-[#d2d8e0] text-[#4b5563] hover:text-[#14171c]'}"
          >
            {tab.name}
          </button>
        {/each}
      </div>

      <button
        onclick={handleReset}
        class="px-3 py-1.5 rounded-lg text-xs text-accent-red border border-accent-red/30 hover:bg-accent-red/10"
      >
        Reset Defaults
      </button>
    </div>

    {#if currentTab}
      <div class="bg-surface-dark border border-surface-raised rounded-xl p-5 space-y-3">
        <h3 class="text-sm font-semibold text-text-primary">{currentTab.name}</h3>
        {#each currentTab.fields as field}
          <div class="flex items-center justify-between gap-4 p-3 rounded-lg bg-surface-elevated border border-surface-raised">
            <span class="text-sm text-text-primary">{field.title}</span>
            {#if field.type === 'boolean'}
              <input
                type="checkbox"
                checked={getBool(field)}
                onchange={(e) => toggleBool(field, e.currentTarget.checked)}
                class="accent-accent-cyan w-4 h-4 cursor-pointer"
              />
            {:else}
              <input
                type="number"
                min={field.min}
                max={field.max}
                value={values[field.qsid] ?? 0}
                onchange={(e) => setInteger(field, Number(e.currentTarget.value))}
                class="w-28 px-2.5 py-1 rounded bg-surface-dark border border-surface-raised text-sm font-mono text-text-primary text-right"
              />
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  {/if}
</div>
