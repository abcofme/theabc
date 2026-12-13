import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import winterStartup from './src/features/winter/startup.js'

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
  ],
})
