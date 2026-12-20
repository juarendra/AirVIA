<script lang="ts">
  import { getActiveTab, setActiveTab } from '../store/app.svelte';
  import { getIsVial } from '../store/vial.svelte';
  import { navigationGroups, primaryMobileDestinations, advancedMobileDestinations, destinationById } from './navigation';
  import type { DestinationItem } from './navigation';
  import Icon from './shared/Icon.svelte';

  const active = $derived(getActiveTab());
  const isVial = $derived(getIsVial());

  let openGroups = $state<Record<string, boolean>>({
    'Special Macropad': true,
    'ZMK Ecosystem': true,
    'Vial Dynamic': true,
  });
  let sheetOpen = $state(false);

  function toggleGroup(label: string) {
    openGroups = { ...openGroups, [label]: !(openGroups[label] ?? true) };
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      sheetOpen = false;
    }
  }

  function select(item: DestinationItem) {
    setActiveTab(item.id);
    sheetOpen = false;
  }
</script>

<!-- Desktop navigation rail -->
<nav aria-label="Main navigation" class="hidden md:flex flex-col gap-3 px-2.5 py-3 bg-[#f6f7f9]">
  {#each navigationGroups as group}
    <div class="flex flex-col gap-0.5">
      <span class="px-2.5 py-1 text-[11px] font-semibold text-[#6b7685] select-none">{group.label}</span>
      {#each group.items as itemId}
        {@const dest = destinationById(itemId)}
        {#if dest}
          <button
            aria-current={active === dest.id ? 'page' : undefined}
            onclick={() => setActiveTab(dest.id)}
            class="relative flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors text-left
                   {active === dest.id
                     ? 'bg-white text-[#14171c] font-semibold shadow-[0_1px_2px_rgba(20,23,28,0.06)] ring-1 ring-[#d2d8e0]'
                     : 'text-[#4b5563] hover:text-[#14171c] hover:bg-[#ebedf0]'}"
          >
            {#if active === dest.id}
              <span class="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#e84b1a]"></span>
            {/if}
            <Icon name={dest.icon} class="w-4 h-4 shrink-0 {active === dest.id ? 'text-[#e84b1a]' : 'text-[#6b7685]'}" />
            <span class="truncate">{dest.label}</span>
          </button>
        {/if}
      {/each}
      {#each group.children ?? [] as parent}
        {@const isOpen = openGroups[parent.label] ?? true}
        <div class="mt-1">
          <button
            aria-expanded={isOpen}
            onclick={() => toggleGroup(parent.label)}
            class="flex w-full items-center justify-between rounded-md px-2.5 py-1 text-[11px] font-semibold text-[#6b7685] hover:text-[#14171c] hover:bg-[#ebedf0]"
          >
            <span class="flex items-center gap-1.5">
              {parent.label}
              {#if parent.label === 'Vial Dynamic' && isVial}
                <span class="w-1.5 h-1.5 rounded-full bg-[#15803d]"></span>
              {/if}
            </span>
            <Icon name="chevron-right" class="h-3.5 w-3.5 transition-transform {isOpen ? 'rotate-90' : ''}" />
          </button>
          {#if isOpen}
            {#each parent.items as itemId}
              {@const dest = destinationById(itemId)}
              {#if dest}
                <button
                  aria-current={active === dest.id ? 'page' : undefined}
                  onclick={() => setActiveTab(dest.id)}
                  class="relative flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 pl-7 text-[13px] transition-colors text-left
                         {active === dest.id
                           ? 'bg-white text-[#14171c] font-semibold shadow-[0_1px_2px_rgba(20,23,28,0.06)] ring-1 ring-[#d2d8e0]'
                           : 'text-[#4b5563] hover:text-[#14171c] hover:bg-[#ebedf0]'}"
                >
                  {#if active === dest.id}
                    <span class="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#e84b1a]"></span>
                  {/if}
                  <Icon name={dest.icon} class="w-3.5 h-3.5 shrink-0 {active === dest.id ? 'text-[#e84b1a]' : 'text-[#6b7685]'}" />
                  <span class="truncate">{dest.label}</span>
                </button>
              {/if}
            {/each}
          {/if}
        </div>
      {/each}
    </div>
  {/each}
</nav>

<!-- Mobile primary bar -->
<nav aria-label="Primary navigation" class="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#d2d8e0] pb-[env(safe-area-inset-bottom,0px)]">
  <div class="flex items-center justify-around h-14 px-1">
    {#each primaryMobileDestinations as item}
      <button
        aria-current={active === item.id ? 'page' : undefined}
        onclick={() => setActiveTab(item.id)}
        class="flex flex-col items-center justify-center gap-0.5 min-w-0 flex-1 py-1 transition-colors
               {active === item.id ? 'text-[#e84b1a] font-semibold' : 'text-[#6b7685]'}"
        title={item.title}
      >
        <Icon name={item.icon} class="w-5 h-5" />
        <span class="text-[10px] leading-none truncate max-w-full">{item.label}</span>
      </button>
    {/each}
    <button
      onclick={() => (sheetOpen = true)}
      class="flex flex-col items-center justify-center gap-0.5 min-w-0 flex-1 py-1 text-[#6b7685] transition-colors"
      title="More"
    >
      <Icon name="menu" class="w-5 h-5" />
      <span class="text-[10px] leading-none">More</span>
    </button>
  </div>
</nav>

<!-- Advanced sheet -->
{#if sheetOpen}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="fixed inset-0 z-50 bg-black/40 md:hidden"
    role="presentation"
    onclick={() => (sheetOpen = false)}
    onkeydown={handleKeydown}
  >
    <!-- svelte-ignore a11y_no_static_element_interactions a11y_click_events_have_key_events -->
    <div
      role="dialog"
      aria-label="Advanced navigation"
      tabindex="-1"
      class="absolute bottom-0 inset-x-0 bg-white rounded-t-xl border-t border-[#d2d8e0] pb-[env(safe-area-inset-bottom,0px)] max-h-[70vh] overflow-y-auto"
      onclick={(e) => e.stopPropagation()}
      onkeydown={() => {}}
    >
      <div class="flex items-center justify-between px-4 py-3 border-b border-[#d2d8e0]">
        <h2 class="text-sm font-semibold text-[#14171c]">More tools</h2>
        <button
          aria-label="Close"
          onclick={() => (sheetOpen = false)}
          class="p-1.5 rounded-md text-[#6b7685] hover:text-[#14171c] hover:bg-[#eceef1] transition-colors"
        >
          <Icon name="close" class="w-5 h-5" />
        </button>
      </div>
      <div class="flex flex-col gap-0.5 p-2">
        {#each advancedMobileDestinations as item}
          <button
            onclick={() => select(item)}
            class="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-[#14171c] hover:bg-[#f3f5f8] transition-colors text-left"
          >
            <Icon name={item.icon} class="w-4 h-4 text-[#6b7685] shrink-0" />
            <div class="flex flex-col min-w-0">
              <span class="font-medium truncate">{item.title}</span>
              <span class="text-xs text-[#6b7685] truncate">{item.description}</span>
            </div>
          </button>
        {/each}
      </div>
    </div>
  </div>
{/if}
