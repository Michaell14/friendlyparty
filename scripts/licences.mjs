#!/usr/bin/env node
/**
 * node scripts/licences.mjs: writes public/licences.txt, the notices that the fonts and libraries ask everybody to pass on with the game.
 * Run it again after adding or updating a dependency that players download or the server contains. Overview for people: CREDITS.md.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const OUT = 'public/licences.txt', LINE = '='.repeat(78);
const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
// Only scripts/build-map.mjs needs this one. And a part of @preact/signals that is a package of its own:
const names = [...Object.keys(dependencies).filter((n) => n !== 'topojson-client'), '@preact/signals-core'].sort();
const MIT = readFileSync('node_modules/preact/LICENSE', 'utf8').split('\n').slice(4).join('\n').trim();
/** Ships without a licence file; this is the head of its source. */
const WITHOUT_FILE = { 'qrcode-generator': `The MIT License (MIT)\n\nCopyright (c) 2009 Kazuhiko Arase\n\n${MIT}` };

const texts = new Map();
const add = (name, text) => { const t = text.replace(/\r/g, '').trim(); texts.set(t, [...(texts.get(t) ?? []), name]); };
for (const name of names) {
  const dir = `node_modules/${name}`, { license } = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
  const file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f)), text = file ? readFileSync(`${dir}/${file}`, 'utf8') : WITHOUT_FILE[name];
  if (!text) throw new Error(`${name} has no licence file. Look it up and add it to WITHOUT_FILE.`);
  add(`${name} (${license})`, text);
}
add('FluidR3 GM and MuseScore General, the instruments in the music and in some effects (MIT)', `Copyright (c) 2000-2002, 2008 Frank Wen
Mono version copyright (c) 2014-2017 Michael Cowgill
Temple Blocks copyright (c) 2002 Ethan Winer, Drumline Cymbals copyright (c) 2016 Michael Schorsch
Adaptation for MuseScore General copyright (c) 2018-2021 S. Christian Collins\n\n${MIT}`);

writeFileSync(OUT, `Friendly Party contains work by other people. Thank you! These are their notices.\n\n${[...texts].map(([text, who]) => `${LINE}\n${who.join('\n')}\n${LINE}\n\n${text}\n`).join('\n')}`);
console.log(`${OUT}: ${names.length + 1} entries, ${Math.round(readFileSync(OUT).length / 1024)} KB`);
