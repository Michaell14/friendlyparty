import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, brotliCompressSync, constants, gzip } from 'node:zlib';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';
// @ts-ignore Vite wants the extension here, TypeScript does not.
import { BUDGET } from './src/shared/budgets.ts';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const TEXT = new Set(['.js', '.css', '.html', '.svg', '.json', '.webmanifest', '.txt', '.ico', '.wasm']);
const brotli = (data: Buffer) => promisify(brotliCompress)(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: data.length } });

/** Writes a .br and a .gz next to every text file, once, at the best level: the server only ever has to send files. */
function precompress(): Plugin {
  let outDir = '';
  return {
    name: 'fp:precompress', apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    // Not closeBundle: that also runs after a failed build and would hide the real error behind its own.
    async writeBundle() {
      const files = (await readdir(outDir, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && TEXT.has(extname(f.name))).map((f) => join(f.parentPath, f.name));
      await Promise.all(files.map(async (file) => {
        if ((await stat(file)).size < 512) return; // smaller than the headers around it
        const raw = await readFile(file);
        for (const [ext, data] of [['.br', await brotli(raw)], ['.gz', await promisify(gzip)(raw, { level: 9 })]] as const) if (data.length < raw.length * 0.95) await writeFile(file + ext, data);
      }));
    },
  };
}

// The two faces every screen uses. Without a hint browsers find them only after the CSS has arrived and been applied.
const HOUSE_FONTS = /(bagel-fat-one-latin-400|gabarito-latin-wght)-normal-[^/]*\.woff2$/;

function preloadFonts(): Plugin {
  return {
    name: 'fp:preload-fonts', apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (_html, ctx) => Object.keys(ctx.bundle ?? {}).filter((f) => HOUSE_FONTS.test(f)).map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${f}`, crossorigin: '' }, injectTo: 'head' as const })),
    },
  };
}

/** Prints what a phone and a TV download before anything happens. FP_STRICT_BUDGET=1 (CI) makes going over an error. */
function firstLoadReport(): Plugin {
  return {
    name: 'fp:first-load', apply: 'build', enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const chunks = Object.values(bundle).filter((f) => f.type === 'chunk');
        const size = (name: string) => {
          const f = bundle[name];
          if (!f) return 0;
          const data = Buffer.from(f.type === 'chunk' ? f.code : f.source);
          return (/\.woff2$/.test(name) ? data.length : brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length) / 1024;
        };
        const report = (who: string, page: string, limit: number) => {
          const files = new Set(Object.keys(bundle).filter((f) => HOUSE_FONTS.test(f)));
          const add = (name: string) => {
            const c = bundle[name];
            if (files.has(name) || c?.type !== 'chunk') return;
            files.add(name);
            for (const css of (c as any).viteMetadata?.importedCss ?? []) files.add(css);
            c.imports.forEach(add);
          };
          for (const c of chunks) if (c.isEntry || c.facadeModuleId?.endsWith(page)) add(c.fileName);
          const list = [...files].map((f) => [f.replace(/^assets\//, '').replace(/-[\w-]{8}\./, '.'), size(f)] as const).sort((a, b) => b[1] - a[1]);
          const total = list.reduce((n, [, kb]) => n + kb, 0), over = total > limit;
          const line = `first load, ${who}: ${total.toFixed(0)} KB of ${limit} KB (${list.slice(0, 8).map(([f, kb]) => `${f} ${kb.toFixed(0)}`).join(', ')}${list.length > 8 ? ', …' : ''})`;
          if (over && process.env.FP_STRICT_BUDGET) this.error(line);
          if (over) this.warn(line); else console.log(line);
        };
        report('phone', '/src/phone/PhoneApp.tsx', BUDGET.phoneFirstLoadKb);
        report('TV', '/src/shell/TvApp.tsx', BUDGET.tvFirstLoadKb);
      },
    },
  };
}

/** `game-hot-spud-….js` instead of 67 files called `view-….js`. */
const chunkName = (dir: string) => (chunk: { facadeModuleId?: string | null; name: string }) => {
  const game = /\/src\/games\/([\w-]+)\/(?:view|logic)\.ts$/.exec(chunk.facadeModuleId ?? '');
  return `${dir}${game ? `game-${game[1]}` : '[name]'}-[hash].js`;
};

export default defineConfig(({ isSsrBuild, command }) => ({
  plugins: [preact(), ...(isSsrBuild ? [] : [preloadFonts(), firstLoadReport(), precompress()])],
  resolve: { alias: { '@': at('./src') } },
  build: isSsrBuild
    ? { target: 'node20', minify: false, copyPublicDir: false, reportCompressedSize: false, rollupOptions: { output: { chunkFileNames: chunkName('chunks/') } } }
    : {
        outDir: 'dist/client',
        target: 'es2021',
        chunkSizeWarningLimit: 900,
        reportCompressedSize: false,
        rollupOptions: {
          input: { main: at('./index.html') },
          output: {
            chunkFileNames: chunkName('assets/'),
            // Three.js changes only when it is updated; on its own it stays in the browser's cache across releases.
            codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] },
          },
        },
      },
  // The production server needs no node_modules at runtime: everything it uses is bundled.
  ssr: command === 'build' ? { noExternal: true } : {},
  server: { host: true, watch: process.env.FP_NO_WATCH ? null : undefined },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000, pool: 'forks' },
} as any));
