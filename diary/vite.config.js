import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import winterStartup from './src/features/winter/startup.js'

function diaryPages() {
  let enabled = false
  return {
    name: 'diary-pages',
    configResolved(config) {
      enabled = config.base === '/test/'
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (ctx.path !== '/index.html' && ctx.path !== '/') return html
        if (enabled) html = html.replace(/<link rel="manifest"[^>]+>/, '')
        return html.replace('</head>', '<link rel="stylesheet" href="/src/features/winter/stand-appearance.css" /></head>')
      },
    },
    // У стенда статическая раздача без SPA-fallback. Прямая ссылка должна
    // работать и при обновлении страницы, с теми же стилями и входом.
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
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
    diaryPages(),
  ],
})
