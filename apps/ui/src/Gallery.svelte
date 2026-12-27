<script lang="ts">
  import { type Shot, dimensionOf, findsOf, structureOf } from '@minelens/core';
  import SightIcon from './SightIcon.svelte';
  import { coordsText, shortDay, timeText } from './lib/format.ts';
  import { t } from './lib/i18n.svelte.ts';
  import type { Source } from './lib/source.ts';

  let {
    shots,
    source,
    total,
    onopen,
  }: { shots: Shot[]; source: Source; total: number | null; onopen: (id: string) => void } = $props();

  const isFirstOfDay = (i: number) => i === 0 || shortDay(shots[i - 1].takenAt) !== shortDay(shots[i].takenAt);
</script>

<div class="gallery">
  {#if total !== null}<p class="count">{t('countOf', { n: shots.length, total })}</p>{/if}
  <ul>
    {#each shots as s, i (s.id)}
      {const seen = $derived([structureOf(s), ...findsOf(s)].filter((id) => id !== undefined))}
      <li>
        <!-- Days flow one after another, so that a day with one picture does not take a whole row. -->
        <time class={{ first: isFirstOfDay(i) }} datetime={new Date(s.takenAt).toISOString()}>
          {isFirstOfDay(i) ? shortDay(s.takenAt) : timeText(s.takenAt)}
        </time>
        <button onclick={() => onopen(s.id)}>
          <img
            src={source.thumb(s)}
            alt={s.caption ?? t('shotAt', { t: timeText(s.takenAt) })}
            loading="lazy"
            width="480"
            height="300"
          />
          {#if s.by}<span class="by">{s.by.name || t('someone')}</span>{/if}
          {#if s.favorite}<span class="star" aria-label={t('favorite')}>★</span>{/if}
          {#if seen.length}
            <span class="seen">{#each seen.slice(0, 4) as id (id)}<SightIcon {id} size={26} />{/each}</span>
          {/if}
          {#if coordsText(s)}
            <span class="coords pixel" style:--dimension="var(--{dimensionOf(s)}, var(--edge))">{coordsText(s)}</span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>
</div>

<style>
  .gallery {
    padding: 0.25rem 1.25rem 3rem;
  }
  .count {
    color: var(--dim);
    font-size: 0.9rem;
  }
  time {
    display: block;
    margin-bottom: 0.2rem;
    color: var(--dim);
    font-size: 0.875rem;
  }
  time.first {
    color: var(--text);
    font-weight: 650;
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(15rem, 45%), 1fr));
    gap: 0.9rem 0.6rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  button {
    position: relative;
    display: block;
    width: 100%;
    padding: 3px;
    background: var(--slot);
    border: 1px solid;
    /* The bevel of an inventory slot: dark above, light below. */
    border-color: var(--slot) var(--edge) var(--edge) var(--slot);
    border-radius: 0;
  }
  button:hover {
    border-color: var(--glow);
  }
  img {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 16 / 10;
    object-fit: cover;
    background: var(--panel);
  }
  .coords {
    position: absolute;
    left: 3px;
    bottom: 3px;
    padding: 0.05rem 0.5rem 0.1rem;
    background: rgb(15 14 18 / 0.82);
    border-left: 4px solid var(--dimension);
    color: #f4f1ec;
    font-size: 1.25rem;
    line-height: 1.2;
  }
  .seen {
    display: flex;
    gap: 4px;
    position: absolute;
    top: 6px;
    left: 6px;
    padding: 3px;
    background: rgb(15 14 18 / 0.82);
    line-height: 0;
  }
  .by {
    position: absolute;
    top: 6px;
    right: 6px;
    max-width: 55%;
    padding: 0.05rem 0.5rem;
    overflow: hidden;
    background: rgb(15 14 18 / 0.82);
    color: #f4f1ec;
    font-size: 0.85rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .star {
    position: absolute;
    top: 6px;
    right: 9px;
    color: #f0b444;
    text-shadow: 0 1px 3px #000;
  }
  @media (max-width: 640px) {
    .gallery {
      padding-inline: 1rem;
    }
    ul {
      gap: 0.7rem 0.4rem;
    }
    .coords {
      font-size: 1.05rem;
      padding-inline: 0.35rem;
    }
  }
</style>
