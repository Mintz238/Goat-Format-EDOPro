import React, { useMemo, useState } from 'react';
import { CardEntry, PackDef, ProfileData, PulledCard, Rarity } from '../types';
import { UI_TEXT } from '../i18n';
import { CatalogIndex, getOwnedCountForCard } from '../utils/deckRules';
import { openBoosterPack } from '../utils/gacha';
import { recordShopPurchaseInStats } from '../utils/playerStats';
import { computePackDropRates, getShimmerJitterVars, normalizeRarity, RARITY_DESC, RARITY_META } from '../utils/rarity';
import { CardTile } from './CardTile';
import { CardDetailPanel } from './CardDetailPanel';
import { audio } from '../utils/audio';

interface Props {
  profile: ProfileData;
  packs: PackDef[];
  idx: CatalogIndex;
  onUpdateProfile: (updater: (p: ProfileData) => ProfileData) => void;
}

function fmtPct(val: number): string {
  if (val >= 10) return `${val.toFixed(1)}%`;
  if (val >= 1) return `${val.toFixed(2)}%`;
  return `${val.toFixed(2)}%`;
}

export const ShopView: React.FC<Props> = ({ profile, packs, idx, onUpdateProfile }) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
  const allowForbidden = profile.settings.allowForbidden;

  const [inspectPack, setInspectPack] = useState<PackDef | null>(null);
  const [tierFilter, setTierFilter] = useState<'ALL' | Rarity>('ALL');
  const [selectedCard, setSelectedCard] = useState<{ card: CardEntry; rarity: Rarity } | null>(null);

  const [revealCards, setRevealCards] = useState<PulledCard[] | null>(null);
  const [flipped, setFlipped] = useState<boolean[]>([]);
  const [refundTotal, setRefundTotal] = useState(0);
  const [openingPack, setOpeningPack] = useState<boolean>(false);

  const openInspector = (pk: PackDef) => {
    audio.playSfx('click');
    setInspectPack(pk);
    setTierFilter('ALL');
    const firstRef = [...pk.cards].sort(
      (a, b) => RARITY_DESC.indexOf(normalizeRarity(a.rarity)) - RARITY_DESC.indexOf(normalizeRarity(b.rarity))
    )[0];
    const firstCard = firstRef ? idx.byId.get(firstRef.id) || null : null;
    setSelectedCard(firstCard ? { card: firstCard, rarity: normalizeRarity(firstRef.rarity) } : null);
  };

  const inspectDropSummary = useMemo(
    () => (inspectPack ? computePackDropRates(inspectPack) : null),
    [inspectPack]
  );

  const inspectedCards = useMemo(() => {
    if (!inspectPack) return [];
    const list = inspectPack.cards
      .map((ref) => {
        const card = idx.byId.get(ref.id);
        const rarity = normalizeRarity(ref.rarity);
        return card ? { card, rarity } : null;
      })
      .filter(Boolean) as { card: CardEntry; rarity: Rarity }[];

    list.sort(
      (a, b) =>
        RARITY_DESC.indexOf(a.rarity) - RARITY_DESC.indexOf(b.rarity) ||
        a.card.name_en.localeCompare(b.card.name_en)
    );
    if (tierFilter !== 'ALL') {
      return list.filter((it) => it.rarity === tierFilter);
    }
    return list;
  }, [inspectPack, idx, tierFilter]);

  const handleBuy = (pack: PackDef, qty: number) => {
    const totalCost = pack.price * qty;
    if (profile.dp < totalCost) {
      audio.playSfx('click');
      alert(t.notEnoughDp);
      return;
    }

    setOpeningPack(true);
    audio.playSfx('pack_open');
    setTimeout(() => {
      const nextInv = { ...profile.inventory };
      const allPulls: PulledCard[] = [];
      let refundSum = 0;

      for (let i = 0; i < qty; i++) {
        const guaranteeSS = qty >= 5 && i === qty - 1;
        const { pulls, totalRefundDp } = openBoosterPack(pack, idx, nextInv, guaranteeSS);
        allPulls.push(...pulls);
        refundSum += totalRefundDp;
      }

      onUpdateProfile((p) => ({
        ...p,
        dp: p.dp - totalCost + refundSum,
        inventory: nextInv,
        stats: recordShopPurchaseInStats(p.stats, {
          packsCount: qty,
          dpSpent: totalCost,
          dpRefunded: refundSum,
        }),
      }));

      setOpeningPack(false);
      setRevealCards(allPulls);
      setFlipped(allPulls.map(() => false));
      setRefundTotal(refundSum);
    }, 320);
  };

  const revealSingle = (index: number) => {
    if (!revealCards || flipped[index]) return;
    const pull = revealCards[index];
    if (pull.isAltArt || pull.rarity === 'SSS' || pull.rarity === 'SS') {
      audio.playSfx('ultra_pull');
    } else if (pull.rarity === 'S' || pull.rarity === 'A') {
      audio.playSfx('rare_pull');
    } else {
      audio.playSfx('card_flip');
    }
    setFlipped((prev) => prev.map((v, i) => (i === index ? true : v)));
  };

  const revealAll = () => {
    if (!revealCards) return;
    const hasChase = revealCards.some(
      (c) => c.isAltArt || c.rarity === 'SSS' || c.rarity === 'SS' || c.rarity === 'S'
    );
    audio.playSfx(hasChase ? 'ultra_pull' : 'rare_pull');
    setFlipped(revealCards.map(() => true));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
      <div className="stone-panel" style={{ padding: '7px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
        <div className="gold-title" style={{ fontSize: 14 }}>{t.shopTitle}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {lang === 'vi' ? 'Chạm vào pack để xem tỉ lệ & danh sách bài' : 'Tap pack to view cards & rates'}
          </span>
          <span className="pill pill-gold" style={{ fontSize: 12 }}>{profile.dp.toLocaleString()} DP</span>
        </div>
      </div>

      <div className="scroll-pane">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 9 }}>
          {packs.map((pk) => {
            const unlocked = pk.unlock_rank <= profile.rank;
            let ownedInPack = 0;
            for (const ref of pk.cards) {
              const card = idx.byId.get(ref.id);
              if (card && getOwnedCountForCard(card, profile.inventory) > 0) ownedInPack++;
            }
            const pct = pk.card_count > 0 ? Math.round((ownedInPack / pk.card_count) * 100) : 0;

            return (
              <div
                key={pk.code}
                className="stone-panel gold-frame"
                style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 6, opacity: unlocked ? 1 : 0.5 }}
              >
                <div
                  onClick={() => openInspector(pk)}
                  style={{ position: 'relative', textAlign: 'center', cursor: 'pointer' }}
                >
                  <img
                    src={`goat://packs/${pk.code}.png`}
                    alt={pk.code}
                    style={{ width: '100%', maxWidth: 112, borderRadius: 5, boxShadow: '0 4px 10px rgba(0,0,0,0.7)' }}
                  />
                  {!unlocked && (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'rgba(10,8,6,0.75)',
                        borderRadius: 5,
                        fontWeight: 800,
                        fontSize: 11,
                        color: '#ffaaaa',
                      }}
                    >
                      🔒 {t.packLocked} {pk.unlock_rank}
                    </div>
                  )}
                </div>

                <div onClick={() => openInspector(pk)} style={{ cursor: 'pointer', minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 800,
                      color: 'var(--gold-bright)',
                      fontSize: 11.5,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    [{pk.code}] {lang === 'vi' ? pk.name_vi : pk.name_en}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                    {ownedInPack}/{pk.card_count} ({pct}%) • <span style={{ color: '#9ee0ff' }}>{t.inspectPack}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 4, marginTop: 'auto' }}>
                  <button
                    className="btn-gold"
                    style={{ flex: 1, fontSize: 10.5, padding: '5px 4px' }}
                    disabled={!unlocked || profile.dp < pk.price}
                    onClick={() => handleBuy(pk, 1)}
                  >
                    {pk.price} DP
                  </button>
                  <button
                    className="btn-stone"
                    style={{ fontSize: 10.5, padding: '5px 7px' }}
                    disabled={!unlocked || profile.dp < pk.price * 5}
                    onClick={() => handleBuy(pk, 5)}
                  >
                    x5 ({pk.price * 5})
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Booster Pack Inspector Modal (Tier Drop Rates + Master Duel Detail + Full Card Grid) */}
      {inspectPack && inspectDropSummary && (
        <div className="modal-backdrop" onClick={() => setInspectPack(null)}>
          <div
            className="stone-panel gold-frame"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '95vw',
              height: '92vh',
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              overflow: 'hidden',
            }}
          >
            {/* Modal Top Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <div style={{ minWidth: 0 }}>
                <div className="gold-title" style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  [{inspectPack.code}] {inspectPack.name_en}
                  {lang === 'vi' && <span style={{ color: '#d8ccb4', fontWeight: 600, fontSize: 12 }}> — {inspectPack.name_vi}</span>}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  {t.packDropRates} • Alt-Art: {Math.round(inspectPack.alt_art_chance * 100)}%
                  <span className="pill pill-gold" style={{ marginLeft: 8, fontSize: 9.5, padding: '1px 6px' }}>
                    ★ {t.packPityRule}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <button
                  className="btn-gold"
                  style={{ fontSize: 11, padding: '5px 10px' }}
                  disabled={inspectPack.unlock_rank > profile.rank || profile.dp < inspectPack.price}
                  onClick={() => handleBuy(inspectPack, 1)}
                >
                  {t.buyOne} ({inspectPack.price} DP)
                </button>
                <button
                  className="btn-stone"
                  style={{ fontSize: 11, padding: '5px 9px' }}
                  disabled={inspectPack.unlock_rank > profile.rank || profile.dp < inspectPack.price * 5}
                  onClick={() => handleBuy(inspectPack, 5)}
                >
                  x5 ({inspectPack.price * 5})
                </button>
                <button className="btn-danger" style={{ fontSize: 11, padding: '5px 9px' }} onClick={() => setInspectPack(null)}>
                  ✕
                </button>
              </div>
            </div>

            {/* Tier Filter & Drop Rate Bar */}
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', flexShrink: 0 }}>
              <button
                className={tierFilter === 'ALL' ? 'btn-gold' : 'btn-stone'}
                style={{ fontSize: 10.5, padding: '3px 8px' }}
                onClick={() => setTierFilter('ALL')}
              >
                {t.allTiers} ({inspectPack.card_count})
              </button>
              {RARITY_DESC.map((tier) => {
                const cnt = inspectDropSummary.tierCounts[tier];
                if (cnt === 0) return null;
                const chance = inspectDropSummary.tierSlotPct[tier];
                const meta = RARITY_META[tier];
                const active = tierFilter === tier;
                return (
                  <button
                    key={tier}
                    onClick={() => setTierFilter(active ? 'ALL' : tier)}
                    style={{
                      fontSize: 10.5,
                      fontWeight: 800,
                      padding: '3px 8px',
                      borderRadius: 4,
                      cursor: 'pointer',
                      color: active ? '#110d07' : meta.color,
                      background: active ? meta.color : meta.bg,
                      border: `1px solid ${meta.border}`,
                    }}
                  >
                    {tier}: {fmtPct(chance)} ({cnt})
                  </button>
                );
              })}
              <span
                className="pill"
                style={{
                  fontSize: 10,
                  padding: '2px 7px',
                  borderColor: '#5c4b2d',
                  color: '#a9efbd',
                }}
              >
                {lang === 'vi' ? 'Tổng: 100.0%' : 'Total: 100.0%'}
              </span>
            </div>

            {/* 2-Column Body: Left Master Duel CardDetailPanel + Right Pack Card Grid */}
            <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '245px 1fr', gap: 8, overflow: 'hidden', minHeight: 0 }}>
              <CardDetailPanel
                card={selectedCard?.card || null}
                rarityOverride={selectedCard?.rarity}
                language={lang}
                allowForbidden={allowForbidden}
                actions={
                  selectedCard && (
                    <div
                      style={{
                        width: '100%',
                        background: 'rgba(12, 9, 7, 0.92)',
                        border: '1px solid #4d3b1f',
                        borderRadius: 5,
                        padding: '6px 8px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 3,
                        fontSize: 10.5,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dcd0b8' }}>
                        <span>{t.dropRatePerDraw}:</span>
                        <strong style={{ color: '#ffe07d' }}>
                          {fmtPct(inspectDropSummary.perCardSlotPct[selectedCard.card.id] || 0)}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dcd0b8' }}>
                        <span>{t.dropRatePerPack}:</span>
                        <strong style={{ color: '#8ef5aa' }}>
                          {fmtPct(inspectDropSummary.perCardPackChance[selectedCard.card.id] || 0)}
                        </strong>
                      </div>
                      {selectedCard.card.alt_ids && selectedCard.card.alt_ids.length > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#e6b8ff' }}>
                          <span>Alt-Art Roll:</span>
                          <strong>{Math.round(inspectPack.alt_art_chance * 100)}%</strong>
                        </div>
                      )}
                    </div>
                  )
                }
              />

              <div className="stone-panel scroll-pane" style={{ padding: 8 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(66px, 1fr))', gap: 6 }}>
                  {inspectedCards.map(({ card, rarity }, cIdx) => {
                    const owned = getOwnedCountForCard(card, profile.inventory);
                    const pct = inspectDropSummary.perCardSlotPct[card.id] || 0;
                    return (
                      <div key={card.id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <CardTile
                          card={card}
                          rarityOverride={rarity}
                          allowForbidden={allowForbidden}
                          language={lang}
                          jitterIndex={cIdx}
                          count={owned > 0 ? owned : undefined}
                          dimmed={owned === 0}
                          selected={selectedCard?.card.id === card.id}
                          onClick={() => {
                            audio.playSfx('click');
                            setSelectedCard({ card, rarity });
                          }}
                        />
                        <div
                          style={{
                            fontSize: 9.5,
                            textAlign: 'center',
                            color: RARITY_META[rarity].color,
                            fontWeight: 700,
                          }}
                        >
                          {fmtPct(pct)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {openingPack && (
        <div className="modal-backdrop">
          <div className="stone-panel gold-frame" style={{ padding: '24px 30px', textAlign: 'center', maxWidth: 360 }}>
            <div className="goat-spinner" />
            <div className="gold-title" style={{ fontSize: 16 }}>
              {lang === 'vi' ? 'Đang khui Booster Pack...' : 'Opening Booster Pack...'}
            </div>
          </div>
        </div>
      )}

      {/* Pack Opening Gacha Reveal Modal */}
      {revealCards && (
        <div className="modal-backdrop">
          <div className="stone-panel gold-frame" style={{ width: '94vw', maxWidth: 980, maxHeight: '90vh', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div className="gold-title" style={{ fontSize: 17 }}>{t.packOpeningTitle}</div>
                {refundTotal > 0 && (
                  <div style={{ fontSize: 11.5, color: 'var(--gold-bright)', marginTop: 2 }}>
                    +{refundTotal} DP ({lang === 'vi' ? 'Quy đổi bản dư >3' : 'Extra copy DP refund'})
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn-stone" style={{ fontSize: 11, padding: '5px 10px' }} onClick={revealAll}>{t.flipAll}</button>
                <button className="btn-gold" style={{ fontSize: 11, padding: '5px 10px' }} onClick={() => setRevealCards(null)}>{t.closeReveal}</button>
              </div>
            </div>

            <div className="scroll-pane">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10, padding: 3 }}>
                {revealCards.map((pull, idxPos) => {
                  const isFaceUp = flipped[idxPos];
                  const card = idx.byId.get(pull.baseId);
                  if (!card) return null;
                  const r = normalizeRarity(pull.rarity);
                  const meta = RARITY_META[r];
                  if (!isFaceUp) {
                    return (
                      <div
                        key={idxPos}
                        onClick={() => revealSingle(idxPos)}
                        className="stone-panel gold-frame"
                        style={{
                          aspectRatio: '421 / 614',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          background: 'radial-gradient(circle, #3b2615 0%, #150e0a 70%)',
                          borderColor: r === 'SSS' || r === 'SS' ? meta.border : 'var(--gold-mid)',
                          boxShadow: meta.glow,
                        }}
                      >
                        <div style={{ fontSize: 22, color: meta.color }}>◈</div>
                        <div style={{ fontSize: 11, fontWeight: 800, color: meta.color, marginTop: 4 }}>{r}</div>
                      </div>
                    );
                  }
                  return (
                    <div key={idxPos} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <div className={`card-tile tier-${r}`} style={getShimmerJitterVars(pull.id, idxPos)}>
                        <img src={`goat://pics/${pull.id}.jpg`} alt={card.name_en} />
                        <div className={`badge-tier badge-tier-${r}`}>{r}</div>
                        {pull.isAltArt && <div className="badge-alt">{t.altArtTag}</div>}
                        {pull.isNew && (
                          <div className="badge-count" style={{ left: 3, right: 'auto', background: '#1f6e3d', borderColor: '#69f09e', color: '#fff' }}>
                            {t.newTag}
                          </div>
                        )}
                      </div>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--gold-bright)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {card.name_en}
                      </div>
                      <div style={{ fontSize: 9.5, color: meta.color }}>
                        Tier {r}{pull.refundedDp > 0 ? ` • +${pull.refundedDp} DP` : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
