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
      <span class="ml-1.5 px-2 py-0.5 rounded bg-white border border-[#d2d8e0] text-[11px] font-mono font-semibold text-[#e84b1a]">
        {format === 'vial' ? 'Vial v5' : 'VIA v2'}
      </span>
    </div>
    {#if count > 0}
      <div class="flex items-center gap-2">
        <button
          onclick={() => (showHex = !showHex)}
          class="px-2.5 py-1 rounded-md text-xs font-medium bg-white border border-[#c7cfd9] text-[#14171c] hover:border-[#14171c] transition-colors"
        >
          {showHex ? 'Visual Builder' : 'Raw Hex'}
        </button>
        {#if dirty}
          <button
            onclick={discardDraft}
            class="px-3 py-1 rounded-md text-xs font-medium bg-white border border-[#c7cfd9] text-[#4b5563] hover:text-[#14171c] hover:border-[#14171c] transition-colors"
          >
            Discard
          </button>
          <button
            onclick={saveAllMacros}
            disabled={saving || encodedByteCount > totalBytes}
            class="px-3.5 py-1 rounded-md text-xs font-semibold bg-[#e84b1a] text-white hover:bg-[#d14014] disabled:opacity-50"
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
                   ? 'bg-[#14171c] text-white font-semibold'
                   : slotLen > 0
                     ? 'bg-[#dcfce7] text-[#15803d] border border-[#86efac]'
                     : 'bg-white border border-[#d2d8e0] text-[#4b5563] hover:text-[#14171c]'}"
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
      <div class="flex flex-wrap items-center gap-2 bg-white border border-[#d2d8e0] rounded-lg p-3 shadow-[0_1px_2px_rgba(20,23,28,0.04)]">
        <button onclick={addText} class="px-3 py-1.5 rounded-md text-xs font-medium bg-[#f3f5f8] border border-[#d2d8e0] text-[#14171c] hover:bg-white hover:border-[#14171c] transition-colors">
          + Text
        </button>
        <button onclick={() => addKeyAction('tap')} class="px-3 py-1.5 rounded-md text-xs font-medium bg-[#f3f5f8] border border-[#d2d8e0] text-[#14171c] hover:bg-white hover:border-[#14171c] transition-colors">
          + Tap Key
        </button>
        <button onclick={() => addKeyAction('down')} class="px-3 py-1.5 rounded-md text-xs font-medium bg-[#f3f5f8] border border-[#d2d8e0] text-[#14171c] hover:bg-white hover:border-[#14171c] transition-colors">
          + Key Down
        </button>
        <button onclick={() => addKeyAction('up')} class="px-3 py-1.5 rounded-md text-xs font-medium bg-[#f3f5f8] border border-[#d2d8e0] text-[#14171c] hover:bg-white hover:border-[#14171c] transition-colors">
          + Key Up
        </button>
        <button onclick={addDelay} class="px-3 py-1.5 rounded-md text-xs font-medium bg-[#f3f5f8] border border-[#d2d8e0] text-[#14171c] hover:bg-white hover:border-[#14171c] transition-colors">
          + Delay
        </button>
        <div class="flex-1"></div>
        <button
          onclick={() => (recording = !recording)}
          class="px-3 py-1.5 rounded-md text-xs font-medium transition-colors
                 {recording ? 'bg-[#c82829] text-white animate-pulse' : 'bg-[#eff6ff] border border-[#bfdbfe] text-[#1d4ed8] hover:bg-[#dbeafe]'}"
        >
          {recording ? 'Stop Recording' : 'Record Keys'}
        </button>
        <button onclick={clearSlot} class="px-2.5 py-1.5 rounded-md text-xs font-medium text-[#c82829] hover:bg-[#fef2f2] transition-colors">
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
                {act.type === 'text' ? 'bg-[#fff7ed] text-[#c2410c] border border-[#fdba74]'
                  : act.type === 'delay' ? 'bg-[#fffbeb] text-[#92400e] border border-[#f5d08a]'
                  : 'bg-[#eff6ff] text-[#1d4ed8] border border-[#bfdbfe]'}">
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
                  class="px-3 py-1 rounded-md bg-white border border-[#c7cfd9] text-xs font-mono font-medium text-[#14171c] hover:border-[#e84b1a] transition-colors"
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
