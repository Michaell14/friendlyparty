/** Connection trouble, told as television trouble. */
import { useEffect } from 'preact/hooks';
import { createParty, lineDead, netError, type NetStatus } from '@/engine/net';
import { navigate, remember, route } from '@/route';
import type { ShellState } from '@/shared/protocol';
import { Bars } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { LogoMark } from './Logo';

function startNew() { history.replaceState(null, '', '/tv'); createParty(); }

export function Signal({ s, status }: { s: ShellState | null; status: NetStatus }) {
  const err = netError.value, ended = err?.code === 'closed' || err?.code === 'no-room';
  useEffect(() => { if (ended) remember(''); }, [ended]); // no way back from the front page to a party that is over
  if (status === 'failed' || ended) {
    // 'full': no room for another party right now, or too many screens on this one.
    const gone = err?.code === 'no-room', full = err?.code === 'full';
    return (
      <div class="veil offair" role="alert">
        <Bars class="offair-bars" />
        <div class="offair-card">
          <LogoMark class="offair-mark" />
          <h1 class="display">{gone ? 'Nothing on this channel' : full ? 'Full house' : 'We are off the air'}</h1>
          <p>{gone ? 'There is no party with this code. It may have ended, or the address has a typo.' : err?.text ?? 'This party has ended.'}</p>
          <p class="offair-keys">
            {route.value.page === 'tv' && <Button size="l" sound="ui_confirm" onPress={full ? () => location.reload() : startNew}>{full ? 'Try again' : 'Start a new party'}</Button>}
            <Button size="l" color="phosphor" onPress={() => navigate('/')}>Go to the front page</Button>
          </p>
        </div>
      </div>
    );
  }
  if (!s) return <div class="veil warmup" role="status"><LogoMark class="warmup-mark" /><p class="display">Warming up the tubes…</p></div>;
  if (status === 'retrying' || (status === 'online' && lineDead.value)) return <p class="lost" role="status"><i aria-hidden="true" />Lost the signal. Retuning, hang on…</p>;
  return null;
}
