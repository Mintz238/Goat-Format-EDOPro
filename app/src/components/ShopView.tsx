import { say } from '../ui/Ask';
import React, { useMemo, useRef, useState } from 'react';
import { CardEntry, PackDef, ProfileData, PulledCard, Rarity } from '../types';
import { UI_TEXT } from '../i18n';
import { CatalogIndex, getOwnedCountForCard } from '../utils/deckRules';
import { openBoosterPack } from '../utils/gacha';
import { recordShopPurchaseInStats } from '../utils/playerStats';
import { computePackDropRates, getShimmerJitterVars, isSparkleRarity, normalizeRarity, RARITY_DESC, RARITY_META } from '../utils/rarity';
import { CardTile } from './CardTile';
import { FoilLayer } from './FoilLayer';
import { foilPointerProps } from '../utils/foilPointer';
import { CardDetailPanel } from './CardDetailPanel';
import { audio } from '../utils/audio';
import { cardBack, missingPic } from '../utils/missingPic';
import { useUi } from '../ui/context';
import { ShopThemed } from '../ui/DuelShopThemed';

interface PackRipState {
  pack: PackDef;
  qty: number;
  pulls: PulledCard[];
  refundSum: number;
  highestRarity: Rarity;
  ripping: boolean;
}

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
  const themed = useUi() !== 'classic';

  const [inspectPack, setInspectPack] = useState<PackDef | null>(null);
  const [tierFilter, setTierFilter] = useState<'ALL' | Rarity>('ALL');
  const [selectedCard, setSelectedCard] = useState<{ card: CardEntry; rarity: Rarity } | null>(null);

  const [revealCards, setRevealCards] = useState<PulledCard[] | null>(null);
  const [flipped, setFlipped] = useState<boolean[]>([]);
  const [refundTotal, setRefundTotal] = useState(0);
  const [packRip, setPackRip] = useState<PackRipState | null>(null);
  const [highOnlyFilter, setHighOnlyFilter] = useState<boolean>(false);
  const swipeStartX = useRef<number | null>(null);
  const ripTriggeredRef = useRef<boolean>(false);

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
      say(lang === 'vi' ? `Thiếu ${(totalCost - profile.dp).toLocaleString('vi-VN')} DP` : `${(totalCost - profile.dp).toLocaleString('en-US')} DP short`, 'bad', 'coin');
      return;
    }

    const nextInv = { ...profile.inventory };
    const allPulls: PulledCard[] = [];
    let refundSum = 0;

    for (let i = 0; i < qty; i++) {
      const guaranteeSS = qty >= 5 && (i + 1) % 5 === 0;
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

    let highestRarity: Rarity = 'C';
    for (const r of RARITY_DESC) {
      if (allPulls.some((p) => normalizeRarity(p.rarity) === r)) {
        highestRarity = r;
        break;
      }
    }

    audio.playSfx('pack_open');
    ripTriggeredRef.current = false;
    setHighOnlyFilter(false);
    setPackRip({
      pack,
      qty,
      pulls: allPulls,
      refundSum,
      highestRarity,
      ripping: false,
    });
  };

  const finishPackRipToReveal = (rip: PackRipState) => {
    setPackRip(null);
    setRevealCards(rip.pulls);
    setFlipped(rip.pulls.map(() => false));
    setRefundTotal(rip.refundSum);
  };

  const triggerPackRip = () => {
    if (!packRip || ripTriggeredRef.current) return;
    ripTriggeredRef.current = true;
    const isUltra = packRip.highestRarity === 'SSS' || packRip.highestRarity === 'SS';
    audio.playSfx(isUltra ? 'ultra_pull' : 'rare_pull');
    const snapshot = packRip;
    setPackRip((prev) => (prev ? { ...prev, ripping: true } : prev));
    setTimeout(() => {
      finishPackRipToReveal(snapshot);
    }, 480);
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

  const chaseCards = (pk: PackDef) =>
    [...pk.cards]
      .sort((x, y) => RARITY_DESC.indexOf(normalizeRarity(x.rarity)) - RARITY_DESC.indexOf(normalizeRarity(y.rarity)))
      .slice(0, 5)
      .map((ref, i) => {
        const card = idx.byId.get(ref.id);
        return card ? <CardTile card={card} rarityOverride={normalizeRarity(ref.rarity)} allowForbidden language={lang} hideTierBadge jitterIndex={i} /> : null;
      });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
      {themed ? (
        <ShopThemed
          lang={lang}
          dp={profile.dp}
          packs={packs.map((pk) => ({
            pack: pk,
            open: pk.unlock_rank <= profile.rank,
            owned: pk.cards.filter((ref) => {
              const card = idx.byId.get(ref.id);
              return card && getOwnedCountForCard(card, profile.inventory) > 0;
            }).length,
          }))}
          chase={chaseCards}
          lockText={t.packLocked}
          onOpen={openInspector}
          onBuy={handleBuy}
        />
      ) : (
        <>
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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(205px, 1fr))', gap: 11, paddingBottom: 6 }}>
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
                className={`stone-panel gold-frame${unlocked ? '' : ' pack-locked'}`}
                style={{
                  padding: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  opacity: unlocked ? 1 : 0.56,
                  background: unlocked
                    ? 'linear-gradient(165deg, rgba(42, 31, 20, 0.96), rgba(14, 10, 8, 0.98))'
                    : 'linear-gradient(165deg, rgba(24, 20, 16, 0.94), rgba(10, 8, 7, 0.98))',
                }}
              >
                {/* Showcase Pack Art Box */}
                <div
                  onClick={() => openInspector(pk)}
                  style={{
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '10px 8px',
                    borderRadius: 7,
                    background: 'radial-gradient(circle at 50% 45%, rgba(245, 209, 108, 0.20), rgba(10, 8, 6, 0.90) 76%)',
                    border: '1px solid rgba(199, 152, 56, 0.35)',
                    cursor: 'pointer',
                    overflow: 'hidden',
                  }}
                >
                  <span
                    className={`pill ${unlocked ? 'pill-gold' : 'pill-red'}`}
                    style={{ position: 'absolute', top: 6, left: 6, fontSize: 9.5, padding: '1px 6px', zIndex: 2 }}
                  >
                    R{pk.unlock_rank}
                  </span>
                  <span
                    title={t.inspectPack}
                    style={{
                      position: 'absolute',
                      top: 6,
                      right: 6,
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      background: 'rgba(14, 11, 8, 0.85)',
                      border: '1px solid var(--gold-mid)',
                      color: '#9ee0ff',
                      fontSize: 11.5,
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      zIndex: 2,
                    }}
                  >
                    ⓘ
                  </span>
                  <img
                    src={`goat://packs/${pk.code}.png`}
                    alt={pk.code}
                    style={{
                      width: 118,
                      height: 158,
                      objectFit: 'contain',
                      borderRadius: 5,
                      filter: 'drop-shadow(0 6px 14px rgba(0,0,0,0.85))',
                    }}
                  />
                  {!unlocked && (
                    <div
                      className="pack-lock"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'rgba(8,6,5,0.78)',
                        fontWeight: 800,
                        fontSize: 12.5,
                        color: '#ff9ea6',
                        zIndex: 3,
                      }}
                    >
                      🔒 {t.packLocked} {pk.unlock_rank}
                    </div>
                  )}
                </div>

                {/* Title & Progress Bar */}
                <div onClick={() => openInspector(pk)} style={{ cursor: 'pointer', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div
                      style={{
                        fontWeight: 800,
                        color: 'var(--gold-bright)',
                        fontSize: 12.5,
                        lineHeight: 1.15,
                        minHeight: '2.3em',
                        display: 'grid',
                        alignContent: 'center',
                        minWidth: 0,
                      }}
                      title={`[${pk.code}] ${lang === 'vi' ? pk.name_vi : pk.name_en}`}
                    >
                      [{pk.code}] {lang === 'vi' ? pk.name_vi : pk.name_en}
                    </div>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        fontFamily: 'var(--font-mono)',
                        color: '#ffe47a',
                        background: 'rgba(180, 128, 24, 0.24)',
                        border: '1px solid var(--gold-mid)',
                        borderRadius: 4,
                        padding: '1px 6px',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      {pk.price.toLocaleString()} DP
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div style={{ flex: 1, height: 6, borderRadius: 4, background: '#0c0907', border: '1px solid #3f311c', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #b88424, #ffe270)' }} />
                    </div>
                    <span style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', color: '#e0d2b8', whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {ownedInPack}/{pk.card_count} ({pct}%)
                    </span>
                  </div>
                </div>

                {/* Big Tactile Buy Buttons with Clear DP Prices */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 5, marginTop: 'auto' }}>
                  <button
                    className="btn-gold"
                    style={{ fontSize: 10.5, padding: '5px 4px', display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15 }}
                    disabled={!unlocked || profile.dp < pk.price}
                    onClick={() => handleBuy(pk, 1)}
                  >
                    <span style={{ fontWeight: 900 }}>x1</span>
                    <span style={{ fontSize: 9.5, opacity: 0.92 }}>{pk.price.toLocaleString()}</span>
                  </button>
                  <button
                    className="btn-stone"
                    style={{ fontSize: 10.5, padding: '5px 4px', display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15 }}
                    disabled={!unlocked || profile.dp < pk.price * 5}
                    onClick={() => handleBuy(pk, 5)}
                  >
                    <span style={{ fontWeight: 800 }}>x5</span>
                    <span style={{ fontSize: 9.5, color: '#e6d4a8' }}>{(pk.price * 5).toLocaleString()}</span>
                  </button>
                  <button
                    className="btn-stone"
                    style={{ fontSize: 10.5, padding: '5px 4px', borderColor: 'var(--gold-mid)', color: 'var(--gold-bright)', display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15 }}
                    disabled={!unlocked || profile.dp < pk.price * 20}
                    onClick={() => handleBuy(pk, 20)}
                  >
                    <span style={{ fontWeight: 800 }}>x20</span>
                    <span style={{ fontSize: 9.5, color: '#ffe47a' }}>{(pk.price * 20).toLocaleString()}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

        </>
      )}

      {/* Booster Pack Inspector Modal (Full-Height Card Detail + Tier Drop Rates + Pack Card Grid) */}
      {inspectPack && inspectDropSummary && (
        <div className="modal-backdrop" onClick={() => setInspectPack(null)}>
          <div
            className="stone-panel gold-frame u-modal us-inside"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '96%',
              height: '96%',
              padding: 8,
              display: 'grid',
              gridTemplateColumns: 'clamp(225px, 28%, 265px) minmax(0, 1fr)',
              gridTemplateRows: 'minmax(0, 1fr)',
              gap: 8,
              overflow: 'hidden',
            }}
          >
            {/* Left Column: Full-Height CardDetailPanel (never crowded or overlapped by drop-rate info) */}
            <div style={{ height: '100%', minHeight: 0, minWidth: 0, overflow: 'hidden' }}>
              <CardDetailPanel
                card={selectedCard?.card || null}
                rarityOverride={selectedCard?.rarity}
                language={lang}
                allowForbidden={allowForbidden}
              />
            </div>

            {/* Right Column: Header + Tier Filter Bar + Card Grid + Drop Rate & Pity Footer */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%', minHeight: 0, minWidth: 0, overflow: 'hidden' }}>
              {/* Modal Top Header: name on one line, buy buttons and close on the right */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexShrink: 0, minWidth: 0 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    className="gold-title"
                    style={{ fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    title={`[${inspectPack.code}] ${inspectPack.name_en} — ${inspectPack.name_vi}`}
                  >
                    [{inspectPack.code}] {lang === 'vi' ? inspectPack.name_vi : inspectPack.name_en}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                  <button
                    className="btn-gold"
                    style={{ fontSize: 10.5, padding: '4px 8px', whiteSpace: 'nowrap' }}
                    disabled={inspectPack.unlock_rank > profile.rank || profile.dp < inspectPack.price}
                    onClick={() => handleBuy(inspectPack, 1)}
                  >
                    {t.buyOne} ({inspectPack.price} DP)
                  </button>
                  <button
                    className="btn-stone"
                    style={{ fontSize: 10.5, padding: '4px 8px', whiteSpace: 'nowrap' }}
                    disabled={inspectPack.unlock_rank > profile.rank || profile.dp < inspectPack.price * 5}
                    onClick={() => handleBuy(inspectPack, 5)}
                  >
                    x5 ({inspectPack.price * 5})
                  </button>
                  <button
                    className="btn-stone"
                    style={{ fontSize: 10.5, padding: '4px 8px', borderColor: 'var(--gold-mid)', color: 'var(--gold-bright)', whiteSpace: 'nowrap' }}
                    disabled={inspectPack.unlock_rank > profile.rank || profile.dp < inspectPack.price * 20}
                    onClick={() => handleBuy(inspectPack, 20)}
                  >
                    x20 ({inspectPack.price * 20})
                  </button>
                  <button className="btn-danger" style={{ fontSize: 10.5, padding: '4px 8px' }} onClick={() => setInspectPack(null)}>
                    ✕
                  </button>
                </div>
              </div>

              {/* Tier Filter & Drop Rate Bar */}
              <div className="us-tiers" style={{ display: 'flex', gap: 5, flexWrap: 'nowrap', overflowX: 'auto', flexShrink: 0, paddingBottom: 1 }}>
                <button
                  className={tierFilter === 'ALL' ? 'btn-gold' : 'btn-stone'}
                  style={{ fontSize: 10.5, padding: '3px 8px', whiteSpace: 'nowrap', flexShrink: 0 }}
                  onClick={() => setTierFilter('ALL')}
                >
                  {lang === 'vi' ? 'Tất cả' : 'All'} ({inspectPack.card_count})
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
                      data-on={active ? 1 : undefined}
                      onClick={() => setTierFilter(active ? 'ALL' : tier)}
                      style={{
                        fontSize: 10.5,
                        fontWeight: 800,
                        padding: '3px 8px',
                        borderRadius: 4,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        color: active ? '#110d07' : meta.color,
                        background: active ? meta.color : meta.bg,
                        border: `1px solid ${meta.border}`,
                      }}
                    >
                      {tier}: {fmtPct(chance)} ({cnt})
                    </button>
                  );
                })}
              </div>

              {/* Pack Card Grid */}
              <div className="stone-panel scroll-pane" style={{ flex: 1, minHeight: 0, padding: 8 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(58px, 1fr))', gap: 6 }}>
                  {inspectedCards.map(({ card, rarity }, cIdx) => {
                    const owned = getOwnedCountForCard(card, profile.inventory);
                    const pct = inspectDropSummary.perCardSlotPct[card.id] || 0;
                    return (
                      <div key={card.id} style={{ display: 'flex', flexDirection: 'column', gap: 2, ...(owned === 0 ? { opacity: 0.62, filter: 'grayscale(0.55)' } : null) }}>
                        <CardTile
                          card={card}
                          rarityOverride={rarity}
                          allowForbidden={allowForbidden}
                          language={lang}
                          jitterIndex={cIdx}
                          count={owned > 0 ? owned : undefined}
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

              {/* Compact Drop Rate & Pity Rule Footer */}
              <div
                style={{
                  flexShrink: 0,
                  fontSize: 9.5,
                  lineHeight: 1.35,
                  color: 'var(--text-muted)',
                  background: 'rgba(12, 9, 7, 0.92)',
                  border: '1px solid #4d3b1f',
                  borderRadius: 5,
                  padding: '4px 8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '2px 12px', fontSize: 10, color: '#dcd0b8' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px' }}>
                    {selectedCard && (
                      <>
                        <span>
                          {t.dropRatePerDraw}: <strong style={{ color: '#ffe07d' }}>{fmtPct(inspectDropSummary.perCardSlotPct[selectedCard.card.id] || 0)}</strong>
                        </span>
                        <span>
                          {t.dropRatePerPack}: <strong style={{ color: '#8ef5aa' }}>{fmtPct(inspectDropSummary.perCardPackChance[selectedCard.card.id] || 0)}</strong>
                        </span>
                      </>
                    )}
                  </div>
                  <span>
                    Alt-Art: <strong style={{ color: '#e6b8ff' }}>{Math.round(inspectPack.alt_art_chance * 100)}%</strong>
                  </span>
                </div>
                <div style={{ color: '#ffe08a', fontSize: 9.5 }}>★ {t.packPityRule}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {packRip && (
        <div className="modal-backdrop us-open-bg">
          <div
            className="stone-panel gold-frame us-rip"
            style={{
              padding: '20px 28px',
              textAlign: 'center',
              maxWidth: 420,
              width: '90%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 14,
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="gold-title" style={{ fontSize: 16 }}>
                [{packRip.pack.code}] {lang === 'vi' ? packRip.pack.name_vi : packRip.pack.name_en}
              </span>
              <span className="pill pill-gold">x{packRip.qty}</span>
            </div>

            <div
              className={`pack-rip-wrapper${packRip.ripping ? ' ripping' : ''}`}
              style={{
                filter: 'drop-shadow(0 0 16px rgba(214, 173, 84, 0.55))',
              }}
              onPointerDown={(e) => {
                swipeStartX.current = e.clientX;
              }}
              onPointerMove={(e) => {
                if (swipeStartX.current !== null && Math.abs(e.clientX - swipeStartX.current) >= 28) {
                  swipeStartX.current = null;
                  triggerPackRip();
                }
              }}
              onPointerUp={() => {
                swipeStartX.current = null;
                triggerPackRip();
              }}
            >
              {/* Bottom 80% Pack Body */}
              <img
                src={`goat://packs/${packRip.pack.code}.png`}
                alt={packRip.pack.code}
                draggable={false}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  borderRadius: 8,
                  clipPath: 'inset(20% 0 0 0)',
                  boxShadow: '0 8px 22px rgba(0, 0, 0, 0.85)',
                }}
              />
              {/* Top 20% Foil Crimp Cap (tears off) */}
              <div className="pack-rip-top-cap">
                <img
                  src={`goat://packs/${packRip.pack.code}.png`}
                  alt=""
                  draggable={false}
                  style={{ width: '100%', height: '500%', objectFit: 'cover', display: 'block' }}
                />
              </div>
              <div className="pack-rip-tear-line" />
              {packRip.ripping && <div className="pack-flash-overlay" />}
            </div>

            <div style={{ fontSize: 12.5, color: 'var(--gold-bright)', fontWeight: 700 }}>
              {t.packRipHint}
            </div>

            <button
              className="btn-stone"
              style={{ fontSize: 11, padding: '5px 14px' }}
              onClick={() => {
                audio.playSfx('click');
                finishPackRipToReveal(packRip);
              }}
            >
              {t.skipAnim} ⏭
            </button>
          </div>
        </div>
      )}

      {/* Pack Opening Gacha Reveal Modal */}
      {revealCards && (() => {
        const indexedPulls = revealCards.map((pull, idxPos) => ({ pull, idxPos }));
        const revealedPulls = indexedPulls.filter(({ idxPos }) => Boolean(flipped[idxPos]));
        const highPulls = indexedPulls.filter(
          ({ pull, idxPos }) =>
            Boolean(flipped[idxPos]) &&
            (pull.isAltArt || pull.rarity === 'SSS' || pull.rarity === 'SS' || pull.rarity === 'S')
        );
        const visiblePulls = highOnlyFilter ? highPulls : indexedPulls;
        const sssCnt = revealedPulls.filter(({ pull }) => normalizeRarity(pull.rarity) === 'SSS').length;
        const ssCnt = revealedPulls.filter(({ pull }) => normalizeRarity(pull.rarity) === 'SS').length;
        const sCnt = revealedPulls.filter(({ pull }) => normalizeRarity(pull.rarity) === 'S').length;
        const altCnt = revealedPulls.filter(({ pull }) => pull.isAltArt).length;
        const allRevealed = revealedPulls.length >= revealCards.length;

        return (
          <div className="modal-backdrop us-open-bg">
            <div className="stone-panel gold-frame us-pulls" data-n={revealCards.length} style={{ width: '94%', maxWidth: 980, maxHeight: '90%', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div className="gold-title" style={{ fontSize: 17 }}>{t.packOpeningTitle} ({revealCards.length})</div>
                    {sssCnt > 0 && <span className="pill" style={{ background: '#5b1840', borderColor: '#ffd86b', color: '#fff4b8', fontSize: 10 }}>SSS ×{sssCnt}</span>}
                    {ssCnt > 0 && <span className="pill pill-red" style={{ fontSize: 10 }}>SS ×{ssCnt}</span>}
                    {sCnt > 0 && <span className="pill pill-gold" style={{ fontSize: 10 }}>S ×{sCnt}</span>}
                    {altCnt > 0 && <span className="pill pill-blue" style={{ fontSize: 10 }}>ALT ×{altCnt}</span>}
                  </div>
                  {allRevealed && refundTotal > 0 && (
                    <div style={{ fontSize: 11.5, color: 'var(--gold-bright)', marginTop: 2 }}>
                      +{refundTotal} DP ({lang === 'vi' ? 'Quy đổi bản dư >3' : 'Extra copy DP refund'})
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {revealCards.length > 10 && (
                    <button
                      className={highOnlyFilter ? 'btn-gold' : 'btn-stone'}
                      style={{ fontSize: 11, padding: '5px 10px' }}
                      onClick={() => {
                        audio.playSfx('click');
                        setHighOnlyFilter((v) => !v);
                      }}
                    >
                      {highOnlyFilter ? `${t.showAllPulled} (${revealCards.length})` : `${t.filterHighRarity} (${highPulls.length})`}
                    </button>
                  )}
                  <button className="btn-stone" style={{ fontSize: 11, padding: '5px 10px' }} onClick={revealAll}>{t.flipAll}</button>
                  <button className="btn-gold" style={{ fontSize: 11, padding: '5px 10px' }} onClick={() => setRevealCards(null)}>{t.closeReveal}</button>
                </div>
              </div>

              <div className="scroll-pane">
                {visiblePulls.length === 0 && (
                  <div style={{ padding: '18px 8px', textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
                    {lang === 'vi' ? 'Chưa lật được lá S trở lên nào. Bấm "Lật Tất Cả" hoặc xem tất cả.' : 'No S-or-better card revealed yet. Tap "Reveal All" or show all.'}
                  </div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))', gap: 8, padding: 3 }}>
                  {visiblePulls.map(({ pull, idxPos }) => {
                    const isFaceUp = flipped[idxPos];
                    const card = idx.byId.get(pull.baseId);
                    if (!card) return null;
                    const r = normalizeRarity(pull.rarity);
                    const meta = RARITY_META[r];
                    const isChase = pull.isAltArt || r === 'SSS' || r === 'SS' || r === 'S';
                    return (
                      <div key={idxPos} className={`us-pull ${isFaceUp ? 'up' : ''}`} data-r={isFaceUp ? r : undefined} style={{ display: 'flex', flexDirection: 'column', gap: 3, ['--i' as string]: Math.min(idxPos, 24) }}>
                        <div
                          className="card-flip-scene"
                          onClick={() => !isFaceUp && revealSingle(idxPos)}
                          style={{ cursor: isFaceUp ? 'default' : 'pointer' }}
                        >
                          <div className={`card-flip-inner${isFaceUp ? ' is-flipped' : ''}`}>
                            {/* Face Down Back — True Official Card Back (Zero Rarity Spoiler!) */}
                            <div
                              className="card-flip-face card-flip-back"
                              style={{
                                borderRadius: 5,
                                overflow: 'hidden',
                                border: '1.5px solid #6f501a',
                                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.78)',
                                background: '#140e0a',
                                opacity: isFaceUp ? 0 : 1,
                                transition: 'opacity 0.18s ease 0.16s',
                              }}
                            >
                              <img
                                src={cardBack()}
                                alt="Card Back"
                                draggable={false}
                                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                              />
                            </div>

                            {/* Face Up Front — Child .card-tile mounted ONLY after flip (zero bleed-through & zero animation conflict) */}
                            <div
                              className={`card-flip-face card-flip-front${isFaceUp && isChase ? ' is-chase-revealed' : ''}`}
                              style={{ visibility: isFaceUp ? 'visible' : 'hidden' }}
                            >
                              {isFaceUp && (
                                <div
                                  className={`card-tile tier-${r}`}
                                  {...(isSparkleRarity(r) ? foilPointerProps(9) : undefined)}
                                  style={{
                                    width: '100%',
                                    height: '100%',
                                    ...(isSparkleRarity(r) ? { ...getShimmerJitterVars(pull.id, idxPos), ['--star-k' as string]: 0.85 } : undefined),
                                  }}
                                >
                                  <img src={`goat://pics/${pull.id}.jpg`} alt="" onError={missingPic} />
                                  <FoilLayer rarity={r} artId={pull.id} region="card" />
                                  <div className={`badge-tier badge-tier-${r}`}>{r}</div>
                                  {pull.isAltArt && <div className="badge-alt">{t.altArtTag}</div>}
                                  {pull.isNew && (
                                    <div className="badge-count" style={{ left: 3, right: 'auto', background: '#1f6e3d', borderColor: '#69f09e', color: '#fff' }}>
                                      {t.newTag}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {isFaceUp ? (
                          <>
                            <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--gold-bright)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {card.name_en}
                            </div>
                            <div style={{ fontSize: 9.5, color: meta.color }}>
                              Tier {r}{pull.refundedDp > 0 ? ` • +${pull.refundedDp} DP` : ''}
                            </div>
                          </>
                        ) : (
                          <div style={{ fontSize: 9.5, color: 'var(--text-muted)', textAlign: 'center' }}>
                            {lang === 'vi' ? 'Chạm để lật' : 'Tap to flip'}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
