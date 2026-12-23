import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadData } from './helper.ts';
import * as D from '../../src/journey/landDuel.ts';
import { REGIONS } from '../../src/journey/world.ts';
import { launchDuel, type CdbSpec, type DuelHost } from '../../src/utils/duelLaunch.ts';

const data = loadData();
const campaign = JSON.parse(readFileSync(new URL('../../../data/campaign.json', import.meta.url), 'utf8')) as { characters: { id: string }[] };

test('every opponent of the campaign has a power, at every colour, with a text', () => {
  for (const ch of campaign.characters)
    for (const tier of [1, 2, 3, 4, 5]) {
      const p = D.powerOf(data, ch.id, tier);
      assert.ok(p, ch.id);
      for (const lang of ['vi', 'en'] as const) {
        const t = D.instText(data, p!, 'enemy', lang);
        assert.ok(t.name && t.text && !/[{}]|undefined|NaN/.test(t.name + t.text), `${ch.id} ${t.text}`);
      }
    }
});

test('a saved choice is read safely, and "random" can be any land', () => {
  assert.deepEqual(D.landChoice({}), { land: '', power: false });
  assert.deepEqual(D.landChoice({ duelLand: 'atlantis', duelPower: true }), { land: '', power: true });
  assert.equal(D.landOf({ land: '', power: true }), null);
  assert.equal(D.landOf({ land: 'sea', power: false })?.id, 'sea');
  const seen = new Set(Array.from({ length: 400 }, (_, i) => D.landOf({ land: 'random', power: false }, () => i / 400)!.id));
  assert.equal(seen.size, REGIONS.length);
  assert.ok(D.landOf({ land: 'random', power: false }, () => 1));
});

test('rule cards: the law, the power and the system rule have codes of their own', () => {
  assert.equal(D.landDuelRules(data, { land: null, power: false, foe: 'mai', colorTier: 3, lang: 'vi' }), null);
  for (const land of REGIONS) {
    const r = D.landDuelRules(data, { land, power: true, foe: 'mai', colorTier: 5, lang: 'en' })!;
    const all = [...r.playerRules, ...r.botRules, ...r.systemRules];
    assert.equal(new Set(all.map((x) => x.code)).size, 3);
    assert.deepEqual(r.botRules.map((x) => x.env), [land.law, 'X04']);
    assert.equal(r.systemRules[0].env, 'MAXLP');
  }
});

/** The files and the launch file a payload makes. */
async function launch(payload: Record<string, unknown>) {
  const files = new Map<string, string>();
  const specs: CdbSpec[] = [];
  let cfg: Record<string, any> = {};
  const host: DuelHost = {
    info: async () => ({ platform: 'windows', goatDir: 'G', debug: false }),
    exists: async () => true,
    writeText: async (p, t) => void files.set(p, t),
    readText: async (p) => files.get(p) ?? null,
    remove: async () => {},
    cdb: async (spec) => (specs.push(spec), [...(spec.pre ?? []), ...(spec.txn ?? [])].filter((s) => s.query).map(() => [['CREATE TABLE x(y)']])),
    startDuel: async (c) => ((cfg = c), JSON.stringify({ winner: 'player' })),
  };
  const result = await launchDuel(host, payload);
  return { files, specs, cfg, result };
}
const free = { slot: 1, language: 'vi', playerName: 'A', mainIds: [1], extraIds: [], sideIds: [], botName: 'B', botDeck: 'bot_decks/mai.ydk', botAi: 'GoatControl', botDifficulty: 5, matchMode: true, allowForbidden: false, duelMat: '', autoSaveReplay: true };

test('an ordinary duel has no rule cards, no extra database, and keeps its replay', async () => {
  const { cfg, specs } = await launch(free);
  assert.equal(specs.length, 0);
  for (const k of ['player_rule_cards', 'bot_rule_cards', 'extra_cdb', 'extra_script_dir', 'no_check_deck']) assert.ok(!(k in cfg), k);
  assert.equal(cfg.auto_save_replay, true);
});

test('a duel in a land: the rules are written and handed over, the decks and the match stay as they were', async () => {
  const rules = D.landDuelRules(data, { land: REGIONS[1], power: true, foe: 'mai', colorTier: 3, lang: 'vi' })!;
  const { cfg, files, specs, result } = await launch({ ...free, ...rules });
  assert.equal(result.winner, 'player');
  assert.deepEqual(cfg.bot_rule_cards, rules.botRules.map((r) => r.code));
  assert.deepEqual(cfg.system_rule_cards, [rules.systemRules[0].code]);
  assert.equal(cfg.extra_cdb, 'G/journey/run.cdb');
  assert.equal(cfg.match_mode, true);
  assert.equal(cfg.bot_deck, 'G/data/bot_decks/mai.ydk');
  assert.ok(!cfg.no_check_deck, 'the deck rules still hold');
  assert.equal(cfg.auto_save_replay, false);
  assert.equal(cfg.result_out, 'G/saves/duel_result.json');
  assert.ok(!('player_hand_bonus' in cfg));
  assert.equal([...files.keys()].filter((f) => f.startsWith('G/journey/script/')).length, 3);
  assert.ok(files.get(`G/journey/script/c${rules.botRules[0].code}.lua`)!.includes('JourneyEnv.Rule(s,"L02"'));
  assert.ok(!files.has('G/journey/bot.ydk'));
  assert.ok(specs.some((s) => s.db === 'G/journey/run.cdb'));
});
