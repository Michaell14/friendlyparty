/**
 * The network's logo: the title bursting out of a television that shows the six bars.
 * Letter outlines come from Bagel Fat One (OFL), stored as paths so the logo never waits for a font
 * and can be reused as icon and share image (scripts/brand.mjs).
 */
import './logo.css';

/** advance width, outline (1000 units per em, y down, baseline at 0) */
const GLYPHS: Record<string, [number, string]> = {
  F: [593, 'M138 0Q89 0 60 -27Q32 -54 32 -106V-247Q32 -353 64 -408Q96 -463 145 -487L140 -506H123Q77 -506 50 -536Q24 -565 23 -616Q22 -666 50 -696Q77 -726 123 -726H473Q580 -726 580 -626Q580 -581 554 -554Q528 -527 473 -527H278Q241 -527 241 -484V-412Q288 -425 339 -442Q390 -459 437 -459Q487 -459 514 -434Q542 -410 542 -360Q542 -311 514 -286Q487 -262 437 -261Q390 -260 338 -276Q287 -293 240 -306L239 -106Q239 -54 212 -27Q184 0 138 0Z'],
  r: [482, 'M126 0Q79 0 53 -27Q27 -54 27 -95V-423Q27 -466 53 -494Q79 -523 126 -523Q173 -523 198 -494Q223 -466 223 -425V-404H242Q246 -457 282 -491Q318 -525 367 -525Q416 -525 444 -495Q473 -465 473 -415Q473 -368 446 -337Q419 -306 377 -306Q342 -306 318 -322Q295 -339 284 -361Q252 -365 238 -354Q223 -344 223 -313V-95Q223 -54 198 -27Q173 0 126 0Z'],
  i: [245, 'M23 -639Q23 -682 50 -708Q76 -735 123 -735Q173 -735 198 -709Q222 -683 222 -640Q222 -598 198 -572Q173 -547 123 -547Q74 -547 48 -572Q23 -598 23 -639ZM123 0Q76 0 53 -26Q30 -52 30 -91V-433Q30 -476 53 -501Q76 -526 123 -526Q170 -526 194 -501Q217 -476 217 -435V-91Q217 -52 192 -26Q168 0 123 0Z'],
  e: [526, 'M23 -260Q23 -339 54 -399Q86 -459 144 -493Q203 -527 284 -527Q347 -527 398 -504Q448 -481 477 -442Q506 -404 506 -358Q506 -310 478 -290Q450 -270 395 -270H185Q185 -244 206 -227Q226 -210 275 -210Q300 -210 322 -215Q343 -220 366 -224Q388 -229 416 -229Q456 -229 482 -200Q508 -172 508 -122Q508 -63 448 -30Q387 3 289 3Q220 3 160 -24Q99 -51 61 -110Q23 -168 23 -260ZM347 -303Q362 -303 357 -317Q353 -331 333 -346Q313 -361 275 -361Q231 -361 210 -342Q188 -323 188 -303Z'],
  n: [547, 'M124 0Q80 0 54 -26Q27 -53 27 -92V-423Q27 -465 52 -494Q77 -523 124 -523Q170 -523 194 -494Q218 -465 218 -421V-371H236Q236 -428 256 -461Q277 -494 309 -508Q341 -523 373 -523Q450 -523 486 -468Q522 -412 522 -310V-92Q522 -53 496 -26Q470 0 426 0Q381 0 354 -26Q328 -53 328 -92V-269Q328 -305 314 -325Q301 -345 275 -345Q245 -345 232 -323Q218 -301 218 -267V-92Q218 -53 193 -26Q168 0 124 0Z'],
  d: [581, 'M205 0Q23 0 23 -268Q23 -384 68 -454Q113 -523 203 -523Q252 -523 282 -503Q313 -483 330 -448Q348 -414 356 -369L359 -370V-673Q359 -714 384 -742Q408 -771 455 -771Q501 -771 524 -742Q546 -714 546 -671V-221Q546 -187 552 -158Q557 -130 560 -102Q563 -64 544 -36Q526 -9 479 -1Q418 9 388 -22Q359 -53 359 -114V-151H340Q340 -78 304 -39Q267 0 205 0ZM190 -277Q190 -246 209 -231Q228 -216 277 -216Q327 -216 346 -231Q365 -246 365 -277Q365 -309 346 -324Q328 -338 278 -338Q228 -338 209 -324Q190 -309 190 -277Z'],
  l: [236, 'M121 0Q72 0 48 -26Q23 -52 23 -91V-671Q23 -714 48 -742Q72 -771 121 -771Q165 -771 189 -742Q213 -714 213 -673V-91Q213 -52 189 -26Q165 0 121 0Z'],
  y: [554, 'M221 206Q154 206 112 184Q69 162 45 126Q25 95 22 61Q20 27 35 -2Q50 -32 80 -48Q111 -65 142 -62Q173 -58 199 -38Q225 -19 239 12Q254 45 270 60Q285 76 310 67Q334 59 328 23Q321 -13 301 -62H264Q221 -62 178 -93Q135 -124 106 -191L24 -381Q5 -426 20 -464Q36 -502 77 -519Q115 -536 152 -521Q189 -506 210 -457L286 -280Q305 -237 328 -218Q350 -199 375 -212Q397 -224 399 -246Q401 -267 378 -298Q368 -312 354 -329Q341 -346 330 -368Q320 -391 320 -419Q320 -466 352 -496Q384 -527 436 -527Q483 -527 512 -497Q540 -467 540 -419Q540 -385 532 -344Q524 -303 514 -268L442 -5Q426 54 400 102Q374 150 331 178Q288 206 221 206Z'],
  P: [629, 'M239 -231V-106Q239 -54 212 -27Q184 0 139 0H138Q89 0 60 -27Q32 -54 32 -106V-247Q32 -353 64 -408Q96 -463 145 -487L140 -506H123Q77 -506 50 -536Q24 -565 23 -616Q22 -666 50 -697Q77 -728 123 -728H386Q487 -728 550 -668Q614 -607 614 -477Q614 -383 581 -329Q548 -275 494 -253Q440 -231 377 -231ZM226 -424Q226 -402 234 -395Q243 -388 265 -388H358Q400 -388 419 -408Q438 -427 438 -463Q438 -499 419 -518Q400 -537 358 -537H265Q243 -537 234 -531Q226 -525 226 -502Z'],
  a: [551, 'M175 0Q101 0 60 -40Q18 -80 18 -152Q18 -224 66 -256Q114 -289 189 -289Q233 -289 269 -283Q305 -277 334 -266H337V-281Q337 -304 320 -318Q303 -331 277 -330Q252 -330 234 -327Q217 -324 191 -317Q143 -305 108 -319Q73 -333 60 -374Q48 -417 66 -446Q83 -475 119 -491Q150 -506 188 -516Q227 -526 272 -526Q403 -526 464 -462Q526 -399 526 -250V-95Q526 -54 501 -27Q476 0 432 0Q384 0 360 -27Q337 -54 337 -93V-116H317Q317 -90 308 -63Q298 -36 268 -18Q239 0 175 0ZM185 -219Q185 -202 198 -195Q210 -188 252 -188Q290 -188 305 -195Q320 -202 320 -219Q320 -235 305 -242Q290 -248 252 -248Q210 -248 198 -242Q185 -235 185 -219Z'],
  t: [519, 'M317 3Q264 3 222 -21Q179 -45 155 -90Q131 -134 131 -194V-370L94 -365Q64 -361 41 -386Q18 -411 18 -449Q18 -487 41 -512Q64 -536 94 -532L131 -527L130 -595Q129 -635 153 -658Q177 -682 223 -682Q269 -682 294 -658Q319 -635 317 -595L315 -527L368 -534Q422 -542 450 -514Q478 -487 478 -449Q478 -411 450 -384Q423 -356 371 -363L315 -370V-221Q315 -208 324 -198Q333 -187 346 -191Q361 -195 378 -208Q394 -221 420 -221Q459 -221 480 -193Q501 -165 501 -124Q501 -92 478 -62Q456 -33 415 -15Q374 3 317 3Z'],
};
const BARS = ['#ffd60a', '#12d6df', '#35d07f', '#f53d9b', '#ff4438', '#3d5bff'];
const INK = '#17122b', PHOSPHOR = '#f6f7ff';
const W = 1300;

type Letter = { d: string; k: number; at: string };
/** Hand-set letters: [vertical nudge, tilt, size] each, so the line bounces without looking random. */
function word(text: string, scale: number, baseline: number, set: number[][], track: number): Letter[] {
  let x = 0;
  const out = [...text].map((ch, i) => {
    const [w, d] = GLYPHS[ch]!, [dy = 0, tilt = 0, size = 1] = set[i] ?? [], k = scale * size, at = [x, baseline + dy, tilt, w / 2] as const;
    x += (w + track) * k;
    return { d, k, at };
  });
  const left = (W - (x - track * scale)) / 2;
  return out.map(({ d, k, at: [lx, ly, tilt, mid] }) => ({ d, k, at: `translate(${(lx + left).toFixed(1)} ${ly}) scale(${k.toFixed(3)}) rotate(${tilt} ${mid} -300)` }));
}
const FRIENDLY = word('Friendly', 0.285, 392, [[14, -7], [4, -3], [0, -3], [-2, 1], [-2, -1], [-2, 3], [2, 3], [12, 6]], 0);
const PARTY = word('Party', 0.45, 784, [[0, -4, 1.02], [2, 3], [-2, -3], [-2, 4], [0, -3]], -20);

/** Rounded rectangle whose sides bulge like a picture tube. */
export function tube(x: number, y: number, w: number, h: number, r: number, b: number) {
  const X = x + w, Y = y + h, c = Math.round(r * 4) / 100;
  return `M${x + r} ${y}Q${x + w / 2} ${y - b} ${X - r} ${y}Q${X - c} ${y + c} ${X} ${y + r}Q${X + b} ${y + h / 2} ${X} ${Y - r}Q${X - c} ${Y - c} ${X - r} ${Y}Q${x + w / 2} ${Y + b} ${x + r} ${Y}Q${x + c} ${Y - c} ${x} ${Y - r}Q${x - b} ${y + h / 2} ${x} ${y + r}Q${x + c} ${y + c} ${x + r} ${y}Z`;
}
const SCREEN = tube(150, 262, 1000, 610, 100, 24);

const Line = ({ letters, from, dy = 0, outline }: { letters: Letter[]; from: number; dy?: number; outline?: number }) => (
  <g transform={dy ? `translate(0 ${dy})` : undefined}>
    {letters.map((l, i) => (
      <g key={i} class="logo-letter" style={{ animationDelay: `${from + i * 45}ms` }}>
        <path d={l.d} transform={l.at} {...(outline ? { fill: INK, stroke: INK, 'stroke-width': Math.round(outline / l.k), 'stroke-linejoin': 'round' } : { fill: PHOSPHOR })} />
      </g>
    ))}
  </g>
);

export function Logo({ class: cls = '', animate = false }: { class?: string; animate?: boolean }) {
  return (
    <svg class={`logo ${animate ? 'logo-in' : ''} ${cls}`} viewBox="46 26 1208 906" role="img" aria-label="Friendly Party">
      <defs><clipPath id="logo-screen"><path d={SCREEN} /></clipPath></defs>
      <g class="logo-ears">
        <path d="M630 240L480 66M670 240L800 82" stroke={INK} stroke-width="26" stroke-linecap="round" />
        <circle cx="480" cy="66" r="30" fill={BARS[4]} stroke={INK} stroke-width="16" />
        <circle cx="800" cy="82" r="30" fill={BARS[1]} stroke={INK} stroke-width="16" />
      </g>
      <g class="logo-set">
        <path d={SCREEN} transform="translate(0 26)" fill={INK} stroke={INK} stroke-width="88" />
        <path d={SCREEN} fill={INK} stroke={INK} stroke-width="88" />
        <path d={SCREEN} fill={INK} stroke={BARS[0]} stroke-width="56" />
        <g clip-path="url(#logo-screen)">{BARS.map((c, i) => <rect key={c} x={120 + i * 176.6} y="230" width="178" height="680" fill={c} />)}</g>
        <path d={SCREEN} fill="none" stroke={INK} stroke-width="18" />
      </g>
      <Line letters={FRIENDLY} from={180} dy={14} outline={58} />
      <Line letters={FRIENDLY} from={180} outline={58} />
      <Line letters={FRIENDLY} from={180} />
      <Line letters={PARTY} from={420} dy={22} outline={70} />
      <Line letters={PARTY} from={420} outline={70} />
      <Line letters={PARTY} from={420} />
    </svg>
  );
}

/** The small sign: a television smiling through the six bars. Also the app icon. */
export const LogoMark = ({ class: cls = '' }: { class?: string }) => (
  <svg class={cls} viewBox="0 0 100 100" aria-hidden="true">
    <path d="M44 28L30 8M56 28L70 10" stroke={INK} stroke-width="6" stroke-linecap="round" />
    <circle cx="30" cy="9" r="6" fill={BARS[4]} stroke={INK} stroke-width="4" /><circle cx="70" cy="11" r="6" fill={BARS[1]} stroke={INK} stroke-width="4" />
    <path d={tube(10, 28, 80, 60, 14, 3)} fill={BARS[0]} stroke={INK} stroke-width="7" />
    <clipPath id="mark-screen"><path d={tube(18, 36, 64, 44, 10, 2)} /></clipPath>
    <g clip-path="url(#mark-screen)">{BARS.map((c, i) => <rect key={c} x={16 + i * 11.4} y="30" width="12" height="56" fill={c} />)}</g>
    <path d={tube(18, 36, 64, 44, 10, 2)} fill="none" stroke={INK} stroke-width="5" />
    <path d="M38 48v7M62 48v7M35 63q15 13 30 0" stroke={INK} stroke-width="7" stroke-linecap="round" fill="none" />
  </svg>
);
