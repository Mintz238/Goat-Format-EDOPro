import React, { useMemo, useState } from 'react';
import { CardEntry, CharacterDef, ColorTier, Language, MysteryDeckDef } from '../types';
import { CatalogIndex } from '../utils/deckRules';
import { normalizeRarity, RARITY_DESC } from '../utils/rarity';
import { COLOR_TIERS } from '../utils/rankSystem';
import { CardDetailPanel } from './CardDetailPanel';
import { CardTile } from './CardTile';
import { Portrait } from '../ui/icons';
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

  const vi = language === 'vi';
  const grid = (list: { card: CardEntry; count?: number }[], from = 0) => (
    <div className="foe-grid">
      {list.map(({ card, count }, i) => (
        <CardTile
          key={card.id}
          card={card}
          allowForbidden={allowForbidden}
          language={language}
          deckQty={count}
          hideTierBadge={count !== undefined}
          jitterIndex={i + from}
          selected={previewCard?.id === card.id}
          onClick={() => {
            audio.playSfx('click');
            setPreviewCard((old) => (old?.id === card.id ? null : card));
          }}
        />
      ))}
    </div>
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="stone-panel gold-frame u-modal ui-foe" onClick={(e) => e.stopPropagation()}>
        {/* left: who it is, or the card that was tapped */}
        <aside>
          {previewCard ? (
            <>
              <CardDetailPanel card={previewCard} language={language} allowForbidden={allowForbidden} />
              <button className="btn-stone" onClick={() => (audio.playSfx('click'), setPreviewCard(null))}>
                {vi ? 'Xem lại đối thủ' : 'Back to the opponent'}
              </button>
            </>
          ) : (
            <div className="foe-who">
              <Portrait id={character.id} />
              <div>
                <h2>{vi ? character.name_vi : character.name_en}</h2>
                <p>
                  {vi ? 'Hạng' : 'Rank'} {character.rank}
                </p>
                {character.is_mystery_boss ? (
                  <p className="tier" style={{ color: '#e5a8ff' }}>
                    {mysteryDeck ? (vi ? mysteryDeck.name_vi : mysteryDeck.name_en) : vi ? 'Một trong 20 bộ bài mạnh nhất' : 'One of the 20 strongest decks'}
                  </p>
                ) : (
                  <>
                    <p className="tier" style={{ color: tierStyle.accentText }}>
                      {vi ? tierStyle.name_vi : tierStyle.name_en}, {botLabel(botMode, tierStyle.difficulty, language)}
                    </p>
                    <p>{vi ? character.archetype_vi : character.archetype_en}</p>
                  </>
                )}
              </div>
            </div>
          )}
        </aside>

        <section>
          <header>
            <div className="foe-tabs" role="tablist">
              {(
                [
                  ['deck', vi ? 'Bộ bài' : 'Deck', hideMysteryDeck ? '?' : mainIds.length + extraIds.length],
                  ['drops', vi ? 'Bài thưởng' : 'Prizes', dropCards.length],
                ] as const
              ).map(([id, label, n]) => (
                <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'btn-gold' : 'btn-stone'} onClick={() => (audio.playSfx('click'), setTab(id))}>
                  {label} <small>{n}</small>
                </button>
              ))}
            </div>
            <button className="btn-danger" aria-label={vi ? 'Đóng' : 'Close'} onClick={onClose}>
              ✕
            </button>
          </header>

          <div className="scroll-pane foe-cards" key={tab}>
            {tab === 'drops' ? (
              <>
                <h3>{vi ? 'Thắng trận này, bạn có thể nhận một trong các lá sau' : 'Win this duel and one of these cards may be yours'}</h3>
                {grid(dropCards.map((card) => ({ card })))}
              </>
            ) : hideMysteryDeck ? (
              <div className="foe-secret">
                <b>?</b>
                <h3>{vi ? 'Bộ bài bí mật' : 'A secret deck'}</h3>
                <p>
                  {vi
                    ? 'Kẻ Vô Danh có 20 bộ bài nổi tiếng nhất của thể thức Goat, từ Goat Control, Chaos Turbo đến Empty Jar. Mỗi trận dùng ngẫu nhiên một bộ và chơi ở mức khó nhất.'
                    : 'The Phantom Duelist owns 20 of the best known decks of the Goat Format, from Goat Control and Chaos Turbo to Empty Jar. Every duel uses one of them at random, played at the hardest level.'}
                </p>
              </div>
            ) : (
              <>
                <h3>
                  {vi ? 'Bộ chính' : 'Main Deck'} <small>{mainIds.length}</small>
                </h3>
                {grid(groupedDeck.main)}
                {groupedDeck.extra.length > 0 && (
                  <>
                    <h3>
                      {vi ? 'Bộ Dung Hợp' : 'Fusion Deck'} <small>{extraIds.length}</small>
                    </h3>
                    {grid(groupedDeck.extra, 40)}
                  </>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
