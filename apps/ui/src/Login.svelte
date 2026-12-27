<script lang="ts">
  let busy = $state(false);
  let error = $state('');

  async function enter() {
    busy = true;
    error = '';
    try {
      const { signInWithGoogle } = await import('./lib/cloud.ts');
      await signInWithGoogle();
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (!/popup-closed|cancelled/.test(code)) error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }
</script>

<main>
  <h1 class="pixel">MineLens</h1>
  <p>Tus capturas de Minecraft, con las coordenadas donde las hiciste y lo que sale en ellas.</p>
  <button class="btn main" onclick={enter} disabled={busy}>{busy ? 'Abriendo Google…' : 'Entrar con Google'}</button>
  {#if error}<p class="error" role="alert">No se ha podido entrar: {error}</p>{/if}
</main>

<style>
  main {
    display: grid;
    gap: 1.25rem;
    place-content: center;
    justify-items: start;
    min-height: 100%;
    max-width: 30rem;
    margin: 0 auto;
    padding: 1.5rem;
  }
  h1 {
    font-size: clamp(3rem, 14vw, 5rem);
    font-weight: 400;
    line-height: 1;
    color: var(--glow);
  }
  p {
    font-size: 1.15rem;
  }
  .error {
    font-size: 1rem;
    color: var(--bad);
  }
</style>
