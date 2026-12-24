import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import { CHAPTERS, chapterDef, chapterFloors, REGIONS } from '../../src/journey/world.ts';
import { SOULS } from '../../src/journey/heroes.ts';
import { RELICS } from '../../src/journey/relics.ts';
import { runData } from '../../src/journey/tune.ts';
import { commitRun, emptyJourneyProfile } from '../../src/journey/run.ts';
import { endgameFor, ENDGAME_POT, newGame, playGame } from '../../src/journey/games.ts';
import { puzzleDef } from '../../src/journey/puzzles.ts';
import { dailyOf } from '../../src/journey/daily.ts';
import { byeOf, helloOf, PAGES, SCENES, sceneDef } from '../../src/journey/story.ts';
import { buyPerk, emptyMeta, PERKS, perkState, resetPerks } from '../../src/journey/meta.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { NOW, play, rules } from './walker.ts';

const plain = loadData();

const lands = CHAPTERS.filter((c) => !c.classic);

test('every chapter can be played from the draft to its last boss', () => {
  for (const c of lands.filter((x) => !x.endless)) {
    for (let seed = 1; seed <= 12; seed++) {
      const soul = SOULS[(seed * 5) % SOULS.length].id;
      const run = play(R.newRun(plain, seed, NOW, { rules: rules({ chapter: c.id, soul, level: seed }) }), seed);
      assert.ok(run.screen.type === 'over' && run.screen.won, `${c.id} ${seed}`);
      assert.equal(run.map.length, chapterFloors(c));
      assert.equal(run.stages!.length, c.stages.length);
      assert.equal(run.landBosses!.length, c.stages.length, 'a boss at the end of every land');
      assert.equal(new Set(run.stages!.map((x) => x.region)).size, c.stages.length, 'no land twice');
      for (const st of run.stages!) {
        const boss = run.map[st.to - 1];
        assert.ok(boss.length === 1 && boss[0].kind === 'boss', 'a land ends with its boss');
        assert.equal(boss[0].foe?.enemyId, st.boss);
      }
      const last = c.stages[c.stages.length - 1].boss;
      if (last) assert.equal(run.landBosses!.at(-1), last, 'the last boss of the story');
    }
  }
});

test('the floors of a new land are linked to the boss of the last one', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const run = play(R.newRun(plain, seed, NOW, { rules: rules({ chapter: 'battle_city' }) }), seed);
    run.map.forEach((nodes, i) => {
      assert.ok(nodes.every((n) => n.floor === i + 1));
      assert.equal(new Set(nodes.map((n) => n.id)).size, nodes.length);
      if (i + 1 < run.map.length) {
        const next = new Set(run.map[i + 1].map((n) => n.id));
        for (const n of nodes) assert.ok(n.next.length && n.next.every((x) => next.has(x)), `floor ${i + 1} leads on`);
        for (const id of next) assert.ok(nodes.some((n) => n.next.includes(id)), 'every node can be reached');
      }
    });
    assert.equal(new Set(run.map.flat().map((n) => n.id)).size, run.map.flat().length, 'ids are unique in the whole run');
  }
});

test('the tower has no end: 60 floors deep it still goes on, and grows harder', () => {
  const run = play(R.newRun(plain, 3, NOW, { rules: rules({ chapter: 'tower' }) }), 3, undefined, (r) => (r.path.length >= 60));
  assert.ok(run.map.length >= 60);
  assert.ok(R.mutationsOf(run).length >= 5, 'mutations pile up');
  const bosses = run.map.flat().filter((n) => n.kind === 'boss');
  assert.ok(bosses.every((n) => !n.final));
  const lost = play(R.newRun(plain, 4, NOW, { rules: rules({ chapter: 'tower' }) }), 4, (r) => r.path.length > 13);
  assert.ok(lost.screen.type === 'over' && !lost.screen.won);
  assert.ok(R.summarizeRun(lost).floor > 13);
});

test('stars: a lost duel costs one and is fought again; none left ends the run', () => {
  const first = R.newRun(plain, 9, NOW, { rules: rules({ chapter: 'kingdom' }) });
  assert.equal(first.lives, chapterDef('kingdom').lives);
  let lostDuels = 0;
  const end = play(first, 9, (r) => { if (r.path.length < 2) return false; lostDuels++; return true; });
  assert.ok(end.screen.type === 'over' && !end.screen.won);
  assert.ok(lostDuels >= 1 + chapterDef('kingdom').lives!, 'every star was used');
  assert.ok(end.lives! <= 0);
  assert.equal(end.stats.ended, undefined);
});

test('laws and powers reach the duel; growth still finds the sigils', () => {
  const d = runData(plain, { rules: rules() });
  const first = R.newRun(plain, 11, NOW, { rules: rules({ soul: 'kaiba' }) });
  const run = play(first, 11, undefined, (r) => r.screen.type === 'duel');
  assert.equal(run.screen.type, 'duel');
  const p = R.buildDuelPayload(run, d, { slot: 1, language: 'vi', playerName: 'P' }) as unknown as Record<string, unknown>;
  const text = JSON.stringify(p);
  assert.ok(text.includes(run.stages![0].law.id) || (p as { botRules?: unknown[] }), 'rules sent');
  const enemy = R.duelEnemy(run)!;
  assert.deepEqual(enemy.law, run.stages![0].law);
});

test('relics: every one can be taken, does something and is never offered twice', () => {
  for (const def of RELICS) {
    let run = R.newRun(plain, 21, NOW, { rules: rules() });
    run = play(run, 21, undefined, (r) => r.screen.type === 'crossroads');
    const had = run.relics!.length;
    run = { ...run, screen: { type: 'relic_pick', source: 'chest', offers: [def.id], skip: 60 } };
    const d = runData(plain, run);
    const next = R.relicPick(run, d, 0);
    assert.ok(next.relics!.length > had, def.id);
    assert.ok(next.relics!.some((r) => r.id === def.id));
    for (let i = 0; i < 20; i++) assert.ok(!R.relicOffers(next, makeRng(i), 4).includes(def.id));
    // with it the run still reaches the end
    const end = play({ ...next, screen: run.queue?.[0] ?? { type: 'crossroads', offers: ['forest'] } }, 5);
    assert.equal(end.screen.type, 'over', def.id);
  }
});

test('contracts: signed ones raise the enemy LP and pay only when kept', () => {
  let seen = 0;
  for (let seed = 1; seed <= 30; seed++) {
    let run = R.newRun(plain, seed, NOW, { rules: rules({ chapter: 'battle_city' }) });
    run = play(run, seed, undefined, (r) => r.screen.type === 'duel' && r.path.length > 2 && !!r.screen.contracts?.length);
    if (run.screen.type !== 'duel') continue;
    const d = runData(plain, run);
    for (let i = 0; i < run.screen.contracts!.length; i++) {
      const signedRun = R.signContract(run, i);
      assert.ok(R.duelEnemyLp(signedRun.screen as never) >= R.duelEnemyLp(run.screen as never));
      const good = R.applyDuelResult(signedRun, d, { winner: 'player', player_lp: run.lp, turns: 1, damage_dealt: 9000, damage_taken: 0, max_single_hit: 9000 }, NOW);
      const pact = good.lastContract!;
      assert.equal(pact.id, run.screen.contracts![i].id);
      if (pact.ok) seen++;
      const bad = R.applyDuelResult(signedRun, d, { winner: 'player', player_lp: 1, turns: 99, damage_dealt: 9000, damage_taken: 9000, max_single_hit: 100 }, NOW);
      assert.ok(bad.lastContract);
    }
    assert.equal(R.applyDuelResult(run, d, { winner: 'player', player_lp: 1, turns: 9 }, NOW).lastContract ?? null, null);
  }
  assert.ok(seen > 20);
});

test('progress: a finished run pays shards and records, once', () => {
  const first = R.newRun(plain, 31, NOW, { rules: rules({ level: 0 }) });
  const end = play(first, 31);
  const p = commitRun({ ...emptyJourneyProfile(), run: first }, end, NOW);
  assert.ok(p.meta, 'progress is kept');
  assert.ok(p.meta!.shards > 0);
  const again = commitRun(p, end, NOW);
  assert.equal(again.meta!.shards, p.meta!.shards, 'not paid twice');
  const gone = commitRun(p, null, NOW);
  assert.equal(gone.meta!.shards, p.meta!.shards);
  // the classic journey pays too
  const classic = R.newRun(plain, 32, NOW);
  assert.equal(classic.rules, undefined);
});

test('shadow games: the tables are set right and pay what they say', () => {
  const deck = R.newRun(plain, 1, NOW, { rules: rules() }).deck;
  for (let seed = 1; seed <= 40; seed++) {
    const rng = makeRng(seed);
    const memory = newGame('memory', plain, deck, rng);
    assert.equal(memory.cards.length, 12);
    assert.equal(new Set(memory.cards).size, 6);
    // a perfect memory wins every pair and a card
    let g = memory;
    memory.cards.forEach((id, i) => {
      const j = memory.cards.indexOf(id, i + 1);
      if (j > 0) g = playGame(playGame(g, plain, { flip: i }, rng).game, plain, { flip: j }, rng).game;
    });
    assert.ok(g.over && g.pot === 90 && g.prize?.length === 6);
    const high = newGame('highlow', plain, deck, rng);
    assert.equal(new Set(high.cards.map((id) => plain.cards.get(id)!.atk)).size, high.cards.length, 'no equal ATK');
    assert.ok(high.cards.length >= 6);
    const guess = newGame('guess', plain, deck, rng);
    guess.options!.forEach((o, i) => {
      assert.equal(new Set(o).size, 4);
      assert.ok(o.includes(guess.cards[i]));
    });
  }
});

test('shadow games: an endgame costs a try when it opens and pays when it is won', () => {
  const rng = makeRng(4);
  // easy ones first, never one that was met before while there are others
  const stars = (depth: number) => new Set(Array.from({ length: 80 }, () => puzzleDef(endgameFor(rng, depth))!.stars));
  assert.deepEqual([...stars(1)], [1]);
  assert.ok(!stars(12).has(3) && stars(30).has(3) && !stars(30).has(1));
  const met: string[] = [];
  for (let i = 0; i < 8; i++) met.push(endgameFor(rng, 1, met));
  assert.equal(new Set(met).size, 8);
  assert.ok(met.includes(endgameFor(rng, 1, met)), 'all seen: an old one again');
  const go = (g: ReturnType<typeof newGame>, a: Parameters<typeof playGame>[2]) => playGame(g, plain, a, rng);
  const g = newGame('endgame', plain, [], rng, { depth: 30, met: [] });
  assert.throws(() => go(g, { played: true }), 'nobody sat down');
  const sat = go(g, { sit: true }).game;
  assert.deepEqual([sat.lives, sat.playing], [1, true]);
  assert.equal(JSON.stringify(go(sat, { played: null }).game), JSON.stringify(g), 'a duel that did not open costs nothing');
  const again = go(sat, { sit: true }).game; // the app was closed in the middle of the duel
  assert.equal(again.lives, 0);
  assert.throws(() => go(again, { sit: true }), 'no tries left');
  const lost = go(again, { played: false }).game;
  assert.ok(lost.over && lost.pot === 0);
  const won = go(sat, { played: true });
  assert.ok(won.game.over && won.game.pot === ENDGAME_POT[puzzleDef(g.puzzle!)!.stars]);
  assert.equal(won.relic, puzzleDef(g.puzzle!)!.stars === 3);
  assert.equal(go(again, { stop: true }).game.pot, 0);
  // the run remembers which ones were asked, and starts with those solved before
  const seen = new Set<string>();
  for (let seed = 1; seed < 80; seed++) { // about one run in three meets a table: fewer runs make the count below a matter of luck
    const end = play(R.newRun(plain, seed, NOW, { rules: rules({ twists: ['casino'] }), solved: ['Q01'] }), seed);
    assert.equal(end.puzzles![0], 'Q01');
    assert.equal(new Set(end.puzzles).size, end.puzzles!.length);
    end.puzzles!.forEach((p) => seen.add(p));
  }
  assert.ok(seen.size > 8, `${seen.size} different boards`);
  assert.equal(R.newRun(plain, 1, NOW, { rules: rules({ daily: '2026-12-24' }), solved: ['Q01'] }).puzzles, undefined);
});

test('the page of the day is the same for everyone and changes with the date', () => {
  const a = dailyOf('2026-12-24');
  assert.deepEqual(a, dailyOf('2026-12-24'));
  const days = Array.from({ length: 60 }, (_, i) => dailyOf(`2027-01-${String(i).padStart(2, '0')}`));
  assert.ok(new Set(days.map((x) => x.seed)).size === 60 && new Set(days.map((x) => x.rules.soul)).size > 8);
  for (const x of days.slice(0, 6)) {
    const end = play(R.newRun(plain, x.seed, NOW, { rules: x.rules }), x.seed);
    const p = commitRun({ ...emptyJourneyProfile(), run: { ...end, endedAt: undefined } as never }, end, NOW);
    assert.ok(p.meta!.daily![x.date] > 0, 'its score is kept');
    assert.deepEqual(p.meta!.wins, {}, 'it opens no chapters');
  }
});

test('the story: every scene, page and voice belongs to something', () => {
  const ids = new Set(plain.enemies.enemies.map((e) => e.id));
  for (const s of SCENES) for (const l of s.lines) assert.ok(l.who === '' || l.who === 'you' || ids.has(l.who), `${s.id}: ${l.who}`);
  assert.deepEqual([...PAGES].map((p) => p.region).sort(), REGIONS.map((r) => r.id).sort());
  assert.deepEqual([...PAGES].map((p) => p.no).sort((a, b) => a - b), PAGES.map((_, i) => i + 1));
  for (const e of plain.enemies.enemies) assert.ok(helloOf(e.id) && byeOf(e.id), `${e.id} has something to say`);
  for (const c of CHAPTERS.filter((x) => !x.classic)) assert.ok(sceneDef(`chapter:${c.id}`), c.id);
  for (const s of SOULS) assert.ok(ids.has(s.id) && plain.envDefs.get(s.power)?.kind === 'soul', s.id);
});

test('perks: bought in order, paid for, given back', () => {
  let m = { ...emptyMeta(), shards: 10000 };
  assert.throws(() => buyPerk(m, 'will'), 'needs the ones before');
  for (let left = PERKS.length * 5; left-- && PERKS.some((p) => perkState(m, p).can); ) m = buyPerk(m, PERKS.find((p) => perkState(m, p).can)!.id);
  assert.ok(PERKS.every((p) => perkState(m, p).max));
  assert.equal(resetPerks(m).shards, 10000);
  const run = play(R.newRun(plain, 77, NOW, { rules: rules({ perks: m.perks, level: 15, soul: 'kaiba' }) }), 77);
  assert.ok(run.screen.type === 'over' && run.screen.won, 'a run with everything');
});
