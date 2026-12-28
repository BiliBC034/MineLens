<script lang="ts">
  import CookieChoice from './CookieChoice.svelte';
  import LangSwitch from './LangSwitch.svelte';
  import LegalLinks from './LegalLinks.svelte';
  import { dayText } from './lib/format.ts';
  import { getLang, t } from './lib/i18n.svelte.ts';
  import { legalText, updated } from './lib/legal.ts';
  import { type LegalPage, asksAboutCookies } from './lib/site.ts';

  let { page }: { page: LegalPage } = $props();
  const text = $derived(legalText(page, getLang()));

  $effect(() => {
    document.title = `${text.title} · MineLens`;
    document.querySelector('link[rel=canonical]')?.setAttribute('href', `https://minelens.bilibc.me/${page}`);
  });

  /** Plain text with [links](address) and **names**, as pieces to draw. */
  const pieces = (s: string) =>
    s.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/).filter(Boolean).map((p) => {
      const link = /^\[(.+)\]\((.+)\)$/.exec(p);
      return link ? { text: link[1], href: link[2] } : p.startsWith('**') ? { text: p.slice(2, -2), strong: true } : { text: p };
    });
</script>

{#snippet rich(s: string)}
  {#each pieces(s) as p, i (i)}{#if p.href}<a href={p.href}>{p.text}</a>{:else if p.strong}<strong>{p.text}</strong>{:else}{p.text}{/if}{/each}
{/snippet}

<main class="copyable">
  <header>
    <a class="pixel logo" href="./">MineLens</a>
    <LangSwitch short />
  </header>
  <article>
    <h1>{text.title}</h1>
    <p class="dim small">{t('legalUpdated', { d: dayText(updated) })}</p>
    {#each text.sections as s (s.title)}
      <section>
        <h2>{s.title}</h2>
        {#each s.parts as part, i (i)}
          {#if typeof part === 'string'}
            <p>{@render rich(part)}</p>
          {:else if 'list' in part}
            <ul>
              {#each part.list as item (item)}<li>{@render rich(item)}</li>{/each}
            </ul>
          {:else}
            {const [head, ...rows] = $derived(part.table)}
            <div class="table">
              <table>
                <thead>
                  <tr>{#each head as h (h)}<th scope="col">{h}</th>{/each}</tr>
                </thead>
                <tbody>
                  {#each rows as row (row[0])}
                    <tr>{#each row as cell, c (c)}<td data-label={head[c]}>{@render rich(cell)}</td>{/each}</tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
        {/each}
      </section>
    {/each}
    {#if page === 'cookies' && asksAboutCookies}<div class="choice"><CookieChoice /></div>{/if}
  </article>
  <footer><LegalLinks current={page} /></footer>
</main>

<style>
  main {
    max-width: 52rem;
    margin: 0 auto;
    padding: 0 1.25rem 3rem;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-block: 1.25rem 2rem;
  }
  .logo {
    font-size: 2.2rem;
    line-height: 1;
    color: var(--glow);
    text-decoration: none;
  }
  h1 {
    margin-bottom: 0.4rem;
    font-size: clamp(2rem, 5vw, 2.8rem);
    font-weight: 750;
    line-height: 1.05;
    letter-spacing: -0.02em;
  }
  section {
    display: grid;
    gap: 0.75rem;
    margin-top: 2.2rem;
  }
  .choice {
    margin-top: 1rem;
  }
  h2 {
    font-size: 1.35rem;
    font-weight: 680;
    line-height: 1.2;
  }
  p,
  li {
    max-width: 42rem;
    line-height: 1.55;
  }
  ul {
    display: grid;
    gap: 0.4rem;
    margin: 0;
    padding-left: 1.2rem;
  }
  a:not(.logo) {
    color: var(--glow);
  }
  .table {
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.95rem;
  }
  th,
  td {
    padding: 0.6rem 0.9rem 0.6rem 0;
    border-bottom: 1px solid var(--line);
    text-align: left;
    vertical-align: top;
    line-height: 1.45;
  }
  th {
    border-color: var(--edge);
    font-weight: 650;
  }
  td:first-child {
    min-width: 11rem;
    overflow-wrap: anywhere;
  }
  footer {
    margin-top: 3rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--line);
  }
  /* On a phone each row becomes a card, with its headings inside. */
  @media (max-width: 640px) {
    thead {
      display: none;
    }
    tr {
      display: grid;
      gap: 0.35rem;
      padding: 0.8rem 0;
      border-bottom: 1px solid var(--line);
    }
    td {
      padding: 0;
      border: 0;
    }
    td:first-child {
      font-weight: 650;
    }
    td:not(:first-child)::before {
      content: attr(data-label) ': ';
      color: var(--dim);
    }
  }
</style>
