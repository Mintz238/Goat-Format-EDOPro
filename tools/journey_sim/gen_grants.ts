// For every buff modifier: one card it fits, picked from the cards Journey decks use, for tests_grant.py.
//   node tools/journey_sim/gen_grants.ts > grants.json
import { loadData } from '../../app/test/journey/helper.ts';
import { maxLevelFor, modFits, isExtraDeck, isMonster, cardOf } from '../../app/src/journey/cards.ts';

const d = loadData();
const pool = new Set<number>([...d.starter.main, ...d.starter.extra]);
for (const t of d.templates) [...t.main, ...t.extra].forEach((id) => pool.add(id));
for (const b of [...d.bundles.fusion, ...d.bundles.ritual]) [b.id, ...b.materials, ...b.spells].forEach((id) => pool.add(id));
const ids = [...pool].filter((id) => d.cards.has(id)).sort((a, b) => a - b);
const out: { mod: string; value: number; base: number; where: string }[] = [];
for (const mod of d.modifiers.modifiers.filter((m) => m.kind === 'buff' && !m.no_grant)) {
  // up to 3 different cards per mod
  let n = 0;
  for (const id of ids) {
    if (n >= 3) break;
    if (!modFits(d, mod, id)) continue;
    const lv = maxLevelFor(d, mod, id);
    if (lv < 0) continue;
    const c = cardOf(d, id);
    const where = isMonster(c) ? (isExtraDeck(c) ? 'extra' : 'monster') : 'spell';
    out.push({ mod: mod.id, value: mod.levels[lv].v, base: id, where });
    n++;
  }
}
console.log(JSON.stringify(out));
