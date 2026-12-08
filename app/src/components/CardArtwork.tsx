import React from 'react';
import { Rarity } from '../types';
import { getShimmerJitterVars } from '../utils/rarity';

interface Props {
  artId: number;
  alt?: string;
  rarity: Rarity;
  isAlt?: boolean;
  size?: number;
}

export const CardArtwork: React.FC<Props> = ({ artId, alt = '', rarity, isAlt = false, size = 80 }) => {
  const jitterStyle = getShimmerJitterVars(artId, size);
  return (
    <div
      className={`card-artwork-box gyro-tilt-card tier-${rarity}`}
      style={{ width: size, height: size, ...jitterStyle }}
    >
      <img src={`goat://pics/${artId}.jpg`} alt={alt} />
      <div className={`badge-tier badge-tier-${rarity}`}>{rarity}</div>
      {isAlt && <div className="badge-alt">ALT</div>}
    </div>
  );
};
