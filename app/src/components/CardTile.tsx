import React from 'react';
import { CardEntry, Finish, Language, Rarity } from '../types';
import { getCardLimit } from '../utils/deckRules';
import { getArtRarity, getShimmerJitterVars, isSparkleRarity } from '../utils/rarity';
import { FoilLayer } from './FoilLayer';
import { foilPointerProps } from '../utils/foilPointer';
import { missingPic } from '../utils/missingPic';

interface Props {
  card: CardEntry;
  artId?: number;
  rarityOverride?: Rarity;
  finish?: Finish;
  allowForbidden: boolean;
  language: Language;
  count?: number;
  deckQty?: number;
  deckAtMax?: boolean;
  hideTierBadge?: boolean;
  jitterIndex?: number;
  dimmed?: boolean;
  selected?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
  onRightClick?: () => void;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
}

export const CardTile: React.FC<Props> = ({
  card,
  artId,
  rarityOverride,
  allowForbidden,
  count,
  deckQty,
  deckAtMax,
  hideTierBadge = false,
  jitterIndex = 0,
  dimmed,
  selected,
  onClick,
  onDoubleClick,
  onRightClick,
  onPointerDown,
}) => {
  const displayId = artId || card.id;
  const limit = getCardLimit(card, allowForbidden);
  const isAlt = displayId !== card.id;
  const tier: Rarity = rarityOverride || getArtRarity(card, displayId);
  const hasSparkle = isSparkleRarity(tier);
  const jitterVars = hasSparkle ? getShimmerJitterVars(displayId, jitterIndex) : {};

  return (
    <div
      className={`card-tile tier-${tier}`}
      style={{
        ...jitterVars,
        opacity: dimmed ? 0.34 : 1,
        outline: selected ? '2px solid #4ea5ff' : undefined,
        outlineOffset: selected ? '1px' : undefined,
        touchAction: onPointerDown ? 'pan-y' : undefined,
      }}
      title={card.name_en}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onPointerDown={onPointerDown}
      {...(hasSparkle ? foilPointerProps(8) : undefined)}
      onContextMenu={(e) => {
        if (onRightClick) {
          e.preventDefault();
          onRightClick();
        }
      }}
    >
      <img src={`goat://pics/${displayId}.jpg`} loading="lazy" alt="" draggable={false} onError={missingPic} />
      <FoilLayer rarity={tier} rich={false} artId={displayId} region="card" />
      {limit < 3 && <div className={`ban-orb ban-${limit}`}>{limit === 0 ? '' : limit}</div>}
      {!hideTierBadge && <div className={`badge-tier badge-tier-${tier}`}>{tier}</div>}
      {deckQty !== undefined && deckQty > 1 && (
        <div className={`badge-deck-qty${deckAtMax ? ' at-limit' : ''}`}>x{deckQty}</div>
      )}
      {isAlt && <div className="badge-alt">ALT</div>}
      {count !== undefined && deckQty === undefined && <div className="badge-count">x{count}</div>}
    </div>
  );
};
