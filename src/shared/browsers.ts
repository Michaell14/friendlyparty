/**
 * The oldest browsers the game is made for, and what the build does about them. README.md tells the players the same.
 *
 *   phones       iOS 15.4 (every iPhone since the 6s), Chrome 100, and everything built on the same engine
 *   TV browsers  models of 2022, which stand still at Chromium 85 (Samsung) and 87 (LG)
 *
 * The build rewrites syntax by itself. What it cannot know is that a function or a CSS unit is missing, and that shows nowhere but on the old
 * device: one regular expression with a look-behind keeps a whole page from loading, one size in dvh can leave a screen zero pixels high.
 * So olderCss() gives newer CSS something to fall back to, and tooNew() stops the build at the rest. src/engine/older.ts is the part that
 * runs in the browser.
 */

/** Newer than the browsers above, and nothing stands in for them. A call that asks first (`x.foo?.()`) is fine. */
const NEWER = new Set(['groupBy', 'toSorted', 'toReversed', 'toSpliced', 'findLastIndex', 'withResolvers', 'fromAsync', 'isWellFormed', 'toWellFormed', 'isSubsetOf', 'isSupersetOf', 'isDisjointFrom', 'symmetricDifference',
  'replaceChildren', 'randomUUID', 'createConicGradient', 'showPopover', 'hidePopover', 'togglePopover', 'startViewTransition', 'checkVisibility', 'setHTMLUnsafe', 'throwIfAborted', 'scrollIntoViewIfNeeded']);
/** Fine behind a `typeof` in the same file. */
const ASK_FIRST = new Set(['OffscreenCanvas', 'requestIdleCallback', 'structuredClone', 'CompressionStream', 'DecompressionStream', 'scheduler', 'Iterator']);

function newRegExp(pattern: string, flags: string): string | undefined {
  if (/\(\?<[=!]/.test(pattern)) return `a regular expression with a look-behind, /${pattern}/ (iOS 16.4)`;
  if (/\(\?[ims]*-?[ims]+:/.test(pattern)) return `a regular expression with flags inside, /${pattern}/ (Chrome 125)`;
  if (/[dv]/.test(flags)) return `a regular expression with the flag ${flags}, /${pattern}/ (Chrome 90 for d, iOS 17 for v)`;
}

type Node = { type: string; [k: string]: any };
/** What in this finished script would stop an older browser, in words. Takes the tree that Vite's parseAst() returns. */
export function tooNew(program: unknown): string[] {
  const found = new Set<string>(), used = new Set<string>(), asked = new Set<string>();
  const walk = (n: Node | Node[] | null, parent?: Node) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { for (const x of n) walk(x, parent); return; }
    if (typeof n.type !== 'string') return;
    let bad: string | undefined;
    if (n.type === 'Literal' && n.regex) bad = newRegExp(n.regex.pattern, n.regex.flags);
    else if ((n.type === 'NewExpression' || n.type === 'CallExpression') && n.callee.name === 'RegExp') bad = newRegExp(String(n.arguments[0]?.value ?? n.arguments[0]?.quasis?.map((q: Node) => q.value.cooked).join('') ?? ''), String(n.arguments[1]?.value ?? ''));
    else if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.optional) {
      const name: string = n.callee.computed ? n.callee.property.value : n.callee.property.name;
      if (NEWER.has(name)) bad = `${name}()`;
      else if (n.callee.object.name === 'AbortSignal' && (name === 'any' || name === 'timeout')) bad = `AbortSignal.${name}()`;
    } else if (n.type === 'UnaryExpression' && n.operator === 'typeof' && n.argument.type === 'Identifier') asked.add(n.argument.name);
    else if ((n.type === 'NewExpression' || n.type === 'CallExpression') && ASK_FIRST.has(n.callee.name)) used.add(n.callee.name);
    if (bad) found.add(bad);
    for (const key in n) if (key !== 'type' && typeof n[key] === 'object') walk(n[key], n);
  };
  walk(program as Node);
  for (const name of used) if (!asked.has(name)) found.add(`${name} without asking whether there is one`);
  return [...found];
}

/** Newer values, how to ask for them, and what to write instead where nobody has written anything. */
const YOUNG: { value: RegExp; ask: string; older?: (v: string) => string }[] = [
  // iOS 16, Chrome 105. --cqw and --cqh come from src/engine/older.ts; without them the container is taken for as large as the window.
  { value: /\dcq(w|h|i|b)\b/, ask: '(width: 1cqw)', older: (v) => v.replace(/([\d.]+)cq([whib])\b/g, (_, n: string, side: string) => { const s = side === 'w' || side === 'i' ? 'w' : 'h'; return `calc(${n} * var(--cq${s}, 1v${s}))`; }) },
  // Chrome 108
  { value: /\d[dsl]v(w|h|min|max)\b/, ask: '(height: 1dvh)', older: (v) => v.replace(/(\d)[dsl]v(w|h|min|max)\b/g, '$1v$2') },
  // iOS 16.2, Chrome 111: only the author knows a good plain colour
  { value: /color-mix\(/, ask: '(color: color-mix(in srgb, red, red))' },
];

/**
 * For PostCSS. An older browser skips a declaration it cannot read and takes the one before, except when there is a var() in it: then it
 * notices too late and has nothing at all. So the newer one goes into an @supports block of its own. A fallback written by hand, one line
 * before the newer value, is used as it is.
 */
export function olderCss() {
  return {
    postcssPlugin: 'fp-older-css',
    Once(root: any, { AtRule }: any) {
      const inside = (node: any, name: RegExp) => { for (let p = node.parent; p; p = p.parent) if (p.type === 'atrule' && name.test(p.name)) return true; return false; };
      // `.rm` is the only container that changes whole layouts, see src/phone/remote.css.
      root.walkAtRules('container', (at: any) => {
        const size = /^rm\s+(.*)$/.exec(at.params)?.[1];
        if (!size) return;
        const media = new AtRule({ name: 'media', params: size, source: at.source, nodes: at.nodes.map((n: any) => n.clone()) });
        at.after(new AtRule({ name: 'supports', params: 'not (container-type: size)', source: at.source, nodes: [media] }));
      });
      // Chrome 87. The minifier splits it up too, but not when there is a calc() in it.
      root.walkDecls('inset', (d: any) => {
        const [top, right = top, bottom = top, left = right] = d.value.match(/(?:[^\s()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))+/g);
        for (const [prop, value] of Object.entries({ top, right, bottom, left })) d.before({ prop, value, important: d.important, source: d.source });
        d.remove();
      });
      root.walkRules((rule: any) => {
        if (inside(rule, /keyframes$|^container$/)) return;
        // One selector a browser cannot read throws away the whole list.
        const young = rule.selectors.filter((s: string) => s.includes(':has('));
        if (young.length && young.length < rule.selectors.length) { rule.cloneBefore({ selectors: rule.selectors.filter((s: string) => !young.includes(s)) }); rule.selectors = young; }
        if (rule.parent.type === 'atrule' && rule.parent.name === 'supports' && YOUNG.some((y) => y.ask === rule.parent.params)) return;
        for (const y of YOUNG) {
          const list = rule.nodes.filter((d: any) => d.type === 'decl' && y.value.test(d.value));
          if (!list.length) continue;
          const block = new AtRule({ name: 'supports', params: y.ask, source: rule.source, nodes: [rule.clone({ nodes: list.map((d: any) => d.clone()) })] });
          for (const d of list) {
            if (rule.nodes.slice(0, rule.index(d)).some((e: any) => e.prop === d.prop)) d.remove();
            else if (y.older) d.value = y.older(d.value);
            else throw d.error('Older browsers need a plain value in the line before this one, see src/shared/browsers.ts.');
          }
          rule.after(block);
        }
      });
      root.walkDecls('translate', (d: any) => { if (!inside(d, /keyframes$/)) throw d.error('Chrome before 104 does not know `translate` and would leave this in the wrong place. Use transform or margins.'); });
      root.walkAtRules(/^(layer|scope)$/, (at: any) => { throw at.error(`Older browsers skip everything inside @${at.name}.`); });
    },
  };
}
