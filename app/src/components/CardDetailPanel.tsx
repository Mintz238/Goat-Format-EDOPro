import React from 'react';
import { CardEntry, Finish, Language, Rarity } from '../types';
import { UI_TEXT } from '../i18n';
import { getCardLimit, isMonsterCard } from '../utils/deckRules';
import {
  getArtRarity,
  getAttrIconPath,
  getCardKindTag,
  getCardVisualBadge,
  getRaceIcon,
  getSpellTrapIcon,
  STAT_ICONS,
} from '../utils/rarity';
import { CardArtwork } from './CardArtwork';

interface Props {
  card: CardEntry | null;
  artId?: number;
  rarityOverride?: Rarity;
  finish?: Finish;
  language: Language;
  allowForbidden: boolean;
  compactVertical?: boolean;
  actions?: React.ReactNode;
}

export const CardDetailPanel: React.FC<Props> = ({
  card,
  artId,
  rarityOverride,
  language,
  allowForbidden,
  compactVertical = false,
  actions,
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
        {language === 'vi' ? 'Chạm 1 lá bài để xem ảnh, thông số & hiệu ứng.' : 'Tap a card to inspect artwork, stats & effect.'}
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
  const kindTag = getCardKindTag(card, language);

  const renderBanBadge = () => {
    if (limit === 3) return null; // Unlimited renders blank!
    return (
      <span
        className={`ban-orb ban-${limit}`}
        style={{ position: 'static', flexShrink: 0, width: 18, height: 18, fontSize: 10 }}
        title={limit === 0 ? t.forbidden : limit === 1 ? t.limited : t.semiLimited}
      >
        {limit === 0 ? '' : limit}
      </span>
    );
  };

  if (compactVertical) {
    // Slim Vertical Layout for Deck Builder: Name Top -> Type/Stats -> Artwork -> Scrollable Effect -> Actions
    return (
      <div
        className="stone-panel"
        style={{
          padding: 6,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: 5,
          overflow: 'hidden',
          minWidth: 0,
        }}
      >
        {/* 1. Card Name on Top */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 4, minWidth: 0 }}>
          <div
            style={{
              fontFamily: 'var(--font-ui)',
              fontWeight: 700,
              fontSize: 12,
              color: 'var(--gold-bright)',
              lineHeight: 1.2,
              wordBreak: 'break-word',
            }}
          >
            {card.name_en}
          </div>
          {renderBanBadge()}
        </div>

        {/* 2. Official Icons & Stats Underneath */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
            <img className="ygo-icon" src={attrIcon} alt={attr.label} title={attr.label} width={16} height={16} />
            {raceIcon && (
              <img className="ygo-icon" src={raceIcon.src} alt={raceIcon.title} title={raceIcon.title} width={16} height={16} />
            )}
            {stIcon && (
              <img className="ygo-icon" src={stIcon.src} alt={stIcon.title} title={stIcon.title} width={16} height={16} />
            )}
            {isMonsterCard(card) && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 10.5, fontWeight: 700, color: '#ffe08a', fontFamily: 'var(--font-mono)' }}>
                <img className="ygo-icon" src={STAT_ICONS.level} alt="LV" width={14} height={14} />
                {card.level}
              </span>
            )}
          </div>
          {isMonsterCard(card) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, fontWeight: 700, color: '#ffe08a', fontFamily: 'var(--font-mono)', flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                <img className="ygo-icon" src={STAT_ICONS.atk} alt="ATK" width={12} height={12} />
                {card.atk < 0 ? '?' : card.atk}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                <img className="ygo-icon" src={STAT_ICONS.def} alt="DEF" width={12} height={12} />
                {card.def < 0 ? '?' : card.def}
              </span>
            </div>
          )}
        </div>

        {/* 3. Centered Artwork Box */}
        <div className="compact-detail-art" style={{ display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
          <CardArtwork artId={displayId} alt={card.name_en} rarity={rarity} isAlt={isAlt} size={76} />
        </div>

        {/* 4. Bottom Effect Box */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            background: 'rgba(10, 8, 6, 0.8)',
            border: '1px solid #3c2e1b',
            borderRadius: 4,
            padding: '5px 6px',
            fontFamily: 'var(--font-body)',
            fontSize: 11,
            lineHeight: 1.4,
            color: '#efe5d2',
            whiteSpace: 'pre-wrap',
          }}
        >
          {language === 'vi' ? card.desc_vi : card.desc_en}
        </div>

        {actions && <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', flexShrink: 0 }}>{actions}</div>}
      </div>
    );
  }

  return (
    <div
      className="stone-panel"
      style={{
        padding: 9,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: 7,
        overflow: 'hidden',
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', minWidth: 0 }}>
        <CardArtwork artId={displayId} alt={card.name_en} rarity={rarity} isAlt={isAlt} size={78} />

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div
            style={{
              fontFamily: 'var(--font-ui)',
              fontWeight: 700,
              fontSize: 13,
              color: 'var(--gold-bright)',
              lineHeight: 1.2,
              wordBreak: 'break-word',
            }}
          >
            {card.name_en}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
            <img className="ygo-icon" src={attrIcon} alt={attr.label} title={attr.label} width={17} height={17} />
            {raceIcon && (
              <img className="ygo-icon" src={raceIcon.src} alt={raceIcon.title} title={raceIcon.title} width={17} height={17} />
            )}
            {stIcon && (
              <img className="ygo-icon" src={stIcon.src} alt={stIcon.title} title={stIcon.title} width={17} height={17} />
            )}
            <span
              style={{
                fontSize: 10.5,
                color: '#cfe2f5',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {kindTag}
            </span>
          </div>

          {isMonsterCard(card) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', fontSize: 11, fontWeight: 700, color: '#ffe08a', fontFamily: 'var(--font-mono)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <img className="ygo-icon" src={STAT_ICONS.level} alt="LV" width={15} height={15} />
                {card.level}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <img className="ygo-icon" src={STAT_ICONS.atk} alt="ATK" width={13} height={13} />
                {card.atk < 0 ? '?' : card.atk}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <img className="ygo-icon" src={STAT_ICONS.def} alt="DEF" width={13} height={13} />
                {card.def < 0 ? '?' : card.def}
              </span>
            </div>
          )}

          {(limit < 3 || card.pre_errata) && (
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 1 }}>
              {renderBanBadge()}
              {limit < 3 && (
                <span style={{ fontSize: 10, fontWeight: 700, color: limit === 0 ? '#ff8e8e' : '#ffd87a' }}>
                  {limit === 0 ? t.forbidden : limit === 1 ? t.limited : t.semiLimited}
                </span>
              )}
              {card.pre_errata && (
                <span className="pill pill-blue" style={{ fontSize: 9, padding: '1px 5px' }}>
                  {t.preErrata}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          background: 'rgba(10, 8, 6, 0.78)',
          border: '1px solid #3c2e1b',
          borderRadius: 4,
          padding: '7px 8px',
          fontSize: 11.5,
          lineHeight: 1.42,
          color: '#efe5d2',
          whiteSpace: 'pre-wrap',
        }}
      >
        {language === 'vi' ? card.desc_vi : card.desc_en}
      </div>

      {card.packs.length > 0 && (
        <div
          style={{
            fontSize: 10,
            color: 'var(--text-muted)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          Packs: {card.packs.join(', ')}
        </div>
      )}

      {actions && <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', flexShrink: 0 }}>{actions}</div>}
    </div>
  );
};
