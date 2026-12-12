import React from 'react';
import { Rarity } from '../types';
import { getCardSparkleVariant, getShimmerJitterVars, isSparkleRarity } from '../utils/rarity';
import { missingPic } from '../utils/missingPic';

interface Props {
  artId: number;
  alt?: string;
  rarity: Rarity;
  isAlt?: boolean;
  size?: number;
  fillWidth?: boolean;
  maxSize?: number;
  hideTierBadge?: boolean;
  hideRarity?: boolean;
  modGlowTier?: 'C' | 'B' | 'A' | 'S' | null;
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
  hideRarity = false,
  modGlowTier = null,
}) => {
  const hasSparkle = !hideRarity && isSparkleRarity(rarity);
  const sparkleClass = hasSparkle ? ` sparkle-v${getCardSparkleVariant(artId)}` : '';
  const jitterStyle = hasSparkle ? getShimmerJitterVars(artId, size) : {};
  const tierClass = hideRarity ? '' : ` tier-${rarity}`;
  const modGlowClass = modGlowTier ? ` journey-mod-glow journey-mod-glow-${modGlowTier}` : '';
  const dimStyle: React.CSSProperties = fillWidth
    ? { width: '100%', maxWidth: maxSize || 275, aspectRatio: '1 / 1', height: 'auto' }
    : { width: size, height: size };

  return (
    <div
      className={`card-artwork-box gyro-tilt-card${tierClass}${sparkleClass}${modGlowClass}`}
      style={{ ...dimStyle, ...jitterStyle }}
    >
      <img src={`goat://pics/${artId}.jpg`} alt="" title={alt} onError={missingPic} />
      {!hideTierBadge && !hideRarity && <div className={`badge-tier badge-tier-${rarity}`}>{rarity}</div>}
      {isAlt && <div className="badge-alt">ALT</div>}
    </div>
  );
};
