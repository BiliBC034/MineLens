<script lang="ts">
  import { type Invite, type World, codeIn } from '@minelens/core';
  import { untrack } from 'svelte';
  import { t } from './lib/i18n.svelte.ts';
  import { nickname, rememberNickname } from './lib/nickname.ts';
  import type { Source } from './lib/source.ts';

  let {
    source,
    worlds,
    code = '',
    onclose,
  }: { source: Source; worlds: World[]; code?: string; onclose: (joined: boolean) => void } = $props();

  let typed = $state(untrack(() => code));
  let invite = $state.raw<(Invite & { code: string }) | null>(null);
  let name = $state(nickname());
  let worldId = $state('');
  let busy = $state(false);
  let error = $state('');

  const free = $derived(worlds.filter((w) => !w.album));

  async function look() {
    const found = codeIn(typed);
    busy = true;
    error = '';
    try {
      const what = found && (await source.invitation(found));
      if (!what) return void (error = t('inviteInvalid'));
      invite = { ...what, code: found };
      // Very often it is a server that both have already played on.
      worldId = free.find((w) => w.name.toLowerCase() === what.name.toLowerCase())?.id ?? '';
    } catch (e) {
      error = t('shareFailed', { e: e instanceof Error ? e.message : String(e) });
    } finally {
      busy = false;
    }
  }

  async function join() {
    busy = true;
    error = '';
    rememberNickname(name);
    try {
      await source.joinWorld(invite!.code, name.trim(), worldId || undefined);
      onclose(true);
    } catch (e) {
      error = t('shareFailed', { e: e instanceof Error ? e.message : String(e) });
      busy = false;
    }
  }

  const show = (dialog: HTMLDialogElement) => {
    dialog.showModal();
    if (code) void look();
  };
</script>

<dialog {@attach show} onclose={() => onclose(false)} aria-label={t('joinTitle')}>
  <h2 class="pixel">{t('joinTitle')}</h2>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      void (invite ? join() : look());
    }}
  >
    {#if invite}
      <p>{t('joinWhat', { w: invite.name, n: invite.from })}</p>
      <label>
        {t('nickname')}
        <input required maxlength="40" bind:value={name} placeholder={t('nicknameHint')} />
      </label>
      {#if free.length}
        <label>
          {t('joinWhich')}
          <select bind:value={worldId}>
            <option value="">{t('joinNew', { w: invite.name })}</option>
            {#each free as w (w.id)}<option value={w.id}>{w.name}</option>{/each}
          </select>
        </label>
      {/if}
      <p class="dim small">{t(worldId ? 'joinShares' : 'joinSharesNew')} {t('shareWhat')}</p>
    {:else}
      <label>
        {t('joinPaste')}
        <input required autocomplete="off" spellcheck="false" bind:value={typed} />
      </label>
    {/if}
    {#if error}<p class="bad" role="alert">{error}</p>{/if}
    <div class="row">
      <button class="btn main" disabled={busy}>{t(busy ? 'shareBusy' : invite ? 'join' : 'next')}</button>
      <button class="btn" type="button" onclick={() => onclose(false)}>{t('cancel')}</button>
    </div>
  </form>
</dialog>

<style>
  dialog {
    width: min(32rem, calc(100vw - 2rem));
    padding: 1.5rem;
    background: var(--bg);
    color: var(--text);
    border: 1px solid var(--edge);
    border-radius: 2px;
  }
  dialog::backdrop {
    background: rgb(10 9 13 / 0.7);
  }
  h2 {
    margin-bottom: 1rem;
    font-size: 2rem;
    line-height: 1;
    font-weight: 400;
    color: var(--glow);
  }
  form {
    display: grid;
    gap: 1rem;
  }
  label {
    display: grid;
    gap: 0.3rem;
    font-weight: 600;
  }
  .row {
    display: flex;
    gap: 0.5rem;
  }
</style>
