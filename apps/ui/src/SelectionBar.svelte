<script lang="ts">
  import { type Shot, type ShotEdit, type World, findsOf, isSight, worldIdOf } from '@minelens/core';
  import Combo from './Combo.svelte';
  import SightIcon from './SightIcon.svelte';
  import WorldPicker from './WorldPicker.svelte';
  import { findChoices, structureChoices } from './lib/choices.ts';
  import { t } from './lib/i18n.svelte.ts';
  import type { Source } from './lib/source.ts';

  let {
    shots,
    worlds,
    source,
    everything,
    onall,
    onclear,
  }: {
    /** The ones that are ticked. */
    shots: Shot[];
    worlds: World[];
    source: Source;
    /** How many there are to tick. */
    everything: number;
    onall: () => void;
    onclear: () => void;
  } = $props();

  let busy = $state(false);
  let done = $state('');
  let error = $state('');
  let removing = $state(false);

  const structures = $derived([{ value: 'none', name: t('noStructure') }, ...structureChoices()]);
  const starred = $derived(shots.length > 0 && shots.every((s) => s.favorite));
  const albums = $derived(new Set(worlds.filter((w) => w.album).map((w) => w.id)));
  const shared = $derived(shots.filter((s) => albums.has(worldIdOf(s) ?? '')));
  const hidden = $derived(shared.length > 0 && shared.every((s) => s.private));

  async function change(list: Shot[], what: (s: Shot) => ShotEdit) {
    if (!list.length) return;
    busy = true;
    done = error = '';
    try {
      await source.editAll(list.map((s): [Shot, ShotEdit] => [s, what(s)]));
      done = t('bulkDone', { n: list.length });
    } catch (e) {
      error = t('saveFailed', { e: e instanceof Error ? e.message : String(e) });
    } finally {
      busy = false;
    }
  }

  const finished = $derived(shots.length > 0 && shots.every((s) => s.done));
  async function finish() {
    busy = true;
    done = error = '';
    const n = shots.length;
    try {
      await source.markDone($state.snapshot(shots), !finished);
      done = t('bulkDone', { n });
    } catch (e) {
      error = t('saveFailed', { e: e instanceof Error ? e.message : String(e) });
    } finally {
      busy = false;
    }
  }

  async function remove() {
    const list = shots;
    removing = false;
    await change(list, () => ({ deleted: true }));
    if (!error) onclear();
  }
</script>

{#snippet icon(id: string)}{#if isSight(id)}<SightIcon {id} size={24} />{/if}{/snippet}

<section aria-label={t('selection')}>
  <div class="row">
    <p class="count" role="status">{t('selected', { n: shots.length })}</p>
    {#if shots.length < everything}<button class="btn" onclick={onall}>{t('selectAll', { n: everything })}</button>{/if}
    {#if done}<span class="ok small" role="status">{done}</span>{/if}
    {#if error}<span class="bad small" role="alert">{error}</span>{/if}
    <button class="btn last" onclick={onclear}>{t('close')}</button>
  </div>
  <!-- `inert` while nothing is ticked: there would be nothing to change. -->
  <div class={['actions', { off: !shots.length || busy }]} inert={!shots.length || busy}>
    <div class="field"><WorldPicker id="bulk-world" {worlds} {source} label={t('bulkWorld')} onpick={(id) => change(shots, () => ({ worldId: id }))} /></div>
    <div class="field"><Combo id="bulk-structure" up choices={structures} placeholder={t('bulkStructure')} {icon} onpick={(v) => change(shots, () => ({ structure: v }))} /></div>
    <div class="field">
      <Combo id="bulk-finds" up choices={findChoices()} placeholder={t('bulkFind')} {icon} onpick={(v) => change(shots, (s) => ({ found: [...new Set([...findsOf(s), v])] }))} />
    </div>
    <button class="btn" onclick={() => change(shots, () => ({ favorite: !starred }))}>{starred ? '★' : '☆'} {t(starred ? 'bulkUnstar' : 'favorite')}</button>
    <button class="btn" onclick={finish}>{t(finished ? 'bulkUndone' : 'doneMark')}</button>
    {#if shared.length}
      <button class="btn" onclick={() => change(shared, () => ({ private: !hidden }))}>{t(hidden ? 'bulkShare' : 'bulkHide')}</button>
    {/if}
    {#if removing}
      <button class="btn bad" onclick={remove}>{t('bulkRemoveYes', { n: shots.length })}</button>
      <button class="btn" onclick={() => (removing = false)}>{t('cancel')}</button>
    {:else}
      <button class="btn" onclick={() => (removing = true)}>{t('remove')}</button>
    {/if}
  </div>
  {#if removing}<p class="dim small">{t('removeNote')}</p>{/if}
</section>

<style>
  section {
    display: grid;
    gap: 0.7rem;
    padding: 0.8rem 1.25rem calc(0.9rem + env(safe-area-inset-bottom));
    background: var(--panel);
    border-top: 1px solid var(--edge);
    box-shadow: 0 -4px 16px rgb(0 0 0 / 0.25);
  }
  .row,
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.6rem;
  }
  .count {
    font-weight: 650;
  }
  .last {
    margin-left: auto;
  }
  .field {
    flex: 1 1 13rem;
    max-width: 18rem;
  }
  .off {
    opacity: 0.5;
  }
  .ok {
    color: var(--overworld);
  }
  @media (max-width: 760px) {
    section {
      padding-inline: 1rem;
      /* The navigation is right below. */
      margin-bottom: calc(60px + env(safe-area-inset-bottom));
      padding-bottom: 0.8rem;
    }
    .field {
      flex-basis: 100%;
      max-width: none;
    }
  }
</style>
