<script lang="ts">
  import Modal from '../shared/Modal.svelte';
  import {
    getDefinition,
    getSelectedTarget,
    setSelectedTarget,
    setKeycodeAt,
    setEncoderKeycode,
    markDirty,
  } from '../../store/app.svelte';
  import { getIsVial } from '../../store/vial.svelte';
  import { writeVialEncoder } from '../../device/vial';
  import {
    KEYCODES_BY_CATEGORY,
    CATEGORY_LABELS,
    buildCustomKeycodeEntries,
    encodeModKey,
    encodeModTap,
    encodeLayerTap,
    parseKeycodeExpression,
    keycodeLabel,
    QMK_MOD_LCTL,
    QMK_MOD_LSFT,
    QMK_MOD_LALT,
    QMK_MOD_LGUI,
    QMK_MOD_RMOD,
    type KeycodeCategory,
  } from '../../core/keycodes';
  import { Protocol } from '../../core/protocol';
  import { sendViaCommand } from '../../ble/dispatch';

  type PickerMode = 'catalog' | 'modwrap' | 'modtap' | 'layertap' | 'any';

  let search = $state('');
  let activeCategory = $state<KeycodeCategory>('basic');
  let mode = $state<PickerMode>('catalog');

  // Builder states — Ctrl starts checked so preview and UI match 100%
  let modCtrl = $state(true);
  let modShift = $state(false);
  let modAlt = $state(false);
  let modGui = $state(false);
  let modRight = $state(false);
  let builderBaseCode = $state(0x0029); // KC_ESCAPE (classic Mod-Tap default)
  let builderBaseSearch = $state('');
  let builderLayer = $state(1);
  let anyExpr = $state('');
  let anyError = $state('');

  const selectedTarget = $derived(getSelectedTarget());
  const definition = $derived(getDefinition());
  const isVial = $derived(getIsVial());

  // Always reset picker mode to Keycodes catalog when opened for a new target
  $effect(() => {
    if (selectedTarget !== null) {
      mode = 'catalog';
      search = '';
      builderBaseSearch = '';
      anyError = '';
    }
  });

  const dynamicCustomEntries = $derived.by(() => {
    const defCustom = buildCustomKeycodeEntries(definition?.customKeycodes);
    return defCustom.length > 0 ? defCustom : KEYCODES_BY_CATEGORY.custom;
  });

  const allEntries = $derived.by(() => {
    const cats = Object.keys(CATEGORY_LABELS) as KeycodeCategory[];
    return cats.flatMap((c) => (c === 'custom' ? dynamicCustomEntries : KEYCODES_BY_CATEGORY[c]));
  });

  // Put most-used tap keys (ESC, SPACE, ENTER, BSPACE, TAB, DEL) first for Mod-Tap / Layer-Tap
  const PRIORITY_BASE_CODES = [0x0029, 0x002c, 0x0028, 0x002a, 0x002b, 0x004c];
  const basicKeyList = $derived.by(() => {
    const list = KEYCODES_BY_CATEGORY.basic.filter((k) => k.code >= 0x0004 && k.code <= 0xff);
    const priority = PRIORITY_BASE_CODES
      .map((c) => list.find((k) => k.code === c))
      .filter((k): k is (typeof list)[number] => Boolean(k));
    const rest = list.filter((k) => !PRIORITY_BASE_CODES.includes(k.code));
    const ordered = [...priority, ...rest];
    const q = builderBaseSearch.trim().toLowerCase();
    if (!q) return ordered;
    return ordered.filter((k) => k.label.toLowerCase().includes(q) || k.code.toString(16).includes(q));
  });

  const filteredEntries = $derived.by(() => {
    const q = search.toLowerCase().trim();
    if (!q) return [];
    return allEntries.filter(
      (e) =>
        e.label.toLowerCase().includes(q) ||
        (e.title?.toLowerCase().includes(q) ?? false) ||
        e.code.toString(16).includes(q),
    );
  });

  const categoryEntries = $derived(
    activeCategory === 'custom' ? dynamicCustomEntries : KEYCODES_BY_CATEGORY[activeCategory],
  );

  const isSearching = $derived(search.trim().length > 0);
  const categories = Object.keys(CATEGORY_LABELS) as KeycodeCategory[];

  const computedModMask = $derived(
    (modCtrl ? QMK_MOD_LCTL : 0) |
      (modShift ? QMK_MOD_LSFT : 0) |
      (modAlt ? QMK_MOD_LALT : 0) |
      (modGui ? QMK_MOD_LGUI : 0) |
      (modRight ? QMK_MOD_RMOD : 0),
  );

  const hasValidMod = $derived((computedModMask & 0x0f) !== 0);

  const builderPreviewCode = $derived.by(() => {
    if (mode === 'modwrap') return hasValidMod ? encodeModKey(computedModMask, builderBaseCode) : builderBaseCode;
    if (mode === 'modtap') return hasValidMod ? encodeModTap(computedModMask, builderBaseCode) : builderBaseCode;
    if (mode === 'layertap') return encodeLayerTap(builderLayer, builderBaseCode);
    return builderBaseCode;
  });

  const modalTitle = $derived(
    selectedTarget?.type === 'callback' && selectedTarget.title
      ? selectedTarget.title
      : 'Keycode Picker',
  );

  async function commitCode(code: number) {
    const target = selectedTarget;
    if (!target) return;

    setSelectedTarget(null);
    search = '';
    anyExpr = '';
    anyError = '';

    if (target.type === 'callback') {
      target.onPick(code);
      return;
    }

    try {
      if (target.type === 'key') {
        await sendViaCommand(Protocol.setKeycode(target.layer, target.row, target.col, code >> 8, code & 0xff));
        setKeycodeAt(target.layer, target.row, target.col, code);
      } else if (target.type === 'encoder') {
        if (isVial) {
          await writeVialEncoder(target.layer, target.id, target.cw ? 1 : 0, code);
        } else {
          await sendViaCommand(Protocol.setEncoderKeycode(target.layer, target.id, target.cw ? 1 : 0, code >> 8, code & 0xff));
        }
        setEncoderKeycode(target.layer, target.id, target.cw, code);
      }
      markDirty();
    } catch (err) {
      console.error('Failed to update keycode', err);
    }
  }

  function applyAnyExpression() {
    const parsed = parseKeycodeExpression(anyExpr, definition?.customKeycodes);
    if (parsed === null) {
      anyError = 'Unrecognized QMK expression or hex code. Examples: 0x422C, LCTL_T(KC_ESC), LT(1, KC_SPC), LCTL(KC_C), TD(0)';
      return;
    }
    anyError = '';
    void commitCode(parsed);
  }

  function close() {
    setSelectedTarget(null);
    search = '';
    anyError = '';
  }

  function labelWithoutPrefix(label: string): string {
    const p = label.replace(/^KC_/, '');
    return p.length < label.length ? p : label;
  }

  function hexStr(code: number): string {
    return `0x${code.toString(16).toUpperCase().padStart(4, '0')}`;
  }
</script>

<Modal show={selectedTarget !== null} title={modalTitle} onclose={close}>
  <div class="flex flex-col gap-3">
    <!-- Mode switcher -->
    <div class="flex flex-wrap gap-1 border-b border-surface-raised pb-2">
      {#each [
        ['catalog', 'Keycodes'],
        ['modwrap', 'Mod + Key'],
        ['modtap', 'Mod-Tap (MT)'],
        ['layertap', 'Layer-Tap (LT)'],
        ['any', 'ANY / Hex'],
      ] as [id, label]}
        <button
          onclick={() => { mode = id as PickerMode; anyError = ''; }}
          class="px-2.5 py-1 rounded-lg text-xs font-medium transition-colors
                 {mode === id
                   ? 'bg-accent-violet/20 text-accent-violet border border-accent-violet/40'
                   : 'text-text-muted hover:text-text-primary hover:bg-surface-elevated'}"
        >
          {label}
        </button>
      {/each}
    </div>

    {#if mode === 'catalog'}
      <input
        type="text"
        bind:value={search}
        placeholder="Search by label, description, or hex code..."
        class="w-full px-4 py-2 bg-[var(--air-surface)] border border-[#1f3554] rounded-[var(--air-radius-md)] text-[var(--air-text-primary)] text-sm
               placeholder:text-[var(--air-text-dimmed)] focus:outline-none focus:border-[var(--air-cyan)] focus:ring-2 focus:ring-[var(--air-cyan)]/20 transition-colors"
      />

      {#if !isSearching}
        <div class="flex flex-wrap gap-1">
          {#each categories as cat}
            <button
              onclick={() => (activeCategory = cat)}
              class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors
                     {activeCategory === cat
                       ? 'bg-[var(--air-cyan)] text-[#060912] shadow-sm'
                       : 'bg-[var(--air-surface)] text-[var(--air-text-muted)] hover:text-[var(--air-text-primary)] hover:bg-[var(--air-raised)]'}"
            >
              {CATEGORY_LABELS[cat]}
            </button>
          {/each}
        </div>

        <div class="grid gap-1.5 max-h-[45vh] overflow-y-auto pr-1" style="grid-template-columns: repeat(auto-fill, minmax(84px, 1fr))">
          {#each categoryEntries as entry (entry.code)}
            <button
              onclick={() => commitCode(entry.code)}
              title={entry.title ?? entry.label}
              class="flex flex-col items-center justify-center p-2 bg-[var(--air-surface)] border border-[#1f3554] rounded-[var(--air-radius-md)]
                     hover:border-[var(--air-cyan)] hover:bg-[var(--air-raised)] transition-colors text-center gap-0.5"
            >
              <span class="text-[var(--air-text-primary)] text-xs font-medium truncate max-w-full">{labelWithoutPrefix(entry.label)}</span>
              <span class="text-[var(--air-text-dimmed)] text-[10px] font-mono">{hexStr(entry.code)}</span>
            </button>
          {/each}
        </div>
      {:else if filteredEntries.length > 0}
        <div class="grid gap-1.5 max-h-[45vh] overflow-y-auto pr-1" style="grid-template-columns: repeat(auto-fill, minmax(84px, 1fr))">
          {#each filteredEntries as entry (entry.code)}
            <button
              onclick={() => commitCode(entry.code)}
              title={entry.title ?? entry.label}
              class="flex flex-col items-center justify-center p-2 bg-[var(--air-surface)] border border-[#1f3554] rounded-[var(--air-radius-md)]
                     hover:border-[var(--air-cyan)] hover:bg-[var(--air-raised)] transition-colors text-center gap-0.5"
            >
              <span class="text-[var(--air-text-primary)] text-xs font-medium truncate max-w-full">{labelWithoutPrefix(entry.label)}</span>
              <span class="text-[var(--air-text-dimmed)] text-[10px] font-mono">{hexStr(entry.code)}</span>
            </button>
          {/each}
        </div>
      {:else}
        <div class="text-center py-8 text-[var(--air-text-dimmed)] text-sm">No keycodes found</div>
      {/if}

    {:else if mode === 'modwrap' || mode === 'modtap'}
      <div class="space-y-3">
        <p class="text-xs text-text-muted">
          {mode === 'modtap'
            ? 'Hold acts as the selected modifier(s); tap sends the chosen basic key (QMK Mod-Tap).'
            : 'Sends a basic keychord together with modifier(s) (e.g. Ctrl+Shift+C).'}
        </p>

        <div class="flex flex-wrap gap-2">
          <label class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-surface-raised cursor-pointer">
            <input type="checkbox" bind:checked={modCtrl} class="accent-accent-cyan" /> Ctrl
          </label>
          <label class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-surface-raised cursor-pointer">
            <input type="checkbox" bind:checked={modShift} class="accent-accent-cyan" /> Shift
          </label>
          <label class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-surface-raised cursor-pointer">
            <input type="checkbox" bind:checked={modAlt} class="accent-accent-cyan" /> Alt
          </label>
          <label class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-surface-raised cursor-pointer">
            <input type="checkbox" bind:checked={modGui} class="accent-accent-cyan" /> GUI
          </label>
          <label class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-surface-raised cursor-pointer">
            <input type="checkbox" bind:checked={modRight} class="accent-accent-violet" /> Right-side
          </label>
        </div>

        <div class="space-y-1.5">
          <div class="text-xs text-text-muted">Base Key</div>
          <input
            type="text"
            bind:value={builderBaseSearch}
            placeholder="Filter base key (ESCAPE, SPACE, A, ENTER)..."
            class="w-full px-3 py-1.5 rounded-lg bg-surface-dark border border-surface-raised text-xs text-text-primary"
          />
          <select
            bind:value={builderBaseCode}
            class="w-full px-3 py-2 rounded-lg bg-surface-dark border border-surface-raised text-text-primary text-sm"
          >
            {#each basicKeyList as k}
              <option value={k.code}>{k.label} ({hexStr(k.code)})</option>
            {/each}
          </select>
        </div>

        <div class="flex items-center justify-between p-3 rounded-lg bg-surface-elevated border border-surface-raised">
          <div>
            <div class="text-xs text-text-dimmed">Resulting Keycode</div>
            {#if hasValidMod}
              <div class="text-sm font-mono text-accent-cyan">
                {keycodeLabel(builderPreviewCode, definition?.customKeycodes)} &middot; {hexStr(builderPreviewCode)}
              </div>
            {:else}
              <div class="text-xs text-amber-400">Select at least one modifier above</div>
            {/if}
          </div>
          <button
            onclick={() => commitCode(builderPreviewCode)}
            disabled={!hasValidMod}
            class="px-4 py-2 rounded-lg bg-accent-cyan text-bg-dark text-xs font-semibold hover:opacity-90 disabled:opacity-40"
          >
            Assign
          </button>
        </div>
      </div>

    {:else if mode === 'layertap'}
      <div class="space-y-3">
        <p class="text-xs text-text-muted">
          Hold activates the target layer momentarily; tap sends the chosen basic key (QMK Layer-Tap <code>LT(layer, kc)</code>).
        </p>
        <div class="grid grid-cols-2 gap-3">
          <label class="block text-xs text-text-muted">
            Layer (0–15)
            <input
              type="number"
              min="0"
              max="15"
              bind:value={builderLayer}
              class="mt-1 w-full px-3 py-2 rounded-lg bg-surface-dark border border-surface-raised text-text-primary text-sm"
            />
          </label>
          <label class="block text-xs text-text-muted">
            Tap Key
            <select
              bind:value={builderBaseCode}
              class="mt-1 w-full px-3 py-2 rounded-lg bg-surface-dark border border-surface-raised text-text-primary text-sm"
            >
              {#each basicKeyList as k}
                <option value={k.code}>{k.label}</option>
              {/each}
            </select>
          </label>
        </div>
        <div class="flex items-center justify-between p-3 rounded-lg bg-surface-elevated border border-surface-raised">
          <div>
            <div class="text-xs text-text-dimmed">Resulting Keycode</div>
            <div class="text-sm font-mono text-accent-cyan">
              {keycodeLabel(builderPreviewCode, definition?.customKeycodes)} &middot; {hexStr(builderPreviewCode)}
            </div>
          </div>
          <button
            onclick={() => commitCode(builderPreviewCode)}
            class="px-4 py-2 rounded-lg bg-accent-cyan text-bg-dark text-xs font-semibold hover:opacity-90"
          >
            Assign
          </button>
        </div>
      </div>

    {:else if mode === 'any'}
      <div class="space-y-3">
        <p class="text-xs text-text-muted">
          Enter any QMK expression (<code>LCTL_T(KC_ESC)</code>, <code>LT(2, KC_SPC)</code>, <code>LCTL(LSFT(KC_P))</code>, <code>TD(0)</code>, <code>M1</code>) or raw 16-bit hex (<code>0x422C</code>).
        </p>
        <div class="flex gap-2">
          <input
            type="text"
            bind:value={anyExpr}
            onkeydown={(e) => { if (e.key === 'Enter') applyAnyExpression(); }}
            placeholder="e.g. LCTL_T(KC_ESC) or 0x422C"
            class="flex-1 px-3 py-2 rounded-lg bg-surface-dark border border-surface-raised text-text-primary text-sm font-mono"
          />
          <button
            onclick={applyAnyExpression}
            class="px-4 py-2 rounded-lg bg-accent-cyan text-bg-dark text-xs font-semibold hover:opacity-90"
          >
            Apply
          </button>
        </div>
        {#if anyError}
          <p class="text-xs text-accent-red">{anyError}</p>
        {/if}
      </div>
    {/if}
  </div>
</Modal>
