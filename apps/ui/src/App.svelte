<script lang="ts">
  import type { Shot, Status } from '@minelens/core';
  import { decisionLabel, hasCoords } from '@minelens/core';
  import type { User } from 'firebase/auth';
  import Connect from './Connect.svelte';
  import Detail from './Detail.svelte';
  import Gallery from './Gallery.svelte';
  import Login from './Login.svelte';
  import MapView from './MapView.svelte';
  import Settings from './Settings.svelte';
  import { dimensionName, dimensionOf, plain, searchText } from './lib/format.ts';
  import { type Source, bridge, desktopSource } from './lib/source.ts';

  type View = 'gallery' | 'map' | 'settings';

  const connecting = location.hash.startsWith('#/conectar');

  let source = $state.raw<Source | null>(bridge ? desktopSource(bridge) : null);
  let user = $state.raw<User | null | undefined>(bridge ? null : undefined);
  let status = $state.raw<Status | null>(null);
  let shots = $state.raw<Shot[] | null>(null);
  let error = $state('');

  let view = $state<View>('gallery');
  let text = $state('');
  let dimension = $state('');
  let scene = $state('');
  let world = $state('');
  let only = $state<'' | 'coords' | 'favorite'>('');
  let openId = $state<string | null>(null);

  if (bridge) {
    void bridge.status().then((s) => (status = s));
    bridge.onStatus((s) => (status = s));
  } else {
    void import('./lib/cloud.ts').then(({ auth, cloudSource }) =>
      auth.onAuthStateChanged((u) => {
        user = u;
        shots = null;
        source = u ? cloudSource(u.uid) : null;
      }),
    );
  }

  $effect(() => source?.subscribe((s) => (shots = [...s].sort((a, b) => b.takenAt - a.takenAt)), (m) => (error = m)));

  const index = $derived(new Map((shots ?? []).map((s) => [s.id, searchText(s)])));
  const words = $derived(plain(text).split(/\s+/).filter(Boolean));
  const found = $derived(
    (shots ?? []).filter(
      (s) =>
        (!dimension || dimensionOf(s) === dimension) &&
        (!scene || s.tags?.scene?.value === scene) &&
        (!world || s.world === world) &&
        (only !== 'coords' || hasCoords(s)) &&
        (only !== 'favorite' || s.favorite) &&
        words.every((w) => index.get(s.id)!.includes(w)),
    ),
  );
  const unique = (values: (string | undefined)[]) => [...new Set(values.filter((v) => v !== undefined))].sort();
  const dimensions = $derived(unique((shots ?? []).map(dimensionOf)));
  const scenes = $derived(unique((shots ?? []).map((s) => s.tags?.scene?.value)));
  const worlds = $derived(unique((shots ?? []).map((s) => s.world)));
  const filtered = $derived(Boolean(text || dimension || scene || world || only));

  const position = $derived(found.findIndex((s) => s.id === openId));
  const open = $derived(position >= 0 ? found[position] : ((shots ?? []).find((s) => s.id === openId) ?? null));

  function clear() {
    text = dimension = scene = world = only = '';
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
    const next = found[position + n];
    if (next) openId = next.id;
  };

  const views: [View, string][] = [
    ['gallery', 'Capturas'],
    ['map', 'Mapa'],
    ['settings', bridge ? 'Ajustes' : 'Cuenta'],
  ];

  const statusText = $derived.by(() => {
    if (!status) return '';
    if (status.busy === 'importing') return `Leyendo capturas, quedan ${status.pending}`;
    if (status.busy === 'thinking') return `Jeff está mirando, quedan ${status.pending}`;
    if (status.busy === 'uploading') return 'Subiendo a tu nube';
    if (status.ai === 'downloading') return `Descargando la IA, ${Math.round(status.aiProgress * 100)} %`;
    return status.game ? 'Minecraft abierto' : 'Esperando a Minecraft';
  });
</script>

<svelte:window onpopstate={() => (openId = null)} />

{#if connecting && !bridge}
  <Connect />
{:else if !bridge && user === undefined}
  <p class="wait">Abriendo…</p>
{:else if !source}
  <Login />
{:else}
  <div class="shell">
    <header>
      <h1 class="pixel">MineLens</h1>
      <nav aria-label="Secciones">
        {#each views as [id, label] (id)}
          <button class={{ on: view === id }} aria-current={view === id ? 'page' : undefined} onclick={() => (view = id)}>
            {label}
          </button>
        {/each}
      </nav>
      {#if status}
        <p class={['status', { live: status.game }]} aria-live="polite">{statusText}</p>
      {/if}
    </header>

    {#if view !== 'settings' && shots?.length}
      <form class="filters" onsubmit={(e) => e.preventDefault()}>
        <label class="search">
          <span class="sr">Buscar</span>
          <input type="search" bind:value={text} placeholder="Busca «torre», «nether», «julio»…" />
        </label>
        {#if dimensions.length > 1}
          <select bind:value={dimension} aria-label="Dimensión">
            <option value="">Todas las dimensiones</option>
            {#each dimensions as d (d)}<option value={d}>{dimensionName(d)}</option>{/each}
          </select>
        {/if}
        {#if scenes.length > 1}
          <select bind:value={scene} aria-label="Escena">
            <option value="">Todas las escenas</option>
            {#each scenes as s (s)}<option value={s}>{decisionLabel('scene', s)}</option>{/each}
          </select>
        {/if}
        {#if worlds.length > 1}
          <select bind:value={world} aria-label="Mundo o servidor">
            <option value="">Todos los mundos</option>
            {#each worlds as w (w)}<option value={w}>{w}</option>{/each}
          </select>
        {/if}
        <select bind:value={only} aria-label="Mostrar">
          <option value="">Con y sin coordenadas</option>
          <option value="coords">Solo con coordenadas</option>
          <option value="favorite">Solo favoritas</option>
        </select>
      </form>
    {/if}

    <main>
      {#if error}<p class="error" role="alert">No se han podido cargar las capturas: {error}</p>{/if}
      {#if view === 'settings'}
        <Settings {status} {user} count={shots?.length ?? 0} />
      {:else if shots === null}
        {#if !error}<p class="wait">Cargando tus capturas…</p>{/if}
      {:else if shots.length === 0}
        <section class="empty">
          <h2 class="pixel">Aún no hay capturas</h2>
          {#if bridge}
            <p>Pulsa F2 en Minecraft. Si tienes F3 abierto, también se guardan las coordenadas.</p>
          {:else}
            <p>Instala MineLens en tu ordenador y conéctalo con esta misma cuenta. Tus capturas aparecerán aquí solas.</p>
          {/if}
        </section>
      {:else if found.length === 0}
        <section class="empty">
          <h2 class="pixel">Nada coincide</h2>
          <button class="btn" onclick={clear}>Quitar filtros</button>
        </section>
      {:else if view === 'gallery'}
        <Gallery shots={found} {source} total={filtered ? shots.length : null} onopen={show} />
      {:else}
        <MapView shots={found} {source} onopen={show} />
      {/if}
    </main>
  </div>

  {#if open}
    <Detail
      shot={open}
      {source}
      hasPrevious={position > 0}
      hasNext={position >= 0 && position < found.length - 1}
      onstep={step}
      onclose={hide}
    />
  {/if}
{/if}

<style>
  .shell {
    display: grid;
    grid-template-rows: auto auto 1fr;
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
    min-height: 44px;
    padding: 0 0.9rem;
    background: none;
    border: 0;
    border-bottom: 3px solid transparent;
    color: var(--dim);
  }
  nav button.on {
    color: var(--text);
    border-color: var(--glow);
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
  .filters {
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
    height: 40px;
    padding: 0 0.7rem;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 2px;
  }
  .filters select {
    width: auto;
    max-width: 100%;
  }
  main {
    grid-row: 3;
    min-height: 0;
    overflow: auto;
  }
  .wait,
  .empty {
    display: grid;
    gap: 0.75rem;
    place-content: center;
    justify-items: center;
    min-height: 60vh;
    padding: 1.5rem;
    text-align: center;
    color: var(--dim);
  }
  .empty h2 {
    font-size: 2.25rem;
    line-height: 1;
    font-weight: 400;
    color: var(--text);
  }
  .empty p {
    max-width: 34rem;
  }
  .error {
    padding: 1rem 1.25rem;
    color: var(--bad);
  }
  @media (max-width: 640px) {
    header {
      flex-wrap: wrap;
      gap: 0 1rem;
      padding-inline: 1rem;
    }
    h1 {
      padding-bottom: 0;
    }
    nav {
      order: 3;
      width: 100%;
    }
    nav button {
      flex: 1;
      padding: 0 0.25rem;
    }
    .status {
      flex: 1;
      padding: 0;
    }
    .filters {
      padding-inline: 1rem;
      flex-wrap: nowrap;
      overflow-x: auto;
    }
    .search {
      flex: 0 0 13rem;
    }
    .filters select {
      flex: none;
    }
  }
</style>
