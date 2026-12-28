<script lang="ts">
  import { type SharedWorlds, type Shot, type World, mergeWorlds, sameWorld } from '@minelens/core';
  import { t } from './lib/i18n.svelte.ts';
  import type { Source } from './lib/source.ts';

  let { worlds, shots, shared, source }: { worlds: World[]; shots: Shot[]; shared: SharedWorlds; source: Source } = $props();

  /** Pairs that the person has already said are different. */
  const KEY = 'worlds-apart';
  let apart = $state.raw<string[]>(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]);
  const keyOf = (a: World, b: World) => [a.id, b.id].sort().join('+');

  let busy = $state(false);
  let error = $state('');

  const pair = $derived.by(() => {
    for (const [i, a] of worlds.entries()) {
      for (const b of worlds.slice(i + 1)) if (sameWorld(a, b) && !apart.includes(keyOf(a, b))) return { a, b };
    }
    return null;
  });
  const plan = $derived(pair && mergeWorlds(pair.a, pair.b, shots));
  const album = $derived(plan && shared.albums.find((a) => a.id === plan.keep.album));
  /** The pictures that nobody else sees yet, and would if both were one. */
  const joining = $derived.by(() => {
    if (!pair || !album) return 0;
    const out = pair.a.album ? pair.b : pair.a;
    return out.album ? 0 : mergeWorlds(out, out, shots).move.filter((s) => !s.private).length;
  });
  const others = $derived(album ? Object.entries(album.members).filter(([id]) => id !== shared.me).map(([, n]) => n || t('someone')) : []);

  async function merge() {
    if (!plan) return;
    busy = true;
    error = '';
    const { keep, drop, move } = $state.snapshot(plan);
    try {
      await source.saveWorld(keep);
      await source.editAll(move.map((s) => [s, { worldId: keep.id }]));
      await source.saveWorld(drop);
    } catch (e) {
      error = t('saveFailed', { e: e instanceof Error ? e.message : String(e) });
    } finally {
      busy = false;
    }
  }

  function keepApart() {
    apart = [...apart, keyOf(pair!.a, pair!.b)];
    localStorage.setItem(KEY, JSON.stringify(apart));
  }
</script>

{#if pair}
  <aside aria-labelledby="same-world">
    <div>
      <h2 id="same-world">{t(pair.a.name === pair.b.name ? 'sameTitleName' : 'sameTitle', { a: pair.a.name, b: pair.b.name })}</h2>
      <p>
        {album && joining
          ? t('sameAlbum', { n: joining, w: others.join(', ') || t('someone') })
          : t('sameText')}
      </p>
      {#if error}<p class="bad" role="alert">{error}</p>{/if}
    </div>
    <button class="btn main" onclick={merge} disabled={busy}>{t(busy ? 'shareBusy' : album && joining ? 'sameJoin' : 'sameYes')}</button>
    <button class="btn" onclick={keepApart} disabled={busy}>{t('sameNo')}</button>
  </aside>
{/if}

<style>
  aside {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin: 0.75rem 1.25rem;
    padding: 0.9rem 1rem;
    background: var(--panel);
    border-left: 4px solid var(--overworld);
  }
  div {
    flex: 1 1 22rem;
  }
  h2 {
    font-size: 1rem;
    font-weight: 650;
    overflow-wrap: anywhere;
  }
  p:not(.bad) {
    color: var(--dim);
    font-size: 0.95rem;
  }
</style>
