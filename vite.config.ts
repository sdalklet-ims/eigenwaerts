/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages liefert das Projekt unter /<repo>/ aus. Alle Pfade (Assets,
// Service Worker, Manifest, Wochenplan-JSON) muessen diesen Unterpfad beachten.
const BASE = '/eigenwaerts/';

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // sichere Aktualisierung: Kind/Eltern bestaetigen das Update
      includeAssets: ['icons/apple-touch-icon.png', 'fonts/*.woff2'],
      workbox: {
        // Wochenplan-JSON darf NIE aus dem Precache kommen (sonst keine Aktualisierung)
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        globIgnores: ['data/**'],
        navigateFallback: `${BASE}index.html`,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith(`${BASE}data/`),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'eigenwaerts-wochenplaene',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 80 },
            },
          },
        ],
      },
      manifest: {
        name: 'eigenwärts.',
        short_name: 'eigenwärts.',
        description: 'Meine Zeit. Mein Plan.',
        lang: 'de',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        background_color: '#F8F6F0',
        theme_color: '#F8F6F0',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx', 'src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
