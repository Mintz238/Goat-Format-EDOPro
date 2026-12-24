// The lobby's interfaces. The classic one is the original look and defines nothing here.
// Each of the others has a palette (this file), a layout (src/ui/*.tsx) and a stylesheet (src/styles/themes.css).
import usedColors from 'virtual:theme-colors';
import type { UiThemeId } from '../types';

export const UI_THEMES: { id: UiThemeId; vi: string; en: string; desc_vi: string; desc_en: string }[] = [
  { id: 'classic', vi: 'Mặc định', en: 'Default', desc_vi: 'Đá và vàng, menu dọc bên trái.', desc_en: 'Stone and gold, menu on the left.' },
  { id: 'pharaoh', vi: 'Lăng Mộ Pharaoh', en: "Pharaoh's Tomb", desc_vi: 'Xanh đêm, vàng cho việc chính.', desc_en: 'Night blue, gold for the main action.' },
  { id: 'battle', vi: 'Battle City', en: 'Battle City', desc_vi: 'Nhân vật lớn, mảng chéo mạnh mẽ.', desc_en: 'Big duelists, bold slanted panels.' },
  { id: 'map', vi: 'Bản Đồ Cổ', en: 'Ancient Map', desc_vi: 'Giấy cói sáng, mỗi chế độ một địa điểm.', desc_en: 'Bright papyrus, one place per mode.' },
  { id: 'table', vi: 'Bàn Đấu', en: 'Duel Table', desc_vi: 'Mọi thứ là lá bài trên thảm đấu.', desc_en: 'Everything is a card on the duel mat.' },
  { id: 'manga', vi: 'Manga', en: 'Manga', desc_vi: 'Khung truyện tranh đen trắng, nhấn đỏ.', desc_en: 'Black and white comic panels with red.' },
];

/** The interface everybody plays with. The others are kept in the code but cannot be chosen any more, and nobody tests them. */
export const LOBBY_UI: UiThemeId = 'battle';

export const isUiTheme = (x: unknown): x is UiThemeId => UI_THEMES.some((t) => t.id === x);

type RGB = [number, number, number];

interface Palette {
  light: boolean;
  ink: string;
  muted: string;
  /** titles and highlighted numbers */
  gold: string;
  /** backgrounds from the deepest (wells, inputs) to the most raised */
  deep: string;
  panel: string;
  raised: string;
  line: string;
  lineStrong: string;
}

const PALETTES: Record<Exclude<UiThemeId, 'classic'>, Palette> = {
  pharaoh: { light: false, ink: '#f0e8d4', muted: '#a9bfbf', gold: '#edc465', deep: '#0c1a21', panel: '#152c35', raised: '#234653', line: '#2f505a', lineStrong: '#c39a45' },
  battle: { light: false, ink: '#ffffff', muted: '#b9c6f3', gold: '#ffd60a', deep: '#080e26', panel: '#0f1a44', raised: '#24357a', line: '#33468f', lineStrong: '#ffd60a' },
  map: { light: true, ink: '#2b1a10', muted: '#674527', gold: '#8f2612', deep: '#ead09a', panel: '#f4e3b8', raised: '#e4c78c', line: '#b48a50', lineStrong: '#7a4a24' },
  table: { light: false, ink: '#ffffff', muted: '#b9d8cb', gold: '#ffd860', deep: '#0a261e', panel: '#123a2f', raised: '#1f5746', line: '#35705d', lineStrong: '#e5b93f' },
  manga: { light: true, ink: '#0a0a0a', muted: '#4d4d4d', gold: '#c40026', deep: '#f1f1f1', panel: '#ffffff', raised: '#dedede', line: '#8f8f8f', lineStrong: '#0a0a0a' },
};

const toRgb = (h: string): RGB => [0, 2, 4].map((i) => parseInt(h.replace('#', '').slice(i, i + 2), 16)) as RGB;
const css = (c: RGB, a = 1) => (a >= 1 ? `rgb(${c.map(Math.round).join(',')})` : `rgba(${c.map(Math.round).join(',')},${a.toFixed(3)})`);
const mix = (a: RGB, b: RGB, k: number): RGB => a.map((v, i) => v + (b[i] - v) * k) as RGB;
const lum = (c: RGB) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const hue = ([r, g, b]: RGB) => {
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
/** Moves a colour toward black or white until it reads on `bg`. */
const readable = (c: RGB, bg: RGB, min: number): RGB => {
  const to: RGB = lum(bg) > 0.35 ? [0, 0, 0] : [255, 255, 255];
  let out = c;
  for (let k = 0; k <= 1 && contrast(out, bg) < min; k += 0.04) out = mix(c, to, k);
  return out;
};

/** What a colour of the classic interface becomes. `name` is `<role>-<hex>` (see themeColors.ts). */
function mapColor(p: Palette, name: string): string {
  const role = name[0];
  const hex = name.slice(2);
  const c = toRgb(hex);
  const a = hex.length === 8 ? parseInt(hex.slice(6), 16) / 255 : 1;
  const [ink, muted, gold, deep, panel, raised, line, strong] = [p.ink, p.muted, p.gold, p.deep, p.panel, p.raised, p.line, p.lineStrong].map(toRgb);
  const chroma = (Math.max(...c) - Math.min(...c)) / 255;
  const l = (Math.max(...c) + Math.min(...c)) / 510;
  const h = hue(c);
  const warm = h >= 18 && h <= 62;
  const neutral = chroma < 0.12 || (warm && (chroma < 0.32 || (l > 0.78 && chroma < 0.37)));

  if (role === 't') {
    if (l < 0.22) return css(c, a); // dark text sits on a bright fill
    if (neutral) return css(l > 0.8 ? ink : muted, a);
    if (warm) return css(gold, a);
    return css(readable(c, panel, 4.6), a);
  }
  if (role === 'b') {
    const white = l > 0.93 && a < 0.5;
    if (white) return css(ink, a * (p.light ? 0.7 : 1));
    if (l > 0.42 && a > 0.6) return css(c, a); // a bright fill: buttons, progress bars
    if (neutral || (warm && l < 0.3)) return css(l < 0.12 ? mix(deep, panel, l / 0.12) : mix(panel, raised, Math.min(1, (l - 0.12) / 0.2)), a);
    return p.light ? css(mix(c, panel, a > 0.6 ? 0.8 : 0.45), a) : css(c, a);
  }
  if (l > 0.93 && chroma < 0.05) return css(ink, a);
  if (neutral) return css(l > 0.6 ? strong : line, a);
  if (warm) return css(l < 0.32 ? line : strong, a);
  return css(p.light ? readable(c, panel, 2.6) : c, a);
}

/** Rules for one interface: its variables, and the classic ones again inside `.keep-dark` (card frames). */
function rules(id: Exclude<UiThemeId, 'classic'>): string {
  const p = PALETTES[id];
  const vars = usedColors.map((n) => `--${n}:${mapColor(p, n)}`).join(';');
  const keep = usedColors
    .map((n) => {
      const c = toRgb(n.slice(2));
      return `--${n}:${css(c, n.length === 10 ? parseInt(n.slice(8), 16) / 255 : 1)}`;
    })
    .join(';');
  return (
    `[data-ui=${id}]{${vars};--text-main:${p.ink};--text-muted:${p.muted};--gold-bright:${p.gold};--gold-mid:${p.lineStrong};--gold-dark:${p.line};` +
    `--bg-panel:${p.panel};--bg-stone:${p.panel};--bg-basalt:${p.panel};--bg-obsidian:${p.deep};--u-deep:${p.deep};--u-panel:${p.panel};--u-raised:${p.raised};--u-line:${p.line};--u-ink:${p.ink};--u-muted:${p.muted}}` +
    `[data-ui=${id}] .keep-dark{${keep};--text-main:#f4ebd8;--text-muted:#b3a48b;--gold-bright:#f5d16c;--gold-mid:#c79838;--gold-dark:#6f501a;color:#f4ebd8}`
  );
}

let style: HTMLStyleElement | null = null;
/** Puts the variables of the chosen interface on the page. */
export function applyUiTheme(id: UiThemeId): void {
  if (!style) {
    style = document.createElement('style');
    style.id = 'ui-theme-colors';
    document.head.appendChild(style);
  }
  style.textContent = id === 'classic' ? '' : rules(id);
  if (id === 'classic') delete document.documentElement.dataset.ui;
  else document.documentElement.dataset.ui = id;
}
