import { plural } from '../../utils/num';
import { Ico } from '../../ui/icons';
import React, { useMemo } from 'react';
import { OpponentRecord } from '../../types';
import { COLOR_TIERS } from '../../utils/rankSystem';
import { charName, H2HGrid, headToHead, MatchList, ModeCombat, modeView, rivals, TabProps } from './common';
import { Bar, Cols, Empty, FormDots, L, MiniBars, MODE_COLOR, pct, Panel, resultLetter, Ring, Row, SinceNote, Spotlight, Stat, WIN, wl } from './ui';

export const FreeDuelTab: React.FC<TabProps> = ({ campaign, stats, lang }) => {
  const mv = modeView(stats, 'free_duel');
  const matches = stats.recentMatches.filter((m) => m.source === 'free_duel');

  // per-mode opponent records; before they existed, rebuild what the recent list still holds
  const opponents = useMemo(() => {
    if (mv.m) return mv.m.opponents;
    const out: Record<string, OpponentRecord> = {};
    for (const m of matches) {
      const r = out[m.opponentId] ?? { duels: 0, wins: 0, losses: 0, draws: 0 };
      const w = m.winner === 'player';
      const d = m.winner === 'draw';
      out[m.opponentId] = { duels: r.duels + 1, wins: r.wins + (w ? 1 : 0), losses: r.losses + (!w && !d ? 1 : 0), draws: r.draws + (d ? 1 : 0) };
    }
    return out;
  }, [mv.m, matches]);
  const h2h = useMemo(() => headToHead(opponents, campaign), [opponents, campaign]);
  const rv = rivals(h2h);
  const form = matches.slice(0, 15).reverse().map((m) => resultLetter(m.winner));

  const tiers = ([1, 2, 3, 4, 5] as const).map((t) => ({ t, rec: mv.m?.tiers[String(t)] ?? { duels: 0, wins: 0 } }));
  const favTier = [...tiers].sort((a, b) => b.rec.duels - a.rec.duels)[0];
  const topWinTier = [...tiers].reverse().find((x) => x.rec.wins > 0);
  const hours = mv.m?.hours ?? new Array(24).fill(0);
  const peak = hours.some((h) => h > 0) ? hours.indexOf(Math.max(...hours)) : -1;

  return (
    <>
      <Panel gold accent={MODE_COLOR.free} style={{ background: 'linear-gradient(120deg, rgba(30, 80, 140, 0.35), rgba(20, 15, 11, 0.95) 55%)' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <Ring w={mv.w} d={mv.d} l={mv.l} size={84} label={L(lang, 'tỉ lệ thắng', 'win rate')} />
          <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="up-title" style={{ fontSize: 16, fontWeight: 900, color: '#9fd4ff', fontFamily: 'var(--font-display)' }}><Ico e="⚔" />{' '}{L(lang, 'Đấu Tự Do', 'Free Duel')}</div>
            <div style={{ fontSize: 13, color: '#cfdcea' }}>
              {mv.duels === 0
                ? L(lang, 'Chọn bất kỳ đối thủ và độ khó nào để luyện bài — mọi trận sẽ được ghi lại ở đây.', 'Pick any opponent and difficulty to practise — every duel is recorded here.')
                : L(lang, `Bạn đã đấu ${mv.duels} trận với ${h2h.length} đối thủ khác nhau.`, `${plural(mv.duels, 'duel')} against ${h2h.length} different opponents.`)}
            </div>
            {form.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>{L(lang, 'Phong độ', 'Form')}</span>
                <FormDots results={form} size={13} />
              </div>
            )}
          </div>
          <div className="up-tiles" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(80px, 1fr))', gap: 5 }}>
            <Stat label={L(lang, 'Thắng', 'Wins')} value={mv.w} color={WIN} />
            <Stat label={L(lang, 'Thua', 'Losses')} value={mv.l} color="#ff8e8e" />
            <Stat label={L(lang, 'Hoà', 'Draws')} value={mv.d} color="#9ec5ff" />
            <Stat label={L(lang, 'Chuỗi thắng', 'Streak')} value={`🔥 ${mv.m?.currentStreak ?? 0}`} sub={`${L(lang, 'kỷ lục', 'best')} ${mv.m?.bestStreak ?? 0}`} color="#ffb570" />
            <Stat label={L(lang, 'Trận 3 ván', 'Best of 3')} value={`${mv.m?.matchWins ?? 0}-${mv.m?.matchLosses ?? 0}`} color="#e5c28a" />
            <Stat
              label={L(lang, 'Thắng cấp cao nhất', 'Top tier won')}
              value={topWinTier ? (lang === 'vi' ? COLOR_TIERS[topWinTier.t].short_vi : COLOR_TIERS[topWinTier.t].short_en) : '—'}
              color={topWinTier ? COLOR_TIERS[topWinTier.t].accentText : 'var(--pf-dim, #8d7f68)'}
            />
          </div>
        </div>
      </Panel>

      <Cols min={300}>
        <Panel title={`📶 ${L(lang, 'THEO ĐỘ KHÓ', 'BY DIFFICULTY')}`}>
          {tiers.every((x) => x.rec.duels === 0) ? (
            <Empty>{L(lang, 'Chưa có trận nào được ghi theo độ khó.', 'No duels recorded by difficulty yet.')}</Empty>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {tiers.map(({ t, rec }) => {
                const ts = COLOR_TIERS[t];
                const rate = pct(rec.wins, rec.duels);
                return (
                  <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
                    <span style={{ width: 64, color: ts.accentText, fontWeight: 800, flexShrink: 0 }}>{lang === 'vi' ? ts.short_vi : ts.short_en}</span>
                    <Bar value={rec.duels > 0 ? rate : 0} color={ts.borderColor} h={7} />
                    <span style={{ width: 96, textAlign: 'right', fontFamily: 'var(--font-mono)', color: rec.duels ? 'var(--pf-soft, #e5d8c0)' : 'var(--pf-dim, #6d6150)', flexShrink: 0 }}>
                      {rec.duels > 0 ? `${rec.wins}/${rec.duels} · ${Math.round(rate)}%` : '—'}
                    </span>
                  </div>
                );
              })}
              {favTier && favTier.rec.duels > 0 && (
                <Row
                  k={L(lang, 'Độ khó hay chọn nhất', 'Favourite difficulty')}
                  v={lang === 'vi' ? COLOR_TIERS[favTier.t].name_vi : COLOR_TIERS[favTier.t].name_en}
                  color={COLOR_TIERS[favTier.t].accentText}
                />
              )}
            </div>
          )}
        </Panel>

        <Panel title={`⚔ ${L(lang, 'KÌNH ĐỊCH', 'RIVALS')}`}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 6 }}>
            <Spotlight
              caption={L(lang, 'BẠI TƯỚNG QUEN', 'TOP VICTIM')}
              color="#7ef2a6"
              id={rv.victim?.ch.id}
              name={charName(rv.victim?.ch, '', lang)}
              line={rv.victim && wl(lang, rv.victim.rec.wins, rv.victim.rec.losses)}
              empty={L(lang, 'Chưa hạ ai', 'Nobody yet')}
            />
            <Spotlight
              caption={L(lang, 'KHẮC TINH', 'NEMESIS')}
              color="#ff8e8e"
              id={rv.nemesis?.ch.id}
              name={charName(rv.nemesis?.ch, '', lang)}
              line={rv.nemesis && wl(lang, rv.nemesis.rec.wins, rv.nemesis.rec.losses)}
              empty={L(lang, 'Chưa thua ai', 'Unbeaten')}
            />
            <Spotlight
              caption={L(lang, 'BẠN TẬP QUEN', 'SPARRING PARTNER')}
              color="#9ec5ff"
              id={rv.regular?.ch.id}
              name={charName(rv.regular?.ch, '', lang)}
              line={rv.regular && `${rv.regular.rec.duels} ${L(lang, 'trận', rv.regular.rec.duels === 1 ? 'duel' : 'duels')}`}
              empty="—"
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              <Ico e="⏰" />{' '}{L(lang, 'Giờ hay đấu', 'When you duel')}
              {peak >= 0 && <b style={{ color: '#ffe07d' }}> · {L(lang, `cao điểm ${peak}h`, `peak ${peak}h`)}</b>}
            </div>
            <MiniBars
              values={hours}
              labels={hours.map((_, h) => (h % 6 === 0 ? `${h}h` : null))}
              titles={hours.map((v, h) => `${h}h: ${v}`)}
              color={MODE_COLOR.free}
              highlight={peak}
              height={34}
            />
          </div>
        </Panel>
      </Cols>

      <Panel title={`💥 ${L(lang, 'KỶ LỤC ĐẤU TỰ DO', 'FREE DUEL RECORDS')}`}>
        <ModeCombat m={mv.m} lang={lang} />
        {mv.partial && mv.duels > 0 && <SinceNote lang={lang} />}
      </Panel>

      <Cols min={300}>
        <Panel title={`📜 ${L(lang, 'TRẬN GẦN ĐÂY', 'RECENT DUELS')}`}>
          <MatchList matches={matches} campaign={campaign} lang={lang} />
        </Panel>
        <Panel title={`🎯 ${L(lang, 'THÀNH TÍCH ĐỐI ĐẦU', 'HEAD-TO-HEAD')}`}>
          <H2HGrid list={h2h} lang={lang} />
        </Panel>
      </Cols>
    </>
  );
};
