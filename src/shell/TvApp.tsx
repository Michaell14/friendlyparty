/** Everything the shared screen shows. Placeholder. */
import { shell } from '@/engine/net';
import { GameScreen } from '@/ui/GameScreen';
export default function TvApp() { const s = shell.value; return <div class="tv"><div class="tv-frame">{s?.phase === 'play' ? <GameScreen key={s.game!.run} /> : <p style="color:#fff">{s?.code} {s?.phase}</p>}</div></div>; }
