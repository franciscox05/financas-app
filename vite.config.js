import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Registado à mão em src/lib/appUpdate.js, que decide quando recarregar.
      injectRegister: false,
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      includeAssets: ['favicon.svg'],
      // Peças do jsPDF para converter HTML e SVG, que a app não usa: não se guardam no aparelho.
      injectManifest: { globIgnores: ['**/html2canvas-*.js', '**/purify.es-*.js', '**/index.es-*.js'] },
      manifest: {
        id: '/',
        lang: 'pt',
        categories: ['finance'],
        name: 'Stingy',
        short_name: 'Stingy',
        description: 'Registo diário de gastos/ganhos, balanço e património.',
        theme_color: '#001260',
        background_color: '#001260',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})
