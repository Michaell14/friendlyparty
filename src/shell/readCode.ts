/** Cathy reads the code aloud, once, when the lobby opens: for whoever is still in the kitchen, and because codes get shouted across rooms anyway. */
import { useEffect, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { needsTap } from './device';
import './readcode.css';

/** After her welcome, and before she starts to fill the silence. */
const AFTER_MS = 4200, GAP_MS = 130;
const KEY = 'fp:said';
const said = (code: string) => { try { return sessionStorage.getItem(KEY) === code; } catch { return true; } };

/** `calling`: people are still missing, and this is the screen that speaks. Returns the letter being read, -1 for none. */
export function useReadCode(code: string, calling: boolean): number {
  const [at, setAt] = useState(-1), locked = needsTap.value;
  useEffect(() => {
    if (!calling || locked || said(code)) return;
    let off = false;
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const id = setTimeout(async () => {
      const t = performance.now();
      await audio.say('code_1');
      // Muted, or the recording did not come: nothing was said, so nothing was read.
      if (off || performance.now() - t < 300) return;
      try { sessionStorage.setItem(KEY, code); } catch { /* private mode */ }
      for (let i = 0; i < code.length && !off; i++) { setAt(i); await audio.say(`letter_${code[i]!.toLowerCase()}`); if (!off) await pause(GAP_MS); }
      if (!off) setAt(-1);
    }, AFTER_MS);
    // Somebody is in: from here on the greetings matter more.
    return () => { off = true; clearTimeout(id); setAt(-1); };
  }, [code, calling, locked]);
  return at;
}
