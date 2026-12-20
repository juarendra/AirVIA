<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tick } from 'svelte';

  let {
    show,
    title,
    onclose,
    children,
  }: {
    show: boolean;
    title: string;
    onclose: () => void;
    children?: Snippet;
  } = $props();

  let dialog: HTMLDivElement | undefined = $state();
  let previousFocus: HTMLElement | null = null;

  $effect(() => {
    if (show) {
      previousFocus = document.activeElement as HTMLElement;
      tick().then(() => {
        dialog?.focus();
      });
    } else {
      if (previousFocus) {
        previousFocus.focus();
        previousFocus = null;
      }
    }
  });

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') onclose();
  }
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && show) onclose(); }} />
{#if show}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onclick={onclose} role="presentation">
    <div
      bind:this={dialog}
      class="bg-surface-dark border border-surface-raised rounded-xl shadow-lg shadow-black/30 max-h-[85vh] flex flex-col overflow-hidden w-full max-w-lg outline-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      tabindex="-1"
      onkeydown={handleKeyDown}
      onclick={(e) => e.stopPropagation()}
    >
      <div class="flex items-center justify-between p-4 border-b border-surface-raised shrink-0">
        <h2 id="modal-title" class="text-lg font-semibold text-text-primary">{title}</h2>
        <button onclick={onclose} aria-label="Close dialog" class="text-text-dimmed hover:text-text-primary rounded-full hover:bg-surface-raised w-8 h-8 flex items-center justify-center text-xl leading-none">&times;</button>
      </div>
      <div class="p-4 text-text-primary flex-1 min-h-0 overflow-y-auto">
        {#if children}
          {@render children()}
        {/if}
      </div>
    </div>
  </div>
{/if}
