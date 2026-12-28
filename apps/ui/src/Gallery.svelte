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
    picked,
    onopen,
    onpick,
  }: {
    shots: Shot[];
    source: Source;
    total: number | null;
    /** The ticked ones, while choosing several. */
    picked: ReadonlySet<string> | null;
    onopen: (id: string) => void;
    /** `range` also takes everything since the last one. */
    onpick: (id: string, range: boolean) => void;
  } = $props();

  const HOLD_MS = 450;
  let hold = 0;
  /** A long press ends in a click that must not undo it. */
  let held = false;

  function down(e: PointerEvent, s: Shot) {
    held = false;
    clearTimeout(hold);
    if (e.pointerType !== 'touch' || picked || s.by) return;
    hold = window.setTimeout(() => {
      held = true;
      navigator.vibrate?.(15);
      onpick(s.id, false);
    }, HOLD_MS);
  }
  const release = () => clearTimeout(hold);

  function click(e: MouseEvent, s: Shot) {
    if (held) held = false;
    else if (picked || ((e.ctrlKey || e.metaKey) && !s.by)) onpick(s.id, e.shiftKey);
    else onopen(s.id);
  }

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
        <button
          class={{ picked: picked?.has(s.id) }}
          aria-pressed={picked ? picked.has(s.id) : undefined}
          aria-label={picked ? t('tick', { d: `${shortDay(s.takenAt)}, ${timeText(s.takenAt)}` }) : undefined}
          disabled={Boolean(picked && s.by)}
          onpointerdown={(e) => down(e, s)}
          onpointerup={release}
          onpointermove={(e) => Math.abs(e.movementX) + Math.abs(e.movementY) > 6 && release()}
          onpointercancel={release}
          oncontextmenu={(e) => held && e.preventDefault()}
          onclick={(e) => click(e, s)}
        >
          <img
            src={source.thumb(s)}
            alt={s.caption ?? t('shotAt', { t: timeText(s.takenAt) })}
            loading="lazy"
            width="480"
            height="300"
          />
          {#if s.by}<span class="by">{s.by.name || t('someone')}</span>{/if}
          {#if s.done}<span class="done" title={t('done')}><span class="sr">{t('done')}</span></span>{/if}
          {#if picked && !s.by}<span class="tick" aria-hidden="true"></span>{/if}
          {#if s.favorite && !picked}<span class="star" aria-label={t('favorite')}>★</span>{/if}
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
  .done {
    position: absolute;
    right: 7px;
    bottom: 7px;
    width: 24px;
    height: 24px;
    background: var(--overworld);
    border: 1px solid var(--bg);
  }
  .done::after {
    content: '';
    position: absolute;
    left: 7px;
    top: 2px;
    width: 7px;
    height: 12px;
    border: solid var(--bg);
    border-width: 0 3px 3px 0;
    rotate: 45deg;
  }
  button.picked {
    border-color: var(--glow);
    outline: 3px solid var(--glow);
    outline-offset: -1px;
  }
  button:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .tick {
    position: absolute;
    top: 7px;
    right: 7px;
    width: 26px;
    height: 26px;
    background: rgb(15 14 18 / 0.7);
    border: 2px solid #f4f1ec;
  }
  .picked .tick {
    background: var(--glow);
  }
  /* A pixel tick: two strokes at right angles, turned. */
  .picked .tick::after {
    content: '';
    position: absolute;
    left: 7px;
    top: 2px;
    width: 8px;
    height: 13px;
    border: solid var(--on-glow);
    border-width: 0 3px 3px 0;
    rotate: 45deg;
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
