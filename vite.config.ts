import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { readFileSync, writeFileSync } from 'fs'
import { VitePWA } from 'vite-plugin-pwa'

const pkg = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8'))
const appVersion = pkg.version

function writeVersionJson() {
  return {
    name: 'write-version-json',
    closeBundle() {
      const payload = JSON.stringify({ version: appVersion })
      writeFileSync(path.resolve(__dirname, 'public/version.json'), payload)
      writeFileSync(path.resolve(__dirname, 'dist/version.json'), payload)
    },
  }
}

export default defineConfig({
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
  },

  plugins: [
    react(),
    writeVersionJson(),
    VitePWA({
      // Prompt mode so the in-app "New version available - Update now" banner can appear.
      // skipWaiting stays off until the manager taps Update now, then the page reloads.
      registerType: 'prompt',
      injectRegister: 'auto',
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts', expiration: { maxEntries: 20 } },
          },
          {
            urlPattern: /\/version\.json$/i,
            handler: 'NetworkFirst',
            options: { cacheName: 'app-version', networkTimeoutSeconds: 3 },
          },
        ],
        cleanupOutdatedCaches: true,
        skipWaiting: false,
        clientsClaim: true,
      },
      devOptions: { enabled: false },
    }),
  ],

  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },

  server: {
    host: '0.0.0.0',
    port: parseInt(process.env.PORT || '4173', 10),
    allowedHosts: true,
  },

  preview: {
    host: '0.0.0.0',
    port: parseInt(process.env.PORT || '4173', 10),
    allowedHosts: true,
  },

  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('firebase') || id.includes('firestoreSync')) {
            return 'firebase-lazy';
          }
        },
      },
    },
  },
})
