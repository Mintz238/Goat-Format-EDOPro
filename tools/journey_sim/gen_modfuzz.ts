// Random decks out of the whole card pool, every card with several modifiers that fit it, for fuzz_mods.py:
//   node tools/journey_sim/gen_modfuzz.ts <count> <seed> [modifier ids, comma separated: every card that can take one gets it] [sigils per side]
import { loadData } from '../../app/test/journey/helper.ts';
import { makeRng } from '../../app/src/journey/rng.ts';
import { poolIds, harmIds, enemyOnlyIds, envDef, ruleCards } from '../../app/src/journey/env.ts';
import { maxLevelFor, modFits, isExtraDeck, isToken, cardOf, duelModValue } from '../../app/src/journey/cards.ts';

const d = loadData();
const count = Number(process.argv[2] ?? 20);
const rng = makeRng(Number(process.argv[3] ?? 1));
const wanted = (process.argv[4] ?? '').split(',').filter(Boolean);
const sigils = Number(process.argv[5] ?? 0);
const all = [...d.cards.keys()].filter((id) => !isToken(cardOf(d, id)));
const mods = d.modifiers.modifiers;
const main = all.filter((id) => !isExtraDeck(cardOf(d, id)));
const extra = all.filter((id) => isExtraDeck(cardOf(d, id)));
let deck: number[] = [];
let side: number[] = [];
const draw = (n: number, from: 'main' | 'extra') => {
  const out: number[] = [];
  while (out.length < n) {
    if (from === 'main') {
      if (!deck.length) deck = rng.shuffle(main);
      out.push(deck.pop()!);
    } else {
      if (!side.length) side = rng.shuffle(extra);
      out.push(side.pop()!);
    }
  }
  return out;
};
const out = [];
for (let n = 0; n < count; n++) {
  const variants: { base: number; mods: [string, number, number?][] }[] = [];
  const sides = [0, 1].map((p) => {
    const make = (id: number) => {
      if (!wanted.length && rng.int(0, 4) === 0) return id; // some cards stay as they are (a card name can only be declared for these)
      const fits = mods.filter((m) => !(p === 1 && m.player_only) && modFits(d, m, id) && maxLevelFor(d, m, id) >= 0);
      const have = new Set<string>();
      const list: [string, number, number?][] = [];
      const put = (m: (typeof mods)[number]) => {
        if (m.once && have.has(m.id)) return;
        have.add(m.id);
        const v = duelModValue(d, { id: m.id, lv: rng.int(0, maxLevelFor(d, m, id)) }, 3000);
        if (m.grow) list.push([m.id, v, rng.pick([0, 500, 120000])]);
        else list.push([m.id, v]);
      };
      for (const m of fits) if (wanted.includes(m.id)) put(m);
      const k = rng.pick([1, 2, 3, 5, 10]);
      for (let i = 0; i < k && fits.length; i++) put(rng.pick(fits));
      if (!list.length) return id;
      variants.push({ base: id, mods: list });
      return 1_900_000_000 + variants.length;
    };
    return { main: draw(40, 'main').map(make), extra: draw(10, 'extra').map(make) };
  });
  // Legacy and Blessing (B50, B51) need rows for what they hand out: fuzz.py has them
  const rules = [0, 1].map((p) => {
    const ids = rng.shuffle([...poolIds(d), ...harmIds(d), ...(p ? enemyOnlyIds(d) : [])]).filter((id) => id !== 'B50' && id !== 'B51').slice(0, sigils);
    const list = ids.map((id) => ({ id, tier: rng.int(0, envDef(d, id).values.length - 1) }));
    return ruleCards(d, list, p ? 'enemy' : 'player', 'en').map((r) => [r.env, r.value, r.data ?? null, r.n ?? 0]);
  });
  out.push({ n, rules0: rules[0], rules1: rules[1], variants, deck0: [...sides[0].main, ...sides[0].extra], deck1: [...sides[1].main, ...sides[1].extra] });
}
console.log(JSON.stringify(out));
