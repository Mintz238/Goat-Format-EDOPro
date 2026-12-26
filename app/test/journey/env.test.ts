import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadData, SEEDS, ID, draftedRun, plainRun } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import * as E from '../../src/journey/env.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { generateMap, findNode } from '../../src/journey/map.ts';
import { assignFoes, buffedLp, enemyLp, fitFor, landEnv } from '../../src/journey/enemies.ts';
import { rageFrom, runData } from '../../src/journey/tune.ts';
import { CHAPTERS, chapterDef, chapterFloors, depthOf, MAX_DARKNESS } from '../../src/journey/world.ts';
import { rollTier } from '../../src/journey/rewards.ts';
import type { JourneyRun, MapNode, RunScreen } from '../../src/journey/types.ts';

const d = loadData();
const NOW = '2026-12-11T00:00:00.000Z';
const start = (seed: number): JourneyRun => ({ ...plainRun(seed, NOW), screen: { type: 'map' } });
const win = (lp: number) => ({ winner: 'player' as const, player_lp: lp });
const inst = (id: string, tier: number) => ({ id, tier });
const shop = (extra: Partial<Extract<RunScreen, { type: 'shop' }>> = {}): RunScreen => ({
  type: 'shop', nodeId: '4-0', cards: [], removeUsed: false, modOffers: [], modUsed: false, envOffer: null, lpUsed: false, ...extra,
});

test('every enemy has its own buff and every buff has a rule in journey_env.lua', () => {
  for (const e of d.enemies.enemies) assert.equal(E.signatureOf(d, e.id).enemy, e.id);
  const lua = ['journey_env', 'journey_realm', 'journey_sigils2'].map((f) => readFileSync(new URL(`../../../engine/journey/${f}.lua`, import.meta.url), 'utf8')).join('\n');
  for (const def of d.env.defs) {
    assert.equal(def.values.length, 4, def.id);
    assert.ok(new RegExp(`RULES\\.${def.id}=`).test(lua) || new RegExp(`SAME=\\{[^}]*${def.id}=`).test(lua), def.id);
  }
});

test('duplicates: numbers add, percentages multiply, card counts are capped', () => {
  const one = (list: { id: string; tier: number }[]) => E.combineEnv(d, list)[0];
  assert.deepEqual(one([inst('B05', 0), inst('B05', 2)]), { id: 'B05', value: d.envDefs.get('B05')!.values[0] + d.envDefs.get('B05')!.values[2], tier: 2, count: 2 });
  assert.equal(one([inst('B03', 3), inst('B03', 3)]).value, 94, 'two 75% reductions leave 6%');
  assert.equal(one([inst('F01', 3), inst('F01', 3)]).value, 406, 'two +125% make x5.06');
  assert.equal(one([inst('B51', 1), inst('B51', 3), inst('B51', 0)]).value, 4, 'the best Blessing counts');
  assert.equal(one([inst('B11', 3), inst('B11', 3)]).value, 99);
  assert.equal(one([inst('B12', 3), inst('B12', 3)]).value, 6);
  assert.equal(one([inst('H04', 3), inst('H04', 3)]).value, 4);
  assert.equal(one([inst('B13', 3), inst('B13', 0)]).value, 99);
  assert.equal(E.handBonus(d, [inst('B12', 1), inst('H04', 0)]), 1);
  assert.equal(E.handBonus(d, []), 0);
});

test('texts are worded for the owner of the buff', () => {
  assert.equal(E.instText(d, inst('B02', 0), 'player', 'vi').text, 'Cuối lượt của bạn: địch mất 4% LP lúc vào trận.');
  assert.equal(E.instText(d, inst('B02', 0), 'enemy', 'vi').text, 'Cuối lượt của địch: bạn mất 4% LP lúc vào trận.');
  assert.equal(E.instText(d, inst('B05', 3), 'enemy', 'en').text, "The enemy's monsters gain 500 ATK.");
  assert.equal(E.instText(d, inst('B13', 3), 'player', 'vi').text, 'Mỗi lượt bạn được Triệu hồi Thường thêm 1 lần.');
  assert.equal(E.instText(d, inst('B51', 2), 'player', 'vi').text, 'Lá đầu tiên bạn rút mỗi lượt nhận 1 modify ngẫu nhiên (cao nhất: Cực hiếm) trong trận này.');
  for (const def of d.env.defs)
    for (const owner of ['player', 'enemy'] as const)
      for (const lang of ['vi', 'en'] as const) assert.ok(!/\{|\}/.test(E.instText(d, inst(def.id, 3), owner, lang).text), def.id);
});

test('tier rolls follow the rates and respect the minimum', () => {
  const rng = makeRng(1);
  const seen = [0, 0, 0, 0];
  for (let i = 0; i < 20000; i++) seen[E.rollEnvTier(d.env.rates.start, rng)]++;
  for (let t = 0; t < 4; t++) assert.ok(Math.abs(seen[t] / 200 - d.env.rates.start[t]) < 1.5, `${seen}`);
  for (let i = 0; i < 500; i++) assert.ok(E.rollEnvTier(d.env.rates.start, rng, 2) >= 2);
  assert.equal(E.rollEnvTier([100, 0, 0, 0], rng, 2), 3);
});

test('the map shows who waits on every fight node, with the sigils of its kind and floor (one more with a field buff)', () => {
  for (const seed of SEEDS) {
    const rng = makeRng(seed);
    const map = generateMap(d.economy, rng);
    assignFoes(d, map, rng);
    for (const n of map.flat()) {
      if (n.kind === 'fight' || n.kind === 'elite' || n.kind === 'boss') {
        assert.ok(d.enemies.pools[n.kind].includes(n.foe!.enemyId));
        // its own sigil plus the ones of its slots (enemy_slots), one more with a field buff and more than one slot
        const slots = E.enemySlots(d, n.kind, n.floor);
        const field = slots > d.env.enemy_simple.slots && n.foe!.env.some((x) => d.envDefs.get(x.id)!.field);
        assert.equal(n.foe!.env.length, 1 + slots + (field ? 1 : 0), `${n.kind} on floor ${n.floor}`);
        const kinds = n.foe!.env.map((x) => d.envDefs.get(x.id)!.kind);
        assert.equal(kinds.filter((k) => k === 'rage').length, n.kind === 'fight' ? 0 : 1);
        assert.equal(kinds.filter((k) => k === 'enemy').length, n.kind === 'boss' ? 2 : slots >= (n.kind === 'elite' ? 3 : 2) ? 1 : 0);
        if (slots <= d.env.enemy_simple.slots) for (const x of n.foe!.env.slice(1)) assert.ok(d.envDefs.get(x.id)!.text_vi.length <= d.env.enemy_simple.chars, `${x.id} is long for a newcomer`);
        // player-only and narrow sigils only when they fit the enemy's deck (and enemy_ok for combo ones)
        const fit = fitFor(d, n.foe!.enemyId, n.floor);
        for (const x of n.foe!.env.slice(1)) {
          const def = d.envDefs.get(x.id)!;
          if (def.player_only || def.narrow) assert.ok(fit.includes(x.id), `${x.id} does not fit ${n.foe!.enemyId}`);
          if (def.combo) assert.ok(def.enemy_ok);
        }
        assert.equal(n.foe!.env[0].id, E.signatureOf(d, n.foe!.enemyId).id);
        assert.equal(new Set(n.foe!.env.map((x) => x.id)).size, n.foe!.env.length);
        if (n.floor <= 8) assert.ok(n.foe!.env.every((x) => x.tier <= 1));
      } else assert.equal(n.foe, undefined);
    }
  }
});

test('the safety nets of enemies stay small on easy roads and early on, the harder the road the earlier the strong ones come', () => {
  const at = (chapter: string, level: number) => rageFrom(chapterDef(chapter), level);
  const NEVER = 999;
  for (const chapter of ['kingdom', 'battle_city', 'academy']) assert.deepEqual(at(chapter, 0), { strong: NEVER, wrath: NEVER });
  for (const ch of CHAPTERS.filter((c) => !c.endless && !c.classic)) {
    const end = depthOf(ch, chapterFloors(ch)!);
    let before = at(ch.id, 0);
    for (let level = 1; level <= MAX_DARKNESS; level++) {
      const now = at(ch.id, level);
      assert.ok(now.strong <= before.strong && now.wrath <= before.wrath && now.strong <= now.wrath, `${ch.id} ${level}`);
      before = now;
    }
    assert.ok(before.strong < 1 && before.wrath <= end * 0.3, `${ch.id}: from the start on the last level`);
  }
  // what turns a duel: the calls of the cards, the second life, the shared LP, and the high tiers of a few others
  const strong = (x: { id: string; tier: number }) => x.id === 'R01' || x.id === 'R02' || (d.envDefs.get(x.id)!.hard_tier ?? 9) <= x.tier;
  const seen = { mild: new Set<string>(), strong: new Set<string>() };
  for (const [chapter, level] of [['kingdom', 0], ['kingdom', 6], ['battle_city', 2], ['battle_city', 9], ['academy', 13], ['memory', 1], ['last_page', 15], ['tower', 0]] as const) {
    const data = runData(d, { rules: { chapter, level, soul: '', perks: {} }, relics: [] } as never);
    const from = data.env.enemy_rage.strong;
    for (const kind of ['fight', 'elite', 'boss'] as const)
      for (const id of data.enemies.pools[kind])
        for (let depth = 1; depth < 30; depth += 2.5) {
          const env = landEnv(data, id, kind, depth, makeRng(depth * 10 + level), depth > 20, []);
          for (const x of env) if (strong(x)) { assert.ok(depth >= from, `${chapter} ${level}: ${x.id} at ${depth}`); seen.strong.add(x.id); }
          const rage = env.filter((x) => d.envDefs.get(x.id)!.kind === 'rage');
          assert.ok(rage.length <= 1);
          for (const x of rage) {
            assert.equal(!!d.envDefs.get(x.id)!.mild, depth < from);
            if (d.envDefs.get(x.id)!.mild) { seen.mild.add(x.id); assert.notEqual(d.envDefs.get(x.id)!.fx, E.signatureOf(d, id).fx, `${id}: twice the same`); }
          }
        }
  }
  assert.deepEqual([...seen.mild].sort(), ['R03', 'R04', 'R05', 'R06']);
  for (const id of ['R01', 'R02', 'E09', 'E21', 'X11']) assert.ok(seen.strong.has(id), id);
  // classic journey: small ones up to floor 16
  assert.deepEqual([16, 17].map((floor) => E.tierAt(d, 'B27', 3, floor)), [1, 3]);
  assert.deepEqual([16, 17].map((floor) => E.enemyOnlyIds(d, floor).includes('E09')), [false, true]);
});

test('walking the map, no enemy is met twice while the pool has others, and the map stays truthful', () => {
  for (const seed of SEEDS) {
    let run = start(seed);
    const met: Record<string, string[]> = { fight: [], elite: [], boss: [], special: [] };
    let node: MapNode = run.map[0][0];
    for (let i = 0; ; i++) {
      if (node.foe) {
        const shown = findNode(run.map, node.id)!.foe!.enemyId;
        run = R.enterNode({ ...run, screen: { type: 'map' } }, d, node.id);
        assert.ok(run.screen.type === 'duel');
        assert.equal(run.screen.enemy.enemyId, shown);
        met[node.special ? 'special' : node.kind].push(shown);
      } else run = { ...run, at: node.id, screen: { type: 'map' } };
      if (!node.next.length) break;
      node = findNode(run.map, node.next[(seed + i) % node.next.length])!;
    }
    for (const kind of ['fight', 'elite', 'special'] as const) {
      const pool = kind === 'special' ? d.enemies.special!.pool.length : d.enemies.pools[kind].length;
      assert.equal(new Set(met[kind]).size, Math.min(pool, met[kind].length), `seed ${seed} ${kind}: ${met[kind]}`);
    }
  }
});

test('entering a fight uses the enemy of the map, and damage reduction lowers its LP', () => {
  let run = start(3);
  const foe = run.map[0][0].foe!;
  run.map[0][0].foe = { enemyId: foe.enemyId, env: [inst('B03', 0)] };
  run = R.enterNode(run, d, run.map[0][0].id);
  assert.ok(run.screen.type === 'duel');
  assert.equal(run.screen.enemy.enemyId, foe.enemyId);
  assert.equal(run.screen.enemy.lp, Math.round(enemyLp(d, 'fight', 1) * 0.8));
  assert.equal(buffedLp(d, 'fight', 1, [inst('B05', 0)]), enemyLp(d, 'fight', 1));
});

test('duel payload: rule cards for both sides with their own codes, hand changes, max LP', () => {
  let run = start(4);
  run = { ...run, maxLp: 9000, lp: 7000, env: [inst('B05', 0), inst('B05', 0), inst('B12', 1)] };
  run.map[0][0].foe!.env = [inst('S24', 1), inst('H04', 0)];
  run = R.enterNode(run, d, run.map[0][0].id);
  const p = R.buildDuelPayload(run, d, { slot: 1, language: 'vi', playerName: 'P' });
  assert.equal(p.playerLp, 7000);
  assert.equal(p.playerLpCap, 9000);
  assert.deepEqual(p.playerRules.map((r) => [r.env, r.value]), [['B05', 200], ['B05', 200], ['B12', 2]], 'two of the same stay two');
  assert.deepEqual(p.botRules.map((r) => r.env), ['S24', 'H04']);
  const codes = [...p.playerRules, ...p.botRules].map((r) => r.code);
  assert.deepEqual(codes, [1, 2, 3, 4, 5].map((n) => E.RULE_BASE + n));
  assert.equal(p.playerRules[2].text.charCodeAt(0), 0xe001);
  assert.equal(p.playerHandBonus, 2);
  assert.equal(p.botHandBonus, -1);
});

test('start: three different buffs, each can be rolled again once', () => {
  const run = plainRun(5, NOW);
  assert.ok(run.screen.type === 'start_env');
  assert.equal(new Set(run.screen.slots.map((s) => s.env.id)).size, 3);
  const re = R.startReroll(run, d, 1);
  assert.ok(re.screen.type === 'start_env');
  assert.notEqual(re.screen.slots[1].env.id, run.screen.slots[1].env.id);
  assert.deepEqual(re.screen.slots[0], run.screen.slots[0]);
  assert.throws(() => R.startReroll(re, d, 1), /already/);
  const picked = R.startPick(re, 1);
  assert.deepEqual(picked.env, [re.screen.slots[1].env]);
  assert.equal(picked.screen.type, 'map');
});

function eliteOn(floor: number, seed = 6): JourneyRun {
  const run = start(seed);
  const node = run.map[floor - 1][0];
  run.map[floor - 2][0].next = [node.id];
  node.kind = 'elite';
  delete node.foe;
  return R.enterNode({ ...run, at: run.map[floor - 2][0].id }, d, node.id);
}

test('elites give a buff instead of a card; the two forced ones also raise max LP', () => {
  const won = R.applyDuelResult(eliteOn(8), d, win(3000), NOW);
  assert.ok(won.screen.type === 'env_pick' && won.screen.source === 'elite');
  assert.equal(won.screen.offers.length, 3);
  assert.deepEqual([won.maxLp, won.lp], [d.economy.player_lp_start + d.economy.elite_bonus.lp, 3000 + d.economy.elite_bonus.lp]);
  assert.deepEqual(R.pickEnv(won, 2).env, [won.screen.offers[2]]);
  assert.deepEqual(R.pickEnv(won, null).env, []);
  const other = R.applyDuelResult(eliteOn(11), d, win(3000), NOW);
  assert.deepEqual([other.maxLp, other.lp], [d.economy.player_lp_start, 3000]);
});

test('copies: 3 on floors 1-8, 2 later, 1 if the card is already in the deck', () => {
  const fresh = { base: ID.darkMagician, mods: [] };
  const early = { ...start(7), at: '5-0' };
  assert.equal(R.pickCopies(early, d, fresh, 'fight'), 3);
  assert.equal(R.pickCopies({ ...early, at: '9-0' }, d, fresh, 'fight'), 2);
  assert.equal(R.pickCopies(early, d, fresh, 'shop'), 2);
  assert.equal(R.pickCopies(early, d, { base: early.deck[0].base, mods: [] }, 'fight'), 1);
  assert.equal(R.pickCopies(early, d, { base: early.deck[0].base, mods: [] }, 'shop'), 1);
  assert.equal(R.pickCopies(early, d, fresh, 'event'), 2);
});

test('gold card mods drop from normal fights from floor 13', () => {
  const count = (floor: number) => {
    const rng = makeRng(8);
    let s = 0;
    for (let i = 0; i < 20000; i++) if (rollTier(d, 'fight', rng, floor) === 'S') s++;
    return s / 200;
  };
  assert.equal(count(12), 0);
  assert.ok(Math.abs(count(13) - 3) < 0.6);
});

test('shop: max LP once per visit with a rising price, and a rare buff for sale', () => {
  let run: JourneyRun = { ...start(9), at: '4-0', gold: 1000, lp: 3000, screen: shop({ envOffer: { env: inst('B07', 2), price: 320, sold: false } }) };
  assert.deepEqual(R.lpOffer(run, d), { lp: 2000, price: 80 });
  run = R.shopBuyLp(run, d);
  assert.deepEqual([run.maxLp, run.lp, run.gold], [d.economy.player_lp_start + 2000, 5000, 920]);
  assert.throws(() => R.shopBuyLp(run, d), /already/);
  run = { ...run, at: '12-0', screen: shop({ envOffer: { env: inst('B07', 2), price: 320, sold: false } }) };
  assert.deepEqual(R.lpOffer(run, d), { lp: 2500, price: 120 });
  assert.deepEqual(R.lpOffer({ ...run, at: '21-0' }, d), { lp: 3000, price: 120 });
  run = R.shopBuyEnv(run);
  assert.deepEqual(run.env, [inst('B07', 2)]);
  assert.equal(run.gold, 600);
  assert.throws(() => R.shopBuyEnv(run), /sold/);
  assert.throws(() => R.shopBuyEnv({ ...run, screen: shop() }), /no buff/);
});

test('a buff is on sale in about 15% of shops, and about 20% of event nodes are altars', () => {
  let shops = 0;
  let altars = 0;
  const n = 2000;
  for (let seed = 0; seed < n; seed++) {
    for (const kind of ['shop', 'event'] as const) {
      const run = start(seed * 7 + 1);
      run.map[0][0].kind = kind;
      delete run.map[0][0].foe;
      const s = R.enterNode(run, d, '1-0').screen;
      if (s.type === 'shop' && s.envOffer) {
        shops++;
        assert.equal(s.envOffer.price, d.env.shop.price[s.envOffer.env.tier]);
      }
      if (s.type === 'altar') {
        altars++;
        assert.ok(s.curse.buff.tier >= 2);
        assert.equal(s.curse.harm.tier, s.curse.buff.tier - 1);
        assert.ok(s.curse.harm.id.startsWith('H'));
      }
    }
  }
  assert.ok(Math.abs(shops / n - 0.15) < 0.03, `${shops}`);
  assert.ok(Math.abs(altars / n - 0.2) < 0.03, `${altars}`);
});

const altar = (extra: Partial<JourneyRun> = {}): JourneyRun => ({
  ...start(10), at: '9-0', lp: 4000, ...extra,
  screen: { type: 'altar', nodeId: '9-0', curse: { buff: inst('B05', 2), harm: inst('H02', 1) } },
});

test('altar: pay LP or cards for a buff of at least rare', () => {
  const paid = R.altarSacrificeLp(altar(), d);
  assert.equal(paid.lp, 2800);
  assert.ok(paid.screen.type === 'env_pick' && paid.screen.offers.every((o) => o.tier >= 1));
  assert.equal(R.altarSacrificeLp(altar({ lp: 1 }), d).lp, 1);

  const run = altar();
  assert.equal(R.altarSacrificeCards(run, d, [0, 1, 2]).deck.length, 22);
  assert.throws(() => R.altarSacrificeCards(run, d, [0]), /modified/);
  assert.throws(() => R.altarSacrificeCards(run, d, [0, 0, 1]), /modified/);
  const modded = { ...run, deck: run.deck.map((c, i) => (i === 0 ? { base: c.base, mods: [{ id: 'power', lv: 0 }] } : c)) };
  assert.equal(R.altarSacrificeCards(modded, d, [0]).deck.length, 24);
  assert.equal(R.leaveNode(run).screen.type, 'map');
});

test('altar: the curse gives both buffs; the challenge is an elite with one more buff', () => {
  assert.deepEqual(R.altarCurse(altar()).env, [inst('B05', 2), inst('H02', 1)]);
  const fight = R.altarChallenge(altar(), d);
  assert.ok(fight.screen.type === 'duel' && fight.screen.challenge);
  assert.equal(fight.screen.enemy.kind, 'elite');
  // a field buff helps the player too, so its holder gets one more buff
  const hasField = fight.screen.enemy.env.some((e) => E.envDef(d, e.id).field);
  assert.equal(fight.screen.enemy.env.length, 1 + E.enemySlots(d, 'elite', fight.screen.enemy.floor) + 1 + (hasField ? 1 : 0));
  const won = R.applyDuelResult(fight, d, win(2000), NOW);
  assert.ok(won.screen.type === 'env_pick' && won.screen.source === 'altar');
  assert.ok(won.screen.offers.every((o) => o.tier >= 2));
  assert.equal(won.maxLp, d.economy.player_lp_start);
  assert.deepEqual(R.applyDuelResult(fight, d, { winner: 'bot', player_lp: 0 }, NOW).screen, { type: 'over', won: false });
});

test('English rule texts read well for either side', () => {
  for (const def of d.envDefs.values())
    for (const owner of ['player', 'enemy'] as const) {
      const { text } = E.envText(d, { id: def.id, value: 3 }, owner, 'en');
      assert.doesNotMatch(text, /\(s\)|\bof you\b|(?<!(?:of|to|by) )\byou (?:gains|loses|draws|controls|takes|has|summons)\b|(?<!(?:of|to|by|let) )\bthe enemy (?:gain|lose|draw|control|have)\b/i, `${def.id} ${owner}: ${text}`);
    }
});
