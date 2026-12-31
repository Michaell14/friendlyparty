import { Signal, type ReadonlySignal } from '@preact/signals';

export { calmNow } from '@/engine/calm';

export const isSignal = <T>(v: ReadonlySignal<T> | T): v is ReadonlySignal<T> => v instanceof Signal;
