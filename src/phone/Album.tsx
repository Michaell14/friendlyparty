/** Tonight's photos on the phone: swipe through them, keep the ones you like. Fetched one by one, only what is looked at. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { calmNow } from '@/engine/calm';
import { photos, shell, ui } from '@/engine/net';
import { splitCaption, TAPE } from '@/shell/albumPrint';
import { Button } from '@/ui/Button';
import { Icon } from './icons';
import { IconKey, Sheet } from './parts';
import { drawPrint, shareCard } from './share';
import './album.css';

/** Phones and tablets have a share sheet with "save image" in it; everything else downloads. */
const canShare = () => { try { return !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }); } catch { return false; } };

export function Album() {
  const list = (shell.value?.finale?.album ?? []).map((caption, i) => ({ caption, i })).filter((p): p is { caption: string; i: number } => p.caption !== null);
  const [at, setAt] = useState(0), [state, setState] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle');
  const strip = useRef<HTMLOListElement>(null), have = photos.value;
  const here = Math.min(at, list.length - 1), photo = list[here], data = photo && have[photo.i];

  // This one first, then its neighbours. Asked again if the answer got lost on the way.
  const wanted = [here, here + 1, here - 1].map((n) => list[n]?.i).find((i) => i !== undefined && !have[i]);
  const [ask, again] = useState(0);
  useEffect(() => {
    if (wanted === undefined) return;
    const go = setTimeout(() => ui({ a: 'photo', i: wanted }), 150), retry = setTimeout(() => again((n) => n + 1), 4000);
    return () => { clearTimeout(go); clearTimeout(retry); };
  }, [wanted, ask]);

  // Drawn ahead of the tap: browsers only open the share sheet straight from a touch.
  const card = useRef<{ key: number; file: Promise<File> } | null>(null);
  const draw = () => {
    if (card.current?.key !== photo!.i) { const file = drawPrint(data!, photo!.caption, TAPE[photo!.i % TAPE.length]!, photo!.i + 1); file.catch(() => {}); card.current = { key: photo!.i, file }; }
    return card.current!.file;
  };
  useEffect(() => { setState('idle'); if (!data) return; const id = setTimeout(draw, 350); return () => clearTimeout(id); }, [photo?.i, !!data]);

  if (!photo) return <Sheet title="Tonight’s album"><p class="rm-sheet-text">No photos any more. The show has moved on.</p></Sheet>;
  const turn = (n: number) => { const to = strip.current?.children[n] as HTMLElement | undefined; to?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calmNow() ? 'instant' : 'smooth' }); };
  const onScroll = () => { const s = strip.current!; const n = Math.round(s.scrollLeft / Math.max(1, s.clientWidth)); if (n !== at) setAt(n); };
  const keep = async () => {
    setState('busy');
    try { setState((await shareCard(await draw(), splitCaption(photo.caption)[1])) === 'saved' ? 'saved' : 'idle'); } catch { card.current = null; setState('error'); }
  };
  return (
    <Sheet title="Tonight’s album">
      <div class="al">
        <ol class="al-strip" ref={strip} onScroll={onScroll}>
          {list.map((p, n) => {
            const [game, text] = splitCaption(p.caption), d = have[p.i];
            return (
              <li key={p.i} class="al-page" aria-hidden={n !== here}>
                <figure class="al-print">
                  {d ? <img src={d} alt="" draggable={false} /> : <div class="al-wait">Developing</div>}
                  <figcaption><small>{game}</small><b>{text}</b></figcaption>
                  <i style={{ background: TAPE[p.i % TAPE.length] }} />
                </figure>
              </li>
            );
          })}
        </ol>
        <div class="al-foot">
          <div class="al-turn">
            <IconKey icon="left" label="Previous photo" disabled={here === 0} onPress={() => turn(here - 1)} />
            <p aria-live="polite"><span class="sr">Photo </span>{here + 1} of {list.length}</p>
            <IconKey icon="right" label="Next photo" disabled={here === list.length - 1} onPress={() => turn(here + 1)} />
          </div>
          <Button wide size="m" color="yellow" disabled={!data || state === 'busy'} onPress={() => void keep()}><Icon name="share" />{canShare() ? 'Save or share' : 'Save this one'}</Button>
          <p class="al-note" role="status">{state === 'saved' ? 'Saved to your downloads.' : state === 'error' ? 'That did not work. Try once more.' : 'Photos stay in this party and are gone after the finale. Save the ones you like.'}</p>
        </div>
      </div>
    </Sheet>
  );
}
