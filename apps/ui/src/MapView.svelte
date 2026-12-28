<script lang="ts">
  import {
    type Place,
    type Shot,
    type SightId,
    VERSIONS,
    type World,
    biomeColour,
    biomeMap,
    biomeName,
    dimensionOf,
    glimpseOf,
    hasCoords,
    oldest,
    parseSeed,
    findsOf,
    sightName,
    structureOf,
    worldIdOf,
  } from '@minelens/core';
  import { untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import DoneButton from './DoneButton.svelte';
  import SightIcon from './SightIcon.svelte';
  import { blocks, coordsText, dimensionName, shortDay } from './lib/format.ts';
  import { BiomeLayer } from './lib/biome-layer.ts';
  import { getLang, t, tx } from './lib/i18n.svelte.ts';
  import type { Source } from './lib/source.ts';

  let {
    shots,
    places,
    worlds,
    source,
    world = $bindable(),
    focus = $bindable(),
    onopen,
    onworlds,
  }: {
    shots: Shot[];
    places: Place[];
    worlds: World[];
    source: Source;
    world: string;
    focus: string | null;
    onopen: (id: string) => void;
    onworlds: () => void;
  } = $props();

  const NEARBY = 4000;

  type Placed = Shot & { x: number; y: number; z: number };
  const placed = $derived(shots.filter(hasCoords) as Placed[]);
  const key = (s: Shot) => worldIdOf(s) ?? '-';

  // Coordinates of different worlds mean nothing together, so the map always shows exactly one.
  const present = $derived([...new Set(placed.map(key))]);
  const current = $derived(present.includes(world) ? world : (present[0] ?? '-'));
  const currentWorld = $derived(worlds.find((w) => w.id === current));
  const names = $derived(new Map(worlds.map((w) => [w.id, w.name])));

  const mine = $derived(placed.filter((s) => key(s) === current));
  const dimensions = $derived([...new Set(mine.map((s) => dimensionOf(s) ?? 'overworld'))].sort());
  let chosen = $state('');
  const dimension = $derived(dimensions.includes(chosen) ? chosen : (dimensions.find((d) => d === 'overworld') ?? dimensions[0]));

  type Spot = Place & { x: number; z: number };
  const spots = $derived(
    places.filter((p) => (p.worldId ?? '-') === current && (p.dimension ?? 'overworld') === dimension && p.x !== undefined) as Spot[],
  );
  const others = $derived(mine.filter((s) => (dimensionOf(s) ?? 'overworld') === dimension && !structureOf(s) && !findsOf(s).length));

  const hidden = new SvelteSet<SightId | 'shots' | 'done'>();
  const kinds = $derived([...new Set(spots.map((p) => p.what))]);
  const toggle = (id: SightId | 'shots' | 'done') => (hidden.has(id) ? hidden.delete(id) : hidden.add(id));

  let width = $state(0);
  let height = $state(0);
  /** Blocks per pixel, and the block at the centre of the view. */
  let zoom = $state(1);
  let cx = $state(0);
  let cz = $state(0);
  let selectedId = $state<string | null>(null);
  const selected = $derived(spots.find((p) => p.id === selectedId));

  /** Frames everything, or only the neighbourhood of the newest picture: one far trip should not shrink the rest. */
  function fit(everything = true) {
    let points = [...spots.map((p) => ({ x: p.x, z: p.z, at: p.shots[0].takenAt })), ...others.map((s) => ({ x: s.x, z: s.z, at: s.takenAt }))];
    if (!points.length || !width) return;
    if (!everything) {
      const newest = points.reduce((a, b) => (b.at > a.at ? b : a));
      points = points.filter((p) => Math.hypot(p.x - newest.x, p.z - newest.z) < NEARBY);
    }
    const xs = points.map((p) => p.x);
    const zs = points.map((p) => p.z);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    cx = (x0 + x1) / 2;
    cz = (z0 + z1) / 2;
    zoom = Math.max((x1 - x0) / Math.max(width - 180, 60), (z1 - z0) / Math.max(height - 180, 60), 0.5);
  }

  $effect(() => {
    void [current, dimension];
    if (!width) return;
    untrack(() => {
      asked = null;
      const place = focus && places.find((p) => p.id === focus);
      if (place && place.x !== undefined) {
        chosen = place.dimension ?? 'overworld';
        selectedId = place.id;
        cx = place.x;
        cz = place.z!;
        zoom = 1;
        focus = null;
      } else if (!selected) {
        fit(false);
      }
    });
  });

  const sx = (x: number) => (x - cx) / zoom + width / 2;
  const sy = (z: number) => (z - cz) / zoom + height / 2;
  const inside = (m: { x: number; y: number }) => m.x > -60 && m.x < width + 60 && m.y > -60 && m.y < height + 60;

  const isDone = (p: Place) => p.shots.some((s) => s.done);
  const icons = $derived(
    spots
      .filter((p) => !hidden.has(p.what) && !(hidden.has('done') && isDone(p)))
      .map((place) => ({ place, x: sx(place.x), y: sy(place.z) }))
      .filter(inside),
  );

  /** Ordinary pictures that would overlap share one marker. */
  const clusters = $derived.by(() => {
    if (hidden.has('shots')) return [];
    const out: { x: number; y: number; shots: Placed[] }[] = [];
    for (const s of others) {
      const x = sx(s.x);
      const y = sy(s.z);
      const near = out.find((m) => Math.abs(m.x - x) < 64 && Math.abs(m.y - y) < 50);
      if (near) near.shots.push(s);
      else out.push({ x, y, shots: [s] });
    }
    return out.filter(inside);
  });

  const lines = $derived.by(() => {
    const step = [16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 65536, 262144, 1048576].find((n) => n / zoom >= 90) ?? 4194304;
    const range = (centre: number, size: number) => {
      const out: number[] = [];
      for (let v = Math.ceil((centre - (size / 2) * zoom) / step) * step; v <= centre + (size / 2) * zoom; v += step) out.push(v);
      return out;
    };
    return { x: range(cx, width), z: range(cz, height) };
  });

  const pointers = new Map<number, { x: number; y: number }>();
  let area = $state<HTMLDivElement>();
  let cursor = $state<{ x: number; z: number } | null>(null);
  /** Where the last press started. Once it has moved this far, or another finger has joined in, it is not a click. */
  const STILL = 6;
  let press: { x: number; y: number } | null = null;
  /** The block that was clicked, to say what biome it is. */
  let asked = $state<{ x: number; z: number } | null>(null);

  // Biomes: what the seed grows, painted under everything else.
  const seed = $derived(parseSeed(currentWorld?.seed ?? ''));
  /** The one it was made with: the oldest picture tells, however new the game is now. */
  const version = $derived(oldest([currentWorld?.version, ...mine.map((s) => s.gameVersion)]) ?? VERSIONS[0]);
  const biomes = $derived(seed === null || !dimension ? null : biomeMap(seed, dimension, version));
  const BIOMES_KEY = 'map-biomes';
  /** All of them, only what the pictures show, or none. */
  type BiomeMode = 'all' | 'seen' | 'off';
  const saved = localStorage.getItem(BIOMES_KEY);
  let mode = $state<BiomeMode>(saved === 'off' || saved === 'seen' ? saved : 'all');
  const painting = $derived(mode !== 'off');
  const here = $derived(mine.filter((s) => (dimensionOf(s) ?? 'overworld') === dimension));
  /** As text, so that a picture getting a note or a tag does not count as a new view. */
  const views = $derived(mode === 'seen' ? JSON.stringify(here.map(glimpseOf).filter((g) => g !== null)) : '');
  let canvas = $state<HTMLCanvasElement>();
  let layer = $state.raw<BiomeLayer | null>(null);
  let tick = $state(0);
  const explored = $derived((void tick, mode === 'seen' ? layer?.explored : undefined));
  function biomeAt(x: number, z: number) {
    const biome = biomes?.at(x, z);
    return biome === undefined || (mode === 'seen' && !explored?.has(x, z, biome)) ? null : biomes!.names[biome];
  }

  function setMode(next: BiomeMode) {
    mode = next;
    localStorage.setItem(BIOMES_KEY, next);
  }

  $effect(() => {
    if (!biomes || !painting) return;
    const next = new BiomeLayer({ seed: seed!, dimension, version }, views ? JSON.parse(views) : null, () => tick++);
    layer = next;
    return () => {
      next.close();
      layer = null;
    };
  });

  $effect(() => {
    void tick;
    const view = [cx, cz, zoom, width, height] as const;
    if (!canvas || !layer || !width) return;
    const current = layer;
    const target = canvas;
    // Several changes in one frame are one repaint.
    const frame = requestAnimationFrame(() => {
      const ratio = devicePixelRatio;
      const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
      if (target.width !== w || target.height !== h) [target.width, target.height] = [w, h];
      current.draw(target.getContext('2d')!, view[0], view[1], view[2] / ratio, w, h);
    });
    return () => cancelAnimationFrame(frame);
  });

  function zoomAt(px: number, py: number, factor: number) {
    const next = Math.min(Math.max(zoom * factor, 0.05), 50000);
    cx += (px - width / 2) * (zoom - next);
    cz += (py - height / 2) * (zoom - next);
    zoom = next;
  }

  const local = (e: { clientX: number; clientY: number }) => {
    const r = area!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function down(e: PointerEvent) {
    if ((e.target as Element).closest('button, a, .card')) return;
    point(e);
    area!.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    press = pointers.size === 1 && e.button === 0 ? local(e) : null;
    selectedId = null;
  }

  function blockAt(e: PointerEvent) {
    const p = local(e);
    return { x: Math.floor((p.x - width / 2) * zoom + cx), z: Math.floor((p.y - height / 2) * zoom + cz) };
  }
  const point = (e: PointerEvent) => (cursor = blockAt(e));

  function move(e: PointerEvent) {
    const now = local(e);
    if (e.pointerType === 'mouse') point(e);
    const before = pointers.get(e.pointerId);
    if (!before) return;
    if (press && Math.hypot(now.x - press.x, now.y - press.y) > STILL) press = null;
    const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const d0 = Math.hypot(before.x - other.x, before.y - other.y);
      const d1 = Math.hypot(now.x - other.x, now.y - other.y);
      if (d1 > 0) zoomAt((now.x + other.x) / 2, (now.y + other.y) / 2, d0 / d1);
    } else {
      cx -= (now.x - before.x) * zoom;
      cz -= (now.y - before.y) * zoom;
    }
    pointers.set(e.pointerId, now);
  }

  function up(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (press && e.type === 'pointerup') {
      const block = blockAt(e);
      // Again on the same place puts it away.
      const again = asked && Math.hypot(sx(asked.x) - press.x, sy(asked.z) - press.y) < STILL * 2;
      asked = again ? null : block;
    }
    press = null;
  }

  function wheel(e: WheelEvent) {
    e.preventDefault();
    const p = local(e);
    zoomAt(p.x, p.y, Math.exp(e.deltaY * 0.0015));
  }

  function openCluster(m: { x: number; y: number; shots: Placed[] }) {
    const [first, ...rest] = m.shots;
    const apart = rest.some((s) => Math.hypot(s.x - first.x, s.z - first.z) > 8);
    if (apart && zoom > 0.1) zoomAt(m.x, m.y, 0.35);
    else onopen(first.id);
  }

</script>

{#if placed.length === 0}
  <section class="empty">
    <h2 class="pixel">{t('mapEmptyTitle')}</h2>
    <p>{t('mapEmpty')}</p>
  </section>
{:else}
  <div class="wrap">
    <div class="bar">
      <select value={current} onchange={(e) => (world = e.currentTarget.value)} aria-label={t('world')}>
        {#each present as id (id)}<option value={id}>{names.get(id) ?? t('noWorld')}</option>{/each}
      </select>
      {#each dimensions as d (d)}
        <button
          class={['btn', { on: d === dimension }]}
          aria-pressed={d === dimension}
          style:--dimension="var(--{d}, var(--edge))"
          onclick={() => (chosen = d)}
        >
          {dimensionName(d)}
        </button>
      {/each}
      {#if biomes}
        <span class="biomes">
          <span class="swatch" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
          <select value={mode} onchange={(e) => setMode(e.currentTarget.value as BiomeMode)} aria-label={t('biomes')}>
            <option value="all">{t('biomesAll')}</option>
            <option value="seen">{t('biomesSeen')}</option>
            <option value="off">{t('biomesOff')}</option>
          </select>
          {#if explored}<span class="dim">{t('biomesFound', { n: explored.size })}</span>{/if}
        </span>
      {:else if currentWorld && seed === null}
        <button class="hint" onclick={onworlds}>{t('biomesNeedSeed')}</button>
      {/if}
      <span class="end">
        <button class="btn step" onclick={() => zoomAt(width / 2, height / 2, 2)} aria-label={t('zoomOut')}>−</button>
        <button class="btn step" onclick={() => zoomAt(width / 2, height / 2, 0.5)} aria-label={t('zoomIn')}>+</button>
        <button class="btn" onclick={() => fit()}>{t('fitAll')}</button>
      </span>
    </div>

    <div class="legend">
      {#each kinds as id (id)}
        <button class={{ off: hidden.has(id) }} aria-pressed={!hidden.has(id)} onclick={() => toggle(id)}>
          <SightIcon {id} size={24} />
          {tx(sightName(id))}
        </button>
      {/each}
      {#if others.length}
        <button class={{ off: hidden.has('shots') }} aria-pressed={!hidden.has('shots')} onclick={() => toggle('shots')}>
          <span class="dot"></span>{t('otherShots')}
        </button>
      {/if}
      {#if spots.some(isDone)}
        <button class={{ off: hidden.has('done') }} aria-pressed={!hidden.has('done')} onclick={() => toggle('done')}>
          <span class="badge" aria-hidden="true"></span>{t('mapDone')}
        </button>
      {/if}
    </div>

    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class={['area', { painted: layer }]}
      bind:this={area}
      bind:clientWidth={width}
      bind:clientHeight={height}
      style:--dimension="var(--{dimension}, var(--edge))"
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      onpointerleave={(e) => e.pointerType === 'mouse' && (cursor = null)}
      onwheel={wheel}
    >
      {#if biomes && painting}<canvas bind:this={canvas} aria-hidden="true"></canvas>{/if}
      <svg class="grid" aria-hidden="true" {width} {height}>
        {#each lines.x as x (x)}
          <line x1={sx(x)} x2={sx(x)} y1="0" y2={height} class={{ zero: x === 0 }} />
          <text x={sx(x) + 5} y="16">X {x}</text>
        {/each}
        {#each lines.z as z (z)}
          <line x1="0" x2={width} y1={sy(z)} y2={sy(z)} class={{ zero: z === 0 }} />
          <text x="6" y={sy(z) - 6}>Z {z}</text>
        {/each}
      </svg>

      {#each clusters as m (m.shots[0].id)}
        <button
          class="shot"
          style:left="{m.x}px"
          style:top="{m.y}px"
          onclick={() => openCluster(m)}
          aria-label={m.shots.length > 1
            ? t('shotsNear', { n: m.shots.length, c: coordsText(m.shots[0]) })
            : `${t('shotOf', { d: shortDay(m.shots[0].takenAt) })} ${coordsText(m.shots[0])}`}
        >
          <img src={source.thumb(m.shots[0])} alt="" draggable="false" />
          {#if m.shots.length > 1}<span class="pixel">{m.shots.length}</span>{/if}
        </button>
      {/each}

      {#each icons as { place, x, y } (place.id)}
        <button
          class={['pin', { on: place.id === selectedId, sure: place.seed, done: isDone(place) }]}
          style:left="{x}px"
          style:top="{y}px"
          onclick={() => (selectedId = place.id)}
          aria-label="{tx(sightName(place.what))} {blocks(place)}{isDone(place) ? `, ${t('done')}` : ''}"
        >
          <SightIcon id={place.what} size={34} />
          {#if isDone(place)}<span class="badge" aria-hidden="true"></span>{/if}
          <span class="tip pixel">{blocks(place)}</span>
        </button>
      {/each}

      {#if asked}
        {const biome = $derived(biomeAt(asked.x, asked.z))}
        <div class={['asked', { under: sy(asked.z) < 80 }]} style:left="{sx(asked.x)}px" style:top="{sy(asked.z)}px" role="status">
          {#if biome}
            <p><i style:background="#{biomeColour(biome).toString(16).padStart(6, '0')}"></i>{biomeName(biome, getLang())}</p>
          {:else if explored}
            <p>{t('biomeHidden')}</p>
          {/if}
          <p class="pixel">X {asked.x}&ensp;Z {asked.z}</p>
        </div>
      {/if}

      {#if selected}
        <div class="card">
          <header>
            <SightIcon id={selected.what} size={40} />
            <div>
              <h2>{tx(sightName(selected.what))}</h2>
              <p class="pixel copyable">{blocks(selected)}</p>
            </div>
            <button class="btn" onclick={() => (selectedId = null)}>{t('close')}</button>
          </header>
          {#if selected.seed}<p class="small ok">{t('confirmed')}</p>{/if}
          <DoneButton shots={selected.shots} {source} />
          <div class="strip">
            {#each selected.shots as s (s.id)}
              <button onclick={() => onopen(s.id)} aria-label={t('shotOf', { d: shortDay(s.takenAt) })}>
                <img src={source.thumb(s)} alt="" draggable="false" />
              </button>
            {/each}
          </div>
        </div>
      {/if}
      {#if cursor}
        {const biome = $derived(biomeAt(cursor.x, cursor.z))}
        <p class="cursor" aria-hidden="true">
          {#if biome}
            <i style:background="#{biomeColour(biome).toString(16).padStart(6, '0')}"></i>
            {biomeName(biome, getLang())}
          {/if}
          <span class="pixel">X {cursor.x}  Z {cursor.z}</span>
        </p>
      {/if}
    </div>
  </div>
{/if}

<style>
  .wrap {
    display: grid;
    grid-template-rows: auto auto 1fr;
    height: 100%;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding: 0.75rem 1.25rem 0.5rem;
  }
  .bar select {
    max-width: 14rem;
  }
  .bar .on {
    border-color: var(--dimension);
    box-shadow: inset 0 -3px var(--dimension);
  }
  .end {
    display: flex;
    gap: 0.5rem;
    margin-left: auto;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 1rem;
    padding: 0 1.25rem 0.5rem;
    white-space: nowrap;
    /* Two rows; with more to show, it scrolls instead of eating the map. */
    max-height: calc(72px + 0.5rem);
    overflow-y: auto;
  }
  .legend button {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 36px;
    padding: 0;
    background: none;
    border: 0;
  }
  .legend .off {
    opacity: 0.4;
    text-decoration: line-through;
  }
  .bar .hint {
    align-self: center;
    padding: 0;
    background: none;
    border: 0;
    color: var(--glow);
    text-decoration: underline;
  }
  /* A green square with a tick, on what has been seen to. */
  .badge {
    position: relative;
    display: inline-block;
    width: 16px;
    height: 16px;
    background: var(--overworld);
    border: 1px solid var(--bg);
  }
  .badge::after {
    content: '';
    position: absolute;
    left: 4px;
    top: 1px;
    width: 5px;
    height: 8px;
    border: solid var(--bg);
    border-width: 0 2px 2px 0;
    rotate: 45deg;
  }
  .pin .badge {
    position: absolute;
    right: -5px;
    top: -5px;
  }
  .pin.done > :global(.icon) {
    opacity: 0.6;
  }
  .dot {
    width: 20px;
    height: 13px;
    background: var(--dim);
    border: 2px solid var(--edge);
  }
  .area {
    position: relative;
    min-height: 18rem;
    overflow: hidden;
    background: var(--panel);
    border-top: 1px solid var(--line);
    touch-action: none;
    cursor: grab;
    user-select: none;
  }
  .area:active {
    cursor: grabbing;
  }
  .grid {
    position: absolute;
    inset: 0;
  }
  line {
    stroke: var(--line);
    shape-rendering: crispEdges;
  }
  line.zero {
    stroke: var(--edge);
    stroke-width: 2;
  }
  text {
    fill: var(--dim);
    font: 1.05rem var(--pixel);
  }
  .shot {
    position: absolute;
    width: 56px;
    margin: -20px 0 0 -28px;
    padding: 2px;
    background: var(--edge);
    border: 0;
    line-height: 0;
  }
  .shot:hover,
  .shot:focus-visible {
    z-index: 2;
    background: var(--glow);
  }
  .shot img {
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: cover;
  }
  .shot span {
    position: absolute;
    top: -9px;
    right: -9px;
    min-width: 24px;
    padding: 0 0.35rem;
    background: var(--glow);
    color: var(--on-glow);
    font-size: 1.1rem;
    line-height: 1.15;
  }
  .pin {
    position: absolute;
    z-index: 1;
    width: 44px;
    height: 44px;
    margin: -22px 0 0 -22px;
    padding: 5px;
    background: none;
    border: 0;
    filter: drop-shadow(0 0 1px #000) drop-shadow(0 2px 2px rgb(0 0 0 / 0.6));
  }
  .pin:hover,
  .pin:focus-visible,
  .pin.on {
    z-index: 3;
  }
  .pin.on {
    outline: 3px solid var(--glow);
    outline-offset: -2px;
  }
  .tip {
    position: absolute;
    left: 50%;
    top: 100%;
    display: none;
    transform: translateX(-50%);
    padding: 0 0.5rem;
    background: #0f0e12;
    color: #f4f1ec;
    font-size: 1.15rem;
    white-space: nowrap;
  }
  .pin:hover .tip,
  .pin:focus-visible .tip {
    display: block;
  }
  .card {
    position: absolute;
    left: 1rem;
    bottom: 1rem;
    z-index: 4;
    display: grid;
    gap: 0.6rem;
    width: min(23rem, calc(100% - 2rem));
    padding: 0.9rem;
    background: var(--bg);
    border: 1px solid var(--edge);
    cursor: auto;
  }
  .card header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .card h2 {
    font-size: 1.05rem;
    font-weight: 650;
  }
  .card header p {
    font-size: 1.4rem;
    line-height: 1;
  }
  .card header .btn {
    margin-left: auto;
  }
  .ok {
    color: var(--overworld);
  }
  .strip {
    display: flex;
    gap: 0.4rem;
    overflow-x: auto;
  }
  .strip button {
    flex: 0 0 7.5rem;
    padding: 0;
    background: none;
    border: 1px solid var(--line);
    line-height: 0;
  }
  .strip button:hover {
    border-color: var(--glow);
  }
  .strip img {
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: cover;
  }
  .cursor {
    position: absolute;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.2rem 0.7rem;
    background: var(--bg);
    font-size: 0.95rem;
    pointer-events: none;
  }
  .cursor .pixel {
    color: var(--dim);
    font-size: 1.2rem;
    line-height: 1;
    white-space: pre;
  }
  .cursor i {
    width: 14px;
    height: 14px;
    border: 1px solid var(--edge);
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  /* Over biomes, the grid has to read on snow and on deep ocean alike. */
  .painted line {
    stroke: rgb(0 0 0 / 0.22);
  }
  .painted line.zero {
    stroke: rgb(0 0 0 / 0.5);
  }
  .painted text {
    fill: #fff;
    paint-order: stroke;
    stroke: rgb(0 0 0 / 0.75);
    stroke-width: 3px;
  }
  /* Points at the block that was clicked, and moves with the map. */
  .asked {
    position: absolute;
    translate: -50% calc(-100% - 10px);
    padding: 0.35rem 0.7rem;
    background: var(--panel);
    border: 1px solid var(--edge);
    box-shadow: 0 3px 10px rgb(0 0 0 / 0.4);
    white-space: nowrap;
    text-align: center;
    pointer-events: none;
  }
  .asked::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: -6px;
    width: 10px;
    height: 10px;
    margin-left: -5px;
    background: inherit;
    border: solid var(--edge);
    border-width: 0 1px 1px 0;
    rotate: 45deg;
  }
  .asked.under {
    translate: -50% 10px;
  }
  .asked.under::after {
    top: -6px;
    border-width: 1px 0 0 1px;
  }
  .asked p:first-child:not(.pixel) {
    font-weight: 650;
  }
  .asked i {
    display: inline-block;
    width: 13px;
    height: 13px;
    margin-right: 0.4rem;
    border: 1px solid var(--edge);
    vertical-align: -1px;
  }
  .biomes {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }
  .swatch {
    display: grid;
    grid-template-columns: 10px 10px;
    border: 2px solid var(--edge);
  }
  .swatch i {
    height: 8px;
    background: #9cc465;
  }
  .swatch i:nth-child(2) {
    background: #5a9a48;
  }
  .swatch i:nth-child(3) {
    background: #ecdfa4;
  }
  .swatch i:nth-child(4) {
    background: #2c5f96;
  }
  /* Touch screens pinch instead. */
  @media (max-width: 760px) {
    .bar,
    .legend {
      padding-inline: 1rem;
    }
    .step {
      display: none;
    }
    .legend {
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
    }
  }
</style>
