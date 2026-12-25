import '@fontsource-variable/archivo/wdth.css';
import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';
// Loaded up front: the browser may offer installation before any screen asks for it.
import './lib/install.svelte';

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js');

mount(App, { target: document.getElementById('app')! });
