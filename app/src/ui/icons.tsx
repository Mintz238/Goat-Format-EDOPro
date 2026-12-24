import React from 'react';
import { HUES, PATHS } from './iconData';

export type IconName = keyof typeof PATHS;

/** A picture in the colour of the text (from tools/icons). */
export const Icon: React.FC<{ name: IconName; size?: number }> = ({ name, size = 18 }) => {
  const [box, d] = PATHS[name];
  return (
    <svg className="u-ic" width={size} height={size} viewBox={`0 0 ${box} ${box}`} fill="currentColor" aria-hidden="true">
      <path d={d} />
    </svg>
  );
};

const HUE = new Map(Object.entries(HUES).flatMap(([hue, chars]) => [...chars].map((ch): [string, string] => [ch, hue])));
/**
 * The picture of an `icon` field, in its own colour. The data name it by a character ('🏆'), which the lobby's fonts draw
 * as a picture (public/fonts/ui/icons.css, made by tools/make_icons.py); inside a sentence it takes the colour of the text.
 * (<bdi>: an element that no rule of a list or a button means to style.)
 */
export const Ico: React.FC<{ e: string; className?: string }> = ({ e, className = '' }) => {
  const hue = HUE.get(e);
  return <i className={className || undefined}>{hue ? <bdi className="gi" data-hue={hue}>{e}</bdi> : e}</i>;
};

/** A duelist's picture without the frame of goat://characters (made by tools/make_portraits.py). */
export const Portrait: React.FC<{ id: string; className?: string; children?: React.ReactNode }> = ({ id, className = '', children }) => (
  <div className={`u-face ${className}`}>
    <img
      src={`./portraits/${id}.jpg`}
      alt=""
      draggable={false}
      onError={(e) => {
        // a character added without running the tool: the framed picture is better than none
        const img = e.currentTarget;
        if (!img.dataset.fallback) {
          img.dataset.fallback = '1';
          img.src = `goat://characters/${id}.png`;
        }
      }}
    />
    {children}
  </div>
);
