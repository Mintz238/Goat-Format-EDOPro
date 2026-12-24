/**
 * The Back button of Android, Esc and the side button of a mouse: one step back, like the player's own tap would do it.
 * The topmost window closes (its close button, or a tap beside it); without a window the page goes back.
 */
const WAYS = '[data-back], .lp-x, [data-menu="close"], [data-journey$="-close"], [data-journey="offer-cancel"], .u-modal .btn-danger[aria-label], [data-nav-back]';

/** Is the button on the screen with nothing over it? */
function reachable(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const hit = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) : null;
  return Boolean(hit && (el === hit || el.contains(hit)));
}

/** 'exit': there is nothing to go back from. */
export function goBack(): 'done' | 'exit' {
  const shown = [...document.querySelectorAll<HTMLButtonElement>(WAYS)].filter((b) => !b.disabled && reachable(b));
  const window_ = document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest<HTMLElement>('.modal-backdrop');
  const way = (window_ ? shown.filter((b) => window_.contains(b)) : shown).pop();
  if (way) way.click();
  else if (window_) window_.click(); // a window that closes when the player taps beside it; one that wants an answer ignores this
  else return 'exit';
  return 'done';
}

/** Esc and the side button; the Android app calls window.goatBack itself. */
export function listenForBack(): () => void {
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const at = document.activeElement;
    const typing = at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement || at instanceof HTMLSelectElement;
    if (typing && !at.closest('.modal-backdrop')) return at.blur();
    goBack();
  };
  const side = (e: MouseEvent) => {
    if (e.button !== 3) return;
    e.preventDefault();
    goBack();
  };
  addEventListener('keydown', key);
  addEventListener('mouseup', side);
  return () => {
    removeEventListener('keydown', key);
    removeEventListener('mouseup', side);
  };
}
