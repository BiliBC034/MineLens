<script lang="ts">
  import { type PublicShot, biomeName, isSight, sightName } from '@minelens/core';
  import LangSwitch from './LangSwitch.svelte';
  import LegalLinks from './LegalLinks.svelte';
  import Recaptcha from './Recaptcha.svelte';
  import SightIcon from './SightIcon.svelte';
  import { blocks, dayText, dimensionName } from './lib/format.ts';
  import { getLang, t, tx } from './lib/i18n.svelte.ts';
  import { contactUrl } from './lib/site.ts';

  let { code }: { code: string } = $props();

  let shot = $state.raw<(PublicShot & { url: string }) | null | undefined>();
  let error = $state('');
  $effect(() => {
    import('./lib/cloud.ts')
      .then(({ publicShot }) => publicShot(code))
      .then(
        (found) => (shot = found),
        (e) => (error = String(e)),
      );
  });

  const seen = $derived(shot ? [shot.structure, ...(shot.finds ?? [])].filter(isSight) : []);
</script>

<main class="copyable">
  <header>
    <a class="pixel logo" href="./">MineLens</a>
    <LangSwitch short />
  </header>
  {#if shot}
    <img src={shot.url} width={shot.width} height={shot.height} alt={shot.caption ?? t('shotOf', { d: dayText(shot.takenAt) })} />
    <div class="about">
      {#if shot.x !== undefined}<p class="pixel coords">{blocks(shot)}</p>{/if}
      {#if seen.length}
        <ul>
          {#each seen as id (id)}<li><SightIcon {id} size={28} />{tx(sightName(id))}</li>{/each}
        </ul>
      {/if}
      {#if shot.caption}<p>{shot.caption}</p>{/if}
      <p class="dim">
        {[dayText(shot.takenAt), shot.dimension && dimensionName(shot.dimension), shot.biome && biomeName(shot.biome, getLang())].filter(Boolean).join(', ')}
      </p>
      <p class="ad"><a href="./">{t('publicAd')}</a></p>
      <p class="small report"><a href={contactUrl}>{t('report')}</a></p>
    </div>
  {:else if shot === null || error}
    <section class="empty">
      <h2 class="pixel">{t('publicGone')}</h2>
      <p>{error || t('publicGoneText')}</p>
      <a class="btn" href="./">MineLens</a>
    </section>
  {:else}
    <p class="empty">{t('loading')}</p>
  {/if}
  <footer><LegalLinks /><Recaptcha /></footer>
</main>

<style>
  main {
    max-width: 80rem;
    margin: 0 auto;
    padding: 0 1.25rem 3rem;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-block: 0.9rem;
  }
  .logo {
    font-size: 2rem;
    line-height: 1;
    color: var(--glow);
    text-decoration: none;
  }
  img {
    display: block;
    width: 100%;
    height: auto;
    max-height: 78vh;
    object-fit: contain;
    background: #0b0a0d;
  }
  .about {
    display: grid;
    gap: 0.6rem;
    padding-top: 1rem;
  }
  .coords {
    font-size: 2.2rem;
    line-height: 1;
  }
  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1.2rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 600;
  }
  .ad a {
    color: var(--glow);
  }
  .report a {
    color: var(--dim);
  }
  footer {
    margin-top: 2.5rem;
    padding-top: 1rem;
    border-top: 1px solid var(--line);
  }
</style>
