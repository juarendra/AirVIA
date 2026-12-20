<script lang="ts">
  import { keycodeAt, getKeycodeLabel, getSelectedTarget, setSelectedTarget } from '../../store/app.svelte';

  let { layer, row, col }: { layer: number; row: number; col: number } = $props();

  const code = $derived(keycodeAt(layer, row, col));
  const fullLabel = $derived(getKeycodeLabel(code));
  const selected = $derived(getSelectedTarget());

  const isSelected = $derived(
    selected !== null && selected.type === 'key' && selected.layer === layer && selected.row === row && selected.col === col,
  );

  const SHORT_NAMES: Record<string, string> = {
    ESCAPE: 'ESC',
    BSPACE: 'BKSP',
    DELETE: 'DEL',
    SPACE: 'SPC',
    CAPSLOCK: 'CAPS',
    ENTER: 'ENT',
    LBRACKET: '[',
    RBRACKET: ']',
    BSLASH: '\\',
    SCOLON: ';',
    QUOTE: "'",
    GRAVE: '`',
    COMMA: ',',
    DOT: '.',
    SLASH: '/',
    MINUS: '-',
    EQUAL: '=',
    PGUP: 'PgUp',
    PGDOWN: 'PgDn',
    INSERT: 'INS',
    PSCREEN: 'PrtSc',
    SCROLLLOCK: 'ScrLk',
    APPLICATION: 'APP',
    TRNS: '▽',
  };

  function compactToken(tok: string): string {
    const clean = tok.replace(/^KC_/, '');
    return SHORT_NAMES[clean] ?? clean;
  }

  const labelParts = $derived.by((): { top: string; main: string } => {
    const raw = fullLabel.replace(/^KC_/, '');
    const mt = /^([A-Z+]+_T)\(([^)]+)\)$/.exec(raw);
    if (mt) return { top: mt[1]!, main: compactToken(mt[2]!) };

    const lt = /^LT\((\d+),([^)]+)\)$/.exec(raw);
    if (lt) return { top: `LT ${lt[1]}`, main: compactToken(lt[2]!) };

    const mod = /^(.+)\((MOD \d+)\)$/.exec(raw);
    if (mod) return { top: mod[2]!, main: compactToken(mod[1]!) };

    const osm = /^OSM\(([^)]+)\)$/.exec(raw);
    if (osm) return { top: 'OSM', main: osm[1]! };

    return { top: '', main: compactToken(raw) };
  });

  // Authentic mechanical keycap material color role (Alabaster Alpha / Slate Modifier / Signal Orange Accent / Recessed Socket)
  const capClass = $derived.by(() => {
    if (isSelected) return 'keycap keycap-accent keycap-selected';
    if (code === 0 || code === 1) return 'keycap keycap-empty';
    if (code === 0x0029 || code === 0x7c00) return 'keycap keycap-accent'; // ESC & BOOT
    // Modifiers, Enter, Tab, Bksp, Del, Caps, Layers, Mod-Tap, Layer-Tap, Tap Dance, Macros
    const isMod =
      (code >= 0x00e0 && code <= 0x00e7) ||
      code === 0x0028 || code === 0x002a || code === 0x002b || code === 0x0039 || code === 0x004c ||
      code >= 0x0100;
    return isMod ? 'keycap keycap-mod' : 'keycap keycap-alpha';
  });

  const subLegendClass = $derived(
    isSelected || code === 0x0029 || code === 0x7c00
      ? 'text-white/80'
      : 'text-[#2563eb]',
  );

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedTarget({ type: 'key', layer, row, col });
    }
  }

  function handleClick() {
    setSelectedTarget({ type: 'key', layer, row, col });
  }
</script>

<button
  id={`cell-${layer}-${row}-${col}`}
  onclick={handleClick}
  onkeydown={handleKeydown}
  tabindex={isSelected ? 0 : -1}
  aria-pressed={isSelected}
  title="{fullLabel} (0x{code.toString(16).toUpperCase().padStart(4, '0')})"
  class="flex flex-col items-center justify-center px-1 overflow-hidden leading-tight text-[10px] font-mono font-medium w-full h-full {capClass}"
>
  {#if labelParts.top}
    <span class="text-[8px] font-semibold truncate max-w-full leading-none {subLegendClass}">{labelParts.top}</span>
  {/if}
  <span class="truncate max-w-full">{labelParts.main}</span>
</button>
