// What the main deck is made of: monsters, spells and traps, and the monsters by level.
import React from 'react';
import type { CardEntry, Language } from '../types';
import { isMonsterCard, isSpellCard } from '../utils/deckRules';

export const DeckMeter: React.FC<{ lang: Language; cards: { card: CardEntry; count: number }[] }> = ({ lang, cards }) => {
  const n = { m: 0, s: 0, t: 0 };
  // levels 1-4 need no tribute, 5-6 one, 7 and more two
  const lv = [0, 0, 0];
  for (const { card, count } of cards) {
    if (isMonsterCard(card)) {
      n.m += count;
      lv[card.level <= 4 ? 0 : card.level <= 6 ? 1 : 2] += count;
    } else if (isSpellCard(card)) n.s += count;
    else n.t += count;
  }
  if (!cards.length) return null;
  const L = (vi: string, en: string) => (lang === 'vi' ? vi : en);
  return (
    <div className="db-meter">
      <div className="bar">
        <i data-k="m" style={{ flexGrow: n.m }} />
        <i data-k="s" style={{ flexGrow: n.s }} />
        <i data-k="t" style={{ flexGrow: n.t }} />
      </div>
      <span data-k="m">
        <b>{n.m}</b> {L('quái', 'monsters')}
      </span>
      <span data-k="s">
        <b>{n.s}</b> {L('phép', 'spells')}
      </span>
      <span data-k="t">
        <b>{n.t}</b> {L('bẫy', 'traps')}
      </span>
      <span className="lv" title={L('Quái cấp 1-4, 5-6, 7 trở lên', 'Monsters of level 1-4, 5-6, 7 and more')}>
        {L('Cấp', 'Lv')} 1-4 <b>{lv[0]}</b>, 5-6 <b>{lv[1]}</b>, 7+ <b>{lv[2]}</b>
      </span>
    </div>
  );
};
