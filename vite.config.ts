import { cloudflare } from '@cloudflare/vite-plugin';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { phoneQr } from './scripts/phone-qr.ts';

export default defineConfig({
  plugins: [svelte(), cloudflare(), phoneQr()],
  // Listen on wifi, not just this computer, so phones can connect.
  server: { host: true },
  preview: { host: true },
});
