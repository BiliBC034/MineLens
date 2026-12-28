<script lang="ts">
  import { t } from './lib/i18n.svelte.ts';
  import { onWeb } from './lib/site.ts';
</script>

<!-- What Google asks for in exchange for hiding its badge. -->
{#if onWeb}
  <p class="dim small">
    {t('recaptcha')}
    <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">{t('legal_privacidad')}</a>,
    <a href="https://policies.google.com/terms" target="_blank" rel="noopener">{t('recaptchaTerms')}</a>.
  </p>
{/if}

<style>
  a {
    color: inherit;
  }
</style>
