<script lang="ts">
  import { answerCookies, mustAsk } from './lib/analytics.svelte.ts';
  import { t } from './lib/i18n.svelte.ts';
  import { canMeasure, legalUrl } from './lib/site.ts';
</script>

{#if mustAsk()}
  <section aria-labelledby="cookies-title">
    <div>
      <h2 id="cookies-title">{t('cookiesTitle')}</h2>
      <p>{t(canMeasure ? 'cookiesText' : 'cookiesTextSoon')} <a href={legalUrl('cookies')}>{t('cookiesMore')}</a></p>
    </div>
    <!-- Same size, same colour, one next to the other: refusing has to be as easy as accepting. -->
    <div class="answers">
      <button class="btn" onclick={() => answerCookies(false)}>{t('cookiesNo')}</button>
      <button class="btn" onclick={() => answerCookies(true)}>{t('cookiesYes')}</button>
    </div>
  </section>
{/if}

<style>
  section {
    position: fixed;
    z-index: 20;
    inset: auto 1rem calc(1rem + env(safe-area-inset-bottom));
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1rem 1.5rem;
    max-width: 58rem;
    margin: 0 auto;
    padding: 1.1rem 1.25rem;
    background: var(--panel);
    border: 1px solid var(--edge);
    box-shadow: 0 8px 28px rgb(0 0 0 / 0.45);
  }
  div:first-child {
    flex: 1 1 24rem;
  }
  h2 {
    margin-bottom: 0.25rem;
    font-size: 1.05rem;
    font-weight: 650;
  }
  p {
    font-size: 0.95rem;
  }
  a {
    color: var(--glow);
  }
  .answers {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.6rem;
    flex: 1 0 auto;
  }
  /* On a phone the sections are at the bottom, and nobody has to answer to get to them. */
  @media (max-width: 760px) {
    section {
      bottom: calc(72px + env(safe-area-inset-bottom));
    }
  }
  .btn {
    min-height: 46px;
    min-width: 8.5rem;
    font-weight: 600;
  }
</style>
