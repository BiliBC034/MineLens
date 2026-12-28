<script lang="ts">
  import { type SharedWorlds, type World, inviteUrl } from '@minelens/core';
  import { webOrigin } from '@minelens/core/firebase';
  import CopyLink from './CopyLink.svelte';
  import { t } from './lib/i18n.svelte.ts';
  import { nickname, rememberNickname } from './lib/nickname.ts';
  import type { Source } from './lib/source.ts';

  let { world, shared, source, onclose }: { world: World; shared: SharedWorlds; source: Source; onclose: () => void } = $props();

  const album = $derived(shared.albums.find((a) => a.id === world.album));
  const mine = $derived(album?.owner === shared.me);
  const members = $derived(
    Object.entries(album?.members ?? {}).sort(([a, x], [b, y]) => Number(b === album?.owner) - Number(a === album?.owner) || x.localeCompare(y)),
  );

  let name = $state(nickname());
  let busy = $state(false);
  let error = $state('');
  let asking = $state('');

  async function run(what: () => Promise<void>, done?: () => void) {
    busy = true;
    error = '';
    const answered = asking;
    try {
      await what();
      // The list may have changed before this ended, and another question be open by now.
      if (asking === answered) asking = '';
      done?.();
    } catch (e) {
      error = t('shareFailed', { e: e instanceof Error ? e.message : String(e) });
    } finally {
      busy = false;
    }
  }

  function start(e: SubmitEvent) {
    e.preventDefault();
    rememberNickname(name);
    void run(() => source.shareWorld($state.snapshot(world), name.trim()));
  }

  // Whoever has just sent the invitation is waiting here for the others to show up.
  $effect(() => {
    if (!source.refresh) return;
    const timer = setInterval(() => world.album && void source.refresh!(), 6000);
    return () => clearInterval(timer);
  });

  const show = (dialog: HTMLDialogElement) => dialog.showModal();
</script>

<dialog {@attach show} {onclose} aria-label={t('shareTitle', { w: world.name })}>
  <h2 class="pixel">{t('shareTitle', { w: world.name })}</h2>
  {#if !world.album}
    <p>{t('shareText')}</p>
    <p class="dim small">{t('shareWhat')}</p>
    <form onsubmit={start}>
      <label>
        {t('nickname')}
        <input required maxlength="40" bind:value={name} placeholder={t('nicknameHint')} />
      </label>
      <div class="row">
        <button class="btn main" disabled={busy}>{t(busy ? 'shareBusy' : 'shareStart')}</button>
        <button class="btn" type="button" onclick={onclose}>{t('cancel')}</button>
      </div>
    </form>
  {:else if !album}
    <p>{t('loading')}</p>
  {:else}
    <section>
      <h3>{t('inviteLink')}</h3>
      <CopyLink url={inviteUrl(webOrigin, album.code)} />
      <p class="dim small">{t('inviteText')}</p>
      {#if mine}<button class="btn" disabled={busy} onclick={() => run(() => source.renewInvite(album))}>{t('inviteRenew')}</button>{/if}
    </section>
    <section>
      <h3>{t('membersCount', { n: members.length })}</h3>
      <ul>
        {#each members as [id, who] (id)}
          <li>
            <span class="avatar pixel" aria-hidden="true">{who[0]?.toUpperCase()}</span>
            <span class="who">{who}{#if id === shared.me}<span class="dim">{` (${t('you')})`}</span>{/if}</span>
            {#if id === album.owner}<span class="dim small">{t('albumOwner')}</span>
            {:else if mine && asking === id}
              <button class="btn" onclick={() => (asking = '')}>{t('cancel')}</button>
              <button class="btn bad" disabled={busy} onclick={() => run(() => source.leaveWorld(album, id))}>{t('memberOutYes')}</button>
            {:else if mine}<button class="btn" onclick={() => (asking = id)} aria-label={t('memberOutWho', { n: who })}>{t('memberOut')}</button>{/if}
          </li>
        {/each}
      </ul>
    </section>
    <div class="row">
      {#if asking === 'end'}
        <button class="btn bad" disabled={busy} onclick={() => run(() => (mine ? source.closeWorld(album) : source.leaveWorld(album)), onclose)}>
          {t(mine ? 'albumCloseYes' : 'albumLeaveYes')}
        </button>
        <button class="btn" onclick={() => (asking = '')}>{t('cancel')}</button>
      {:else}
        <button class="btn" onclick={() => (asking = 'end')}>{t(mine ? 'albumClose' : 'albumLeave')}</button>
      {/if}
      <button class="btn last" onclick={onclose}>{t('close')}</button>
    </div>
    {#if asking === 'end'}<p class="dim small">{t(mine ? 'albumCloseNote' : 'albumLeaveNote')}</p>{/if}
  {/if}
  {#if error}<p class="bad" role="alert">{error}</p>{/if}
</dialog>

<style>
  dialog {
    width: min(34rem, calc(100vw - 2rem));
    padding: 1.5rem;
    background: var(--bg);
    color: var(--text);
    border: 1px solid var(--edge);
    border-radius: 2px;
  }
  dialog[open] {
    display: grid;
    gap: 1.1rem;
  }
  dialog::backdrop {
    background: rgb(10 9 13 / 0.7);
  }
  h2 {
    font-size: 2rem;
    line-height: 1;
    font-weight: 400;
    color: var(--glow);
    overflow-wrap: anywhere;
  }
  h3 {
    font-size: 1rem;
    font-weight: 650;
  }
  section,
  form {
    display: grid;
    gap: 0.6rem;
    justify-items: start;
  }
  form {
    gap: 1rem;
  }
  label {
    display: grid;
    gap: 0.3rem;
    width: 100%;
    font-weight: 600;
  }
  ul {
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    min-height: 48px;
    border-top: 1px solid var(--line);
  }
  .avatar {
    display: grid;
    place-items: center;
    flex: none;
    width: 30px;
    height: 30px;
    background: var(--glow);
    color: var(--on-glow);
    font-size: 1.3rem;
  }
  .who {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .last {
    margin-left: auto;
  }
</style>
