import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // In development the frontend calls /api/* and Vite forwards it to the API.
    proxy: { '/api': { target: 'http://localhost:5000', changeOrigin: true } },
  },
});
