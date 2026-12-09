import React, { useMemo, useState } from 'react';
import { CardEntry, ProfileData, Rarity } from '../types';
import { UI_TEXT } from '../i18n';
import { getCollectionStats, getOwnedCountForArtId, getOwnedCountForCard } from '../utils/deckRules';
import { getArtRarity, normalizeRarity, RARITY_DESC } from '../utils/rarity';
import { countSelectedEffects } from '../utils/effectFilters';
import { CardTile } from './CardTile';
import { CardDetailPanel } from './CardDetailPanel';
import { EffectFilterModal } from './EffectFilterModal';
import { audio } from '../utils/audio';

interface Props {
  profile: ProfileData;
  cards: CardEntry[];
  totalUnique: number;
  totalArtworks: number;
}

export const AlbumView: React.FC<Props> = ({ profile, cards, totalUnique, totalArtworks }) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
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

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (tab === 'alt' && (!c.alt_ids || c.alt_ids.length === 0)) return false;
      const tier = tab === 'alt' ? 'SSS' : normalizeRarity(c.rarity);
      if (tierFilter !== 'ALL' && tier !== tierFilter) return false;
      const owned = getOwnedCountForCard(c, profile.inventory);
      if (!showMissing && owned === 0) return false;
      if (effectMask !== 0 && (((c.category || 0) & effectMask) !== effectMask)) return false;
      if (!q) return true;
      return c.name_en.toLowerCase().includes(q) || c.desc_en.toLowerCase().includes(q) || c.desc_vi.toLowerCase().includes(q);
    });
  }, [cards, tab, tierFilter, search, showMissing, effectMask, profile.inventory]);

  const effectCount = countSelectedEffects(effectMask);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '286px 1fr', gap: 9, height: '100%', overflow: 'hidden', minHeight: 0 }}>
      {/* Left Dock: Compact Filter Box (Top) + Custom Card-Framed Detail Panel (Bottom) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, height: '100%', overflow: 'hidden', minWidth: 0 }}>
        <div className="stone-panel" style={{ padding: '7px 8px', display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <div className="gold-title" style={{ fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {t.albumTitle}
            </div>
            <span className="pill pill-gold" style={{ fontSize: 9.5, padding: '1px 6px', whiteSpace: 'nowrap', flexShrink: 0 }}>
              {stats.unlockedUnique}/{stats.totalUnique} ({stats.pct}%)
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
            <button
              className={tab === 'all' ? 'btn-gold' : 'btn-stone'}
              style={{ fontSize: 10, padding: '4px 6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
              onClick={() => { audio.playSfx('click'); setTab('all'); }}
            >
              {lang === 'vi' ? `Tất cả (${totalUnique})` : `All (${totalUnique})`}
            </button>
            <button
              className={tab === 'alt' ? 'btn-gold' : 'btn-stone'}
              style={{ fontSize: 10, padding: '4px 6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
              onClick={() => { audio.playSfx('click'); setTab('alt'); }}
            >
              Alt-Art ({stats.unlockedAltArts}/{stats.totalAltArts})
            </button>
          </div>

          <input
            className="input-stone"
            style={{ width: '100%', fontSize: 11, padding: '4px 7px' }}
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
            <select
              className="input-stone"
              style={{ fontSize: 10, padding: '3px 5px', width: '100%' }}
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
              style={{ fontSize: 10, padding: '3px 6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
              onClick={() => {
                audio.playSfx('click');
                setShowEffectModal(true);
              }}
            >
              ⚙ {t.effectFilterBtn}{effectCount > 0 ? ` (${effectCount})` : ''}
            </button>
          </div>

          <label style={{ fontSize: 10.5, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', color: '#e6d9c2', whiteSpace: 'nowrap' }}>
            <input type="checkbox" checked={showMissing} onChange={(e) => setShowMissing(e.target.checked)} />
            <span>{t.showMissing}</span>
          </label>
        </div>

        {/* Custom Card-Framed Detail View */}
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <CardDetailPanel
            card={selected?.card || null}
            artId={selected?.artId}
            rarityOverride={selected?.rarity}
            language={lang}
            allowForbidden={profile.settings.allowForbidden}
          />
        </div>
      </div>

      {/* Right Full-Height Card Grid */}
      <div className="stone-panel scroll-pane" style={{ padding: 9, height: '100%' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(74px, 1fr))', gap: 7 }}>
          {tab === 'all'
            ? filteredCards.slice(0, 320).map((c, idx) => {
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
            : filteredCards.flatMap((c, cIdx) =>
                (c.alt_ids || [])
                  .filter((altId) => showMissing || getOwnedCountForArtId(altId, profile.inventory) > 0)
                  .map((altId, aIdx) => {
                    const ownedAlt = getOwnedCountForArtId(altId, profile.inventory);
                    const altRarity = getArtRarity(c, altId);
                    return (
                      <CardTile
                        key={altId}
                        card={c}
                        artId={altId}
                        rarityOverride={altRarity}
                        allowForbidden={profile.settings.allowForbidden}
                        language={lang}
                        count={ownedAlt}
                        jitterIndex={cIdx * 7 + aIdx}
                        dimmed={ownedAlt === 0}
                        selected={selected?.artId === altId}
                        onClick={() => {
                          audio.playSfx('click');
                          setSelected({ card: c, artId: altId, rarity: altRarity });
                        }}
                      />
                    );
                  })
              )}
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
