import React, { useMemo, useState } from 'react';
import { CardEntry, CharacterDef, ColorTier, Language, MysteryDeckDef } from '../types';
import { CatalogIndex, isMonsterCard } from '../utils/deckRules';
import { getCardKindTag, getCardVisualBadge, normalizeRarity, RARITY_DESC } from '../utils/rarity';
import { COLOR_TIERS } from '../utils/rankSystem';
import { CardTile } from './CardTile';
import { audio } from '../utils/audio';
import { botLabel, type BotModeSetting } from '../utils/botMode';

interface Props {
  character: CharacterDef;
  allowForbidden: boolean;
  language: Language;
  idx: CatalogIndex;
  colorTier?: ColorTier;
  mysteryDeck?: MysteryDeckDef | null;
  hideMysteryDeck?: boolean;
  botMode?: BotModeSetting;
  onClose: () => void;
}

export const OpponentInspectModal: React.FC<Props> = ({
  character,
  allowForbidden,
  language,
  idx,
  colorTier = 1,
  mysteryDeck = null,
  hideMysteryDeck = false,
  botMode,
  onClose,
}) => {
  const [tab, setTab] = useState<'deck' | 'drops'>('deck');
  const [previewCard, setPreviewCard] = useState<CardEntry | null>(null);

  const tierObj = character.tier_decks?.[String(colorTier)];
  const tierStyle = COLOR_TIERS[colorTier];

  const mainIds = mysteryDeck
    ? (allowForbidden ? mysteryDeck.deck_main_trad : mysteryDeck.deck_main_strict)
    : tierObj
    ? (allowForbidden ? tierObj.deck_main_trad : tierObj.deck_main_strict)
    : (allowForbidden ? character.deck_main_trad : character.deck_main_strict) || character.reward_pool_strict || [];
  const extraIds = mysteryDeck
    ? (allowForbidden ? mysteryDeck.deck_extra_trad : mysteryDeck.deck_extra_strict)
    : tierObj
    ? (allowForbidden ? tierObj.deck_extra_trad : tierObj.deck_extra_strict)
    : (allowForbidden ? character.deck_extra_trad : character.deck_extra_strict) || [];
  const dropIds = allowForbidden ? character.reward_pool_traditional : character.reward_pool_strict;

  const groupedDeck = useMemo(() => {
    const groupIds = (ids: number[]) => {
      const map = new Map<number, number>();
      for (const id of ids) map.set(id, (map.get(id) || 0) + 1);
      const out: { card: CardEntry; count: number }[] = [];
      for (const [id, count] of map.entries()) {
        const c = idx.byAnyId.get(id);
        if (c) out.push({ card: c, count });
      }
      out.sort(
        (a, b) =>
          RARITY_DESC.indexOf(normalizeRarity(a.card.rarity)) - RARITY_DESC.indexOf(normalizeRarity(b.card.rarity)) ||
          a.card.name_en.localeCompare(b.card.name_en)
      );
      return out;
    };
    return {
      main: groupIds(mainIds),
      extra: groupIds(extraIds),
    };
  }, [mainIds, extraIds, idx]);

  const dropCards = useMemo(() => {
    const out: CardEntry[] = [];
    for (const id of dropIds) {
      const c = idx.byAnyId.get(id);
      if (c) out.push(c);
    }
    out.sort(
      (a, b) =>
        RARITY_DESC.indexOf(normalizeRarity(a.rarity)) - RARITY_DESC.indexOf(normalizeRarity(b.rarity)) ||
        a.name_en.localeCompare(b.name_en)
    );
    return out;
  }, [dropIds, idx]);

  const attr = previewCard ? getCardVisualBadge(previewCard) : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="stone-panel gold-frame u-modal ui-foe"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '92%',
          height: '88%',
          padding: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 9,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {/* Clean Simplified Modal Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <img
              src={`goat://characters/${character.id}.png`}
              alt={character.name_en}
              style={{ width: 44, height: 44, borderRadius: 6, objectFit: 'cover', objectPosition: 'top center', border: '1.5px solid var(--gold-mid)', flexShrink: 0 }}
            />
            <div style={{ minWidth: 0 }}>
              <div className="gold-title" style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {language === 'vi' ? character.name_vi : character.name_en}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Rank {character.rank} •{' '}
                {character.is_mystery_boss ? (
                  <span style={{ color: '#e5a8ff', fontWeight: 700 }}>
                    {mysteryDeck ? (language === 'vi' ? mysteryDeck.name_vi : mysteryDeck.name_en) : '??? (20 Goat Meta Decks)'}
                  </span>
                ) : (
                  <>
                    <span style={{ color: tierStyle.accentText, fontWeight: 700 }}>
                      {language === 'vi' ? tierStyle.name_vi : tierStyle.name_en} ({botLabel(botMode, tierStyle.difficulty, language)})
                    </span>
                    {' • '}
                    {language === 'vi' ? character.archetype_vi : character.archetype_en}
                  </>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
            <button
              className={tab === 'deck' ? 'btn-gold' : 'btn-stone'}
              style={{ fontSize: 11, padding: '5px 10px' }}
              onClick={() => { audio.playSfx('click'); setTab('deck'); }}
            >
              {language === 'vi' ? `Bộ bài (${mainIds.length}/${extraIds.length})` : `Deck (${mainIds.length}/${extraIds.length})`}
            </button>
            <button
              className={tab === 'drops' ? 'btn-gold' : 'btn-stone'}
              style={{ fontSize: 11, padding: '5px 10px' }}
              onClick={() => { audio.playSfx('click'); setTab('drops'); }}
            >
              {language === 'vi' ? `Bài thưởng (${dropCards.length})` : `Prize Pool (${dropCards.length})`}
            </button>
            <button className="btn-danger" style={{ fontSize: 11, padding: '5px 10px' }} onClick={onClose}>
              ✕
            </button>
          </div>
        </div>

        {/* Wide Uncluttered Card Grid (no fixed left sidebar) */}
        <div className="stone-panel scroll-pane" style={{ padding: 10, paddingBottom: previewCard ? 130 : 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {tab === 'deck' ? (
            hideMysteryDeck ? (
              <div style={{ padding: '42px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                <div style={{ fontSize: 54, fontWeight: 900, color: '#e6b2ff', textShadow: '0 0 18px rgba(196,112,255,0.75)' }}>???</div>
                <div className="gold-title" style={{ fontSize: 16 }}>
                  {language === 'vi' ? 'Bộ Bài Bí Ẩn — Không Thể Soi Trước' : 'Hidden Deck — Cannot Be Inspected'}
                </div>
                <div style={{ maxWidth: 460, fontSize: 12.5, color: '#d8cbb6', lineHeight: 1.6 }}>
                  {language === 'vi'
                    ? 'Kẻ Vô Danh sở hữu kho 20 bộ bài huyền thoại từ GoatFormat.com (Goat Control, Chaos Turbo, Reasoning Gate, PACMAN, Empty Jar, Rescue Cat, Monarchs, Skill Drain, Gravekeeper\'s...). Mỗi trận đấu sẽ bốc ngẫu nhiên 1 bộ với AI tối đa Lv.10!'
                    : 'The Phantom Duelist wields 20 legendary GoatFormat.com decks (Goat Control, Chaos Turbo, Reasoning Gate, PACMAN, Empty Jar, Rescue Cat, Monarchs, Skill Drain, Gravekeeper\'s...). Each duel draws a random meta deck at max AI Lv.10!'}
                </div>
              </div>
            ) : (
            <>
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--gold-bright)', marginBottom: 6 }}>
                  {language === 'vi' ? `Bộ Chính (Main Deck: ${mainIds.length} lá)` : `Main Deck (${mainIds.length})`}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 7 }}>
                  {groupedDeck.main.map(({ card, count }, i) => (
                    <CardTile
                      key={card.id}
                      card={card}
                      allowForbidden={allowForbidden}
                      language={language}
                      deckQty={count}
                      hideTierBadge={true}
                      jitterIndex={i}
                      selected={previewCard?.id === card.id}
                      onClick={() => { audio.playSfx('click'); setPreviewCard(card); }}
                    />
                  ))}
                </div>
              </div>
              {groupedDeck.extra.length > 0 && (
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 800, color: '#cfa6ff', marginBottom: 6 }}>
                    {language === 'vi' ? `Dung Hợp (Fusion Deck: ${extraIds.length} lá)` : `Fusion Deck (${extraIds.length})`}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 7 }}>
                    {groupedDeck.extra.map(({ card, count }, i) => (
                      <CardTile
                        key={card.id}
                        card={card}
                        allowForbidden={allowForbidden}
                        language={language}
                        deckQty={count}
                        hideTierBadge={true}
                        jitterIndex={i + 40}
                        selected={previewCard?.id === card.id}
                        onClick={() => { audio.playSfx('click'); setPreviewCard(card); }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
            )
          ) : (
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--gold-bright)', marginBottom: 6 }}>
                {language === 'vi' ? 'Danh sách lá bài có thể nhận thưởng ngẫu nhiên khi thắng đối thủ này:' : 'Prize cards obtainable by defeating this opponent:'}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 7 }}>
                {dropCards.map((card, i) => (
                  <CardTile
                    key={card.id}
                    card={card}
                    allowForbidden={allowForbidden}
                    language={language}
                    jitterIndex={i}
                    selected={previewCard?.id === card.id}
                    onClick={() => { audio.playSfx('click'); setPreviewCard(card); }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Compact Floating Preview Tooltip on Tap */}
        {previewCard && attr && (
          <div
            className="stone-panel gold-frame"
            style={{
              position: 'absolute',
              bottom: 18,
              left: 18,
              right: 18,
              maxWidth: 540,
              padding: 10,
              background: 'rgba(14, 11, 8, 0.97)',
              display: 'flex',
              gap: 10,
              alignItems: 'flex-start',
              zIndex: 20,
              boxShadow: '0 8px 28px rgba(0,0,0,0.9)',
            }}
          >
            <img
              src={`goat://pics/${previewCard.id}.jpg`}
              alt={previewCard.name_en}
              style={{ width: 54, height: 78, borderRadius: 4, objectFit: 'cover', border: '1px solid var(--gold-mid)', flexShrink: 0 }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--gold-bright)' }}>{previewCard.name_en}</div>
                <button className="btn-stone" style={{ padding: '2px 7px', fontSize: 10 }} onClick={() => setPreviewCard(null)}>✕</button>
              </div>
              <div style={{ fontSize: 11, color: '#cfe2f5', marginTop: 2 }}>
                {getCardKindTag(previewCard, language)}
                {isMonsterCard(previewCard) ? ` • ★${previewCard.level} • ${previewCard.atk}/${previewCard.def}` : ''}
              </div>
              <div style={{ fontSize: 11, color: '#efe5d2', marginTop: 4, maxHeight: 74, overflowY: 'auto', lineHeight: 1.35 }}>
                {language === 'vi' ? previewCard.desc_vi : previewCard.desc_en}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
