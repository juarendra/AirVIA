<script lang="ts">
  import { Protocol } from '../../core/protocol';
  import { sendViaCommand } from '../../ble/dispatch';
  import { getIsVial, getVialUnlockStatus, lockVial, setVialUnlockModalOpen } from '../../store/vial.svelte';
  import { toast } from '../shared/Toast.svelte';

  let { onReplaceDefinition }: { onReplaceDefinition?: () => void } = $props();

  let confirmReset = $state(false);
  let confirmFactory = $state(false);
  let confirmBoot = $state(false);
  let busy = $state(false);
  let statusMsg = $state('');

  const isVial = $derived(getIsVial());
  const unlockStatus = $derived(getVialUnlockStatus());

  async function handleResetKeymap() {
    busy = true;
    try {
      await sendViaCommand(Protocol.resetKeymap());
      statusMsg = 'Keymap reset to defaults. Reconnect to see changes.';
      toast('Keymap reset', 'success');
    } catch {
      statusMsg = 'Reset failed';
    }
    busy = false;
    confirmReset = false;
  }

  async function handleFactoryReset() {
    busy = true;
    try {
      await sendViaCommand(Protocol.factoryReset());
      statusMsg = 'EEPROM factory reset sent.';
      toast('Factory reset complete', 'success');
    } catch {
      statusMsg = 'Factory reset failed';
    }
    busy = false;
    confirmFactory = false;
  }

  async function handleBootloader() {
    busy = true;
    try {
      await sendViaCommand(Protocol.bootloaderJump());
      statusMsg = 'Bootloader jump triggered. Device is ready for flashing.';
    } catch {
      statusMsg = 'Bootloader command rejected (ensure Vial keyboard is unlocked)';
    }
    busy = false;
    confirmBoot = false;
  }

  async function handleIdentify() {
    try {
      await sendViaCommand(Protocol.setDeviceIndication(1));
      toast('Identify blink sent', 'success');
    } catch {
      toast('Identify command not supported on this firmware', 'error');
    }
  }
</script>

<div class="p-4 max-w-xl mx-auto">
  <h2 class="text-sm font-semibold text-text-muted mb-3">Device Actions &amp; Security</h2>

  <div class="space-y-2.5">
    {#if isVial}
      <div class="p-3.5 rounded-xl bg-surface-dark border border-surface-raised flex items-center justify-between gap-3">
        <div>
          <div class="text-sm font-medium text-text-primary">Vial Security Lock</div>
          <div class="text-xs text-text-dimmed">
            Status: {unlockStatus?.unlocked ? 'Unlocked (full access)' : 'Locked (sensitive commands protected)'}
          </div>
        </div>
        {#if unlockStatus?.unlocked}
          <button onclick={() => lockVial()} class="px-3.5 py-1.5 rounded-lg bg-surface-raised text-xs text-text-primary hover:bg-surface-elevated">
            Lock Keyboard
          </button>
        {:else}
          <button onclick={() => setVialUnlockModalOpen(true)} class="px-3.5 py-1.5 rounded-lg bg-amber-400 text-bg-dark text-xs font-semibold hover:opacity-90">
            Unlock Keyboard
          </button>
        {/if}
      </div>
    {/if}

    {#if onReplaceDefinition}
      <button onclick={onReplaceDefinition}
        class="w-full text-left px-4 py-3 bg-surface-dark border border-surface-raised rounded-xl text-sm text-accent-cyan hover:bg-surface-raised transition-colors">
        Replace V2/V3 Definition JSON
      </button>
    {/if}

    <button onclick={handleIdentify}
      class="w-full text-left px-4 py-3 bg-surface-dark border border-surface-raised rounded-xl text-sm text-text-primary hover:bg-surface-raised transition-colors">
      Identify Keyboard (Flash LED)
    </button>

    {#if !confirmReset}
      <button onclick={() => (confirmReset = true)}
        class="w-full text-left px-4 py-3 bg-surface-dark border border-surface-raised rounded-xl text-sm text-accent-red hover:bg-accent-red/10 transition-colors">
        Reset Keymap to Defaults
      </button>
    {:else}
      <div class="p-3 border border-accent-red/30 rounded-xl bg-accent-red/10">
        <p class="text-sm text-accent-red mb-2">This will reset ALL keymaps and encoder maps to defaults. This cannot be undone.</p>
        <div class="flex gap-2">
          <button onclick={handleResetKeymap} disabled={busy} class="px-4 py-2 bg-accent-red text-white rounded-full text-sm">
            {busy ? 'Resetting...' : 'Confirm Reset'}
          </button>
          <button onclick={() => (confirmReset = false)} class="px-4 py-2 bg-surface-raised text-text-muted rounded-full text-sm">
            Cancel
          </button>
        </div>
      </div>
    {/if}

    {#if !confirmFactory}
      <button onclick={() => (confirmFactory = true)}
        class="w-full text-left px-4 py-3 bg-surface-dark border border-surface-raised rounded-xl text-sm text-amber-400 hover:bg-amber-500/10 transition-colors">
        Clear EEPROM (Factory Reset)
      </button>
    {:else}
      <div class="p-3 border border-amber-500/30 rounded-xl bg-amber-500/10">
        <p class="text-sm text-amber-300 mb-2">Wipe dynamic EEPROM configuration and restore firmware factory defaults?</p>
        <div class="flex gap-2">
          <button onclick={handleFactoryReset} disabled={busy} class="px-4 py-2 bg-amber-400 text-bg-dark font-semibold rounded-full text-sm">
            Confirm Factory Reset
          </button>
          <button onclick={() => (confirmFactory = false)} class="px-4 py-2 bg-surface-raised text-text-muted rounded-full text-sm">
            Cancel
          </button>
        </div>
      </div>
    {/if}

    {#if !confirmBoot}
      <button onclick={() => (confirmBoot = true)}
        class="w-full text-left px-4 py-3 bg-surface-dark border border-surface-raised rounded-xl text-sm text-accent-violet hover:bg-accent-violet/10 transition-colors">
        Jump to Bootloader (DFU / Flash Mode)
      </button>
    {:else}
      <div class="p-3 border border-accent-violet/30 rounded-xl bg-accent-violet/10">
        <p class="text-sm text-accent-violet mb-2">Restart keyboard into bootloader mode for firmware flashing?</p>
        <div class="flex gap-2">
          <button onclick={handleBootloader} disabled={busy} class="px-4 py-2 bg-accent-violet text-white font-semibold rounded-full text-sm">
            Enter Bootloader
          </button>
          <button onclick={() => (confirmBoot = false)} class="px-4 py-2 bg-surface-raised text-text-muted rounded-full text-sm">
            Cancel
          </button>
        </div>
      </div>
    {/if}

    {#if statusMsg}
      <p class="text-sm text-text-muted pt-1">{statusMsg}</p>
    {/if}
  </div>
</div>
