// "Sổ tay" (journey/handbook.ts): the words on the left, one page of the notebook on the right. A shelf of the Book and a window of the run.
import { lpNum, numLang, plural } from '../utils/num';
import { Ico } from './icons';
import React, { useMemo, useState } from 'react';
import type { JourneyData, JourneyRun } from '../journey/types';
import { instText } from '../journey/env';
import { HAND_GROUPS, handEntry, HANDBOOK, handOpen } from '../journey/handbook';
import { chapterDef, DARKNESS, regionDef } from '../journey/world';
import { soulDef, soulName } from '../journey/heroes';
import { audio } from '../utils/audio';
import { lookName, TierBand } from './TierMark';
import { nameOf, say, tr, type Lang } from './JourneyLands';

/** How this thing stands in the run right now, or null. */
function now(id: string, run: JourneyRun, data: JourneyData, lang: Lang): string | null {
  const L = say(lang);
  const stage = run.rules ? run.stages?.at(-1) : undefined;
  const land = stage && regionDef(stage.region);
  switch (id) {
    case 'lp':
      return L(`Bạn còn ${lpNum(run.lp)} trên ${lpNum(run.maxLp)} LP.`, `You have ${lpNum(run.lp)} of ${lpNum(run.maxLp)} LP.`);
    case 'gold':
      return L(`Bạn có ${run.gold.toLocaleString(numLang.id)} vàng.`, `You have ${run.gold.toLocaleString(numLang.id)} gold.`);
    case 'star':
      return run.lives ? L(`Bạn được thua thêm ${run.lives} trận.`, `You may lose ${run.lives} more duel${run.lives > 1 ? 's' : ''}.`) : L('Bạn không còn sao nào.', 'You have no star.');
    case 'land':
      return land ? L(`Bạn đang ở ${tr(land.name, lang)}.`, `You are in ${tr(land.name, lang)}.`) : null;
    case 'law':
      return land && stage ? (stage.quiet ? L('Luật của vùng này đang ngủ.', 'The law of this land is asleep.') : ((t) => `${t.name}: ${t.text}`)(instText(data, stage.law, 'enemy', lang))) : null;
    case 'sigil':
      return L(`Bạn có ${run.env.length} ấn ký.`, `You have ${run.env.length} sigil${run.env.length === 1 ? '' : 's'}.`);
    case 'mod': {
      const n = run.deck.filter((c) => c.mods.length).length;
      return L(`${n} trên ${run.deck.length} lá của bạn có modify.`, `${n} of your ${plural(run.deck.length, 'card')} have a modifier.`);
    }
    case 'soul': {
      const s = run.rules && soulDef(run.rules.soul);
      return s ? L(`Bạn đang đi cùng ${soulName(s, lang)}.`, `You travel with ${soulName(s, lang)}.`) : null;
    }
    case 'relic':
      return run.rules ? L(`Bạn có ${run.relics?.length ?? 0} cổ vật.`, `You have ${run.relics?.length ?? 0} relic${run.relics?.length === 1 ? '' : 's'}.`) : null;
    case 'nemesis':
      return run.nemesis && !run.nemesis.done ? L(`Đang chờ bạn: ${nameOf(data, run.nemesis.id, lang)}.`, `Waiting for you: ${nameOf(data, run.nemesis.id, lang)}.`) : null;
    case 'dark':
      return run.rules ? (run.rules.level ? L(`Bóng tối mức ${run.rules.level}: ${tr(DARKNESS[run.rules.level - 1], lang)}`, `Darkness ${run.rules.level}: ${tr(DARKNESS[run.rules.level - 1], lang)}`) : L(`${tr(chapterDef(run.rules.chapter).name, lang)}, không bóng tối.`, `${tr(chapterDef(run.rules.chapter).name, lang)}, no darkness.`)) : null;
    default:
      return null;
  }
}

export const Handbook: React.FC<{ lang: Lang; first?: string; run?: JourneyRun | null; data?: JourneyData | null }> = ({ lang, first, run = null, data = null }) => {
  const L = say(lang);
  const list = useMemo(() => handOpen(run, data), [run, data]);
  const [open, setOpen] = useState(() => (first && list.some((e) => e.id === first) ? first : list[0].id));
  const e = handEntry(open)!;
  const live = run && data ? now(open, run, data, lang) : null;
  const no = HANDBOOK.indexOf(e) + 1;
  return (
    <div className="jl-words">
      <div className="words">
        {HAND_GROUPS.map((g) => (
          <section key={g.id}>
            <h3>{tr(g.name, lang)}</h3>
            <div>
              {list
                .filter((x) => x.group === g.id)
                .map((x) => (
                  <button
                    key={x.id}
                    className={x.id === open ? 'on' : ''}
                    aria-pressed={x.id === open}
                    data-hand-word={x.id}
                    onClick={() => {
                      audio.playSfx('card_flip');
                      setOpen(x.id);
                    }}
                  >
                    <Ico e={x.icon} /> {tr(x.short ?? x.name, lang)}
                  </button>
                ))}
            </div>
          </section>
        ))}
      </div>
      <article className="sheet" key={open}>
        <header>
          <Ico e={e.icon} />
          <h2>{tr(e.name, lang)}</h2>
          <small>{no}</small>
        </header>
        <p>{tr(e.text, lang)}</p>
        {(open === 'mod' || open === 'sigil') && (
          <div className="tm-legend">
            {(['C', 'B', 'A', 'S', 'XA'] as const).map((k) => (
              <TierBand key={k} look={k}>
                {lookName(k, lang)}
              </TierBand>
            ))}
          </div>
        )}
        {live && (
          <p className="live">
            <b>{L('Lúc này', 'Right now')}</b> {live}
          </p>
        )}
        <footer>{tr(e.aside, lang)}</footer>
      </article>
    </div>
  );
};
