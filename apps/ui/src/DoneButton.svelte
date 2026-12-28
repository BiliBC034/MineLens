<script lang="ts">
  import type { Shot } from '@minelens/core';
  import { t } from './lib/i18n.svelte.ts';
  import type { Source } from './lib/source.ts';

  /** One picture, or all those of a place: ticking a place off is ticking off what brought people there. */
  let { shots, source, short = false }: { shots: Shot[]; source: Source; short?: boolean } = $props();

  let error = $state('');
  /** Shows at once; the library takes a moment to answer. */
  let wanted = $state<boolean | null>(null);
  const real = $derived(shots.some((s) => s.done));
  const on = $derived(wanted ?? real);
  const by = $derived(shots.find((s) => s.done && s.doneBy)?.doneBy);
  const key = $derived(shots.map((s) => s.id).join());

  $effect(() => {
    void [key, real];
    wanted = null;
  });

  async function toggle() {
    const next = !on;
    wanted = next;
    error = '';
    try {
      await source.markDone($state.snapshot(shots), next);
    } catch (e) {
      wanted = null;
      error = t('saveFailed', { e: e instanceof Error ? e.message : String(e) });
    }
  }
</script>

<span class="wrap">
  <button class={['btn', { on }]} aria-pressed={on} title={t('doneHelp')} onclick={toggle}>
    <span class="box" aria-hidden="true"></span>{t(on ? 'done' : 'doneMark')}
  </button>
  {#if on && by && !short}<span class="dim small">{t('doneBy', { n: by })}</span>{/if}
  {#if error}<span class="bad small" role="alert">{error}</span>{/if}
</span>

<style>
  .wrap {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem 0.6rem;
  }
  .box {
    position: relative;
    flex: none;
    width: 18px;
    height: 18px;
    border: 2px solid var(--edge);
  }
  .on {
    border-color: var(--overworld);
  }
  .on .box {
    background: var(--overworld);
    border-color: var(--overworld);
  }
  .on .box::after {
    content: '';
    position: absolute;
    left: 4px;
    top: 0;
    width: 6px;
    height: 10px;
    border: solid var(--bg);
    border-width: 0 2px 2px 0;
    rotate: 45deg;
  }
</style>
