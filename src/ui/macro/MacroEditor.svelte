<script lang="ts">
  import {
    getMacroCount,
    getMacroBytes,
    getMacroBuffer,
    setMacroBuffer,
    openKeycodePickerFor,
    getKeycodeLabel,
    markSaved,
  } from '../../store/app.svelte';
  import { getIsVial } from '../../store/vial.svelte';
  import {
    decodeMacroBuffer,
    encodeMacroBuffer,
    formatMacroPreview,
    type MacroAction,
    type MacroFormat,
  } from '../../core/macros';
  import { sendViaCommand } from '../../ble/dispatch';
  import { Protocol } from '../../core/protocol';
  import { toast } from '../shared/Toast.svelte';

  let selectedSlot = $state(0);
  let showHex = $state(false);
  let recording = $state(false);
  let saving = $state(false);
  let dirty = $state(false);

  const count = $derived(getMacroCount() ?? 0);
  const totalBytes = $derived(getMacroBytes() ?? 0);
  const buffer = $derived(getMacroBuffer() ?? []);
  const isVial = $derived(getIsVial());
  const format = $derived<MacroFormat>(isVial ? 'vial' : 'via-v2');

  let draftMacros = $state<MacroAction[][]>([]);

  $effect(() => {
    if (count > 0 && buffer.length > 0 && !dirty) {
      draftMacros = decodeMacroBuffer(buffer, count, format);
    } else if (count === 0) {
      draftMacros = [];
    }
  });

  const currentActions = $derived(draftMacros[selectedSlot] ?? []);

  const encodedByteCount = $derived.by(() => {
    try {
      return encodeMacroBuffer(draftMacros, count, Math.max(totalBytes, 65535), format)
        .reduce((lastNonZero, b, idx) => (b !== 0 ? idx + 1 : lastNonZero), count);
    } catch {
      return totalBytes + 1;
    }
  });

  function updateSlot(next: MacroAction[]) {
    draftMacros = draftMacros.map((m, i) => (i === selectedSlot ? next : m));
    dirty = true;
  }

  function addText() {
    updateSlot([...currentActions, { type: 'text', text: '' }]);
  }

  function addDelay() {
    updateSlot([...currentActions, { type: 'delay', ms: 50 }]);
  }

  function addKeyAction(kind: 'tap' | 'down' | 'up') {
    openKeycodePickerFor((code) => {
      updateSlot([...currentActions, { type: kind, keycode: code }]);
    }, `Select Keycode for Macro ${kind.toUpperCase()}`);
  }

  function pickKeyForIndex(idx: number) {
    const act = currentActions[idx];
    if (!act || (act.type !== 'tap' && act.type !== 'down' && act.type !== 'up')) return;
    openKeycodePickerFor((code) => {
      updateSlot(currentActions.map((a, i) => (i === idx && a.type !== 'text' && a.type !== 'delay' ? { ...a, keycode: code } : a)));
    }, 'Replace Macro Keycode');
  }

  function removeStep(idx: number) {
    updateSlot(currentActions.filter((_, i) => i !== idx));
  }

  function moveStep(idx: number, delta: -1 | 1) {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= currentActions.length) return;
    const copy = [...currentActions];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item!);
    updateSlot(copy);
  }

  function clearSlot() {
    updateSlot([]);
  }

  // Live Keystroke Recorder (maps browser KeyboardEvent.code -> USB HID usage)
  const BROWSER_CODE_TO_HID: Record<string, number> = {
    Enter: 0x28, Escape: 0x29, Backspace: 0x2a, Tab: 0x2b, Space: 0x2c,
    Minus: 0x2d, Equal: 0x2e, BracketLeft: 0x2f, BracketRight: 0x30, Backslash: 0x31,
    Semicolon: 0x33, Quote: 0x34, Backquote: 0x35, Comma: 0x36, Period: 0x37, Slash: 0x38,
    CapsLock: 0x39, Delete: 0x4c, ArrowRight: 0x4f, ArrowLeft: 0x50, ArrowDown: 0x51, ArrowUp: 0x52,
    ControlLeft: 0xe0, ShiftLeft: 0xe1, AltLeft: 0xe2, MetaLeft: 0xe3,
    ControlRight: 0xe4, ShiftRight: 0xe5, AltRight: 0xe6, MetaRight: 0xe7,
  };

  function browserCodeToHid(code: string): number | null {
    if (BROWSER_CODE_TO_HID[code] !== undefined) return BROWSER_CODE_TO_HID[code]!;
    if (/^Key[A-Z]$/.test(code)) return 0x04 + (code.charCodeAt(3) - 65);
    if (/^Digit[1-9]$/.test(code)) return 0x1e + (Number(code[5]) - 1);
    if (code === 'Digit0') return 0x27;
    const fn = /^F(\d+)$/.exec(code);
    if (fn) {
      const n = Number(fn[1]);
      if (n >= 1 && n <= 12) return 0x3a + (n - 1);
    }
    return null;
  }

  function handleRecordKey(e: KeyboardEvent, kind: 'down' | 'up') {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();
    const hid = browserCodeToHid(e.code);
    if (hid === null) return;
    updateSlot([...currentActions, { type: kind, keycode: hid }]);
  }

  async function saveAllMacros() {
    saving = true;
    try {
      const encoded = encodeMacroBuffer(draftMacros, count, totalBytes, format);
      for (let offset = 0; offset < totalBytes; offset += 28) {
        const chunkSize = Math.min(28, totalBytes - offset);
        const chunk = encoded.slice(offset, offset + chunkSize);
        await sendViaCommand(Protocol.setMacroBuffer(offset, chunk));
      }
      setMacroBuffer(encoded);
      dirty = false;
      markSaved();
      toast('Macros saved to keyboard', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save macros', 'error');
    } finally {
      saving = false;
    }
  }

  function discardDraft() {
    draftMacros = decodeMacroBuffer(buffer, count, format);
    dirty = false;
  }

  function hexByte(b: number): string {
    return b.toString(16).padStart(2, '0').toUpperCase();
  }
</script>

<svelte:window
  onkeydown={(e) => handleRecordKey(e, 'down')}
  onkeyup={(e) => handleRecordKey(e, 'up')}
/>

<div class="flex flex-col h-full gap-4 p-4 overflow-y-auto">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="text-sm text-text-muted">
      {count} macro{count !== 1 ? 's' : ''} &middot; {encodedByteCount} / {totalBytes} bytes
      <span class="ml-1.5 px-2 py-0.5 rounded bg-surface-raised text-[11px] font-mono text-accent-cyan">
        {format === 'vial' ? 'Vial v5' : 'VIA v2'}
      </span>
    </div>
    {#if count > 0}
      <div class="flex items-center gap-2">
        <button
          onclick={() => (showHex = !showHex)}
          class="px-2.5 py-1 rounded-lg text-xs bg-surface-raised text-text-muted hover:text-text-primary"
        >
          {showHex ? 'Visual Builder' : 'Raw Hex'}
        </button>
        {#if dirty}
          <button
            onclick={discardDraft}
            class="px-3 py-1 rounded-lg text-xs bg-surface-raised text-text-muted hover:text-text-primary"
          >
            Discard
          </button>
          <button
            onclick={saveAllMacros}
            disabled={saving || encodedByteCount > totalBytes}
            class="px-3.5 py-1 rounded-lg text-xs font-semibold bg-accent-cyan text-bg-dark disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Macros'}
          </button>
        {/if}
      </div>
    {/if}
  </div>

  {#if getMacroCount() === null}
    <div class="flex-1 flex items-center justify-center p-8 text-center text-text-dimmed text-sm italic">
      <p>Configuration is not supported or not loaded for this device</p>
    </div>
  {:else if count === 0}
    <div class="flex-1 flex items-center justify-center">
      <p class="text-text-dimmed text-sm">No macros defined in firmware</p>
    </div>
  {:else}
    <!-- Slot Selector -->
    <div class="flex gap-1.5 flex-wrap">
      {#each Array(count) as _, i}
        {@const slotLen = draftMacros[i]?.length ?? 0}
        <button
          onclick={() => { selectedSlot = i; recording = false; }}
          class="rounded-full px-3 py-1 text-xs font-mono transition-colors
                 {i === selectedSlot
                   ? 'bg-accent-cyan text-bg-dark shadow-sm font-semibold'
                   : slotLen > 0
                     ? 'bg-surface-elevated text-accent-lime border border-accent-lime/30'
                     : 'bg-surface-raised text-text-muted hover:text-text-primary'}"
        >
          M{i}
        </button>
      {/each}
    </div>

    {#if showHex}
      <div class="bg-surface-dark border border-surface-raised rounded-xl p-3 font-mono text-xs overflow-auto">
        <div class="grid grid-cols-[auto_repeat(16,1fr)] gap-x-2 gap-y-0.5">
          {#each Array(Math.ceil(buffer.length / 16)) as _, row}
            {@const rowBytes = buffer.slice(row * 16, row * 16 + 16)}
            <span class="text-text-dimmed select-none">{(row * 16).toString(16).padStart(4, '0').toUpperCase()}</span>
            {#each rowBytes as b}
              <span class={b === 0 ? 'text-text-dimmed' : 'text-accent-cyan'}>{hexByte(b)}</span>
            {/each}
          {/each}
        </div>
      </div>
    {:else}
      <!-- Action Toolbar -->
      <div class="flex flex-wrap items-center gap-2 bg-surface-dark border border-surface-raised rounded-xl p-3">
        <button onclick={addText} class="px-3 py-1.5 rounded-lg text-xs bg-surface-raised text-text-primary hover:bg-surface-elevated">
          + Text
        </button>
        <button onclick={() => addKeyAction('tap')} class="px-3 py-1.5 rounded-lg text-xs bg-surface-raised text-text-primary hover:bg-surface-elevated">
          + Tap Key
        </button>
        <button onclick={() => addKeyAction('down')} class="px-3 py-1.5 rounded-lg text-xs bg-surface-raised text-text-primary hover:bg-surface-elevated">
          + Key Down
        </button>
        <button onclick={() => addKeyAction('up')} class="px-3 py-1.5 rounded-lg text-xs bg-surface-raised text-text-primary hover:bg-surface-elevated">
          + Key Up
        </button>
        <button onclick={addDelay} class="px-3 py-1.5 rounded-lg text-xs bg-surface-raised text-text-primary hover:bg-surface-elevated">
          + Delay
        </button>
        <div class="flex-1"></div>
        <button
          onclick={() => (recording = !recording)}
          class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
                 {recording ? 'bg-accent-red text-white animate-pulse' : 'bg-accent-violet/20 text-accent-violet hover:bg-accent-violet/30'}"
        >
          {recording ? 'Stop Recording' : 'Record Keys'}
        </button>
        <button onclick={clearSlot} class="px-2.5 py-1.5 rounded-lg text-xs text-accent-red hover:bg-accent-red/10">
          Clear
        </button>
      </div>

      <!-- Preview -->
      <div class="text-xs text-text-dimmed font-mono px-1 truncate">
        M{selectedSlot}: {formatMacroPreview(currentActions)}
      </div>

      <!-- Step List -->
      <div class="flex-1 space-y-2 overflow-y-auto">
        {#if currentActions.length === 0}
          <div class="p-8 text-center rounded-xl border border-dashed border-surface-raised text-xs text-text-dimmed">
            Empty macro slot. Add actions above or click <strong>Record Keys</strong> to capture live keystrokes.
          </div>
        {:else}
          {#each currentActions as act, idx}
            <div class="flex items-center gap-2 bg-surface-dark border border-surface-raised rounded-xl p-2.5">
              <span class="text-[11px] font-mono text-text-dimmed w-6 text-center">{idx + 1}</span>
              <span class="px-2 py-0.5 rounded text-[11px] font-semibold uppercase
                {act.type === 'text' ? 'bg-accent-cyan/15 text-accent-cyan'
                  : act.type === 'delay' ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-accent-violet/15 text-accent-violet'}">
                {act.type}
              </span>

              {#if act.type === 'text'}
                <input
                  type="text"
                  value={act.text}
                  oninput={(e) => {
                    const val = e.currentTarget.value;
                    updateSlot(currentActions.map((a, i) => (i === idx ? { type: 'text', text: val } : a)));
                  }}
                  placeholder="Type text string..."
                  class="flex-1 px-2.5 py-1 rounded bg-surface-elevated border border-surface-raised text-sm font-mono text-text-primary"
                />
              {:else if act.type === 'delay'}
                <input
                  type="number"
                  min="0"
                  max="65000"
                  value={act.ms}
                  oninput={(e) => {
                    const val = Number(e.currentTarget.value);
                    updateSlot(currentActions.map((a, i) => (i === idx ? { type: 'delay', ms: val } : a)));
                  }}
                  class="w-28 px-2.5 py-1 rounded bg-surface-elevated border border-surface-raised text-sm font-mono text-text-primary"
                />
                <span class="text-xs text-text-dimmed">ms</span>
                <div class="flex-1"></div>
              {:else}
                <button
                  onclick={() => pickKeyForIndex(idx)}
                  class="px-3 py-1 rounded-lg bg-surface-elevated border border-surface-raised text-xs font-mono text-accent-cyan hover:border-accent-cyan"
                >
                  {getKeycodeLabel(act.keycode)}
                </button>
                <div class="flex-1"></div>
              {/if}

              <button onclick={() => moveStep(idx, -1)} disabled={idx === 0} class="px-1.5 py-1 text-xs text-text-muted disabled:opacity-30" title="Move up">&uarr;</button>
              <button onclick={() => moveStep(idx, 1)} disabled={idx === currentActions.length - 1} class="px-1.5 py-1 text-xs text-text-muted disabled:opacity-30" title="Move down">&darr;</button>
              <button onclick={() => removeStep(idx)} class="px-2 py-1 text-xs text-accent-red hover:bg-accent-red/10 rounded" title="Delete">&times;</button>
            </div>
          {/each}
        {/if}
      </div>
    {/if}
  {/if}
</div>
