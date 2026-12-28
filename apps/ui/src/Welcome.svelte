<script lang="ts">
  import { STRUCTURES, type StructureId } from '@minelens/core';
  import LangSwitch from './LangSwitch.svelte';
  import LegalLinks from './LegalLinks.svelte';
  import SightIcon from './SightIcon.svelte';
  import { t } from './lib/i18n.svelte.ts';
  import { bridge } from './lib/source.ts';

  /** The first time the desktop app opens: it covers everything, because it is easy to never find out otherwise. */
  let connecting = $state(false);
  let error = $state('');

  async function connect() {
    connecting = true;
    error = '';
    try {
      await bridge!.connect();
    } catch (e) {
      error = /timeout/.test(String(e)) ? t('connectTimeout') : t('signInFailed', { e: e instanceof Error ? e.message : String(e) });
    } finally {
      connecting = false;
    }
  }

  const icons = Object.keys(STRUCTURES) as StructureId[];
  // The page underneath must not be reachable with the keyboard either.
  const show = (dialog: HTMLDialogElement) => dialog.showModal();
</script>

<!-- Escape does not answer the question. Browsers let a second one through, even when the first was refused. -->
<dialog {@attach show} closedby="none" onclose={(e) => e.currentTarget.showModal()} aria-labelledby="welcome">
  <div class="wall" aria-hidden="true">
    {#each icons as id (id)}<SightIcon {id} size={34} />{/each}
  </div>
  <div class="body">
    <p class="pixel logo">MineLens</p>
    <h1 id="welcome">{t('welcomeTitle')}</h1>
    <ul>
      <li>{t('welcome1')}</li>
      <li>{t('welcome2')}</li>
      <li>{t('welcome3')}</li>
    </ul>
    <div class="row">
      <button class="btn main big" onclick={connect} disabled={connecting}>{t(connecting ? 'connecting' : 'connect')}</button>
      <button class="btn big" onclick={() => bridge!.skipWelcome()}>{t('welcomeSkip')}</button>
    </div>
    {#if error}<p class="bad" role="alert">{error}</p>{/if}
    <p class="dim small">{t('welcomeLater')} {t('signInTerms')}</p>
    <footer class="small"><LegalLinks /><LangSwitch /></footer>
  </div>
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
    grid-template-rows: auto 1fr;
  }
  .wall {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 14px;
    max-height: 118px;
    padding: 16px;
    overflow: hidden;
    background: var(--slot);
  }
  .body {
    display: grid;
    gap: 1.2rem;
    align-content: center;
    width: min(40rem, 100%);
    margin: 0 auto;
    padding: 1.5rem;
  }
  .logo {
    font-size: 3rem;
    line-height: 0.9;
    color: var(--glow);
  }
  h1 {
    font-size: clamp(1.8rem, 4vw, 2.5rem);
    font-weight: 750;
    line-height: 1.08;
    letter-spacing: -0.02em;
    text-wrap: balance;
  }
  ul {
    display: grid;
    gap: 0.45rem;
    margin: 0;
    padding-left: 1.2rem;
    font-size: 1.05rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  .big {
    min-height: 50px;
    padding-inline: 1.3rem;
    font-size: 1.05rem;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.8rem;
  }
</style>
