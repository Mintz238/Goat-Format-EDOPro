import React, { useEffect, useMemo, useState } from 'react';
import { CardEntry, PackDef, ProfileData, Rarity, TraderOfferItem, TraderOfferState } from '../types';
import { UI_TEXT } from '../i18n';
import { CatalogIndex, getOwnedCountForArtId, getOwnedCountForCard, invKey } from '../utils/deckRules';
import { TRADER_PRICES } from '../utils/gacha';
import { recordTraderPurchaseInStats } from '../utils/playerStats';
import { normalizeRarity, RARITY_META } from '../utils/rarity';
import { CardTile } from './CardTile';
import { CardDetailPanel } from './CardDetailPanel';
import { audio } from '../utils/audio';
import { useUi } from '../ui/context';
import { TraderThemed } from '../ui/DuelShopThemed';

interface Props {
  profile: ProfileData;
  packs: PackDef[];
  idx: CatalogIndex;
  cards: CardEntry[];
  onUpdateProfile: (updater: (p: ProfileData) => ProfileData) => void;
}

const REFRESH_INTERVAL_MS = 30 * 60 * 1000;
const ROLL_COST_DP = 500;

function rollTenOfferItems(pool: CardEntry[]): TraderOfferItem[] {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 10).map((c) => ({ cardId: c.id, purchased: false }));
}

function formatCountdown(msRemaining: number): string {
  const secTotal = Math.max(0, Math.floor(msRemaining / 1000));
  const m = Math.floor(secTotal / 60);
  const s = secTotal % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const CardTraderView: React.FC<Props> = ({ profile, packs, idx, cards, onUpdateProfile }) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
  const themed = useUi() !== 'classic';
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const unlockedPackCodes = useMemo(
    () => new Set(packs.filter((p) => p.unlock_rank <= profile.rank).map((p) => p.code)),
    [packs, profile.rank]
  );

  // Eligible cards: inside unlocked packs AND player owns < 3 total copies of base card
  const eligiblePool = useMemo(
    () =>
      cards.filter(
        (c) =>
          c.packs.some((pk) => unlockedPackCodes.has(pk)) &&
          getOwnedCountForCard(c, profile.inventory) < 3
      ),
    [cards, unlockedPackCodes, profile.inventory]
  );

  // 1-second timer tick for live countdown and auto-refresh when expired
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const currentOffer: TraderOfferState | undefined = profile.traderOffer;
  const isExpiredOrMissing =
    !currentOffer ||
    !Array.isArray(currentOffer.items) ||
    currentOffer.items.length === 0 ||
    nowMs >= currentOffer.expiresAt;

  useEffect(() => {
    if (!isExpiredOrMissing) return;
    if (eligiblePool.length === 0) return;
    const nextOffer: TraderOfferState = {
      expiresAt: Date.now() + REFRESH_INTERVAL_MS,
      items: rollTenOfferItems(eligiblePool),
    };
    onUpdateProfile((p) => ({ ...p, traderOffer: nextOffer }));
    setSelectedId(nextOffer.items[0]?.cardId ?? null);
  }, [isExpiredOrMissing, eligiblePool, onUpdateProfile]);

  const offerEntries = useMemo(() => {
    if (!currentOffer) return [];
    return currentOffer.items
      .map((it) => {
        const card = idx.byId.get(it.cardId);
        return card ? { item: it, card } : null;
      })
      .filter(Boolean) as { item: TraderOfferItem; card: CardEntry }[];
  }, [currentOffer, idx]);

  const selectedEntry = useMemo(
    () => offerEntries.find((e) => e.card.id === selectedId) || offerEntries[0] || null,
    [offerEntries, selectedId]
  );

  const handleRollNow = () => {
    if (profile.dp < ROLL_COST_DP || eligiblePool.length === 0) {
      audio.playSfx('click');
      return;
    }
    audio.playSfx('pack_open');
    const nextOffer: TraderOfferState = {
      expiresAt: Date.now() + REFRESH_INTERVAL_MS,
      items: rollTenOfferItems(eligiblePool),
    };
    onUpdateProfile((p) => ({
      ...p,
      dp: p.dp - ROLL_COST_DP,
      traderOffer: nextOffer,
      stats: recordTraderPurchaseInStats(p.stats, { dpSpent: ROLL_COST_DP, isRoll: true }),
    }));
    setSelectedId(nextOffer.items[0]?.cardId ?? null);
  };

  const handleBuyOffer = (card: CardEntry) => {
    const r = normalizeRarity(card.rarity);
    const price = TRADER_PRICES[r] || 220;
    const slotItem = currentOffer?.items.find((it) => it.cardId === card.id);
    const curOwned = getOwnedCountForCard(card, profile.inventory);
    if (!slotItem || slotItem.purchased || curOwned >= 3 || profile.dp < price) {
      audio.playSfx('click');
      return;
    }
    audio.playSfx('confirm');
    const key = invKey(card.id, 'normal');
    onUpdateProfile((p) => ({
      ...p,
      dp: p.dp - price,
      inventory: {
        ...p.inventory,
        [key]: (p.inventory[key] || 0) + 1,
      },
      traderOffer: p.traderOffer
        ? {
            ...p.traderOffer,
            items: p.traderOffer.items.map((it) =>
              it.cardId === card.id ? { ...it, purchased: true } : it
            ),
          }
        : undefined,
      stats: recordTraderPurchaseInStats(p.stats, { dpSpent: price, isRoll: false }),
    }));
  };

  const selectedCard = selectedEntry?.card || null;
  const selectedPurchased = selectedEntry?.item.purchased || false;
  const selectedTier: Rarity = selectedCard ? normalizeRarity(selectedCard.rarity) : 'C';
  const selectedPrice = TRADER_PRICES[selectedTier] || 220;
  const selectedOwned = selectedCard ? getOwnedCountForArtId(selectedCard.id, profile.inventory) : 0;
  const countdownText = currentOffer ? formatCountdown(currentOffer.expiresAt - nowMs) : '30:00';

  if (themed) {
    const maxed = selectedOwned >= 3;
    return (
      <TraderThemed
        lang={lang}
        title={lang === 'vi' ? 'Phiên đấu giá' : 'Card auction'}
        left={currentOffer ? currentOffer.expiresAt - nowMs : REFRESH_INTERVAL_MS}
        span={REFRESH_INTERVAL_MS}
        clock={countdownText}
        rollLabel={lang === 'vi' ? `Đổi lô (${ROLL_COST_DP} DP)` : `Re-roll (${ROLL_COST_DP} DP)`}
        canRoll={profile.dp >= ROLL_COST_DP && eligiblePool.length > 0}
        onRoll={handleRollNow}
        empty={eligiblePool.length === 0 ? t.traderAllOwned : null}
        soldLabel={t.traderPurchased}
        sel={selectedCard?.id ?? null}
        onSel={setSelectedId}
        offers={offerEntries.map(({ item, card }, i) => {
          const tier = normalizeRarity(card.rarity);
          const owned = getOwnedCountForArtId(card.id, profile.inventory);
          return {
            id: card.id,
            tier,
            color: RARITY_META[tier].color,
            price: TRADER_PRICES[tier] || 220,
            sold: item.purchased,
            tile: <CardTile card={card} allowForbidden={profile.settings.allowForbidden} language={lang} count={owned > 0 ? owned : undefined} jitterIndex={i} />,
          };
        })}
        detail={<CardDetailPanel card={selectedCard} language={lang} allowForbidden={profile.settings.allowForbidden} />}
        buy={
          selectedCard && {
            name: selectedCard.name_en,
            owned: selectedOwned,
            price: selectedPrice,
            sold: selectedPurchased,
            can: !selectedPurchased && !maxed && profile.dp >= selectedPrice,
            label: selectedPurchased ? t.traderPurchased : maxed ? (lang === 'vi' ? 'Đã đủ 3 lá' : 'You have 3') : `${t.buySingle}: ${selectedPrice.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')} DP`,
            onBuy: () => handleBuyOffer(selectedCard),
          }
        }
      />
    );
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'clamp(225px, 28%, 260px) minmax(0, 1fr)', gap: 8, height: '100%', overflow: 'hidden', minHeight: 0 }}>
      {/* Left: Full-Height CardDetailPanel (no buy button crowding the effect text) */}
      <CardDetailPanel
        card={selectedCard}
        language={lang}
        allowForbidden={profile.settings.allowForbidden}
      />

      {/* Right Column: Compact Header + 5x2 Offer Grid + Dedicated Purchase Bar */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%', minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
        {/* Compact Top Bar */}
        <div
          className="stone-panel"
          style={{
            padding: '5px 9px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="gold-title" style={{ fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {t.traderTitle}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
            <span className="pill" style={{ fontSize: 10.5, color: '#9ee0ff', borderColor: '#3a7cb8', padding: '2px 7px' }}>
              ⏱ {countdownText}
            </span>
            <button
              className="btn-stone"
              style={{ fontSize: 10.5, padding: '4px 9px', whiteSpace: 'nowrap' }}
              disabled={profile.dp < ROLL_COST_DP || eligiblePool.length === 0}
              onClick={handleRollNow}
            >
              🎲 {t.traderRollBtn}
            </button>
          </div>
        </div>

        {/* 10-Card Offer Grid (Fits all 10 cards 5x2 cleanly without scrolling) */}
        <div className="stone-panel" style={{ flex: 1, minHeight: 0, padding: 6, overflowY: 'auto', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {eligiblePool.length === 0 ? (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gold-bright)', fontSize: 13, fontWeight: 700, textAlign: 'center' }}>
              {t.traderAllOwned}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 5, alignItems: 'stretch' }}>
              {offerEntries.map(({ item, card }, idxPos) => {
                const owned = getOwnedCountForArtId(card.id, profile.inventory);
                const tier = normalizeRarity(card.rarity);
                const price = TRADER_PRICES[tier] || 220;
                const sold = item.purchased;
                return (
                  <div
                    key={card.id}
                    className="stone-panel"
                    style={{
                      padding: '3px 4px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 2,
                      background: 'rgba(16, 12, 9, 0.92)',
                      borderColor: selectedCard?.id === card.id ? '#4ea5ff' : '#3a2c1a',
                      opacity: sold ? 0.55 : 1,
                      cursor: 'pointer',
                    }}
                    onClick={() => {
                      audio.playSfx('click');
                      setSelectedId(card.id);
                    }}
                  >
                    <div style={{ position: 'relative', width: '100%', maxWidth: 74 }}>
                      <CardTile
                        card={card}
                        allowForbidden={profile.settings.allowForbidden}
                        language={lang}
                        count={owned > 0 ? owned : undefined}
                        jitterIndex={idxPos}
                        selected={selectedCard?.id === card.id}
                      />
                      {sold && (
                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'rgba(8, 6, 4, 0.65)',
                            color: '#8effb2',
                            fontWeight: 900,
                            fontSize: 10,
                            pointerEvents: 'none',
                          }}
                        >
                          ✓ {t.traderPurchased}
                        </div>
                      )}
                    </div>
                    <div style={{ fontSize: 9.5, fontWeight: 800, textAlign: 'center', color: sold ? '#7a7060' : RARITY_META[tier].color, fontFamily: 'var(--font-mono)', lineHeight: 1.15 }}>
                      {sold ? t.traderPurchased : `${price} DP`}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Dedicated Bottom Action Bar (Right side, thumb-friendly, never covers card text) */}
        {selectedCard && (
          <div
            className="stone-panel"
            style={{
              padding: '6px 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexShrink: 0,
              background: 'linear-gradient(180deg, rgba(28, 22, 16, 0.96), rgba(16, 12, 9, 0.98))',
            }}
          >
            <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className={`badge-tier badge-tier-${selectedTier}`} style={{ position: 'static', fontSize: 10, padding: '2px 6px', flexShrink: 0 }}>
                {selectedTier}
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#f8ecd4', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {selectedCard.name_en}
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  {t.ownedCopies}: <strong style={{ color: '#ffe47a' }}>{selectedOwned} / 3</strong>
                  {' • '}
                  {lang === 'vi' ? 'Tự làm mới mỗi 30 phút' : 'Auto-refreshes every 30m'}
                </div>
              </div>
            </div>
            <button
              className="btn-gold"
              style={{ padding: '7px 14px', fontSize: 12, fontWeight: 800, whiteSpace: 'nowrap', flexShrink: 0 }}
              disabled={selectedPurchased || selectedOwned >= 3 || profile.dp < selectedPrice}
              onClick={() => handleBuyOffer(selectedCard)}
            >
              {selectedPurchased ? `✓ ${t.traderPurchased}` : `${t.buySingle} — ${selectedPrice} DP`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
