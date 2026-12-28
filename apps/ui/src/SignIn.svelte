<script lang="ts">
  import { STRUCTURES, type StructureId } from '@minelens/core';
  import LangSwitch from './LangSwitch.svelte';
  import LegalLinks from './LegalLinks.svelte';
  import Recaptcha from './Recaptcha.svelte';
  import SightIcon from './SightIcon.svelte';
  import { t } from './lib/i18n.svelte.ts';

  let { full = false, invited = false }: { full?: boolean; invited?: boolean } = $props();

  let busy = $state(false);
  let error = $state('');

  async function enter() {
    busy = true;
    error = '';
    try {
      const { signInWithGoogle } = await import('./lib/cloud.ts');
      await signInWithGoogle();
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      const message = e instanceof Error ? e.message : String(e);
      if (!/popup-closed|cancel/i.test(code + message)) error = t('signInFailed', { e: message });
    } finally {
      busy = false;
    }
  }

  const icons = Object.keys(STRUCTURES) as StructureId[];
</script>

<div class={['sign', { full }]}>
  <div class="wall" aria-hidden="true">
    {#each icons as id (id)}<SightIcon {id} size={36} />{/each}
  </div>
  <div class="body">
    {#if full}<p class="pixel logo">MineLens</p>{/if}
    <h2>{t(invited ? 'joinTitle' : 'signInTitle')}</h2>
    <p>{t(invited ? 'joinSignIn' : 'signInText')}</p>
    <button class="google" onclick={enter} disabled={busy}>
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
      {t(busy ? 'signInBusy' : 'signInGoogle')}
    </button>
    {#if error}<p class="bad" role="alert">{error}</p>{/if}
    <p class="dim small">{t('signInTerms')} {t('signInPrivacy')}</p>
    <Recaptcha />
    <div class="small"><LegalLinks /></div>
    {#if full}<LangSwitch />{/if}
  </div>
</div>

<style>
  .sign {
    background: var(--bg);
  }
  .wall {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    height: 112px;
    padding: 14px;
    overflow: hidden;
    background: var(--slot);
  }
  .body {
    display: grid;
    gap: 1rem;
    justify-items: start;
    padding: 1.5rem;
  }
  h2 {
    font-size: 1.6rem;
    font-weight: 700;
    line-height: 1.15;
  }
  .logo {
    font-size: 3.2rem;
    line-height: 0.9;
    color: var(--glow);
  }
  .google {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
    width: 100%;
    min-height: 50px;
    background: #fff;
    border: 1px solid #747775;
    border-radius: 2px;
    color: #1f1f1f;
    font-weight: 600;
  }
  .google:hover {
    background: #f4f4f4;
  }
  .google:disabled {
    opacity: 0.7;
    cursor: default;
  }
  .full {
    display: grid;
    grid-template-rows: 1fr auto;
    height: 100%;
    max-width: 30rem;
    margin: 0 auto;
  }
  .full .wall {
    height: auto;
    align-content: center;
    gap: 18px;
    padding-top: calc(14px + env(safe-area-inset-top));
  }
  .full .body {
    padding-bottom: calc(2rem + env(safe-area-inset-bottom));
  }
</style>
