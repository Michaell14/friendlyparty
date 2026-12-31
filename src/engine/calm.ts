/**
 * "Calmer picture": on as soon as the party's switch or this device's own setting asks for it. The one reader for everything
 * that moves. Styles follow `data-calm` on the root element (base.css), scripts and canvases ask here.
 */
import { computed, effect, signal } from '@preact/signals';
import { shell } from './net';

const query = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');
const device = signal(!!query?.matches);
query?.addEventListener('change', (e) => { device.value = e.matches; });

export const calm = computed(() => device.value || !!shell.value?.settings.calm);
/** For code that runs on an event and must not follow every change. */
export const calmNow = () => calm.peek();

if (typeof document !== 'undefined') effect(() => { document.documentElement.toggleAttribute('data-calm', calm.value); });
