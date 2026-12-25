// The files of a Journey duel, written into a real SQLite database: every variant's row, its texts and its script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ID, loadData } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import { MOST_GROWN, canTakeMod, cardView, duelModLine, modFits } from '../../src/journey/cards.ts';
import type { JourneyRun, ModInst, RunCard } from '../../src/journey/types.ts';
import { launchDuel, type CdbSpec, type DuelHost } from '../../src/utils/duelLaunch.ts';

const d = loadData();
const RUNTIME = fileURLToPath(new URL('../../../engine/runtime/', import.meta.url));
const NOW = '2026-12-26T00:00:00.000Z';
// the card databases are not in git
const skip = existsSync(`${RUNTIME}cards_vi.cdb`) && existsSync(`${RUNTIME}cards_en.cdb`) ? false : 'no card database (engine/runtime)';

function inDuel(cards: RunCard[]): JourneyRun {
  let run = R.newRun(d, 77);
  run = { ...run, env: [], screen: { type: 'map' }, deck: cards };
  return R.enterNode(run, d, run.map[0][0].id);
}

/** Runs the real launchDuel with run.cdb kept in memory; returns the database, the scripts and the player's deck file. */
async function write(run: JourneyRun, language: 'vi' | 'en') {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const files = new Map<string, string>();
  const cdb = async (spec: CdbSpec) => {
    const on = spec.readOnly ? new DatabaseSync(spec.db.replace('G/', RUNTIME), { readOnly: true }) : db;
    for (const [as, path] of spec.attach ?? []) on.exec(`ATTACH '${path.replace('G/', RUNTIME).replaceAll("'", "''")}' AS ${as}`);
    const out: unknown[][][] = [];
    for (const s of [...(spec.pre ?? []), ...(spec.txn ?? [])]) {
      const st = on.prepare(s.sql);
      if (!s.query) st.run(...(s.args ?? []));
      else {
        const rows = (st.all(...(s.args ?? [])) as Record<string, unknown>[]).map((r) => Object.values(r));
        assert.ok(!s.expectRow || rows.length, s.expectRow);
        out.push(rows);
      }
    }
    if (on !== db) on.close();
    return out;
  };
  const host: DuelHost = {
    info: async () => ({ platform: 'windows', goatDir: 'G', debug: false }),
    exists: async () => true,
    writeText: async (p, t) => void files.set(p, t),
    readText: async (p) => files.get(p) ?? null,
    remove: async () => {},
    cdb: cdb as DuelHost['cdb'],
    startDuel: async () => JSON.stringify({ winner: 'player' }),
  };
  const payload = R.buildDuelPayload(run, d, { slot: 1, language, playerName: 'A' });
  const result = await launchDuel(host, payload as unknown as Record<string, unknown>);
  assert.equal(result.winner, 'player', JSON.stringify(result));
  const ydk = files.get([...files.keys()].find((k) => k.endsWith('slot1_active.ydk'))!)!;
  return { db, files, payload, main: ydk.split('#extra')[0].split('\r\n').filter((l) => /^\d+$/.test(l)).map(Number) };
}

/** As many modifiers as fit on the card, debuffs too; growing ones with something collected. */
function loaded(base: number, from: number, count: number): RunCard {
  const card: RunCard = { base, mods: [] };
  const all = [...d.mods.values()];
  for (let i = 0; i < all.length && card.mods.length < count; i++) {
    const mod = all[(from + i * 7) % all.length];
    const m: ModInst = { id: mod.id, lv: 0 };
    if (!modFits(d, mod, base) || card.mods.some((x) => x.id === m.id)) continue;
    if (mod.kind === 'buff' && !canTakeMod(d, card, m)) continue;
    card.mods.push(mod.grow ? { ...m, n: 120 } : m);
  }
  return card;
}

test('60 different cards with 10 modifiers each, both languages: numbers, texts and scripts are complete', { skip }, async () => {
  const ids = [...d.cards.values()].filter((c) => !(c.type & 0x4802040)).map((c) => c.id);
  // names and texts with quotes, accents and other signs first
  ids.sort((a, b) => Number(/['"é&%;]/.test(d.cards.get(b)!.name_en)) - Number(/['"é&%;]/.test(d.cards.get(a)!.name_en)));
  const deck = ids.slice(0, 40).concat(ids.slice(-20)).map((id, i) => loaded(id, i * 11, 10));
  assert.ok(deck.filter((c) => c.mods.length === 10).length > 55);
  const run = inDuel(deck);
  for (const lang of ['vi', 'en'] as const) {
    const { db, files, payload, main } = await write(run, lang);
    assert.equal(main.length, 60);
    assert.equal(new Set(main).size, 60);
    const own = new Map(R.deckCodes(run.deck).map((code, i) => [code, run.deck[i]]));
    assert.deepEqual([...main].sort(), [...own.keys()].sort(), 'the deck file names the cards of the run');
    for (const [code, card] of own) {
      const row = db.prepare('SELECT d.*, t.* FROM datas d JOIN texts t ON t.id=d.id WHERE d.id=?').get(code) as Record<string, any>;
      const view = cardView(d, card, lang);
      const printed = d.cards.get(card.base)!;
      assert.equal(row.alias, card.base);
      assert.equal(row.name, lang === 'en' ? printed.name_en : printed.name_vi, 'the name stays');
      if (printed.type & 1) assert.deepEqual([row.atk, row.def, row.level & 255], [view.atk, view.def, view.level], printed.name_en);
      const lines = card.mods.map((m) => duelModLine(d, card.base, m, lang, run.gold));
      assert.ok(String(row.desc).endsWith('\n' + lines.join('\n')), 'one line for each modifier');
      lines.forEach((l, i) => assert.equal(row[`str${i + 1}`], l.slice(1), 'the texts of effects have no gem mark'));
      assert.ok(!/[\ue000-\ue0ff]|\{[vnc]\}|undefined|NaN/.test(lines.map((l) => l.slice(1)).join('')));
      assert.match(row.str16, /^@mods (\w+=\d+ ?)+$/);
      const script = files.get([...files.keys()].find((k) => k.endsWith(`c${code}.lua`))!)!;
      const list = script.match(/Journey\.Variant\(s,(\d+),\{(.*)\},(\d+)\)/)!;
      assert.equal(Number(list[1]), card.base);
      assert.equal(list[2], card.mods.map((m) => `{"${m.id}",${R.buildDuelPayload(run, d, { slot: 1, language: lang, playerName: 'A' }).variants.find((v) => v.code === code)!.mods.find((x) => x[0] === m.id)![1]}${d.mods.get(m.id)!.grow ? `,${m.n}` : ''}${d.mods.get(m.id)!.cap ? `,${d.mods.get(m.id)!.cap}` : ''}}`).join(','));
    }
    assert.ok(payload.variants.length >= 60);
    db.close();
  }
});

test('more than 15 modifiers on a card: the bot still reads its list, no text is taken for it', { skip }, async () => {
  const card: RunCard = { base: ID.battleOx, mods: Array.from({ length: 18 }, (_, i) => ({ id: i % 2 ? 'last_gasp' : 'brittle', lv: 0 })) };
  const run = inDuel([card, ...d.starter.main.slice(0, 25).map((base) => ({ base, mods: [] }))]);
  const { db } = await write(run, 'en');
  const row = db.prepare('SELECT * FROM texts WHERE id=?').get(R.deckCodes(run.deck)[0]) as Record<string, any>;
  assert.match(row.str15, /^Brittle: /);
  assert.match(row.str16, /^@mods brittle=/);
  assert.equal(row.desc.split('\n').filter((l: string) => /^[\ue000-\ue007]/.test(l)).length, 18);
  db.close();
});

test('strength without end stays inside what the duel engine can count', { skip }, async () => {
  const card: RunCard = { base: ID.battleOx, mods: [{ id: 'devour', lv: 0, n: MOST_GROWN - 10 }, { id: 'veteran_path', lv: 0, n: MOST_GROWN }, { id: 'power', lv: 0 }], grow: { atk: MOST_GROWN, def: 0 } };
  const run = inDuel([card, ...d.starter.main.slice(0, 25).map((base) => ({ base, mods: [] }))]);
  const code = R.deckCodes(run.deck)[0];
  const { db } = await write(run, 'en');
  const row = db.prepare('SELECT * FROM datas WHERE id=?').get(code) as Record<string, any>;
  assert.equal(row.atk, 2 * MOST_GROWN);
  assert.ok(row.atk < 2 ** 31);
  db.close();
  const after = R.applyDuelResult(run, d, { winner: 'player', player_lp: 4000, grow: [[code, 1, 1, 1000, 0], [code, 1, 0, 2 ** 40, 2 ** 40]] }, NOW);
  const c = after.deck.find((x) => x.base === ID.battleOx && x.mods.length)!;
  assert.deepEqual([c.mods[0].n, c.mods[1].n, c.grow], [MOST_GROWN, MOST_GROWN, { atk: MOST_GROWN, def: MOST_GROWN }]);
});
