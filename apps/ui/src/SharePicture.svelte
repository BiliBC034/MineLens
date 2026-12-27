<script lang="ts">
  import { type Shot, type ShotEdit, type World, hasCoords, linkUrl } from '@minelens/core';
  import { webOrigin } from '@minelens/core/firebase';
  import CopyLink from './CopyLink.svelte';
  import { t } from './lib/i18n.svelte.ts';
  import type { Source } from './lib/source.ts';

  let {
    shot,
    world,
    source,
    signedIn,
    onedit,
  }: { shot: Shot; world?: World; source: Source; signedIn: boolean; onedit: (change: ShotEdit) => Promise<void> } = $props();

  let withCoordinates = $state(false);
  let busy = $state(false);
  let error = $state('');

  async function run(what: () => Promise<void>) {
    busy = true;
    error = '';
    try {
      await what();
    } catch (e) {
      error = t('shareFailed', { e: e instanceof Error ? e.message : String(e) });
    } finally {
      busy = false;
    }
  }

  const create = () =>
    run(async () => onedit({ link: await source.linkShot($state.snapshot(shot), $state.snapshot(world), withCoordinates) }));
  const withdraw = () =>
    run(async () => {
      await source.unlinkShot($state.snapshot(shot));
      await onedit({ link: '' });
    });
</script>

<section>
  <h3>{t('share')}</h3>
  {#if !signedIn}
    <p class="dim small">{t('shareNeedsAccount')}</p>
  {:else}
    {#if world?.album}
      <label>
        <input type="checkbox" checked={!shot.private} onchange={(e) => onedit({ private: !e.currentTarget.checked })} />
        {t('inAlbum', { w: world.name })}
      </label>
    {/if}
    {#if shot.link}
      <CopyLink url={linkUrl(webOrigin, shot.link)} />
      <button class="btn" onclick={withdraw} disabled={busy}>{t(busy ? 'shareBusy' : 'publicStop')}</button>
    {:else}
      <p class="dim small">{t('publicLinkText')}</p>
      {#if hasCoords(shot)}
        <label><input type="checkbox" bind:checked={withCoordinates} />{t('publicCoords')}</label>
        <!-- An angle can only have come from the F3 screen. -->
        {#if !withCoordinates && shot.yaw !== undefined}<p class="small">{t('publicF3')}</p>{/if}
      {/if}
      <button class="btn" onclick={create} disabled={busy}>{t(busy ? 'shareBusy' : 'publicLink')}</button>
    {/if}
  {/if}
  {#if error}<p class="bad small" role="alert">{error}</p>{/if}
</section>

<style>
  section {
    display: grid;
    gap: 0.5rem;
    justify-items: start;
  }
  h3 {
    font-size: 0.95rem;
    font-weight: 600;
  }
  label {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-height: 32px;
  }
  input {
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: var(--glow);
  }
</style>
