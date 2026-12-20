<script lang="ts">
  import {
    getConnectionState,
    getSessionMode,
    getSyncPhase,
    getSyncProgress,
    getDeviceName,
    setConnectionState,
    getSaveState,
    markSaving,
    markSaved,
    markSaveFailed,
  } from '../store/app.svelte';
  import { getIsVial, getVialKeyboardId } from '../store/vial.svelte';
  import type { TransportState } from '../ble/transport';
  import { Protocol } from '../core/protocol';
  import { sendViaCommand } from '../ble/dispatch';
  import Icon from './shared/Icon.svelte';
  import AirViaLogo from './shared/AirViaLogo.svelte';

  let {
    onConnect,
    onConnectUsb,
    onLaunchDemoVial,
    onLaunchDemoZmk,
    onDisconnect,
  }: {
    onConnect: () => Promise<void>;
    onConnectUsb?: () => Promise<void>;
    onLaunchDemoVial?: () => Promise<void>;
    onLaunchDemoZmk?: () => Promise<void>;
    onDisconnect: () => Promise<void>;
  } = $props();

  let errorState = $state('');
  let isConnecting = $state(false);

  const connState = $derived(getConnectionState());
  const sessionMode = $derived(getSessionMode());
  const isVial = $derived(getIsVial());
  const vialId = $derived(getVialKeyboardId());

  const stateDot: Record<TransportState, string> = {
    connected: 'bg-[#15803d]',
    connecting: 'bg-[#b45309] animate-pulse',
    error: 'bg-[#c82829]',
    disconnected: 'bg-[#9aa3af]',
  };

  function stateLabel(s: TransportState): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  const modeBadge = $derived.by(() => {
    if (isVial) return `Vial v${vialId?.protocolVersion ?? 6}`;
    if (sessionMode === 'via-hid') return 'VIA USB';
    if (sessionMode === 'via-ble') return 'VIA BLE';
    if (sessionMode === 'via-sim') return 'VIA Sim';
    return '';
  });

  const saveState = $derived(getSaveState());

  async function handleSave() {
    markSaving();
    try {
      await sendViaCommand(Protocol.saveCustomValue(0x02));
      markSaved();
    } catch {
      markSaveFailed();
    }
  }

  async function runConnect(fn: () => Promise<void>) {
    errorState = '';
    isConnecting = true;
    setConnectionState('connecting');
    try {
      await fn();
    } catch (e) {
      errorState = e instanceof Error ? e.message : 'Connection failed';
      setConnectionState('error');
    } finally {
      isConnecting = false;
    }
  }

  function handleDisconnect() {
    void onDisconnect();
    errorState = '';
  }
</script>

<!-- Mobile header -->
<div class="md:hidden bg-white border-b border-[#d2d8e0] px-4 py-2.5 flex items-center justify-between">
  <div class="flex items-center gap-2.5 min-w-0">
    <span class="inline-flex items-center gap-1.5 text-sm font-bold tracking-tight text-[#14171c] shrink-0">
      <AirViaLogo class="w-5 h-5 shrink-0" />
      AirVIA
    </span>
    <span class="inline-flex items-center gap-1.5 text-xs text-[#4b5563]">
      <span class="inline-block w-2 h-2 rounded-full {stateDot[connState]}" aria-label={connState}></span>
      {modeBadge || stateLabel(connState)}
    </span>
    {#if connState === 'connected'}
      <span class="text-xs font-medium text-[#14171c] truncate">{getDeviceName() || 'Keyboard'}</span>
    {/if}
  </div>

  <div class="flex items-center gap-1.5">
    {#if saveState === 'dirty'}
      <button onclick={handleSave}
        disabled={connState !== 'connected'}
        class="px-2.5 py-1 bg-[#e84b1a] text-white rounded-md text-xs font-medium disabled:opacity-50">
        Save
      </button>
    {/if}

    {#if connState === 'disconnected' || connState === 'error'}
      {#if onConnectUsb}
        <button
          onclick={() => runConnect(onConnectUsb!)}
          disabled={isConnecting}
          class="px-2.5 py-1 bg-[#14171c] text-white rounded-md text-xs font-medium"
          title="Connect USB VIA/Vial"
        >
          USB
        </button>
      {/if}
      <button
        onclick={() => runConnect(onConnect)}
        disabled={isConnecting}
        class="flex items-center justify-center p-1.5 bg-[#eceef1] border border-[#d2d8e0] rounded-md text-[#14171c]"
        title="Connect BLE"
      >
        <Icon name="bluetooth" class="w-3.5 h-3.5" />
      </button>
    {:else}
      <button
        onclick={handleDisconnect}
        class="flex items-center justify-center p-1.5 bg-[#eceef1] border border-[#d2d8e0] text-[#4b5563] rounded-md"
        title="Disconnect"
      >
        <Icon name="disconnect" class="w-3.5 h-3.5" />
      </button>
    {/if}
  </div>
</div>

<!-- Desktop instrument deck -->
<div class="hidden md:block bg-[#f6f7f9] border-b border-[#d2d8e0] p-3.5">
  <div class="flex flex-col gap-3">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <AirViaLogo class="w-6 h-6 shrink-0" />
        <span class="text-[15px] font-bold tracking-tight text-[#14171c]">AirVIA</span>
      </div>
      <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white border border-[#d2d8e0] text-[11px] font-medium text-[#4b5563]">
        <span class="inline-block w-1.5 h-1.5 rounded-full {stateDot[connState]}" aria-label={connState}></span>
        {modeBadge || stateLabel(connState)}
      </span>
    </div>

    {#if connState === 'connected'}
      <div class="flex flex-col gap-1 px-2.5 py-2 rounded-md bg-white border border-[#d2d8e0]">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] text-[#6b7685]">Device</span>
          <span class="text-xs font-semibold text-[#14171c] truncate">{getDeviceName() || 'Keyboard'}</span>
        </div>
        {#if getSyncPhase() === 'syncing'}
          <div class="flex items-center justify-between">
            <span class="text-[11px] text-[#6b7685]">Syncing</span>
            <span class="text-[11px] font-medium text-[#e84b1a] truncate">{getSyncProgress()}</span>
          </div>
        {:else if getSyncPhase() === 'ready'}
          <div class="flex items-center justify-between">
            <span class="text-[11px] text-[#6b7685]">Status</span>
            <span class="text-[11px] font-semibold text-[#15803d]">Ready</span>
          </div>
        {:else if getSyncPhase() === 'error'}
          <div class="flex items-center justify-between">
            <span class="text-[11px] text-[#6b7685]">Status</span>
            <span class="text-[11px] font-medium text-[#c82829] truncate">{getSyncProgress()}</span>
          </div>
        {/if}
      </div>
    {/if}

    {#if errorState}
      <div class="px-2.5 py-1.5 rounded-md bg-[#fef2f2] border border-[#f5c2c2]">
        <span class="text-xs text-[#c82829]">{errorState}</span>
      </div>
    {/if}

    {#if connState === 'disconnected' || connState === 'error'}
      <div class="grid grid-cols-2 gap-1.5">
        {#if onConnectUsb}
          <button
            onclick={() => runConnect(onConnectUsb!)}
            disabled={isConnecting}
            class="px-2.5 py-1.5 bg-[#14171c] text-white rounded-md text-xs font-medium hover:bg-[#262b34] disabled:opacity-50 transition-colors"
            title="Connect USB VIA or Vial keyboard via WebHID"
          >
            USB VIA/Vial
          </button>
        {/if}
        <button
          onclick={() => runConnect(onConnect)}
          disabled={isConnecting}
          class="flex items-center justify-center gap-1 px-2.5 py-1.5 bg-white border border-[#c7cfd9] hover:border-[#14171c] disabled:opacity-50 rounded-md text-[#14171c] text-xs font-medium transition-colors"
          title="Connect AirVIA BLE keyboard"
        >
          <Icon name="bluetooth" class="w-3.5 h-3.5 text-[#4b5563]" />
          BLE VIA
        </button>
      </div>
      {#if onLaunchDemoVial || onLaunchDemoZmk}
        <div class="flex items-center gap-1.5 pt-0.5">
          {#if onLaunchDemoVial}
            <button
              onclick={() => runConnect(onLaunchDemoVial!)}
              class="flex-1 px-2 py-1 rounded-md bg-[#eceef1] hover:bg-[#e1e5ea] text-[#374151] text-[11px] font-medium transition-colors"
            >
              Demo Vial65
            </button>
          {/if}
          {#if onLaunchDemoZmk}
            <button
              onclick={() => onLaunchDemoZmk!()}
              class="flex-1 px-2 py-1 rounded-md bg-[#eceef1] hover:bg-[#e1e5ea] text-[#374151] text-[11px] font-medium transition-colors"
            >
              Demo ZMK
            </button>
          {/if}
        </div>
      {/if}
    {:else}
      <div class="flex items-center gap-1.5">
        {#if saveState === 'dirty'}
          <button onclick={handleSave}
            title="Save changes to device"
            class="flex-1 px-2.5 py-1.5 bg-[#e84b1a] text-white rounded-md text-xs font-semibold hover:bg-[#d14014] whitespace-nowrap transition-colors">
            Save
          </button>
        {:else if saveState === 'saving'}
          <span class="flex-1 px-2.5 py-1.5 text-center text-xs text-[#6b7685] rounded-md bg-[#eceef1] whitespace-nowrap">Saving...</span>
        {:else if saveState === 'saved'}
          <span class="flex-1 px-2.5 py-1.5 text-center text-xs font-medium text-[#15803d] rounded-md bg-[#dcfce7] whitespace-nowrap">Saved</span>
        {:else if saveState === 'failed'}
          <button onclick={handleSave}
            title="Retry saving to device"
            class="flex-1 px-2.5 py-1.5 text-xs font-medium text-[#c82829] rounded-md bg-[#fef2f2] border border-[#f5c2c2] hover:underline whitespace-nowrap">
            Retry
          </button>
        {:else}
          <div class="flex-1 px-2.5 py-1.5 text-center text-xs text-[#6b7685] rounded-md bg-[#eceef1] select-none whitespace-nowrap">Synced</div>
        {/if}

        <button
          onclick={handleDisconnect}
          class="flex items-center justify-center gap-1 px-2.5 py-1.5 bg-white border border-[#c7cfd9] text-[#4b5563] hover:text-[#14171c] hover:border-[#14171c] rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
        >
          <Icon name="disconnect" class="w-3.5 h-3.5" />
          Disconnect
        </button>
      </div>
    {/if}
  </div>
</div>
