// Vite plugin: makes the colours written in the lobby's inline styles follow the chosen interface.
//
// Views write plain colours (`color: '#d8c2a8'`). At build time each one becomes a CSS variable with
// the written colour as its fallback: `var(--t-d8c2a8, #d8c2a8)`. The classic interface defines none of
// these variables, so it looks exactly as written; the others define them (src/ui/themes.ts).
// The prefix is the colour's role, taken from the property it belongs to:
//   t = text, b = background, l = line (borders, outlines, strokes)
// Shadows are left alone. So are files with their own fixed look (SKIP).
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

const VIRTUAL = 'virtual:theme-colors';
/** the card frame and the foils imitate printed cards; src/ui is written for the themes themselves */
const SKIP = /[\\/](ui[\\/]|CardDetailPanel|CardArtwork|FoilLayer)/;
const EXTRA = /[\\/]utils[\\/](rankSystem|playerStats|rarity)\.ts$/;
const COLOR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*[\d.]+\s*)?\)/g;
const PROP = /\b(color|[a-zA-Z]*[tT]ext|background(?:Color|Image)?|[a-zA-Z]*[bB]g|border\w*|outline|stroke|fill|boxShadow|textShadow|filter|glow)\b\s*(?::|=)/g;

const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, '0');
/** '#abc' / 'rgba(1, 2, 3, 0.5)' -> 'aabbcc' / '01020380' */
export function canonical(c: string): string {
  if (c[0] === '#') {
    const h = c.slice(1).toLowerCase();
    return h.length === 3 ? [...h].map((x) => x + x).join('') : h;
  }
  const [r, g, b, a] = c.match(/[\d.]+/g)!.map(Number);
  return hex2(r) + hex2(g) + hex2(b) + (a === undefined || a === 1 ? '' : hex2(a * 255));
}

function roleAt(code: string, at: number): 't' | 'b' | 'l' | null {
  let prop = '';
  PROP.lastIndex = 0;
  const from = Math.max(0, at - 700);
  for (const m of code.slice(from, at).matchAll(PROP)) prop = m[1];
  if (/Shadow|filter|glow/.test(prop)) return null;
  if (/^background|[bB]g$/.test(prop)) return 'b';
  if (/^(border|outline|stroke|fill)/.test(prop)) return 'l';
  return 't';
}

function rewrite(code: string, used?: Set<string>): string {
  return code.replace(COLOR, (c, at: number) => {
    const before = code[at - 1];
    if (!/['"`\s(,]/.test(before ?? '')) return c;
    const role = roleAt(code, at);
    if (!role) return c;
    const name = `${role}-${canonical(c)}`;
    used?.add(name);
    return `var(--${name}, ${c})`;
  });
}

const wanted = (file: string) => !SKIP.test(file) && (file.endsWith('.tsx') || EXTRA.test(file));

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

export function themeColors(): Plugin {
  const src = resolve(__dirname, 'src');
  return {
    name: 'goat-theme-colors',
    enforce: 'pre',
    resolveId: (id) => (id === VIRTUAL ? '\0' + VIRTUAL : null),
    load(id) {
      if (id !== '\0' + VIRTUAL) return null;
      const used = new Set<string>();
      for (const f of walk(src).filter(wanted)) rewrite(readFileSync(f, 'utf8'), used);
      return `export default ${JSON.stringify([...used].sort())};`;
    },
    transform(code, id) {
      const file = resolve(id.split('?')[0]);
      return file.startsWith(src) && wanted(file) ? { code: rewrite(code), map: null } : null;
    },
  };
}
