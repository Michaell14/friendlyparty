import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, brotliCompressSync, constants, gzip } from 'node:zlib';
import preact from '@preact/preset-vite';
import { defineConfig, parseAst, type Plugin } from 'vite';
// @ts-ignore Vite wants the extension here, TypeScript does not.
import { BUDGET } from './src/shared/budgets.ts';
// @ts-ignore
import { olderCss, tooNew } from './src/shared/browsers.ts';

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
const HOUSE_FONTS = /(bagel|gabarito)-core-[^/]*\.woff2$/;

/** The three ways in: the address says which one it is. */
const PAGES = { phone: '/src/phone/PhoneApp.tsx', tv: '/src/shell/TvApp.tsx', home: '/src/shell/Home.tsx' };
type Bundle = Record<string, { type: string; fileName: string; [k: string]: any }>;
/** Everything that has to be there before this module can run: its script, whatever that imports, and the styles of both. The entry always is. */
function firstLoad(bundle: Bundle, module: string): Set<string> {
  const files = new Set<string>();
  const add = (name: string) => {
    const c = bundle[name];
    if (files.has(name) || c?.type !== 'chunk') return;
    files.add(name);
    for (const css of c.viteMetadata?.importedCss ?? []) files.add(css);
    c.imports.forEach(add);
  };
  for (const c of Object.values(bundle)) if (c.type === 'chunk' && (c.isEntry || c.moduleIds.some((id: string) => id.endsWith(module)))) add(c.fileName);
  return files;
}

/**
 * Asks for the fonts, and for the files of the page this address opens, before the first script has run. Otherwise a phone only learns what
 * it needs from that script, which costs it one more trip to the server.
 */
function preloadFirst(): Plugin {
  return {
    name: 'fp:preload', apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html, ctx) => {
        const bundle = (ctx.bundle ?? {}) as Bundle;
        const fonts = Object.keys(bundle).filter((f) => HOUSE_FONTS.test(f)).map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${f}`, crossorigin: '' }, injectTo: 'head' as const }));
        // The cast walks in right after a phone's first screen, see Portrait.tsx.
        const cast = firstLoad(bundle, '/src/characters/paint.ts');
        const lists = JSON.stringify(Object.values(PAGES).map((page) => [...new Set([...firstLoad(bundle, page), ...cast])].filter((f) => !html.includes(f)).map((f) => f.replace(/^assets\//, ''))));
        const ask = `for(const f of ${lists}[/^\\/tv\\b/i.test(location.pathname)?1:/^\\/[a-z]{4}\\/?$/i.test(location.pathname)?0:2]){const l=document.createElement('link'),s=/css$/.test(f);l.rel=s?'preload':'modulepreload';if(s)l.as='style';l.crossOrigin='';if(/^paint/.test(f))l.fetchPriority='low';l.href='/assets/'+f;document.head.append(l)}`;
        return [...fonts, { tag: 'script', children: ask, injectTo: 'head' as const }];
      },
    },
  };
}

/** Prints what every way in downloads before it can show anything, and stops the build when one has grown too heavy. */
function firstLoadBudget(): Plugin {
  return {
    name: 'fp:first-load', apply: 'build', enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, all) {
        const bundle = all as Bundle, fonts = Object.keys(bundle).filter((f) => HOUSE_FONTS.test(f));
        const size = (name: string) => {
          const f = bundle[name];
          if (!f) return 0;
          const data = Buffer.from(f.type === 'chunk' ? f.code : f.source);
          return (/\.woff2$/.test(name) ? data.length : brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length) / 1024;
        };
        const over = [];
        for (const [who, page, limit] of [['phone', PAGES.phone, BUDGET.phoneFirstLoadKb], ['TV', PAGES.tv, BUDGET.tvFirstLoadKb], ['front page', PAGES.home, BUDGET.homeFirstLoadKb]] as const) {
          const list = [...fonts, ...firstLoad(bundle, page)].map((f) => [f.replace(/^assets\//, '').replace(/-[\w-]{8}\./, '.'), size(f)] as const).sort((a, b) => b[1] - a[1]);
          const total = list.reduce((n, [, kb]) => n + kb, 0);
          const line = `first load, ${who}: ${total.toFixed(0)} KB of ${limit} KB (${list.slice(0, 8).map(([f, kb]) => `${f} ${kb.toFixed(0)}`).join(', ')}${list.length > 8 ? ', …' : ''})`;
          if (total > limit) over.push(line); else console.log(line);
        }
        if (!over.length) return;
        const text = `${over.join('\n')}\nToo much to download before anything shows. Load something later with import(), see src/phone/Show.tsx for an example; the limits are in src/shared/budgets.ts. FP_LOOSE_BUDGET=1 builds anyway.`;
        if (process.env.FP_LOOSE_BUDGET) this.warn(text); else this.error(text);
      },
    },
  };
}

/** Stops the build at code that the oldest browsers we support cannot run. They are named in src/shared/browsers.ts. */
function oldestBrowsers(): Plugin {
  return {
    name: 'fp:oldest-browsers', apply: 'build', enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const bad = Object.values(bundle as Bundle).flatMap((f) => (f.type === 'chunk' ? tooNew(parseAst(f.code)).map((what) => `${f.fileName}: ${what}`) : []));
        if (bad.length) this.error(`Too new for the oldest browsers we support, see src/shared/browsers.ts:\n${bad.join('\n')}`);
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
  plugins: [preact(), ...(isSsrBuild ? [] : [preloadFirst(), firstLoadBudget(), oldestBrowsers(), precompress()])],
  resolve: { alias: { '@': at('./src') } },
  css: { postcss: { plugins: [olderCss()] } },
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
