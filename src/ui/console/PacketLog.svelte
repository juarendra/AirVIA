<script lang="ts">
  import { getPacketLog } from '../../store/app.svelte';

  const log = $derived(getPacketLog());

  function hex8(bytes: number[]): string {
    return bytes.slice(0, 8).map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
  }

  const reversed = $derived([...log].reverse());
</script>

<div class="flex flex-col h-full p-5">
  <div class="flex-1 flex flex-col bg-[#181b20] border border-[#2d323b] rounded-lg overflow-hidden shadow-sm">
    <div class="flex items-center justify-between px-4 py-2.5 bg-[#20242c] border-b border-[#2d323b] text-xs font-mono text-[#9ca6b4]">
      <span>Raw packet monitor</span>
      <span>{reversed.length} frames</span>
    </div>
    <div class="flex-1 overflow-y-auto p-3 font-mono text-xs text-[#e2e6eb]">
      {#if reversed.length === 0}
        <p class="text-[#7c8796] text-center mt-10">No packets yet. Connect to a device to see traffic.</p>
      {:else}
        {#each reversed as entry}
          <div class="flex gap-3 py-1 border-b border-[#262b34] last:border-b-0">
            <span class="{entry.dir === 'tx' ? 'text-[#f25929]' : 'text-[#4ade80]'} w-6 font-semibold">
              {entry.dir.toUpperCase()}
            </span>
            <span class="text-[#cfd6e0] tracking-wider">{hex8(entry.packet)}</span>
          </div>
        {/each}
      {/if}
    </div>
  </div>
</div>
