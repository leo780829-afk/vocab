import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Classic (non-module) script so the built site also runs from file:// (USB / unzipped folder),
// where Chrome blocks <script type="module">.
function classicScriptForFileProtocol() {
  return {
    name: 'classic-script-for-file-protocol',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml(html) {
      return html
        .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/g, '<script defer src="$1"></script>')
        .replace(/<link rel="stylesheet" crossorigin href=/g, '<link rel="stylesheet" href=');
    },
  };
}

export default defineConfig({
  base: './',
  build: {
    target: 'es2019',
    modulePreload: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
  plugins: [
    classicScriptForFileProtocol(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        name: '天睿學習秘境・英語單字大冒險',
        short_name: '單字大冒險',
        description: '國小英語單字電子白板遊戲',
        lang: 'zh-Hant-TW',
        start_url: './',
        scope: './',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#0D2543',
        theme_color: '#0D2543',
        icons: [
          { src: 'img/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'img/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'img/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'img/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        cacheId: 'vocab-confirm-bomb-20261216', // new cache names -> every client re-downloads the shell (incl. the Astra-review fixes) on its next visit. The audio pack cache ('vocab-audio') keeps its own fixed name, so downloaded pronunciations survive the update.
        globPatterns: ['**/*.{js,css,html,png,webp,svg,woff2,json,webmanifest}', 'sfx/*.mp3'],
        globIgnores: ['audio/**'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/audio/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'vocab-audio',
              expiration: { maxEntries: 6000 },
              cacheableResponse: { statuses: [0, 200] },
              rangeRequests: true,
            },
          },
        ],
      },
    }),
  ],
});
