/** The line dropped in the middle of the party. A strip while it sorts itself out, one big button when it does not. */
import { useContext, useEffect, useState } from 'preact/hooks';
import { lineDead, status, tryAgain } from '@/engine/net';
import { Button } from '@/ui/Button';
import './arrive.css';
import { HasPicture } from './parts';
import { ADVICE, useWaited } from '@/ui/waited';

/** The big button. Says that it heard, because the first seconds after the press look just like the ones before. */
export function Again() {
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!busy) return; const id = setTimeout(() => setBusy(false), 4000); return () => clearTimeout(id); }, [busy]);
  return <Button wide size="l" color="yellow" sound="ui_confirm" aria-disabled={busy} onPress={() => { if (!busy) { setBusy(true); tryAgain(); } }}>{busy ? 'Trying…' : 'Try again'}</Button>;
}

export function Lost() {
  // A picture on the same screen already says that the signal is gone.
  const long = useWaited(10) > 0, quiet = useContext(HasPicture);
  if (status.value !== 'retrying' && !lineDead.value) return null;
  if (!long) return quiet ? null : <p class="rm-lost" role="alert"><i aria-hidden="true" />Lost the signal. Reconnecting…</p>;
  return (
    <div class="rm-paused rm-nosignal" role="alertdialog" aria-label="Still no signal">
      <div class="rm-card">
        <h2 class="display">Still no signal</h2>
        <p>Your seat is safe. {ADVICE}</p>
        <Again />
      </div>
    </div>
  );
}
