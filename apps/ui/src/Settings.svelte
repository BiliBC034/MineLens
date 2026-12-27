<script lang="ts">
  import { type Settings, type Status, MODEL_NAMES } from '@minelens/core';
  import type { User } from 'firebase/auth';
  import type { Snippet } from 'svelte';
  import CookieChoice from './CookieChoice.svelte';
  import Glyph from './Glyph.svelte';
  import LangSwitch from './LangSwitch.svelte';
  import LegalLinks from './LegalLinks.svelte';
  import { webOrigin } from '@minelens/core/firebase';
  import { canMeasure, onWeb } from './lib/site.ts';
  import { gigabytes } from './lib/format.ts';
  import { t } from './lib/i18n.svelte.ts';
  import { bridge } from './lib/source.ts';
  import { type Release, newerApp } from './lib/release.ts';

  let { status, user, count }: { status: Status | null; user: User | null | undefined; count: number } = $props();

  let connecting = $state(false);
  let error = $state('');
  let removing = $state(false);
  let deleting = $state(false);
  let appUpdate = $state.raw<Release | null>(null);
  void newerApp().then((r) => (appUpdate = r));

  const switches = [
    ['autostart', 'setAutostart', 'setAutostartHelp'],
    ['openWithGame', 'setOpen', 'setOpenHelp'],
    ['notify', 'setNotify', 'setNotifyHelp'],
  ] as const satisfies [keyof Settings, string, string][];

  const gb = $derived(gigabytes(status?.aiSize ?? 0));
  const percent = $derived(Math.round((status?.aiProgress ?? 0) * 100));
  const account = $derived(bridge ? status?.account : user?.email);

  async function connect() {
    connecting = true;
    error = '';
    try {
      await bridge!.connect();
    } catch (e) {
      error = /timeout/.test(String(e)) ? t('connectTimeout') : String(e);
    } finally {
      connecting = false;
    }
  }

  async function deleteWriter() {
    deleting = true;
    try {
      await bridge!.removeWriter();
    } finally {
      deleting = false;
    }
  }

  /** How much of the file with everything is ready, while it is being made. */
  let packing = $state<number | null>(null);
  async function download() {
    packing = 0;
    eraseError = '';
    try {
      const { takeout } = await import('./lib/cloud.ts');
      const url = URL.createObjectURL(await takeout((done) => (packing = done)));
      const link = Object.assign(document.createElement('a'), { href: url, download: 'minelens.zip' });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      eraseError = t('takeoutFailed', { e: e instanceof Error ? e.message : String(e) });
    } finally {
      packing = null;
    }
  }

  let forgetting = $state(false);
  let sure = $state(false);
  let erasing = $state(false);
  let eraseError = $state('');

  async function erase(what: 'device' | 'account') {
    erasing = true;
    eraseError = '';
    try {
      if (bridge) await bridge.deleteAccount();
      else {
        const cloud = await import('./lib/cloud.ts');
        await (what === 'account' ? cloud.deleteAccount() : cloud.forget());
      }
      sure = false;
    } catch (e) {
      const text = e instanceof Error ? e.message.replace(/^Error invoking remote method '\w+': (Error: )?/, '') : String(e);
      eraseError = /timeout/.test(text) ? t('connectTimeout') : /user-mismatch/.test(text) ? t('deleteOther') : t('deleteFailed', { e: text });
    } finally {
      erasing = false;
    }
  }

  async function leave() {
    const cloud = await import('./lib/cloud.ts');
    await cloud.leave();
  }
</script>

{#snippet group(title: string, body: Snippet)}
  <section>
    <h2>{title}</h2>
    <div class="panel">{@render body()}</div>
  </section>
{/snippet}

{#snippet accountBody()}
  <div class="line">
    {#if account}
      <span class="avatar pixel" aria-hidden="true">{account[0].toUpperCase()}</span>
      <div class="grow">
        <h3>{account}</h3>
        <p class="dim">{bridge ? t('accountOn') : t('accountWeb', { n: count })}</p>
      </div>
      <button class="btn" onclick={() => (bridge ? bridge.disconnect() : leave())}>{t(bridge ? 'disconnect' : 'signOut')}</button>
    {:else}
      <p class="grow">{t('accountOff')}</p>
      <button class="btn main" onclick={connect} disabled={connecting}>{t(connecting ? 'connecting' : 'connect')}</button>
    {/if}
  </div>
  {#if error}<p class="line bad" role="alert">{error}</p>{/if}
{/snippet}

{#snippet languageBody()}
  <div class="line">
    <h3 class="grow">{t('language')}</h3>
    <LangSwitch />
  </div>
{/snippet}

{#snippet playBody()}
  {#each switches as [key, label, help] (key)}
    <label class="line">
      <span class="grow">
        <span class="name">{t(label)}</span>
        <span class="dim">{t(help)}</span>
      </span>
      <input type="checkbox" role="switch" checked={status!.settings[key]} onchange={(e) => bridge!.setting(key, e.currentTarget.checked)} />
    </label>
  {/each}
{/snippet}

{#snippet ready()}
  <span class="ready"><Glyph name="check" size={14} />{t('aiReady')}</span>
{/snippet}

{#snippet aiBody()}
  {const writerGb = $derived(gigabytes(status!.writer.size))}
  <div class="line">
    <div class="grow">
      <h3>{MODEL_NAMES.decider}</h3>
      <p class="dim">{t('aiDecides')}</p>
    </div>
    {#if status!.aiCanDecide}{@render ready()}{/if}
  </div>
  <label class="line">
    <span class="grow">
      <span class="name">{MODEL_NAMES.writer}</span>
      <span class="dim">{t('aiWrites')}</span>
    </span>
    {#if status!.aiCanWrite}{@render ready()}{/if}
    <input
      type="checkbox"
      role="switch"
      checked={status!.settings.captions}
      onchange={(e) => bridge!.setting('captions', e.currentTarget.checked)}
    />
  </label>
  {#if !status!.settings.captions}
    <div class="line">
      <p class="grow dim">{t(status!.writer.onDisk ? 'aiWriterStays' : 'aiWriterGone', { gb: writerGb })}</p>
      {#if status!.writer.onDisk}
        <button class="btn" onclick={deleteWriter} disabled={deleting}>{t(deleting ? 'aiWriterDeleting' : 'aiWriterDelete')}</button>
      {/if}
    </div>
  {/if}
  {#if status!.ai === 'downloading'}
    <div class="line stack">
      <p>{t('aiGetting', { gb, n: percent })}</p>
      <progress max="1" value={status!.aiProgress}></progress>
    </div>
  {:else if status!.ai === 'missing'}
    <div class="line">
      <p class="grow">{t('aiMissing', { gb })}</p>
      <button class="btn main" onclick={() => bridge!.installAi()}>{t('download')}</button>
    </div>
  {/if}
  {#if status!.error}<p class="line bad" role="alert">{status!.error}</p>{/if}
  <p class="line dim">{t('aiLocal')}</p>
{/snippet}

{#snippet foldersBody()}
  {#each status!.folders as f (f)}<p class="line path">{f}</p>{:else}<p class="line dim">{t('noFolders')}</p>{/each}
  <div class="line"><button class="btn" onclick={() => bridge!.addFolder()}>{t('addFolder')}</button></div>
{/snippet}

{#snippet updateBody()}
  {const update = $derived(status!.update)}
  {const installs = $derived(status!.platform === 'windows' || status!.platform === 'appimage')}
  {const automatic = $derived(installs && status!.settings.autoUpdate)}
  <div class="line">
    <p class="grow">
      {#if update.status === 'downloading'}{t('updDownloading', { v: update.version! })}
      {:else if update.status === 'ready'}{t(automatic ? 'updReady' : 'updReadyAsk', { v: update.version! })}
      {:else if update.status === 'available'}{t('updAvailable', { v: update.version! })}
      {:else}{t(automatic ? 'upToDate' : 'upToDateManual', { v: status!.version })}{/if}
    </p>
    {#if update.status === 'ready'}
      <button class="btn main" onclick={() => bridge!.installUpdate()}>{t('updNow')}</button>
    {:else if update.status === 'available' && installs}
      <button class="btn main" onclick={() => bridge!.installUpdate()}>{t('updInstall')}</button>
    {:else if update.status === 'available'}
      <a class="btn main" href={update.url} target="_blank" rel="noopener">{t('updGet')}</a>
    {/if}
  </div>
  {#if installs}
    <label class="line">
      <span class="grow">
        <span class="name">{t('setAutoUpdate')}</span>
        <span class="dim">{t('setAutoUpdateHelp')}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={status!.settings.autoUpdate}
        onchange={(e) => bridge!.setting('autoUpdate', e.currentTarget.checked)}
      />
    </label>
  {/if}
{/snippet}

{#snippet appUpdateBody()}
  <div class="line">
    <p class="grow">{t('updAvailable', { v: appUpdate!.version })}</p>
    <a class="btn main" href={appUpdate!.apk} target="_blank" rel="noopener">{t('updGet')}</a>
  </div>
{/snippet}

{#snippet dataBody()}
  <div class="line">
    <div class="grow">
      <h3>{t('takeout')}</h3>
      <p class="dim">{onWeb ? t('takeoutHelp') : t('takeoutDesktop', { u: webOrigin.replace('https://', '') })}</p>
    </div>
    {#if onWeb}
      <button class="btn" onclick={download} disabled={packing !== null}>
        {packing === null ? t('download') : t('takeoutBusy', { n: Math.round(packing * 100) })}
      </button>
    {/if}
  </div>
  {#if canMeasure}
    <div class="line stack">
      <h3>{t('cookiesSetting')}</h3>
      <CookieChoice />
    </div>
  {/if}
  {#if !bridge}
    <div class="line">
      <div class="grow">
        <h3>{t('forget')}</h3>
        <p class="dim">{t('forgetHelp')}</p>
      </div>
      {#if forgetting}
        <button class="btn" onclick={() => (forgetting = false)}>{t('cancel')}</button>
        <button class="btn danger" onclick={() => erase('device')} disabled={erasing}>{t('forgetYes')}</button>
      {:else}
        <button class="btn" onclick={() => (forgetting = true)}>{t('delete')}</button>
      {/if}
    </div>
  {/if}
  <div class="line">
    <div class="grow">
      <h3>{t('deleteAccount')}</h3>
      <p class="dim">{t('deleteHelp')}</p>
      {#if sure}<p>{t('deleteAsk')}</p>{/if}
    </div>
    {#if sure}
      <button class="btn" onclick={() => (sure = false)} disabled={erasing}>{t('cancel')}</button>
      <button class="btn danger" onclick={() => erase('account')} disabled={erasing}>{t(erasing ? 'deleteBusy' : 'deleteYes')}</button>
    {:else}
      <button class="btn" onclick={() => (sure = true)}>{t('delete')}</button>
    {/if}
  </div>
  {#if eraseError}<p class="line bad" role="alert">{eraseError}</p>{/if}
{/snippet}

{#snippet uninstallBody()}
  <div class="line">
    <div class="grow">
      <p>{t('uninstallHelp')}</p>
      {#if removing && status!.unsynced}<p class="bad">{t('uninstallUnsynced', { n: status!.unsynced })}</p>{/if}
      {#if status!.platform === 'deb'}<p class="dim small">{t('uninstallDeb')}</p>{/if}
    </div>
    {#if removing}
      <button class="btn" onclick={() => (removing = false)}>{t('cancel')}</button>
      <button class="btn danger" onclick={() => bridge!.uninstall()}>{t('uninstallYes')}</button>
    {:else}
      <button class="btn" onclick={() => (removing = true)}>{t('uninstall')}</button>
    {/if}
  </div>
{/snippet}

<div class="settings">
  {#if appUpdate}{@render group(t('about'), appUpdateBody)}{/if}
  {@render group(t('account'), accountBody)}
  {@render group(t('language'), languageBody)}
  {#if bridge && status}
    {@render group(t('whilePlaying'), playBody)}
    {@render group(t('ai'), aiBody)}
    {@render group(t('folders'), foldersBody)}
    {@render group(t('about'), updateBody)}
  {/if}
  {#if account}{@render group(t('dataTitle'), dataBody)}{/if}
  {#if bridge && status}
    {@render group(t('uninstallTitle'), uninstallBody)}
  {/if}
  <LegalLinks />
</div>

<style>
  .settings {
    display: grid;
    gap: 2rem;
    max-width: 58rem;
    padding: 1.75rem 1.25rem 4rem;
  }
  section {
    display: grid;
    grid-template-columns: 13rem 1fr;
    gap: 0.75rem 2rem;
  }
  h2 {
    padding-top: 0.95rem;
    font-size: 1.05rem;
    font-weight: 650;
  }
  h3,
  .name {
    display: block;
    font-size: 1rem;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .panel {
    background: var(--panel);
    border: 1px solid;
    /* Same bevel as the picture slots, the other way up: a raised surface. */
    border-color: var(--edge) var(--line) var(--line) var(--edge);
  }
  .line {
    display: flex;
    align-items: center;
    gap: 0.75rem 1rem;
    padding: 0.9rem 1rem;
  }
  .line + :global(.line) {
    border-top: 1px solid var(--line);
  }
  .stack {
    display: grid;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .avatar {
    display: grid;
    place-content: center;
    width: 44px;
    height: 44px;
    background: var(--glow);
    color: var(--on-glow);
    font-size: 1.8rem;
    line-height: 1;
  }
  .ready {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--overworld);
  }
  .path {
    color: var(--dim);
    overflow-wrap: anywhere;
  }
  progress {
    width: 100%;
    accent-color: var(--glow);
  }
  /* A lever: the block slides to the side that is on. */
  input[role='switch'] {
    appearance: none;
    flex: none;
    position: relative;
    width: 52px;
    height: 28px;
    margin: 0;
    background: var(--slot);
    border: 1px solid var(--edge);
    cursor: pointer;
  }
  input[role='switch']::before {
    content: '';
    position: absolute;
    inset: 3px auto 3px 3px;
    width: 20px;
    background: var(--dim);
    transition: transform 0.12s steps(4);
  }
  input[role='switch']:checked {
    background: var(--overworld);
  }
  input[role='switch']:checked::before {
    transform: translateX(24px);
    background: #fff;
  }
  .danger {
    background: var(--bad);
    border-color: var(--bad);
    color: var(--bg);
    font-weight: 600;
  }
  @media (max-width: 760px) {
    .settings {
      padding-inline: 1rem;
    }
    section {
      grid-template-columns: 1fr;
    }
    h2 {
      padding-top: 0;
    }
    .line {
      flex-wrap: wrap;
    }
    label.line {
      flex-wrap: nowrap;
    }
  }
</style>
