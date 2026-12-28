<script lang="ts">
  import {
    DECISIONS,
    type DecisionSpec,
    type FindId,
    MODEL_NAME,
    STRUCTURES,
    type Shot,
    type ShotEdit,
    type SightId,
    type World,
    biomeColour,
    biomeName,
    biomeOf,
    checkSeed,
    decisionLabel,
    dimensionOf,
    findsOf,
    hasCoords,
    isFind,
    isSight,
    isStructure,
    linkedCoords,
    sightName,
    structureOf,
    worldIdOf,
  } from '@minelens/core';
  import { Capacitor } from '@capacitor/core';
  import { untrack } from 'svelte';
  import Combo from './Combo.svelte';
  import DoneButton from './DoneButton.svelte';
  import SharePicture from './SharePicture.svelte';
  import SightIcon from './SightIcon.svelte';
  import WorldPicker from './WorldPicker.svelte';
  import { biomeChoices, findChoices, structureChoices } from './lib/choices.ts';
  import { biomesIn, coordsText, dayText, dimensionName, timeText } from './lib/format.ts';
  import { getLang, t, tx } from './lib/i18n.svelte.ts';
  import { sendPicture } from './lib/send.ts';
  import { type Source, bridge } from './lib/source.ts';

  let {
    shot: stored,
    source,
    worlds,
    signedIn,
    hasPrevious,
    hasNext,
    onstep,
    onclose,
  }: {
    shot: Shot;
    source: Source;
    worlds: World[];
    /** Sharing needs an account. */
    signedIn: boolean;
    hasPrevious: boolean;
    hasNext: boolean;
    onstep: (n: number) => void;
    onclose: () => void;
  } = $props();

  /** Edits show at once, and the next one builds on them, even if the library has not answered yet. */
  let mine = $state.raw<{ id: string; at: number; edit: ShotEdit }>({ id: '', at: 0, edit: {} });
  const waiting = $derived(mine.id === stored.id && (stored.editedAt ?? 0) < mine.at);
  const shot = $derived(waiting ? { ...stored, ...mine.edit } : stored);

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
  const seed = $derived(structure && hasCoords(shot) ? checkSeed(structure, world, dimension, shot.x, shot.z, shot.gameVersion) : undefined);
  const biome = $derived(biomeOf(shot, world));
  const around = $derived(biomesIn(shot, world).filter((b) => b !== biome));
  const found = $derived(findsOf(shot));
  const unsure = $derived(shot.found ? [] : (shot.maybeFinds ?? []).filter(isFind).filter((id) => !found.includes(id)));

  const structures = $derived([{ value: 'none', name: t('noStructure') }, ...structureChoices()]);
  /** Somebody else's, from a shared album: to look at, not to change. */
  const author = $derived(shot.by && (shot.by.name || t('someone')));
  const biomes = $derived([{ value: '', name: t('biomeAuto') }, ...biomeChoices()]);
  const finds = $derived(findChoices().filter((c) => !found.includes(c.value as FindId)));
  const tags = $derived(
    Object.entries(shot.tags ?? {})
      .filter(([key]) => Object.hasOwn(DECISIONS, key))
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
    // Only for another picture: this one changes whenever the AI or another device adds something to it.
    source.image(untrack(() => shot)).then(
      (url) => current && (full = url),
      () => current && (missing = true),
    );
    return () => (current = false);
  });
  const savedNote = $derived(shot.note ?? '');
  $effect(() => {
    void id;
    note = savedNote;
  });

  async function edit(change: ShotEdit) {
    error = '';
    mine = { id: shot.id, at: Date.now(), edit: { ...(waiting && mine.edit), ...change } };
    try {
      await source.edit(shot, change);
    } catch (e) {
      mine = { id: '', at: 0, edit: {} };
      error = t('saveFailed', { e: e instanceof Error ? e.message : String(e) });
    }
  }

  function startPlacing() {
    const block = (v?: number) => (v === undefined ? '' : String(Math.floor(v)));
    typed = { x: block(shot.x), y: block(shot.y), z: block(shot.z), dimension: dimension ?? 'overworld' };
    placing = true;
  }

  async function place(e: SubmitEvent) {
    e.preventDefault();
    const [x, y, z] = [typed.x, typed.y, typed.z].map(Number);
    await edit({ x, y, z, dimension: typed.dimension });
    placing = false;
  }

  const native = Capacitor.isNativePlatform();
  async function send(name: string) {
    try {
      await sendPicture(full, name);
    } catch (e) {
      error = t('shareFailed', { e: e instanceof Error ? e.message : String(e) });
    }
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

{#snippet swatch(id: string)}
  <span class="swatch" style:background="#{biomeColour(id).toString(16).padStart(6, '0')}"></span>
{/snippet}

{#snippet icon(id: string)}
  {#if isSight(id)}<SightIcon id={id as SightId} size={24} />{:else if id && id !== 'none'}{@render swatch(id)}{/if}
{/snippet}

<!-- On the window: the focus is lost when the arrow that had it goes away, on the last picture. -->
<svelte:window {onkeydown} />

<dialog bind:this={dialog} {onclose} aria-label={t('shotOf', { d: dayText(shot.takenAt) })}>
  <div class="picture">
    <img src={full || source.thumb(shot)} alt={shot.caption ?? ''} class={{ loading: !full && !missing }} />
    {#if hasPrevious}<button class="step left" onclick={() => onstep(-1)} aria-label={t('previous')}>‹</button>{/if}
    {#if hasNext}<button class="step right" onclick={() => onstep(1)} aria-label={t('next')}>›</button>{/if}
  </div>

  <aside>
    <div class="top">
      {#if author}
        <p class="author">{t('takenBy', { n: author })}</p>
      {:else}
        <button class="btn" aria-pressed={shot.favorite ?? false} onclick={() => edit({ favorite: !shot.favorite })}>
          {shot.favorite ? '★' : '☆'}
          {t('favorite')}
        </button>
      {/if}
      <button class="btn" onclick={() => dialog?.close()}>{t('close')}</button>
    </div>

    {#if structure || found.length || shot.done}<div><DoneButton shots={[shot]} {source} /></div>{/if}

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
        <p class="pixel coords copyable">{coordsText(shot)}</p>
        <p>{dimension ? dimensionName(dimension) : t('dimensionUnknown')}</p>
        {#if linked}
          <p class="dim copyable">
            {t(linked.dimension === 'overworld' ? 'linkedOverworld' : 'linkedNether', { x: linked.x, z: linked.z })}
          </p>
        {/if}
        <div class="row">
          <button class="btn" onclick={() => copy(coordsText(shot).replaceAll(' / ', ' '))}>{t('copyCoords')}</button>
          <button class="btn" onclick={() => copy(`/tp @s ${coordsText(shot).replaceAll(' / ', ' ')}`)}>{t('copyTp')}</button>
          {#if !author}<button class="btn" onclick={startPlacing}>{t('editCoords')}</button>{/if}
        </div>
        {#if copied}<p class="dim" role="status">{t('copied', { t: copied })}</p>{/if}
      {:else}
        <p class="dim">{t('noCoords')}</p>
        {#if !author}<div class="row"><button class="btn" onclick={startPlacing}>{t('addCoords')}</button></div>{/if}
      {/if}
    </section>

    {#if author}
      <section class="theirs">
        {#if structure || found.length}
          <ul class="around">
            {#each [structure, ...found].filter(isSight) as id (id)}<li><SightIcon {id} size={30} />{tx(sightName(id))}</li>{/each}
          </ul>
        {/if}
        {#if biome}
          <ul class="around">
            {#each [biome, ...around] as id (id)}<li>{@render swatch(id)}{biomeName(id, getLang())}</li>{/each}
          </ul>
        {/if}
        {#if world}<p class="copyable">{t('world')}: {world.name}</p>{/if}
      </section>
      {#if shot.note}
        <section>
          <h3>{t('noteBy', { n: author })}</h3>
          <p class="copyable">{shot.note}</p>
        </section>
      {/if}
    {:else}
      <section class="fields">
        <label for="structure">{t('structure')}</label>
        <div class="pick">
          {#if structure}<SightIcon id={structure} size={40} />{/if}
          <Combo id="structure" choices={structures} value={structure ?? 'none'} placeholder={t('typeToSearch')} {icon} onpick={(v) => edit({ structure: v })} />
        </div>
        {#if !structure && shot.structure === undefined && shot.maybe?.length}
          <p class="dim small">{t('maybeOne')}</p>
          <div class="row">
            {#each shot.maybe.filter(isStructure) as id (id)}
              <button class="btn guess" onclick={() => edit({ structure: id })}><SightIcon {id} size={24} />{tx(STRUCTURES[id].name)}</button>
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
            <p class="small ok copyable">{t('seedConfirms', { x: seed.x, z: seed.z })}</p>
          {:else if seed === null}
            <p class="small bad">{t('seedDenies')}</p>
          {/if}
        {/if}

        <label for="finds">{t('alsoSeen')}</label>
        {#if found.length}
          <ul class="chips">
            {#each found as id (id)}
              <li>
                <SightIcon {id} size={24} />{tx(sightName(id))}
                <button onclick={() => edit({ found: found.filter((f) => f !== id) })} aria-label={t('removeFind', { f: tx(sightName(id)) })}>×</button>
              </li>
            {/each}
          </ul>
        {/if}
        <Combo id="finds" choices={finds} placeholder={t('addFind')} {icon} onpick={(v) => edit({ found: [...found, v] })} />
        {#if unsure.length}
          <p class="dim small">{t('maybeFinds')}</p>
          <div class="row">
            {#each unsure as id (id)}
              <button class="btn guess" onclick={() => edit({ found: [...found, id] })}><SightIcon {id} size={24} />{tx(sightName(id))}</button>
            {/each}
          </div>
        {/if}

        <label for="biome">{t('biome')}</label>
        <div class="pick">
          {#if biome}{@render swatch(biome)}{/if}
          <Combo id="biome" choices={biomes} value={biome ?? ''} placeholder={t('biomeUnknown')} {icon} onpick={(v) => edit({ biome: v })} />
        </div>
        {#if biome && !shot.biome}<p class="dim small">{t('biomeFromSeed')}</p>{/if}
        {#if around.length}
          <p class="dim small">{t('biomesAround')}</p>
          <ul class="around">
            {#each around as id (id)}<li>{@render swatch(id)}{biomeName(id, getLang())}</li>{/each}
          </ul>
        {/if}

        <label for="world">{t('world')}</label>
        {#key id}<WorldPicker id="world" {worlds} {source} value={worldId ?? ''} onpick={(id) => edit({ worldId: id })} />{/key}
      </section>
    {/if}

    {#if shot.caption}
      <section>
        <h3>{t('whatYouSee')}</h3>
        <p class="copyable">{shot.caption}</p>
        <p class="dim small">{t('autoCaption')}</p>
      </section>
    {/if}

    {#if tags.length}
      <section>
        <h3>{t('decisionsBy', { m: MODEL_NAME })}</h3>
        <dl>
          {#each tags as tag (tag.title)}
            <dt>{tag.title}</dt>
            <dd>{tag.label}</dd>
            <dd class="dim">{tag.p}%</dd>
          {/each}
        </dl>
      </section>
    {/if}

    {#if !author}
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
      {#key id}<SharePicture {shot} {world} {source} {signedIn} onedit={edit} />{/key}
    {/if}

    <p class="dim small copyable">
      {dayText(shot.takenAt)}, {timeText(shot.takenAt)}<br />
      {shot.width} × {shot.height}{shot.gameVersion ? `, Minecraft ${shot.gameVersion}` : ''}
    </p>
    {#if missing}<p class="dim small">{t('imageMissing')}</p>{/if}
    {#if error}<p class="bad" role="alert">{error}</p>{/if}

    <div class="row">
      {#if bridge && !author}
        <button class="btn" onclick={() => bridge!.reveal(shot.id)}>{t('showFile')}</button>
      {:else if !bridge}
        <!-- From the start, or the buttons after it would move when the picture arrives. -->
        {const name = $derived(shot.file.replace(/\.png$/i, '.webp'))}
        {#if native}<button class="btn" onclick={() => send(name)} disabled={!full}>{t('sendPicture')}</button>
        {:else}<a class="btn" href={full || undefined} aria-disabled={!full} download={name}>{t('download')}</a>{/if}
      {/if}
      {#if confirming}
        <button class="btn bad" onclick={() => (edit({ deleted: true }), dialog?.close())}>{t('removeYes')}</button>
        <button class="btn" onclick={() => (confirming = false)}>{t('cancel')}</button>
      {:else if !author}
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
  .pick {
    display: flex;
    gap: 0.6rem;
    align-items: center;
  }
  .swatch {
    flex: none;
    width: 20px;
    height: 20px;
    border: 1px solid var(--edge);
  }
  .around {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 1rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .around li {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .author {
    align-self: center;
    font-weight: 650;
  }
  .theirs {
    display: grid;
    gap: 0.7rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .chips li {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    padding-left: 0.5rem;
    background: var(--panel);
    border: 1px solid var(--edge);
  }
  .chips button {
    min-width: 36px;
    min-height: 36px;
    padding: 0;
    background: none;
    border: 0;
    color: var(--dim);
    font-size: 1.2rem;
  }
  .chips button:hover {
    color: var(--bad);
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
