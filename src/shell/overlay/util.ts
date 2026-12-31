import { Signal, type ReadonlySignal } from '@preact/signals';

const query = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');
/** The viewer asked for less motion. CSS animations are switched off in base.css; scripted ones have to ask. */
export const calmNow = () => query?.matches ?? false;

export const isSignal = <T>(v: ReadonlySignal<T> | T): v is ReadonlySignal<T> => v instanceof Signal;
