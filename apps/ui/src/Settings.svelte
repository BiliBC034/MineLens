<script lang="ts">
  import type { Settings, Status } from '@minelens/core';
  import type { User } from 'firebase/auth';
  import { bridge } from './lib/source.ts';

  let { status, user, count }: { status: Status | null; user: User | null | undefined; count: number } = $props();

  let connecting = $state(false);
  let error = $state('');

  const switches: [keyof Settings, string, string][] = [
    ['autostart', 'Arrancar con el ordenador', 'Se queda en la bandeja y se activa cuando abres Minecraft.'],
    ['openWithGame', 'Abrir la ventana al abrir Minecraft', 'Si no, trabaja en segundo plano y solo te avisa.'],
    ['notify', 'Avisar de cada captura', 'Una notificación con las coordenadas que ha leído.'],
  ];

  async function connect() {
    connecting = true;
    error = '';
    try {
      await bridge!.connect();
    } catch (e) {
      error = /timeout/.test(String(e)) ? 'Se ha agotado el tiempo. Vuelve a intentarlo.' : String(e);
    } finally {
      connecting = false;
    }
  }

  async function leave() {
    const cloud = await import('./lib/cloud.ts');
    await cloud.leave();
  }
</script>

<div class="settings">
  <section>
    <h2>Tu nube</h2>
    {#if bridge && status}
      {#if status.account}
        <p>Conectado como {status.account}. Tus capturas se suben solas.</p>
        <button class="btn" onclick={() => bridge!.disconnect()}>Desconectar</button>
      {:else}
        <p>Conecta tu cuenta de Google para ver las capturas en el móvil y en la web. Se abrirá el navegador.</p>
        <button class="btn main" onclick={connect} disabled={connecting}>
          {connecting ? 'Termina en el navegador…' : 'Conectar con Google'}
        </button>
      {/if}
      {#if error}<p class="bad" role="alert">{error}</p>{/if}
    {:else if user}
      <p>Has entrado como {user.email}. Tienes {count} {count === 1 ? 'captura' : 'capturas'}.</p>
      <button class="btn" onclick={leave}>Salir</button>
    {/if}
  </section>

  {#if bridge && status}
    <section>
      <h2>Cuando juegas</h2>
      {#each switches as [key, label, help] (key)}
        <label class="switch">
          <input
            type="checkbox"
            checked={status.settings[key]}
            onchange={(e) => bridge!.setting(key, e.currentTarget.checked)}
          />
          <span>{label}<small>{help}</small></span>
        </label>
      {/each}
    </section>

    <section>
      <h2>Inteligencia artificial</h2>
      {#if status.ai === 'ready'}
        <p>Lista. Jeff toma las decisiones y Qwen escribe la descripción. Todo se ejecuta en este ordenador.</p>
      {:else if status.ai === 'downloading'}
        <p>Descargando los modelos (1,9 GB, solo una vez): {Math.round(status.aiProgress * 100)} %</p>
        <progress max="1" value={status.aiProgress}></progress>
      {:else}
        <p>Faltan los modelos (1,9 GB). Las coordenadas se leen igualmente sin ellos.</p>
        <button class="btn main" onclick={() => bridge!.installAi()}>Descargar</button>
      {/if}
      {#if status.error}<p class="bad" role="alert">{status.error}</p>{/if}
    </section>

    <section>
      <h2>Carpetas vigiladas</h2>
      {#if status.folders.length}
        <ul>
          {#each status.folders as f (f)}<li>{f}</li>{/each}
        </ul>
      {:else}
        <p>No he encontrado ninguna todavía. Al abrir Minecraft se detecta sola.</p>
      {/if}
      <button class="btn" onclick={() => bridge!.addFolder()}>Añadir otra</button>
    </section>
    <p class="dim">MineLens {status.version}</p>
  {/if}
</div>

<style>
  .settings {
    display: grid;
    gap: 2.25rem;
    max-width: 42rem;
    padding: 1.5rem 1.25rem 3rem;
  }
  section {
    display: grid;
    gap: 0.75rem;
    justify-items: start;
  }
  h2 {
    font-size: 1.2rem;
    font-weight: 600;
  }
  .switch {
    display: flex;
    gap: 0.75rem;
    align-items: start;
    min-height: 44px;
  }
  .switch input {
    width: 20px;
    height: 20px;
    margin: 0.15rem 0 0;
    accent-color: var(--glow);
  }
  small {
    display: block;
    font-size: 0.9rem;
    color: var(--dim);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    overflow-wrap: anywhere;
    color: var(--dim);
  }
  progress {
    width: 100%;
    accent-color: var(--glow);
  }
  .bad {
    color: var(--bad);
  }
  .dim {
    color: var(--dim);
  }
</style>
