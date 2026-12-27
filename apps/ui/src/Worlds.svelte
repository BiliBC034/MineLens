<script lang="ts">
  import { type Place, type SavedWorld, type SharedWorlds, type Shot, OLDER_VERSIONS, VERSIONS, type World, chunkbaseUrl, worldIdOf } from '@minelens/core';
  import ShareWorld from './ShareWorld.svelte';
  import { t } from './lib/i18n.svelte.ts';
  import { type Source, bridge } from './lib/source.ts';

  let {
    worlds,
    shots,
    places,
    shared,
    source,
    onjoin,
  }: { worlds: World[]; shots: Shot[]; places: Place[]; shared: SharedWorlds; source: Source; onjoin: () => void } = $props();

  let sharingId = $state('');
  const sharing = $derived(worlds.find((w) => w.id === sharingId));
  function others(w: World) {
    const album = shared.albums.find((a) => a.id === w.album);
    return album ? Object.keys(album.members).length - 1 : 0;
  }

  let editing = $state<World | null>(null);
  let deleting = $state(false);
  let saves = $state.raw<SavedWorld[]>([]);
  let copied = $state('');
  let error = $state('');

  const summary = (w: World) =>
    [
      t('photos', { n: shots.filter((s) => worldIdOf(s) === w.id).length }),
      t('structuresCount', { n: places.filter((p) => p.worldId === w.id).length }),
      w.version && `Minecraft ${w.version}`,
    ]
      .filter(Boolean)
      .join(', ');
  const versions = $derived([...new Set([editing?.version, ...VERSIONS, ...OLDER_VERSIONS].filter((v) => v !== undefined))]);

  function open(world?: World) {
    editing = world ? { ...world } : { id: crypto.randomUUID(), name: '', version: VERSIONS[0], editedAt: 0 };
    deleting = false;
    error = '';
    if (bridge && !saves.length) void bridge.localWorlds().then((w) => (saves = w));
  }

  async function save(world: World) {
    try {
      const seed = world.seed?.trim();
      await source.saveWorld({ ...$state.snapshot(world), name: world.name.trim(), seed: seed || undefined });
      editing = null;
    } catch (e) {
      error = t('saveFailed', { e: e instanceof Error ? e.message : String(e) });
    }
  }

  function copyFrom(name: string) {
    const from = saves.find((w) => w.name === name);
    if (from && editing) editing = { ...editing, name: editing.name || from.name, seed: from.seed, version: from.version };
  }

  async function copySeed(world: World) {
    await navigator.clipboard.writeText(world.seed!);
    copied = world.id;
  }

  const show = (dialog: HTMLDialogElement) => dialog.showModal();
</script>

<div class="page">
  <div class="intro">
    <p>{t('worldsIntro')}</p>
    <div class="row">
      <button class="btn main" onclick={() => open()}>{t('addWorld')}</button>
      {#if shared.me}<button class="btn" onclick={onjoin}>{t('joinWorld')}</button>{/if}
    </div>
  </div>

  <ul>
    {#each worlds as w (w.id)}
      {const chunkbase = $derived(chunkbaseUrl(w))}
      <li>
        <div>
          <h2>{w.name}</h2>
          <p class="dim small">{summary(w)}</p>
          {#if w.album}<p class="small shared">{others(w) ? t('albumWith', { n: others(w) }) : t('albumAlone')}</p>{/if}
        </div>
        <p class={['pixel', 'seed', { dim: !w.seed }]}>{w.seed ?? t('noSeed')}</p>
        <div class="row">
          {#if shared.me}<button class="btn" onclick={() => (sharingId = w.id)}>{t('share')}</button>{/if}
          <button class="btn" onclick={() => open(w)}>{t('edit')}</button>
          {#if w.seed}<button class="btn" onclick={() => copySeed(w)}>{copied === w.id ? t('seedCopied') : t('copySeed')}</button>{/if}
          {#if chunkbase}<a class="btn" href={chunkbase} target="_blank" rel="noopener">Chunkbase</a>{/if}
        </div>
      </li>
    {/each}
  </ul>
</div>

{#if sharing}
  <ShareWorld world={sharing} {shared} {source} onclose={() => (sharingId = '')} />
{/if}

{#if editing}
  {const world = $derived(editing)}
  <dialog {@attach show} onclose={() => (editing = null)} aria-label={world.name || t('addWorld')}>
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void save(world);
      }}
    >
      <h2 class="pixel">{world.name || t('addWorld')}</h2>
      {#if saves.length}
        <label>
          {t('fromSaves')}
          <select onchange={(e) => copyFrom(e.currentTarget.value)}>
            <option value="">{t('choose')}</option>
            {#each saves as s (s.name)}<option value={s.name}>{s.name}</option>{/each}
          </select>
        </label>
      {/if}
      <label>
        {t('worldName')}
        <input required maxlength="255" bind:value={world.name} placeholder={t('worldNameHint')} />
      </label>
      <label>
        {t('seed')}
        <input class="pixel big" maxlength="100" autocomplete="off" spellcheck="false" bind:value={world.seed} />
        <span class="dim small">{t('seedHint')}</span>
      </label>
      <label>
        {t('version')}
        <select bind:value={world.version}>
          {#each versions as v (v)}<option value={v}>{v}</option>{/each}
        </select>
        <span class="dim small">{t('versionHelp')}</span>
      </label>
      {#if error}<p class="bad" role="alert">{error}</p>{/if}
      <div class="row">
        <button class="btn main">{t('save')}</button>
        <button class="btn" type="button" onclick={() => (editing = null)}>{t('cancel')}</button>
        {#if world.album}
          <span class="dim small last">{t('albumFirst')}</span>
        {:else if worlds.some((w) => w.id === world.id)}
          <button
            class={['btn', 'last', { bad: deleting }]}
            type="button"
            onclick={() => (deleting ? save({ ...world, deleted: true }) : (deleting = true))}
          >
            {t('deleteWorld')}
          </button>
        {/if}
      </div>
      {#if deleting}<p class="dim small">{t('deleteWorldNote')}</p>{/if}
    </form>
  </dialog>
{/if}

<style>
  .page {
    max-width: 60rem;
    padding: 1.25rem 1.25rem 3rem;
  }
  .intro {
    display: flex;
    align-items: center;
    gap: 1.5rem;
    margin-bottom: 1rem;
  }
  .intro p {
    max-width: 38rem;
  }
  .intro .row {
    flex: none;
    margin-left: auto;
  }
  .shared {
    color: var(--overworld);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-items: center;
    gap: 0.75rem 1.5rem;
    padding: 1rem 0;
    border-top: 1px solid var(--line);
  }
  h2 {
    font-size: 1.15rem;
    font-weight: 650;
    overflow-wrap: anywhere;
  }
  .seed {
    font-size: 1.5rem;
    line-height: 1;
    overflow-wrap: anywhere;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  dialog {
    width: min(30rem, calc(100vw - 2rem));
    padding: 1.5rem;
    background: var(--bg);
    color: var(--text);
    border: 1px solid var(--edge);
    border-radius: 2px;
  }
  dialog::backdrop {
    background: rgb(10 9 13 / 0.7);
  }
  form {
    display: grid;
    gap: 1rem;
  }
  form h2 {
    font-size: 2rem;
    line-height: 1;
    font-weight: 400;
    color: var(--glow);
  }
  label {
    display: grid;
    gap: 0.3rem;
    font-weight: 600;
  }
  label span {
    font-weight: 400;
  }
  .big {
    font-size: 1.4rem;
  }
  .last {
    margin-left: auto;
  }
  @media (max-width: 760px) {
    .page {
      padding-inline: 1rem;
    }
    .intro {
      display: grid;
      justify-items: start;
      gap: 0.9rem;
    }
    .intro .row {
      margin: 0;
    }
    li {
      grid-template-columns: 1fr;
    }
  }
</style>
