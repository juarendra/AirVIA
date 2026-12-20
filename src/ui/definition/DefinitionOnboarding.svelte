<script lang="ts">
  import AirViaLogo from '../shared/AirViaLogo.svelte';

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

<div class="h-full overflow-y-auto flex items-center justify-center p-6 md:p-10">
  <div class="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
    <!-- Left column: Direct hardware actions -->
    <div class="lg:col-span-6 space-y-5">
      <div class="space-y-2">
        <h2 class="text-2xl md:text-3xl font-bold tracking-tight text-[#14171c]">
          Load V3 definition
        </h2>
        <p class="text-sm text-[#4b5563] leading-relaxed max-w-md">
          Drop an official VIA V2/V3 KLE <code class="px-1.5 py-0.5 rounded bg-white border border-[#d2d8e0] text-[#14171c] text-xs font-mono">.json</code> file,
          or connect a self-describing Vial USB or ZMK Studio keyboard directly without a file.
        </p>
      </div>

      <div class="flex flex-col gap-2.5 max-w-sm">
        <button onclick={onLoad}
          class="w-full px-5 py-2.5 bg-[#14171c] text-white rounded-md text-sm font-semibold hover:bg-[#262b34] transition-colors text-left flex items-center justify-between">
          <span>Load definition JSON</span>
          <span class="text-xs font-mono text-[#9ca6b4]">.json</span>
        </button>

        {#if onConnectUsb}
          <button
            onclick={() => onConnectUsb!()}
            class="w-full px-5 py-2.5 bg-[#e84b1a] text-white rounded-md text-sm font-semibold hover:bg-[#d14014] transition-colors text-left flex items-center justify-between"
          >
            <span>Connect USB keyboard</span>
            <span class="text-xs font-mono text-white/80">VIA / Vial</span>
          </button>
        {/if}

        {#if onLoadPreset}
          <button
            onclick={() => onLoadPreset('./v3-examples/zeopad-v3-wireless.json', 'Zeopad V3 Wireless')}
            class="w-full px-5 py-2.5 bg-white border border-[#c7cfd9] text-[#14171c] rounded-md text-sm font-medium hover:border-[#14171c] transition-colors text-left flex items-center justify-between"
          >
            <span>Zeopad V3 Wireless</span>
            <span class="text-xs font-mono text-[#6b7685]">BLE + MIDI</span>
          </button>
        {/if}
      </div>

      <p class="text-xs text-[#6b7685]">
        Need setup instructions? Open
        <button onclick={() => window.dispatchEvent(new CustomEvent('airvia-navigate', { detail: 'manual' }))}
          class="text-[#14171c] font-medium underline underline-offset-2 hover:text-[#e84b1a]">
          Manual Pengguna
        </button>.
      </p>
    </div>

    <!-- Right column: Tactile hardware deck preview & instant simulators -->
    <div class="lg:col-span-6 flex flex-col items-center lg:items-end gap-4">
      <div class="cnc-case w-full max-w-sm">
        <div class="flex items-center justify-between px-1 pb-2.5 text-[11px] font-mono text-[#9ca6b4]">
          <span class="inline-flex items-center gap-1.5 text-[#e2e6eb]">
            <AirViaLogo class="w-4 h-4 shrink-0" />
            AirVIA Workbench
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-[#22c55e]"></span>
            Local-first
          </span>
        </div>

        <div class="cnc-plate">
          <div class="grid grid-cols-4 gap-2">
            <div class="h-14 keycap keycap-accent flex items-center justify-center font-mono text-xs font-semibold">ESC</div>
            <div class="h-14 keycap keycap-alpha flex flex-col items-center justify-center font-mono">
              <span class="text-[9px] text-[#2563eb] font-semibold">USB/BLE</span>
              <span class="text-xs font-semibold">VIA</span>
            </div>
            <div class="h-14 keycap keycap-alpha flex flex-col items-center justify-center font-mono">
              <span class="text-[9px] text-[#2563eb] font-semibold">v6 XZ</span>
              <span class="text-xs font-semibold">VIAL</span>
            </div>
            <div class="h-14 keycap keycap-alpha flex flex-col items-center justify-center font-mono">
              <span class="text-[9px] text-[#2563eb] font-semibold">RPC</span>
              <span class="text-xs font-semibold">ZMK</span>
            </div>
            <div class="h-14 col-span-2 keycap keycap-mod flex items-center justify-center font-mono text-xs font-semibold">SPACE</div>
            <div class="h-14 keycap keycap-mod flex items-center justify-center font-mono text-xs font-semibold">MO(1)</div>
            <div class="h-14 keycap keycap-empty flex items-center justify-center font-mono text-xs">CAD</div>
          </div>
        </div>

        {#if onLaunchDemoVial || onOpenZmk}
          <div class="grid grid-cols-2 gap-2 pt-3">
            {#if onLaunchDemoVial}
              <button
                onclick={() => onLaunchDemoVial!()}
                class="px-3 py-2 rounded-md bg-[#303641] hover:bg-[#3c4350] text-[#f3f5f8] text-xs font-medium transition-colors"
              >
                Try Demo Vial65
              </button>
            {/if}
            {#if onOpenZmk}
              <button
                onclick={() => onOpenZmk!()}
                class="px-3 py-2 rounded-md bg-[#303641] hover:bg-[#3c4350] text-[#f3f5f8] text-xs font-medium transition-colors"
              >
                Open ZMK Studio
              </button>
            {/if}
          </div>
        {/if}
      </div>
    </div>
  </div>
</div>
