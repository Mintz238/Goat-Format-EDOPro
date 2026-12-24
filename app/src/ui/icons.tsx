import React from 'react';

/** Line icons of the themed interfaces (24 x 24, drawn with the text colour). */
const PATHS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  mail: 'M3 6h18v13H3zM3 7l9 7 9-7',
  search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13M15.500 15.500 21 21',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3.500 2.500',
  dice: 'M5 5h14v14H5zM9 9v.100M15 9v.100M12 12v.100M9 15v.100M15 15v.100',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  folder: 'M3 6h6l2 2h10v11H3z',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  sound: 'M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12',
  screen: 'M3 5h18v12H3zM8 21h8M12 17v4',
  brush: 'M20 3 10 13M9 13c-3 0-3 3-5 6 4 1 8 0 8-3z',
  gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C9 7 7 5.500 8 4s3-.500 4 3c1-3.500 3-4.500 4-3s-1 3-4 3',
  filter: 'M4 5h16l-6 8v6l-4-2v-4z',
  medal: 'M8 3l4 7 4-7M12 10a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11',
  chart: 'M4 20V4M4 20h16M8 16v-5M12 16V7M16 16v-8',
  home: 'M3 11 12 4l9 7M6 9.5V20h12V9.5M10 20v-6h4v6',
  sword: 'M5 3l11 11M19 3 8 14M4 13l7 7M20 13l-7 7M5 21l3-3M19 21l-3-3',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M15.5 8.5l-2 5-5 2 2-5z',
  bolt: 'M13 2 5 13h6l-1 9 9-12h-6z',
  cards: 'M4 7l8-3 5 13-8 3zM15 5l5 1-1 12',
  shop: 'M4 9h16l-1.5 11h-13zM8 9a4 4 0 0 1 8 0',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c1-5 4-7 8-7s7 2 8 7',
  gear: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.8 2.8M16.2 16.2 19 19M19 5l-2.8 2.8M7.8 16.2 5 19',
  skull: 'M12 3c-5 0-8 3.4-8 7.5 0 2.7 1.3 4.6 3.5 5.7V20h9v-3.8c2.2-1.1 3.5-3 3.5-5.7C20 6.4 17 3 12 3M9 10.5V12M15 10.5V12M10.5 20v-2.5M13.5 20v-2.5',
  crown: 'M4 18h16M4 15 3 7l5 4 4-7 4 7 5-4-1 8z',
  fire: 'M12 3c1 4 5 5.5 5 10.5A5 5 0 0 1 12 21a5 5 0 0 1-5-5c0-2.5 1.5-3.5 2-6 1.5 1 2 2 2.2 3.3C12.5 11 13 7 12 3',
  coin: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 8v8M9.5 10h4a1.5 1.5 0 0 1 0 4h-3',
  ask: 'M8.5 9a3.500 3.500 0 1 1 5.500 2.900c-1.400 1-2 1.600-2 3.100M12 18.500v.500',
  swirl: 'M12 12c1-2 4-1 4 1.500S13 18 10.500 17 6 13 7.500 9.500 13 4.500 17 6s4 5 3 9',
  eye: 'M2 12s4-6.500 10-6.500S22 12 22 12s-4 6.500-10 6.500S2 12 2 12M12 9.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600',
  heart: 'M12 20C5 15 3 11.500 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500c0 3-2 6.500-9 11.500',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  star: 'M12 3l2.700 6 6.300.600-4.800 4.300 1.500 6.400L12 17l-5.700 3.300 1.500-6.400L3 9.600 9.300 9z',
  sigil: 'M12 2l9 10-9 10-9-10zM12 7.500l4 4.500-4 4.500L8 12z',
  flag: 'M6 21V4M6 5h11l-3 4 3 4H6',
  next: 'M9 5l7 7-7 7',
  back: 'M15 5l-7 7 7 7',
  check: 'M4 12.500 10 18 20 6',
  cross: 'M6 6l12 12M18 6 6 18',
  book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14',
  pack: 'M6 3h12v18H6zM6 7h12M6 17h12M12 9.500l2 2.500-2 2.500-2-2.500z',
  swap: 'M4 8h14l-4-4M20 16H6l4 4',
  play: 'M7 4l13 8-13 8z',
  chest: 'M4 10h16v10H4zM4 10c0-4 2-6 5-6h6c3 0 5 2 5 6M4 14h6M14 14h6M10 12h4v4h-4z',
  scroll: 'M7 4h11v13a3 3 0 0 1-3 3H6M7 4a3 3 0 0 0-3 3v1h3M6 20a3 3 0 0 0 3-3v-1h9M10 8h5M10 12h5',
  hourglass: 'M6 3h12M6 21h12M7 3c0 5 3 6 5 9-2 3-5 4-5 9M17 3c0 5-3 6-5 9 2 3 5 4 5 9',
  ghost: 'M5 21V11a7 7 0 0 1 14 0v10l-3-2-2 2-2-2-2 2-2-2zM9.500 10v1M14.500 10v1',
  tower: 'M7 21V9l5-6 5 6v12zM10 21v-4h4v4M7 9h10M10.500 12.500h3',
  moon: 'M19 15A8 8 0 1 1 10 4a6.500 6.500 0 0 0 9 11z',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  pawn: 'M12 3a3.500 3.500 0 0 1 2 6.400c0 3 1 5 3 7.600H7c2-2.600 3-4.600 3-7.600A3.500 3.500 0 0 1 12 3zM6 21h12v-4H6zM9 10h6',
  chat: 'M4 5h16v11h-9l-5 4v-4H4zM8 9.500h8M8 12.500h5',
  update: 'M20 12a8 8 0 1 1-2.500-5.800M20 3v5h-5',
} as const;

export type IconName = keyof typeof PATHS;

export const Icon: React.FC<{ name: IconName; size?: number; width?: number }> = ({ name, size = 18, width = 2 }) => (
  <svg
    className="u-ic"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={PATHS[name]} />
  </svg>
);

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
