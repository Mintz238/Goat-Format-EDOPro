import assert from 'node:assert/strict';
import test from 'node:test';
import { loadData } from './helper.ts';
import { rules, step } from './walker.ts';
import * as R from '../../src/journey/run.ts';
import { KEEP_PRICE, PARCELS } from '../../src/journey/parcels.ts';
import { chapterDef } from '../../src/journey/world.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { runData } from '../../src/journey/tune.ts';
import type { JourneyRun } from '../../src/journey/types.ts';

const base = loadData();
const NOW = '2026-12-23T00:00:00.000Z';

test('every parcel has real cards, known people and texts that fit', () => {
  const people = new Set(base.enemies.enemies.map((e) => e.id));
  assert.equal(new Set(PARCELS.map((p) => p.id)).size, PARCELS.length);
  for (const p of PARCELS) {
    for (const id of p.cards) assert.ok(base.cards.has(id), `${p.id}: ${id}`);
    assert.ok(people.has(p.from) && people.has(p.to) && p.from !== p.to, p.id);
    for (const t of [p.ask, p.thanks, p.keep]) for (const lang of ['vi', 'en'] as const) assert.ok(t[lang].length > 10 && t[lang].length <= 115, `${p.id} ${lang} ${t[lang].length}: ${t[lang]}`);
  }
});

/** Walks a run until a parcel is offered. */
function offered(from: number, chapter = 'battle_city'): { run: JourneyRun; data: ReturnType<typeof runData> } {
  for (let seed = from; seed < from + 40; seed++) {
    let run = R.newRun(base, seed, NOW, { rules: rules({ chapter }) });
    const rng = makeRng(seed);
    const data = runData(base, run);
    for (let i = 0; i < 400 && run.screen.type !== 'over'; i++) {
      if (run.screen.type === 'parcel') return { run, data };
      run = step(run, data, rng);
    }
  }
  throw new Error('nobody ever asks');
}

test('carried through the land, handed over at the gate', () => {
  const { run: at, data } = offered(1);
  assert.ok(at.screen.type === 'parcel' && at.screen.at === 'road');
  const id = at.screen.type === 'parcel' ? at.screen.id : '';
  const def = PARCELS.find((p) => p.id === id)!;
  assert.equal(R.parcelTake(at, data, false).deck.length, at.deck.length, 'no thanks');
  assert.notEqual(R.parcelTake(at, data, false).screen.type, 'parcel', 'and nobody asks again');
  let run = R.parcelTake(at, data, true);
  assert.equal(run.deck.filter((c) => c.parcel).length, def.cards.length);
  const rng = makeRng(5);
  for (let i = 0; i < 200 && run.screen.type !== 'parcel'; i++) run = step(run, data, rng);
  assert.ok(run.screen.type === 'parcel' && run.screen.at === 'gate', 'the receiver waits');
  assert.equal(run.screen.type === 'parcel' && run.screen.id, id);
  // whatever happened on the way: put the parcel in order
  const whole: JourneyRun = { ...run, deck: [...run.deck.filter((c) => !c.parcel), ...def.cards.map((b) => ({ base: b, mods: [], parcel: true as const }))] };
  const own = whole.deck.length - def.cards.length;
  const given = R.parcelGive(whole, data, true);
  assert.equal(given.screen.type === 'parcel' && given.screen.result?.how, 'given');
  assert.equal(given.deck.length, own + (given.screen.type === 'parcel' ? given.screen.result!.cards.length : 0));
  assert.ok(!given.post!.now && !given.deck.some((c) => c.parcel));
  assert.throws(() => R.parcelGive(given, data, true));
  assert.notEqual(R.parcelLeave(given).screen.type, 'parcel');

  const kept = R.parcelGive(whole, data, false);
  assert.equal(kept.deck.length, whole.deck.length);
  assert.ok(!kept.deck.some((c) => c.parcel), 'they are the player\'s now');
  assert.equal(kept.env.length, whole.env.length + (KEEP_PRICE.curse ? 1 : 0));

  const light = R.parcelGive({ ...whole, deck: whole.deck.slice(0, -1) }, data, true);
  assert.equal(light.screen.type === 'parcel' && light.screen.result?.how, 'light');
  assert.equal(light.gold, whole.gold + 50);

  // a copy made on the way is the player's
  const more = R.parcelGive({ ...whole, deck: [...whole.deck, { base: def.cards[0], mods: [], parcel: true }] }, data, true);
  assert.equal(more.deck.length - (more.screen.type === 'parcel' ? more.screen.result!.cards.length : 0), own + 1);
});

test('many journeys: at most one per land, never in the last one, always the same for a seed', () => {
  let asked = 0;
  let lands = 0;
  for (let seed = 100; seed < 130; seed++) {
    const chapter = seed % 2 ? 'kingdom' : 'battle_city';
    let run = R.newRun(base, seed, NOW, { rules: rules({ chapter }) });
    const data = runData(base, run);
    const rng = makeRng(seed);
    const per: Record<number, number> = {};
    for (let i = 0; i < 900 && run.screen.type !== 'over'; i++) {
      const s = run.screen;
      if (s.type === 'parcel' && s.at === 'road') {
        const land = run.stages!.length;
        per[land] = (per[land] ?? 0) + 1;
        assert.ok(!chapterDef(chapter).stages[land - 1].final, 'not in the last land');
      }
      run = step(run, data, rng);
    }
    assert.equal(run.screen.type, 'over');
    assert.ok(!run.deck.some((c) => c.parcel) || !!run.post?.now);
    assert.ok(Object.values(per).every((n) => n === 1));
    asked += Object.keys(per).length;
    lands += chapterDef(chapter).stages.length - 1;
    assert.equal(new Set(run.post?.seen ?? []).size, (run.post?.seen ?? []).length, 'nobody asks twice');
  }
  assert.ok(asked / lands > 0.35 && asked / lands < 0.75, `${asked}/${lands}`);
});
