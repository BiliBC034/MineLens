import '@fontsource/vt323';
import '@fontsource-variable/schibsted-grotesk';
import './app.css';
import { Capacitor } from '@capacitor/core';
import { mount } from 'svelte';
import App from './App.svelte';
import { forgetEverything, forgetIfAsked } from './lib/forget.ts';
import { oldAddress } from './lib/site.ts';
import { webOrigin } from '@minelens/core/firebase';

// The long title is for search engines; a window only needs the name.
if (window.minelens || Capacitor.isNativePlatform()) document.title = 'MineLens';

if (oldAddress) {
  // The session does not travel to the new address, so nothing is left here that could no longer be deleted.
  void forgetEverything().finally(() => location.replace(webOrigin + location.pathname + location.search + location.hash));
} else {
  void forgetIfAsked().finally(() => mount(App, { target: document.getElementById('app')! }));
}
