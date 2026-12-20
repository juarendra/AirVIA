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

<div class="p-5 max-w-xl mx-auto h-full overflow-y-auto">
  <h2 class="text-sm font-semibold text-[#14171c] mb-3">Device actions and security</h2>

  <div class="space-y-2.5">
    {#if isVial}
      <div class="p-3.5 rounded-lg bg-white border border-[#d2d8e0] flex items-center justify-between gap-3">
        <div>
          <div class="text-sm font-semibold text-[#14171c]">Vial security lock</div>
          <div class="text-xs text-[#6b7685]">
            Status: {unlockStatus?.unlocked ? 'Unlocked (full access)' : 'Locked (sensitive commands protected)'}
          </div>
        </div>
        {#if unlockStatus?.unlocked}
          <button onclick={() => lockVial()} class="px-3.5 py-1.5 rounded-md bg-[#eceef1] text-xs font-medium text-[#14171c] hover:bg-[#e1e5ea]">
            Lock keyboard
          </button>
        {:else}
          <button onclick={() => setVialUnlockModalOpen(true)} class="px-3.5 py-1.5 rounded-md bg-[#b45309] text-white text-xs font-semibold hover:bg-[#92400e]">
            Unlock keyboard
          </button>
        {/if}
      </div>
    {/if}

    {#if onReplaceDefinition}
      <button onclick={onReplaceDefinition}
        class="w-full text-left px-4 py-3 bg-white border border-[#d2d8e0] rounded-lg text-sm font-medium text-[#14171c] hover:border-[#14171c] transition-colors">
        Replace V2/V3 definition JSON
      </button>
    {/if}

    <button onclick={handleIdentify}
      class="w-full text-left px-4 py-3 bg-white border border-[#d2d8e0] rounded-lg text-sm font-medium text-[#14171c] hover:border-[#14171c] transition-colors">
      Identify keyboard (flash LED)
    </button>

    {#if !confirmReset}
      <button onclick={() => (confirmReset = true)}
        class="w-full text-left px-4 py-3 bg-white border border-[#f5c2c2] rounded-lg text-sm font-medium text-[#c82829] hover:bg-[#fef2f2] transition-colors">
        Reset keymap to defaults
      </button>
    {:else}
      <div class="p-3.5 border border-[#f5c2c2] rounded-lg bg-[#fef2f2]">
        <p class="text-sm text-[#991b1b] mb-2.5">This resets all keymaps and encoder maps to defaults. This cannot be undone.</p>
        <div class="flex gap-2">
          <button onclick={handleResetKeymap} disabled={busy} class="px-4 py-1.5 bg-[#c82829] text-white rounded-md text-xs font-semibold">
            {busy ? 'Resetting...' : 'Confirm reset'}
          </button>
          <button onclick={() => (confirmReset = false)} class="px-4 py-1.5 bg-white border border-[#d2d8e0] text-[#4b5563] rounded-md text-xs">
            Cancel
          </button>
        </div>
      </div>
    {/if}

    {#if !confirmFactory}
      <button onclick={() => (confirmFactory = true)}
        class="w-full text-left px-4 py-3 bg-white border border-[#f5d08a] rounded-lg text-sm font-medium text-[#92400e] hover:bg-[#fffbeb] transition-colors">
        Clear EEPROM (factory reset)
      </button>
    {:else}
      <div class="p-3.5 border border-[#f5d08a] rounded-lg bg-[#fffbeb]">
        <p class="text-sm text-[#92400e] mb-2.5">Wipe dynamic EEPROM configuration and restore factory defaults?</p>
        <div class="flex gap-2">
          <button onclick={handleFactoryReset} disabled={busy} class="px-4 py-1.5 bg-[#b45309] text-white font-semibold rounded-md text-xs">
            Confirm factory reset
          </button>
          <button onclick={() => (confirmFactory = false)} class="px-4 py-1.5 bg-white border border-[#d2d8e0] text-[#4b5563] rounded-md text-xs">
            Cancel
          </button>
        </div>
      </div>
    {/if}

    {#if !confirmBoot}
      <button onclick={() => (confirmBoot = true)}
        class="w-full text-left px-4 py-3 bg-white border border-[#bfdbfe] rounded-lg text-sm font-medium text-[#1d4ed8] hover:bg-[#eff6ff] transition-colors">
        Jump to bootloader (DFU / flash mode)
      </button>
    {:else}
      <div class="p-3.5 border border-[#bfdbfe] rounded-lg bg-[#eff6ff]">
        <p class="text-sm text-[#1e40af] mb-2.5">Restart keyboard into bootloader mode for firmware flashing?</p>
        <div class="flex gap-2">
          <button onclick={handleBootloader} disabled={busy} class="px-4 py-1.5 bg-[#2563eb] text-white font-semibold rounded-md text-xs">
            Enter bootloader
          </button>
          <button onclick={() => (confirmBoot = false)} class="px-4 py-1.5 bg-white border border-[#d2d8e0] text-[#4b5563] rounded-md text-xs">
            Cancel
          </button>
        </div>
      </div>
    {/if}

    {#if statusMsg}
      <p class="text-xs font-mono text-[#4b5563] pt-1">{statusMsg}</p>
    {/if}
  </div>
</div>
