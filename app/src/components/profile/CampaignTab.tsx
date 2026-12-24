import { Ico } from '../../ui/icons';
import React, { useMemo } from 'react';
import { OpponentRecord } from '../../types';
import { clampColorTier, COLOR_TIERS, getMaxClearedTier, getNextRankDef, getProfileRp, MAX_RANK } from '../../utils/rankSystem';
import { charName, H2HGrid, headToHead, MatchList, ModeCombat, modeView, rivals, TabProps } from './common';
import { Bar, Cols, Empty, FormDots, fmt, L, MODE_COLOR, pct, Panel, Portrait, resultLetter, Ring, Row, SinceNote, Spotlight, Stat, wl } from './ui';

export const CampaignTab: React.FC<TabProps> = ({ profile, campaign, stats, lang }) => {
  const mv = modeView(stats, 'campaign');
  const ranks = [...campaign.ranks].sort((a, b) => a.rank - b.rank);
  const cur = ranks.find((r) => r.rank === profile.rank);
  const next = getNextRankDef(profile.rank, campaign.ranks);
  const rp = getProfileRp(profile);
  const curMin = cur?.min_rp ?? 0;
  const nextMin = next?.min_rp ?? curMin;
  const rankPct = next && nextMin > curMin ? Math.max(0, Math.min(100, ((rp - curMin) / (nextMin - curMin)) * 100)) : 100;
  const claimed = new Set(profile.claimedRankMilestones ?? []);

  // opponent records: the per-mode ones when they cover everything, else the shared ones
  const opponents = useMemo(() => {
    if (mv.m && !mv.partial) return mv.m.opponents;
    const out: Record<string, OpponentRecord> = { ...stats.opponentStats };
    for (const [id, w] of Object.entries(profile.characterWins)) {
      const r = out[id] ?? { duels: 0, wins: 0, losses: 0, draws: 0 };
      if (w > r.wins) out[id] = { ...r, wins: w, duels: Math.max(r.duels, w + r.losses + r.draws) };
    }
    return out;
  }, [mv.m, mv.partial, stats.opponentStats, profile.characterWins]);
  const h2h = useMemo(() => headToHead(opponents, campaign), [opponents, campaign]);
  const rv = rivals(h2h);

  const roster = useMemo(
    () =>
      [...campaign.characters].sort((a, b) => a.rank - b.rank || (a.order_index ?? 0) - (b.order_index ?? 0)),
    [campaign.characters]
  );
  const cleared = (id: string) => Boolean(profile.campaignCleared?.[id] || (profile.characterWins[id] || 0) > 0);
  const clearedCount = roster.filter((c) => cleared(c.id)).length;
  const tierCleared = [1, 2, 3, 4, 5].map((t) => roster.filter((c) => getMaxClearedTier(profile, c.id) >= t).length);

  const matches = stats.recentMatches.filter((m) => m.source === 'campaign');
  const form = matches.slice(0, 15).reverse().map((m) => resultLetter(m.winner));
  const masters = roster.filter((c) => c.is_bonus_master);

  return (
    <>
      {/* hero: rank emblem + record */}
      <Panel gold accent={MODE_COLOR.campaign} style={{ background: 'linear-gradient(120deg, rgba(120, 82, 20, 0.35), rgba(20, 15, 11, 0.95) 55%)' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <div
            style={{
              width: 70,
              height: 70,
              borderRadius: '50%',
              flexShrink: 0,
              background: 'radial-gradient(circle at 35% 30%, #fff1b8, #d9a531 45%, #6b4712 100%)',
              border: '2px solid #ffe08a',
              boxShadow: '0 0 18px rgba(245, 209, 108, 0.45)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#2a1a05',
            }}
          >
            <span style={{ fontSize: 11.5, fontWeight: 900, letterSpacing: 1 }}>{L(lang, 'HẠNG', 'RANK')}</span>
            <span style={{ fontSize: 26, fontWeight: 900, fontFamily: 'var(--font-display)', lineHeight: 1 }}>{profile.rank}</span>
          </div>
          <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div className="up-title" style={{ fontSize: 15, fontWeight: 900, color: 'var(--gold-bright)', fontFamily: 'var(--font-display)' }}>
              {cur ? (lang === 'vi' ? cur.name_vi : cur.name_en) : `Rank ${profile.rank}`}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Bar value={rankPct} h={8} color="linear-gradient(90deg, #b88424, #ffd966)" bg="var(--pf-well, #0c0907)" />
              <span style={{ fontSize: 13, fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #e5d8c0)', flexShrink: 0 }}>
                {profile.rank < MAX_RANK && next ? `${rp}/${nextMin} RP` : `${rp} RP · MAX`}
              </span>
            </div>
            {next ? (
              <div style={{ fontSize: 12.5, color: '#d8c8a8', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span>
                  {L(lang, `Còn ${Math.max(0, nextMin - rp)} RP để lên`, `${Math.max(0, nextMin - rp)} RP to`)}{' '}
                  <b style={{ color: '#ffe9b0' }}>{lang === 'vi' ? next.name_vi : next.name_en}</b>
                </span>
                {next.milestone_reward && (
                  <span className="pill pill-gold" style={{ fontSize: 12 }}>
                    <Ico e="🎁" />{' '}{fmt(next.milestone_reward.dp)} DP
                    {next.milestone_reward.cards.map((c) => ` + ${c.count}×${c.rarity}`).join('')}
                  </span>
                )}
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: '#ffe9b0' }}>{L(lang, '👑 Bạn đã đứng trên đỉnh cao nhất của Chiến Dịch.', '👑 You stand at the very top of the Campaign.')}</div>
            )}
          </div>
          <div style={{ flex: '1 1 100%', display: 'flex', gap: 12, alignItems: 'center' }}>
            <Ring w={mv.w} d={mv.d} l={mv.l} label={L(lang, 'thắng', 'wins')} />
            <div className="up-tiles" style={{ display: 'grid', flex: 1, gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
              <Stat label={L(lang, 'Trận', 'Duels')} value={mv.duels} sub={wl(lang, mv.w, mv.l)} />
              <Stat label={L(lang, 'Đã hạ', 'Defeated')} value={`${clearedCount}/${roster.length}`} color="#7ef2a6" />
              <Stat label={L(lang, 'Chuỗi thắng', 'Streak')} value={`🔥 ${mv.m?.currentStreak ?? 0}`} sub={`${L(lang, 'kỷ lục', 'best')} ${mv.m?.bestStreak ?? 0}`} color="#ffb570" />
              <Stat label={L(lang, 'Cấp Đỏ', 'Red tier')} value={`${tierCleared[4]}/${roster.length - 1}`} color={COLOR_TIERS[5].accentText} />
            </div>
          </div>
        </div>
      </Panel>

      {/* rank ladder */}
      <Panel title={`📈 ${L(lang, 'CON ĐƯỜNG XẾP HẠNG', 'RANK ROAD')}`}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 0, overflowX: 'auto', paddingBottom: 2 }}>
          {ranks.map((r, i) => {
            const done = r.rank < profile.rank;
            const here = r.rank === profile.rank;
            const reward = r.milestone_reward;
            return (
              <React.Fragment key={r.rank}>
                {i > 0 && (
                  <div style={{ flex: 1, minWidth: 10, height: 3, marginTop: 14, background: r.rank <= profile.rank ? 'linear-gradient(90deg,#c79838,#f5d16c)' : '#33281a' }} />
                )}
                <div
                  title={lang === 'vi' ? r.name_vi : r.name_en}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, width: 46, flexShrink: 0 }}
                >
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 900,
                      fontSize: 14,
                      fontFamily: 'var(--font-mono)',
                      background: here ? 'radial-gradient(circle,#fff1b8,#d9a531)' : done ? '#6b4f1c' : '#1b150f',
                      color: here ? '#2a1a05' : done ? '#ffe9b0' : 'var(--pf-dim, #6d6150)',
                      border: `2px solid ${here ? '#fff1b8' : done ? '#c79838' : 'var(--pf-line, #3a2e1f)'}`,
                      boxShadow: here ? '0 0 12px rgba(255,224,130,0.7)' : undefined,
                    }}
                  >
                    {done ? '✓' : r.rank}
                  </div>
                  <div style={{ fontSize: 11, color: here ? '#ffe9b0' : 'var(--pf-dim, #8d7f68)', whiteSpace: 'nowrap' }}>{r.min_rp} RP</div>
                  {reward && (
                    <div style={{ fontSize: 11.5, color: claimed.has(r.rank) ? '#7ef2a6' : done || here ? '#ffe08a' : 'var(--pf-dim, #6d6150)' }}>
                      {claimed.has(r.rank) ? '✓🎁' : '🎁'}
                    </div>
                  )}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </Panel>

      <Cols min={300}>
        <Panel title={`⚔ ${L(lang, 'KÌNH ĐỊCH CHIẾN DỊCH', 'CAMPAIGN RIVALS')}`}>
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
              caption={L(lang, 'GẶP NHIỀU NHẤT', 'MOST PLAYED')}
              color="#9ec5ff"
              id={rv.regular?.ch.id}
              name={charName(rv.regular?.ch, '', lang)}
              line={rv.regular && `${rv.regular.rec.duels} ${L(lang, 'trận', rv.regular.rec.duels === 1 ? 'duel' : 'duels')}`}
              empty="—"
            />
          </div>
          {form.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', flexShrink: 0 }}>{L(lang, 'Phong độ gần đây', 'Recent form')}</span>
              <FormDots results={form} size={13} />
            </div>
          )}
          {mv.m && (
            <Row k={`⚖ ${L(lang, 'Trận 3 ván (thắng - thua)', 'Best of 3 (W - L)')}`} v={`${mv.m.matchWins} - ${mv.m.matchLosses}`} color="#e5c28a" />
          )}
          {masters.length > 0 && (
            <Row
              k={`☀ ${L(lang, 'Đấu Sư Huyền Thoại đã hạ', 'Legend Masters beaten')}`}
              v={`${masters.filter((c) => cleared(c.id)).length}/${masters.length}`}
              color="#ffe08a"
            />
          )}
        </Panel>

        <Panel title={`🎨 ${L(lang, 'CHINH PHỤC THEO CẤP MÀU', 'COLOR TIER CONQUEST')}`}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {([1, 2, 3, 4, 5] as const).map((t) => {
              const ts = COLOR_TIERS[t];
              const rec = mv.m?.tiers[String(t)];
              return (
                <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
                  <span style={{ width: 64, color: ts.accentText, fontWeight: 800, flexShrink: 0 }}>{lang === 'vi' ? ts.short_vi : ts.short_en}</span>
                  <Bar value={pct(tierCleared[t - 1], roster.length)} color={ts.borderColor} h={7} />
                  <span style={{ width: 44, textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #e5d8c0)', flexShrink: 0 }}>
                    {tierCleared[t - 1]}/{roster.length}
                  </span>
                  <span style={{ width: 70, textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', fontSize: 12, flexShrink: 0 }}>
                    {rec ? `${rec.wins}/${rec.duels} · ${Math.round(pct(rec.wins, rec.duels))}%` : '—'}
                  </span>
                </div>
              );
            })}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {L(lang, 'Thanh: số đối thủ đã hạ ở cấp đó · bên phải: thắng/trận ở cấp đó.', 'Bar: opponents beaten at that tier · right: wins/duels at that tier.')}
          </div>
        </Panel>
      </Cols>

      {/* roster */}
      <Panel
        title={`🎴 ${L(lang, 'DANH SÁCH ĐỐI THỦ', 'OPPONENT ROSTER')}`}
        right={<span className="pill pill-green" style={{ fontSize: 12 }}>{clearedCount}/{roster.length}</span>}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 6 }}>
          {roster.map((ch) => {
            const rec = opponents[ch.id];
            const max = getMaxClearedTier(profile, ch.id);
            const beat = cleared(ch.id);
            const played = Boolean(rec && rec.duels > 0) || beat;
            const top = max > 0 ? COLOR_TIERS[clampColorTier(max)] : null;
            return (
              <div
                key={ch.id}
                title={`${lang === 'vi' ? ch.title_vi : ch.title_en}`}
                style={{
                  display: 'flex',
                  gap: 7,
                  alignItems: 'center',
                  padding: 5,
                  borderRadius: 6,
                  minWidth: 0,
                  background: top ? top.cardBg : 'var(--pf-box, rgba(13,10,8,0.8))',
                  border: `1px solid ${top ? top.borderColor : '#30251a'}`,
                  opacity: played ? 1 : 0.55,
                }}
              >
                <Portrait id={ch.id} size={36} dim={!played} border={top?.borderColor ?? 'var(--pf-line, #3a2e1f)'} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--pf-ink, #f3e7cf)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {ch.is_bonus_master ? '☀ ' : ''}
                    {charName(ch, ch.id, lang)}
                  </div>
                  <div style={{ display: 'flex', gap: 2, margin: '2px 0' }}>
                    {([1, 2, 3, 4, 5] as const).map((t) => (
                      <span
                        key={t}
                        style={{
                          width: 12,
                          height: 5,
                          borderRadius: 2,
                          background: t <= max ? COLOR_TIERS[t].borderColor : 'var(--pf-well, #2a2117)',
                        }}
                      />
                    ))}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {L(lang, 'H', 'R')}
                    {ch.rank} · {rec && rec.duels > 0 ? wl(lang, rec.wins, rec.losses) : beat ? '✓' : L(lang, 'chưa đấu', 'unplayed')}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title={`💥 ${L(lang, 'KỶ LỤC CHIẾN DỊCH', 'CAMPAIGN RECORDS')}`}>
        <ModeCombat m={mv.m} lang={lang} />
        {mv.partial && mv.duels > 0 && <SinceNote lang={lang} />}
      </Panel>

      <Cols min={300}>
        <Panel title={`📜 ${L(lang, 'TRẬN CHIẾN DỊCH GẦN ĐÂY', 'RECENT CAMPAIGN DUELS')}`}>
          <MatchList matches={matches} campaign={campaign} lang={lang} />
        </Panel>
        <Panel title={`🎯 ${L(lang, 'THÀNH TÍCH ĐỐI ĐẦU', 'HEAD-TO-HEAD')}`}>
          {h2h.length > 0 ? <H2HGrid list={h2h} lang={lang} /> : <Empty>{L(lang, 'Chưa đấu trận Chiến Dịch nào.', 'No campaign duels yet.')}</Empty>}
        </Panel>
      </Cols>
    </>
  );
};
