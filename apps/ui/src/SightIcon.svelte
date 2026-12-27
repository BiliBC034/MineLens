<script lang="ts">
  import { type SightId, sightSvg } from '@minelens/core';

  let { id, size = 32 }: { id: SightId; size?: number } = $props();
</script>

<!-- Our own drawings, from the catalogue: nothing here comes from a user. -->
<span class="icon" style:width="{size}px" style:height="{size}px" aria-hidden="true">{@html sightSvg(id)}</span>

<style>
  .icon {
    display: inline-block;
    flex: none;
    line-height: 0;
  }
  .icon :global(svg) {
    width: 100%;
    height: 100%;
    /* Obsidian on a dark page would be invisible without an edge. */
    filter: drop-shadow(0 0 1px color-mix(in srgb, var(--text) 55%, transparent));
  }
</style>
