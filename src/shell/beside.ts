/**
 * What a computer or tablet that shows the picture has next to it. Nothing on a television. A strip of keys leaves the buttons of the
 * evening (start, settings, rematch) to the picture; a whole remote, made for fingers, brings them along. So nothing is offered twice.
 */
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

export type Beside = 'strip' | 'panel' | null;
export const BesidePicture = createContext<Beside>(null);
export const useBeside = () => useContext(BesidePicture);
