<script lang="ts">
  import Modal from '../shared/Modal.svelte';
  import {
    getVialUnlockModalOpen,
    setVialUnlockModalOpen,
    getVialUnlockStatus,
    getVialUnlockCounter,
    beginVialUnlockFlow,
    pollVialUnlockOnce,
  } from '../../store/vial.svelte';
  import { toast } from '../shared/Toast.svelte';

  const open = $derived(getVialUnlockModalOpen());
  const status = $derived(getVialUnlockStatus());
  const counter = $derived(getVialUnlockCounter());

  let polling = $state(false);
  let timer: ReturnType<typeof setInterval> | null = null;

  function stopPolling() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    polling = false;
  }

  async function startUnlock() {
    try {
      await beginVialUnlockFlow();
      polling = true;
      timer = setInterval(async () => {
        try {
          const done = await pollVialUnlockOnce();
          if (done) {
            stopPolling();
            toast('Vial keyboard unlocked!', 'success');
          }
        } catch {
          stopPolling();
        }
      }, 200);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unlock failed', 'error');
      stopPolling();
    }
  }

  function close() {
    stopPolling();
    setVialUnlockModalOpen(false);
  }
</script>

<Modal show={open} title="Vial security unlock" onclose={close}>
  <div class="space-y-4">
    <p class="text-sm text-[#4b5563]">
      Hold the designated physical unlock keys simultaneously to unlock sensitive commands.
    </p>

    {#if status?.keys && status.keys.length > 0}
      <div class="p-3 rounded-lg bg-[#f6f7f9] border border-[#d2d8e0] space-y-2">
        <div class="text-xs font-medium text-[#4b5563]">Unlock combo matrix coordinates</div>
        <div class="flex flex-wrap gap-2">
          {#each status.keys as k}
            <span class="px-2.5 py-1 rounded-md bg-[#fffbeb] border border-[#f5d08a] text-[#92400e] font-mono text-xs font-medium">
              Row {k.row}, Col {k.col}
            </span>
          {/each}
        </div>
      </div>
    {/if}

    {#if polling}
      <div class="space-y-2">
        <div class="flex justify-between text-xs text-[#4b5563]">
          <span>Hold keys until unlock completes...</span>
          <span class="font-mono font-semibold text-[#e84b1a]">{counter}</span>
        </div>
        <div class="h-2 rounded-full bg-[#e6eaef] overflow-hidden">
          <div
            class="h-full bg-[#e84b1a] transition-all duration-150"
            style="width: {Math.max(5, Math.min(100, ((50 - Math.min(50, counter)) / 50) * 100))}%"
          ></div>
        </div>
      </div>
    {:else}
      <button
        onclick={startUnlock}
        class="w-full px-4 py-2.5 rounded-md bg-[#b45309] text-white text-sm font-semibold hover:bg-[#92400e] transition-colors"
      >
        Start unlock sequence
      </button>
    {/if}
  </div>
</Modal>
