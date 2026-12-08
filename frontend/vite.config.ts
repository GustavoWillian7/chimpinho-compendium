/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * Gera `asset-list.json` com todos os arquivos de /assets do build: o service worker
 * guarda todos (inclusive telas ainda não abertas), para o app abrir inteiro sem internet.
 */
function assetList(): Plugin {
  return {
    name: 'asset-list',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((name) => name.startsWith('assets/'))
        .map((name) => `/${name}`)
        .sort();
      this.emitFile({ type: 'asset', fileName: 'asset-list.json', source: JSON.stringify(files) });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), assetList()],
  server: {
    port: 5173,
    // Mesma origem em dev: o cookie de sessão não cruza sites e não precisa de CORS.
    proxy: { '/api': 'http://localhost:3333' },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
