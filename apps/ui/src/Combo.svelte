<script lang="ts" module>
  export interface Choice {
    value: string;
    name: string;
    /** Other words that find it: its name in the other language, its id… */
    also?: string;
  }
</script>

<script lang="ts">
  import { type Snippet, tick } from 'svelte';
  import { plain } from './lib/format.ts';
  import { t } from './lib/i18n.svelte.ts';

  let {
    id,
    choices,
    value = '',
    placeholder = '',
    up = false,
    icon,
    onpick,
  }: {
    id: string;
    choices: Choice[];
    /** The chosen one. Leave it out to pick several, one after another. */
    value?: string;
    placeholder?: string;
    /** Where the list opens, for boxes at the bottom of the screen. */
    up?: boolean;
    icon?: Snippet<[string]>;
    onpick: (value: string) => void;
  } = $props();

  let open = $state(false);
  let text = $state('');
  let active = $state(0);
  let list = $state<HTMLUListElement>();

  const current = $derived(choices.find((c) => c.value === value)?.name ?? '');
  const index = $derived(choices.map((c) => ({ c, words: ` ${plain(`${c.name} ${c.also ?? ''}`)}` })));
  const shown = $derived.by(() => {
    const words = plain(text).split(/\s+/).filter(Boolean);
    const found = index.filter((i) => words.every((w) => i.words.includes(w)));
    // What starts like the text goes before what only contains it.
    return [...found.filter((i) => i.words.includes(` ${words[0] ?? ''}`)), ...found.filter((i) => !i.words.includes(` ${words[0] ?? ''}`))].map((i) => i.c);
  });

  async function start() {
    if (open) return;
    open = true;
    text = '';
    await go(Math.max(0, choices.findIndex((c) => c.value === value)));
  }

  async function go(n: number) {
    active = Math.min(Math.max(n, 0), shown.length - 1);
    await tick();
    list?.children[active]?.scrollIntoView({ block: 'nearest' });
  }

  function pick(c: Choice | undefined) {
    if (!c) return;
    open = false;
    text = '';
    if (c.value !== value || !value) onpick(c.value);
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) void start();
      else void go(active + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      pick(shown[active]);
    } else if (e.key === 'Escape' && open) {
      // Closes the list, not the picture behind it.
      e.preventDefault();
      e.stopPropagation();
      open = false;
    }
  }
</script>

<div class="combo">
  <input
    {id}
    type="text"
    role="combobox"
    autocomplete="off"
    spellcheck="false"
    aria-expanded={open}
    aria-controls="{id}-list"
    aria-activedescendant={open && shown.length ? `${id}-${active}` : undefined}
    placeholder={open ? current || placeholder : placeholder}
    value={open ? text : current}
    oninput={(e) => {
      text = e.currentTarget.value;
      open = true;
      void go(0);
    }}
    onfocus={start}
    onclick={start}
    onblur={() => (open = false)}
    {onkeydown}
  />
  {#if open}
    <ul id="{id}-list" role="listbox" class={{ up }} bind:this={list}>
      {#each shown as c, i (c.value)}
        <!-- The keyboard is handled by the text box, which never loses the focus. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li
          id="{id}-{i}"
          role="option"
          aria-selected={c.value === value}
          class={{ active: i === active }}
          onpointerdown={(e) => e.preventDefault()}
          onclick={() => pick(c)}
        >
          <span class="icon">{@render icon?.(c.value)}</span>{c.name}
        </li>
      {:else}
        <li class="none">{t('noMatch')}</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .combo {
    position: relative;
    flex: 1;
    min-width: 0;
  }
  input {
    width: 100%;
  }
  ul {
    position: absolute;
    z-index: 3;
    inset: calc(100% + 2px) 0 auto;
    max-height: 17rem;
    margin: 0;
    padding: 0;
    overflow: auto;
    overscroll-behavior: contain;
    list-style: none;
    background: var(--panel);
    border: 1px solid var(--edge);
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.35);
  }
  ul.up {
    inset: auto 0 calc(100% + 2px);
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 40px;
    padding: 0.3rem 0.7rem;
    cursor: pointer;
  }
  li:hover {
    background: var(--slot);
  }
  li.active {
    background: var(--slot);
    box-shadow: inset 3px 0 var(--glow);
  }
  li[aria-selected='true'] {
    font-weight: 650;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 24px;
  }
  .none {
    color: var(--dim);
    cursor: default;
  }
</style>
