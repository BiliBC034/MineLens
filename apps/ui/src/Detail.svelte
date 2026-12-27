<script lang="ts">
  import {
    DECISIONS,
    type DecisionSpec,
    MODEL_NAMES,
    STRUCTURES,
    type Shot,
    type ShotEdit,
    type StructureId,
    type World,
    checkSeed,
    chunkbaseUrl,
    decisionLabel,
    dimensionOf,
    hasCoords,
    isStructure,
    linkedCoords,
    structureOf,
    worldIdOf,
  } from '@minelens/core';
  import StructureIcon from './StructureIcon.svelte';
  import { coordsText, dayText, dimensionName, timeText } from './lib/format.ts';
  import { getLang, t, tx } from './lib/i18n.svelte.ts';
  import { type Source, bridge } from './lib/source.ts';

  let {
    shot,
    source,
    worlds,
    hasPrevious,
    hasNext,
    onstep,
    onclose,
  }: {
    shot: Shot;
    source: Source;
    worlds: World[];
    hasPrevious: boolean;
    hasNext: boolean;
    onstep: (n: number) => void;
    onclose: () => void;
  } = $props();

  let dialog = $state<HTMLDialogElement>();
  let full = $state('');
  let missing = $state(false);
  let note = $state('');
  let copied = $state('');
  let confirming = $state(false);
  let placing = $state(false);
  let typed = $state({ x: '', y: '', z: '', dimension: 'overworld' });
  let error = $state('');

  const id = $derived(shot.id);
  const linked = $derived(linkedCoords(shot));
  const dimension = $derived(dimensionOf(shot));
  const structure = $derived(structureOf(shot));
  const worldId = $derived(worldIdOf(shot));
  const world = $derived(worlds.find((w) => w.id === worldId));
  const seed = $derived(structure && hasCoords(shot) ? checkSeed(structure, world, dimension, shot.x, shot.z) : undefined);
  const chunkbase = $derived(world && chunkbaseUrl(world, dimension, shot.x, shot.z));
  const names = $derived(
    (Object.keys(STRUCTURES) as StructureId[])
      .map((value) => ({ value, name: tx(STRUCTURES[value].name) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );
  const tags = $derived(
    Object.entries(shot.tags ?? {})
      .filter(([key]) => key in DECISIONS)
      .map(([key, d]) => ({
        title: tx((DECISIONS as Record<string, DecisionSpec>)[key].title),
        label: decisionLabel(key, d.value, getLang()),
        p: Math.round(d.p * 100),
      })),
  );

  $effect(() => dialog?.showModal());

  $effect(() => {
    let current = true;
    void id;
    full = '';
    missing = confirming = placing = false;
    copied = error = '';
    source.image(shot).then(
      (url) => current && (full = url),
      () => current && (missing = true),
    );
    return () => (current = false);
  });
  $effect(() => {
    note = shot.note ?? '';
  });

  async function edit(change: ShotEdit) {
    error = '';
    try {
      await source.edit(shot, change);
    } catch (e) {
      error = t('saveFailed', { e: e instanceof Error ? e.message : String(e) });
    }
  }

  function startPlacing() {
    typed = {
      x: String(Math.floor(shot.x ?? 0) || ''),
      y: String(Math.floor(shot.y ?? 0) || ''),
      z: String(Math.floor(shot.z ?? 0) || ''),
      dimension: dimension ?? 'overworld',
    };
    placing = true;
  }

  async function place(e: SubmitEvent) {
    e.preventDefault();
    const [x, y, z] = [typed.x, typed.y, typed.z].map(Number);
    await edit({ x, y, z, dimension: typed.dimension });
    placing = false;
  }

  async function chooseWorld(value: string) {
    if (value !== '+') return edit({ worldId: value });
    const name = prompt(t('worldName'))?.trim();
    if (!name) return;
    const id = crypto.randomUUID();
    await source.saveWorld({ id, name, editedAt: Date.now() });
    await edit({ worldId: id });
  }

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    copied = text;
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.target instanceof HTMLElement && e.target.matches('textarea, input, select')) return;
    if (e.key === 'ArrowLeft') onstep(-1);
    if (e.key === 'ArrowRight') onstep(1);
  }
</script>

<dialog bind:this={dialog} {onclose} {onkeydown} aria-label={t('shotOf', { d: dayText(shot.takenAt) })}>
  <div class="picture">
    <img src={full || source.thumb(shot)} alt={shot.caption ?? ''} class={{ loading: !full && !missing }} />
    {#if hasPrevious}<button class="step left" onclick={() => onstep(-1)} aria-label={t('previous')}>‹</button>{/if}
    {#if hasNext}<button class="step right" onclick={() => onstep(1)} aria-label={t('next')}>›</button>{/if}
  </div>

  <aside>
    <div class="top">
      <button class="btn" aria-pressed={shot.favorite ?? false} onclick={() => edit({ favorite: !shot.favorite })}>
        {shot.favorite ? '★' : '☆'}
        {t('favorite')}
      </button>
      <button class="btn" onclick={() => dialog?.close()}>{t('close')}</button>
    </div>

    <section class="where" style:--dimension="var(--{dimension}, var(--edge))">
      {#if placing}
        <form onsubmit={place}>
          {#each ['x', 'y', 'z'] as const as axis (axis)}
            <label>
              {axis.toUpperCase()}
              <input required inputmode="numeric" pattern="-?[0-9]+([.][0-9]+)?" bind:value={typed[axis]} />
            </label>
          {/each}
          <select bind:value={typed.dimension} aria-label={t('allDimensions')}>
            {#each ['overworld', 'the_nether', 'the_end'] as d (d)}<option value={d}>{dimensionName(d)}</option>{/each}
          </select>
          <div class="row">
            <button class="btn main">{t('save')}</button>
            <button class="btn" type="button" onclick={() => (placing = false)}>{t('cancel')}</button>
          </div>
        </form>
      {:else if hasCoords(shot)}
        <p class="pixel coords">{coordsText(shot)}</p>
        <p>{dimension ? dimensionName(dimension) : t('dimensionUnknown')}</p>
        {#if linked}
          <p class="dim">
            {t(linked.dimension === 'overworld' ? 'linkedOverworld' : 'linkedNether', { x: linked.x, z: linked.z })}
          </p>
        {/if}
        <div class="row">
          <button class="btn" onclick={() => copy(coordsText(shot).replaceAll(' / ', ' '))}>{t('copyCoords')}</button>
          <button class="btn" onclick={() => copy(`/tp @s ${coordsText(shot).replaceAll(' / ', ' ')}`)}>{t('copyTp')}</button>
          <button class="btn" onclick={startPlacing}>{t('editCoords')}</button>
        </div>
        {#if copied}<p class="dim" role="status">{t('copied', { t: copied })}</p>{/if}
      {:else}
        <p class="dim">{t('noCoords')}</p>
        <div class="row"><button class="btn" onclick={startPlacing}>{t('addCoords')}</button></div>
      {/if}
    </section>

    <section class="fields">
      <label for="structure">{t('structure')}</label>
      <div class="pick">
        {#if structure}<StructureIcon id={structure} size={40} />{/if}
        <select id="structure" value={structure ?? 'none'} onchange={(e) => edit({ structure: e.currentTarget.value })}>
          <option value="none">{t('noStructure')}</option>
          {#each names as n (n.value)}<option value={n.value}>{n.name}</option>{/each}
        </select>
      </div>
      {#if !structure && shot.structure === undefined && shot.maybe?.length}
        <p class="dim small">{t('maybeOne')}</p>
        <div class="row">
          {#each shot.maybe.filter(isStructure) as id (id)}
            <button class="btn guess" onclick={() => edit({ structure: id })}><StructureIcon {id} size={24} />{tx(STRUCTURES[id].name)}</button>
          {/each}
        </div>
      {/if}
      {#if structure}
        <p class="dim small">
          {shot.structure
            ? t('structureByYou')
            : t('structureByAi', { p: Math.round((shot.tags?.structure?.p ?? 0) * 100) })}
        </p>
        {#if seed}
          <p class="small ok">{t('seedConfirms', { x: seed.x, z: seed.z })}</p>
        {:else if seed === null}
          <p class="small bad">{t('seedDenies')}</p>
        {/if}
      {/if}

      <label for="world">{t('world')}</label>
      <select id="world" value={worldId ?? ''} onchange={(e) => chooseWorld(e.currentTarget.value)}>
        <option value="">{t('noWorld')}</option>
        {#each worlds as w (w.id)}<option value={w.id}>{w.name}</option>{/each}
        <option value="+">{t('newWorld')}</option>
      </select>
      {#if chunkbase}
        <p class="small"><a href={chunkbase} target="_blank" rel="noopener">{t('openChunkbase')}</a></p>
      {/if}
    </section>

    {#if shot.caption}
      <section>
        <h3>{t('whatYouSee')}</h3>
        <p>{shot.caption}</p>
        <p class="dim small">{t('autoCaption')}</p>
      </section>
    {/if}

    {#if tags.length}
      <section>
        <h3>{t('decisionsBy', { m: MODEL_NAMES.decider })}</h3>
        <dl>
          {#each tags as tag (tag.title)}
            <dt>{tag.title}</dt>
            <dd>{tag.label}</dd>
            <dd class="dim">{tag.p}%</dd>
          {/each}
        </dl>
      </section>
    {/if}

    <section>
      <label for="note"><h3>{t('yourNote')}</h3></label>
      <textarea
        id="note"
        rows="2"
        maxlength="2000"
        bind:value={note}
        placeholder={t('noteHint')}
        onchange={() => edit({ note: note.trim() })}
      ></textarea>
    </section>

    <p class="dim small">
      {dayText(shot.takenAt)}, {timeText(shot.takenAt)}<br />
      {shot.width} × {shot.height}{shot.gameVersion ? `, Minecraft ${shot.gameVersion}` : ''}{shot.biome
        ? `, ${t('biome', { b: shot.biome.replace(/_/g, ' ') })}`
        : ''}
    </p>
    {#if missing}<p class="dim small">{t('imageMissing')}</p>{/if}
    {#if error}<p class="bad" role="alert">{error}</p>{/if}

    <div class="row">
      {#if bridge}
        <button class="btn" onclick={() => bridge!.reveal(shot.id)}>{t('showFile')}</button>
      {:else if full}
        <a class="btn" href={full} download={shot.file.replace(/\.png$/i, '.webp')}>{t('download')}</a>
      {/if}
      {#if confirming}
        <button class="btn bad" onclick={() => (edit({ deleted: true }), dialog?.close())}>{t('removeYes')}</button>
        <button class="btn" onclick={() => (confirming = false)}>{t('cancel')}</button>
      {:else}
        <button class="btn" onclick={() => (confirming = true)}>{t('remove')}</button>
      {/if}
    </div>
    {#if confirming}<p class="dim small">{t('removeNote')}</p>{/if}
  </aside>
</dialog>

<style>
  dialog {
    width: 100vw;
    height: 100dvh;
    max-width: none;
    max-height: none;
    padding: 0;
    border: 0;
    background: var(--bg);
    color: var(--text);
  }
  dialog[open] {
    display: grid;
    grid-template-columns: 1fr minmax(18rem, 23rem);
  }
  .picture {
    position: relative;
    display: grid;
    min-width: 0;
    min-height: 0;
    background: #0b0a0d;
  }
  .picture img {
    width: 100%;
    height: 100%;
    min-height: 0;
    object-fit: contain;
    position: absolute;
    inset: 0;
  }
  .picture img.loading {
    filter: blur(6px);
  }
  .step {
    position: absolute;
    top: 50%;
    width: 44px;
    height: 64px;
    margin-top: -32px;
    background: rgb(15 14 18 / 0.7);
    border: 0;
    color: #fff;
    font-size: 1.75rem;
  }
  .step.left {
    left: 0;
  }
  .step.right {
    right: 0;
  }
  aside {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    overflow: auto;
    padding: calc(1rem + env(safe-area-inset-top)) 1.25rem calc(1.5rem + env(safe-area-inset-bottom));
    border-left: 1px solid var(--line);
  }
  .top {
    display: flex;
    justify-content: space-between;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .where {
    display: grid;
    gap: 0.35rem;
    padding-left: 0.9rem;
    border-left: 4px solid var(--dimension);
  }
  .where .row {
    margin-top: 0.35rem;
  }
  .coords {
    font-size: 2.4rem;
    line-height: 1;
    overflow-wrap: anywhere;
  }
  h3 {
    margin-bottom: 0.3rem;
    font-size: 0.95rem;
    font-weight: 600;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 0.25rem 1rem;
    margin: 0;
  }
  dt {
    color: var(--dim);
  }
  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  textarea {
    width: 100%;
    resize: vertical;
  }
  .fields {
    display: grid;
    gap: 0.35rem;
  }
  .fields label {
    font-weight: 600;
    font-size: 0.95rem;
  }
  .fields label:not(:first-child) {
    margin-top: 0.75rem;
  }
  .fields select {
    width: 100%;
  }
  .pick {
    display: flex;
    gap: 0.6rem;
    align-items: center;
  }
  .guess {
    padding-left: 0.5rem;
  }
  .ok {
    color: var(--overworld);
  }
  a:not(.btn) {
    color: var(--glow);
  }
  form {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
  }
  form input {
    width: 100%;
  }
  form select,
  form .row {
    grid-column: 1 / -1;
  }
  @media (max-width: 760px) {
    dialog[open] {
      display: block;
      overflow: auto;
    }
    .picture {
      aspect-ratio: 16 / 10;
    }
    aside {
      border: 0;
      overflow: visible;
      padding-top: 1rem;
    }
  }
</style>
