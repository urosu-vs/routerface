import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Med razvojem Vite klice na /api preusmeri na FastAPI (port 8000).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8000' }
  }
});
