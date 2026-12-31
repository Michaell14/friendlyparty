/** The golden antenna: worth two points to whoever is quick. Wings, because it is not going to wait. */
const O = '#17122b';
const Wing = () => (
  <g class="ga-wing" stroke={O} stroke-width="7" stroke-linejoin="round">
    <path d="M0 0C14-34 52-58 104-54 96-42 92-38 84-34c8 2 12 2 20 0-8 12-16 18-28 20 5 4 9 5 16 5C78 10 52 24 30 22 14 20 2 12 0 0z" fill="#f6f7ff" />
    <path d="M22 4q26-22 56-28M30 12q20-8 40-10" fill="none" stroke="#b9bfe6" stroke-width="5" stroke-linecap="round" />
  </g>
);
export const GoldenAntenna = ({ class: cls = '' }: { class?: string }) => (
  <svg class={`ga ${cls}`} viewBox="0 0 300 220" aria-hidden="true">
    <g transform="translate(184 128)"><Wing /></g><g transform="translate(116 128) scale(-1 1)"><Wing /></g>
    <g stroke-linecap="round" stroke-linejoin="round">
      <path d="M144 132L104 30M156 132L198 24" stroke={O} stroke-width="24" /><path d="M144 132L104 30M156 132L198 24" stroke="#ffd60a" stroke-width="11" />
      <path d="M124 82l-9-23M177 78l9-23" stroke="#fff6b8" stroke-width="5" />
      <circle cx="103" cy="27" r="15" fill="#ffd60a" stroke={O} stroke-width="7" /><circle cx="199" cy="22" r="15" fill="#ffd60a" stroke={O} stroke-width="7" />
      <circle cx="99" cy="22" r="4" fill="#fff6b8" /><circle cx="195" cy="17" r="4" fill="#fff6b8" />
      <ellipse cx="150" cy="104" rx="33" ry="25" fill="none" stroke={O} stroke-width="21" /><ellipse cx="150" cy="104" rx="33" ry="25" fill="none" stroke="#ffd60a" stroke-width="8" />
      <path d="M96 186q0-54 54-54t54 54z" fill="#ffd60a" stroke={O} stroke-width="8" /><path d="M112 168q6-20 26-24" fill="none" stroke="#fff6b8" stroke-width="7" />
      <path d="M168 142q26 8 28 40h-20q2-26-8-40z" fill="#e89a00" />
      <rect x="84" y="182" width="132" height="24" rx="12" fill="#e89a00" stroke={O} stroke-width="8" />
      <path d="M150 150l5.500 11 12 2-8.500 8.500 2 12-11-5.500-11 5.500 2-12-8.500-8.500 12-2z" fill={O} />
    </g>
  </svg>
);
