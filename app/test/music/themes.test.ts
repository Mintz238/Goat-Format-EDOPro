import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, chordOf, readBar, themeDef } from '../../src/music/themes.ts';
import { REGIONS } from '../../src/journey/world.ts';

test('every land has a tune of its own', () => {
  assert.equal(new Set(THEMES.map((t) => t.id)).size, THEMES.length);
  for (const r of REGIONS) assert.equal(themeDef(r.id).id, r.id);
  assert.equal(new Set(THEMES.map((t) => t.tune.join('|'))).size, THEMES.length);
});

test('every bar can be read and has its full length; patterns fit the bar', () => {
  for (const t of THEMES) {
    assert.equal(t.tune.length, 8, t.id);
    assert.equal(t.chords.split(' ').length, 8, t.id);
    for (const line of t.tune) readBar(t, line);
    for (const pat of [t.bass, t.arp?.pat, ...Object.values(t.drums ?? {})]) if (pat) assert.equal(pat.split(' ').length, t.steps, `${t.id}: ${pat}`);
  }
});

test('the notes stay in the range of the voices and most strong beats belong to the chord', () => {
  for (const t of THEMES) {
    let strong = 0;
    let fits = 0;
    t.tune.forEach((line, bar) => {
      const chord = chordOf(t, bar).map((m) => m % 12);
      for (const n of readBar(t, line)) {
        assert.ok(n.midi >= 45 && n.midi <= 88, `${t.id}: ${n.midi}`);
        if (n.step % (t.steps === 6 ? 3 : 4)) continue;
        strong++;
        if (chord.includes(n.midi % 12)) fits++;
      }
    });
    assert.ok(!strong || fits / strong >= 0.6, `${t.id}: ${fits}/${strong}`);
  }
});
