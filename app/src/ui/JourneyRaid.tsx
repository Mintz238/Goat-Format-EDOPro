// "Săn trùm" (journey/raid.ts): the Page Eater of this week, its five faces, the decks that can be sent against it.
import { plural } from '../utils/num';
import React, { useMemo, useState } from 'react';
import type { JourneyData } from '../journey/types';
import type { JourneyMeta } from '../journey/meta';
import { featDef } from '../journey/meta';
import { instText } from '../journey/env';
import { acesOf } from '../journey/hall';
import { dayKey } from '../journey/daily';
import { daysLeft, EATER, faceOpen, FACE_LINES, FACE_LP, facesOf, fallen, FELL_LINES, hungerOf, LAST_FACE, raidDecks, raidDone, raidEnemy, RAID_PAY, raidShare, raidState, takeSpoil, type RaidDeck, type RaidGain } from '../journey/raid';
import { relicDef } from '../journey/relics';
import { chapterDef, POWER_OF, regionDef } from '../journey/world';
import { soulDef, soulName } from '../journey/heroes';
import { audio } from '../utils/audio';
import { missingPic } from '../utils/missingPic';
import { Ico, Icon } from './icons';
import { useTune } from '../music/player';
import { Art } from './JourneyRooms';
import { Btn, CountUp, Face, hueVars, nameOf, say, tr, useRoom, type Lang } from './JourneyLands';

const num = (n: number, lang: Lang) => n.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US');

export const RaidTab: React.FC<{
  data: JourneyData;
  meta: JourneyMeta;
  lang: Lang;
  themed: boolean;
  busy: boolean;
  onMeta: (m: JourneyMeta) => void;
  onFight: (face: number, deck: string) => Promise<RaidGain | null>;
}> = ({ data, meta, lang, themed, busy, onMeta, onFight }) => {
  useTune('shadow', 'fight');
  const L = say(lang);
  const room = useRoom<HTMLDivElement>(318, 880);
  const s = raidState(meta);
  const faces = facesOf(s.week);
  const first = faces.find((f) => faceOpen(s, f.i))?.i ?? LAST_FACE;
  const [at, setAt] = useState(first);
  const decks = raidDecks(data, meta, s);
  const [pick, setPick] = useState(() => (decks.find((d) => !d.tired) ?? decks[0])?.entry.id ?? '');
  const [last, setLast] = useState<RaidGain | null>(null);
  const done = raidDone(s);
  const deck = decks.find((d) => d.entry.id === pick) ?? decks[0];
  const go = async () => {
    setLast(null);
    const gain = await onFight(at, deck.entry.id);
    if (!gain) return;
    setLast(gain);
    audio.playSfx(gain.fell ? 'ultra_pull' : 'card_flip');
    const next = decks.find((d) => !d.tired && d.entry.id !== deck.entry.id);
    if (next) setPick(next.entry.id);
  };
  const look = (i: number) => {
    audio.playSfx('card_flip');
    setAt(i);
    setLast(null);
  };
  return (
    <div ref={room} className="jl-raid" data-done={done || undefined} data-spoils={(done && !!s.spoils?.length) || undefined}>
      <section className="beast">
        <Art id={18161786} />
        <header>
          <h1>{tr(EATER.name, lang)}</h1>
          <small>
            {done ? L('đã nằm xuống', 'lies still') : L(`còn ${daysLeft()} ngày`, `${plural(daysLeft(), 'day')} left`)}
            {(meta.raidWins ?? 0) > 0 && ` · ${L(`đã hạ ${meta.raidWins} lần`, meta.raidWins === 1 ? 'beaten once' : `beaten ${meta.raidWins} times`)}`}
          </small>
          <b className="all" aria-label={L('LP còn lại của cả năm khuôn mặt', 'LP left of all five faces')}>
            <i style={{ width: `${raidShare(s) * 100}%` }} />
            <span>{Math.ceil(raidShare(s) * 100)}%</span>
          </b>
        </header>
        <div className="faces">
          {faces.map((f) => {
            const lp = Math.max(0, s.left[f.i]);
            const hidden = f.i === LAST_FACE && fallen(s) < LAST_FACE;
            const r = regionDef(f.region);
            return (
              <button key={f.i} className={`${f.i === at && !done ? 'on' : ''} ${lp ? '' : 'dead'} ${hidden ? 'hid' : ''}`} style={hueVars(r.hue, { '--i': f.i })} data-journey={`face-${f.i}`} aria-label={hidden ? '?' : nameOf(data, f.boss, lang)} onClick={() => look(f.i)}>
                <span className="mask">{hidden ? <em>?</em> : <Face data={data} id={f.boss} />}</span>
                <b className="hp">
                  <i style={{ width: `${(lp / FACE_LP[f.i]) * 100}%` }} />
                </b>
                <small>{lp ? num(lp, lang) : L('Đã gục', 'Fallen')}</small>
              </button>
            );
          })}
        </div>
        {done ? <Spoils data={data} meta={meta} lang={lang} themed={themed} onMeta={onMeta} last={last} /> : last ? <Outcome gain={last} lang={lang} /> : <FaceInfo data={data} meta={meta} at={at} lang={lang} />}
      </section>
      <aside>
        <h2>
          {L('Ai ra trận?', 'Who goes?')} <small>{L('mỗi bộ một trận mỗi ngày', 'one duel per deck per day')}</small>
        </h2>
        <div className="decks">
          {decks.map((d, i) => (
            <DeckRow key={d.entry.id} d={d} i={i} on={d.entry.id === deck?.entry.id} data={data} lang={lang} onPick={() => (audio.playSfx('click'), setPick(d.entry.id))} />
          ))}
          <p>{L('Thắng một chương Hành Trình để thêm bộ bài của bạn vào đây.', 'Win a chapter of the Journey to add your own deck here.')}</p>
        </div>
        {last?.fell && !done ? (
          <Btn themed={themed} main big dj="raid-next" onClick={() => look(first)}>
            {L('Khuôn mặt kế tiếp', 'The next face')} ➜
          </Btn>
        ) : (
        <Btn themed={themed} main big dj="raid-go" disabled={busy || done || !deck || deck.tired || !faceOpen(s, at)} onClick={() => void go()}>
          <Icon name="sword" size={20} />{' '}
          {done ? L('Hẹn tuần sau', 'See you next week') : s.left[at] <= 0 ? L('Khuôn mặt này đã gục', 'This face has fallen') : !faceOpen(s, at) ? L('Chưa quay ra', 'Still turned away') : deck?.tired ? L('Bộ này đã đấu hôm nay', 'This deck fought today') : L('Vào trận', 'Fight')}
        </Btn>
        )}
      </aside>
    </div>
  );
};

const DeckRow: React.FC<{ d: RaidDeck; i: number; on: boolean; data: JourneyData; lang: Lang; onPick: () => void }> = ({ d, i, on, data, lang, onPick }) => {
  const L = say(lang);
  const e = d.entry;
  const who = soulName(soulDef(e.soul), lang);
  const ch = e.chapter ? chapterDef(e.chapter) : null;
  return (
    <button className={`${on ? 'on' : ''} ${d.tired ? 'tired' : ''}`} data-journey={`raid-deck-${i}`} onClick={onPick}>
      <span className="fan">
        {acesOf(data, e.deck, 3).map((c, k) => (
          <img key={c.base} src={`goat://pics/${c.base}.jpg`} alt="" style={{ '--i': [0, -1, 1][k] } as React.CSSProperties} onError={missingPic} />
        ))}
      </span>
      <span className="txt">
        <b>{d.loan ? L(`Bài mượn: ${who}`, `Lent: ${who}`) : ch ? `${ch.icon} ${tr(ch.name, lang)}` : L('Lần thắng gần nhất', 'The last won run')}</b>
        <small>
          {!d.loan && `${who} · `}
          {L(`${e.deck.length} lá · ${e.env.length} ấn ký`, `${plural(e.deck.length, 'card')} · ${plural(e.env.length, 'sigil')}`)}
          {e.maxLp > 0 && ` · ${num(e.maxLp, lang)} LP`}
        </small>
      </span>
      {d.tired && <em>{L('mai đấu tiếp', 'rests today')}</em>}
    </button>
  );
};

/** What waits behind the chosen face. */
const FaceInfo: React.FC<{ data: JourneyData; meta: JourneyMeta; at: number; lang: Lang }> = ({ data, meta, at, lang }) => {
  const L = say(lang);
  const s = raidState(meta);
  const f = facesOf(s.week)[at];
  const r = regionDef(f.region);
  const hidden = at === LAST_FACE && fallen(s) < LAST_FACE;
  const info = useMemo(() => {
    const e = raidEnemy(data, s, at);
    const power = e.env.find((x) => x.id === POWER_OF[f.boss]);
    return { law: instText(data, e.law!, 'enemy', lang), power: power && instText(data, power, 'enemy', lang), hunger: hungerOf(s).flatMap((id) => e.env.find((x) => x.id === id) ?? []).map((x) => instText(data, x, 'enemy', lang).text) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, s.week, at, fallen(s), lang]);
  if (hidden)
    return (
      <div className="info">
        <p className="tale">{tr(EATER.text, lang)}</p>
        <p>{tr(EATER.hidden, lang)}</p>
      </div>
    );
  return (
    <div className="info" key={at}>
      <h2>
        {nameOf(data, f.boss, lang)}
        <small>
          {r.icon} {tr(r.name, lang)}
        </small>
      </h2>
      <p className="tale">{at === LAST_FACE ? tr(EATER.last, lang) : tr(FACE_LINES[at], lang)}</p>
      <ul>
        <li>
          <b>⚖ {info.law.name}.</b> {info.law.text}
        </li>
        {info.power && (
          <li>
            <b>⚡ {info.power.name}.</b> {info.power.text}
          </li>
        )}
        {info.hunger.length > 0 && (
          <li>
            <b>🩸 {L('Đói', 'Hunger')}.</b> {info.hunger.join(' ')}
          </li>
        )}
      </ul>
      <footer>
        {L(`Vết thương giữ nguyên tới hết tuần. Cứ 1000 LP: 💠 ${RAID_PAY.perK}, một khuôn mặt: 💠 ${RAID_PAY.face}, cả con: 💠 ${RAID_PAY.all} và một cổ vật.`, `Wounds stay for the week. Per 1000 LP: 💠 ${RAID_PAY.perK}, a face: 💠 ${RAID_PAY.face}, the whole beast: 💠 ${RAID_PAY.all} and a relic.`)}
      </footer>
    </div>
  );
};

const Outcome: React.FC<{ gain: RaidGain; lang: Lang }> = ({ gain, lang }) => {
  const L = say(lang);
  return (
    <div className="info hit" data-journey="raid-result">
      <h2 className={gain.fell ? 'fell' : ''}>{gain.fell ? L('Khuôn mặt gục xuống', 'The face falls') : gain.dealt ? L('Vết thương còn đó', 'The wound stays') : L('Không một vết xước', 'Not a scratch')}</h2>
      <strong>
        −<CountUp n={gain.dealt} /> LP
      </strong>
      <p className="tale">
        {gain.fell
          ? tr(FELL_LINES[Math.min(FELL_LINES.length - 1, gain.face)], lang)
          : gain.dealt
            ? L('Nó lùi lại, tay ôm mép giấy rách. Mai nó vẫn chưa lành.', 'It backs away, holding the torn edge. Tomorrow it will not have healed.')
            : L('Nó còn chưa thèm nuốt xong miếng đang nhai.', 'It did not even stop chewing.')}
      </p>
      {gain.shards > 0 && <span className="pay">💠 +{gain.shards}</span>}
    </div>
  );
};

/** The beast is down: what it coughed up. */
const Spoils: React.FC<{ data: JourneyData; meta: JourneyMeta; lang: Lang; themed: boolean; onMeta: (m: JourneyMeta) => void; last: RaidGain | null }> = ({ meta, lang, themed, onMeta, last }) => {
  const L = say(lang);
  const left = meta.raid?.spoils ?? [];
  const boon = meta.boon ? relicDef(meta.boon) : undefined;
  return (
    <div className="info spoils">
      <p className="tale">{tr(EATER.gone, lang)}</p>
      {left.length > 0 ? (
        <>
          <h2>
            {L('Chọn một món mang theo chuyến tới', 'Take one along on your next journey')}
            {last?.all && (
              <span className="pay">
                💠 +{last.shards}
                {last.feats.map((f) => ` · ${featDef(f)?.icon} ${tr(featDef(f)?.name, lang)}`).join('')}
              </span>
            )}
          </h2>
          <div className="relics">
            {left.map((id) => {
              const r = relicDef(id)!;
              return (
                <Btn
                  key={id}
                  themed={themed}
                  dj={`spoil-${id}`}
                  onClick={() => {
                    audio.playSfx('confirm');
                    onMeta(takeSpoil(meta, id));
                  }}
                >
                  <Ico e={r.icon} />
                  <b>{tr(r.name, lang)}</b>
                  <small>{tr(r.text, lang)}</small>
                </Btn>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {boon && (
            <h2>
              {boon.icon} {tr(boon.name, lang)} <small>{L('đang đợi ở đầu chuyến đi tới', 'waits at the start of your next journey')}</small>
            </h2>
          )}
          <p>{L('Thứ Hai tới nó sẽ bò về với năm khuôn mặt khác.', 'Next Monday it crawls back with five other faces.')}</p>
        </>
      )}
    </div>
  );
};

/** Something to do here today: a face stands and a deck is fresh. */
export function raidCalls(data: JourneyData, meta: JourneyMeta): boolean {
  const s = raidState(meta);
  return !raidDone(s) && raidDecks(data, meta, s, dayKey()).some((d) => !d.tired);
}
