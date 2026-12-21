import type { PointerEvent } from 'react';

/**
 * Pointer-driven foil: the light band follows the cursor and the card tilts a little.
 * Writes CSS variables straight onto the element (no React re-render); foil.css reads
 * them while data-foil="live" is set. When the pointer leaves, the auto shimmer resumes.
 */
export function foilPointerProps(tiltDeg = 7) {
  return {
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return;
      const el = e.currentTarget;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      const nx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const ny = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      el.dataset.foil = 'live';
      el.style.setProperty('--fx', (nx * 100).toFixed(1));
      el.style.setProperty('--fy', (ny * 100).toFixed(1));
      el.style.setProperty('--rx', `${((0.5 - ny) * 2 * tiltDeg).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${((nx - 0.5) * 2 * tiltDeg).toFixed(2)}deg`);
    },
    onPointerLeave: (e: PointerEvent<HTMLElement>) => {
      const el = e.currentTarget;
      delete el.dataset.foil;
      el.style.removeProperty('--fx');
      el.style.removeProperty('--fy');
      el.style.removeProperty('--rx');
      el.style.removeProperty('--ry');
    },
  };
}
