import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { HUES, ICON_AUTHORS } from '../../src/ui/iconData.ts';

// Every sign the lobby writes is a picture of ours (tools/make_icons.py): nothing may fall through to the emoji of the system.
const at = (f: string) => new URL(`../../../${f}`, import.meta.url);
const read = (f: string) => readFileSync(at(f), 'utf8');
const files = (dir: string, end: RegExp): string[] =>
  readdirSync(at(dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`, end) : end.test(e.name) ? [`${dir}/${e.name}`] : []));
const SIGN = /[\p{Extended_Pictographic}\u2190-\u21ff\u2300-\u27bf\u2900-\u297f\u2b00-\u2bff\u{1f000}-\u{1faff}]/gu;
const icons = JSON.parse(read('tools/icons/icons.json')) as { glyphs: Record<string, [string, string]>; ui: Record<string, string> };
const texts = ['app/index.html', ...files('app/src', /\.(tsx?|css)$/), ...files('data/journey', /\.json$/)];

test('every sign of the lobby and of the journey has a picture', () => {
  const missing = texts.flatMap((f) => [...new Set(read(f).match(SIGN) ?? [])].filter((c) => !icons.glyphs[c]).map((c) => `${c} (U+${c.codePointAt(0)!.toString(16)}) in ${f}`));
  assert.deepEqual(missing, [], 'add them to tools/icons/icons.json and run tools/make_icons.py');
});

test('no variation selector asks for an emoji', () => {
  assert.deepEqual(texts.filter((f) => read(f).includes('\ufe0f')), []);
});

test('the font, its colours and its authors are up to date with icons.json', () => {
  const css = read('app/public/fonts/ui/icons.css');
  const inFont = new Set<number>();
  for (const [, a, b] of css.match(/unicode-range: ([^;]+);/)![1].matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/g))
    for (let p = parseInt(a, 16); p <= parseInt(b ?? a, 16); p++) inFont.add(p);
  assert.deepEqual([...inFont].sort((a, b) => a - b), Object.keys(icons.glyphs).map((c) => c.codePointAt(0)!).sort((a, b) => a - b));
  for (const [c, [src, hue]] of Object.entries(icons.glyphs)) {
    assert.ok(existsSync(at(`tools/icons/svg/${src}.svg`)), src);
    assert.ok(HUES[hue]?.includes(c), `${c} is ${hue}`);
  }
  const licence = read('app/public/fonts/ui/GoatIcons-LICENSE.txt');
  assert.equal(licence, read('tools/icons/LICENSE.txt'));
  for (const a of ICON_AUTHORS) assert.ok(licence.includes(`Icons made by ${a}`), a);
});
