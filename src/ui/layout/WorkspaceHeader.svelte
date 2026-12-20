<script lang="ts">
  import {
    getActiveTab,
    getConnectionState,
    getProtocolVersion,
    getLayerCount,
    getPendingChanges,
    getDeviceName,
  } from '../../store/app.svelte';
  import { destinationById } from '../navigation';
  import LayerSelector from '../keymap/LayerSelector.svelte';
  import Icon from '../shared/Icon.svelte';

  const activeTab = $derived(getActiveTab());
  const dest = $derived(destinationById(activeTab));
  const connState = $derived(getConnectionState());
  const protocolVersion = $derived(getProtocolVersion());
  const layerCount = $derived(getLayerCount());
  const pendingChanges = $derived(getPendingChanges());
  const deviceName = $derived(getDeviceName());

  const isManual = $derived(activeTab === 'manual');
  const showLayers = $derived(activeTab === 'keymap' || activeTab === 'encoder');

  const stateDot: Record<string, string> = {
    connected: 'bg-[#15803d]',
    connecting: 'bg-[#b45309] animate-pulse',
    error: 'bg-[#c82829]',
    disconnected: 'bg-[#9aa3af]',
  };

  function stateLabel(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
</script>

<header class="bg-white border-b border-[#d2d8e0]">
  <div class="px-4 py-3 md:px-6 md:py-3.5 flex flex-col gap-2.5">
    <div class="flex items-center justify-between flex-wrap gap-2">
      <div class="flex items-center gap-2.5 min-w-0">
        <Icon name={dest?.icon ?? 'keyboard'} class="w-4 h-4 text-[#e84b1a] shrink-0" />
        <div class="flex items-baseline gap-2.5 min-w-0">
          <h1 class="text-base font-semibold tracking-tight text-[#14171c] truncate">
            {dest?.title ?? 'Workspace'}
          </h1>
          {#if deviceName && connState === 'connected'}
            <span class="text-xs font-mono text-[#6b7685] truncate">{deviceName}</span>
          {/if}
        </div>
      </div>

      {#if !isManual}
        <div class="flex items-center gap-1.5 flex-wrap text-xs">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#f6f7f9] border border-[#d2d8e0] text-[#374151] font-medium">
            <span class="w-1.5 h-1.5 rounded-full {stateDot[connState] ?? 'bg-[#9aa3af]'}" aria-label={connState}></span>
            {stateLabel(connState)}
          </span>

          {#if protocolVersion > 0}
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f6f7f9] border border-[#d2d8e0] text-[#4b5563] font-mono">
              <span class="text-[#2563eb] font-medium">Protocol</span>
              v{protocolVersion}
            </span>
          {/if}

          {#if layerCount > 0}
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f6f7f9] border border-[#d2d8e0] text-[#4b5563] font-mono">
              <span class="text-[#14171c] font-semibold">{layerCount}</span>
              {layerCount === 1 ? 'Layer' : 'Layers'}
            </span>
          {/if}

          <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-mono
            {pendingChanges > 0
              ? 'bg-[#fff7ed] border-[#fdba74] text-[#9a3412]'
              : 'bg-[#f6f7f9] border-[#d2d8e0] text-[#4b5563]'}">
            <span class="font-semibold">{pendingChanges}</span>
            {pendingChanges === 1 ? 'Change' : 'Changes'}
          </span>
        </div>
      {/if}
    </div>

    {#if showLayers && layerCount > 0}
      <div class="flex items-center gap-2.5" role="toolbar" aria-label="Layer selector">
        <span class="text-xs font-medium text-[#6b7685]">Active layer</span>
        <LayerSelector />
      </div>
    {/if}
  </div>
</header>
