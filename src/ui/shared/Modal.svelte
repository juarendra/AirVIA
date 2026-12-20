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
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-[#14171c]/45 backdrop-blur-[2px] p-4" onclick={onclose} role="presentation">
    <div
      bind:this={dialog}
      class="bg-white border border-[#c7cfd9] rounded-xl shadow-[0_20px_50px_rgba(20,23,28,0.2)] max-h-[85vh] flex flex-col overflow-hidden w-full max-w-lg outline-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      tabindex="-1"
      onkeydown={handleKeyDown}
      onclick={(e) => e.stopPropagation()}
    >
      <div class="flex items-center justify-between px-4 py-3.5 border-b border-[#e2e6eb] bg-[#f8f9fa] shrink-0">
        <h2 id="modal-title" class="text-[15px] font-semibold tracking-tight text-[#14171c]">{title}</h2>
        <button onclick={onclose} aria-label="Close dialog" class="text-[#6b7685] hover:text-[#14171c] rounded-md hover:bg-[#e6eaef] w-7 h-7 flex items-center justify-center text-lg leading-none">&times;</button>
      </div>
      <div class="p-4 text-[#14171c] flex-1 min-h-0 overflow-y-auto">
        {#if children}
          {@render children()}
        {/if}
      </div>
    </div>
  </div>
{/if}
