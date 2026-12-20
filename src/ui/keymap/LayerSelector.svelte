<script lang="ts">
  import { getLayerCount, getActiveLayer, setActiveLayer } from '../../store/app.svelte';

  const layerCount = $derived(getLayerCount());
  const active = $derived(getActiveLayer());

  const layers = $derived(Array.from({ length: layerCount }, (_, i) => i));
</script>

<div class="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-[#eceef1] border border-[#d2d8e0]">
  {#each layers as layer (layer)}
    <button
      aria-pressed={active === layer}
      onclick={() => setActiveLayer(layer)}
      class="rounded px-2.5 py-1 text-xs font-mono font-semibold transition-colors
             {active === layer
               ? 'bg-[#14171c] text-white shadow-xs'
               : 'text-[#4b5563] hover:text-[#14171c] hover:bg-white/60'}"
    >
      L{layer}
    </button>
  {/each}
</div>
