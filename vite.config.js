import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        home: resolve(import.meta.dirname, 'index.html'),
        whatsapp: resolve(import.meta.dirname, 'whatsapp/index.html'),
        telegram: resolve(import.meta.dirname, 'telegram/index.html'),
      },
    },
  },
  worker: { format: 'es' },
  test: { environment: 'node' },
});
