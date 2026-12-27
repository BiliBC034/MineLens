<script lang="ts">
  import type { World } from '@minelens/core';
  import { t } from './lib/i18n.svelte.ts';
  import type { Source } from './lib/source.ts';

  let {
    id,
    worlds,
    source,
    value,
    label,
    onpick,
  }: {
    id: string;
    worlds: World[];
    source: Source;
    /** The world it is in, '' for none. Leave it out to use this as a command: then it always goes back to `label`. */
    value?: string;
    label?: string;
    onpick: (worldId: string) => unknown;
  } = $props();

  let naming = $state(false);
  let name = $state('');
  let error = $state('');

  function choose(select: HTMLSelectElement) {
    const chosen = select.value;
    // It shows what has been saved, not what has been clicked.
    select.value = value ?? '?';
    if (chosen === '+') naming = true;
    else if (chosen !== '?') void onpick(chosen);
  }

  async function create(e: SubmitEvent) {
    e.preventDefault();
    e.stopPropagation();
    const world = { id: crypto.randomUUID(), name: name.trim(), editedAt: Date.now() };
    try {
      await source.saveWorld(world);
      naming = false;
      name = '';
      await onpick(world.id);
    } catch (e) {
      error = t('saveFailed', { e: e instanceof Error ? e.message : String(e) });
    }
  }
</script>

{#if naming}
  <form onsubmit={create}>
    <input {id} required {@attach (input) => input.focus()} maxlength="255" bind:value={name} placeholder={t('worldNameHint')} aria-label={t('worldName')} />
    <button class="btn main">{t('save')}</button>
    <button class="btn" type="button" onclick={() => (naming = false)}>{t('cancel')}</button>
  </form>
  {#if error}<p class="bad small" role="alert">{error}</p>{/if}
{:else}
  <select {id} value={value ?? '?'} onchange={(e) => choose(e.currentTarget)} aria-label={label}>
    {#if value === undefined}<option value="?">{label}</option>{/if}
    {#each worlds as w (w.id)}<option value={w.id}>{w.name}</option>{/each}
    <option value="">{t('noWorld')}</option>
    <option value="+">{t('newWorld')}</option>
  </select>
{/if}

<style>
  select {
    width: 100%;
  }
  form {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  input {
    flex: 1 1 9rem;
    min-width: 0;
  }
</style>
