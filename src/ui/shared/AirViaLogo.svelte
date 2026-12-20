<script lang="ts">
  let {
    class: className = 'w-6 h-6',
    title = '',
  }: {
    class?: string;
    title?: string;
  } = $props();
</script>

<svg
  xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 32 32"
  fill="none"
  class={className}
  aria-hidden={title ? undefined : 'true'}
  role={title ? 'img' : undefined}
  aria-label={title || undefined}
>
  <!-- Sculpted anodized mechanical keycap skirt -->
  <rect x="2" y="8" width="22" height="22" rx="5.5" fill="#14171c" />
  <!-- Sculpted top keycap dish (slightly raised toward top for authentic 3D keycap perspective) -->
  <rect
    x="4.5"
    y="10"
    width="17"
    height="16"
    rx="3.5"
    fill="#262c36"
    stroke="#3e4654"
    stroke-width="0.75"
  />
  <!-- Precision geometric 'A' monogram legend -->
  <path
    d="M8.9 22.2L13 13.4L17.1 22.2"
    stroke="#ffffff"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <!-- Signal Orange switch crossbar -->
  <path
    d="M10.8 19.6H15.2"
    stroke="#e84b1a"
    stroke-width="2"
    stroke-linecap="round"
  />
  <!-- Concentric wireless 'Air' signal arcs radiating from top-right corner (center 18.5, 13.5) -->
  <path
    d="M19.67 5.18A8.4 8.4 0 0 1 26.82 12.33"
    stroke="#e84b1a"
    stroke-width="2.1"
    stroke-linecap="round"
  />
  <path
    d="M20.14 1.81A11.8 11.8 0 0 1 30.19 11.86"
    stroke="#e84b1a"
    stroke-width="2.1"
    stroke-linecap="round"
    opacity="0.75"
  />
</svg>
