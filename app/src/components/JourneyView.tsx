import React, { useEffect, useMemo, useState } from 'react';
import { CardEntry, CharacterDef, Language, ProfileData, Rarity } from '../types';
import { CatalogIndex } from '../utils/deckRules';
import { audio } from '../utils/audio';
import { CardDetailPanel } from './CardDetailPanel';
import type { JourneyData, JourneyRun, MapNode, NodeKind, RunCard, Tier } from '../journey/types';
import { cardView, groupDeck, variantKey } from '../journey/cards';
import type { UpgradeOption } from '../journey/cards';
import * as R from '../journey/run';
import { bundleCards } from '../journey/rewards';
import { enemyDef } from '../journey/enemies';
import { newSeed } from '../journey/rng';

// ---------------------------------------------------------------- text

const TX = {
  vi: {
    title: 'HÀNH TRÌNH',
    intro:
      'Chế độ roguelike: bắt đầu với bộ bài 25 lá riêng, đi qua bản đồ nhiều nhánh, thắng trận để nhận lá bài cường hóa. Thua một trận là mất cả hành trình. LP mang qua các trận.',
    start: 'Bắt đầu hành trình',
    records: 'Kỷ lục',
    runs: 'Số lần đi',
    wins: 'Chiến thắng',
    bestFloor: 'Tầng cao nhất',
    mostFights: 'Nhiều trận thắng nhất',
    bestWinLp: 'LP cao nhất khi thắng',
    floor: 'Tầng',
    gold: 'Vàng',
    deck: 'Bộ bài',
    giveUp: 'Bỏ cuộc',
    giveUpConfirm: 'Bỏ hành trình này? Hành trình sẽ tính là thua.',
    yes: 'Đồng ý',
    no: 'Hủy',
    chooseNode: 'Chọn điểm đến tiếp theo',
    kinds: {
      fight: 'Trận thường',
      elite: 'Tinh anh',
      boss: 'Trùm',
      rest: 'Nghỉ',
      shop: 'Cửa hàng',
      event: 'Sự kiện',
      fusion_shop: 'Shop Fusion/Nghi thức',
    } as Record<NodeKind, string>,
    enemyLp: 'LP đối thủ',
    yourLp: 'LP của bạn',
    moddedCards: 'Lá cường hóa của đối thủ',
    enterDuel: '⚔ Vào trận',
    duelWarn: 'Thoát giữa trận = thua trận và mất cả hành trình.',
    rewardTitle: 'Chọn 1 lá cường hóa',
    takeCard: 'Lấy lá này',
    copies: (n: number) => `+${n} bản`,
    restTitle: 'Lửa trại',
    restHeal: (n: number) => `Hồi ${n} LP`,
    restUpgrade: 'Nâng cấp 1 lá',
    shopTitle: 'Cửa hàng',
    buy: 'Mua',
    sold: 'Đã bán',
    services: 'Dịch vụ',
    removeCard: 'Loại 1 lá',
    healLp: (n: number) => `Hồi ${n} LP`,
    upgradeCard: 'Nâng cấp 1 lá',
    leave: 'Rời đi',
    fusionTitle: 'Shop Fusion / Nghi thức',
    bundleFusion: 'Gói Fusion',
    bundleRitual: 'Gói Nghi thức',
    eventContinue: 'Tiếp tục',
    blocked: { lp: 'Không đủ LP', gold: 'Không đủ vàng', deck: 'Bộ bài quá ít lá', upgrade: 'Không có lá nâng cấp được' } as Record<string, string>,
    coinWin: 'Đồng xu ngửa: bạn thắng!',
    coinLose: 'Đồng xu sấp: bạn thua.',
    added: 'Nhận',
    removed: 'Loại bỏ',
    upgraded: 'Nâng cấp',
    pickCards: (n: number, what: string) => `Chọn ${n} lá để ${what}`,
    pickVerb: { duplicate: 'nhân bản', remove: 'loại bỏ', upgrade: 'nâng cấp' } as Record<string, string>,
    confirm: 'Xác nhận',
    cancel: 'Hủy',
    chooseUpgrade: 'Chọn cách nâng cấp',
    upStep: 'Tăng bậc',
    upNew: 'Thêm mod mới',
    noUpgrade: 'Lá này không nâng cấp được nữa.',
    wonTitle: 'HÀNH TRÌNH HOÀN THÀNH',
    lostTitle: 'HÀNH TRÌNH KẾT THÚC',
    finish: 'Về trang Hành Trình',
    statFloor: 'Tầng đạt được',
    statFights: 'Trận thắng',
    statTurns: 'Tổng số lượt',
    statDealt: 'Sát thương gây ra',
    statTaken: 'Sát thương nhận',
    statGold: 'Vàng kiếm được',
    statCards: 'Lá nhận thêm',
    statUpgrades: 'Lần nâng cấp',
    deckTitle: 'Bộ bài hành trình',
    close: 'Đóng',
    main: 'Bộ chính',
    extra: 'Bộ phụ',
    noMods: 'Chưa cường hóa',
  },
  en: {
    title: 'JOURNEY',
    intro:
      'Roguelike mode: start with your own 25-card deck, travel a branching map and win duels to earn enhanced cards. Lose one duel and the whole journey ends. LP carries over between duels.',
    start: 'Start a journey',
    records: 'Records',
    runs: 'Runs',
    wins: 'Wins',
    bestFloor: 'Highest floor',
    mostFights: 'Most duels won',
    bestWinLp: 'Best LP on a win',
    floor: 'Floor',
    gold: 'Gold',
    deck: 'Deck',
    giveUp: 'Give up',
    giveUpConfirm: 'Give up this journey? It will count as a loss.',
    yes: 'Yes',
    no: 'Cancel',
    chooseNode: 'Choose where to go next',
    kinds: {
      fight: 'Duel',
      elite: 'Elite',
      boss: 'Boss',
      rest: 'Rest',
      shop: 'Shop',
      event: 'Event',
      fusion_shop: 'Fusion/Ritual Shop',
    } as Record<NodeKind, string>,
    enemyLp: 'Opponent LP',
    yourLp: 'Your LP',
    moddedCards: "Opponent's enhanced cards",
    enterDuel: '⚔ Duel',
    duelWarn: 'Leaving mid-duel loses the duel and the whole journey.',
    rewardTitle: 'Choose 1 enhanced card',
    takeCard: 'Take this card',
    copies: (n: number) => `+${n} copies`,
    restTitle: 'Campfire',
    restHeal: (n: number) => `Gain ${n} LP`,
    restUpgrade: 'Upgrade a card',
    shopTitle: 'Shop',
    buy: 'Buy',
    sold: 'Sold',
    services: 'Services',
    removeCard: 'Remove a card',
    healLp: (n: number) => `Gain ${n} LP`,
    upgradeCard: 'Upgrade a card',
    leave: 'Leave',
    fusionTitle: 'Fusion / Ritual Shop',
    bundleFusion: 'Fusion bundle',
    bundleRitual: 'Ritual bundle',
    eventContinue: 'Continue',
    blocked: { lp: 'Not enough LP', gold: 'Not enough gold', deck: 'Deck too small', upgrade: 'No card can be upgraded' } as Record<string, string>,
    coinWin: 'Heads: you win!',
    coinLose: 'Tails: you lose.',
    added: 'Gained',
    removed: 'Removed',
    upgraded: 'Upgraded',
    pickCards: (n: number, what: string) => `Choose ${n} card(s) to ${what}`,
    pickVerb: { duplicate: 'copy', remove: 'remove', upgrade: 'upgrade' } as Record<string, string>,
    confirm: 'Confirm',
    cancel: 'Cancel',
    chooseUpgrade: 'Choose an upgrade',
    upStep: 'Level up',
    upNew: 'New mod',
    noUpgrade: 'This card cannot be upgraded any further.',
    wonTitle: 'JOURNEY COMPLETE',
    lostTitle: 'JOURNEY OVER',
    finish: 'Back to Journey',
    statFloor: 'Floor reached',
    statFights: 'Duels won',
    statTurns: 'Total turns',
    statDealt: 'Damage dealt',
    statTaken: 'Damage taken',
    statGold: 'Gold earned',
    statCards: 'Cards gained',
    statUpgrades: 'Upgrades',
    deckTitle: 'Journey deck',
    close: 'Close',
    main: 'Main Deck',
    extra: 'Extra Deck',
    noMods: 'Not enhanced',
  },
};

type Text = typeof TX.vi;

const NODE_ICON: Record<NodeKind, string> = {
  fight: '⚔',
  elite: '💀',
  boss: '👑',
  rest: '🔥',
  shop: '💰',
  event: '❓',
  fusion_shop: '🌀',
};

const TIER_COLOR: Record<Tier, string> = { C: '#b9c4cf', B: '#6fc3ff', A: '#d58cff', S: '#ffcf4a' };

// ---------------------------------------------------------------- helpers

/** Catalog entry with the run card's stats and MODIFY lines, for CardDetailPanel. */
function moddedEntry(data: JourneyData, idx: CatalogIndex, card: RunCard): CardEntry | null {
  const entry = idx.byId.get(card.base);
  if (!entry) return null;
  // no banlist in Journey: never show a limit badge
  const free = { ...entry, limit_strict: 3, limit_traditional: 3 };
  if (card.mods.length === 0) return free;
  const vi = cardView(data, card, 'vi');
  const en = cardView(data, card, 'en');
  return {
    ...free,
    atk: vi.atk,
    def: vi.def,
    level: vi.level,
    desc_vi: `${entry.desc_vi}\n\n${vi.lines.join('\n')}`,
    desc_en: `${entry.desc_en}\n\n${en.lines.join('\n')}`,
  };
}

function cardName(idx: CatalogIndex, id: number, lang: Language): string {
  const e = idx.byId.get(id);
  return e ? (lang === 'vi' ? e.name_vi : e.name_en) : String(id);
}

const TierBadge: React.FC<{ tier: Tier }> = ({ tier }) => (
  <span
    style={{
      fontSize: 9.5,
      fontWeight: 900,
      padding: '0 5px',
      borderRadius: 3,
      border: `1px solid ${TIER_COLOR[tier]}`,
      color: TIER_COLOR[tier],
      background: 'rgba(0,0,0,0.45)',
    }}
  >
    {tier}
  </span>
);

/** A card picture with copy count and tier. */
const RunCardTile: React.FC<{
  data: JourneyData;
  card: RunCard;
  size?: number;
  count?: number;
  selected?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
}> = ({ data, card, size = 64, count, selected, dimmed, onClick }) => {
  const tier = card.mods.length ? cardView(data, card, 'en').tier : null;
  return (
    <div
      onClick={onClick}
      style={{
        position: 'relative',
        width: size,
        height: size,
        borderRadius: 5,
        overflow: 'hidden',
        cursor: onClick ? 'pointer' : 'default',
        border: `2px solid ${selected ? '#4ea5ff' : tier ? TIER_COLOR[tier] : '#4a3a24'}`,
        boxShadow: tier ? `0 0 8px ${TIER_COLOR[tier]}66` : undefined,
        opacity: dimmed ? 0.35 : 1,
        flexShrink: 0,
        background: '#0c0907',
      }}
    >
      <img src={`goat://pics/${card.base}.jpg`} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      {tier && (
        <div style={{ position: 'absolute', top: 2, left: 2 }}>
          <TierBadge tier={tier} />
        </div>
      )}
      {count !== undefined && count > 1 && (
        <div
          style={{
            position: 'absolute',
            right: 2,
            bottom: 2,
            fontSize: 10,
            fontWeight: 900,
            padding: '0 4px',
            borderRadius: 3,
            background: 'rgba(0,0,0,0.75)',
            color: '#ffe9b0',
          }}
        >
          x{count}
        </div>
      )}
    </div>
  );
};

/** Name + MODIFY lines under a card. */
const CardCaption: React.FC<{ data: JourneyData; idx: CatalogIndex; card: RunCard; lang: Language }> = ({ data, idx, card, lang }) => {
  const v = cardView(data, card, lang);
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: '#ffe9b0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {cardName(idx, card.base, lang)}
      </div>
      {v.lines.map((l, i) => (
        <div key={i} style={{ fontSize: 10.5, color: '#bfe6c8', lineHeight: 1.3 }}>
          {l}
        </div>
      ))}
    </div>
  );
};

/** Short form for small tiles: name and tier of each mod. */
const ModNames: React.FC<{ data: JourneyData; idx: CatalogIndex; card: RunCard; lang: Language }> = ({ data, idx, card, lang }) => (
  <div style={{ width: '100%', minWidth: 0, textAlign: 'center' }}>
    <div style={{ fontSize: 10, fontWeight: 800, color: '#ffe9b0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
      {cardName(idx, card.base, lang)}
    </div>
    {card.mods.map((m, i) => {
      const mod = data.mods.get(m.id)!;
      return (
        <div key={i} style={{ fontSize: 9.5, color: '#bfe6c8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {lang === 'vi' ? mod.name_vi : mod.name_en} {mod.levels[m.lv].v}
        </div>
      );
    })}
  </div>
);

// ---------------------------------------------------------------- deck picker / upgrade chooser

interface PickRequest {
  count: number;
  title: string;
  onConfirm: (indices: number[]) => void;
}

const DeckGrid: React.FC<{
  data: JourneyData;
  idx: CatalogIndex;
  deck: RunCard[];
  t: Text;
  selected: number[];
  footer?: React.ReactNode;
  onTap: (group: { card: RunCard; indices: number[] }) => void;
}> = ({ data, idx, deck, t, selected, footer, onTap }) => {
  const groups = groupDeck(deck);
  const isExtra = (id: number) => {
    const e = idx.byId.get(id);
    return !!e && (e.type & 0x1) !== 0 && (e.type & 0x40) !== 0;
  };
  const section = (label: string, list: typeof groups) =>
    list.length > 0 && (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ fontSize: 11, color: '#d8c2a8', fontWeight: 700 }}>
          {label} ({list.reduce((a, g) => a + g.count, 0)})
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {list.map((g) => {
            const sel = g.indices.filter((i) => selected.includes(i)).length;
            return (
              <div key={variantKey(g.card)} style={{ position: 'relative' }}>
                <RunCardTile data={data} card={g.card} count={g.count} size={48} selected={sel > 0} onClick={() => onTap(g)} />
                {sel > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      left: 2,
                      bottom: 2,
                      fontSize: 10,
                      fontWeight: 900,
                      padding: '0 4px',
                      borderRadius: 3,
                      background: '#4ea5ff',
                      color: '#06121f',
                    }}
                  >
                    ✓{sel > 1 ? sel : ''}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {section(t.main, groups.filter((g) => !isExtra(g.card.base)))}
      {section(t.extra, groups.filter((g) => isExtra(g.card.base)))}
      {footer}
    </div>
  );
};

const Modal: React.FC<{ title: string; children: React.ReactNode; footer?: React.ReactNode; width?: number }> = ({ title, children, footer, width = 760 }) => (
  <div className="modal-backdrop" style={{ zIndex: 60 }}>
    <div
      className="stone-panel gold-frame"
      style={{ width: `min(96%, ${width}px)`, maxHeight: '92%', display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 14px' }}
    >
      <div className="gold-title" style={{ fontSize: 14 }}>
        {title}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>{children}</div>
      {footer && <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexShrink: 0 }}>{footer}</div>}
    </div>
  </div>
);

// ---------------------------------------------------------------- map

const MapBoard: React.FC<{ run: JourneyRun; t: Text; onEnter: (id: string) => void }> = ({ run, t, onEnter }) => {
  const floors = run.map.length;
  const pos = (n: MapNode) => {
    const count = run.map[n.floor - 1].length;
    return { x: ((n.floor - 0.5) / floors) * 100, y: ((n.index + 0.5) / count) * 100 };
  };
  const avail = new Set(R.availableNodes(run).map((n) => n.id));
  const visited = new Set(run.path);
  const links: { a: MapNode; b: MapNode; on: boolean }[] = [];
  for (const nodes of run.map)
    for (const n of nodes)
      for (const id of n.next) {
        const b = run.map[n.floor]?.find((x) => x.id === id);
        if (b) links.push({ a: n, b, on: visited.has(n.id) && visited.has(b.id) });
      }
  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0, margin: '6px 10px' }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        {links.map(({ a, b, on }, i) => {
          const p = pos(a);
          const q = pos(b);
          const next = run.at === a.id && avail.has(b.id);
          return (
            <line
              key={i}
              x1={p.x}
              y1={p.y}
              x2={q.x}
              y2={q.y}
              stroke={on ? '#ffd86b' : next ? '#9ed6ff' : '#5b4628'}
              strokeWidth={on || next ? 2.5 : 1.5}
              strokeDasharray={on ? undefined : '4 3'}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
      {run.map.flat().map((n) => {
        const p = pos(n);
        const can = avail.has(n.id);
        const done = visited.has(n.id);
        const here = run.at === n.id;
        const big = n.kind === 'boss';
        const size = big ? 50 : 38;
        return (
          <button
            key={n.id}
            data-node={n.id}
            disabled={!can}
            onClick={() => {
              audio.playSfx('click');
              onEnter(n.id);
            }}
            title={t.kinds[n.kind]}
            style={{
              position: 'absolute',
              left: `calc(${p.x}% - ${size / 2}px)`,
              top: `calc(${p.y}% - ${size / 2}px)`,
              width: size,
              height: size,
              borderRadius: '50%',
              fontSize: big ? 22 : 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: can ? 'pointer' : 'default',
              border: `2px solid ${here ? '#ffffff' : done ? '#ffd86b' : can ? '#9ed6ff' : '#5b4628'}`,
              background: done
                ? 'radial-gradient(circle, #6b4c14 0%, #2a1c07 100%)'
                : can
                  ? 'radial-gradient(circle, #1f4a72 0%, #0b1a2a 100%)'
                  : 'radial-gradient(circle, #2b2118 0%, #120d08 100%)',
              boxShadow: can ? '0 0 14px rgba(120, 200, 255, 0.85)' : here ? '0 0 12px rgba(255,255,255,0.6)' : undefined,
              opacity: !can && !done && !here ? 0.55 : 1,
              animation: can ? 'journeyPulse 1.4s ease-in-out infinite' : undefined,
              padding: 0,
              color: '#ffe9b0',
            }}
          >
            {NODE_ICON[n.kind]}
          </button>
        );
      })}
    </div>
  );
};

// ---------------------------------------------------------------- main view

interface Props {
  profile: ProfileData;
  data: JourneyData;
  idx: CatalogIndex;
  characters: CharacterDef[];
  duelBusy: boolean;
  onCommit: (run: JourneyRun | null) => void;
  onStartDuel: () => void;
}

export const JourneyView: React.FC<Props> = ({ profile, data, idx, characters, duelBusy, onCommit, onStartDuel }) => {
  const lang = profile.settings.language;
  const t = TX[lang];
  const run = profile.journey?.run ?? null;
  const records = profile.journey?.records ?? R.emptyRecords();
  const [focus, setFocus] = useState<RunCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDeck, setShowDeck] = useState(false);
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);
  const [pick, setPick] = useState<PickRequest | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [upgrade, setUpgrade] = useState<{ cardIndex: number; priced: boolean; onChoose: (opt: number) => void } | null>(null);

  const act = (fn: () => JourneyRun | null, sfx: Parameters<typeof audio.playSfx>[0] = 'confirm') => {
    try {
      const next = fn();
      audio.playSfx(sfx);
      setError(null);
      onCommit(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const openPicker = (req: PickRequest) => {
    setPicked([]);
    setPick(req);
  };

  /** Pick one card, then one of its upgrade options. */
  const pickUpgrade = (priced: boolean, done: (cardIndex: number, option: number) => void) =>
    openPicker({
      count: 1,
      title: t.pickCards(1, t.pickVerb.upgrade),
      onConfirm: ([i]) => setUpgrade({ cardIndex: i, priced, onChoose: (opt) => done(i, opt) }),
    });

  // a new screen starts without a tapped card
  const screenKey = run ? `${run.path.length}:${run.screen.type}` : '';
  useEffect(() => setFocus(null), [screenKey]);

  const focusEntry = useMemo(() => (focus ? moddedEntry(data, idx, focus) : null), [focus, data, idx]);
  const focusRarity: Rarity | undefined = focus && focus.mods.length ? (cardView(data, focus, 'en').tier as Rarity) : undefined;

  // ---------------- no run: intro
  if (!run) {
    return (
      <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="stone-panel gold-frame" style={{ width: 'min(94%, 540px)', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="gold-title" style={{ fontSize: 22, textAlign: 'center' }}>
            🧭 {t.title}
          </div>
          <div style={{ fontSize: 13, color: '#e8dcc6', lineHeight: 1.55 }}>{t.intro}</div>
          <div className="stone-panel" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--gold-bright)', marginBottom: 6 }}>{t.records}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, textAlign: 'center' }}>
              {[
                [t.runs, records.runs],
                [t.wins, records.wins],
                [t.bestFloor, records.bestFloor],
                [t.mostFights, records.mostFightsWon],
                [t.bestWinLp, records.bestWinLp],
              ].map(([k, v]) => (
                <div key={String(k)}>
                  <div style={{ fontSize: 18, fontWeight: 900, color: '#fff4d2' }}>{v}</div>
                  <div style={{ fontSize: 10, color: '#c9b79a' }}>{k}</div>
                </div>
              ))}
            </div>
          </div>
          <button
            className="btn-gold"
            data-journey="start"
            style={{ fontSize: 15, padding: '10px 0' }}
            onClick={() => act(() => R.newRun(data, newSeed()))}
          >
            {t.start}
          </button>
        </div>
      </div>
    );
  }

  const s = run.screen;
  const floor = R.currentFloor(run);
  const heal = data.economy.shop.heal;

  // ---------------- screens
  let body: React.ReactNode = null;

  if (s.type === 'map') {
    body = (
      <>
        <div style={{ fontSize: 12, color: '#d8c2a8', textAlign: 'center', marginTop: 4 }}>{t.chooseNode}</div>
        <MapBoard run={run} t={t} onEnter={(id) => act(() => R.enterNode(run, data, id), 'click')} />
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', fontSize: 10.5, color: '#c9b79a', paddingBottom: 4 }}>
          {(Object.keys(NODE_ICON) as NodeKind[]).map((k) => (
            <span key={k}>
              {NODE_ICON[k]} {t.kinds[k]}
            </span>
          ))}
        </div>
      </>
    );
  } else if (s.type === 'duel') {
    const def = enemyDef(data, s.enemy.enemyId);
    const ch = characters.find((c) => c.id === def.id);
    const modded = groupDeck(s.enemy.main.filter((c) => c.mods.length));
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 14, overflowY: 'auto' }}>
        <span className={`pill ${s.enemy.kind === 'fight' ? 'pill-blue' : s.enemy.kind === 'elite' ? 'pill-red' : 'pill-gold'}`}>
          {NODE_ICON[s.enemy.kind]} {t.kinds[s.enemy.kind]} — {t.floor} {s.enemy.floor}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img
            src={`goat://characters/${def.id}.png`}
            alt=""
            style={{ width: 72, height: 72, borderRadius: 8, objectFit: 'cover', border: '2px solid #ffd86b' }}
          />
          <div>
            <div style={{ fontSize: 20, fontWeight: 900, color: '#ffe6b8' }}>{lang === 'vi' ? def.name_vi : def.name_en}</div>
            {ch && <div style={{ fontSize: 12, color: '#d8c2a8' }}>{lang === 'vi' ? ch.title_vi : ch.title_en}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              <span className="pill pill-red">
                {t.enemyLp}: {s.enemy.lp}
              </span>
              <span className="pill pill-green">
                {t.yourLp}: {run.lp}
              </span>
            </div>
          </div>
        </div>
        <div style={{ fontSize: 11, color: '#ffb48a' }}>{t.duelWarn}</div>
        <button className="btn-gold" data-journey="duel" disabled={duelBusy} style={{ fontSize: 16, padding: '10px 40px' }} onClick={onStartDuel}>
          {t.enterDuel}
        </button>
        {modded.length > 0 && (
          <div className="stone-panel" style={{ padding: '8px 10px', width: '100%' }}>
            <div style={{ fontSize: 11.5, color: '#ffb0b0', fontWeight: 800, marginBottom: 6 }}>{t.moddedCards}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {modded.map((g) => (
                <div key={variantKey(g.card)} style={{ display: 'flex', gap: 6, alignItems: 'center', width: 235 }}>
                  <RunCardTile data={data} card={g.card} size={40} count={g.count} onClick={() => setFocus(g.card)} />
                  <CardCaption data={data} idx={idx} card={g.card} lang={lang} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  } else if (s.type === 'reward') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 14, overflowY: 'auto' }}>
        <div className="gold-title" style={{ fontSize: 16 }}>
          {t.rewardTitle}
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          {s.offers.map((o, i) => (
            <div
              key={i}
              className="stone-panel"
              style={{
                width: 160,
                padding: 7,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
                borderColor: TIER_COLOR[o.tier],
              }}
            >
              <RunCardTile data={data} card={o.card} size={78} onClick={() => setFocus(o.card)} />
              <CardCaption data={data} idx={idx} card={o.card} lang={lang} />
              <button
                className="btn-gold"
                data-journey={`reward-${i}`}
                style={{ width: '100%', marginTop: 'auto', fontSize: 11, padding: '6px 4px' }}
                onClick={() => act(() => R.takeReward(run, data, i))}
              >
                {t.takeCard} ({t.copies(data.economy.copies_per_pick)})
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (s.type === 'rest') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, height: '100%' }}>
        <div style={{ fontSize: 48 }}>🔥</div>
        <div className="gold-title" style={{ fontSize: 18 }}>
          {t.restTitle}
        </div>
        <div style={{ display: 'flex', gap: 14 }}>
          <button
            className="btn-gold"
            data-journey="rest-heal"
            style={{ padding: '12px 22px', fontSize: 14 }}
            disabled={run.lp >= data.economy.player_lp_max}
            onClick={() => act(() => R.restHeal(run, data))}
          >
            ❤ {t.restHeal(data.economy.rest.heal_lp)}
          </button>
          <button
            className="btn-gold"
            data-journey="rest-upgrade"
            style={{ padding: '12px 22px', fontSize: 14 }}
            onClick={() => pickUpgrade(false, (ci, opt) => act(() => R.restUpgrade(run, data, ci, opt)))}
          >
            ⬆ {t.restUpgrade}
          </button>
        </div>
      </div>
    );
  } else if (s.type === 'shop') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, overflowY: 'auto' }}>
        <div className="gold-title" style={{ fontSize: 16 }}>
          💰 {t.shopTitle}
        </div>
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
          {s.cards.map((o, i) => (
            <div key={i} className="stone-panel" style={{ width: 96, padding: 5, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, opacity: o.sold ? 0.45 : 1 }}>
              <RunCardTile data={data} card={o.card} size={60} onClick={() => setFocus(o.card)} />
              <ModNames data={data} idx={idx} card={o.card} lang={lang} />
              <button
                className="btn-gold"
                data-journey={`shop-buy-${i}`}
                style={{ width: '100%', marginTop: 'auto', fontSize: 10.5, padding: '4px 2px' }}
                disabled={o.sold || run.gold < o.price}
                onClick={() => act(() => R.shopBuyCard(run, data, i))}
              >
                {o.sold ? t.sold : `${o.price}💰 ×${data.economy.copies_per_pick}`}
              </button>
            </div>
          ))}
        </div>
        <div className="stone-panel" style={{ padding: '8px 10px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--gold-bright)' }}>{t.services}:</span>
          <button
            className="btn-stone"
            data-journey="shop-remove"
            disabled={s.removeUsed || run.gold < data.economy.shop.remove_card}
            onClick={() =>
              openPicker({
                count: 1,
                title: t.pickCards(1, t.pickVerb.remove),
                onConfirm: ([i]) => act(() => R.shopRemoveCard(run, data, i)),
              })
            }
          >
            ✂ {t.removeCard} ({data.economy.shop.remove_card}💰)
          </button>
          <button
            className="btn-stone"
            data-journey="shop-heal"
            disabled={run.gold < heal.price || run.lp >= data.economy.player_lp_max}
            onClick={() => act(() => R.shopHeal(run, data))}
          >
            ❤ {t.healLp(heal.lp)} ({heal.price}💰)
          </button>
          <button
            className="btn-stone"
            data-journey="shop-upgrade"
            onClick={() => pickUpgrade(true, (ci, opt) => act(() => R.shopUpgrade(run, data, ci, opt)))}
          >
            ⬆ {t.upgradeCard}
          </button>
          <div style={{ flex: 1 }} />
          <button className="btn-gold" data-journey="leave" onClick={() => act(() => R.leaveNode(run), 'click')}>
            {t.leave} →
          </button>
        </div>
      </div>
    );
  } else if (s.type === 'fusion_shop') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, overflowY: 'auto' }}>
        <div className="gold-title" style={{ fontSize: 16 }}>
          🌀 {t.fusionTitle}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {s.bundles.map((b, i) => {
            const cards = bundleCards(data, b);
            return (
              <div key={i} className="stone-panel" style={{ flex: '1 1 220px', padding: 8, display: 'flex', flexDirection: 'column', gap: 8, opacity: b.sold ? 0.45 : 1 }}>
                <div style={{ fontSize: 13, fontWeight: 900, color: '#ffe6b8' }}>
                  {b.kind === 'fusion' ? t.bundleFusion : t.bundleRitual}: {cardName(idx, b.id, lang)}
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {cards.map((c, k) => (
                    <RunCardTile key={k} data={data} card={c} size={46} onClick={() => setFocus(c)} />
                  ))}
                </div>
                <button
                  className="btn-gold"
                  data-journey={`bundle-${i}`}
                  disabled={b.sold || run.gold < b.price}
                  onClick={() => act(() => R.buyBundle(run, data, i))}
                >
                  {b.sold ? t.sold : `${t.buy} ${b.price}💰`}
                </button>
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn-gold" data-journey="leave" onClick={() => act(() => R.leaveNode(run), 'click')}>
            {t.leave} →
          </button>
        </div>
      </div>
    );
  } else if (s.type === 'event') {
    const ev = data.events.find((e) => e.id === s.eventId)!;
    const out = s.outcome;
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 16, overflowY: 'auto' }}>
        <div style={{ fontSize: 40 }}>❓</div>
        <div className="gold-title" style={{ fontSize: 18 }}>
          {lang === 'vi' ? ev.name_vi : ev.name_en}
        </div>
        <div style={{ fontSize: 13.5, color: '#e8dcc6', fontStyle: 'italic', textAlign: 'center' }}>{lang === 'vi' ? ev.text_vi : ev.text_en}</div>
        {s.choice === null ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: 'min(100%, 520px)' }}>
            {ev.choices.map((c, i) => {
              const blocked = R.eventChoiceBlocked(run, data, c.effect);
              return (
                <button
                  key={i}
                  className="btn-stone"
                  data-journey={`event-${i}`}
                  disabled={!!blocked}
                  style={{ padding: '10px 12px', fontSize: 13, textAlign: 'left' }}
                  onClick={() => act(() => R.eventChoose(run, data, i))}
                >
                  {lang === 'vi' ? c.vi : c.en}
                  {blocked && <span style={{ color: '#ff9a9a', marginLeft: 8, fontSize: 11 }}>({t.blocked[blocked]})</span>}
                </button>
              );
            })}
          </div>
        ) : s.pick ? (
          <button
            className="btn-gold"
            data-journey="event-pick"
            onClick={() => {
              const p = s.pick!;
              if (p.action === 'upgrade') {
                pickUpgrade(false, (ci, opt) => act(() => R.eventPick(run, data, [ci], [opt])));
              } else {
                openPicker({
                  count: p.count,
                  title: t.pickCards(p.count, t.pickVerb[p.action]),
                  onConfirm: (ids) => act(() => R.eventPick(run, data, ids)),
                });
              }
            }}
          >
            {t.pickCards(s.pick.count, t.pickVerb[s.pick.action])}
          </button>
        ) : (
          <>
            {out && (
              <div className="stone-panel" style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 300 }}>
                {out.coin && <div style={{ fontWeight: 800, color: out.coin === 'win' ? '#9effb5' : '#ff9a9a' }}>{out.coin === 'win' ? t.coinWin : t.coinLose}</div>}
                {out.lpDelta !== 0 && (
                  <div style={{ color: out.lpDelta > 0 ? '#9effb5' : '#ff9a9a' }}>
                    LP {out.lpDelta > 0 ? '+' : ''}
                    {out.lpDelta}
                  </div>
                )}
                {out.goldDelta !== 0 && (
                  <div style={{ color: out.goldDelta > 0 ? '#ffe47a' : '#ff9a9a' }}>
                    {t.gold} {out.goldDelta > 0 ? '+' : ''}
                    {out.goldDelta}
                  </div>
                )}
                {(
                  [
                    [t.added, out.cardsAdded],
                    [t.removed, out.cardsRemoved],
                    [t.upgraded, out.upgraded],
                  ] as [string, RunCard[]][]
                ).map(
                  ([label, list]) =>
                    list.length > 0 && (
                      <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ fontSize: 11.5, color: '#d8c2a8' }}>{label}:</div>
                        {groupDeck(list).map((g) => (
                          <div key={variantKey(g.card)} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <RunCardTile data={data} card={g.card} size={40} count={g.count} onClick={() => setFocus(g.card)} />
                            <CardCaption data={data} idx={idx} card={g.card} lang={lang} />
                          </div>
                        ))}
                      </div>
                    ),
                )}
              </div>
            )}
            <button className="btn-gold" data-journey="leave" onClick={() => act(() => R.leaveNode(run), 'click')}>
              {t.eventContinue} →
            </button>
          </>
        )}
      </div>
    );
  } else if (s.type === 'over') {
    const st = run.stats;
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, height: '100%' }}>
        <div style={{ fontSize: 46 }}>{s.won ? '🏆' : '💀'}</div>
        <div className="gold-title" style={{ fontSize: 22, color: s.won ? undefined : '#ff9a9a' }}>
          {s.won ? t.wonTitle : t.lostTitle}
        </div>
        <div className="stone-panel" style={{ padding: '10px 16px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, textAlign: 'center' }}>
          {[
            [t.statFloor, floor],
            [t.statFights, st.fightsWon + st.elitesWon + st.bossesWon],
            [t.statTurns, st.turns],
            [t.statDealt, st.damageDealt],
            [t.statTaken, st.damageTaken],
            [t.statGold, st.goldEarned],
            [t.statCards, st.cardsAdded],
            [t.statUpgrades, st.upgrades],
          ].map(([k, v]) => (
            <div key={String(k)}>
              <div style={{ fontSize: 17, fontWeight: 900, color: '#fff4d2' }}>{v}</div>
              <div style={{ fontSize: 10, color: '#c9b79a' }}>{k}</div>
            </div>
          ))}
        </div>
        <button className="btn-gold" data-journey="finish" style={{ padding: '10px 30px', fontSize: 14 }} onClick={() => act(() => null, 'click')}>
          {t.finish}
        </button>
      </div>
    );
  }

  // ---------------- layout
  const upgradeOpts: UpgradeOption[] = upgrade ? R.upgradeChoices(run, data, upgrade.cardIndex) : [];

  const nowrap: React.CSSProperties = { whiteSpace: 'nowrap', flexShrink: 0 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', minHeight: 0 }}>
      <style>{`@keyframes journeyPulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.09); } }`}</style>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0, minHeight: 0 }}>
        <div className="stone-panel" style={{ padding: '5px 9px', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <span className="gold-title" style={{ fontSize: 13, ...nowrap }} title={t.title}>
            🧭 {t.title}
          </span>
          <span className="pill pill-green" style={nowrap} data-journey-lp={run.lp}>
            ❤ {run.lp}/{data.economy.player_lp_max}
          </span>
          <span className="pill pill-gold" style={nowrap} data-journey-gold={run.gold}>
            💰 {run.gold}
          </span>
          <span className="pill pill-blue" style={nowrap}>
            {t.floor} {floor}/{run.map.length}
          </span>
          <div style={{ flex: 1 }} />
          <button className="btn-stone" data-journey="deck" style={{ fontSize: 11, padding: '4px 10px', ...nowrap }} onClick={() => setShowDeck(true)}>
            🃏 {t.deck} ({run.deck.length})
          </button>
          {s.type !== 'over' && (
            <button className="btn-stone" data-journey="giveup" style={{ fontSize: 11, padding: '4px 10px', ...nowrap }} onClick={() => setConfirmGiveUp(true)}>
              ⚑ {t.giveUp}
            </button>
          )}
        </div>
        {error && (
          <div className="pill pill-red" style={{ alignSelf: 'center', cursor: 'pointer' }} onClick={() => setError(null)}>
            ⚠ {error}
          </div>
        )}
        <div className="stone-panel" data-journey-screen={s.type} style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflowX: 'hidden', overflowY: 'auto' }}>
          {body}
        </div>
      </div>

      {showDeck && (
        <Modal
          title={`${t.deckTitle} (${run.deck.length})`}
          footer={
            <button className="btn-gold" onClick={() => setShowDeck(false)}>
              {t.close}
            </button>
          }
        >
          <DeckGrid
            data={data}
            idx={idx}
            deck={run.deck}
            t={t}
            selected={[]}
            onTap={(g) => setFocus(g.card)}
          />
        </Modal>
      )}

      {pick && (
        <Modal
          title={pick.title}
          footer={
            <>
              <button className="btn-stone" onClick={() => setPick(null)}>
                {t.cancel}
              </button>
              <button
                className="btn-gold"
                data-journey="pick-confirm"
                disabled={picked.length !== pick.count}
                onClick={() => {
                  const req = pick;
                  setPick(null);
                  req.onConfirm(picked);
                }}
              >
                {t.confirm} ({picked.length}/{pick.count})
              </button>
            </>
          }
        >
          <DeckGrid
            data={data}
            idx={idx}
            deck={run.deck}
            t={t}
            selected={picked}
            footer={
              picked.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                  {picked.map((i) => (
                    <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <RunCardTile data={data} card={run.deck[i]} size={34} />
                      <CardCaption data={data} idx={idx} card={run.deck[i]} lang={lang} />
                    </div>
                  ))}
                </div>
              )
            }
            onTap={(g) => {
              const mine = g.indices.filter((i) => picked.includes(i));
              const free = g.indices.find((i) => !picked.includes(i));
              if (pick.count === 1) setPicked([g.indices[0]]);
              else if (free !== undefined && picked.length < pick.count) setPicked([...picked, free]);
              else if (mine.length) setPicked(picked.filter((i) => !mine.includes(i)));
            }}
          />
        </Modal>
      )}

      {upgrade && (
        <Modal
          title={t.chooseUpgrade}
          width={620}
          footer={
            <button className="btn-stone" onClick={() => setUpgrade(null)}>
              {t.cancel}
            </button>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <RunCardTile data={data} card={run.deck[upgrade.cardIndex]} size={56} />
              <CardCaption data={data} idx={idx} card={run.deck[upgrade.cardIndex]} lang={lang} />
            </div>
            {upgradeOpts.length === 0 && <div style={{ color: '#ff9a9a' }}>{t.noUpgrade}</div>}
            {upgradeOpts.map((o, i) => {
              const price = upgrade.priced ? R.upgradePrice(data, o) : 0;
              const changed = o.kind === 'step' ? o.result.mods[o.index] : o.mod;
              const line = cardView(data, { base: o.result.base, mods: [changed] }, lang).lines[0];
              return (
                <button
                  key={i}
                  className="btn-stone"
                  data-journey={`upgrade-${i}`}
                  disabled={upgrade.priced && run.gold < price}
                  style={{ textAlign: 'left', padding: '8px 10px', display: 'flex', gap: 8, alignItems: 'center' }}
                  onClick={() => {
                    const u = upgrade;
                    setUpgrade(null);
                    u.onChoose(i);
                  }}
                >
                  <TierBadge tier={o.tier} />
                  <span style={{ fontWeight: 800, color: '#ffe9b0' }}>{o.kind === 'step' ? t.upStep : t.upNew}:</span>
                  <span style={{ fontSize: 12 }}>{line}</span>
                  {upgrade.priced && <span style={{ marginLeft: 'auto', color: '#ffe47a' }}>{price}💰</span>}
                </button>
              );
            })}
          </div>
        </Modal>
      )}

      {focus && focusEntry && (
        <Modal
          title={cardName(idx, focus.base, lang)}
          width={330}
          footer={
            <button className="btn-gold" data-journey="detail-close" onClick={() => setFocus(null)}>
              {t.close}
            </button>
          }
        >
          <div style={{ height: 285, display: 'flex' }}>
            <CardDetailPanel card={focusEntry} rarityOverride={focusRarity} language={lang} allowForbidden compactVertical />
          </div>
        </Modal>
      )}

      {confirmGiveUp && (
        <Modal
          title={t.giveUp}
          width={420}
          footer={
            <>
              <button className="btn-stone" onClick={() => setConfirmGiveUp(false)}>
                {t.no}
              </button>
              <button
                className="btn-gold"
                data-journey="giveup-confirm"
                onClick={() => {
                  setConfirmGiveUp(false);
                  act(() => null, 'click');
                }}
              >
                {t.yes}
              </button>
            </>
          }
        >
          <div style={{ fontSize: 13, color: '#e8dcc6' }}>{t.giveUpConfirm}</div>
        </Modal>
      )}
    </div>
  );
};
