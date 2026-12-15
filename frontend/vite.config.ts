import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    host: '0.0.0.0',
    proxy: {
      '/api': { target: process.env.VITE_API_PROXY ?? 'http://localhost:3000', changeOrigin: true },
      '/socket.io': { target: process.env.VITE_API_PROXY ?? 'http://localhost:3000', ws: true },
    },
  },
  test: { environment: 'node' },
})
