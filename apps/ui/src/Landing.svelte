<script lang="ts">
  import { GLYPHS, STRUCTURES, type SightId, type StructureId, candidateChunk, STRUCTURE_SETS, sightName } from '@minelens/core';
  import { onMount } from 'svelte';
  import Glyph from './Glyph.svelte';
  import LangSwitch from './LangSwitch.svelte';
  import LegalLinks from './LegalLinks.svelte';
  import { happened } from './lib/analytics.svelte.ts';
  import SignIn from './SignIn.svelte';
  import SightIcon from './SightIcon.svelte';
  import { t, tx } from './lib/i18n.svelte.ts';
  import { DOWNLOADS, FILES, REPO, currentOs } from './lib/release.ts';

  const os = currentOs();
  const mine = FILES.find((f) => f.os === os);
  let signing = $state<HTMLDialogElement>();

  // The demo: a scene, F2, and the structure lands on the map.
  interface Scene {
    id: StructureId;
    at: [number, number, number];
    dimension: string;
    sky: string;
    ground: string;
    /** Where it lands on the small map, in %. */
    pin: [number, number];
  }
  const SCENES: Scene[] = [
    { id: 'swamp_hut', at: [-1722, 65, -1943], dimension: 'overworld', sky: '#8fb2d9', ground: '#5d7a3e', pin: [18, 62] },
    { id: 'desert_pyramid', at: [-823, 69, 2122], dimension: 'overworld', sky: '#9cc4f2', ground: '#dccf98', pin: [44, 30] },
    { id: 'monument', at: [767, 50, 1152], dimension: 'overworld', sky: '#16406b', ground: '#0f2e4e', pin: [80, 44] },
    { id: 'igloo', at: [-678, 71, 5441], dimension: 'overworld', sky: '#b9d2ee', ground: '#eef4f8', pin: [62, 74] },
  ];
  let turn = $state(0);
  let taken = $state(false);
  const scene = $derived(SCENES[turn % SCENES.length]);
  const pinned = $derived(SCENES.filter((_, i) => i < turn || (i === turn && taken)));

  onMount(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      turn = SCENES.length - 1;
      taken = true;
      return;
    }
    const timer = setInterval(() => {
      if (!taken) taken = true;
      else {
        taken = false;
        turn = (turn + 1) % SCENES.length;
      }
    }, 1900);
    return () => clearInterval(timer);
  });

  /** A piece of F3 drawn from the very bitmaps that the reader compares against. */
  function bitmap(text: string) {
    const cells: { x: number; y: number }[] = [];
    let x = 0;
    for (const c of text) {
      const hex = GLYPHS[c];
      for (let i = 0; i < hex.length / 2; i++) {
        const column = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
        for (let y = 0; y < 8; y++) if ((column >> y) & 1) cells.push({ x: x + i, y });
      }
      x += hex.length / 2 + 1;
    }
    return { cells, width: x - 1 };
  }
  const reading = bitmap('-1722');

  // Real placement of witch huts for one seed: one candidate per region, wherever the player is.
  const SEED = 8633425267723862481n;
  const huts = STRUCTURE_SETS.swamp_hut;
  const regions = [-5, -4, -3].flatMap((rz) =>
    [-5, -4, -3, -2].map((rx) => {
      const c = candidateChunk(huts, SEED, rx, rz);
      return { rx, rz, x: (c.x / huts.spacing + 5) * 100, y: (c.z / huts.spacing + 5) * 100 };
    }),
  );
  const here = { x: (-1722 / 16 / huts.spacing + 5) * 100, y: (-1943 / 16 / huts.spacing + 5) * 100 };

  const structures = Object.keys(STRUCTURES) as StructureId[];
  const icons: SightId[] = [...structures, 'spawner', 'diamond_ore', 'redstone_ore', 'emerald_ore', 'creeper', 'pig', 'axolotl', 'blaze'];
</script>

<div class="landing copyable">
  <header>
    <p class="pixel logo">MineLens</p>
    <LangSwitch short />
    <button class="btn" onclick={() => signing?.showModal()}>{t('signIn')}</button>
  </header>

  <section class="hero">
    <div class="pitch">
      <h1>{t('heroTitle')}</h1>
      <p>{t('heroText')}</p>
      <div class="row">
        {#if mine}
          <a class="btn main big" href="{DOWNLOADS}/{mine.file}" onclick={() => happened('download', { app: mine.file })}><Glyph name="down" />{t('heroGet', { os: mine.name.replace(/ \(.*/, '') })}</a>
          <a class="btn big" href="#download">{t('heroOthers')}</a>
        {:else}
          <button class="btn main big" onclick={() => signing?.showModal()}>{t('signInGoogle')}</button>
        {/if}
      </div>
    </div>

    <div class="demo" aria-hidden="true">
      <div class={['game', { flash: taken }]} style:--sky={scene.sky} style:--ground={scene.ground}>
        <div class="f3 pixel">
          <span>XYZ: {scene.at[0]}.208 / {scene.at[1]}.89547 / {scene.at[2]}.272</span>
          <span>Block: {scene.at.join(' ')}</span>
          <span>minecraft:{scene.dimension} FC: 0</span>
        </div>
        <div class="subject"><SightIcon id={scene.id} size={176} /></div>
        <span class={['key', 'pixel', { down: taken }]}>F2</span>
      </div>
      <div class="chart">
        {#each pinned as p (p.id)}
          <span class={['pin', { last: p.id === scene.id }]} style:left="{p.pin[0]}%" style:top="{p.pin[1]}%">
            <SightIcon id={p.id} size={38} />
          </span>
        {/each}
        {#if taken}
          <p class="found">
            <strong>{tx(STRUCTURES[scene.id].name)}</strong>
            <span class="pixel">{scene.at.join(' / ')}</span>
          </p>
        {/if}
      </div>
    </div>
  </section>

  <section class="how">
    <h2>{t('howTitle')}</h2>

    <article>
      <svg viewBox="-1 -1 {reading.width + 2} 10" shape-rendering="crispEdges" aria-hidden="true">
        {#each Array.from({ length: reading.width * 8 }, (_, i) => i) as i (i)}
          <rect class="cell" x={(i % reading.width) + 0.08} y={Math.floor(i / reading.width) + 0.08} width="0.84" height="0.84" />
        {/each}
        {#each reading.cells as c (`${c.x},${c.y}`)}
          <rect class="lit" x={c.x + 0.08} y={c.y + 0.08} width="0.84" height="0.84" />
        {/each}
      </svg>
      <div>
        <h3>{t('how1')}</h3>
        <p>{t('how1Text')}</p>
      </div>
    </article>

    <article>
      <ul class="icons">
        {#each icons as id (id)}<li title={tx(sightName(id))}><SightIcon {id} size={44} /><span class="sr">{tx(sightName(id))}</span></li>{/each}
      </ul>
      <div>
        <h3>{t('how2', { n: structures.length })}</h3>
        <p>{t('how2Text')}</p>
      </div>
    </article>

    <article>
      <svg class="seed" viewBox="0 0 400 300" aria-hidden="true">
        {#each regions as r (`${r.rx},${r.rz}`)}
          <rect class="region" x={(r.rx + 5) * 100} y={(r.rz + 5) * 100} width="100" height="100" />
          <rect class="spot" x={r.x - 4} y={r.y - 4} width="8" height="8" />
        {/each}
        <circle class="ring" cx={here.x} cy={here.y} r="17" />
        <foreignObject x={here.x - 14} y={here.y - 14} width="28" height="28"><SightIcon id="swamp_hut" size={28} /></foreignObject>
      </svg>
      <div>
        <h3>{t('how3')}</h3>
        <p>{t('how3Text')}</p>
      </div>
    </article>
  </section>

  <section class="get" id="download">
    <div>
      <h2>{t('everywhereTitle')}</h2>
      <p>{t('everywhereText')}</p>
      <p class="dim small">{t('downloadNote')}</p>
    </div>
    <ul>
      {#each FILES as f (f.file)}
        <li class={{ mine: f === mine }}>
          <span>{f.name}</span>
          <a class={['btn', { main: f === mine }]} href="{DOWNLOADS}/{f.file}" onclick={() => happened('download', { app: f.file })} aria-label="{t('download')}: {f.name}">
            <Glyph name="down" />{t('download')}
          </a>
        </li>
      {/each}
      <li>
        <span>Web</span>
        <button class="btn" onclick={() => signing?.showModal()}>{t('signIn')}</button>
      </li>
    </ul>
  </section>

  <section class="privacy">
    <h2>{t('privacyTitle')}</h2>
    <p>{t('privacyText')}</p>
  </section>

  <footer>
    <LegalLinks />
    <a href={REPO}>{t('sourceCode')}</a>
    <p class="dim small">{t('disclaimer')}</p>
  </footer>
</div>

<dialog bind:this={signing} aria-label={t('signIn')}>
  <SignIn />
  <form method="dialog"><button class="btn">{t('close')}</button></form>
</dialog>

<style>
  /* The page itself scrolls, and nothing inside it: two scrollers would be two scrollbars. */
  :global(html:has(.landing)) {
    scroll-behavior: smooth;
  }
  header,
  section,
  footer {
    max-width: 74rem;
    margin: 0 auto;
    padding-inline: 1.5rem;
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding-block: 1.25rem;
  }
  .logo {
    margin-right: auto;
    font-size: 2.2rem;
    line-height: 1;
    color: var(--glow);
  }
  h1 {
    font-size: clamp(2.5rem, 5.2vw, 4.1rem);
    font-weight: 750;
    line-height: 1.02;
    letter-spacing: -0.025em;
    text-wrap: balance;
  }
  h2 {
    font-size: clamp(1.7rem, 3vw, 2.3rem);
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: -0.015em;
    text-wrap: balance;
  }
  h3 {
    margin-bottom: 0.5rem;
    font-size: 1.35rem;
    font-weight: 650;
  }
  section p {
    max-width: 36rem;
    font-size: 1.1rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  .big {
    min-height: 52px;
    padding-inline: 1.3rem;
    font-size: 1.05rem;
  }

  .hero {
    display: grid;
    grid-template-columns: 1fr 1.05fr;
    align-items: center;
    gap: 3.5rem;
    padding-block: 2.5rem 5rem;
  }
  .pitch {
    display: grid;
    gap: 1.5rem;
  }
  .pitch p {
    font-size: 1.25rem;
  }

  .demo {
    display: grid;
    border: 1px solid;
    border-color: var(--edge) var(--line) var(--line) var(--edge);
    background: var(--slot);
    padding: 6px;
    gap: 6px;
  }
  .game {
    position: relative;
    display: grid;
    height: 19rem;
    overflow: hidden;
    background: linear-gradient(var(--sky) 72%, var(--ground) 72%);
    transition: background 0.2s;
  }
  .game::after {
    content: '';
    position: absolute;
    inset: 0;
    background: #fff;
    opacity: 0;
    pointer-events: none;
  }
  .flash::after {
    animation: flash 0.45s steps(5);
  }
  @keyframes flash {
    from {
      opacity: 0.9;
    }
  }
  .subject {
    place-self: end center;
    margin-bottom: 2.1rem;
  }
  .f3 {
    position: absolute;
    top: 8px;
    left: 8px;
    display: grid;
    gap: 2px;
    justify-items: start;
    color: #e0e0e0;
    font-size: 1.15rem;
    line-height: 1.1;
  }
  .f3 span {
    padding: 0 0.3rem;
    background: rgb(80 80 80 / 0.62);
  }
  .key {
    position: absolute;
    right: 14px;
    bottom: 16px;
    display: grid;
    place-content: center;
    width: 52px;
    height: 46px;
    background: #f1ede4;
    border-bottom: 6px solid #a9a294;
    color: #26231f;
    font-size: 1.6rem;
  }
  .key.down {
    height: 41px;
    border-bottom-width: 1px;
  }
  .chart {
    position: relative;
    height: 11rem;
    background:
      linear-gradient(var(--line) 1px, transparent 1px) 0 -1px / 44px 44px,
      linear-gradient(90deg, var(--line) 1px, transparent 1px) -1px 0 / 44px 44px,
      var(--panel);
  }
  .pin {
    position: absolute;
    translate: -50% -50%;
    filter: drop-shadow(0 0 1px #000) drop-shadow(0 2px 2px rgb(0 0 0 / 0.5));
  }
  .pin.last {
    animation: drop 0.3s steps(6);
  }
  @keyframes drop {
    from {
      transform: translateY(-120px);
    }
  }
  .found {
    position: absolute;
    left: 10px;
    bottom: 10px;
    display: flex;
    align-items: baseline;
    gap: 0.75rem;
    padding: 0.3rem 0.7rem;
    background: var(--bg);
    border-left: 4px solid var(--overworld);
    font-size: 1rem;
  }
  .found .pixel {
    font-size: 1.35rem;
    line-height: 1;
  }

  .how {
    display: grid;
    gap: 4rem;
    padding-block: 4rem;
    border-top: 1px solid var(--line);
  }
  article {
    display: grid;
    grid-template-columns: 1.1fr 1fr;
    align-items: center;
    gap: 3.5rem;
  }
  article:nth-of-type(even) > :first-child {
    order: 2;
  }
  article > svg {
    width: 100%;
    max-height: 17rem;
  }
  .cell {
    fill: var(--panel);
  }
  .lit {
    fill: var(--glow);
  }
  .icons {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .icons li {
    line-height: 0;
  }
  .region {
    fill: var(--panel);
    stroke: var(--edge);
  }
  .spot {
    fill: var(--dim);
  }
  .ring {
    fill: var(--bg);
    stroke: var(--overworld);
    stroke-width: 4;
  }

  .get {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 3.5rem;
    padding-block: 4rem;
    border-top: 1px solid var(--line);
  }
  .get > div {
    display: grid;
    align-content: start;
    gap: 1rem;
  }
  .get p.small {
    font-size: 0.95rem;
  }
  .get ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .get li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--line);
  }
  .get li.mine {
    font-weight: 650;
  }

  .privacy {
    display: grid;
    gap: 1rem;
    padding-block: 4rem;
    border-top: 1px solid var(--line);
  }
  .privacy p {
    max-width: 46rem;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.75rem 2rem;
    padding-block: 2rem 3rem;
    border-top: 1px solid var(--line);
  }
  footer a {
    color: var(--glow);
  }

  dialog {
    width: min(26rem, calc(100vw - 2rem));
    padding: 0;
    background: var(--bg);
    color: var(--text);
    border: 1px solid var(--edge);
    border-radius: 2px;
  }
  dialog::backdrop {
    background: rgb(10 9 13 / 0.7);
  }
  dialog form {
    padding: 0 1.5rem 1.5rem;
  }
  dialog form .btn {
    width: 100%;
  }

  @media (max-width: 860px) {
    .hero,
    article,
    .get {
      grid-template-columns: 1fr;
      gap: 2rem;
    }
    .hero {
      padding-block: 1rem 3.5rem;
    }
    article:nth-of-type(even) > :first-child {
      order: 0;
    }
    .game {
      height: 16rem;
    }
    .f3 {
      font-size: 0.95rem;
    }
  }
  @media (max-width: 480px) {
    header,
    section,
    footer {
      padding-inline: 1.1rem;
    }
    .found {
      right: 10px;
      justify-content: space-between;
    }
  }
</style>
