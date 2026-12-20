<script lang="ts">
  let {
    onLoad,
    onLoadPreset,
    onConnectUsb,
    onLaunchDemoVial,
    onOpenZmk,
  }: {
    onLoad: () => void;
    onLoadPreset?: (url: string, label: string) => void;
    onConnectUsb?: () => Promise<void>;
    onLaunchDemoVial?: () => Promise<void>;
    onOpenZmk?: () => void;
  } = $props();
</script>

<div class="flex-1 flex items-center justify-center p-6 overflow-y-auto">
  <div class="max-w-lg w-full bg-surface-dark border border-surface-raised rounded-2xl shadow-lg p-7 flex flex-col items-center gap-5">
    <div class="w-14 h-14 rounded-full bg-surface-raised flex items-center justify-center">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-7 h-7 text-accent-cyan">
        <path d="M20 5H4c-1.1 0-1.99.9-1.99 2L2 17c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm-9 3h2v2h-2V8zm0 3h2v2h-2v-2zM8 8h2v2H8V8zm0 3h2v2H8v-2zm-1 2H5v-2h2v2zm0-3H5V8h2v2zm9 7H8v-2h8v2zm0-4h-2v-2h2v2zm0-3h-2V8h2v2zm3 3h-2v-2h2v2zm0-3h-2V8h2v2z"/>
      </svg>
    </div>

    <div class="text-center space-y-1">
      <h2 class="text-xl font-bold text-text-primary">Load V3 definition</h2>
      <p class="text-xs text-text-dimmed uppercase tracking-widest">Universal VIA &middot; Vial &middot; ZMK Studio &middot; OrthoPad</p>
    </div>

    <p class="text-sm text-text-muted text-center leading-relaxed">
      Drop an official VIA V2/V3 KLE <code class="px-1.5 py-0.5 rounded bg-surface-elevated text-accent-cyan text-xs font-mono">.json</code> definition,
      or connect a <strong>Vial USB</strong> / <strong>ZMK Studio</strong> keyboard directly (self-describing — no JSON needed).
    </p>

    <div class="flex flex-col w-full gap-2.5">
      <button onclick={onLoad}
        class="w-full px-6 py-2.5 bg-accent-cyan text-bg-dark rounded-xl text-sm font-semibold hover:bg-opacity-90 active:scale-95 transition-all">
        Load definition JSON
      </button>

      {#if onConnectUsb}
        <button
          onclick={() => onConnectUsb!()}
          class="w-full px-5 py-2.5 bg-accent-lime/15 border border-accent-lime/40 text-accent-lime rounded-xl text-sm font-medium hover:bg-accent-lime/25 transition-all"
        >
          Connect USB Keyboard (VIA / Vial WebHID)
        </button>
      {/if}

      {#if onLoadPreset}
        <button
          onclick={() => onLoadPreset('./v3-examples/zeopad-v3-wireless.json', 'Zeopad V3 Wireless')}
          class="w-full px-5 py-2.5 bg-surface-raised border border-accent-cyan/40 text-accent-cyan rounded-xl text-sm font-medium hover:bg-surface-elevated active:scale-95 transition-all"
        >
          Zeopad V3 Wireless (BLE + MIDI)
        </button>
      {/if}

      {#if onLaunchDemoVial || onOpenZmk}
        <div class="grid grid-cols-2 gap-2 pt-1">
          {#if onLaunchDemoVial}
            <button
              onclick={() => onLaunchDemoVial!()}
              class="px-4 py-2 bg-accent-violet/15 border border-accent-violet/40 text-accent-violet rounded-xl text-xs font-semibold hover:bg-accent-violet/25 transition-all"
            >
              Try Demo Vial65
            </button>
          {/if}
          {#if onOpenZmk}
            <button
              onclick={() => onOpenZmk!()}
              class="px-4 py-2 bg-surface-elevated border border-surface-raised text-text-primary rounded-xl text-xs font-semibold hover:border-accent-cyan transition-all"
            >
              Open ZMK Studio
            </button>
          {/if}
        </div>
      {/if}
    </div>

    <p class="text-xs text-text-dimmed">
      No definition yet? Check the
      <button onclick={() => window.dispatchEvent(new CustomEvent('airvia-navigate', { detail: 'manual' }))}
        class="text-accent-violet hover:underline">
        Manual Pengguna
      </button>
      for setup instructions.
    </p>
  </div>
</div>
