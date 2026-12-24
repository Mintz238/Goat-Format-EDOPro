// The air of a land on the run's map: leaves, bubbles, sand, playing cards ... One small canvas behind the nodes, 30 pictures a second,
// nothing when the player turned effects off or asks for less motion. A touch on the map pushes the air away.
import React, { useContext, useEffect, useRef } from 'react';
import { FxContext, useUi } from './context';

interface Bit {
  x: number;
  y: number;
  /** depth: 0.5 far, 1.3 near; size, speed and strength follow it */
  z: number;
  /** own turn, spin and phase */
  a: number;
  spin: number;
  p: number;
  /** which of the shapes */
  k: number;
  /** push of a touch */
  vx: number;
  vy: number;
}

interface Air {
  /** bits on a board of 600 x 300 */
  n: number;
  /** pixels a second */
  dx: number;
  dy: number;
  /** swing from side to side */
  sway: number;
  size: number;
  /** strength on a dark board */
  alpha: number;
  colors: string[];
  /** for a light board (map, manga) */
  dark?: string[];
  draw: (c: CanvasRenderingContext2D, s: number, b: Bit, t: number) => void;
  /** drawn once, behind the bits */
  scene?: (c: CanvasRenderingContext2D, w: number, h: number, t: number) => void;
}

const dot = (c: CanvasRenderingContext2D, r: number) => {
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fill();
};
const glow = (c: CanvasRenderingContext2D, s: number, b: Bit, t: number) => {
  c.globalAlpha *= 0.55 + 0.45 * Math.sin(t * 3 + b.p * 9);
  dot(c, s * 0.5);
  c.globalAlpha *= 0.22;
  dot(c, s * 1.6);
};
const wisp = (c: CanvasRenderingContext2D, s: number, b: Bit, t: number) => {
  const r = s * (1 + 0.15 * Math.sin(t * 0.7 + b.p * 8));
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, c.fillStyle as string);
  g.addColorStop(1, 'transparent');
  c.fillStyle = g;
  c.scale(1.7, 0.75);
  dot(c, r);
};
const petal = (c: CanvasRenderingContext2D, s: number, b: Bit, t: number) => {
  // turning over in the air
  c.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(t * 1.3 + b.p * 6)));
  c.beginPath();
  c.moveTo(-s, 0);
  c.quadraticCurveTo(0, -s * 0.85, s, 0);
  c.quadraticCurveTo(0, s * 0.85, -s, 0);
  c.fill();
};
const cog = (c: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) => {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  const n = Math.round(r / 5);
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * Math.PI * 2;
    const q = i % 4 < 2 ? r : r * 0.84;
    c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  c.closePath();
  c.moveTo(r * 0.45, 0);
  c.arc(0, 0, r * 0.45, 0, 7, true);
  c.fill();
  c.restore();
};

const AIR: Record<string, Air> = {
  forest: { n: 20, dx: 10, dy: 21, sway: 24, size: 6.5, alpha: 0.75, colors: ['#8fd05c', '#b6d65f', '#d9b54a'], dark: ['#4d7a2a', '#7c7a22', '#9a6a1c'], draw: petal },
  sea: {
    n: 22, dx: 2, dy: -26, sway: 9, size: 6, alpha: 0.7, colors: ['#a9e2ff'], dark: ['#2a7aa8'],
    draw: (c, s) => {
      c.lineWidth = 1.3;
      c.beginPath();
      c.arc(0, 0, s, 0, 7);
      c.stroke();
      c.beginPath();
      c.arc(0, 0, s * 0.62, 3.6, 4.6);
      c.stroke();
    },
  },
  canyon: { n: 26, dx: 12, dy: -34, sway: 12, size: 3.2, alpha: 0.95, colors: ['#ffb14a', '#ff7a3a', '#ffd98a'], dark: ['#c2541a', '#a83a12'], draw: glow },
  sky: {
    n: 12, dx: 44, dy: 13, sway: 26, size: 12, alpha: 0.75, colors: ['#ffffff', '#ffc9ee', '#d9c6ff'], dark: ['#a0508c', '#6c5a9a'],
    draw: (c, s, b, t) => {
      c.rotate(0.35 * Math.sin(t * 1.1 + b.p * 6));
      c.beginPath();
      c.moveTo(-s, 0);
      c.quadraticCurveTo(-s * 0.1, -s * 0.52, s, -s * 0.12);
      c.quadraticCurveTo(s * 0.1, s * 0.4, -s, 0);
      c.fill();
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(-s * 1.35, s * 0.1);
      c.quadraticCurveTo(0, -s * 0.1, s * 0.8, -s * 0.1);
      c.stroke();
    },
  },
  graveyard: { n: 10, dx: 9, dy: -2, sway: 16, size: 46, alpha: 0.3, colors: ['#b7a6ea', '#8fb4d8'], dark: ['#6a5a90'], draw: wisp },
  factory: {
    n: 20, dx: 16, dy: 74, sway: 3, size: 4, alpha: 0.9, colors: ['#ffd27a', '#ff9d4a'], dark: ['#a86a1a'],
    draw: (c, s, b, t) => {
      c.globalAlpha *= Math.max(0, Math.sin(t * 2 + b.p * 20));
      c.lineWidth = 1.6;
      c.rotate(-b.a);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(-s * 0.5, -s * 2.2);
      c.stroke();
    },
    scene: (c, w, h, t) => {
      c.globalAlpha = 0.13;
      cog(c, w * 0.06, h * 0.96, 74, t * 0.16);
      cog(c, w * 0.06 + 112, h * 0.96 - 26, 44, -t * 0.27 + 0.1);
      cog(c, w * 0.95, h * 0.06, 92, -t * 0.12);
      cog(c, w * 0.95 - 128, h * 0.06 + 22, 40, t * 0.28);
    },
  },
  toon: {
    n: 16, dx: 6, dy: 24, sway: 16, size: 7, alpha: 0.9, colors: ['#ffd34d', '#ff7ab0', '#7ad8ff', '#a6f07a'], dark: ['#d08a00', '#c42a6a', '#1a7aa8', '#4a9020'],
    draw: (c, s, b, t) => {
      const hop = 1 + 0.18 * Math.sin(t * 6 + b.p * 9);
      c.scale(hop, 2 - hop);
      c.lineWidth = 2;
      c.beginPath();
      if (b.k % 3 === 0) c.arc(0, 0, s * 0.7, 0, 7);
      else if (b.k % 3 === 1)
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const r = i % 2 ? s * 0.45 : s;
          c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
      else for (let i = 0; i < 5; i++) c.lineTo((i - 2) * s * 0.55, i % 2 ? s * 0.4 : -s * 0.4);
      if (b.k % 3 !== 2) c.closePath();
      c.stroke();
    },
  },
  tomb: {
    n: 34, dx: 150, dy: 9, sway: 10, size: 9, alpha: 0.5, colors: ['#f0d08a', '#d9b06a'], dark: ['#a0742a'],
    draw: (c, s, b) => {
      c.rotate(-b.a);
      c.lineWidth = b.z;
      c.beginPath();
      c.moveTo(-s, 0);
      c.lineTo(s, s * 0.05);
      c.stroke();
    },
  },
  maze: { n: 24, dx: 5, dy: -4, sway: 14, size: 2.6, alpha: 0.7, colors: ['#e8c79a', '#c79a62'], dark: ['#7a5426'], draw: glow },
  casino: {
    n: 14, dx: 3, dy: 25, sway: 12, size: 15, alpha: 0.62, colors: ['#ff8f7a', '#ffe08a'], dark: ['#a81f1a', '#3a2a10'],
    draw: (c, s, b, t) => {
      c.scale(Math.cos(t * 1.4 + b.p * 6), 1);
      c.font = `${s * 1.5}px 'Goat Icons', serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('♠♥♦♣'[b.k % 4], 0, 0);
    },
  },
  shadow: { n: 12, dx: -5, dy: -13, sway: 20, size: 40, alpha: 0.34, colors: ['#8a3fd0', '#3a1a70'], dark: ['#3a1a60'], draw: wisp },
  tower: {
    n: 16, dx: 235, dy: -6, sway: 4, size: 30, alpha: 0.32, colors: ['#cfe2ff'], dark: ['#4a6a9a'],
    draw: (c, s, b) => {
      c.rotate(-b.a);
      c.lineWidth = 1.2 * b.z;
      c.beginPath();
      c.moveTo(-s, 0);
      c.quadraticCurveTo(0, -s * 0.12, s, 0);
      c.stroke();
    },
    // far lightning, about twice a minute
    scene: (c, w, h, t) => {
      const s = t % 27;
      const flash = s < 0.09 || (s > 0.16 && s < 0.3) ? 0.2 : 0;
      if (!flash) return;
      c.globalAlpha = flash;
      c.fillRect(0, 0, w, h);
    },
  },
  academy: {
    n: 9, dx: 58, dy: -5, sway: 20, size: 11, alpha: 0.85, colors: ['#ffffff', '#ffe6d6'], dark: ['#a0382c', '#5a5a6a'],
    draw: (c, s, b, t) => {
      // a paper plane
      c.rotate(-b.a + 0.22 * Math.cos(t * 1.2 + b.p * 6));
      c.beginPath();
      c.moveTo(s * 1.2, 0);
      c.lineTo(-s, -s * 0.62);
      c.lineTo(-s * 0.55, 0);
      c.closePath();
      c.fill();
      c.globalAlpha *= 0.6;
      c.beginPath();
      c.moveTo(s * 1.2, 0);
      c.lineTo(-s * 0.55, 0);
      c.lineTo(-s * 0.8, s * 0.5);
      c.closePath();
      c.fill();
    },
  },
  theatre: {
    n: 16, dx: 5, dy: 23, sway: 20, size: 6.5, alpha: 0.85, colors: ['#ff6a80', '#d02a48'], dark: ['#a81a34'],
    draw: petal,
    scene: (c, w, h, t) => {
      for (const [x, way] of [[0.22, 1], [0.78, -1]]) {
        const to = w * (x + way * 0.24 * Math.sin(t * 0.33));
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, c.fillStyle as string);
        g.addColorStop(1, 'transparent');
        c.save();
        c.globalAlpha = 0.13;
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(w * x - 8, 0);
        c.lineTo(w * x + 8, 0);
        c.lineTo(to + 74, h);
        c.lineTo(to - 74, h);
        c.fill();
        c.restore();
      }
    },
  },
  pharaoh: { n: 26, dx: 2, dy: -15, sway: 10, size: 3.4, alpha: 0.95, colors: ['#ffe08a', '#ffc23a'], dark: ['#a8740a'], draw: glow },
  void: {
    n: 16, dx: 9, dy: -11, sway: 16, size: 8, alpha: 0.6, colors: ['#f4efe2', '#d8d2e4'], dark: ['#6a667a'],
    draw: (c, s, b, t) => {
      // a scrap of a page, with lines nobody can read
      c.transform(1, 0.22 * Math.sin(t + b.p * 5), 0, 0.5 + 0.5 * Math.abs(Math.cos(t * 0.8 + b.p * 7)), 0, 0);
      c.fillRect(-s * 0.8, -s, s * 1.6, s * 2);
      c.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 3; i++) c.fillRect(-s * 0.55, -s * 0.6 + i * s * 0.5, s * (i === 2 ? 0.6 : 1.1), s * 0.12);
      c.globalCompositeOperation = 'source-over';
    },
  },
};

export const Weather: React.FC<{ region: string }> = ({ region }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const fx = useContext(FxContext);
  const ui = useUi();
  const light = ui === 'map' || ui === 'manga';
  useEffect(() => {
    const el = ref.current;
    const air = AIR[region];
    const c = el?.getContext('2d');
    if (!el || !air || !c || fx === 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const board = el.parentElement!;
    const colors = (light && air.dark) || air.colors;
    let w = 0;
    let h = 0;
    let bits: Bit[] = [];
    const fit = () => {
      w = el.width = el.offsetWidth;
      h = el.height = el.offsetHeight;
      const n = Math.round(air.n * Math.min(1.6, (w * h) / 180000) * (fx === 1 ? 0.5 : 1));
      bits = Array.from({ length: n }, (_, i) => bits[i] ?? { x: Math.random() * w, y: Math.random() * h, z: 0.5 + Math.random() * 0.8, a: Math.random() * 6.3, spin: Math.random() * 1.6 - 0.8, p: Math.random(), k: i, vx: 0, vy: 0 });
    };
    const eye = new ResizeObserver(fit);
    eye.observe(el);
    fit();
    const push = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      const x = ((e.clientX - box.left) / box.width) * w;
      const y = ((e.clientY - box.top) / box.height) * h;
      for (const b of bits) {
        const d = Math.hypot(b.x - x, b.y - y) + 12;
        if (d > 130) continue;
        b.vx += ((b.x - x) / d) * (130 - d) * 3.2;
        b.vy += ((b.y - y) / d) * (130 - d) * 3.2;
      }
    };
    board.addEventListener('pointerdown', push);
    let frame = 0;
    let last = 0;
    const paint = (now: number) => {
      frame = requestAnimationFrame(paint);
      if (now - last < 32) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.clearRect(0, 0, w, h);
      if (air.scene) {
        c.fillStyle = colors[0];
        air.scene(c, w, h, t);
      }
      const edge = air.size * 2 + 10;
      for (const b of bits) {
        const drag = Math.exp(-2.4 * dt);
        b.vx *= drag;
        b.vy *= drag;
        b.x += (air.dx * b.z + b.vx + Math.cos(t * 0.9 + b.p * 12) * air.sway) * dt;
        b.y += (air.dy * b.z + b.vy + Math.sin(t * 0.7 + b.p * 9) * air.sway * 0.25) * dt;
        b.a += b.spin * dt;
        // what leaves on one side comes back on the other, somewhere else
        if (b.x < -edge || b.x > w + edge) {
          b.x = b.x < 0 ? w + edge : -edge;
          b.y = Math.random() * h;
        }
        if (b.y < -edge || b.y > h + edge) {
          b.y = b.y < 0 ? h + edge : -edge;
          b.x = Math.random() * w;
        }
        c.setTransform(1, 0, 0, 1, b.x, b.y);
        c.rotate(b.a);
        c.globalAlpha = air.alpha * Math.min(1, 0.35 + b.z * 0.55);
        c.fillStyle = c.strokeStyle = colors[b.k % colors.length];
        air.draw(c, air.size * b.z, b, t);
      }
    };
    frame = requestAnimationFrame(paint);
    return () => {
      cancelAnimationFrame(frame);
      eye.disconnect();
      board.removeEventListener('pointerdown', push);
    };
  }, [region, fx, light]);
  return fx === 0 ? null : <canvas ref={ref} className="jl-air" aria-hidden="true" />;
};

/** lands that have an air; a test keeps the list complete */
export const AIRS = Object.keys(AIR);
