<script lang="ts">
  import {
    DECISIONS,
    type DecisionSpec,
    type Shot,
    type ShotEdit,
    decisionLabel,
    hasCoords,
    linkedCoords,
  } from '@minelens/core';
  import { coordsText, dayText, dimensionName, dimensionOf, timeText } from './lib/format.ts';
  import { type Source, bridge } from './lib/source.ts';

  let {
    shot,
    source,
    hasPrevious,
    hasNext,
    onstep,
    onclose,
  }: {
    shot: Shot;
    source: Source;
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
  let error = $state('');

  const id = $derived(shot.id);
  const linked = $derived(linkedCoords(shot));
  const dimension = $derived(dimensionOf(shot));
  const tags = $derived(
    Object.entries(shot.tags ?? {}).map(([key, d]) => ({
      title: (DECISIONS as Record<string, DecisionSpec>)[key]?.title ?? key,
      label: decisionLabel(key, d.value),
      p: Math.round(d.p * 100),
    })),
  );

  $effect(() => dialog?.showModal());

  $effect(() => {
    let current = true;
    void id;
    full = '';
    missing = confirming = false;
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
      error = `No se ha guardado: ${e instanceof Error ? e.message : e}`;
    }
  }

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    copied = text;
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'ArrowLeft') onstep(-1);
    if (e.key === 'ArrowRight') onstep(1);
  }
</script>

<dialog bind:this={dialog} {onclose} {onkeydown} aria-label="Captura de {dayText(shot.takenAt)}">
  <div class="picture">
    <img src={full || source.thumb(shot)} alt={shot.caption ?? 'Captura de Minecraft'} class={{ loading: !full && !missing }} />
    {#if hasPrevious}<button class="step left" onclick={() => onstep(-1)} aria-label="Anterior">‹</button>{/if}
    {#if hasNext}<button class="step right" onclick={() => onstep(1)} aria-label="Siguiente">›</button>{/if}
  </div>

  <aside>
    <div class="top">
      <button
        class="btn"
        aria-pressed={shot.favorite ?? false}
        onclick={() => edit({ favorite: !shot.favorite })}
      >
        {shot.favorite ? '★ Favorita' : '☆ Favorita'}
      </button>
      <button class="btn" onclick={() => dialog?.close()}>Cerrar</button>
    </div>

    {#if hasCoords(shot)}
      <section class="where" style:--dimension="var(--{dimension}, var(--edge))">
        <p class="pixel coords">{coordsText(shot)}</p>
        <p>
          {dimension ? dimensionName(dimension) : 'Dimensión desconocida'}{shot.world ? `, ${shot.world}` : ''}
        </p>
        {#if linked}
          <p class="dim">
            Equivale a {linked.x} / {linked.z} en {linked.dimension === 'overworld' ? 'el Overworld' : 'el Nether'}
          </p>
        {/if}
        <div class="row">
          <button class="btn" onclick={() => copy(coordsText(shot).replaceAll(' / ', ' '))}>Copiar coordenadas</button>
          <button class="btn" onclick={() => copy(`/tp @s ${coordsText(shot).replaceAll(' / ', ' ')}`)}>Copiar /tp</button>
        </div>
        {#if copied}<p class="dim" role="status">Copiado: {copied}</p>{/if}
      </section>
    {:else}
      <p class="dim">
        Sin coordenadas en pantalla. Haz la captura con F3 abierto y se guardarán.{shot.world ? ` Mundo: ${shot.world}.` : ''}
      </p>
    {/if}

    {#if shot.caption}
      <section>
        <h3>Lo que se ve</h3>
        <p>{shot.caption}</p>
        <p class="dim small">Descripción automática, puede equivocarse.</p>
      </section>
    {/if}

    {#if tags.length}
      <section>
        <h3>Decisiones de Jeff</h3>
        <dl>
          {#each tags as t (t.title)}
            <dt>{t.title}</dt>
            <dd>{t.label}</dd>
            <dd class="dim">{t.p} %</dd>
          {/each}
        </dl>
      </section>
    {/if}

    <section>
      <label for="note"><h3>Tu nota</h3></label>
      <textarea
        id="note"
        rows="2"
        maxlength="2000"
        bind:value={note}
        placeholder="Por ejemplo: aquí hay un spawner"
        onchange={() => edit({ note: note.trim() })}
      ></textarea>
    </section>

    <p class="dim small">
      {dayText(shot.takenAt)}, {timeText(shot.takenAt)}<br />
      {shot.width} × {shot.height}{shot.gameVersion ? `, Minecraft ${shot.gameVersion}` : ''}{shot.biome
        ? `, bioma ${shot.biome.replace(/_/g, ' ')}`
        : ''}
    </p>
    {#if missing}<p class="dim small">La imagen grande no está disponible ahora mismo.</p>{/if}
    {#if error}<p class="bad" role="alert">{error}</p>{/if}

    <div class="row">
      {#if bridge}
        <button class="btn" onclick={() => bridge!.reveal(shot.id)}>Ver el archivo</button>
      {:else if full}
        <a class="btn" href={full} download={shot.file.replace(/\.png$/i, '.webp')}>Descargar</a>
      {/if}
      {#if confirming}
        <button class="btn bad" onclick={() => (edit({ deleted: true }), dialog?.close())}>Sí, quitarla</button>
        <button class="btn" onclick={() => (confirming = false)}>Cancelar</button>
      {:else}
        <button class="btn" onclick={() => (confirming = true)}>Quitar de MineLens</button>
      {/if}
    </div>
    {#if confirming}<p class="dim small">El PNG original se queda en tu carpeta de Minecraft.</p>{/if}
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
  .dim {
    color: var(--dim);
  }
  .small {
    font-size: 0.875rem;
  }
  .bad {
    color: var(--bad);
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
    padding: 0.6rem 0.7rem;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 2px;
    resize: vertical;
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
