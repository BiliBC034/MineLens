<script lang="ts">
  /** Opened by the desktop app in the user's own browser: signs in and hands Google's token back to it. */
  const params = new URLSearchParams(location.hash.split('?')[1]);
  const port = Number(params.get('port'));
  const token = params.get('state') ?? '';
  const valid = Number.isInteger(port) && port > 1023 && port < 65536 && /^[0-9a-f]{48}$/.test(token);

  let busy = $state(false);
  let error = $state('');
  let idToken = $state('');
  let form = $state<HTMLFormElement>();

  async function connect() {
    busy = true;
    error = '';
    try {
      const { signInWithGoogle } = await import('./lib/cloud.ts');
      const result = await signInWithGoogle();
      if (!result) throw new Error('Google no ha devuelto la credencial.');
      idToken = result;
      setTimeout(() => form?.submit());
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      busy = false;
    }
  }
</script>

<main>
  <h1 class="pixel">Conectar este ordenador</h1>
  {#if valid}
    <p>MineLens subirá tus capturas a tu cuenta para que las veas en el móvil y en la web. Hazlo solo si acabas de pulsar «Conectar» en la app.</p>
    <button class="btn main" onclick={connect} disabled={busy}>{busy ? 'Conectando…' : 'Conectar con Google'}</button>
    <form bind:this={form} method="post" action="http://127.0.0.1:{port}/callback" hidden>
      <input name="state" value={token} />
      <input name="id_token" value={idToken} />
    </form>
  {:else}
    <p>Este enlace no es válido. Vuelve a MineLens en tu ordenador y pulsa «Conectar».</p>
  {/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
</main>

<style>
  main {
    display: grid;
    gap: 1.25rem;
    place-content: center;
    justify-items: start;
    min-height: 100%;
    max-width: 34rem;
    margin: 0 auto;
    padding: 1.5rem;
  }
  h1 {
    font-size: 3.25rem;
    font-weight: 400;
    line-height: 0.95;
    color: var(--glow);
  }
  .error {
    color: var(--bad);
  }
</style>
