import React from 'react';
import { Rarity } from '../types';
import { HighlightRegion, useCardHighlights } from '../utils/cardDetail';

interface Props {
  rarity: Rarity;
  /** `rich={false}` drops the second star layer (big grids of small tiles). */
  rich?: boolean;
  /** Picture to follow: S+ then glints on the picture's own highlights instead of a generic pattern. */
  artId?: number;
  region?: HighlightRegion;
  /** Sits behind the card's content (frame background) instead of on top of it. */
  behind?: boolean;
}

const GLINTS: Record<string, number> = { S: 4, SS: 5, SSS: 6 };

/**
 * The shimmer layers for a card of the given tier. Put it inside a host that has the matching
 * `tier-X` / `card-frame-foil-X` class; foil.css decides what each layer looks like per tier.
 * B = sweep, A = + stars, S = + second star layer, SS/SSS = + holo texture.
 * With artId (S and up) the sweep is masked to the picture's bright detail and the stars sit on it.
 */
export const FoilLayer: React.FC<Props> = ({ rarity, rich = true, artId, region = 'card', behind = false }) => {
  const detailTier = rarity === 'S' || rarity === 'SS' || rarity === 'SSS';
  const hl = useCardHighlights(artId ?? 0, region, detailTier && artId !== undefined);
  if (rarity === 'C') return null;
  const cls = `foil-fx${behind ? ' foil-behind' : ''}`;

  if (hl && detailTier) {
    const n = GLINTS[rarity] ?? 4;
    return (
      <span className={`${cls} foil-detail`} aria-hidden="true">
        <span className="fx-maskwrap" style={{ ['--hl-mask' as string]: hl.mask }}>
          <i className="fx-sweep" />
          {(rarity === 'SS' || rarity === 'SSS') && <i className="fx-holo" />}
        </span>
        {hl.glints.slice(0, n).map((g, i) => (
          <i
            key={i}
            className="fx-glint"
            style={{
              left: `${g.x}%`,
              top: `${g.y}%`,
              fontSize: `calc(var(--star-k, 1) * ${(13 + g.s * 13).toFixed(1)}px)`,
              ['--gd' as string]: `calc(var(--shimmer-delay, 0ms) - ${i * 640}ms)`,
              ['--gt' as string]: `${(2.3 + (i % 3) * 0.55).toFixed(2)}s`,
            }}
          />
        ))}
      </span>
    );
  }

  return (
    <span className={cls} aria-hidden="true">
      <i className="fx-sweep" />
      {(rarity === 'SS' || rarity === 'SSS') && <i className="fx-holo" />}
      {rarity !== 'B' && <i className="fx-stars" />}
      {rich && detailTier && <i className="fx-stars-b" />}
    </span>
  );
};
