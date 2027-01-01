/**
 * What a computer or tablet that shows the picture has next to it. Nothing on a television. A strip of keys leaves the buttons of the
 * evening (start, settings, rematch) to the picture; a whole remote, made for fingers, brings them along. So nothing is offered twice.
 */
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { isVip } from '@/engine/net';
import { boss } from './lib';

export type Beside = 'strip' | 'panel' | null;
export const BesidePicture = createContext<Beside>(null);
export const useBeside = () => useContext(BesidePicture);
/** Whether this picture shows the host's keys itself. Next to a remote that runs the party they would be there twice. */
export const useDesk = () => { const beside = useBeside(); return boss.value && !(beside === 'panel' && isVip.value); };
