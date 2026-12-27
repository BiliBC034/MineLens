import '@fontsource/vt323';
import '@fontsource-variable/schibsted-grotesk';
import './app.css';
import { Capacitor } from '@capacitor/core';
import { mount } from 'svelte';
import App from './App.svelte';
import { forgetIfAsked } from './lib/forget.ts';

// The long title is for search engines; a window only needs the name.
if (window.minelens || Capacitor.isNativePlatform()) document.title = 'MineLens';

void forgetIfAsked().finally(() => mount(App, { target: document.getElementById('app')! }));
