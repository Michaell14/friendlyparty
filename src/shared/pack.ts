/**
 * Delta snapshots: each top-level key of the state is serialised separately and only sent when its text changed.
 * Numbers are rounded to 3 decimals – invisible on screen and roughly half the bytes.
 */
// Keys can be anything a game counts by, player-written words included, so they need real quoting. They repeat, so once is enough.
const quotedKeys = new Map<string, string>();
function quoted(k: string): string {
  let q = quotedKeys.get(k);
  if (q === undefined) {
    if (quotedKeys.size > 5000) quotedKeys.clear();
    quotedKeys.set(k, q = JSON.stringify(k) + ':');
  }
  return q;
}

/** ".001" … ".999" without trailing zeros. Numbers are most of a snapshot, and gluing two short strings beats formatting a double. */
const FRACTIONS = Array.from({ length: 1000 }, (_, i) => (i ? '.' + String(i).padStart(3, '0').replace(/0+$/, '') : ''));

function packNumber(v: number, coarse: boolean): string {
  let r = Math.round(v * 1000);
  let a = r < 0 ? -r : r;
  if (!(a < 2e9)) return Number.isFinite(v) ? String(Number.isFinite(r) ? r / 1000 : v) : 'null';
  if (coarse && a >= 20_000) {
    r = a >= 200_000 ? Math.round(v * 10) * 100 : Math.round(v * 100) * 10;
    a = r < 0 ? -r : r;
  }
  const whole = (a / 1000) | 0, text = whole + FRACTIONS[a - whole * 1000]!;
  return r < 0 ? '-' + text : text;
}

/**
 * `coarse`: for 2D games. Their coordinates are pixels of a 1920x1080 stage, where two decimals from 20 and one from 200
 * are still far below what anyone can see, and digits are most of what is left after compression.
 */
export function packValue(v: any, coarse = false): string {
  switch (typeof v) {
    case 'number': return packNumber(v, coarse);
    case 'string': return JSON.stringify(v);
    case 'boolean': return v ? 'true' : 'false';
    case 'object': {
      if (v === null) return 'null';
      if (Array.isArray(v)) {
        let s = '[';
        for (let i = 0; i < v.length; i++) s += (i ? ',' : '') + packValue(v[i], coarse);
        return s + ']';
      }
      let s = '{', first = true;
      for (const k in v) {
        const x = v[k];
        if (x === undefined || typeof x === 'function') continue;
        s += (first ? '' : ',') + quoted(k) + packValue(x, coarse);
        first = false;
      }
      return s + '}';
    }
    default: return 'null';
  }
}

export class DeltaEncoder {
  private last = new Map<string, string>();
  constructor(private readonly coarse = false) {}

  /** JSON object text with the keys that changed since the previous call ("{}" when nothing did). */
  encode(state: Record<string, any>): string {
    let s = '{', first = true, known = 0;
    const put = (k: string, text: string) => {
      if (this.last.get(k) === text) return;
      this.last.set(k, text);
      s += (first ? '' : ',') + quoted(k) + text;
      first = false;
    };
    for (const k in state) {
      const v = state[k];
      if (v === undefined) continue;
      put(k, packValue(v, this.coarse));
      known++;
    }
    // A key the game deleted or set to undefined has to disappear on the screens too.
    if (known < this.last.size) for (const k of this.last.keys()) if (state[k] === undefined) put(k, 'null');
    return s + '}';
  }

  /** Everything known so far, for screens that connect in the middle of a game. */
  full(): string {
    let s = '{', first = true;
    for (const [k, text] of this.last) { s += (first ? '' : ',') + quoted(k) + text; first = false; }
    return s + '}';
  }
}
