import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import winterStartup from './src/features/winter/startup.js'

function testSite() {
  let enabled = false
  return {
    name: 'test-site',
    configResolved(config) {
      enabled = config.base === '/test/'
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!enabled) return html
        return html.replace(/<link rel="manifest"[^>]+>/, '')
          .replace('<title>Личный дневник Азбука Я</title>', '<title>Азбука Я · Тестовая версия</title>')
          .replace('</head>', '<link rel="stylesheet" href="/src/features/winter/stand-appearance.css" /></head>')
      },
    },
    // У стенда статическая раздача без SPA-fallback. Прямая ссылка должна
    // работать и при обновлении страницы, с теми же стилями и входом.
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        if (!enabled) return
        const html = bundle['index.html'].source
        this.emitFile({
          type: 'asset',
          fileName: 'psychologist/index.html',
          source: html.replace(/<title>.*?<\/title>/, '<title>Кабинет психолога · Азбука Я</title>'),
        })
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // Указываем базовый путь
  base: '/',
  build: {
    rolldownOptions: { input: ['index.html', 'checkout.html'] },
  },
  plugins: [
    react(),
    tailwindcss(),
    winterStartup,
    testSite(),
  ],
})
