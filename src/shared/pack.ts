/**
 * Delta snapshots: each top-level key of the state is serialised separately and only sent when its text changed.
 * Numbers are rounded to 3 decimals – invisible on screen and roughly half the bytes.
 */
export function packValue(v: any): string {
  switch (typeof v) {
    case 'number': {
      if (!Number.isFinite(v)) return 'null';
      return String(Math.round(v * 1000) / 1000);
    }
    case 'string': return JSON.stringify(v);
    case 'boolean': return v ? 'true' : 'false';
    case 'object': {
      if (v === null) return 'null';
      if (Array.isArray(v)) {
        let s = '[';
        for (let i = 0; i < v.length; i++) s += (i ? ',' : '') + packValue(v[i]);
        return s + ']';
      }
      let s = '{', first = true;
      for (const k in v) {
        const x = v[k];
        if (x === undefined || typeof x === 'function') continue;
        s += (first ? '"' : ',"') + k + '":' + packValue(x);
        first = false;
      }
      return s + '}';
    }
    default: return 'null';
  }
}

export class DeltaEncoder {
  private last = new Map<string, string>();

  /** JSON object text with the keys that changed since the previous call ("{}" when nothing did). */
  encode(state: Record<string, any>): string {
    let s = '{', first = true;
    for (const k in state) {
      const v = state[k];
      if (v === undefined) continue;
      const text = packValue(v);
      if (this.last.get(k) === text) continue;
      this.last.set(k, text);
      s += (first ? '"' : ',"') + k + '":' + text;
      first = false;
    }
    return s + '}';
  }

  /** Everything known so far, for screens that connect in the middle of a game. */
  full(): string {
    let s = '{', first = true;
    for (const [k, text] of this.last) { s += (first ? '"' : ',"') + k + '":' + text; first = false; }
    return s + '}';
  }
}
