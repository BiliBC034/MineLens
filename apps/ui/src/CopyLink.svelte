<script lang="ts">
  import { t } from './lib/i18n.svelte.ts';

  let { url }: { url: string } = $props();

  let copied = $state(false);
  const canShare = 'share' in navigator && matchMedia('(pointer: coarse)').matches;

  async function copy() {
    await navigator.clipboard.writeText(url);
    copied = true;
    setTimeout(() => (copied = false), 2500);
  }
</script>

<div class="link">
  <input readonly value={url} aria-label={t('link')} onfocus={(e) => e.currentTarget.select()} />
  <button class="btn main" type="button" onclick={copy}>{t(copied ? 'linkCopied' : 'linkCopy')}</button>
  {#if canShare}<button class="btn" type="button" onclick={() => void navigator.share({ url }).catch(() => {})}>{t('linkSend')}</button>{/if}
</div>

<style>
  .link {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    width: 100%;
  }
  input {
    flex: 1 1 10rem;
    min-width: 0;
  }
</style>
