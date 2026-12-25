import React, { useEffect, useMemo, useState } from 'react';
import { CardEntry, ProfileData, Rarity } from '../types';
import { UI_TEXT } from '../i18n';
import { getCollectionStats, getOwnedCountForArtId, getOwnedCountForCard } from '../utils/deckRules';
import { getArtRarity, normalizeRarity, RARITY_DESC } from '../utils/rarity';
import { countSelectedEffects } from '../utils/effectFilters';
import { CardTile } from './CardTile';
import { CardDetailPanel } from './CardDetailPanel';
import { EffectFilterModal } from './EffectFilterModal';
import { audio } from '../utils/audio';
import { useUi } from '../ui/context';
import { AlbumThemed } from '../ui/LobbyThemed';
import { MoreBelow, NothingFound } from '../ui/Find';
import { cardMatcher } from '../utils/cardSearch';

/** How many tiles are drawn at first and each time the player nears the end. */
const PART = 120;

interface Props {
  profile: ProfileData;
  cards: CardEntry[];
  totalUnique: number;
  totalArtworks: number;
}

/** The other artworks of a card, each with its own tier. */
const altsOf = (card: CardEntry) => (card.alt_ids || []).map((artId) => ({ card, artId, rarity: getArtRarity(card, artId) }));

export const AlbumView: React.FC<Props> = ({ profile, cards, totalUnique, totalArtworks }) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
  const themed = useUi() !== 'classic';
  const [tab, setTab] = useState<'all' | 'alt'>('all');
  const [tierFilter, setTierFilter] = useState<'ALL' | Rarity>('ALL');
  const [search, setSearch] = useState('');
  const [showMissing, setShowMissing] = useState(false);
  const [effectMask, setEffectMask] = useState(0);
  const [showEffectModal, setShowEffectModal] = useState(false);
  const [selected, setSelected] = useState<{ card: CardEntry; artId: number; rarity: Rarity } | null>(null);

  const stats = useMemo(
    () => getCollectionStats({ total_unique: totalUnique, total_artworks: totalArtworks, cards }, profile.inventory),
    [cards, totalUnique, totalArtworks, profile.inventory]
  );

  const { filteredCards, arts, unowned } = useMemo(() => {
    const match = cardMatcher(search);
    const fits = cards.filter((c) => {
      if (tab === 'alt' && (!c.alt_ids || c.alt_ids.length === 0)) return false;
      const tier = normalizeRarity(c.rarity);
      if (tab !== 'alt' && tierFilter !== 'ALL' && tier !== tierFilter) return false;
      if (effectMask !== 0 && (((c.category || 0) & effectMask) !== effectMask)) return false;
      return !match || match(c) > 0;
    });
    const mine = showMissing || tab === 'alt' ? fits : fits.filter((c) => getOwnedCountForCard(c, profile.inventory) > 0);
    const sorted = match ? mine.map((c) => ({ c, s: match(c) })).sort((a, b) => b.s - a.s).map((x) => x.c) : mine;
    // the other artworks have a tier and an owner of their own
    const fitArts = tab === 'alt' ? sorted.flatMap((c) => altsOf(c)).filter((x) => tierFilter === 'ALL' || x.rarity === tierFilter) : [];
    const arts = showMissing ? fitArts : fitArts.filter((x) => getOwnedCountForArtId(x.artId, profile.inventory) > 0);
    return {
      filteredCards: sorted,
      arts,
      /** what fits but is hidden because the player has none */
      unowned: tab === 'alt' ? fitArts.length - arts.length : fits.length - mine.length,
    };
  }, [cards, tab, tierFilter, search, showMissing, effectMask, profile.inventory]);
  const [shown, setShown] = useState(PART);
  useEffect(() => setShown(PART), [tab, tierFilter, search, showMissing, effectMask]);

  // Auto-select first visible card so the framed Card Detail Panel is always richly populated
  useEffect(() => {
    if (!selected && filteredCards.length > 0) {
      const first = filteredCards[0];
      setSelected({ card: first, artId: first.id, rarity: normalizeRarity(first.rarity) });
    }
  }, [filteredCards, selected]);

  const effectCount = countSelectedEffects(effectMask);
  const tierCounts = useMemo(
    () =>
      RARITY_DESC.map((id) => {
        if (tab === 'alt') {
          const list = cards.flatMap(altsOf).filter((x) => x.rarity === id);
          return { id, total: list.length, owned: list.filter((x) => getOwnedCountForArtId(x.artId, profile.inventory) > 0).length };
        }
        const list = cards.filter((c) => normalizeRarity(c.rarity) === id);
        return { id, total: list.length, owned: list.filter((c) => getOwnedCountForCard(c, profile.inventory) > 0).length };
      }).filter((x) => x.total > 0),
    [cards, tab, profile.inventory]
  );

  const tiles =
    tab === 'all'
              ? filteredCards.slice(0, shown).map((c, idx) => {
                  const owned = getOwnedCountForCard(c, profile.inventory);
                  const r = normalizeRarity(c.rarity);
                  return (
                    <CardTile
                      key={c.id}
                      card={c}
                      rarityOverride={r}
                      allowForbidden={profile.settings.allowForbidden}
                      language={lang}
                      count={owned}
                      jitterIndex={idx}
                      dimmed={owned === 0}
                      selected={selected?.card.id === c.id}
                      onClick={() => {
                        audio.playSfx('click');
                        setSelected({ card: c, artId: c.id, rarity: r });
                      }}
                    />
                  );
                })
              : arts.map(({ card: c, artId: altId, rarity: altRarity }, aIdx) => {
                      const ownedAlt = getOwnedCountForArtId(altId, profile.inventory);
                      return (
                        <CardTile
                          key={altId}
                          card={c}
                          artId={altId}
                          rarityOverride={altRarity}
                          allowForbidden={profile.settings.allowForbidden}
                          language={lang}
                          count={ownedAlt}
                          jitterIndex={aIdx}
                          dimmed={ownedAlt === 0}
                          selected={selected?.artId === altId}
                          onClick={() => {
                            audio.playSfx('click');
                            setSelected({ card: c, artId: altId, rarity: altRarity });
                          }}
                        />
                      );
                    });

  const clear = () => {
    setSearch('');
    setTierFilter('ALL');
    setEffectMask(0);
    setTab('all');
  };
  const vi = lang === 'vi';
  const list =
    tiles.length === 0 ? (
      unowned === 0 ? (
        <NothingFound text={vi ? 'Không có lá bài nào khớp.' : 'No card matches.'} go={vi ? 'Bỏ hết bộ lọc' : 'Clear the filters'} onGo={clear} />
      ) : (
        <NothingFound text={tab === 'alt' ? (vi ? `Bạn chưa có tranh thay thế nào khớp. Còn ${unowned} tranh chưa mở.` : `You own no other artwork that matches. ${unowned} still to find.`) : vi ? `Bạn chưa có lá nào khớp. Còn ${unowned} lá chưa mở.` : `You own no card that matches. ${unowned} still to find.`} go={vi ? 'Xem lá chưa có' : 'Show the missing ones'} onGo={() => setShowMissing(true)} />
      )
    ) : (
      <>
        {tiles}
        {tab === 'all' && filteredCards.length > shown && <MoreBelow key={shown} onMore={() => setShown((n) => n + PART)} />}
      </>
    );

  if (themed) {
    return (
      <>
        <AlbumThemed
          lang={lang}
          title={lang === 'vi' ? 'Bộ sưu tập' : 'Collection'}
          owned={stats.unlockedUnique}
          total={stats.totalUnique}
          pct={stats.pct}
          alt={`${stats.unlockedAltArts}/${stats.totalAltArts}`}
          tiers={tierCounts}
          tier={tierFilter}
          onTier={setTierFilter}
          onAlt={tab === 'alt'}
          setAlt={(v) => {
            setTab(v ? 'alt' : 'all');
            setTierFilter('ALL');
          }}
          missing={showMissing}
          setMissing={setShowMissing}
          missingLabel={t.showMissing}
          search={search}
          setSearch={setSearch}
          hint={vi ? 'Tên, tộc, hiệu ứng…' : 'Name, type, effect…'}
          found={tiles.length < shown ? tiles.length : filteredCards.length}
          effects={effectCount}
          effectLabel={t.effectFilterBtn}
          onEffects={() => setShowEffectModal(true)}
          pageKey={`${tab}${tierFilter}${showMissing}${effectMask}`}
          detail={<CardDetailPanel card={selected?.card || null} artId={selected?.artId} rarityOverride={selected?.rarity} language={lang} allowForbidden={profile.settings.allowForbidden} />}
        >
          {list}
        </AlbumThemed>
        {showEffectModal && <EffectFilterModal language={lang} valueMask={effectMask} onApply={setEffectMask} onClose={() => setShowEffectModal(false)} />}
      </>
    );
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'clamp(235px, 31%, 285px) 1fr', gap: 8, height: '100%', overflow: 'hidden', minHeight: 0 }}>
      {/* Left Column: Full-Height Custom Yu-Gi-Oh! Card-Framed Detail View */}
      <div style={{ height: '100%', overflow: 'hidden', minWidth: 0 }}>
        <CardDetailPanel
          card={selected?.card || null}
          artId={selected?.artId}
          rarityOverride={selected?.rarity}
          language={lang}
          allowForbidden={profile.settings.allowForbidden}
        />
      </div>

      {/* Right Column: Compact 2-Row Filter Bar + Spacious Card Grid */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%', overflow: 'hidden', minWidth: 0 }}>
        <div className="stone-panel" style={{ padding: '7px 10px', display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
          {/* Row 1: Title + Collection Progress + Tabs */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, overflow: 'hidden' }}>
              <div className="gold-title" style={{ fontSize: 13.5, whiteSpace: 'nowrap' }}>
                {t.albumTitle}
              </div>
              <span className="pill pill-gold" style={{ fontSize: 10, padding: '1px 7px', whiteSpace: 'nowrap' }}>
                {stats.unlockedUnique}/{stats.totalUnique} ({stats.pct}%)
              </span>
              <span style={{ fontSize: 10.5, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Alt: {stats.unlockedAltArts}/{stats.totalAltArts}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexShrink: 0 }}>
              <button
                className={tab === 'all' ? 'btn-gold' : 'btn-stone'}
                style={{ fontSize: 10.5, padding: '4px 10px', whiteSpace: 'nowrap' }}
                onClick={() => { audio.playSfx('click'); setTab('all'); }}
              >
                {lang === 'vi' ? `Tất cả (${totalUnique})` : `All (${totalUnique})`}
              </button>
              <button
                className={tab === 'alt' ? 'btn-gold' : 'btn-stone'}
                style={{ fontSize: 10.5, padding: '4px 10px', whiteSpace: 'nowrap' }}
                onClick={() => { audio.playSfx('click'); setTab('alt'); }}
              >
                Alt-Art
              </button>
            </div>
          </div>

          {/* Row 2: Checkbox + Rarity + Effect Filter + Wide Search */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <label
              style={{
                fontSize: 10.5,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
                color: '#e6d9c2',
                whiteSpace: 'nowrap',
                padding: '3px 7px',
                borderRadius: 4,
                background: 'rgba(10, 8, 6, 0.55)',
                border: '1px solid #4a3a22',
                flexShrink: 0,
              }}
            >
              <input type="checkbox" checked={showMissing} onChange={(e) => setShowMissing(e.target.checked)} />
              <span>{t.showMissing}</span>
            </label>

            <select
              className="input-stone"
              style={{ fontSize: 10.5, padding: '4px 6px', flexShrink: 0 }}
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as 'ALL')}
            >
              <option value="ALL">{t.allFinishes}</option>
              {RARITY_DESC.map((tier) => (
                <option key={tier} value={tier}>{tier}</option>
              ))}
            </select>

            <button
              className={effectCount > 0 ? 'btn-gold' : 'btn-stone'}
              style={{ fontSize: 10.5, padding: '4px 8px', whiteSpace: 'nowrap', flexShrink: 0 }}
              onClick={() => {
                audio.playSfx('click');
                setShowEffectModal(true);
              }}
            >
              ⚙ {t.effectFilterBtn}{effectCount > 0 ? ` (${effectCount})` : ''}
            </button>

            <input
              className="input-stone"
              style={{ flex: 1, minWidth: 100, fontSize: 11, padding: '4px 8px' }}
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Card Grid */}
        <div className="stone-panel scroll-pane" style={{ padding: 9, flex: 1, minHeight: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: 7 }}>
            {list}
          </div>
        </div>
      </div>

      {showEffectModal && (
        <EffectFilterModal
          language={lang}
          valueMask={effectMask}
          onApply={setEffectMask}
          onClose={() => setShowEffectModal(false)}
        />
      )}
    </div>
  );
};
