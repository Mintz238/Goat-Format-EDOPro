import React, { useLayoutEffect, useRef, useState } from 'react';
import { CardEntry, Finish, Language, Rarity } from '../types';
import { UI_TEXT } from '../i18n';
import { getCardLimit, isMonsterCard } from '../utils/deckRules';
import {
  getArtRarity,
  getAttrIconPath,
  getCardKindTag,
  getCardVisualBadge,
  getMonsterKind,
  getRaceIcon,
  getShimmerJitterVars,
  getSpellTrapIcon,
  STAT_ICONS,
} from '../utils/rarity';
import { CardArtwork } from './CardArtwork';
import { FoilLayer } from './FoilLayer';
import { Gem, type ModLine } from '../ui/TierMark';
import { foilPointerProps } from '../utils/foilPointer';
import { Icon } from '../ui/icons';

interface Props {
  card: CardEntry | null;
  artId?: number;
  rarityOverride?: Rarity;
  finish?: Finish;
  language: Language;
  allowForbidden: boolean;
  compactVertical?: boolean;
  actions?: React.ReactNode;
  /** Journey modifier effects, shown in their own box under the effect text */
  modLines?: ModLine[];
  /** Disable gacha rarity foil/badge (used in Journey mode). */
  hideRarity?: boolean;
  /** Glow colour for Journey modified cards. */
  modGlowTier?: 'C' | 'B' | 'A' | 'S' | null;
}

/** The colour family of a card: styles/card-panel.css paints the name band and the edges with it. */
export function cardLook(card: CardEntry): string {
  if (card.id === 10000000) return 'obelisk';
  if (card.id === 10000010) return 'ra';
  if (card.id === 10000020) return 'slifer';
  if ((card.type & 0x2) !== 0) return 'spell';
  if ((card.type & 0x4) !== 0) return 'trap';
  if ((card.type & 0x40) !== 0) return 'fusion';
  if ((card.type & 0x80) !== 0) return 'ritual';
  return (card.type & 0x20) !== 0 ? 'effect' : 'normal';
}

/** A box that scrolls its text and shows a "more below" hint while the end is out of sight. */
export const ScrollText: React.FC<{ className?: string; style?: React.CSSProperties; hintColor?: string; children: React.ReactNode }> = ({ className = '', style, hintColor, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const check = () => {
    const el = ref.current;
    if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
  };
  useLayoutEffect(() => {
    check();
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  });
  return (
    <div className="cdp-scroll" style={hintColor ? { ['--fade' as string]: hintColor } : undefined}>
      <div ref={ref} className={`cdp-text ${className}`} onScroll={check} style={style}>
        <div>{children}</div>
      </div>
      {more && (
        <i className="cdp-more" aria-hidden="true">
          <Icon name="next" size={15} />
        </i>
      )}
    </div>
  );
};

/** One card, large: name band in the colour of its kind, picture beside its values, the text below. */
export const CardDetailPanel: React.FC<Props> = ({
  card,
  artId,
  rarityOverride,
  language,
  allowForbidden,
  compactVertical = false,
  actions,
  modLines,
  hideRarity = false,
  modGlowTier = null,
}) => {
  const t = UI_TEXT[language];
  const vi = language === 'vi';
  if (!card) {
    return (
      <div className="cdp cdp-none" data-compact={compactVertical || undefined}>
        <Icon name="cards" size={44} />
        <p>{vi ? 'Chạm một lá bài để xem chi tiết' : 'Tap a card to see its details'}</p>
      </div>
    );
  }

  const displayId = artId || card.id;
  const rarity: Rarity = rarityOverride || getArtRarity(card, displayId);
  const limit = getCardLimit(card, allowForbidden);
  const attr = getCardVisualBadge(card);
  const race = getRaceIcon(card, language);
  const spellIcon = getSpellTrapIcon(card, language);
  const monster = isMonsterCard(card);
  const value = (n: number) => (n < 0 ? '?' : String(n));
  const foil = !hideRarity && rarity !== 'C';
  const banTitle = limit === 0 ? t.forbidden : limit === 1 ? t.limited : t.semiLimited;

  return (
    <div
      className={`cdp keep-dark ${hideRarity && modGlowTier ? `journey-mod-glow journey-mod-glow-${modGlowTier}` : ''}`}
      data-look={cardLook(card)}
      data-compact={compactVertical || undefined}
      {...(foil ? foilPointerProps(5) : undefined)}
      style={foil ? getShimmerJitterVars(displayId, 3) : undefined}
    >
      <header className={foil ? `card-frame-foil card-frame-foil-${rarity}` : undefined}>
        <b className={!hideRarity && (rarity === 'S' || rarity === 'SS' || rarity === 'SSS') ? 'foil-name' : undefined} title={card.name_en}>
          {card.name_en}
        </b>
        {limit !== 3 && (
          <span className={`ban-orb ban-${limit}`} title={banTitle}>
            {limit === 0 ? '' : limit}
          </span>
        )}
        <img src={getAttrIconPath(card)} alt={attr.label} title={attr.label} />
        {foil && <FoilLayer rarity={rarity} behind />}
      </header>

      <div className="cdp-top">
        {/* many modifiers: a smaller picture leaves the text more room */}
        <div className="cdp-art" data-small={(modLines?.length ?? 0) >= 3 || undefined}>
          <CardArtwork artId={displayId} alt={card.name_en} rarity={rarity} isAlt={displayId !== card.id} fillWidth maxSize={160} hideTierBadge hideRarity={hideRarity} modGlowTier={modGlowTier} />
        </div>
        <div className="cdp-facts">
          <span className="kind">
            {monster && race && <img src={race.src} alt="" />}
            {!monster && spellIcon && <img src={spellIcon.src} alt="" />}
            <span>
              {monster ? race?.title : getCardKindTag(card, language)}
              {monster && <small>{getMonsterKind(card, language)}</small>}
            </span>
          </span>
          {monster && (
            <>
              <span className="lv" title={`${vi ? 'Cấp' : 'Level'} ${card.level}`}>
                <img src={STAT_ICONS.level} alt={vi ? 'Cấp' : 'Level'} />
                {card.level}
              </span>
              <span className="val" data-v="atk">
                <small>ATK</small>
                {value(card.atk)}
              </span>
              <span className="val" data-v="def">
                <small>DEF</small>
                {value(card.def)}
              </span>
            </>
          )}
          {(!hideRarity || card.pre_errata) && (
            <span className="tags">
              {!hideRarity && <span className={`badge-tier badge-tier-${rarity}`}>{rarity}</span>}
              {card.pre_errata && (
                <span className="pre" title={vi ? 'Dùng hiệu ứng bản in cũ' : 'Uses the text of the old print'}>
                  {vi ? 'Bản cũ' : 'Old text'}
                </span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* effect text and, under it, the Journey modifiers: one scrolling box, so neither squeezes the other */}
      <ScrollText key={card.id}>
        <div style={{ whiteSpace: 'pre-wrap' }}>{vi ? card.desc_vi : card.desc_en}</div>
        {modLines && modLines.length > 0 && (
          <div className="cdp-mods">
            {modLines.map((l, i) => (
              <div key={i} className="tm-line" data-tier={l.look}>
                <Gem look={l.look} />
                <b>{l.name}</b> {l.text}
              </div>
            ))}
          </div>
        )}
      </ScrollText>

      {actions && <div className="cdp-acts">{actions}</div>}
    </div>
  );
};
