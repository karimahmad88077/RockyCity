import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // WSL2: bind ke semua interface supaya browser Windows
    // bisa membuka http://localhost:5173
    host: true,
    port: 5173,
    strictPort: true,
    watch: {
      usePolling: true,
      interval: 300
    }
  },
  preview: {
    host: true,
    port: 4173,
    strictPort: true
  }
});
