/** Numbers as people type them. The phone previews and the server reads with the same function, so both see the same number. */

/**
 * "1,500", "1.500", "1 500" and "1'500" are fifteen hundred; "1.5" and "1,5" are one and a half. Returns plain digits
 * ("-1500", "0.25"), or null if there is no digit at all.
 *
 * Spaces and apostrophes only ever group digits. Of two different marks the last one is the decimal point. A single
 * mark groups if exactly three digits follow and one to three stand before it ("12,345"), but not after a zero ("0.125").
 */
export function readNumber(raw: string): string | null {
  const minus = /^\s*[-\u2212]/.test(raw);
  const t = raw.replace(/[^\d.,]/g, '').replace(/([.,])[.,]+/g, '$1').replace(/[.,]$/, '');
  if (!/\d/.test(t)) return null;
  const marks = t.match(/[.,]/g) ?? [], last = marks[marks.length - 1], cut = last ? t.lastIndexOf(last) : t.length;
  const head = t.slice(0, cut), tail = t.slice(cut + 1);
  let point = false;
  // Two kinds: "1,234.5". The groups before the point have to be real ones, or it was a slip of the thumb.
  if (new Set(marks).size > 1) point = /^\d{1,3}([.,]\d{3})+$/.test(head) && new Set(head.match(/[.,]/g)).size === 1 && !head.includes(last!);
  else if (marks.length === 1) point = !(tail.length === 3 && /^[1-9]\d{0,2}$/.test(head));
  const whole = (point ? head : head + tail).replace(/[.,]/g, '').replace(/^0+(?=\d)/, '') || '0';
  const rest = point ? tail.replace(/0+$/, '') : '';
  return `${minus && /[1-9]/.test(whole + rest) ? '-' : ''}${whole}${rest ? `.${rest}` : ''}`;
}

/** For reading back: 1234567.5 as "1,234,567.5". */
export function showNumber(plain: string): string {
  const [whole = '', rest] = plain.split('.');
  return whole.replace(/\B(?=(\d{3})+$)/g, ',') + (rest ? `.${rest}` : '');
}
