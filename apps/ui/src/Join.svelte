<script lang="ts">
  import { type Invite, type Shot, type World, codeIn, sameWorld, worldIdFor, worldIdOf } from '@minelens/core';
  import { untrack } from 'svelte';
  import { t } from './lib/i18n.svelte.ts';
  import { nickname, rememberNickname } from './lib/nickname.ts';
  import type { Source } from './lib/source.ts';

  let {
    source,
    worlds,
    shots,
    code = '',
    onclose,
  }: { source: Source; worlds: World[]; /** null while they load: until then nobody can say which world it is. */ shots: Shot[] | null; code?: string; onclose: (joined: boolean) => void } = $props();

  let typed = $state(untrack(() => code));
  let invite = $state.raw<(Invite & { code: string }) | null>(null);
  let name = $state(nickname());
  /** What the person has chosen; until then, the best guess. */
  let chosen = $state<'match' | 'other' | 'new' | null>(null);
  let otherId = $state('');
  let busy = $state(false);
  let error = $state('');

  const free = $derived(worlds.filter((w) => !w.album));
  const count = (w: World) => (shots ?? []).filter((s) => !s.by && worldIdOf(s) === w.id).length;
  /** Very often it is a server that both have already played on: found by its address, or by its name. */
  const match = $derived(
    invite
      ? free
          .filter((w) => w.id === worldIdFor(invite!.name) || sameWorld({ ...w, seed: undefined }, { id: '', name: invite!.name, editedAt: 0 }))
          .sort((a, b) => count(b) - count(a))[0]
      : undefined,
  );
  const rest = $derived(free.filter((w) => w !== match));
  const which = $derived(chosen ?? (match ? 'match' : 'new'));
  const worldId = $derived(which === 'match' ? match?.id : which === 'other' ? otherId : undefined);

  async function look() {
    const found = codeIn(typed);
    busy = true;
    error = '';
    try {
      const what = found && (await source.invitation(found));
      if (!what) return void (error = t('inviteInvalid'));
      invite = { ...what, code: found };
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
      await source.joinWorld(invite!.code, name.trim(), worldId);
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
        <fieldset>
          <legend>{t('joinWhich')}</legend>
          {#if match}
            <label class="choice">
              <input type="radio" name="which" checked={which === 'match'} onchange={() => (chosen = 'match')} />
              {t('joinMatch', { w: match.name, n: count(match) })}
            </label>
          {/if}
          {#if rest.length}
            <label class="choice">
              <input type="radio" name="which" checked={which === 'other'} onchange={() => ([chosen, otherId] = ['other', rest[0].id])} />
              {t('joinOther')}
            </label>
            {#if which === 'other'}
              <select bind:value={otherId} aria-label={t('joinOther')}>
                {#each rest as w (w.id)}<option value={w.id}>{w.name}</option>{/each}
              </select>
            {/if}
          {/if}
          <label class="choice">
            <input type="radio" name="which" checked={which === 'new'} onchange={() => (chosen = 'new')} />
            {t('joinNew')}
          </label>
        </fieldset>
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
      <button class="btn main" disabled={busy || (invite !== null && shots === null)}>{t(busy ? 'shareBusy' : invite ? 'join' : 'next')}</button>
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
  fieldset {
    display: grid;
    gap: 0.35rem;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 0.35rem;
    padding: 0;
    font-weight: 600;
  }
  .choice {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 36px;
    font-weight: 400;
    overflow-wrap: anywhere;
  }
  .choice input {
    flex: none;
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: var(--glow);
  }
  .row {
    display: flex;
    gap: 0.5rem;
  }
</style>
