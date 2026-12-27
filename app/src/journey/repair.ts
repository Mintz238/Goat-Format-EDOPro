// A saved run may name things this version of the game does not have: after a balance update, or when the player went back
// to an older version. What is not known any more is taken out or replaced, so the run goes on. Pure.

import type { EnemyPlan, EnvInst, JourneyData, JourneyRun, ModInst, ModOffer, RunCard, RunScreen } from './types.ts';
import { cardOf, isExtraDeck, variantKey } from './cards.ts';
import { broadPoolIds, harmIds } from './env.ts';
import { GUESTS } from './camp.ts';
import { parcelDef } from './parcels.ts';
import { puzzleDef } from './puzzles.ts';
import { relicDef } from './relics.ts';
import { sceneDef } from './story.ts';
import { wonderDef } from './wonders.ts';
import { CHAPTERS, REGIONS, regionDef, stageAt } from './world.ts';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isEnv = (v: unknown): v is EnvInst & Obj => isObj(v) && typeof v.id === 'string' && typeof v.tier === 'number';
const isCard = (v: unknown): v is RunCard & Obj => isObj(v) && typeof v.base === 'number' && Array.isArray(v.mods);
const isMod = (v: unknown): v is ModInst & Obj => isObj(v) && typeof v.id === 'string' && typeof v.lv === 'number';

/** Can this version show and go on with the run at all: its chapter and every land it crossed exist? */
export const roadKnown = (run: JourneyRun): boolean =>
  !run.rules || (CHAPTERS.some((c) => c.id === run.rules!.chapter) && (run.stages ?? []).every((s) => REGIONS.some((r) => r.id === s.region)));

/** Makes a saved run fit the data. Returns the same object when nothing had to change. */
export function sanitizeRun(run: JourneyRun, data: JourneyData): JourneyRun {
  const enemies = new Set(data.enemies.enemies.map((e) => e.id));
  const bundles = { fusion: new Set(data.bundles.fusion.map((b) => b.id)), ritual: new Set(data.bundles.ritual.map((b) => b.id)) };
  const card = (c: unknown) => !isCard(c) || data.cards.has(c.base);
  /** may this member of a list stay? */
  const known = (v: unknown): boolean => {
    if (!isObj(v)) return true;
    if (isMod(v)) return data.mods.has(v.id);
    if (isEnv(v)) return data.envDefs.has(v.id) && (v.cards ?? []).every((id) => data.cards.has(id));
    if (isMod(v.mod) && !data.mods.has(v.mod.id)) return false; // offers and gifts of a modifier
    if (isEnv(v.env) && ('rerolled' in v || 'kind' in v) && !data.envDefs.has(v.env.id)) return false; // first sigils, gifts
    if ((v.kind === 'fusion' || v.kind === 'ritual') && typeof v.id === 'number') return bundles[v.kind].has(v.id);
    return card(v) && card(v.card) && card(v.result);
  };
  const fixLevel = <K extends 'lv' | 'tier'>(v: Obj & Record<K, number>, k: K, count: number | undefined) => {
    const n = count === undefined ? v[k] : Math.max(0, Math.min(count - 1, v[k]));
    return n === v[k] ? v : { ...v, [k]: n };
  };
  const walk = (v: unknown, key = ''): unknown => {
    if (Array.isArray(v)) {
      const out = v.filter(known).map((x) => walk(x));
      return out.length === v.length && out.every((x, i) => x === v[i]) ? v : out;
    }
    if (!isObj(v)) return key === 'enemyId' && typeof v === 'string' && !enemies.has(v) ? data.enemies.pools.fight[0] : v;
    if (isMod(v)) return fixLevel(v, 'lv', data.mods.get(v.id)?.levels.length);
    if (isEnv(v)) {
      if (!data.envDefs.has(v.id)) return { id: (key === 'harm' ? harmIds : broadPoolIds)(data)[0], tier: Math.max(0, Math.min(3, v.tier)) };
      return fixLevel(v, 'tier', data.envDefs.get(v.id)!.values.length);
    }
    let copy: Obj | null = null;
    for (const k of Object.keys(v)) {
      const w = walk(v[k], k);
      if (w === v[k]) continue;
      copy ??= { ...v };
      copy[k] = w;
    }
    return copy ?? v;
  };
  const out = walk(run) as JourneyRun;
  const next: JourneyRun = { ...out };
  let changed = out !== run;
  const set = <K extends keyof JourneyRun>(k: K, v: JourneyRun[K]) => {
    changed = true;
    if (v === undefined) delete next[k];
    else next[k] = v;
  };

  const queue = (next.queue ?? []).map((s) => fixScreen(s, next, data));
  if (queue.some((s, i) => s !== next.queue![i])) set('queue', queue.filter((s): s is RunScreen => !!s));
  const screen = fixScreen(next.screen, next, data);
  if (screen !== next.screen) {
    const [waiting, ...rest] = next.queue ?? [];
    set('screen', screen ?? waiting ?? { type: 'map' });
    if (!screen && next.queue) set('queue', rest);
  }
  if (next.relics?.some((r) => !relicDef(r.id))) set('relics', next.relics.filter((r) => relicDef(r.id)));
  if (next.nemesis && (!enemies.has(next.nemesis.id) || !next.nemesis.cards.length)) set('nemesis', undefined);
  if (next.ally && !enemies.has(next.ally)) set('ally', undefined);
  if (next.stolen && !data.cards.has(next.stolen.base)) set('stolen', undefined);
  if (next.post?.now && !parcelDef(next.post.now)) set('post', { asked: next.post.asked, seen: next.post.seen });
  if (next.stages?.some((s) => !enemies.has(s.boss))) set('stages', next.stages.map((s) => (enemies.has(s.boss) ? s : { ...s, boss: regionDef(s.region).bosses[0] })));
  // a duel needs a Main Deck; while the packs are opened it may still be empty
  if (!next.deck.some((c) => !isExtraDeck(cardOf(data, c.base))) && ![next.screen, ...(next.queue ?? [])].some((s) => s.type === 'start_pack')) set('deck', [...next.deck, ...spare(data)]);
  return changed ? next : run;
}

const spare = (data: JourneyData): RunCard[] => data.starter.main.map((base) => ({ base, mods: [] }));

/** The screen without what is not known; null when nothing is left to do on it. */
function fixScreen(s: RunScreen, run: JourneyRun, data: JourneyData): RunScreen | null {
  const first = { env: { id: broadPoolIds(data)[0], tier: 0 }, rerolled: true };
  // an "add a mod" offer is for a card of the deck exactly as it is
  const keys = new Set(run.deck.map(variantKey));
  const inDeck = (offers: ModOffer[]) => (offers.every((o) => keys.has(o.key)) ? offers : offers.filter((o) => keys.has(o.key)));
  const foe = (e: EnemyPlan): EnemyPlan => (e.main.length >= 20 ? e : { ...e, main: [...e.main, ...spare(data)] });
  switch (s.type) {
    case 'duel': {
      const enemy = foe(s.enemy);
      return enemy === s.enemy ? s : { ...s, enemy };
    }
    case 'second_chance': {
      const enemy = foe(s.duel.enemy);
      return enemy === s.duel.enemy ? s : { ...s, duel: { ...s.duel, enemy } };
    }
    case 'ransom': {
      const enemy = s.retry && foe(s.retry.enemy);
      return !enemy || enemy === s.retry!.enemy ? s : { ...s, retry: { ...s.retry!, enemy } };
    }
    case 'rest': {
      const offers = inDeck(s.offers);
      return offers === s.offers ? s : { ...s, offers };
    }
    case 'shop': {
      const modOffers = inDeck(s.modOffers);
      return modOffers === s.modOffers ? s : { ...s, modOffers };
    }
    case 'camp':
      return GUESTS[s.soul] ? s : null;
    case 'parcel':
      return parcelDef(s.id) ? s : null;
    case 'wonder':
      return wonderDef(s.region) ? s : null;
    case 'story':
      return sceneDef(s.scene) ? s : null;
    case 'hatch':
      return data.cards.has(s.card.base) ? s : null;
    case 'event': {
      const ev = data.events.find((e) => e.id === s.eventId);
      if (!ev || (s.choice !== null && !ev.choices[s.choice])) return null;
      if (s.pick?.action !== 'add_mod') return s;
      const offers = inDeck(s.pick.offers ?? []);
      return !offers.length ? { ...s, pick: null } : offers === s.pick.offers ? s : { ...s, pick: { ...s.pick, offers } };
    }
    case 'game':
      return [...s.game.cards, ...(s.game.options ?? []).flat(), ...(s.game.prize ?? [])].every((id) => data.cards.has(id)) && (!s.game.puzzle || puzzleDef(s.game.puzzle)) ? s : null;
    case 'fusion_shop':
      return s.bundles.length ? s : null;
    case 'env_pick':
    case 'reward':
      return s.offers.length ? s : null;
    case 'friend_pick':
      return s.cards.length ? s : null;
    case 'blessing':
      return s.cards.every((id) => data.cards.has(id)) ? s : { ...s, cards: s.cards.filter((id) => data.cards.has(id)) };
    case 'relic_pick': {
      const offers = s.offers.filter((id) => relicDef(id));
      return offers.length === s.offers.length ? s : offers.length ? { ...s, offers } : null;
    }
    case 'crossroads': {
      const offers = s.offers.filter((id) => REGIONS.some((r) => r.id === id));
      if (offers.length === s.offers.length) return s;
      const chapter = CHAPTERS.find((c) => c.id === run.rules?.chapter);
      return { ...s, offers: offers.length ? offers : (chapter && stageAt(chapter, run.stages?.length ?? 0)?.pool.slice(0, 2)) ?? [REGIONS[0].id] };
    }
    case 'start_pack': {
      const offers = s.offers.filter((id) => data.packs.some((p) => p.id === id));
      if (offers.length === s.offers.length) return s;
      return { ...s, offers: offers.length ? offers : data.packs.slice(0, 3).map((p) => p.id), openedIndex: undefined };
    }
    case 'start_gift': {
      const ok = s.combos.filter((c) => c.options.length && data.packs.some((p) => p.id === c.pack));
      if (ok.length === s.combos.length) return s;
      const left = s.combos.slice(s.index).filter((c) => ok.includes(c));
      return left.length ? { ...s, combos: left, index: 0 } : { type: 'start_env', slots: [first] };
    }
    case 'start_env':
      return s.slots.length ? s : { ...s, slots: [first] };
    default:
      return s;
  }
}
