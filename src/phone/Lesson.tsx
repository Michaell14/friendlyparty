/** The keys of the coming game, drawn like the ones that are about to appear under the thumbs. Fetched together with the controller. */
import { easy, teach } from '@/controller';
import { hasKeys } from '@/controller/core';
import { easyWords } from '@/controller/easy';
import { calm } from '@/engine/calm';
import { me, shell } from '@/engine/net';
import { demoAt, demoTimes } from '@/shared/intro';
import type { ControlHint } from '@/shared/types';
import { Taught } from '@/ui/Taught';
import { useMoments } from './parts';

export function Lesson({ controls, solo }: { controls: ControlHint[]; solo: boolean }) {
  const game = shell.value!.game!, m = me.value!, once = easy.value;
  const list = teach(controls, solo ? game.keys?.solo : game.keys?.crew, m.color)
    .map((t) => (once ? { ...t, label: easyWords(t.label), keys: t.keys.map((k) => ({ ...k, label: easyWords(k.label) })) } : t));
  const live = demoAt(useMoments(calm.value ? [] : demoTimes(list.length)), list.length);
  return <Taught list={list} caps={hasKeys()} live={live} dot={m.color} size={84} />;
}
