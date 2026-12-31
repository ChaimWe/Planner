import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { precompress } from './precompress';

const API = `http://localhost:${process.env.PORT ?? 4200}`;

export default defineConfig({
  plugins: [react(), precompress()],
  // One origin for the site and the API: the session cookie is never sent to another site.
  server: {
    port: 3200,
    strictPort: true,
    host: 'localhost',
    proxy: { '/api': API, '/socket.io': { target: API, ws: true } },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom', 'mobx', 'mobx-react'],
          antd: ['antd'],
          charts: ['recharts'],
        },
      },
    },
  },
});
