<script lang="ts" module>
  /** Small one-colour pixel drawings for buttons: `x y w h` on a 12×12 grid. */
  const GLYPHS = {
    captures: ['0 3 12 1', '0 10 12 1', '0 3 1 8', '11 3 1 8', '4 1 4 2', '4 5 4 1', '4 8 4 1', '3 6 1 2', '8 6 1 2'],
    structures: ['5 0 2 1', '3 1 6 1', '1 2 10 1', '0 3 12 1', '2 5 1 5', '5 5 2 5', '9 5 1 5', '0 11 12 1'],
    map: ['0 1 4 1', '0 1 1 10', '4 2 4 1', '4 1 1 10', '7 2 1 9', '8 1 4 1', '11 1 1 10', '0 10 4 1', '4 10 4 1', '8 10 4 1'],
    worlds: ['4 0 4 1', '2 1 2 1', '8 1 2 1', '1 2 1 2', '10 2 1 2', '0 4 1 4', '11 4 1 4', '1 8 1 2', '10 8 1 2', '2 10 2 1', '8 10 2 1', '4 11 4 1', '3 4 3 2', '5 6 2 2', '7 3 2 1'],
    settings: ['0 2 12 1', '3 0 2 5', '0 6 12 1', '8 4 2 5', '0 10 12 1', '4 8 2 4'],
    star: ['5 0 2 3', '0 4 12 2', '4 3 4 1', '2 6 8 2', '2 8 3 2', '7 8 3 2', '1 10 2 1', '9 10 2 1'],
    check: ['10 2 2 2', '8 4 2 2', '6 6 2 2', '4 8 2 2', '2 6 2 2', '0 4 2 2'],
    down: ['5 0 2 7', '2 5 2 2', '8 5 2 2', '3 7 6 1', '4 8 4 1', '5 9 2 1', '0 11 12 1'],
  };
  export type GlyphName = keyof typeof GLYPHS;
</script>

<script lang="ts">
  let { name, size = 18 }: { name: GlyphName; size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">
  {#each GLYPHS[name] as r (r)}
    {const [x, y, w, h] = $derived(r.split(' '))}
    <rect {x} {y} width={w} height={h} />
  {/each}
</svg>
