<script lang="ts">
  import { t } from './lib/i18n.svelte.ts';
  import { LEGAL, type LegalPage, legalUrl, onWeb } from './lib/site.ts';

  let { current }: { current?: LegalPage } = $props();
</script>

<nav aria-label={t('legal')}>
  {#each LEGAL as page (page)}
    <a href={legalUrl(page)} aria-current={page === current ? 'page' : undefined} target={onWeb ? undefined : '_blank'} rel="noopener">{t(`legal_${page}`)}</a>
  {/each}
</nav>

<style>
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1.4rem;
  }
  a {
    color: var(--dim);
  }
  a:hover,
  a[aria-current] {
    color: var(--text);
  }
</style>
