/** Big words in the middle of the picture: calls during a game ("SUDDEN DEATH!") and the closing sting ("FINISH!"). */
import { useSignal, useSignalEffect, type ReadonlySignal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { luminance, textWidth } from '@/engine/draw2d';
import { Bars } from '@/ui/bits';
import { isSignal } from './util';

export interface BannerCall {
  text: string;
  sub?: string;
  color?: string;
  /** Seconds on screen. */
  sec?: number;
  /** Change it to show the same words again. */
  key?: number | string;
  /** 'finish' sweeps the six bars behind the words. Default: decided by the text. */
  kind?: 'call' | 'finish';
}

const FACE = 'Bagel Fat One', WIDE = 1560, OUT_MS = 170;
/** GameRunner closes a game with a 1.8 s banner, whatever words the game chose for it. */
const isFinish = (b: BannerCall) => b.kind === 'finish' || (b.kind === undefined && (b.sec === 1.8 || /^(FINISH|TIME.?S UP)/i.test(b.text)));

/** One line, or two of similar length when a single one would get too small. */
function setLines(text: string, max: number): { lines: string[]; size: number } {
  const fit = (lines: string[], cap: number) => Math.min(cap, (WIDE * 100) / Math.max(...lines.map((l) => textWidth(l, 100, FACE))));
  const one = fit([text], max), words = text.split(' ');
  if (one > 128 || words.length < 2) return { lines: [text], size: one };
  let best = [text], size = one;
  for (let i = 1; i < words.length; i++) { const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')], s = fit(pair, 168); if (s > size) { best = pair; size = s; } }
  return { lines: best, size };
}

function Words({ lines }: { lines: string[] }) {
  let n = 0;
  // Letters punch in one by one; long lines go word by word, or the last letter would arrive too late to read.
  return <>{lines.map((line) => <div key={line}>{(line.length > 16 ? line.split(/(?<= )/) : [...line]).map((s, i) => <i key={i} style={{ '--i': line.length > 16 ? n++ * 3 : n++ }}>{s}</i>)}</div>)}</>;
}

/** Shows each new value of the signal for its `sec`, then clears itself. */
export function Banner({ banner }: { banner: ReadonlySignal<BannerCall | null> | BannerCall | null }) {
  const local = useSignal<BannerCall | null>(null);
  const plain = isSignal<BannerCall | null>(banner) ? null : banner;
  useEffect(() => { local.value = plain; }, [plain]);
  const source = isSignal<BannerCall | null>(banner) ? banner : local;
  const [now, setNow] = useState<{ b: BannerCall; id: number; leaving: boolean } | null>(null);
  const count = useRef(0);

  useSignalEffect(() => {
    const b = source.value;
    if (!b?.text) { setNow(null); return; }
    const id = ++count.current, hold = Math.max(400, (b.sec ?? 1.4) * 1000);
    setNow({ b, id, leaving: false });
    const out = setTimeout(() => setNow((c) => (c?.id === id ? { ...c, leaving: true } : c)), hold - OUT_MS);
    const end = setTimeout(() => setNow((c) => (c?.id === id ? null : c)), hold);
    return () => { clearTimeout(out); clearTimeout(end); };
  });

  if (!now) return null;
  const { b } = now, finish = isFinish(b), fill = b.color ?? (finish ? '#f6f7ff' : '#ffd60a');
  const { lines, size } = setLines(b.text, finish ? 270 : 180);
  return (
    <div class="ov" key={now.id} role="status">
      <div class={`bn ${now.leaving ? 'is-leaving' : ''}`} style={{ '--fill': fill, '--edge': luminance(fill) < 0.09 ? '#f6f7ff' : '#17122b', '--size': size.toFixed(1) }}>
        {finish && <div class="bn-bars bars" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ '--i': i }} />)}</div>}
        <div class="bn-text">
          <div class="bn-back" aria-hidden="true"><Words lines={lines} /></div>
          <div class="bn-front"><Words lines={lines} /></div>
        </div>
        {b.sub && <p class="bn-sub">{b.sub}</p>}
      </div>
    </div>
  );
}
