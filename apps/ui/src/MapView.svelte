<script lang="ts">
  import { type Shot, hasCoords } from '@minelens/core';
  import { coordsText, dimensionName, dimensionOf } from './lib/format.ts';
  import type { Source } from './lib/source.ts';

  let { shots, source, onopen }: { shots: Shot[]; source: Source; onopen: (id: string) => void } = $props();

  type Placed = Shot & { x: number; y: number; z: number };
  const placed = $derived(shots.filter(hasCoords) as Placed[]);
  const dimensions = $derived([...new Set(placed.map((s) => dimensionOf(s) ?? 'overworld'))]);
  let chosen = $state('');
  const dimension = $derived(dimensions.includes(chosen) ? chosen : (dimensions[0] ?? 'overworld'));
  const here = $derived(placed.filter((s) => (dimensionOf(s) ?? 'overworld') === dimension));

  let width = $state(0);
  let height = $state(0);
  /** Blocks per pixel, and the block at the centre of the view. */
  let zoom = $state(1);
  let cx = $state(0);
  let cz = $state(0);

  function fit() {
    if (!here.length || !width) return;
    const xs = here.map((s) => s.x);
    const zs = here.map((s) => s.z);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    cx = (x0 + x1) / 2;
    cz = (z0 + z1) / 2;
    zoom = Math.max((x1 - x0) / Math.max(width - 180, 60), (z1 - z0) / Math.max(height - 180, 60), 0.25);
  }
  let fitted = '';
  $effect(() => {
    const key = `${dimension}|${here.length}|${width > 0}`;
    if (width && key !== fitted) {
      fitted = key;
      fit();
    }
  });

  const sx = (x: number) => (x - cx) / zoom + width / 2;
  const sy = (z: number) => (z - cz) / zoom + height / 2;

  /** Shots that would overlap share one marker. */
  const markers = $derived.by(() => {
    const out: { x: number; y: number; shots: Placed[] }[] = [];
    for (const s of here) {
      const x = sx(s.x);
      const y = sy(s.z);
      const near = out.find((m) => Math.abs(m.x - x) < 76 && Math.abs(m.y - y) < 60);
      if (near) near.shots.push(s);
      else out.push({ x, y, shots: [s] });
    }
    return out.filter((m) => m.x > -60 && m.x < width + 60 && m.y > -60 && m.y < height + 60);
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
    if ((e.target as Element).closest('button')) return;
    area!.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
  }

  function move(e: PointerEvent) {
    const before = pointers.get(e.pointerId);
    if (!before) return;
    const now = local(e);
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

  const up = (e: PointerEvent) => pointers.delete(e.pointerId);

  function wheel(e: WheelEvent) {
    e.preventDefault();
    const p = local(e);
    zoomAt(p.x, p.y, Math.exp(e.deltaY * 0.0015));
  }

  function openMarker(m: { x: number; y: number; shots: Placed[] }) {
    const [first, ...rest] = m.shots;
    const apart = rest.some((s) => Math.hypot(s.x - first.x, s.z - first.z) > 8);
    if (apart && zoom > 0.1) zoomAt(m.x, m.y, 0.35);
    else onopen(first.id);
  }
</script>

{#if placed.length === 0}
  <section class="empty">
    <h2 class="pixel">El mapa está vacío</h2>
    <p>Aquí aparecen las capturas hechas con F3 abierto, colocadas en sus coordenadas.</p>
  </section>
{:else}
  <div class="wrap">
    <div class="bar">
      {#each dimensions as d (d)}
        <button class={['btn', { on: d === dimension }]} aria-pressed={d === dimension} style:--dimension="var(--{d}, var(--edge))" onclick={() => (chosen = d)}>
          {dimensionName(d)}
        </button>
      {/each}
      <span class="zoom">
        <button class="btn step" onclick={() => zoomAt(width / 2, height / 2, 2)} aria-label="Alejar">−</button>
        <button class="btn step" onclick={() => zoomAt(width / 2, height / 2, 0.5)} aria-label="Acercar">+</button>
        <button class="btn" onclick={fit}>Ver todo</button>
      </span>
    </div>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="area"
      bind:this={area}
      bind:clientWidth={width}
      bind:clientHeight={height}
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      onwheel={wheel}
    >
      <svg aria-hidden="true" {width} {height}>
        {#each lines.x as x (x)}
          <line x1={sx(x)} x2={sx(x)} y1="0" y2={height} class={{ zero: x === 0 }} />
          <text x={sx(x) + 5} y="16">X {x}</text>
        {/each}
        {#each lines.z as z (z)}
          <line x1="0" x2={width} y1={sy(z)} y2={sy(z)} class={{ zero: z === 0 }} />
          <text x="6" y={sy(z) - 6}>Z {z}</text>
        {/each}
      </svg>
      {#each markers as m (m.shots[0].id)}
        <button
          class="marker"
          style:left="{m.x}px"
          style:top="{m.y}px"
          style:--dimension="var(--{dimension}, var(--edge))"
          onclick={() => openMarker(m)}
          aria-label="{m.shots.length > 1 ? `${m.shots.length} capturas cerca de` : 'Captura en'} {coordsText(m.shots[0])}"
        >
          <img src={source.thumb(m.shots[0])} alt="" draggable="false" />
          {#if m.shots.length > 1}<span class="pixel">{m.shots.length}</span>{/if}
        </button>
      {/each}
    </div>
  </div>
{/if}

<style>
  .wrap {
    display: grid;
    grid-template-rows: auto 1fr;
    height: 100%;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding: 0 1.25rem 0.75rem;
  }
  .bar .on {
    border-color: var(--dimension);
    box-shadow: inset 0 -3px var(--dimension);
  }
  .zoom {
    display: flex;
    gap: 0.5rem;
    margin-left: auto;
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
  svg {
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
  .marker {
    position: absolute;
    width: 72px;
    margin: -56px 0 0 -36px;
    padding: 2px;
    background: var(--dimension);
    border: 0;
    border-radius: 0;
  }
  .marker::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: -8px;
    margin-left: -6px;
    border: 6px solid transparent;
    border-bottom: 0;
    border-top: 8px solid var(--dimension);
  }
  .marker:hover,
  .marker:focus-visible {
    z-index: 2;
    background: var(--glow);
  }
  .marker img {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: cover;
  }
  .marker span {
    position: absolute;
    top: -9px;
    right: -9px;
    min-width: 26px;
    padding: 0 0.35rem;
    font-size: 1.2rem;
    line-height: 1.15;
    background: var(--glow);
    color: var(--on-glow);
    text-align: center;
  }
  /* Touch screens pinch instead. */
  @media (max-width: 640px) {
    .bar {
      padding-inline: 1rem;
    }
    .step {
      display: none;
    }
  }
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
</style>
