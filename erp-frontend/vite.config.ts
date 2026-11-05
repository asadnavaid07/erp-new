import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: 4178,
    strictPort: true,
    proxy: { '/api/crm': loadEnv(mode, '.', 'CRM_').CRM_PROXY_TARGET || 'http://127.0.0.1:8000' },
  },
}));
