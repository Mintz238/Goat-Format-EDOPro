// The rooms of a run in the themed interfaces: a scene cut from a card's artwork, the text, big choices.
// The parts are laid out by src/styles/themes-rooms.css, differently in each interface; the rules stay in src/journey.
import { lpNum } from '../utils/num';
import React from 'react';
import { Icon, IconName } from './icons';
import { lookAs, TierBand, TierText } from './TierMark';
import type { EventEffect, Tier } from '../journey/types';

/** Artwork (a card id) of each room and of each event. */
export const SCENES: Record<string, number> = {
  intro: 47355498, // Necrovalley
  pack: 42664989, // Card of Sanctity
  start_env: 72405967, // Royal Tribute
  start_gift: 63571750, // Pharaoh's Treasure
  ransom: 89405199, // Greed
  core_reward: 95638658, // Shooting Star Bow
  env_pick: 72405967,
  field: 18161786, // Mystic Plasma Zone
  trial: 25833572, // Gate Guardian
  trial_reward: 63571750,
  altar: 69035382, // Contract with the Abyss
  rest: 76103675, // Sparks
  shop: 32362575, // Magical Merchant
  fusion_shop: 24094653, // Polymerization
  won: 56433456, // The Sanctuary in the Sky
  lost: 97077563, // Call of the Haunted
};
const EVENT_SCENES: Record<string, number> = {
  mirror_shrine: 17653779,
  blood_pact: 56948373,
  wandering_merchant: 32362575,
  healing_spring: 22702055,
  gamblers_table: 74137509,
  forgotten_grave: 97077563,
  trial_of_purity: 7512044,
  cursed_chest: 63571750,
  devils_bargain: 30606547,
  duelists_spirit: 97342942,
  wounded_duelist: 70828912,
  sigil_stone: 22046459,
  sigil_smith: 90928333,
  purifying_light: 72302403,
  old_exorcist: 41142615,
  whispering_well: 4206964,
  dice_demon: 126218,
  black_market: 85562745,
  master_smith: 98495314,
  training_ground: 71044499,
  forbidden_library: 70791313,
  champion_tomb: 65830223,
  fusion_alchemist: 24094653,
  ritual_priest: 83746708,
  chaos_vortex: 5318639,
  card_trader: 12183332,
  life_fountain: 35346968,
  blood_sigil: 98495314,
  beggar: 70368879,
  bandits: 63789924,
  treasure_map: 17092736,
  sleeping_dragon: 92408984,
  memory_pool: 53129443,
  cursed_idol: 29549364,
  twin_shadow: 22359980,
  fortune_shrine: 83764718,
  campfire_tales: 46918794,
  plague_village: 19523799,
  war_banner: 93016201,
  hermit: 87430998,
  oracle: 58577036,
  soul_forge: 46130346,
  sigil_thief: 63789924,
  collector: 68170903,
  crossroads: 62966332,
  rusty_chains: 1248895,
  hungry_ghost: 33508719,
};
export const eventScene = (id: string): number => EVENT_SCENES[id] ?? 47355498;

/** The artwork part of a card picture (421 x 614, its art box about 321 wide from x 50, y 110). */
export const Art: React.FC<{ id: number; className?: string; top?: boolean }> = ({ id, className = '', top }) => (
  <div className={`ur-pic ${className}`}>
    <svg viewBox="51 111 319 319" preserveAspectRatio={top ? 'xMidYMin slice' : 'xMidYMid slice'} aria-hidden="true">
      <image href={`goat://pics/${id}.jpg`} width="421" height="614" preserveAspectRatio="none" />
    </svg>
  </div>
);

/** A room: scene, title, text, choices and, at the bottom, the way out. `wide`: three or more columns of content. */
export const Room: React.FC<{
  kind: string;
  art: number;
  title: React.ReactNode;
  text?: React.ReactNode;
  note?: React.ReactNode;
  foot?: React.ReactNode;
  wide?: boolean;
  children?: React.ReactNode;
}> = ({ kind, art, title, text, note, foot, wide, children }) => (
  <section className="ur-room" data-room={kind} data-wide={wide ? 1 : undefined}>
    <div className="ur-art">
      <Art id={art} />
    </div>
    <h1 className="ur-title">{title}</h1>
    {text ? <p className="ur-text">{text}</p> : null}
    <div className="ur-body">
      {note}
      {children}
    </div>
    {foot ? <div className="ur-foot">{foot}</div> : null}
  </section>
);

/** The picture of an event's choice: what the player gets out of it, or what it takes when there is nothing to get. */
export const effectIcon = (e: EventEffect): IconName => {
  const has = (...keys: (keyof EventEffect)[]) => keys.some((k) => e[k] !== undefined);
  if (!Object.keys(e).length) return 'exit';
  if (has('chance', 'coin')) return 'dice';
  if (has('env_random', 'env_choose', 'env_upgrade')) return 'sigil';
  if (has('add_mod_random', 'add_mod_choose')) return 'gem';
  if (has('bundle')) return 'swirl';
  if (has('duplicate_card', 'random_card', 'reward_tier')) return 'cards';
  if (has('env_cleanse', 'cleanse_card')) return 'shine';
  if (has('transform_card')) return 'swap';
  if (has('gain_gold')) return 'coin';
  if (has('heal_pct') || (e.max_lp ?? 0) > 0) return 'heart';
  if (has('remove_card')) return 'fire';
  if (has('lose_pct', 'lose_cards', 'harm_random', 'debuff_random', 'cursed_card', 'env_lose', 'max_lp')) return 'curse';
  return 'coin';
};

export interface Option {
  key: string;
  icon: IconName;
  title: React.ReactNode;
  note?: React.ReactNode;
  /** why it cannot be chosen */
  why?: string;
  disabled?: boolean;
  tone?: 'main' | 'danger' | 'plain' | 'leave';
  onClick: () => void;
}
export const Options: React.FC<{ list: Option[] }> = ({ list }) => (
  <div className="ur-opts" data-n={list.length}>
    {list.map((o, i) => (
      <button key={o.key} className={`ur-opt ${o.tone ?? 'plain'}`} data-journey={o.key} disabled={o.disabled || !!o.why} onClick={o.onClick}>
        <i>
          <Icon name={o.icon} size={24} />
          <u>{i + 1}</u>
        </i>
        <span>
          <b>{typeof o.title === 'string' ? <TierText text={o.title} /> : o.title}</b>
          {o.note && <small>{o.note}</small>}
          {o.why && <em>{o.why}</em>}
        </span>
      </button>
    ))}
  </div>
);

/** "Another one, please": the same button wherever something can be swapped for another. `left`: how many times still. */
export const RollBtn: React.FC<{ dj: string; label: string; done?: string; left?: number; used?: boolean; onClick: () => void }> = ({ dj, label, done, left, used, onClick }) => (
  <button className="tm-roll" data-journey={dj} disabled={used} onClick={onClick}>
    <Icon name={used ? 'check' : 'update'} size={17} />
    <span>{used ? (done ?? label) : label}</span>
    {!used && left !== undefined && <em>{left}</em>}
  </button>
);

/** One sigil: its tier on the band, name, effect, then what can be done with it. */
export const Sigil: React.FC<{ id: string; tier: Tier; tierName: string; name: string; count?: number; text: string; harm?: boolean; harmName?: string; children?: React.ReactNode }> = (p) => (
  <article className={`ur-sigil ${p.harm ? 'harm' : ''}`} data-env={p.id} data-tier={lookAs(p.tier, !!p.harm)}>
    <TierBand look={lookAs(p.tier, !!p.harm)}>
      {(p.harm && p.harmName) || p.tierName}
    </TierBand>
    <b className="nm">
      {p.name}
      {p.count && p.count > 1 ? ` ×${p.count}` : ''}
    </b>
    <p>{p.text}</p>
    {p.children}
  </article>
);

export const Stats: React.FC<{ rows: [string, React.ReactNode][] }> = ({ rows }) => (
  <dl className="ur-stats" data-n={rows.length}>
    {rows.map(([k, v]) => (
      <div key={k}>
        <dd>{typeof v === 'number' ? lpNum(v) : v}</dd>
        <dt>{k}</dt>
      </div>
    ))}
  </dl>
);

/** A shop's service: icon, what it does, price. */
export const Service: React.FC<{ dj: string; icon: IconName; label: string; price: React.ReactNode; note?: string; disabled: boolean; onClick: () => void }> = (p) => (
  <button className="ur-serv" data-journey={p.dj} disabled={p.disabled} onClick={p.onClick}>
    <Icon name={p.icon} size={20} />
    <span>
      <b>{p.label}</b>
      {p.note && <small>{p.note}</small>}
    </span>
    <em>{p.price}</em>
  </button>
);

/** Price with the coin icon. */
export const Gold: React.FC<{ n: React.ReactNode }> = ({ n }) => (
  <span className="ur-gold">
    {typeof n === 'number' ? lpNum(n) : n}
    <Icon name="coin" size={15} />
  </span>
);

export interface PackView {
  id: string;
  name: string;
  /** on top of the tile: the pack that fits best */
  ribbon: React.ReactNode;
  /** how it plays, how well it fits the deck, the formula it completes */
  ties: React.ReactNode;
  chips: React.ReactNode;
  art: React.ReactNode;
  opened: number;
}
export const PackDraft: React.FC<{
  title: string;
  progress: React.ReactNode;
  tools?: React.ReactNode;
  packs: PackView[];
  open: string;
  seeInside: string;
  onOpen: (i: number) => void;
  onInspect: (i: number) => void;
}> = ({ title, progress, tools, packs, open, seeInside, onOpen, onInspect }) => (
  <section className="ur-draft">
    <div className="ur-bar">
      <h1>{title}</h1>
      {tools}
    </div>
    {progress}
    <div className="ur-packs" data-n={packs.length}>
      {packs.map((p, i) => (
        <article key={p.id} data-journey={`pack-${i}`}>
          <button className="see" data-journey={`pack-view-${i}`} aria-label={seeInside} onClick={() => onInspect(i)}>
            {p.art}
            <span className="eye">
              <Icon name="look" size={16} />
            </span>
            {p.opened > 0 && <span className="cnt">×{p.opened}</span>}
          </button>
          <b className="name">{p.name}</b>
          {p.ribbon}
          {p.ties}
          <div className="chips">{p.chips}</div>
          <button className="u-cta" data-journey={`pack-open-${i}`} onClick={() => onOpen(i)}>
            {open}
          </button>
        </article>
      ))}
    </div>
  </section>
);
