// What ties a Journey deck together, for the player: how the deck plays, what it lacks, why a card fits, which packs
// make a known deck. The numbers come from journey/synergy.ts.

import { plural } from '../utils/num';
import { Ico } from './icons';
import React, { useMemo } from 'react';
import type { DeckStyle, JourneyData, PackDef, PackFormula, RunCard, SynergyNeed } from '../journey/types';
import { deckCheck, formulasDone, linksIn, meets, packFit, synergyOf, type DeckCheck, type Why } from '../journey/synergy';
import { packCounts } from '../journey/run';
import type { JourneyRun } from '../journey/types';
import { RACE_ICON_TABLE } from '../utils/rarity';
import type { Language } from '../types';

const L = (lang: Language, vi: string, en: string) => (lang === 'vi' ? vi : en);

interface StyleText {
  icon: string;
  name: [string, string];
  how: [string, string];
  good: [string, string];
  bad: [string, string];
}
export const STYLE_TEXT: Record<DeckStyle, StyleText> = {
  aggro: {
    icon: '⚔', name: ['Đánh nhanh', 'Fast attack'],
    how: ['Ra quái khỏe từ lượt đầu và đánh không ngừng.', 'Strong monsters from turn one, always attacking.'],
    good: ['bộ chậm, bộ nhiều quái lật', 'slow decks and Flip decks'], bad: ['bẫy phá cả sân, bộ cầm chân và đốt máu', 'traps that clear the field, stall and burn'],
  },
  big: {
    icon: '👑', name: ['Quái lớn', 'Big monsters'],
    how: ['Giữ vật tế trên sân rồi gọi quái Cấp 5 trở lên.', 'Keep Tributes on the field, then summon Level 5+.'],
    good: ['bộ quái nhỏ', 'decks of small monsters'], bad: ['bị cướp quái, bị phá hết vật tế', 'stolen monsters and lost Tributes'],
  },
  control: {
    icon: '♟', name: ['Điều khiển', 'Control'],
    how: ['Đổi từng lá với địch, hơn bài rồi mới kết thúc.', 'Trade card for card, win once you have more.'],
    good: ['bộ dựa vào một lá chủ chốt', 'decks built on one key card'], bad: ['bộ đánh dồn từ lượt đầu', 'decks that rush from turn one'],
  },
  burn: {
    icon: '🔥', name: ['Đốt máu', 'Burn'],
    how: ['Cầm chân địch, trừ LP mà không cần đánh.', 'Hold them off and burn LP without attacking.'],
    good: ['bộ chỉ biết tấn công', 'decks that only attack'], bad: ['bị phá Phép/Bẫy, địch hồi LP', 'Spell/Trap removal and LP gain'],
  },
};
const of2 = (x: [string, string], lang: Language) => L(lang, x[0], x[1]);

const roleOf = (data: JourneyData, id: string) => data.synergy.roles.find((r) => r.id === id)!;
export const formulaName = (f: PackFormula, lang: Language) => L(lang, f.name_vi, f.name_en);

/** Why a card is on offer, short enough for a caption. */
export function whyText(data: JourneyData, why: Why, lang: Language): { text: string; tone: 'gold' | 'need' | 'link' | 'plain' } {
  if (why.k === 'formula') {
    const f = data.synergy.formulas.find((x) => x.id === why.id);
    return { text: `✨ ${f ? formulaName(f, lang) : ''}`, tone: 'gold' };
  }
  if (why.k === 'role') {
    const r = roleOf(data, why.role);
    return { text: L(lang, `${r.icon} Đang thiếu: ${r.name_vi}`, `${r.icon} Missing: ${r.name_en}`), tone: 'need' };
  }
  if (why.k === 'links') return { text: L(lang, `🔗 Hợp ${why.n} lá`, `🔗 Fits ${plural(why.n, 'card')}`), tone: 'link' };
  if (why.k === 'heavy') return { text: L(lang, '🐘 Đã đủ quái lớn', '🐘 Enough big ones'), tone: 'plain' };
  const t = data.traits.find((x) => x.id === why.trait);
  return { text: t ? `${t.icon} ${L(lang, `Hệ ${t.name_vi}`, t.name_en)}` : '', tone: 'plain' };
}
/** `noFormula`: the formula stands somewhere near already. */
export const WhyTag: React.FC<{ data: JourneyData; why: Why | null | undefined; noFormula?: boolean; lang: Language }> = ({ data, why, noFormula, lang }) => {
  if (!why || (noFormula && why.k === 'formula')) return null;
  const w = whyText(data, why, lang);
  return (
    <span className="dt-why" data-tone={w.tone}>
      {w.text}
    </span>
  );
};

/** How much of a pack is at home in the deck: a bar and a number. */
export const FitBar: React.FC<{ fits: number; of: number; best?: boolean; lang: Language }> = ({ fits, of, best, lang }) => (
  <span className="dt-fit" data-best={best || undefined}>
    <i>
      <i style={{ width: `${Math.round((100 * fits) / Math.max(1, of))}%` }} />
    </i>
    {L(lang, `Hợp ${fits}/${of} lá`, `${fits}/${of} fit`)}
  </span>
);

/** The pack to advise: the one most at home in the deck, when it is clearly at home. */
export function packFits(data: JourneyData, packs: readonly PackDef[], deck: readonly RunCard[]) {
  const fits = packs.map((p) => packFit(data, p, deck));
  const share = fits.map((f) => f.fits / f.of);
  const top = Math.max(...share);
  return fits.map((f, i) => ({ ...f, best: deck.length > 0 && top >= 0.4 && share.indexOf(top) === i }));
}

/** On top of the inside of a pack: how it plays, and the packs that make a formula with it. */
export const PackAbout: React.FC<{ data: JourneyData; pack: PackDef; opened: readonly string[]; lang: Language }> = ({ data, pack, opened, lang }) => {
  const st = STYLE_TEXT[pack.style];
  const pairs = data.synergy.formulas.filter((f) => f.packs.includes(pack.id));
  return (
    <section className="dt-about" data-journey="pack-about">
      <p>
        <b>
          {st.icon} {of2(st.name, lang)}.
        </b>{' '}
        {of2(st.how, lang)}
      </p>
      {pairs.length > 0 && (
        <ul>
          {pairs.map((f) => {
            const other = data.packs.find((p) => p.id === f.packs.find((x) => x !== pack.id))!;
            return (
              <li key={f.id} data-have={opened.includes(other.id) || undefined}>
                <b>
                  {L(lang, 'Ghép', 'With')} {other.icon} {L(lang, other.name_vi, other.name_en)}: {formulaName(f, lang)}
                </b>{' '}
                {L(lang, f.how_vi, f.how_en)}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

const useCheck = (data: JourneyData, deck: readonly RunCard[]): DeckCheck => useMemo(() => deckCheck(data, deck), [data, deck]);

/** One line under the title of the draft: how the deck plays and the jobs it has cards for. */
export const DeckStrip: React.FC<{ data: JourneyData; deck: readonly RunCard[]; lang: Language }> = ({ data, deck, lang }) => {
  const check = useCheck(data, deck);
  const st = STYLE_TEXT[check.style];
  return (
    <div className="dt-strip" data-journey="deck-strip">
      <b>
        {st.icon} {of2(st.name, lang)}
      </b>
      {check.roles
        .filter((r) => r.want > 0)
        .map((r) => {
          const def = roleOf(data, r.id);
          return (
            <span key={r.id} data-low={r.low || undefined} data-journey={`role-${r.id}`}>
              {def.icon} {L(lang, def.name_vi, def.name_en)}{' '}
              <em>
                {r.have}/{r.want}
              </em>
            </span>
          );
        })}
      {check.tooBig && <span data-low>{L(lang, '🐘 Nhiều quái lớn, thiếu vật tế', '🐘 Too many big monsters')}</span>}
    </div>
  );
};

/** The whole check-up, for the deck view. */
export const DeckCheckup: React.FC<{ data: JourneyData; run: JourneyRun; lang: Language }> = ({ data, run, lang }) => {
  const check = useCheck(data, run.deck);
  const st = STYLE_TEXT[check.style];
  const formulas = formulasDone(data, packCounts(run).keys());
  const lack = check.lacks[0] ? roleOf(data, check.lacks[0]) : null;
  const tip = check.tooBig
    ? L(lang, `Có ${check.big} quái cần vật tế. Bớt vài con, hoặc thêm lá gọi quái nhỏ ra sân.`, `${check.big} monsters need Tributes. Drop some, or add cards that bring small monsters.`)
    : lack
      ? L(lang, `Lần chọn bài tới, ưu tiên lá ${lack.name_vi.toLowerCase()}.`, `Next time you choose a card, look for ${lack.name_en.toLowerCase()}.`)
      : L(lang, 'Bộ bài đủ vai trò. Giờ hãy tìm lá mạnh hơn.', 'Every job is covered. Now look for stronger cards.');
  return (
    <section className="dt-check" data-journey="deck-check">
      <div className="who">
        <b>
          {st.icon} {of2(st.name, lang)}
        </b>
        <p>{of2(st.how, lang)}</p>
        <p>
          <strong>{L(lang, 'Mạnh trước', 'Beats')}</strong> {of2(st.good, lang)}. <strong>{L(lang, 'Ngại', 'Fears')}</strong> {of2(st.bad, lang)}.
        </p>
      </div>
      <div className="jobs">
        {check.roles
          .filter((r) => r.want > 0 || r.have > 0)
          .map((r) => {
            const def = roleOf(data, r.id);
            return (
              <span key={r.id} data-low={r.low || undefined}>
                <Ico e={def.icon} /> {L(lang, def.name_vi, def.name_en)}
                <u>
                  <u style={{ width: `${Math.min(100, r.want ? (100 * r.have) / r.want : 100)}%` }} />
                </u>
                <em>{r.want ? `${r.have}/${r.want}` : r.have}</em>
              </span>
            );
          })}
      </div>
      <p className="tip">💡 {tip}</p>
      {formulas.length > 0 && (
        <ul>
          {formulas.map((f) => (
            <li key={f.id}>
              <b>✨ {formulaName(f, lang)}</b> {L(lang, f.how_vi, f.how_en)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

/** cdb Type bits, for "Needs ... monsters". */
const RACES = RACE_ICON_TABLE.map(([bit, , vi, en]): [number, string, string] => [bit, vi, en]);
const ATTRS: [number, string, string][] = [
  [1, 'ĐẤT', 'EARTH'], [2, 'NƯỚC', 'WATER'], [4, 'LỬA', 'FIRE'], [8, 'GIÓ', 'WIND'], [16, 'ÁNH SÁNG', 'LIGHT'], [32, 'BÓNG TỐI', 'DARK'],
];
export function needText(data: JourneyData, n: SynergyNeed, lang: Language): string {
  if (n.t) {
    const t = data.synergy.tags.find((x) => x.id === n.t)!;
    return L(lang, t.need_vi, t.need_en);
  }
  const names = (n.r ? RACES : ATTRS).filter(([b]) => (n.r ?? n.a)! & b).map(([, vi, en]) => L(lang, vi, en));
  const cap = n.cap ? L(lang, ` (tới ${n.cap} ATK)`, ` (up to ${n.cap} ATK)`) : '';
  return n.r ? L(lang, `Quái ${names.join('/')}`, `${names.join('/')} monsters`) : L(lang, `Quái ${names.join('/')}${cap}`, `${names.join('/')} monsters${cap}`);
}

/** Under a card: what it needs and how much of that the deck has, and which cards of the deck it works with. */
export const CardTies: React.FC<{ data: JourneyData; card: RunCard; deck: readonly RunCard[]; nameOf: (id: number) => string; lang: Language }> = ({ data, card, deck, nameOf, lang }) => {
  const links = useMemo(() => linksIn(data, card.base, deck), [data, card, deck]);
  const needs = synergyOf(data, card.base).n ?? [];
  if (!needs.length && !links.length) return null;
  const names = [...new Set(links.map((i) => deck[i].base))].map(nameOf);
  return (
    <div className="dt-ties" data-journey="card-ties">
      {needs.length > 0 && (
        <div>
          <b>{L(lang, 'Cần:', 'Needs:')}</b>{' '}
          {needs.map((n, i) => {
            const have = deck.filter((c) => c.base !== card.base && meets(data, n, c.base)).length;
            return (
              <span key={i} data-low={have < 3 || undefined}>
                {needText(data, n, lang)} <em>{have}</em>
                {i < needs.length - 1 ? ', ' : ''}
              </span>
            );
          })}
        </div>
      )}
      <div className="with" title={names.join(', ')}>
        <b>🔗 {L(lang, `Hợp ${links.length} lá`, `Fits ${links.length}`)}</b>
        {names.length > 0 && `: ${names.join(', ')}`}
      </div>
    </div>
  );
};
