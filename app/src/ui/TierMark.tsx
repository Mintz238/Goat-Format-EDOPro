// One look for "how good is it": the tier of a sigil or of a card modifier.
// Its sign is a gem: the more corners, the stronger (triangle, square, pentagon, hexagon). Harmful ones are red.
// Everything here only sets data-tier (a Look); src/styles/tiers.css gives it its colours.
import React from 'react';
import { isDebuff, modifyLine, modTier } from '../journey/cards';
import type { JourneyData, Lang, ModInst, RunCard, Tier } from '../journey/types';
import { foldAt, foldLooks, harmful, lookAs, type Look } from './looks';
export { harmful, lookAs, type Look } from './looks';

export const lookOf = (data: JourneyData, base: number, m: ModInst): Look => lookAs(modTier(data, base, m), isDebuff(data, m));
export const modName = (data: JourneyData, m: ModInst, lang: Lang): string => {
  const d = data.mods.get(m.id);
  return d ? (lang === 'vi' ? d.name_vi : d.name_en) : m.id;
};
const WORD: Record<Tier, { vi: string; en: string }> = {
  C: { vi: 'Thường', en: 'Common' },
  B: { vi: 'Hiếm', en: 'Rare' },
  A: { vi: 'Cực hiếm', en: 'Epic' },
  S: { vi: 'Huyền thoại', en: 'Legendary' },
};
/** The word for a tier, the same as for sigils (env.tiers in environments.json). */
export const lookName = (look: Look, lang: Lang): string => (harmful(look) ? (lang === 'vi' ? 'Có hại' : 'Harmful') : WORD[look as Tier][lang]);

const LOOK_OF: Record<string, Tier> = Object.fromEntries((['B', 'A', 'S'] as const).flatMap((k) => [[WORD[k].vi, k], [WORD[k].en, k]]));
/** A sentence with its tier words in the colours of the tiers. */
export const TierText: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split(/(Cực hiếm|Huyền thoại|Hiếm|Epic|Legendary|Rare)(?= |[,.]|$)/).map((x, i, all) =>
      i % 2 ? (
        <span key={i} style={{ whiteSpace: 'nowrap' }}>
          <mark className="tm-word" data-tier={LOOK_OF[x]}>
            {x}
          </mark>
          {/^[,.]/.exec(all[i + 1] ?? '')?.[0]}
        </span>
      ) : i ? (
        x.replace(/^[,.]/, '')
      ) : (
        x
      ),
    )}
  </>
);

/** A modifier as the card panel writes it. */
export interface ModLine {
  name: string;
  text: string;
  look: Look;
}

/** The gem of a sigil or modifier (public/ui/gems.png, the same pictures as in a duel: tools/make_duel_fx.py). */
export const Gem: React.FC<{ look: Look }> = ({ look }) => <i className="tm-gem" data-gem={look} aria-hidden="true" />;

/** Under the picture of a card: the gems of its modifiers. */
export const Gems: React.FC<{ data: JourneyData; card: RunCard }> = ({ data, card }) => {
  if (!card.mods.length) return null;
  const { show, more, bad } = foldLooks(card.mods.map((m) => lookOf(data, card.base, m)));
  return (
    <span className="tm-gems">
      {show.map((look, i) => (
        <Gem key={i} look={look} />
      ))}
      {more > 0 && <b data-bad={bad || undefined}>+{more}</b>}
    </span>
  );
};

/** The coloured band on top of a sigil or an offer: gem and tier word. */
export const TierBand: React.FC<{ look: Look; children: React.ReactNode }> = ({ look, children }) => (
  <span className="tm-band" data-tier={look}>
    <Gem look={look} />
    <span>{children}</span>
  </span>
);

/** Small coloured label with the name of a modifier. */
export const ModChip: React.FC<{ data: JourneyData; base: number; m: ModInst; lang: Lang; fresh?: boolean }> = ({ data, base, m, lang, fresh }) => (
  <Chip look={lookOf(data, base, m)}>
    {fresh ? '+ ' : ''}
    {modName(data, m, lang)}
  </Chip>
);
/** The label itself, for a modifier or a sigil. */
export const Chip: React.FC<{ look: Look; children: React.ReactNode }> = ({ look, children }) => (
  <span className="tm-chip" data-tier={look}>
    <Gem look={look} />
    <span>{children}</span>
  </span>
);
/** The names under a small card. A card may carry a dozen: `room` of them fit, the rest is a number, so a tile never pushes the
 * buttons under it out of the window. The panel of the chosen card lists them all. */
export const ModChips: React.FC<{ data: JourneyData; card: RunCard; lang: Lang; fresh?: boolean; room?: number }> = ({ data, card, lang, fresh, room = 3 }) => {
  if (!card.mods.length) return null;
  const { show, more, bad } = foldAt(card.mods.map((m) => lookOf(data, card.base, m)), room);
  return (
    <span className="tm-chips" data-room={room}>
      {show.map((i) => (
        <ModChip key={i} data={data} base={card.base} m={card.mods[i]} lang={lang} fresh={fresh} />
      ))}
      {more > 0 && (
        <b className="tm-more" data-bad={bad || undefined} title={card.mods.map((m) => modName(data, m, lang)).join(', ')}>
          +{more}
        </b>
      )}
    </span>
  );
};

/** A modifier in full: tier, name and what it does. `isNew`: the one being offered. */
export const ModRow: React.FC<{ data: JourneyData; base: number; m: ModInst; lang: Lang; isNew?: boolean }> = ({ data, base, m, lang, isNew }) => {
  const look = lookOf(data, base, m);
  return (
    <div className="tm-row" data-tier={look} data-new={isNew || undefined}>
      <b>
        <Gem look={look} />
        <span>{modName(data, m, lang)}</span>
        <small>{lookName(look, lang)}</small>
      </b>
      <span>{modifyLine(data, m, lang)}</span>
    </div>
  );
};
export const ModRows: React.FC<{ data: JourneyData; card: RunCard; lang: Lang }> = ({ data, card, lang }) => (
  <div className="tm-rows">
    {card.mods.map((m, i) => (
      <ModRow key={i} data={data} base={card.base} m={m} lang={lang} />
    ))}
  </div>
);
