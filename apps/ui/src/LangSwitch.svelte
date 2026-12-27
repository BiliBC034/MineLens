<script lang="ts">
  import { LANGS, type Lang } from '@minelens/core';
  import { getLang, setLang, t } from './lib/i18n.svelte.ts';
  import { bridge } from './lib/source.ts';

  let { short = false }: { short?: boolean } = $props();

  function choose(lang: Lang) {
    setLang(lang);
    void bridge?.setting('language', lang);
  }
</script>

<div class="langs" role="group" aria-label={t('language')}>
  {#each Object.entries(LANGS) as [id, name] (id)}
    <button lang={id} aria-pressed={getLang() === id} class={{ on: getLang() === id }} aria-label={name} onclick={() => choose(id as Lang)}>
      <span class={{ full: short }}>{name}</span>{#if short}<span class="code">{id.toUpperCase()}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .langs {
    display: inline-flex;
    border: 1px solid var(--edge);
    border-radius: 2px;
  }
  button {
    min-height: 38px;
    padding: 0 0.8rem;
    background: none;
    border: 0;
    color: var(--dim);
  }
  button + button {
    border-left: 1px solid var(--edge);
  }
  .code {
    display: none;
  }
  @media (max-width: 480px) {
    .full {
      display: none;
    }
    .code {
      display: inline;
    }
  }
  .on {
    background: var(--edge);
    color: var(--text);
  }
</style>
