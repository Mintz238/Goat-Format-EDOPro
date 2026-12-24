import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { REGIONS } from '../../src/journey/world.ts';

const src = new URL('../../src/', import.meta.url);

test('every land has an air (ui/Weather.tsx)', () => {
  const text = readFileSync(new URL('ui/Weather.tsx', src), 'utf8');
  for (const r of REGIONS) assert.match(text, new RegExp(`^  ${r.id}: \\{`, 'm'), r.id);
});

test('no short class of one stylesheet changes an element of another', () => {
  // `.lp` of the land picker once broke the LP bar of the map; a page that owns a short class has to be the only one to use it
  const dir = new URL('styles/', src);
  const sheets = readdirSync(dir).map((f) => ({ f, css: readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }));
  const selectors = (css: string) => [...css.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(',').map((s) => s.trim()));
  const known = new Set(['pill', 'jl', 'hp', 'up', 'cdp']); // shared on purpose (cdp: the card panel, given its place by the pages), or neutralised where it is used again
  for (const { f, css } of sheets)
    for (const s of selectors(css)) {
      const own = /^\.([a-z][a-z0-9]{0,4})$/.exec(s)?.[1];
      if (!own || known.has(own)) continue;
      for (const other of sheets)
        // polish.css is the last layer of the Battle City look: it restyles the parts of the other sheets on purpose
        if (other.f !== f && other.f !== 'polish.css') assert.ok(!selectors(other.css).some((x) => new RegExp(`\\S[ >]+[^ ]*\\.${own}(?![\\w-])`).test(x)), `.${own} of ${f} is also used in ${other.f}`);
    }
});
