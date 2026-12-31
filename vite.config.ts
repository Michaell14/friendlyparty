import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ isSsrBuild, command }) => ({
  plugins: [preact()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: isSsrBuild
    ? { target: 'node20', minify: false, copyPublicDir: false }
    : {
        outDir: 'dist/client',
        target: 'es2021',
        chunkSizeWarningLimit: 900,
        rollupOptions: { input: { main: fileURLToPath(new URL('./index.html', import.meta.url)) } },
      },
  // The production server is one self-contained file: no node_modules needed at runtime.
  ssr: command === 'build' ? { noExternal: true } : {},
  server: { host: true, watch: process.env.FP_NO_WATCH ? null : undefined },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000, pool: 'forks' },
} as any));
