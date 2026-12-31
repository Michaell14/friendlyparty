/** The pirates' mark: a television that died and came back as a skull. Cut out with kitchen scissors, no two sides alike. */
export const ACID = '#c6ff1a';
const BLACK = '#17122b';

export const Skull = ({ class: cls = '', talking }: { class?: string; talking?: boolean }) => (
  <svg class={`skull ${talking ? 'is-talking' : ''} ${cls}`} viewBox="0 0 600 640" aria-hidden="true">
    {/* rabbit ears, one of them bent */}
    <path d="M262 150L176 34M344 148L402 84 462 42" fill="none" stroke={ACID} stroke-width="21" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M150 24l22-17 24 9 5 25-18 19-28-4-12-17zM447 27l24-13 23 14-2 28-24 11-25-13z" fill={ACID} />
    {/* two bones, tied together by nobody */}
    <g fill={ACID} stroke={BLACK} stroke-width="12" stroke-linejoin="round">
      <path d="M70 414q-36-14-32 22-34 14-12 42 24 22 48-4L528 604q-4 36 30 32 28-10 18-40 34-10 14-40-22-24-50 4z" />
      <path d="M534 410q34-18 34 20 34 12 14 42-22 22-48-2L76 610q8 34-26 34-30-8-22-38-32-10-14-42 22-24 48 0z" />
    </g>
    {/* the head: a picture tube with cheekbones */}
    <path d="M118 176L140 146 196 132 300 126 418 131 468 148 487 184 497 270 490 372 470 414 418 430 192 434 134 420 112 384 104 272z" fill={ACID} stroke={BLACK} stroke-width="14" stroke-linejoin="round" />
    <g class="skull-jaw">
      <path d="M186 440L416 436 424 470 404 540 372 556 238 560 202 544 180 476z" fill={ACID} stroke={BLACK} stroke-width="14" stroke-linejoin="round" />
      <path d="M232 478l3 50M278 476l2 58M322 474l-1 58M366 474l-5 52" stroke={BLACK} stroke-width="13" stroke-linecap="round" />
    </g>
    <path d="M192 402l2 30M238 404v28M284 404v30M330 404l1 28M376 402l-1 30M416 398l-1 30" stroke={BLACK} stroke-width="13" stroke-linecap="round" />
    {/* one good eye, tuned to something */}
    <path d="M160 258l26-44 52-8 38 28 6 52-32 40-54 4-34-30z" fill={BLACK} />
    <g class="skull-eye"><circle cx="221" cy="268" r="27" fill="none" stroke={ACID} stroke-width="9" /><circle cx="221" cy="268" r="8" fill={ACID} /></g>
    {/* and one behind a patch */}
    <path d="M108 226L300 176 494 214 494 232 300 196 106 246z" fill={BLACK} />
    <path d="M322 206l122-4 10 62-34 58-58 4-36-54z" fill={BLACK} />
    <path d="M300 318l22 44-20 10-24-6z" fill={BLACK} />
    {/* paint that kept running */}
    <path d="M140 424v34q0 11 9 11t8-11v-32zM454 424v22q0 10 8 10t7-10v-28z" fill={ACID} />
  </svg>
);
