import type { State } from './logic';
import { BAR, barOf, chordAt, END, ROLES, STEP, stretchAt, timeOf, unpack, type Role } from './song';
import type { Voice } from './synth';

/** One thing that sounds. `who` is the player who has to keep it alive (index into players), -1 for the tape. */
export interface Tone { t: number; voice: Voice; band: 0 | 1 | 2; pitch: number[]; len: number; vol: number; who: number; /** the note on the chart it belongs to */ step: number }

/** Longest a note rings, in eighths. */
const HOLD: Record<Role, number> = { drums: 1, bass: 2, keys: 3, lead: 3 };

/** The whole evening, written out: what everybody plays, the hats and rolls in between, and what the tape adds for small bands. */
export function compile(s: State): Tone[] {
  const out: Tone[] = [], index = new Map(s.players.map((p, i) => [p.id, i]));
  const add = (step: number, voice: Voice, band: 0 | 1 | 2, vol: number, o: Partial<Tone> = {}) => out.push({ t: timeOf(step), voice, band, pitch: [0], len: STEP, vol, who: -1, step: -1, ...o });

  for (let e = 0; e < BAR; e += 2) add(BAR + e, 'stick', 2, e ? 0.8 : 1.1);
  for (let bar = 0; bar < END; bar++) {
    const st = stretchAt(bar), at = bar * BAR;
    if (!st) continue;
    for (const b of [0, 1] as const) {
      if (st.who !== 2 && st.who !== b) continue;
      const star = st.solo && s.solos.find((o) => o.at === st.at)!.id, loud = st.who === 2 ? 0.75 : 1;
      for (const role of ROLES) {
        const mate = s.bands[b]!.members.find((m) => m.role === role), who = mate ? index.get(mate.id)! : -1, vol = loud * (mate ? 1 : 0.4);
        if (star && mate?.id !== star) {
          // Under a solo: hats, a soft kick and the root.
          for (let e = 0; e < BAR; e++) { if (role === 'drums') { add(at + e, 'hat', b, e % 2 ? 0.45 : 0.7); if (e % 4 === 0) add(at + e, 'drums', b, 0.6); } else if (role === 'bass' && e % 2 === 0) add(at + e, 'bass', b, 0.5, { pitch: [chordAt(bar).bass], len: STEP * 1.6 }); }
          continue;
        }
        const notes = barOf(role, b, bar, !!star);
        notes.forEach((n, i) => {
          const gap = (notes[i + 1]?.s ?? at + BAR) - n.s, len = Math.min(gap, star ? 1.6 : HOLD[role]) * STEP * 0.94;
          add(n.s, role, b, vol * (star ? 1.15 : 1), { pitch: n.pitch, len, who, step: n.s });
          // The bass keeps pumping, a solo guitar trills.
          if (role === 'bass' && !star && gap > 1) for (let k = 1; k < Math.min(gap, 3); k++) add(n.s + k, 'bass', b, vol * 0.62, { pitch: n.pitch, len: STEP * 0.7, who });
          if (role === 'lead' && star) add(n.s + 0.5, 'lead', b, vol * 0.8, { pitch: [n.pitch[0]! + (n.l ? 3 : 2)], len: STEP * 0.4, who });
        });
        if (role === 'drums') for (let e = 0; e < BAR; e++) add(at + e, e === 7 && bar % 2 ? 'openhat' : 'hat', b, vol * (e % 2 ? 0.55 : 0.85), { who });
      }
    }
  }
  // The break: a pulse, a pedal note, and a roll that says "now".
  for (let e = 0; e < BAR * 2; e++) {
    const at = 18 * BAR + e, k = e / (BAR * 2);
    if (e % 2 === 0) add(at, 'drums', 2, 0.5 + k * 0.4);
    add(at, 'bass', 2, 0.3 + k * 0.5, { pitch: [40 + (e >= BAR ? 12 : 0)], len: STEP * 0.6 });
    if (e >= BAR) { add(at, 'roll', 2, 0.2 + k * 0.5); add(at + 0.5, 'roll', 2, 0.15 + k * 0.5); }
  }
  s.players.forEach((p, who) => {
    const band = s.bands[0]!.members.some((m) => m.id === p.id) ? 0 : 1;
    for (const c of s.charts[p.id]!) { const n = unpack(c); if (n.k === 1) add(n.s, 'clap', band, 0.62 / Math.sqrt(s.bands[band]!.members.length), { who, step: n.s }); }
  });
  // Last chord: whoever hits it lets it ring.
  const last = END * BAR, ring = { len: 2.3, step: last };
  s.bands.forEach(({ members }, b) => members.forEach((m) => {
    const o = { ...ring, who: index.get(m.id)! }, band = b as 0 | 1;
    if (m.role === 'drums') { add(last, 'drums', band, 1, o); add(last, 'openhat', band, 1.3, o); } else if (m.role === 'bass') add(last, 'bass', band, 0.9, { ...o, pitch: [33 + 12] });
    else add(last, m.role, band, 0.8, { ...o, pitch: m.role === 'keys' ? [57, 64, 69] : b ? [76] : [69] });
  }));
  return out.sort((a, b) => a.t - b.t);
}

/** Twelve bars of the equaliser, low to high: where a sound shows. */
export function bins(n: Tone): [number, number] {
  switch (n.voice) {
    case 'drums': return n.pitch[0] === 1 ? [6, 9] : n.pitch[0] === 0 ? [0, 1] : [2, 4];
    case 'roll': return [6, 9];
    case 'bass': return [1, 3];
    case 'keys': return [4, 6];
    case 'lead': { const k = 6 + Math.round(((n.pitch[0]! - 69) / 20) * 4); return [k - 1, k + 1]; }
    case 'hat': case 'openhat': return [10, 11];
    default: return [8, 10];
  }
}
