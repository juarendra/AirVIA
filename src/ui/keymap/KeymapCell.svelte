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
  };

  function compactToken(tok: string): string {
    const clean = tok.replace(/^KC_/, '');
    return SHORT_NAMES[clean] ?? clean;
  }

  const labelParts = $derived.by((): { top: string; main: string } => {
    const raw = fullLabel.replace(/^KC_/, '');
    // Mod-Tap: e.g. LCTL_T(ESCAPE) -> top "LCTL_T", main "ESC"
    const mt = /^([A-Z+]+_T)\(([^)]+)\)$/.exec(raw);
    if (mt) return { top: mt[1]!, main: compactToken(mt[2]!) };

    // Layer-Tap: e.g. LT(2,SPACE) -> top "LT 2", main "SPC"
    const lt = /^LT\((\d+),([^)]+)\)$/.exec(raw);
    if (lt) return { top: `LT ${lt[1]}`, main: compactToken(lt[2]!) };

    // Mod-wrapped: e.g. KC_C(MOD 3) -> top "MOD 3", main "C"
    const mod = /^(.+)\((MOD \d+)\)$/.exec(raw);
    if (mod) return { top: mod[2]!, main: compactToken(mod[1]!) };

    // One-Shot Mod: OSM(LSFT) -> top "OSM", main "LSFT"
    const osm = /^OSM\(([^)]+)\)$/.exec(raw);
    if (osm) return { top: 'OSM', main: osm[1]! };

    return { top: '', main: compactToken(raw) };
  });

  const colorClass = $derived(
    code === 0 ? 'text-[var(--air-text-dimmed)]'
      : code === 1 ? 'text-[var(--air-text-dimmed)] italic opacity-60'
      : 'text-[var(--air-text-primary)]',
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
  class="flex flex-col items-center justify-center px-1 overflow-hidden leading-tight text-[10px] font-mono font-[var(--air-font-mono)] w-full h-full rounded-[var(--air-radius-md)]
         bg-[#162342] border border-[#1f3554]
         shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.3),0_1px_2px_rgba(0,0,0,0.5)]
         hover:border-[var(--air-cyan)] hover:shadow-[inset_0_1px_0_rgba(56,216,227,0.15),inset_0_-1px_0_rgba(0,0,0,0.3),0_0_8px_rgba(56,216,227,0.2)]
         {colorClass}
         {isSelected ? 'border-[var(--air-cyan)] shadow-[inset_0_1px_0_rgba(56,216,227,0.2),inset_0_-1px_0_rgba(0,0,0,0.3),0_0_12px_rgba(56,216,227,0.3)] text-[var(--air-cyan)]' : ''}"
>
  {#if labelParts.top}
    <span class="text-[8px] text-accent-violet truncate max-w-full leading-none">{labelParts.top}</span>
  {/if}
  <span class="truncate max-w-full">{labelParts.main}</span>
</button>
