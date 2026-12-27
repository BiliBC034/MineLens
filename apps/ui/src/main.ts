import '@fontsource/vt323';
import '@fontsource-variable/schibsted-grotesk';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { forgetIfAsked } from './lib/forget.ts';

void forgetIfAsked().finally(() => mount(App, { target: document.getElementById('app')! }));
