import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Cada arquivo sobe um PGlite (WASM) e faz hash de senha; em paralelo eles
    // disputam CPU e os beforeAll estouram o tempo (visto com 7 arquivos).
    fileParallelism: false,
  },
});
