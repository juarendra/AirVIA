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

<Modal show={open} title="Vial Security Unlock" onclose={close}>
  <div class="space-y-4">
    <p class="text-sm text-text-muted">
      To protect your keyboard from unauthorized modification, Vial requires holding the designated physical unlock keys simultaneously.
    </p>

    {#if status?.keys && status.keys.length > 0}
      <div class="p-3 rounded-xl bg-surface-elevated border border-surface-raised space-y-2">
        <div class="text-xs text-text-dimmed uppercase tracking-wider">Unlock Combo Matrix Keys</div>
        <div class="flex flex-wrap gap-2">
          {#each status.keys as k}
            <span class="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 font-mono text-xs">
              Row {k.row}, Col {k.col}
            </span>
          {/each}
        </div>
      </div>
    {/if}

    {#if polling}
      <div class="space-y-2">
        <div class="flex justify-between text-xs text-text-muted">
          <span>Hold keys until unlock completes...</span>
          <span class="font-mono text-accent-cyan">{counter}</span>
        </div>
        <div class="h-2 rounded-full bg-surface-raised overflow-hidden">
          <div
            class="h-full bg-accent-cyan transition-all duration-150"
            style="width: {Math.max(5, Math.min(100, ((50 - Math.min(50, counter)) / 50) * 100))}%"
          ></div>
        </div>
      </div>
    {:else}
      <button
        onclick={startUnlock}
        class="w-full px-4 py-2.5 rounded-xl bg-amber-400 text-bg-dark text-sm font-semibold hover:opacity-90"
      >
        Start Unlock Sequence
      </button>
    {/if}
  </div>
</Modal>
