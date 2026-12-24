// Plays whole Journey runs on autopilot (every duel counts as won) and writes the payload of every duel met
// on the way as JSON, for pace.py:  node tools/journey_sim/gen_runs.ts <runs> [seed] [chapter[:darkness]|-] [pack] > duels.json
// With a chapter the runs are runs of the lands (souls in turn, no perks), else the classic journey.
// With a pack (data/journey/packs.json) the player opens that pack six times and takes the cards and sigils that go
// with it, for archetypes.py. Two more players: `naive` opens other packs all the time and takes anything, `advised` does what
// the game advises (the pack that fits best or makes a formula, the card that helps the deck most).
// The player's deck, mods, sigils, LP and max LP grow the way a real run grows them: rewards are picked at
// random, rests heal when low (else add a mod), shops buy max LP and a mod when affordable.
import { loadData } from '../../app/test/journey/helper.ts';
import * as R from '../../app/src/journey/run.ts';
import { deckCodes } from '../../app/src/journey/run.ts';
import { RULE_BASE } from '../../app/src/journey/env.ts';
import { makeRng } from '../../app/src/journey/rng.ts';
import { runData } from '../../app/src/journey/tune.ts';
import { SOULS } from '../../app/src/journey/heroes.ts';
import { step as walk, NOW } from '../../app/test/journey/walker.ts';
import type { JourneyRun } from '../../app/src/journey/types.ts';

const plain = loadData();
let d = plain;
const [chapter, level] = (process.argv[4] ?? '-').replace(/^-$/, '').split(':');
const runs = Number(process.argv[2] ?? 10);
const seed0 = Number(process.argv[3] ?? 1);
const out: unknown[] = [];
const MIXED = ['naive', 'advised'];
const mixed = MIXED.includes(process.argv[5]) ? process.argv[5] : undefined;
const advised = mixed === 'advised';
const Y = advised ? await import('../../app/src/journey/synergy.ts') : null;
const pack = process.argv[5] && !mixed ? plain.packs.find((p) => p.id === process.argv[5]) : undefined;
if (process.argv[5] && !pack && !mixed) throw new Error(`no pack ${process.argv[5]}`);
const packRace = pack?.sigil ? plain.envDefs.get(pack.sigil)?.race ?? 0 : 0;
const ownSigils = new Set<string>(pack ? [...(pack.sigils ?? []), ...(pack.sigil ? [pack.sigil] : []), ...plain.traits.filter((t) => pack.traits.includes(t.id)).map((t) => t.sigil)] : []);
/** How well a card goes with the pack (0-3), and its tier: what a player who builds this deck takes. */
const cardFit = (o: { card: { base: number }; tier: string }) => {
  const c = plain.cards.get(o.card.base);
  const own = pack!.cards.includes(o.card.base) || (packRace && c && c.type & 1 && c.race & packRace);
  return (own ? 3 : 0) + ['C', 'B', 'A', 'S'].indexOf(o.tier) * 0.9;
};
/** The same for a mixed deck: how much the card helps it. */
const cardHelp = (run: JourneyRun) => {
  const check = Y!.deckCheck(plain, run.deck);
  const bridge = Y!.bridgeCards(plain, run.packPicks ?? []);
  return (o: { card: { base: number }; tier: string }) => Y!.fitScore(plain, run.deck, check, bridge, o.card.base) + ['C', 'B', 'A', 'S'].indexOf(o.tier) * 2;
};
const packHelp = (run: JourneyRun) => (id: string) => {
  if (!run.deck.length) return plain.packs.find((p) => p.id === id)!.easy ? 1 : 0;
  const f = Y!.packFit(plain, plain.packs.find((p) => p.id === id)!, run.deck);
  return f.fits / f.of + (Y!.formulasWith(plain, run.packPicks ?? [], id).length ? 0.6 : 0);
};
const best = <T>(xs: T[], fit: (x: T) => number, r: () => number): number => {
  const v = xs.map((x) => fit(x) + r() * 0.5);
  return v.indexOf(Math.max(...v));
};
const FIGHTS = new Set(['fight', 'elite', 'boss']);
const PREFER = ['fight', 'elite', 'boss', 'rest', 'shop'];

const tryDo = (run: JourneyRun, f: (r: JourneyRun) => JourneyRun): JourneyRun => {
  try {
    return f(run);
  } catch {
    return run;
  }
};

/** What a duel feeds to the growing modifiers and sigils: a card is seen in about 4 duels of 10 and then works once or twice. */
function guessGrowth(run: JourneyRun, rng: ReturnType<typeof makeRng>): number[][] {
  const grow: number[][] = [];
  deckCodes(run.deck).forEach((code, i) => {
    run.deck[i].mods.forEach((m, j) => {
      const def = d.mods.get(m.id)!;
      if (!def.grow || def.on_win || rng.next() > 0.4) return;
      const v = m.id === 'soul_eater' ? 700 : m.id === 'bloodlust' ? 1200 : 0; // these two give a share of an ATK or of the damage
      const x = v ? (v * def.levels[m.lv].v) / 100 : def.levels[m.lv].v;
      grow.push([code, i + 1, j + 1, Math.floor(x * rng.int(1, 2)), 0]);
    });
  });
  run.env.forEach((e, i) => {
    const def = d.envDefs.get(e.id)!;
    if (def.grow && !def.on_win) grow.push([RULE_BASE + 1 + i, 0, -1, e.id === 'B145' ? 12 : def.values[e.tier] * rng.int(2, 5), 0]);
  });
  return grow;
}

for (let n = 0; n < runs; n++) {
  const seed = seed0 + n;
  const rng = makeRng(seed * 977 + 5);
  let run = chapter ? R.newRun(plain, seed, NOW, { rules: { chapter, level: Number(level ?? 0), soul: SOULS[n % SOULS.length].id, perks: {} } }) : R.newRun(plain, seed);
  d = runData(plain, run);
  const had = new Set<string>();
  while (run.screen.type === 'start_pack') {
    if (pack && !run.screen.offers.includes(pack.id)) run.screen.offers[0] = pack.id; // round 1 can be rolled until it shows up
    const pick = (offers: string[]) => {
      if (pack) return offers.indexOf(pack.id);
      if (advised) return best(offers, packHelp(run), rng.next);
      // a pack that is not open yet, else the draft would be a small combo by chance
      const fresh = mixed ? offers.map((id, i) => ({ id, i })).filter((x) => !had.has(x.id)) : [];
      return fresh.length ? rng.pick(fresh).i : rng.int(0, offers.length - 1);
    };
    const at = pick(run.screen.offers);
    had.add(run.screen.offers[at]);
    run = R.packNext(R.packOpen(run, d, at), d);
  }
  while (run.screen.type === 'start_gift') run = R.giftPick(run, d, rng.int(0, run.screen.combos[run.screen.index].options.length - 1));
  if (run.screen.type === 'start_env') run = R.startPick(run, pack ? best(run.screen.slots, (x) => (ownSigils.has(x.env.id) ? 1 : 0), rng.next) : rng.int(0, 2));
  for (let step = 0; step < 400 && run.screen.type !== 'over'; step++) {
    d = runData(plain, run);
    const s = run.screen;
    const before = run;
    if (['crossroads', 'relic_pick', 'blessing', 'game', 'second_chance', 'story'].includes(s.type)) {
      run = walk(run, d, rng);
      continue;
    }
    switch (s.type) {
      case 'map': {
        const nodes = R.availableNodes(run);
        if (!nodes.length) {
          step = 1e9;
          break;
        }
        const liked = nodes.filter((x) => PREFER.includes(x.kind));
        const fights = liked.filter((x) => FIGHTS.has(x.kind));
        const pool = fights.length && rng.next() < 0.75 ? fights : liked.length ? liked : nodes;
        run = R.enterNode(run, d, rng.pick(pool).id);
        break;
      }
      case 'duel': {
        const p = R.buildDuelPayload(run, d, { slot: 0, language: 'en', playerName: 'P' });
        out.push({
          run: seed,
          pack: pack?.id ?? mixed,
          floor: s.enemy.floor,
          kind: s.enemy.kind,
          final: !!s.enemy.final,
          chapter: run.rules?.chapter,
          soul: run.rules?.soul,
          depth: s.enemy.depth ?? s.enemy.floor,
          special: !!s.enemy.special,
          enemy: s.enemy.enemyId,
          botAi: p.botAi,
          difficulty: p.botDifficulty,
          playerLp: p.playerLp,
          playerCap: p.playerLpCap,
          botLp: p.botLp,
          hand0: 5 + p.playerHandBonus,
          hand1: 5 + p.botHandBonus,
          variants: p.variants.map((v) => ({ code: v.code, base: v.base, mods: v.mods, stats: v.stats })),
          main0: p.mainIds,
          extra0: p.extraIds,
          main1: p.botDeckIds.main,
          extra1: p.botDeckIds.extra,
          rules0: [...p.playerRules, ...p.systemRules].map((r) => [r.env, r.value, r.data ?? null, r.n ?? 0]),
          rules1: p.botRules.map((r) => [r.env, r.value, r.data ?? null, r.n ?? 0]),
          env0: run.env,
          env1: s.enemy.env,
        });
        // a won duel that cost a share of the LP (an average-looking duel)
        const left = Math.max(Math.floor(run.maxLp * 0.3), p.playerLp - Math.floor(p.playerLp * (0.1 + rng.next() * 0.25)));
        run = R.applyDuelResult(R.markDuelStarted(run), d, { winner: 'player', player_lp: left, turns: 12, damage_dealt: p.botLp, grow: guessGrowth(run, rng) });
        break;
      }
      case 'reward':
        run = R.takeReward(run, d, pack || advised ? best(s.offers, pack ? cardFit : cardHelp(run), rng.next) : rng.int(0, s.offers.length - 1));
        break;
      case 'env_pick':
        run = R.pickEnv(run, s.offers.length ? (pack ? best(s.offers, (e) => (ownSigils.has(e.id) ? 1 : 0), rng.next) : rng.int(0, s.offers.length - 1)) : null);
        break;
      case 'core_reward':
        run = R.coreTake(run);
        break;
      case 'rest':
        if (s.done?.length) {
          run = R.leaveNode(run); // two things at one fire (a relic): the lab does one
          break;
        }
        run = run.lp < run.maxLp * 0.6 || !s.offers.length ? R.restHeal(run, d) : R.restAddMod(run, 0);
        break;
      case 'shop':
        run = tryDo(run, (r) => R.shopBuyLp(r, d));
        run = tryDo(run, (r) => R.shopAddMod(r, d, 0));
        if (pack || advised) {
          const fit = pack ? cardFit : cardHelp(run);
          run = tryDo(run, (r) => R.shopBuyCard(r, d, best((r.screen as typeof s).cards, (o) => (o.sold ? -9 : fit(o)), rng.next)));
          run = tryDo(run, (r) => R.shopBuyEnv(r, d));
        }
        run = R.leaveNode(run);
        break;
      case 'event': {
        if (s.choice === null) {
          for (let c = 0; c < 4 && run.screen.type === 'event' && (run.screen as typeof s).choice === null; c++)
            run = tryDo(run, (r) => R.eventChoose(r, d, c));
        }
        const e = run.screen;
        if (e.type === 'event' && e.pick) {
          const pick = e.pick;
          if (pick.action === 'add_mod') run = tryDo(run, (r) => R.eventAddMod(r, 0));
          else run = tryDo(run, (r) => R.eventPick(r, d, Array.from({ length: pick.count }, (_, i) => i)));
        }
        run = tryDo(run, R.leaveNode);
        break;
      }
      case 'ransom':
        run = R.ransomContinue(run);
        break;
      default:
        run = tryDo(run, (r) => walk(r, d, rng)); // parcels, guests, wonders, revenge ...: at random
    }
    if (run === before && run.screen.type !== 'over') {
      console.error('stuck', seed, run.screen.type); // give up on this run
      break;
    }
  }
}
console.log(JSON.stringify(out));
