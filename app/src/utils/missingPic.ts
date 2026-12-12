import type React from 'react';

/** A card picture that is not on the device: show the card back instead of the broken-image text. */
export function missingPic(e: React.SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  if (img.dataset.missing) return;
  img.dataset.missing = '1';
  img.src = './card_back.jpg';
}
