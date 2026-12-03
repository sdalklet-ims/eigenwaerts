/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages liefert das Projekt unter /<repo>/ aus. Alle Pfade (Assets,
// Service Worker, Manifest, Wochenplan-JSON) muessen diesen Unterpfad beachten.
const BASE = '/eigenwaerts/';

// Build-Kennung (z.B. Commit aus GitHub Actions), sichtbar nur als data-build am App-Rahmen.
// Hilft beim Pruefen, ob ein Update angekommen ist; enthaelt nie persoenliche Daten.
const BUILD_ID = (process.env.EIGENWAERTS_BUILD ?? 'lokal').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40) || 'lokal';

export default defineConfig({
  base: BASE,
  define: { __APP_BUILD__: JSON.stringify(BUILD_ID) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // sichere Aktualisierung: Kind/Eltern bestaetigen das Update
      // Icons, apple-touch-icon und Schriften erfasst bereits globPatterns (kein doppelter Precache-Eintrag).
      includeManifestIcons: false,
      workbox: {
        // Wochenplan-JSON darf NIE aus dem Precache kommen (sonst keine Aktualisierung)
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        globIgnores: ['data/**'],
        navigateFallback: `${BASE}index.html`,
        runtimeCaching: [
          {
            // Achtung: Funktionen werden als Quelltext in sw.js kopiert und duerfen keine
            // Variablen dieser Datei verwenden (frueher `${BASE}` → ReferenceError im Service
            // Worker, die Regel griff nie). Deshalb ein RegExp-Objekt, das als Wert eingebettet wird.
            urlPattern: new RegExp(`^https?://[^/]+${BASE}data/`),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'eigenwaerts-wochenplaene',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 80 },
              plugins: [
                {
                  // Die App haengt zum Umgehen von HTTP-Caches ?t=… an. Ohne Abfrageteil
                  // speichern, damit offline der zuletzt geladene Stand gefunden wird.
                  cacheKeyWillBeUsed: async ({ request }) => {
                    const url = new URL(request.url);
                    url.search = '';
                    return url.href;
                  },
                },
              ],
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
