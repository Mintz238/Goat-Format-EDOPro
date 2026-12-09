import React from 'react';
import { Rarity } from '../types';
import { getCardSparkleVariant, getShimmerJitterVars, isSparkleRarity } from '../utils/rarity';

interface Props {
  artId: number;
  alt?: string;
  rarity: Rarity;
  isAlt?: boolean;
  size?: number;
  fillWidth?: boolean;
  maxSize?: number;
  hideTierBadge?: boolean;
}

export const CardArtwork: React.FC<Props> = ({
  artId,
  alt = '',
  rarity,
  isAlt = false,
  size = 80,
  fillWidth = false,
  maxSize,
  hideTierBadge = false,
}) => {
  const hasSparkle = isSparkleRarity(rarity);
  const sparkleClass = hasSparkle ? ` sparkle-v${getCardSparkleVariant(artId)}` : '';
  const jitterStyle = hasSparkle ? getShimmerJitterVars(artId, size) : {};
  const dimStyle: React.CSSProperties = fillWidth
    ? { width: '100%', maxWidth: maxSize || 275, aspectRatio: '1 / 1', height: 'auto' }
    : { width: size, height: size };

  return (
    <div
      className={`card-artwork-box gyro-tilt-card tier-${rarity}${sparkleClass}`}
      style={{ ...dimStyle, ...jitterStyle }}
    >
      <img src={`goat://pics/${artId}.jpg`} alt={alt} />
      {!hideTierBadge && <div className={`badge-tier badge-tier-${rarity}`}>{rarity}</div>}
      {isAlt && <div className="badge-alt">ALT</div>}
    </div>
  );
};
