<script lang="ts">
  import { FINDS, type Place, STRUCTURES, type SightId, type World, sightName } from '@minelens/core';
  import DoneButton from './DoneButton.svelte';
  import SightIcon from './SightIcon.svelte';
  import { blocks, dimensionName, shortDay } from './lib/format.ts';
  import { t, tx } from './lib/i18n.svelte.ts';
  import type { Source } from './lib/source.ts';

  let {
    places,
    worlds,
    source,
    world = $bindable(),
    onopen,
    onmap,
  }: {
    places: Place[];
    worlds: World[];
    source: Source;
    world: string;
    onopen: (id: string) => void;
    onmap: (id: string) => void;
  } = $props();

  const names = $derived(new Map(worlds.map((w) => [w.id, w.name])));
  const shown = $derived(places.filter((p) => !world || (p.worldId ?? '-') === world));
  const groups = $derived(
    ([...Object.keys(STRUCTURES), ...Object.keys(FINDS)] as SightId[])
      .map((id) => ({ id, places: shown.filter((p) => p.what === id) }))
      .filter((g) => g.places.length),
  );
</script>

{#if places.length === 0}
  <section class="empty">
    <h2 class="pixel">{t('noStructuresTitle')}</h2>
    <p>{t('noStructures')}</p>
  </section>
{:else}
  <div class="page">
    {#if worlds.length}
      <select bind:value={world} aria-label={t('world')}>
        <option value="">{t('allWorlds')}</option>
        {#each worlds as w (w.id)}<option value={w.id}>{w.name}</option>{/each}
        <option value="-">{t('noWorld')}</option>
      </select>
    {/if}

    {#each groups as g (g.id)}
      <section>
        <header>
          <SightIcon id={g.id} size={48} />
          <h2>{tx(sightName(g.id))}</h2>
          <p class="dim">{t('placesCount', { n: g.places.length })}</p>
        </header>
        <ul>
          {#each g.places as p (p.id)}
            <li class={{ done: p.shots.some((s) => s.done) }} style:--dimension="var(--{p.dimension}, var(--edge))">
              <button class="thumb" onclick={() => onopen(p.shots[0].id)} aria-label={t('shotOf', { d: shortDay(p.shots[0].takenAt) })}>
                <img src={source.thumb(p.shots[0])} alt="" loading="lazy" width="160" height="100" />
                {#if p.shots.length > 1}<span class="pixel" title={t('photos', { n: p.shots.length })}>{p.shots.length}</span>{/if}
              </button>
              <div>
                <p class="pixel coords copyable">{blocks(p) || t('withoutCoords')}</p>
                <p class="dim small copyable">
                  {[p.dimension && dimensionName(p.dimension), names.get(p.worldId ?? ''), shortDay(p.shots[0].takenAt)]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                {#if p.seed}<p class="small ok">{t('confirmed')}</p>{/if}
              </div>
              <div class="actions">
                <DoneButton shots={p.shots} {source} short />
                {#if p.x !== undefined}<button class="btn" onclick={() => onmap(p.id)}>{t('seeOnMap')}</button>{/if}
              </div>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
{/if}

<style>
  .page {
    display: grid;
    gap: 2rem;
    max-width: 62rem;
    margin-inline: auto;
    padding: 1rem 1.25rem 3rem;
  }
  .page > select {
    justify-self: start;
    max-width: 100%;
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding-bottom: 0.6rem;
    border-bottom: 1px solid var(--line);
  }
  h2 {
    font-size: 1.25rem;
    font-weight: 650;
  }
  header p {
    margin-left: auto;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: 8.5rem 1fr auto;
    align-items: center;
    gap: 1rem;
    padding: 0.7rem 0;
    border-bottom: 1px solid var(--line);
  }
  li.done .thumb,
  li.done .coords {
    opacity: 0.55;
  }
  .thumb {
    position: relative;
    padding: 2px;
    background: var(--slot);
    border: 1px solid;
    border-color: var(--slot) var(--edge) var(--edge) var(--slot);
    line-height: 0;
  }
  .thumb:hover {
    border-color: var(--glow);
  }
  img {
    width: 100%;
    height: auto;
    aspect-ratio: 16 / 10;
    object-fit: cover;
  }
  .thumb span {
    position: absolute;
    right: 2px;
    bottom: 2px;
    padding: 0 0.4rem;
    background: rgb(15 14 18 / 0.82);
    color: #f4f1ec;
    font-size: 1.1rem;
    line-height: 1.3;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: end;
    gap: 0.5rem;
  }
  .coords {
    padding-left: 0.6rem;
    border-left: 4px solid var(--dimension);
    font-size: 1.6rem;
    line-height: 1.1;
  }
  .coords + p {
    margin-top: 0.3rem;
  }
  .ok {
    color: var(--overworld);
  }
  @media (max-width: 760px) {
    .page {
      padding-inline: 1rem;
    }
    li {
      grid-template-columns: 6.5rem 1fr;
    }
    .actions {
      grid-column: 1 / -1;
      justify-content: start;
    }
    .coords {
      font-size: 1.35rem;
    }
  }
</style>
