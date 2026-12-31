import { ui } from '@/engine/net';
import type { ShellState } from '@/shared/protocol';
import { Button } from '@/ui/Button';
import { joinHost, joinUrl } from '../device';
import { boss } from '../lib';
import { Icon } from './icons';
import { Qr } from './Qr';
import './paused.css';

/** Kept outside so it runs once, not on every update of the party. */
const focus = (el: HTMLButtonElement | null) => el?.focus();

export function Paused({ s }: { s: ShellState }) {
  const p = s.paused!;
  const who = p.by || 'the show';
  return (
    <div class="veil paused" role="alertdialog" aria-modal="true" aria-labelledby="paused-t">
      <div class="paused-card">
        <div class="paused-text">
        <Icon name="pause" class="paused-ic" />
        <h2 id="paused-t" class="display">{p.reason === 'noscreen' ? 'Nobody can see the show' : 'Paused'}</h2>
        <p>{p.reason === 'noscreen' ? 'The show waits until a big screen is back.' : `${who === 'the TV' ? 'Somebody at the TV' : who} needed a moment. Nothing is lost.`}</p>
        {boss.value && p.reason === 'vip' && <Button size="l" color="green" sound="ui_confirm" onPress={() => ui({ a: 'resume' })} ref={focus}><Icon name="play" />Carry on</Button>}
        </div>
        {/* The best moment for somebody at the door. */}
        <div class="paused-join"><Qr text={joinUrl(s.code)} /><p><span>{joinHost.value}</span><b class="display">{s.code}</b></p></div>
      </div>
    </div>
  );
}
