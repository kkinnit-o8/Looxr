import { readFileSync } from 'node:fs';
import { defineConfig, type PluginOption } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Where the site is served from. THIS IS THE ONE PLACE TO CHANGE IT.
 *
 * GitHub Pages serves a project repo at https://<username>.github.io/<repo-name>/,
 * so the base is "/<repo-name>/". This repo's origin is github.com/kkinnit-o8/Looxr,
 * so it's "/Looxr/" (case-sensitive). If you rename the repo, change this. If the
 * repo is named "<username>.github.io", use "/".
 *
 * Everything else (asset URLs, the manifest's start_url/scope/icons, the service
 * worker URL and scope, the app's own image links) is derived from this value.
 */
const BASE_PATH = '/Looxr/';

const THEME_COLOR = '#0a0a0f';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const APP_VERSION = `${version} (${new Date().toISOString().slice(0, 10)})`;

// Hosts allowed to reach the dev/preview server, so you can test on your phone
// through an HTTPS tunnel (camera access requires HTTPS).
const TUNNEL_HOSTS = ['.trycloudflare.com', '.ngrok-free.app', '.ngrok.app', '.loca.lt'];

export default defineConfig(({ mode }) => {
  const plugins: PluginOption[] = [
    react(),
    VitePWA({
      registerType: 'prompt', // show an "update available" prompt instead of reloading silently
      injectRegister: false, // registered from src/components/UpdatePrompt.tsx
      // Everything in dist/ is precached by the glob below, icons included.
      includeManifestIcons: false,
      manifest: {
        id: BASE_PATH,
        name: 'Looksmaxx',
        short_name: 'Looksmaxx',
        description: 'Track your appearance goals with consistent progress photos. Private: everything stays on your device.',
        lang: 'en',
        dir: 'ltr',
        start_url: BASE_PATH,
        scope: BASE_PATH,
        display: 'standalone',
        orientation: 'portrait',
        theme_color: THEME_COLOR,
        background_color: THEME_COLOR,
        categories: ['health', 'lifestyle', 'photo'],
        // Relative to the manifest URL, i.e. inside BASE_PATH.
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache the whole app shell so it works fully offline.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ];

  // `npm run dev:phone` → HTTPS dev server on your LAN with a self-signed certificate.
  if (mode === 'https') plugins.push(basicSsl());

  return {
    base: BASE_PATH,
    plugins,
    define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
    server: { allowedHosts: TUNNEL_HOSTS },
    preview: { allowedHosts: TUNNEL_HOSTS },
  };
});
