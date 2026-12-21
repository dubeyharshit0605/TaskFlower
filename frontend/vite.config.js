import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3000,
    // Same-origin API calls in dev so the httpOnly session cookie just works
    proxy: { '/api': process.env.API_URL || 'http://localhost:8001' },
  },
});
