import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: { '/api': loadEnv(mode, process.cwd(), 'API_PROXY_').API_PROXY_TARGET || 'http://127.0.0.1:8000' },
  },
}))
