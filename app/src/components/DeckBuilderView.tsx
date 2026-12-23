import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CardEntry, DeckCardRef, DeckData, ProfileData, Rarity } from '../types';
import { UI_TEXT } from '../i18n';
import {
  CatalogIndex,
  getCardLimit,
  getDeckAliasCount,
  getDeckVariantCount,
  getOwnedCountForArtId,
  isFusionCard,
  isMonsterCard,
  isSpellCard,
  isTrapCard,
  parseInvKey,
  validateDeck,
} from '../utils/deckRules';
import {
  getArtRarity,
  getAttrIconPath,
  getCardVisualBadge,
  getRaceIcon,
  getShimmerJitterVars,
  getSpellTrapIcon,
  RARITY_DESC,
  RARITY_META,
  STAT_ICONS,
} from '../utils/rarity';
import { countSelectedEffects } from '../utils/effectFilters';
import { CardTile } from './CardTile';
import { CardDetailPanel } from './CardDetailPanel';
import { EffectFilterModal } from './EffectFilterModal';
import { audio } from '../utils/audio';
import { useUi } from '../ui/context';
import { DeckMeter } from '../ui/DeckMeter';
import { handCard, TestHand } from '../ui/TestHand';
import { DeckFriend } from '../ui/DeckFriend';
import { missingPic } from '../utils/missingPic';

interface Props {
  profile: ProfileData;
  idx: CatalogIndex;
  cards: readonly CardEntry[];
  onUpdateProfile: (updater: (p: ProfileData) => ProfileData) => void;
}

interface OwnedEntry {
  card: CardEntry;
  artId: number;
  owned: number;
  rarity: Rarity;
}

interface GroupedDeckEntry {
  card: CardEntry;
  artId: number;
  count: number;
  lastIndex: number;
  ref: DeckCardRef;
}

interface DragState {
  artId: number;
  source: 'trunk' | 'main' | 'extra' | 'side';
  lastIndex?: number;
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  pointerType: string;
  pointerId: number;
  active: boolean;
}

type TrunkSortKey = 'rarity' | 'atk' | 'level' | 'name';

function groupZoneCards(list: DeckCardRef[], idx: CatalogIndex): GroupedDeckEntry[] {
  const map = new Map<number, GroupedDeckEntry>();
  const ordered: GroupedDeckEntry[] = [];
  list.forEach((ref, i) => {
    const card = idx.byAnyId.get(ref.id);
    if (!card) return;
    const existing = map.get(ref.id);
    if (existing) {
      existing.count++;
      existing.lastIndex = i;
    } else {
      const entry: GroupedDeckEntry = { card, artId: ref.id, count: 1, lastIndex: i, ref };
      map.set(ref.id, entry);
      ordered.push(entry);
    }
  });
  return ordered;
}

export const DeckBuilderView: React.FC<Props> = ({ profile, idx, cards, onUpdateProfile }) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
  const allowForbidden = profile.settings.allowForbidden;
  const themed = useUi() !== 'classic';

  const [editingDeckId, setEditingDeckId] = useState<string>(profile.activeDeckId);
  const deck = profile.decks.find((d) => d.id === editingDeckId) || profile.decks[0];

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'monster' | 'spell' | 'trap'>('all');
  const [tierFilter, setTierFilter] = useState<'all' | Rarity>('all');
  const [banFilter, setBanFilter] = useState<'all' | '0' | '1' | '2'>('all');
  const [sortBy, setSortBy] = useState<TrunkSortKey>('rarity');
  const [visibleLimit, setVisibleLimit] = useState(120);
  const [effectMask, setEffectMask] = useState(0);
  const [showEffectModal, setShowEffectModal] = useState(false);
  const [selectedRef, setSelectedRef] = useState<DeckCardRef | null>(null);
  const [selectedZone, setSelectedZone] = useState<'main' | 'extra' | 'side' | null>(null);
  const [activeDeckTab, setActiveDeckTab] = useState<'main' | 'extra' | 'side'>('main');
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [hoverDropZone, setHoverDropZone] = useState<string | null>(null);
  const suppressClickRef = useRef<boolean>(false);
  const dragRef = useRef<DragState | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchLockCleanupRef = useRef<(() => void) | null>(null);

  const validation = useMemo(
    () => validateDeck(deck, profile.inventory, allowForbidden, idx),
    [deck, profile.inventory, allowForbidden, idx]
  );

  const [testing, setTesting] = useState(false);
  const [asking, setAsking] = useState(false);
  const groupedMain = useMemo(() => groupZoneCards(deck.main, idx), [deck.main, idx]);
  const groupedExtra = useMemo(() => groupZoneCards(deck.extra, idx), [deck.extra, idx]);
  const groupedSide = useMemo(() => groupZoneCards(deck.side, idx), [deck.side, idx]);

  const ownedList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const byArt = new Map<number, number>();
    for (const [k, cnt] of Object.entries(profile.inventory)) {
      if (cnt <= 0) continue;
      const { cardId } = parseInvKey(k);
      byArt.set(cardId, Math.min(3, (byArt.get(cardId) || 0) + cnt));
    }

    const res: OwnedEntry[] = [];
    for (const [artId, cnt] of byArt.entries()) {
      const card = idx.byAnyId.get(artId);
      if (!card) continue;
      const rarity = getArtRarity(card, artId);
      if (tierFilter !== 'all' && rarity !== tierFilter) continue;
      if (typeFilter === 'monster' && !isMonsterCard(card)) continue;
      if (typeFilter === 'spell' && !isSpellCard(card)) continue;
      if (typeFilter === 'trap' && !isTrapCard(card)) continue;
      const lim = getCardLimit(card, allowForbidden);
      if (banFilter !== 'all' && String(lim) !== banFilter) continue;
      if (effectMask !== 0 && (((card.category || 0) & effectMask) !== effectMask)) continue;
      if (q) {
        const hit =
          card.name_en.toLowerCase().includes(q) ||
          card.desc_en.toLowerCase().includes(q) ||
          card.desc_vi.toLowerCase().includes(q);
        if (!hit) continue;
      }
      res.push({ card, artId, owned: cnt, rarity });
    }
    res.sort((a, b) => {
      if (sortBy === 'atk') {
        const am = isMonsterCard(a.card) ? a.card.atk : -99999;
        const bm = isMonsterCard(b.card) ? b.card.atk : -99999;
        return bm - am || a.card.name_en.localeCompare(b.card.name_en);
      }
      if (sortBy === 'level') {
        const al = isMonsterCard(a.card) ? a.card.level : -1;
        const bl = isMonsterCard(b.card) ? b.card.level : -1;
        return bl - al || b.card.atk - a.card.atk || a.card.name_en.localeCompare(b.card.name_en);
      }
      if (sortBy === 'name') {
        return a.card.name_en.localeCompare(b.card.name_en);
      }
      return (
        RARITY_DESC.indexOf(a.rarity) - RARITY_DESC.indexOf(b.rarity) ||
        a.card.name_en.localeCompare(b.card.name_en)
      );
    });
    return res;
  }, [profile.inventory, idx, search, typeFilter, tierFilter, banFilter, effectMask, sortBy, allowForbidden]);

  useEffect(() => {
    setVisibleLimit(120);
  }, [search, typeFilter, tierFilter, banFilter, effectMask, sortBy]);

  useEffect(() => {
    if (!selectedRef && ownedList.length > 0) {
      setSelectedRef({ id: ownedList[0].artId, finish: 'normal' });
    }
  }, [ownedList, selectedRef]);

  const effectCount = countSelectedEffects(effectMask);

  const mutateDeck = (fn: (d: DeckData) => DeckData) => {
    onUpdateProfile((p) => ({
      ...p,
      decks: p.decks.map((d) => (d.id === deck.id ? fn(d) : d)),
    }));
  };

  const canAddCopy = (artId: number, targetZone: 'main' | 'extra' | 'side'): boolean => {
    const card = idx.byAnyId.get(artId);
    if (!card) return false;
    const owned = getOwnedCountForArtId(artId, profile.inventory);
    const usedArt = getDeckVariantCount(deck, artId);
    if (usedArt >= owned) return false;
    const usedAlias = getDeckAliasCount(deck, card.rule_alias, idx);
    const lim = getCardLimit(card, allowForbidden);
    if (usedAlias >= lim) return false;
    if (targetZone === 'main' && (isFusionCard(card) || deck.main.length >= 60)) return false;
    if (targetZone === 'extra' && !isFusionCard(card)) return false;
    if (targetZone === 'side' && deck.side.length >= 15) return false;
    return true;
  };

  const addToDeck = (artId: number, toSide = false) => {
    const card = idx.byAnyId.get(artId);
    if (!card) return;
    const zone: 'main' | 'extra' | 'side' = toSide ? 'side' : isFusionCard(card) ? 'extra' : 'main';
    if (!canAddCopy(artId, zone)) {
      audio.playSfx('click');
      return;
    }
    audio.playSfx('card_flip');
    mutateDeck((d) => ({
      ...d,
      [zone]: [...d[zone], { id: artId, finish: 'normal' }],
    }));
  };

  const removeOneFromZone = (zone: 'main' | 'extra' | 'side', artId: number) => {
    audio.playSfx('click');
    mutateDeck((d) => {
      const list = d[zone];
      let removeIdx = -1;
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].id === artId) {
          removeIdx = i;
          break;
        }
      }
      if (removeIdx === -1) return d;
      return {
        ...d,
        [zone]: list.filter((_, i) => i !== removeIdx),
      };
    });
  };

  // Bulletproof Touch Tap + Long-Press (~300ms) Drag-and-Drop (mouse drags normally)
  const actionsRef = useRef({ addToDeck, removeOneFromZone });
  actionsRef.current = { addToDeck, removeOneFromZone };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const unlockTouchScroll = () => {
    if (touchLockCleanupRef.current) {
      touchLockCleanupRef.current();
      touchLockCleanupRef.current = null;
    }
  };

  const findDropZone = (x: number, y: number): string | null => {
    const els = document.elementsFromPoint(x, y);
    for (const el of els) {
      const dz = (el as HTMLElement).getAttribute?.('data-drop-zone');
      if (dz) return dz;
    }
    return null;
  };

  const startPointerCandidate = (
    e: React.PointerEvent<HTMLElement>,
    artId: number,
    source: 'trunk' | 'main' | 'extra' | 'side',
    lastIndex?: number
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    clearLongPressTimer();
    unlockTouchScroll();
    const initial: DragState = {
      artId,
      source,
      lastIndex,
      startX: e.clientX,
      startY: e.clientY,
      curX: e.clientX,
      curY: e.clientY,
      pointerType: e.pointerType,
      pointerId: e.pointerId,
      active: false,
    };
    dragRef.current = initial;
    setDragState(initial);

    if (e.pointerType !== 'mouse') {
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        const cur = dragRef.current;
        if (!cur) return;
        cur.active = true;
        suppressClickRef.current = true;
        setDragState({ ...cur });
        setHoverDropZone(findDropZone(cur.curX, cur.curY));
        try {
          navigator.vibrate?.(15);
        } catch {}
        const preventTouchMove = (ev: TouchEvent) => {
          if (ev.cancelable) ev.preventDefault();
        };
        window.addEventListener('touchmove', preventTouchMove, { passive: false });
        touchLockCleanupRef.current = () => {
          window.removeEventListener('touchmove', preventTouchMove);
        };
      }, 300);
    }
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur || e.pointerId !== cur.pointerId) return;
      cur.curX = e.clientX;
      cur.curY = e.clientY;
      const dist = Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY);
      if (!cur.active) {
        if (dist > 8) {
          if (cur.pointerType === 'mouse') {
            cur.active = true;
            suppressClickRef.current = true;
            setDragState({ ...cur });
            setHoverDropZone(findDropZone(e.clientX, e.clientY));
          } else {
            // Finger moved before 300ms hold -> let native vertical scroll take over cleanly
            clearLongPressTimer();
            dragRef.current = null;
            setDragState(null);
            setHoverDropZone(null);
          }
        }
      } else {
        setDragState({ ...cur });
        setHoverDropZone(findDropZone(e.clientX, e.clientY));
      }
    };

    const onEnd = (e: PointerEvent) => {
      clearLongPressTimer();
      unlockTouchScroll();
      const cur = dragRef.current;
      if (!cur || e.pointerId !== cur.pointerId) return;
      const wasActive = cur.active;
      dragRef.current = null;
      setDragState(null);
      setHoverDropZone(null);

      if (wasActive) {
        if (e.type === 'pointerup') {
          const dz = findDropZone(e.clientX, e.clientY);
          const { addToDeck: addFn, removeOneFromZone: remFn } = actionsRef.current;
          if (cur.source === 'trunk') {
            if (dz === 'main' || dz === 'extra') addFn(cur.artId, false);
            else if (dz === 'side') addFn(cur.artId, true);
          } else {
            if (!dz || dz === 'trunk') {
              remFn(cur.source, cur.artId);
            } else if (dz === 'side' && cur.source !== 'side') {
              remFn(cur.source, cur.artId);
              addFn(cur.artId, true);
            } else if ((dz === 'main' || dz === 'extra') && cur.source === 'side') {
              remFn('side', cur.artId);
              addFn(cur.artId, false);
            }
          }
        }
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      clearLongPressTimer();
      unlockTouchScroll();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, []);

  const createNewDeck = () => {
    audio.playSfx('click');
    setAsking(true);
  };
  const addDeck = (d: Pick<DeckData, 'name' | 'main' | 'extra'>) => {
    setAsking(false);
    const id = `deck_${Date.now()}`;
    const next: DeckData = { id, side: [], ...d };
    onUpdateProfile((p) => ({ ...p, decks: [...p.decks, next], activeDeckId: id }));
    setEditingDeckId(id);
  };

  const renameDeck = () => {
    const name = window.prompt(lang === 'vi' ? 'Tên mới:' : 'Rename deck:', deck.name);
    if (!name || !name.trim()) return;
    mutateDeck((d) => ({ ...d, name: name.trim() }));
  };

  const deleteDeck = () => {
    if (profile.decks.length <= 1) return;
    const remaining = profile.decks.filter((d) => d.id !== deck.id);
    onUpdateProfile((p) => ({
      ...p,
      decks: remaining,
      activeDeckId: p.activeDeckId === deck.id ? remaining[0].id : p.activeDeckId,
    }));
    setEditingDeckId(remaining[0].id);
  };

  const selectedCard = selectedRef ? idx.byAnyId.get(selectedRef.id) || null : null;

  const renderDeckZoneGrid = (
    zone: 'main' | 'extra' | 'side',
    groups: GroupedDeckEntry[]
  ) => (
    <div className="deck-zone-grid">
      {groups.map((grp, i) => {
        const lim = getCardLimit(grp.card, allowForbidden);
        const aliasUsed = getDeckAliasCount(deck, grp.card.rule_alias, idx);
        const atLimit = aliasUsed >= lim;
        return (
          <CardTile
            key={`${zone}_${grp.artId}`}
            card={grp.card}
            artId={grp.artId}
            allowForbidden={allowForbidden}
            language={lang}
            deckQty={grp.count}
            deckAtMax={atLimit}
            hideTierBadge={true}
            jitterIndex={i}
            selected={selectedZone === zone && selectedRef?.id === grp.artId}
            onPointerDown={(e) => startPointerCandidate(e, grp.artId, zone, grp.lastIndex)}
            onClick={() => {
              if (suppressClickRef.current) return;
              audio.playSfx('click');
              setSelectedRef(grp.ref);
              setSelectedZone(zone);
            }}
            onDoubleClick={() => removeOneFromZone(zone, grp.artId)}
            onRightClick={() => removeOneFromZone(zone, grp.artId)}
          />
        );
      })}
    </div>
  );

  return (
    <div className="deck-builder-outer">
      {/* Left: Full-Height Card Detail Panel */}
      <CardDetailPanel
        card={selectedCard}
        artId={selectedRef?.id}
        language={lang}
        allowForbidden={allowForbidden}
        compactVertical={!themed}
        actions={
          selectedCard && selectedRef && (
            <>
              <button
                className="btn-gold"
                style={{ flex: 1, fontSize: 10.5, padding: '5px 4px' }}
                disabled={!canAddCopy(selectedRef.id, isFusionCard(selectedCard) ? 'extra' : 'main')}
                onClick={() => addToDeck(selectedRef.id, false)}
              >
                {t.addMain}
              </button>
              <button
                className="btn-stone"
                style={{ flex: 1, fontSize: 10.5, padding: '5px 4px' }}
                disabled={!canAddCopy(selectedRef.id, 'side')}
                onClick={() => addToDeck(selectedRef.id, true)}
              >
                {t.addSide}
              </button>
              {selectedZone && (
                <button
                  className="btn-danger"
                  style={{ width: '100%', fontSize: 10.5, padding: '5px 6px' }}
                  onClick={() => {
                    removeOneFromZone(selectedZone, selectedRef.id);
                  }}
                >
                  ✕ {t.removeCard}
                </button>
              )}
            </>
          )
        }
      />

      {/* Right Column: Top Toolbar + 2-Column (Deck | Trunk) */}
      <div className="deck-builder-right-col">
        {/* Top Toolbar (Shifted right so CardDetailPanel extends to the top) */}
        <div className="stone-panel db-bar" style={{ padding: '4px 6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'nowrap', gap: 4, flexShrink: 0, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'nowrap', minWidth: 0, flex: 1, overflow: 'hidden' }}>
            <div className="gold-title" style={{ fontSize: 11, whiteSpace: 'nowrap', flexShrink: 0 }}>{t.deckBuilderTitle}</div>
            <select className="input-stone" style={{ fontSize: 10, padding: '3px 4px', flex: '1 1 65px', minWidth: 52, maxWidth: 122 }} value={deck.id} onChange={(e) => setEditingDeckId(e.target.value)}>
              {profile.decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} {d.id === profile.activeDeckId ? `(${t.activeTag})` : ''}
                </option>
              ))}
            </select>
            <button className="btn-stone" data-friend="new" style={{ padding: '3px 5px', fontSize: 9.5, whiteSpace: 'nowrap', flexShrink: 0 }} onClick={createNewDeck}>{t.newDeck}</button>
            <button className="btn-stone" style={{ padding: '3px 5px', fontSize: 9.5, whiteSpace: 'nowrap', flexShrink: 0 }} onClick={renameDeck}>{t.renameDeck}</button>
            {themed && (
              <button className="btn-stone" data-hand="open" style={{ whiteSpace: 'nowrap', flexShrink: 0 }} disabled={deck.main.length < 6} onClick={() => setTesting(true)}>
                {lang === 'vi' ? 'Thử tay' : 'Test hand'}
              </button>
            )}
            {profile.activeDeckId !== deck.id && (
              <button
                className="btn-gold"
                style={{ padding: '3px 5px', fontSize: 9.5, whiteSpace: 'nowrap', flexShrink: 0 }}
                onClick={() => {
                  audio.playSfx('confirm');
                  onUpdateProfile((p) => ({ ...p, activeDeckId: deck.id }));
                }}
              >
                {t.setActive}
              </button>
            )}
            {profile.decks.length > 1 && (
              <button className="btn-danger" style={{ padding: '3px 5px', fontSize: 9.5, whiteSpace: 'nowrap', flexShrink: 0 }} onClick={deleteDeck}>
                {t.deleteDeck}
              </button>
            )}
          </div>

          <span className={`pill ${validation.valid ? 'pill-green' : 'pill-red'}`} style={{ fontSize: 9.5, padding: '2px 5px', flexShrink: 0, whiteSpace: 'nowrap' }}>
            {validation.valid ? `✓ ${t.deckValid}` : `✕ ${t.deckInvalid} (${validation.errors.length})`}
          </span>
        </div>

        {/* 2-Column Workspace: Enlarged 3-Tab Deck -> Owned Trunk */}
        <div className="deck-builder-grid">

        {/* Center: 3-Tab Deck Workspace (Main / Fusion / Side) */}
        <div
          data-drop-zone={activeDeckTab}
          className="stone-panel db-deck"
          style={{
            padding: 6,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            minWidth: 0,
            overflow: 'hidden',
            outline: dragState?.active && hoverDropZone === activeDeckTab ? '2px dashed #f5d16c' : undefined,
          }}
        >
          {/* 3 Top Tabs: Main / Fusion / Side */}
          <div className="db-tabs" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4, flexShrink: 0 }}>
            <button
              data-drop-zone="main"
              className={activeDeckTab === 'main' ? 'btn-gold' : 'btn-stone'}
              style={{
                padding: '5px 2px',
                minHeight: 34,
                minWidth: 0,
                fontSize: 10.5,
                fontWeight: 800,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                outline: dragState?.active && hoverDropZone === 'main' ? '2px dashed #f5d16c' : undefined,
              }}
              onClick={() => {
                audio.playSfx('click');
                setActiveDeckTab('main');
              }}
            >
              Main ({deck.main.length})
            </button>
            <button
              data-drop-zone="extra"
              className={activeDeckTab === 'extra' ? 'btn-gold' : 'btn-stone'}
              style={{
                padding: '5px 2px',
                minHeight: 34,
                minWidth: 0,
                fontSize: 10.5,
                fontWeight: 800,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                borderColor: activeDeckTab === 'extra' ? '#e0b8ff' : '#5e3d82',
                color: activeDeckTab === 'extra' ? '#160f04' : '#d8b4ff',
                background: activeDeckTab === 'extra' ? 'linear-gradient(180deg, #cfa2ff 0%, #8e52d4 100%)' : undefined,
                outline: dragState?.active && hoverDropZone === 'extra' ? '2px dashed #cfa6ff' : undefined,
              }}
              onClick={() => {
                audio.playSfx('click');
                setActiveDeckTab('extra');
              }}
            >
              Fusion ({deck.extra.length})
            </button>
            <button
              data-drop-zone="side"
              className={activeDeckTab === 'side' ? 'btn-gold' : 'btn-stone'}
              style={{
                padding: '5px 2px',
                minHeight: 34,
                minWidth: 0,
                fontSize: 10.5,
                fontWeight: 800,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                borderColor: activeDeckTab === 'side' ? '#b3e6ff' : '#2d668f',
                color: activeDeckTab === 'side' ? '#0b1824' : '#9ee0ff',
                background: activeDeckTab === 'side' ? 'linear-gradient(180deg, #8cd8ff 0%, #3d98d4 100%)' : undefined,
                outline: dragState?.active && hoverDropZone === 'side' ? '2px dashed #7fd0ff' : undefined,
              }}
              onClick={() => {
                audio.playSfx('click');
                setActiveDeckTab('side');
              }}
            >
              Side ({deck.side.length})
            </button>
          </div>

          {themed && activeDeckTab === 'main' && <DeckMeter lang={lang} cards={groupedMain} />}

          {/* Active Zone Full-Height Grid */}
          <div className="scroll-pane" data-drop-zone={activeDeckTab} style={{ flex: 1, minHeight: 0, paddingRight: 2 }}>
            {activeDeckTab === 'main' && renderDeckZoneGrid('main', groupedMain)}
            {activeDeckTab === 'extra' && renderDeckZoneGrid('extra', groupedExtra)}
            {activeDeckTab === 'side' && renderDeckZoneGrid('side', groupedSide)}
          </div>

          {!themed && deck.main.length > 5 && (
            <button className="btn-stone th-open" data-hand="open" onClick={() => setTesting(true)}>
              {lang === 'vi' ? '🖐 Thử tay' : '🖐 Test hand'}
            </button>
          )}
          {asking && (
            <DeckFriend
              lang={lang}
              idx={idx}
              cards={cards}
              inventory={profile.inventory}
              allowForbidden={allowForbidden}
              decks={profile.decks.length}
              onDone={addDeck}
              onClose={() => setAsking(false)}
            />
          )}
          {testing && <TestHand lang={lang} deck={groupedMain.flatMap((g) => Array.from({ length: g.count }, () => handCard(g.card, lang, g.artId)))} onClose={() => setTesting(false)} />}
          <div className="deck-hint-line" style={{ flexShrink: 0 }}>
            {lang === 'vi'
              ? 'Chạm lá bài xem chi tiết • Bấm + hoặc chạm đúp để thêm/gỡ • Nhấn giữ kéo thả.'
              : 'Tap to inspect • + or double-tap to add/remove • Long-press to drag.'}
          </div>
        </div>

        {/* Right: Owned Card Trunk */}
        <div
          data-drop-zone="trunk"
          className="stone-panel db-trunk"
          style={{
            padding: 6,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            overflow: 'hidden',
            minWidth: 0,
            outline:
              dragState?.active && dragState.source !== 'trunk' && hoverDropZone === 'trunk'
                ? '2px dashed #ff6b6b'
                : undefined,
          }}
        >
          {/* Compact Row 1: Search (with count) + Effect Filter */}
          <div className="db-find" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input
              className="input-stone"
              style={{ flex: 1, fontSize: 11, padding: '4px 7px', minWidth: 0 }}
              placeholder={lang === 'vi' ? `Kho (${ownedList.length}) — Tìm tên/effect...` : `Trunk (${ownedList.length}) — Search...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              className={effectCount > 0 ? 'btn-gold' : 'btn-stone'}
              title={t.effectFilterBtn}
              style={{ fontSize: 10, padding: '4px 7px', whiteSpace: 'nowrap', flexShrink: 0 }}
              onClick={() => {
                audio.playSfx('click');
                setShowEffectModal(true);
              }}
            >
              {themed ? '' : '⚙ '}{lang === 'vi' ? 'Lọc' : 'Fx'}{effectCount > 0 ? ` (${effectCount})` : ''}
            </button>
          </div>

          {/* Compact Row 2: Single 4-column filter bar */}
          <div className="db-filters" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr)) minmax(0, 1.5fr)', gap: 3 }}>
            <select className="input-stone" style={{ fontSize: 10, padding: '3px 2px', minWidth: 0 }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as 'all')}>
              <option value="all">{t.allTypes}</option>
              <option value="monster">{t.monsters}</option>
              <option value="spell">{t.spells}</option>
              <option value="trap">{t.traps}</option>
            </select>
            <select className="input-stone" style={{ fontSize: 10, padding: '3px 2px', minWidth: 0 }} value={tierFilter} onChange={(e) => setTierFilter(e.target.value as 'all')}>
              <option value="all">{lang === 'vi' ? 'Bậc' : 'Tier'}</option>
              {RARITY_DESC.map((tier) => (
                <option key={tier} value={tier}>{tier}</option>
              ))}
            </select>
            <select className="input-stone" style={{ fontSize: 10, padding: '3px 2px', minWidth: 0 }} value={banFilter} onChange={(e) => setBanFilter(e.target.value as 'all')}>
              <option value="all">Ban</option>
              <option value="0">{t.forbidden}</option>
              <option value="1">{t.limited}</option>
              <option value="2">{t.semiLimited}</option>
            </select>
            <select className="input-stone" style={{ fontSize: 10, padding: '3px 2px', minWidth: 0 }} value={sortBy} onChange={(e) => setSortBy(e.target.value as TrunkSortKey)}>
              <option value="rarity">{lang === 'vi' ? 'Xếp: Hạng' : 'Sort: Tier'}</option>
              <option value="atk">{lang === 'vi' ? 'ATK ↓' : 'ATK ↓'}</option>
              <option value="level">{lang === 'vi' ? 'Sao ★ ↓' : 'Lv ★ ↓'}</option>
              <option value="name">{lang === 'vi' ? 'Tên A-Z' : 'A-Z'}</option>
            </select>
          </div>

          <div className="scroll-pane">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {ownedList.slice(0, visibleLimit).map((entry, i) => {
                const used = getDeckVariantCount(deck, entry.artId);
                const avail = Math.max(0, entry.owned - used);
                const lim = getCardLimit(entry.card, allowForbidden);
                const attr = getCardVisualBadge(entry.card);
                const attrIcon = getAttrIconPath(entry.card);
                const raceIcon = getRaceIcon(entry.card, lang);
                const stIcon = getSpellTrapIcon(entry.card, lang);
                const tierMeta = RARITY_META[entry.rarity];
                const isAlt = entry.artId !== entry.card.id;
                const isSelected = selectedRef?.id === entry.artId && !selectedZone;
                const isDragging = dragState?.active && dragState.source === 'trunk' && dragState.artId === entry.artId;
                const isMon = isMonsterCard(entry.card);
                const addTarget: 'extra' | 'main' = isFusionCard(entry.card) ? 'extra' : 'main';
                const canAddMain = canAddCopy(entry.artId, addTarget);

                return (
                  <div
                    key={entry.artId}
                    className={`trunk-card-row${isSelected ? ' selected' : ''}${isDragging ? ' dragging' : ''}`}
                    style={{ opacity: avail === 0 ? 0.48 : 1 }}
                    onPointerDown={(e) => {
                      if (avail <= 0) return;
                      startPointerCandidate(e, entry.artId, 'trunk');
                    }}
                    onClick={() => {
                      if (suppressClickRef.current) return;
                      audio.playSfx('click');
                      setSelectedRef({ id: entry.artId, finish: 'normal' });
                      setSelectedZone(null);
                    }}
                    onDoubleClick={() => addToDeck(entry.artId, false)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      addToDeck(entry.artId, false);
                    }}
                  >
                    {/* Left Card Thumbnail */}
                    <div
                      className={`trunk-row-thumb tier-${entry.rarity}`}
                      style={getShimmerJitterVars(entry.artId, i)}
                    >
                      <img src={`goat://pics/${entry.artId}.jpg`} loading="lazy" alt="" draggable={false} onError={missingPic} />
                      {isAlt && <div className="badge-alt" style={{ fontSize: 7, padding: '0 3px', bottom: 2, left: 2 }}>ALT</div>}
                    </div>

                    {/* Center 3-Line Quick Stats */}
                    <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {/* Line 1: Card Name + Banlist Orb + Available Count */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                        {lim < 3 && (
                          <span
                            className={`ban-orb ban-${lim}`}
                            style={{ position: 'static', width: 14, height: 14, fontSize: 8.5, flexShrink: 0 }}
                          >
                            {lim === 0 ? '' : lim}
                          </span>
                        )}
                        <span
                          style={{
                            flex: 1,
                            minWidth: 0,
                            fontFamily: 'var(--font-ui)',
                            fontWeight: 800,
                            fontSize: 13.5,
                            lineHeight: 1.15,
                            color: '#f7ebd2',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {entry.card.name_en}
                        </span>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 12.5,
                            fontWeight: 800,
                            color: avail > 0 ? 'var(--gold-bright)' : '#8d8270',
                            flexShrink: 0,
                          }}
                        >
                          x{avail}
                        </span>
                      </div>

                      {/* Line 2: Official Icons (Attribute / Monster Race + Level Star / Spell-Trap Property) */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <img className="ygo-icon" src={attrIcon} alt={attr.label} title={attr.label} width={18} height={18} />
                        {isMon ? (
                          <>
                            {raceIcon && (
                              <img className="ygo-icon" src={raceIcon.src} alt={raceIcon.title} title={raceIcon.title} width={18} height={18} />
                            )}
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 800, color: '#ffd966' }}>
                              <img className="ygo-icon" src={STAT_ICONS.level} alt="LV" width={16} height={16} />
                              {entry.card.level}
                            </span>
                          </>
                        ) : (
                          stIcon && (
                            <img className="ygo-icon" src={stIcon.src} alt={stIcon.title} title={stIcon.title} width={16} height={16} />
                          )
                        )}
                      </div>

                      {/* Line 3: Tier Pill + Official ATK / DEF Icons */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 9.5,
                            fontWeight: 900,
                            padding: '0 4px',
                            borderRadius: 3,
                            color: tierMeta.color,
                            background: tierMeta.bg,
                            border: `1px solid ${tierMeta.border}`,
                            lineHeight: 1.35,
                            flexShrink: 0,
                          }}
                        >
                          {entry.rarity}
                        </span>
                        {isMon && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, color: '#ffe08a', minWidth: 0 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                              <img className="ygo-icon" src={STAT_ICONS.atk} alt="ATK" width={12} height={12} />
                              {entry.card.atk < 0 ? '?' : entry.card.atk}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                              <img className="ygo-icon" src={STAT_ICONS.def} alt="DEF" width={12} height={12} />
                              {entry.card.def < 0 ? '?' : entry.card.def}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: Quick + Button */}
                    <button
                      type="button"
                      className="btn-gold trunk-add-btn"
                      disabled={!canAddMain}
                      title={t.addMain}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        addToDeck(entry.artId, false);
                      }}
                    >
                      +
                    </button>
                  </div>
                );
              })}

              {ownedList.length > visibleLimit && (
                <button
                  type="button"
                  className="btn-stone"
                  style={{ width: '100%', padding: '7px 10px', fontSize: 11, marginTop: 2 }}
                  onClick={() => setVisibleLimit((v) => v + 120)}
                >
                  {lang === 'vi'
                    ? `Hiển thị thêm (${Math.min(120, ownedList.length - visibleLimit)} / còn ${ownedList.length - visibleLimit})`
                    : `Show More (${Math.min(120, ownedList.length - visibleLimit)} / ${ownedList.length - visibleLimit} left)`}
                </button>
              )}
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* Floating Ghost Preview during Pointer Drag */}
      {dragState?.active && (
        <div
          style={{
            position: 'fixed',
            left: dragState.curX - 24,
            top: dragState.curY - 34,
            width: 48,
            height: 70,
            pointerEvents: 'none',
            zIndex: 999,
            borderRadius: 4,
            overflow: 'hidden',
            boxShadow: '0 8px 22px rgba(0,0,0,0.9)',
            border: '2px solid #f5d16c',
            opacity: 0.92,
          }}
        >
          <img
            src={`goat://pics/${dragState.artId}.jpg`}
            alt=""
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </div>
      )}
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
