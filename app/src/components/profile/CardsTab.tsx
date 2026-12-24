import { numLang } from '../../utils/num';
import { Ico } from '../../ui/icons';
import React, { useMemo, useState } from 'react';
import { normalizeRarity, RARITY_META } from '../../utils/rarity';
import { computeCollectionBreakdown, computeHighestWinRateCard, computeTopCards } from '../../utils/playerStats';
import { audio } from '../../utils/audio';
import { CardTile } from '../CardTile';
import { TabProps } from './common';
import { L, Panel, wl } from './ui';

export const CardsTab: React.FC<TabProps> = ({ profile, catalog, idx, stats, lang, onInspect }) => {
  const [cardSort, setCardSort] = useState<'most_used' | 'win_rate' | 'most_wins'>('most_used');
  const topCards = useMemo(() => computeTopCards(profile, idx, cardSort, 12), [profile, idx, cardSort]);
  const highestWinCard = useMemo(() => computeHighestWinRateCard(profile, idx), [profile, idx]);
  const collectionBreakdown = useMemo(() => computeCollectionBreakdown(catalog, profile.inventory), [catalog, profile.inventory]);
  const deckRecords = useMemo(() => {
    const list = Object.values(stats.deckStats).map((d) => ({
      ...d,
      winRate: d.duels > 0 ? Math.round((d.wins / d.duels) * 1000) / 10 : 0,
    }));
    list.sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || b.duels - a.duels);
    return list;
  }, [stats.deckStats]);

  return (
    <>
      <Panel gold title={`🏆 ${L(lang, 'LÁ BÀI TỈ LỆ THẮNG CAO NHẤT', 'HIGHEST WIN-RATE CARD')}`}>
        {highestWinCard ? (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
            <div style={{ width: 62, flexShrink: 0 }}>
              <CardTile card={highestWinCard.card} allowForbidden={profile.settings.allowForbidden} language={lang} onClick={() => onInspect(highestWinCard.card)} />
            </div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {lang === 'vi' && highestWinCard.card.name_vi ? highestWinCard.card.name_vi : highestWinCard.card.name_en}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 18, fontWeight: 900, fontFamily: 'var(--font-mono)', color: '#7ef2a6' }}>{highestWinCard.winRate}%</span>
                <span style={{ fontSize: 13, color: 'var(--pf-soft, #dcd0b8)', fontFamily: 'var(--font-mono)' }}>
                  {wl(lang, highestWinCard.stat.wins, highestWinCard.stat.losses, highestWinCard.stat.draws)}
                </span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {L(lang, `ngưỡng ≥ ${highestWinCard.minThreshold} trận`, `min ${highestWinCard.minThreshold} duel(s)`)}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            {L(lang, 'Hãy hoàn thành ít nhất 1 trận đấu để thống kê tỉ lệ thắng từng lá bài.', 'Finish a duel to track per-card win rates.')}
          </div>
        )}
      </Panel>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 9 }}>
            {/* Top Cards Analytics */}
            <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <div className="gold-title" style={{ fontSize: 13.5 }}>
                  <Ico e="🃏" />{' '}{lang === 'vi' ? 'THỐNG KÊ TỪNG LÁ BÀI' : 'CARD PERFORMANCE'}
                </div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {(
                    [
                      { id: 'most_used', vi: 'Dùng Nhiều', en: 'Most Used' },
                      { id: 'win_rate', vi: 'Tỉ Lệ Thắng', en: 'Win Rate' },
                      { id: 'most_wins', vi: 'Thắng Nhiều', en: 'Most Wins' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      className={cardSort === opt.id ? 'btn-gold' : 'btn-stone'}
                      style={{ fontSize: 12, padding: '3px 7px' }}
                      onClick={() => {
                        audio.playSfx('click');
                        setCardSort(opt.id);
                      }}
                    >
                      {lang === 'vi' ? opt.vi : opt.en}
                    </button>
                  ))}
                </div>
              </div>

              {topCards.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '20px 6px', textAlign: 'center' }}>
                  {lang === 'vi'
                    ? 'Chưa có thống kê trận đấu cho từng lá bài. Hãy thi đấu một trận để xem bảng xếp hạng!'
                    : 'No card battle stats recorded yet. Finish a duel to populate rankings!'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {topCards.map((entry, idxRank) => {
                    const r = normalizeRarity(entry.card.rarity);
                    const meta = RARITY_META[r];
                    return (
                      <div
                        key={entry.card.id}
                        onClick={() => {
                          audio.playSfx('click');
                          onInspect(entry.card);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '5px 7px',
                          borderRadius: 5,
                          background: 'var(--pf-box, rgba(13, 10, 8, 0.84))',
                          border: '1px solid var(--pf-line, #352918)',
                          cursor: 'pointer',
                          minWidth: 0,
                        }}
                      >
                        <span style={{ width: 18, fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 800, color: idxRank < 3 ? 'var(--gold-bright)' : 'var(--text-muted)', textAlign: 'center', flexShrink: 0 }}>
                          #{idxRank + 1}
                        </span>
                        <img
                          src={`goat://pics/${entry.card.id}.jpg`}
                          alt={entry.card.name_en}
                          style={{ width: 32, height: 46, borderRadius: 3, objectFit: 'cover', border: `1px solid ${meta.border}`, flexShrink: 0 }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--pf-ink, #f3e7cf)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {entry.card.name_en}
                            </span>
                            <span className={`badge-tier badge-tier-${r}`} style={{ position: 'static', fontSize: 11, flexShrink: 0 }}>
                              {r}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                            <div style={{ flex: 1, height: 5, background: 'var(--pf-well, #1a140e)', borderRadius: 3, overflow: 'hidden' }}>
                              <div style={{ width: `${entry.winRate}%`, height: '100%', background: entry.winRate >= 50 ? '#5ce096' : '#d89b3c' }} />
                            </div>
                            <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #dcd0b8)', flexShrink: 0 }}>
                              {entry.winRate}% · {wl(lang, entry.stat.wins, entry.stat.losses, entry.stat.draws)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Deck Performance */}
            <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <div className="gold-title" style={{ fontSize: 13.5 }}>
                <Ico e="🏛" />{' '}{lang === 'vi' ? 'HIỆU SUẤT BỘ BÀI' : 'DECK PERFORMANCE'}
              </div>

              {deckRecords.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '20px 6px', textAlign: 'center' }}>
                  {lang === 'vi'
                    ? 'Chưa có thống kê theo bộ bài. Số bộ bài hiện có: ' + profile.decks.length
                    : 'No deck battle records yet. Saved decks: ' + profile.decks.length}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {deckRecords.map((dk) => (
                    <div
                      key={dk.deckId}
                      style={{
                        background: 'var(--pf-box, rgba(13, 10, 8, 0.84))',
                        border: `1px solid ${dk.deckId === profile.activeDeckId ? 'var(--gold-mid)' : 'var(--pf-line, #352918)'}`,
                        borderRadius: 5,
                        padding: '7px 9px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {dk.deckName}
                        </span>
                        <span style={{ fontSize: 13, fontFamily: 'var(--font-mono)', color: dk.winRate >= 50 ? '#7ef2a6' : '#ffd07d', fontWeight: 800 }}>
                          {dk.winRate}%
                        </span>
                      </div>
                      <div style={{ height: 5, background: 'var(--pf-well, #1a140e)', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{ width: `${dk.winRate}%`, height: '100%', background: 'linear-gradient(90deg, #b88424, #5ce096)' }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                        <span>{wl(lang, dk.wins, dk.losses, dk.draws)}</span>
                        <span>{dk.duels} {lang === 'vi' ? 'trận' : 'duels'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

            {/* Collection Tier Breakdown */}
            <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div className="gold-title" style={{ fontSize: 13.5 }}>
                  <Ico e="📖" />{' '}{lang === 'vi' ? 'PHÂN BỔ BỘ SƯU TẬP & GIÁ TRỊ KHO BÀI' : 'COLLECTION TIERS & TRUNK VALUE'}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="pill pill-blue" style={{ fontSize: 12.5 }}>
                    {collectionBreakdown.unlockedUnique}/{collectionBreakdown.totalUnique} ({collectionBreakdown.pct.toLocaleString(numLang.id)}%)
                  </span>
                  <span className="pill pill-gold" style={{ fontSize: 12.5 }}>
                    Alt-Art: {collectionBreakdown.unlockedAltArts}/{collectionBreakdown.totalAltArts}
                  </span>
                  <span className="pill" style={{ fontSize: 12.5, borderColor: 'var(--pf-line, #5b4628)', color: 'var(--pf-soft, #e5d8c0)' }}>
                    {lang === 'vi' ? 'Tổng lá:' : 'Copies:'} {collectionBreakdown.totalCopies.toLocaleString(numLang.id)}
                  </span>
                  <span className="pill pill-gold" style={{ fontSize: 12.5 }}>
                    ≈ {collectionBreakdown.estimatedDpValue.toLocaleString(numLang.id)} DP
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 7 }}>
                {collectionBreakdown.tiers.map((tr) => {
                  const meta = RARITY_META[tr.tier];
                  return (
                    <div
                      key={tr.tier}
                      style={{
                        background: 'var(--pf-box, rgba(13, 10, 8, 0.84))',
                        border: `1px solid ${meta.border}`,
                        borderRadius: 5,
                        padding: '6px 9px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                        <span style={{ fontWeight: 900, color: meta.color }}>Tier {tr.tier}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #e5d8c0)', fontSize: 12.5 }}>
                          {tr.owned}/{tr.total} ({tr.pct.toLocaleString(numLang.id)}%)
                        </span>
                      </div>
                      <div style={{ height: 6, background: 'var(--pf-well, #1a140e)', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{ width: `${tr.pct}%`, height: '100%', background: meta.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

    </>
  );
};
