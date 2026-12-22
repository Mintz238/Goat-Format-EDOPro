import { withAlpha } from '../ui/alpha';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { CardEntry, Finish, Language, Rarity } from '../types';
import { UI_TEXT } from '../i18n';
import { getCardLimit, isMonsterCard } from '../utils/deckRules';
import {
  getArtRarity,
  getAttrIconPath,
  getCardKindTag,
  getCardVisualBadge,
  getRaceIcon,
  getShimmerJitterVars,
  getSpellTrapIcon,
  STAT_ICONS,
} from '../utils/rarity';
import { CardArtwork } from './CardArtwork';
import { FoilLayer } from './FoilLayer';
import { foilPointerProps } from '../utils/foilPointer';
import { RARITY_META } from '../utils/rarity';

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
  modLines?: { text: string; color: string }[];
  /** Disable gacha rarity foil/badge (used in Journey mode). */
  hideRarity?: boolean;
  /** Glow colour for Journey modified cards. */
  modGlowTier?: 'C' | 'B' | 'A' | 'S' | null;
}

interface CardFramePalette {
  bg: string;
  border: string;
  headerBg: string;
  innerBorder: string;
  titleColor: string;
  effectBg: string;
  label: string;
}

function getCardFramePalette(card: CardEntry): CardFramePalette {
  // Egyptian Gods signature tints
  if (card.id === 10000000) {
    return {
      bg: 'linear-gradient(160deg, #254f91 0%, #152d57 55%, #0c1933 100%)',
      border: '#7bb5ff',
      headerBg: 'rgba(10, 22, 46, 0.72)',
      innerBorder: 'rgba(130, 185, 255, 0.55)',
      titleColor: '#e0f0ff',
      effectBg: 'rgba(8, 16, 34, 0.84)',
      label: 'DIVINE',
    };
  }
  if (card.id === 10000010) {
    return {
      bg: 'linear-gradient(160deg, #9e741c 0%, #63460d 55%, #362405 100%)',
      border: '#ffe078',
      headerBg: 'rgba(38, 26, 4, 0.74)',
      innerBorder: 'rgba(255, 224, 120, 0.58)',
      titleColor: '#fff4c2',
      effectBg: 'rgba(24, 16, 4, 0.84)',
      label: 'DIVINE',
    };
  }
  if (card.id === 10000020) {
    return {
      bg: 'linear-gradient(160deg, #8f2222 0%, #571212 55%, #2e0808 100%)',
      border: '#ff8a8a',
      headerBg: 'rgba(38, 8, 8, 0.74)',
      innerBorder: 'rgba(255, 138, 138, 0.55)',
      titleColor: '#ffe0e0',
      effectBg: 'rgba(24, 6, 6, 0.84)',
      label: 'DIVINE',
    };
  }
  // Spell
  if ((card.type & 0x2) !== 0) {
    return {
      bg: 'linear-gradient(160deg, #166e5b 0%, #0e473b 55%, #082922 100%)',
      border: '#4fd9b8',
      headerBg: 'rgba(6, 34, 28, 0.72)',
      innerBorder: 'rgba(86, 224, 190, 0.52)',
      titleColor: '#cafff2',
      effectBg: 'rgba(6, 24, 20, 0.84)',
      label: 'SPELL',
    };
  }
  // Trap
  if ((card.type & 0x4) !== 0) {
    return {
      bg: 'linear-gradient(160deg, #87265c 0%, #59163c 55%, #330b22 100%)',
      border: '#ee7cbd',
      headerBg: 'rgba(40, 8, 27, 0.74)',
      innerBorder: 'rgba(238, 124, 189, 0.52)',
      titleColor: '#ffd6ee',
      effectBg: 'rgba(28, 6, 18, 0.84)',
      label: 'TRAP',
    };
  }
  // Fusion Monster
  if ((card.type & 0x40) !== 0) {
    return {
      bg: 'linear-gradient(160deg, #683b87 0%, #432359 55%, #241133 100%)',
      border: '#c792f2',
      headerBg: 'rgba(28, 12, 42, 0.74)',
      innerBorder: 'rgba(199, 146, 242, 0.52)',
      titleColor: '#f0dcff',
      effectBg: 'rgba(20, 10, 30, 0.84)',
      label: 'FUSION',
    };
  }
  // Ritual Monster
  if ((card.type & 0x80) !== 0) {
    return {
      bg: 'linear-gradient(160deg, #325b99 0%, #1e3b66 55%, #10213b 100%)',
      border: '#84baff',
      headerBg: 'rgba(12, 24, 46, 0.74)',
      innerBorder: 'rgba(132, 186, 255, 0.52)',
      titleColor: '#dbeeff',
      effectBg: 'rgba(10, 18, 34, 0.84)',
      label: 'RITUAL',
    };
  }
  // Effect Monster
  if ((card.type & 0x20) !== 0) {
    return {
      bg: 'linear-gradient(160deg, #8f4e22 0%, #5c3012 55%, #331908 100%)',
      border: '#eba66a',
      headerBg: 'rgba(38, 18, 6, 0.74)',
      innerBorder: 'rgba(235, 166, 106, 0.52)',
      titleColor: '#ffe7cc',
      effectBg: 'rgba(24, 12, 5, 0.84)',
      label: 'EFFECT',
    };
  }
  // Normal Monster
  return {
    bg: 'linear-gradient(160deg, #9c7b38 0%, #695020 55%, #382a0e 100%)',
    border: '#f2d388',
    headerBg: 'rgba(38, 28, 8, 0.74)',
    innerBorder: 'rgba(242, 211, 136, 0.54)',
    titleColor: '#fff2cc',
    effectBg: 'rgba(24, 18, 6, 0.84)',
    label: 'NORMAL',
  };
}

/** A box that scrolls its text and shows a "more below" hint while the end is out of sight. */
export const ScrollText: React.FC<{ className?: string; style: React.CSSProperties; hintColor: string; children: React.ReactNode }> = ({ className, style, hintColor, children }) => {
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
    <div style={{ position: 'relative', flex: 1, minHeight: 34, display: 'flex' }}>
      <div ref={ref} className={className} onScroll={check} style={{ ...style, flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain' }}>
        <div>{children}</div>
      </div>
      {more && (
        <div
          style={{
            position: 'absolute',
            left: 2,
            right: 2,
            bottom: 2,
            height: 18,
            borderRadius: '0 0 4px 4px',
            background: `linear-gradient(180deg, transparent, ${hintColor} 85%)`,
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            fontSize: 9,
            lineHeight: '11px',
            color: '#ffe08a',
          }}
        >
          ▼
        </div>
      )}
    </div>
  );
};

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
  if (!card) {
    return (
      <div
        className="stone-panel"
        style={{
          padding: compactVertical ? 8 : 12,
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          textAlign: 'center',
          fontSize: compactVertical ? 11 : 12,
        }}
      >
        {language === 'vi' ? 'Chạm 1 lá bài để xem khung bài chi tiết.' : 'Tap a card to inspect its framed card view.'}
      </div>
    );
  }

  const displayId = artId || card.id;
  const isAlt = displayId !== card.id;
  const rarity: Rarity = rarityOverride || getArtRarity(card, displayId);
  const limit = getCardLimit(card, allowForbidden);
  const attr = getCardVisualBadge(card);
  const attrIcon = getAttrIconPath(card);
  const raceIcon = getRaceIcon(card, language);
  const stIcon = getSpellTrapIcon(card, language);
  // Spell/Trap kind is already shown by its icon, so only monsters get a text line (race / type)
  const kindTag = isMonsterCard(card) ? getCardKindTag(card, language) : '';
  const palette = getCardFramePalette(card);
  const isMonster = isMonsterCard(card);

  const renderBanBadge = () => {
    if (limit === 3) return null;
    return (
      <span
        className={`ban-orb ban-${limit}`}
        style={{ position: 'static', flexShrink: 0, width: 17, height: 17, fontSize: 9.5 }}
        title={limit === 0 ? t.forbidden : limit === 1 ? t.limited : t.semiLimited}
      >
        {limit === 0 ? '' : limit}
      </span>
    );
  };

  // many MODIFY lines: a smaller picture leaves the text more room
  const artMaxSize = compactVertical ? ((modLines?.length ?? 0) >= 3 ? 70 : 84) : 114;
  const atkText = card.atk < 0 ? '?' : String(card.atk);
  const defText = card.def < 0 ? '?' : String(card.def);
  const foilVars = hideRarity ? {} : getShimmerJitterVars(displayId, 3);
  const rarityColor = RARITY_META[rarity].color;
  const showStrip = Boolean(raceIcon || stIcon || kindTag || isMonster || !hideRarity || card.pre_errata);
  const frameClass = hideRarity
    ? (modGlowTier ? `journey-mod-glow journey-mod-glow-${modGlowTier}` : '')
    : `card-frame-foil card-frame-foil-${rarity}`;

  return (
    <div
      className={`keep-dark ${frameClass}`}
      {...(hideRarity || rarity === 'C' ? undefined : foilPointerProps(5))}
      style={{
        ...foilVars,
        height: '100%',
        padding: compactVertical ? 5 : 9,
        borderRadius: 10,
        background: palette.bg,
        border: `2.5px solid ${palette.border}`,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22), inset 0 0 18px rgba(0,0,0,0.55), 0 6px 18px rgba(0,0,0,0.65)',
        display: 'flex',
        flexDirection: 'column',
        gap: compactVertical ? 4 : 6,
        overflow: 'hidden',
        minWidth: 0,
      }}
    >
      {/* 1. Framed Card Name Header (Tên ở trên, đóng khung) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          padding: compactVertical ? '3px 6px' : '5px 9px',
          borderRadius: 5,
          background: `linear-gradient(180deg, rgba(255,255,255,0.10), rgba(255,255,255,0) 55%), ${palette.headerBg}`,
          border: `1.5px solid ${palette.innerBorder}`,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18), 0 1px 3px rgba(0,0,0,0.45)',
          flexShrink: 0,
          minWidth: 0,
        }}
      >
        <div
          className={!hideRarity && (rarity === 'S' || rarity === 'SS' || rarity === 'SSS') ? 'foil-name' : undefined}
          style={{
            ['--name-col' as string]: palette.titleColor,
            fontFamily: 'var(--font-ui)',
            fontWeight: 800,
            fontSize: compactVertical ? 11.5 : 14.5,
            color: palette.titleColor,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            minWidth: 0,
            flex: 1,
          }}
          title={card.name_en}
        >
          {card.name_en}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          {renderBanBadge()}
          <img className="ygo-icon" src={attrIcon} alt={attr.label} title={attr.label} width={compactVertical ? 16 : 20} height={compactVertical ? 16 : 20} />
        </div>
      </div>

      {/* 2. Quick Info Strip: icons first, text only for monster race/type */}
      {showStrip && (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          padding: compactVertical ? '2px 5px' : '3px 8px',
          borderRadius: 4,
          background: 'rgba(8, 7, 6, 0.44)',
          border: `1px solid ${palette.innerBorder}`,
          flexShrink: 0,
          minWidth: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, overflow: 'hidden' }}>
          {raceIcon && (
            <img className="ygo-icon" src={raceIcon.src} alt={raceIcon.title} title={raceIcon.title} width={compactVertical ? 13 : 15} height={compactVertical ? 13 : 15} />
          )}
          {stIcon && (
            <img className="ygo-icon" src={stIcon.src} alt={stIcon.title} title={stIcon.title} width={compactVertical ? 13 : 15} height={compactVertical ? 13 : 15} />
          )}
          {kindTag && (
            <span
              style={{
                fontSize: compactVertical ? 9.8 : 11,
                fontWeight: 700,
                color: '#f5ecd8',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {kindTag}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          {isMonster && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2.5, fontSize: compactVertical ? 10 : 11.5, fontWeight: 800, color: '#ffe47a', fontFamily: 'var(--font-mono)' }}>
              <img className="ygo-icon" src={STAT_ICONS.level} alt="LV" width={compactVertical ? 12 : 14} height={compactVertical ? 12 : 14} />
              {card.level}
            </span>
          )}
          {!hideRarity && (
            <span className={`badge-tier badge-tier-${rarity}`} style={{ position: 'static', fontSize: compactVertical ? 8.5 : 9.5, padding: '1px 5px' }}>
              {rarity}
            </span>
          )}
          {card.pre_errata && (
            <span className="pill pill-blue" style={{ fontSize: 8.5, padding: '0 4px' }}>
              PRE
            </span>
          )}
        </div>
      </div>
      )}

      {/* 3. Framed Card Artwork with Side ATK / DEF for Monsters */}
      <div
        style={{
          display: isMonster ? 'grid' : 'flex',
          gridTemplateColumns: isMonster ? 'minmax(0, 1fr) auto minmax(0, 1fr)' : undefined,
          justifyContent: 'center',
          alignItems: 'center',
          gap: compactVertical ? 4 : 8,
          padding: compactVertical ? '4px 3px' : '6px 8px',
          borderRadius: 7,
          background: 'radial-gradient(ellipse at 50% 40%, rgba(255,255,255,0.07), rgba(10, 8, 6, 0.6) 70%)',
          border: `2px solid ${palette.innerBorder}`,
          boxShadow: hideRarity || rarity === 'C' ? 'inset 0 0 10px rgba(0,0,0,0.5)' : `inset 0 0 12px rgba(0,0,0,0.5), inset 0 0 0 1px ${withAlpha(rarityColor, '33')}`,
          flexShrink: 0,
        }}
      >
        {isMonster && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: compactVertical ? 2 : 4,
              padding: compactVertical ? '4px 2px' : '6px 4px',
              borderRadius: 5,
              background: 'rgba(255, 210, 95, 0.08)',
              border: '1px solid rgba(255, 215, 110, 0.25)',
              minWidth: 0,
            }}
            title={`ATK / ${atkText}`}
          >
            <img className="ygo-icon" src={STAT_ICONS.atk} alt="ATK" width={compactVertical ? 16 : 20} height={compactVertical ? 16 : 20} />
            <span style={{ fontSize: compactVertical ? 8 : 9, fontWeight: 800, color: '#e6c57a', letterSpacing: 0.5, lineHeight: 1 }}>
              ATK
            </span>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontWeight: 900,
                fontSize: compactVertical ? 12.5 : 15,
                color: '#ffe47a',
                lineHeight: 1.05,
                textShadow: '0 1px 4px rgba(0,0,0,0.85)',
              }}
            >
              {atkText}
            </span>
          </div>
        )}

        <div style={{ width: artMaxSize, flexShrink: 0 }}>
          <CardArtwork
            artId={displayId}
            alt={card.name_en}
            rarity={rarity}
            isAlt={isAlt}
            fillWidth={true}
            maxSize={artMaxSize}
            hideTierBadge={true}
            hideRarity={hideRarity}
            modGlowTier={modGlowTier}
          />
        </div>

        {isMonster && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: compactVertical ? 2 : 4,
              padding: compactVertical ? '4px 2px' : '6px 4px',
              borderRadius: 5,
              background: 'rgba(115, 195, 255, 0.08)',
              border: '1px solid rgba(135, 205, 255, 0.25)',
              minWidth: 0,
            }}
            title={`DEF / ${defText}`}
          >
            <img className="ygo-icon" src={STAT_ICONS.def} alt="DEF" width={compactVertical ? 16 : 20} height={compactVertical ? 16 : 20} />
            <span style={{ fontSize: compactVertical ? 8 : 9, fontWeight: 800, color: '#9ed2f7', letterSpacing: 0.5, lineHeight: 1 }}>
              DEF
            </span>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontWeight: 900,
                fontSize: compactVertical ? 12.5 : 15,
                color: '#bde4ff',
                lineHeight: 1.05,
                textShadow: '0 1px 4px rgba(0,0,0,0.85)',
              }}
            >
              {defText}
            </span>
          </div>
        )}
      </div>

      {/* 4. Effect text and, under it, the Journey MODIFY lines: one scrolling box, so neither squeezes the other */}
      <ScrollText
        key={card.id}
        className={compactVertical ? undefined : 'cd-text'}
        style={{
          background: palette.effectBg,
          border: `1.5px solid ${palette.innerBorder}`,
          borderRadius: 5,
          padding: compactVertical ? '4px 6px' : '6px 8px',
          fontFamily: 'var(--font-body)',
          fontSize: compactVertical ? 9.6 : 10.6,
          lineHeight: 1.36,
          color: '#f4ebd8',
        }}
        hintColor={palette.effectBg}
      >
        <div style={{ whiteSpace: 'pre-wrap' }}>{language === 'vi' ? card.desc_vi : card.desc_en}</div>
        {modLines && modLines.length > 0 && (
          <div style={{ marginTop: 5, paddingTop: 4, borderTop: `1px dashed ${palette.innerBorder}`, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div style={{ fontSize: compactVertical ? 8.5 : 9.5, fontWeight: 800, letterSpacing: 0.6, color: '#ffe08a' }}>
              ✦ MODIFY ({modLines.length})
            </div>
            {modLines.map((l, i) => (
              <div key={i} style={{ color: l.color, lineHeight: 1.3 }}>
                {l.text}
              </div>
            ))}
          </div>
        )}
      </ScrollText>

      {actions && <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', flexShrink: 0 }}>{actions}</div>}
      {!hideRarity && <FoilLayer rarity={rarity} behind />}
    </div>
  );
};
