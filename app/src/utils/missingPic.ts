import type React from 'react';

/** The back of a card in the chosen interface; the duel uses the same picture. */
export function cardBack(): string {
  const ui = document.documentElement.dataset.ui; // set by applyUiTheme, absent in the classic interface
  return ui ? `./ui/back_${ui}.jpg` : './card_back.jpg';
}

/** A card picture that is not on the device: show the card back instead of the broken-image text. */
export function missingPic(e: React.SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  if (img.dataset.missing) return;
  img.dataset.missing = '1';
  img.src = cardBack();
}
