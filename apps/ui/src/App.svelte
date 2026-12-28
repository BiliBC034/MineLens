<script lang="ts">
  import type { SharedWorlds, Shot, Status, World } from '@minelens/core';
  import { MODEL_NAME, decisionLabel, dimensionOf, findPlaces, findsOf, hasCoords, structureOf, worldIdOf } from '@minelens/core';
  import { Capacitor } from '@capacitor/core';
  import type { User } from 'firebase/auth';
  import { SvelteSet } from 'svelte/reactivity';
  import Connect from './Connect.svelte';
  import CookieBanner from './CookieBanner.svelte';
  import Detail from './Detail.svelte';
  import Gallery from './Gallery.svelte';
  import Glyph from './Glyph.svelte';
  import Join from './Join.svelte';
  import Landing from './Landing.svelte';
  import Legal from './Legal.svelte';
  import MapView from './MapView.svelte';
  import PublicPicture from './PublicPicture.svelte';
  import SameWorld from './SameWorld.svelte';
  import SelectionBar from './SelectionBar.svelte';
  import Settings from './Settings.svelte';
  import SignIn from './SignIn.svelte';
  import Welcome from './Welcome.svelte';
  import Structures from './Structures.svelte';
  import Worlds from './Worlds.svelte';
  import { dimensionName, plain, searchText } from './lib/format.ts';
  import { view as measure } from './lib/analytics.svelte.ts';
  import { getLang, setLang, t } from './lib/i18n.svelte.ts';
  import { legalPage } from './lib/site.ts';
  import { type Source, bridge, desktopSource } from './lib/source.ts';

  type View = 'captures' | 'structures' | 'map' | 'worlds' | 'settings';
  const VIEWS: View[] = ['captures', 'structures', 'map', 'worlds', 'settings'];

  const [route, query] = location.hash.split('?');
  const connecting = route === '#/conectar';
  const legal = legalPage();
  const code = new URLSearchParams(query).get('c') ?? '';
  /** An invitation waits here until the person has signed in. */
  let joining = $state(route === '#/unirse');
  const native = Capacitor.isNativePlatform();

  let source = $state.raw<Source | null>(bridge ? desktopSource(bridge) : null);
  let user = $state.raw<User | null | undefined>(bridge ? null : undefined);
  let status = $state.raw<Status | null>(null);
  let shots = $state.raw<Shot[] | null>(null);
  let worlds = $state.raw<World[]>([]);
  let shared = $state.raw<SharedWorlds>({ me: '', albums: [] });
  let error = $state('');

  let view = $state<View>('captures');
  let text = $state('');
  let dimension = $state('');
  let scene = $state('');
  let only = $state<'' | 'coords' | 'favorite' | 'pending' | 'done' | 'mine' | 'theirs'>('');
  /** Shared by every section: '' is all of them, '-' those without one. */
  let world = $state('');
  let openId = $state<string | null>(null);
  /** The place the map should show when it opens. */
  let focus = $state<string | null>(null);

  if (bridge) {
    void bridge.status().then((s) => {
      status = s;
      setLang(s.settings.language);
    });
    bridge.onStatus((s) => (status = s));
  } else {
    void import('./lib/cloud.ts').then(({ auth, cloudSource, protect }) =>
      auth.onAuthStateChanged(async (u) => {
        if (u) await protect();
        if (auth.currentUser !== u) return;
        user = u;
        shots = null;
        worlds = [];
        source = u ? cloudSource(u.uid) : null;
      }),
    );
  }

  $effect(() =>
    source?.subscribe({
      shots: (s) => (shots = [...s].sort((a, b) => b.takenAt - a.takenAt)),
      worlds: (w) => (worlds = [...w].sort((a, b) => a.name.localeCompare(b.name))),
      albums: (a) => (shared = a),
      error: (m) => (error = m),
    }),
  );

  // One element scrolls for every section, so each has to remember where it was left.
  let main = $state<HTMLElement>();
  const scrolled: Partial<Record<View, number>> = {};
  $effect.pre(() => {
    const leaving = view;
    return () => {
      if (main) scrolled[leaving] = main.scrollTop;
    };
  });
  $effect(() => main?.scrollTo(0, scrolled[view] ?? 0));

  // Which section is open, and nothing else. Not while a computer is being connected.
  $effect(() => {
    if (connecting || user === undefined) return;
    measure(legal ?? (route === '#/captura' ? 'captura' : source ? `app/${view}` : ''));
  });

  const byId = $derived(new Map(worlds.map((w) => [w.id, w])));
  const all = $derived(shots ?? []);
  const inWorld = $derived(all.filter((s) => !world || (worldIdOf(s) ?? '-') === world));
  const places = $derived(findPlaces(all, worlds));

  const index = $derived(new Map(all.map((s) => [s.id, searchText(s, byId)])));
  const words = $derived(plain(text).split(/\s+/).filter(Boolean));
  const found = $derived(
    inWorld.filter(
      (s) =>
        (!dimension || dimensionOf(s) === dimension) &&
        (!scene || s.tags?.scene?.value === scene) &&
        (only !== 'coords' || hasCoords(s)) &&
        (only !== 'favorite' || s.favorite) &&
        (only !== 'done' || s.done) &&
        // Only what has something to go and see can be pending.
        (only !== 'pending' || (!s.done && Boolean(structureOf(s) || findsOf(s).length))) &&
        (only !== 'mine' || !s.by) &&
        (only !== 'theirs' || s.by) &&
        words.every((w) => index.get(s.id)!.includes(w)),
    ),
  );
  const unique = (values: (string | undefined)[]) => [...new Set(values.filter((v) => v !== undefined))].sort();
  const dimensions = $derived(unique(all.map(dimensionOf)));
  const scenes = $derived(unique(all.map((s) => s.tags?.scene?.value)));
  const filtered = $derived(Boolean(text || dimension || scene || only || world));

  // Choosing several, to change them all at once. Only one's own can be changed.
  let selecting = $state(false);
  const picked = new SvelteSet<string>();
  let lastPicked = '';
  const mine = $derived(found.filter((s) => !s.by));
  const chosen = $derived(selecting ? all.filter((s) => picked.has(s.id) && !s.by) : []);

  function pick(id: string, range: boolean) {
    if (!selecting) stopSelecting();
    selecting = true;
    const [a, b] = [lastPicked, id].map((x) => mine.findIndex((s) => s.id === x));
    if (range && a >= 0) for (const s of mine.slice(Math.min(a, b), Math.max(a, b) + 1)) picked.add(s.id);
    else if (picked.has(id)) picked.delete(id);
    else picked.add(id);
    lastPicked = id;
  }
  function stopSelecting() {
    selecting = false;
    picked.clear();
    lastPicked = '';
  }
  $effect(() => {
    if (view !== 'captures') stopSelecting();
  });

  // The arrows walk through whatever list the picture was opened from.
  const list = $derived(view === 'captures' ? found : inWorld);
  const position = $derived(list.findIndex((s) => s.id === openId));
  const open = $derived(position >= 0 ? list[position] : (all.find((s) => s.id === openId) ?? null));

  function clear() {
    text = dimension = scene = only = world = '';
  }

  // The phone's back button closes the picture instead of leaving the app.
  function show(id: string) {
    if (!openId) history.pushState({ shot: true }, '');
    openId = id;
  }
  function hide() {
    if (history.state?.shot) history.back();
    else openId = null;
  }

  const step = (n: number) => {
    const next = list[position + n];
    if (next) openId = next.id;
  };

  function showOnMap(id: string) {
    const place = places.find((p) => p.id === id);
    if (place) world = place.worldId ?? '-';
    focus = id;
    view = 'map';
  }

  const statusText = $derived.by(() => {
    if (!status) return '';
    if (status.busy === 'importing') return t('stImporting', { n: status.pending });
    if (status.busy === 'thinking') return t('stThinking', { n: status.pending });
    if (status.busy === 'uploading') return t('stUploading');
    if (status.ai === 'downloading') return t('stDownloading', { n: Math.round(status.aiProgress * 100) });
    return status.game ? t('stPlaying') : t('stWaiting');
  });
</script>

<!-- Links to other parts of the page only work from the start. -->
<svelte:window onpopstate={() => (openId = null)} onhashchange={() => location.hash.startsWith('#/') && location.reload()} onkeydown={(e) => e.key === 'Escape' && !openId && !e.defaultPrevented && stopSelecting()} />

{#if !connecting}<CookieBanner />{/if}
{#if legal}
  <Legal page={legal} />
{:else if connecting && !bridge}
  <Connect />
{:else if route === '#/captura' && !bridge}
  <PublicPicture {code} />
{:else if !bridge && user === undefined}
  <p class="wait">{t('loading')}</p>
{:else if !source}
  {#if native || joining}<SignIn full invited={joining} />{:else}<Landing />{/if}
{:else}
  <div class="shell">
    <header>
      <h1 class="pixel">MineLens</h1>
      <nav aria-label={t('sections')}>
        {#each VIEWS as id (id)}
          <button class={{ on: view === id }} aria-current={view === id ? 'page' : undefined} onclick={() => (view = id)}>
            <Glyph name={id} />
            <span>{t(id)}</span>
            {#if id === 'settings' && status?.update.status === 'available'}<i class="news" title={t('updAvailable', { v: status.update.version! })}></i>{/if}
          </button>
        {/each}
      </nav>
      {#if status}
        <p class={['status', { live: status.game }]} aria-live="polite">{statusText}</p>
      {/if}
    </header>

    {#if shots !== null}
      <div class="notice"><SameWorld {worlds} shots={all} {shared} {source} /></div>
    {/if}

    {#if view === 'captures' && all.length}
      <form class="filters" onsubmit={(e) => e.preventDefault()}>
        <label class="search">
          <span class="sr">{t('search')}</span>
          <input type="search" bind:value={text} placeholder={t('searchHint')} />
        </label>
        {#if worlds.length}
          <select bind:value={world} aria-label={t('world')}>
            <option value="">{t('allWorlds')}</option>
            {#each worlds as w (w.id)}<option value={w.id}>{w.name}</option>{/each}
            <option value="-">{t('noWorld')}</option>
          </select>
        {/if}
        {#if dimensions.length > 1}
          <select bind:value={dimension} aria-label={t('allDimensions')}>
            <option value="">{t('allDimensions')}</option>
            {#each dimensions as d (d)}<option value={d}>{dimensionName(d)}</option>{/each}
          </select>
        {/if}
        {#if scenes.length > 1}
          <select bind:value={scene} aria-label={t('allScenes')}>
            <option value="">{t('allScenes')}</option>
            {#each scenes as s (s)}<option value={s}>{decisionLabel('scene', s, getLang())}</option>{/each}
          </select>
        {/if}
        <select bind:value={only} aria-label={t('show')}>
          <option value="">{t('showAll')}</option>
          <option value="coords">{t('onlyCoords')}</option>
          <option value="favorite">{t('onlyFavorites')}</option>
          <option value="pending">{t('onlyPending')}</option>
          <option value="done">{t('onlyDone')}</option>
          {#if all.some((s) => s.by)}
            <option value="mine">{t('onlyMine')}</option>
            <option value="theirs">{t('onlyTheirs')}</option>
          {/if}
        </select>
        <button class="btn several" type="button" aria-pressed={selecting} onclick={() => (selecting ? stopSelecting() : (selecting = true))}>{t('select')}</button>
      </form>
    {/if}

    <main bind:this={main}>
      {#if view === 'captures' && status?.offerCaptions}
        <aside class="offer" aria-labelledby="offer">
          <div>
            <h2 id="offer">{t('offerTitle')}</h2>
            <p>{t('offerText', { m: MODEL_NAME })}</p>
          </div>
          <button class="btn main" onclick={() => bridge!.setting('captions', true)}>{t('offerYes')}</button>
          <button class="btn" onclick={() => bridge!.setting('captions', false)}>{t('offerNo')}</button>
        </aside>
      {/if}
      {#if error}<p class="error" role="alert">{t('loadError', { e: error })}</p>{/if}
      {#if view === 'settings'}
        <Settings {status} {user} count={all.length} />
      {:else if shots === null}
        {#if !error}<p class="wait">{t('loading')}</p>{/if}
      {:else if view === 'worlds'}
        <Worlds {worlds} shots={all} {places} {shared} {source} onjoin={() => (joining = true)} />
      {:else if view === 'structures'}
        <Structures {places} {worlds} {source} bind:world onopen={show} onmap={showOnMap} />
      {:else if view === 'map'}
        <MapView shots={all} {places} {worlds} {source} bind:world bind:focus onopen={show} onworlds={() => (view = 'worlds')} />
      {:else if all.length === 0}
        <section class="empty">
          <h2 class="pixel">{t('emptyTitle')}</h2>
          <p>{bridge ? t('emptyDesktop') : t('emptyWeb')}</p>
        </section>
      {:else if found.length === 0}
        <section class="empty">
          <h2 class="pixel">{t('noMatch')}</h2>
          <button class="btn" onclick={clear}>{t('clearFilters')}</button>
        </section>
      {:else}
        <Gallery shots={found} {source} total={filtered ? all.length : null} picked={selecting ? picked : null} onopen={show} onpick={pick} />
      {/if}
    </main>

    {#if selecting}
      <SelectionBar shots={chosen} {worlds} {source} everything={mine.length} onall={() => mine.forEach((s) => picked.add(s.id))} onclear={stopSelecting} />
    {/if}
  </div>

  {#if status?.welcome}<Welcome />{/if}

  {#if joining}
    <Join
      {source}
      {worlds}
      shots={shots}
      {code}
      onclose={(joined) => {
        joining = false;
        if (location.hash) history.replaceState(null, '', location.pathname);
        if (joined) view = 'worlds';
      }}
    />
  {/if}

  {#if open}
    <Detail
      signedIn={Boolean(shared.me)}
      shot={open}
      {source}
      {worlds}
      hasPrevious={position > 0}
      hasNext={position >= 0 && position < list.length - 1}
      onstep={step}
      onclose={hide}
    />
  {/if}
{/if}

<style>
  .shell {
    display: grid;
    grid-template-rows: auto auto auto 1fr auto;
    height: 100%;
  }
  header {
    display: flex;
    align-items: center;
    gap: 1.5rem;
    padding: calc(0.6rem + env(safe-area-inset-top)) 1.25rem 0;
    border-bottom: 1px solid var(--line);
  }
  h1 {
    font-size: 2rem;
    line-height: 1;
    font-weight: 400;
    color: var(--glow);
    padding-bottom: 0.4rem;
  }
  nav {
    display: flex;
    gap: 0.25rem;
    align-self: end;
  }
  nav button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 44px;
    padding: 0 0.8rem;
    background: none;
    border: 0;
    border-bottom: 3px solid transparent;
    color: var(--dim);
  }
  nav button:hover {
    color: var(--text);
  }
  nav button.on {
    color: var(--text);
    border-color: var(--glow);
  }
  .news {
    width: 8px;
    height: 8px;
    background: var(--glow);
  }
  .status {
    margin-left: auto;
    color: var(--dim);
    font-size: 0.9rem;
    padding-bottom: 0.4rem;
    text-align: right;
  }
  .status.live {
    color: var(--overworld);
  }
  .notice {
    grid-row: 2;
  }
  .filters {
    grid-row: 3;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding: 0.75rem 1.25rem;
  }
  .search {
    flex: 1 1 16rem;
  }
  .filters input,
  .filters select {
    width: 100%;
  }
  .filters select {
    width: auto;
    max-width: 100%;
  }
  main {
    /* So that what is placed absolutely inside scrolls with it. */
    position: relative;
    grid-row: 4;
    min-height: 0;
    overflow: auto;
  }
  .offer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin: 0.75rem 1.25rem;
    padding: 0.9rem 1rem;
    background: var(--panel);
    border-left: 4px solid var(--glow);
  }
  .offer div {
    flex: 1 1 22rem;
  }
  .offer h2 {
    font-size: 1rem;
    font-weight: 650;
  }
  .offer p {
    color: var(--dim);
    font-size: 0.9rem;
  }
  .wait {
    display: grid;
    place-content: center;
    min-height: 60vh;
    color: var(--dim);
  }
  .error {
    padding: 1rem 1.25rem;
    color: var(--bad);
  }
  @media (max-width: 760px) {
    header {
      gap: 1rem;
      padding-inline: 1rem;
    }
    h1 {
      padding-bottom: 0.6rem;
    }
    /* Within reach of the thumb. */
    nav {
      position: fixed;
      inset: auto 0 0;
      z-index: 5;
      gap: 0;
      padding-bottom: env(safe-area-inset-bottom);
      background: var(--panel);
      border-top: 1px solid var(--line);
    }
    nav button {
      flex: 1 1 0;
      flex-direction: column;
      justify-content: center;
      gap: 0.2rem;
      min-width: 0;
      min-height: 58px;
      padding: 0;
      border-bottom: 0;
      border-top: 3px solid transparent;
      font-size: 0.78rem;
    }
    main {
      padding-bottom: calc(60px + env(safe-area-inset-bottom));
    }
    .filters {
      padding-inline: 1rem;
      flex-wrap: nowrap;
      overflow-x: auto;
    }
    .search {
      flex: 0 0 11rem;
      order: -2;
    }
    /* In sight without having to scroll the row. */
    .several {
      flex: none;
      order: -1;
    }
    .filters select {
      flex: none;
    }
  }
</style>
