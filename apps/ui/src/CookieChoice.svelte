<script lang="ts">
  import { analyticsAllowed, answerCookies, mustAsk } from './lib/analytics.svelte.ts';
  import { t } from './lib/i18n.svelte.ts';
</script>

<!-- Both answers look the same and weigh the same, as the law wants. -->
<div>
  <p role="status">{t(mustAsk() ? 'cookiesUnasked' : analyticsAllowed() ? 'cookiesOn' : 'cookiesOff')}</p>
  <button class="btn" aria-pressed={!mustAsk() && !analyticsAllowed()} onclick={() => answerCookies(false)}>{t('cookiesNo')}</button>
  <button class="btn" aria-pressed={analyticsAllowed()} onclick={() => answerCookies(true)}>{t('cookiesYes')}</button>
</div>

<style>
  div {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
  }
  p {
    flex: 1 1 100%;
  }
  .btn {
    min-width: 8rem;
  }
  .btn[aria-pressed='true'] {
    border-color: var(--text);
    box-shadow: inset 0 -3px var(--text);
  }
</style>
