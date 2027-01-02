/** Who may run the party. Apart from lib.ts because phones need this and nothing else from the big screen, and from season.ts because that also works without a page. */
import { computed } from '@preact/signals';
import { isVip, shell } from '@/engine/net';
import { route } from '@/route';

/** Whether this device runs the party. One person does, the host; a shared screen only stands in while there is none (the server checks too). */
export const boss = computed(() => isVip.value || (route.value.page === 'tv' && !!shell.value?.unhosted));
