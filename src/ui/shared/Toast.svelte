<script module lang="ts">
  type ToastItem = { id: number; message: string; type: 'info' | 'success' | 'error' };

  let toasts = $state<ToastItem[]>([]);
  let next = 0;

  export function toast(message: string, type: 'info' | 'success' | 'error' = 'info') {
    const id = ++next;
    toasts = [...toasts, { id, message, type }];
    setTimeout(() => {
      toasts = toasts.filter((t) => t.id !== id);
    }, 3000);
  }
</script>

{#if toasts.length > 0}
  <div class="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
    {#each toasts as t (t.id)}
      <div
        role={t.type === 'error' ? 'alert' : 'status'}
        class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-medium bg-[#181b20] text-white shadow-[0_8px_24px_rgba(20,23,28,0.22)] border border-[#2d323b]"
      >
        <span
          class="w-2 h-2 rounded-full shrink-0
            {t.type === 'success' ? 'bg-[#22c55e]' : t.type === 'error' ? 'bg-[#ef4444]' : 'bg-[#e84b1a]'}"
        ></span>
        <span>{t.message}</span>
      </div>
    {/each}
  </div>
{/if}
