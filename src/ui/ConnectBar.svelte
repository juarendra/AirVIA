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
    connected: 'bg-accent-lime',
    connecting: 'bg-accent-amber animate-pulse',
    error: 'bg-accent-red',
    disconnected: 'bg-text-dimmed',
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
<div class="md:hidden bg-surface-dark border-b border-surface-raised px-4 py-2 flex items-center justify-between">
  <div class="flex items-center gap-2 min-w-0">
    <span class="text-sm font-bold text-accent-cyan tracking-wider shrink-0">AirVIA</span>
    <div class="flex items-center gap-1.5">
      <span class="inline-block w-2 h-2 rounded-full {stateDot[connState]}" aria-label={connState}></span>
      <span class="text-[0.65rem] text-text-muted">{modeBadge || stateLabel(connState)}</span>
    </div>
    {#if connState === 'connected'}
      <span class="text-[0.65rem] text-text-primary truncate">{getDeviceName() || 'Keyboard'}</span>
    {/if}
  </div>

  <div class="flex items-center gap-1.5">
    {#if saveState === 'dirty'}
      <button onclick={handleSave}
        disabled={connState !== 'connected'}
        class="px-2.5 py-1 bg-accent-cyan text-bg-dark rounded-lg text-xs font-medium disabled:opacity-50">
        Save
      </button>
    {/if}

    {#if connState === 'disconnected' || connState === 'error'}
      {#if onConnectUsb}
        <button
          onclick={() => runConnect(onConnectUsb!)}
          disabled={isConnecting}
          class="px-2 py-1 bg-accent-cyan/15 text-accent-cyan rounded-lg text-[11px] font-semibold"
          title="Connect USB VIA/Vial"
        >
          USB
        </button>
      {/if}
      <button
        onclick={() => runConnect(onConnect)}
        disabled={isConnecting}
        class="flex items-center justify-center p-1.5 bg-surface-raised rounded-lg text-text-primary"
        title="Connect BLE"
      >
        <Icon name="bluetooth" class="w-3.5 h-3.5" />
      </button>
    {:else}
      <button
        onclick={handleDisconnect}
        class="flex items-center justify-center p-1.5 bg-surface-raised text-text-muted rounded-lg"
        title="Disconnect"
      >
        <Icon name="disconnect" class="w-3.5 h-3.5" />
      </button>
    {/if}
  </div>
</div>

<!-- Desktop device card -->
<div class="hidden md:block bg-surface-dark border-b border-surface-raised p-4">
  <div class="flex flex-col gap-2.5">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-1.5">
        <span class="text-lg font-bold text-accent-cyan tracking-wider">AirVIA</span>
        <span class="px-1.5 py-0.5 rounded bg-accent-violet/20 text-accent-violet text-[9px] font-mono font-semibold">v2</span>
      </div>
      <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-surface-raised">
        <span class="inline-block w-2 h-2 rounded-full {stateDot[connState]}" aria-label={connState}></span>
        <span class="text-[0.65rem] font-medium text-text-muted uppercase tracking-wider">{modeBadge || stateLabel(connState)}</span>
      </span>
    </div>

    {#if connState === 'connected'}
      <div class="flex flex-col gap-1 px-2.5 py-2 rounded-lg bg-surface-elevated border border-surface-raised">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs text-text-muted">Device</span>
          <span class="text-xs font-medium text-text-primary truncate">{getDeviceName() || 'Keyboard'}</span>
        </div>
        {#if getSyncPhase() === 'syncing'}
          <div class="flex items-center justify-between">
            <span class="text-xs text-text-muted">Syncing</span>
            <span class="text-xs text-accent-cyan animate-pulse truncate">{getSyncProgress()}</span>
          </div>
        {:else if getSyncPhase() === 'ready'}
          <div class="flex items-center justify-between">
            <span class="text-xs text-text-muted">Status</span>
            <span class="text-xs text-accent-lime">Ready</span>
          </div>
        {:else if getSyncPhase() === 'error'}
          <div class="flex items-center justify-between">
            <span class="text-xs text-text-muted">Status</span>
            <span class="text-xs text-accent-red truncate">{getSyncProgress()}</span>
          </div>
        {/if}
      </div>
    {/if}

    {#if errorState}
      <div class="px-2.5 py-1.5 rounded-lg bg-accent-red/10 border border-accent-red/20">
        <span class="text-xs text-accent-red">{errorState}</span>
      </div>
    {/if}

    {#if connState === 'disconnected' || connState === 'error'}
      <div class="grid grid-cols-2 gap-1.5">
        {#if onConnectUsb}
          <button
            onclick={() => runConnect(onConnectUsb!)}
            disabled={isConnecting}
            class="px-2.5 py-1.5 bg-accent-cyan text-bg-dark rounded-lg text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
            title="Connect USB VIA or Vial keyboard via WebHID"
          >
            USB VIA/Vial
          </button>
        {/if}
        <button
          onclick={() => runConnect(onConnect)}
          disabled={isConnecting}
          class="flex items-center justify-center gap-1 px-2.5 py-1.5 bg-surface-raised hover:bg-surface-elevated disabled:opacity-50 rounded-lg text-text-primary text-xs font-medium transition-colors"
          title="Connect AirVIA BLE keyboard"
        >
          <Icon name="bluetooth" class="w-3.5 h-3.5" />
          BLE VIA
        </button>
      </div>
      {#if onLaunchDemoVial || onLaunchDemoZmk}
        <div class="grid grid-cols-2 gap-1.5">
          {#if onLaunchDemoVial}
            <button
              onclick={() => runConnect(onLaunchDemoVial!)}
              class="px-2 py-1 rounded-lg bg-accent-violet/15 border border-accent-violet/30 text-accent-violet text-[11px] font-medium hover:bg-accent-violet/25"
            >
              Demo Vial65
            </button>
          {/if}
          {#if onLaunchDemoZmk}
            <button
              onclick={() => onLaunchDemoZmk!()}
              class="px-2 py-1 rounded-lg bg-surface-elevated border border-surface-raised text-text-muted text-[11px] font-medium hover:text-text-primary"
            >
              Demo ZMK
            </button>
          {/if}
        </div>
      {/if}
    {:else}
      <div class="flex items-center gap-2">
        {#if saveState === 'dirty'}
          <button onclick={handleSave}
            class="flex-1 px-3 py-1.5 bg-accent-cyan text-bg-dark rounded-lg text-xs font-semibold hover:opacity-90">
            Save to Device
          </button>
        {:else if saveState === 'saving'}
          <span class="flex-1 px-3 py-1.5 text-center text-xs text-text-muted rounded-lg bg-surface-elevated">Saving...</span>
        {:else if saveState === 'saved'}
          <span class="flex-1 px-3 py-1.5 text-center text-xs text-accent-lime rounded-lg bg-accent-lime/10">Saved</span>
        {:else if saveState === 'failed'}
          <button onclick={handleSave}
            class="flex-1 px-3 py-1.5 text-xs text-accent-red rounded-lg bg-accent-red/10 hover:underline">
            Retry Save
          </button>
        {:else}
          <div class="flex-1 px-3 py-1.5 text-center text-xs text-text-dimmed rounded-lg bg-surface-elevated select-none">Synced</div>
        {/if}

        <button
          onclick={handleDisconnect}
          class="flex items-center justify-center gap-1 px-2.5 py-1.5 bg-surface-raised text-text-muted hover:text-text-primary hover:bg-surface-elevated rounded-lg text-xs transition-colors"
        >
          <Icon name="disconnect" class="w-3.5 h-3.5" />
          Disconnect
        </button>
      </div>
    {/if}
  </div>
</div>
