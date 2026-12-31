/** Shapes of the written content. Content modules are imported by game logic only (server side), never by client code. */

export interface TriviaQuestion {
  q: string;
  /** Exactly four; the first one is correct (the game shuffles). */
  a: [string, string, string, string];
  cat: 'science' | 'history' | 'geography' | 'nature' | 'food' | 'screen' | 'music' | 'sport' | 'words' | 'oddities';
  /** 1 easy, 2 medium, 3 hard */
  d: 1 | 2 | 3;
  /** Optional one-line extra shown with the answer. */
  fact?: string;
}
export interface Statement { s: string; t: boolean; /** shown at the reveal */ fact: string }
export interface Estimate { q: string; answer: number; unit: string; /** sensible input range */ min: number; max: number; fact?: string }
export interface Place { name: string; hint: string; country: string; lat: number; lon: number; d: 1 | 2 | 3 }
/** `text` contains exactly one "____". */
export interface Headline { text: string; truth: string; decoys: string[]; source: string }
export interface Quip { text: string; /** canned answers for bots and for people without ideas */ samples: string[] }
export interface DrawPrompt { text: string; decoys: string[] }
export interface DrawWord { word: string; also?: string[]; d: 1 | 2 | 3; /** simple strokes a bot can draw, flat x,y lists in 0..1000 space */ sketch?: number[][] }
export interface UndercoverPair { real: string; fake: string; kind: 'player' | 'number' | 'text' | 'choice'; options?: string[]; min?: number; max?: number; samplesReal?: string[]; samplesFake?: string[] }
export interface Superlative { text: string; award: string }
export interface Spectrum { left: string; right: string; /** example clues with their position 0..1, for bots */ samples: { clue: string; at: number }[] }
