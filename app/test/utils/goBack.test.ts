import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const src = new URL('../../src/', import.meta.url);
const files = (d: string): string[] => readdirSync(new URL(d, src), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${d}${f.name}/`) : f.name.endsWith('.tsx') ? [`${d}${f.name}`] : []));

// Back closes the topmost window through its close button or a tap beside it (utils/goBack.ts). A window with neither is a trap,
// except the few that want an answer or are still busy.
const WANTS_AN_ANSWER = ['components/PostDuelModal.tsx', 'components/ShopView.tsx', 'App.tsx', 'components/JourneyView.tsx', 'ui/Guide.tsx'];
test('every window of the lobby can be left with the Back button', () => {
  for (const f of files('').filter((x) => !WANTS_AN_ANSWER.includes(x))) {
    const s = readFileSync(new URL(f, src), 'utf8');
    for (const m of s.matchAll(/className="modal-backdrop[^"]*"([^>]*)>/g)) {
      const own = /onClick/.test(m[1]);
      const button = /data-back|lp-x|-close"|aria-label=\{[^}]*Close/.test(s.slice(m.index));
      assert.ok(own || button, `${f}: a window without a way back`);
    }
  }
});
