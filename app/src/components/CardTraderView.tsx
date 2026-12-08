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

interface Props {
  profile: ProfileData;
  packs: PackDef[];
  idx: CatalogIndex;
  cards: CardEntry[];
  onUpdateProfile: (updater: (p: ProfileData) => ProfileData) => void;
}

const REFRESH_INTERVAL_MS = 30 * 60 * 1000;
const ROLL_COST_DP = 200;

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
      <div
        className="stone-panel"
        style={{
          padding: '7px 10px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          flexShrink: 0,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div className="gold-title" style={{ fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {t.traderTitle}
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            {t.traderDesc}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
          <span className="pill" style={{ fontSize: 11, color: '#9ee0ff', borderColor: '#3a7cb8' }}>
            ⏱ {t.traderRefreshIn}: <strong>{countdownText}</strong>
          </span>
          <button
            className="btn-stone"
            style={{ fontSize: 11, padding: '5px 10px' }}
            disabled={profile.dp < ROLL_COST_DP || eligiblePool.length === 0}
            onClick={handleRollNow}
          >
            🎲 {t.traderRollBtn}
          </button>
          <span className="pill pill-gold" style={{ fontSize: 11.5 }}>{profile.dp.toLocaleString()} DP</span>
        </div>
      </div>

      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '245px 1fr', gap: 8, overflow: 'hidden', minHeight: 0 }}>
        <CardDetailPanel
          card={selectedCard}
          language={lang}
          allowForbidden={profile.settings.allowForbidden}
          actions={
            selectedCard && (
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ fontSize: 11, color: '#ddd0b8', display: 'flex', justifyContent: 'space-between' }}>
                  <span>{t.ownedCopies}: <strong>{selectedOwned} / 3</strong></span>
                  <span style={{ color: RARITY_META[selectedTier].color, fontWeight: 800 }}>Tier {selectedTier}</span>
                </div>
                <button
                  className="btn-gold"
                  style={{ padding: '6px 8px', fontSize: 11.5 }}
                  disabled={selectedPurchased || selectedOwned >= 3 || profile.dp < selectedPrice}
                  onClick={() => handleBuyOffer(selectedCard)}
                >
                  {selectedPurchased ? `✓ ${t.traderPurchased}` : `${t.buySingle} — ${selectedPrice} DP`}
                </button>
              </div>
            )
          }
        />

        <div className="stone-panel scroll-pane" style={{ padding: 10 }}>
          {eligiblePool.length === 0 ? (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gold-bright)', fontSize: 13, fontWeight: 700, textAlign: 'center' }}>
              {t.traderAllOwned}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10 }}>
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
                      padding: 6,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      background: 'rgba(16, 12, 9, 0.92)',
                      borderColor: selectedCard?.id === card.id ? '#4ea5ff' : '#3a2c1a',
                      opacity: sold ? 0.55 : 1,
                    }}
                    onClick={() => {
                      audio.playSfx('click');
                      setSelectedId(card.id);
                    }}
                  >
                    <div style={{ position: 'relative' }}>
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
                            fontSize: 11,
                            pointerEvents: 'none',
                          }}
                        >
                          ✓ {t.traderPurchased}
                        </div>
                      )}
                    </div>
                    <div style={{ fontSize: 10.5, fontWeight: 800, textAlign: 'center', color: sold ? '#7a7060' : RARITY_META[tier].color }}>
                      {sold ? t.traderPurchased : `${price} DP`}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
