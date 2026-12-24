// Campaign page of the themed interfaces: the ranks, the chosen opponent large, the others of the rank beside it.
import React, { useEffect, useState } from 'react';
import type { CampaignData, CharacterDef, ColorTier, ProfileData } from '../types';
import { UI_TEXT } from '../i18n';
import type { CatalogIndex } from '../utils/deckRules';
import { audio } from '../utils/audio';
import {
  checkCampaignCharacterUnlock,
  COLOR_TIERS,
  getCampaignCharacterTier,
  getMaxClearedTier,
  getNextRankDef,
  getProfileRp,
  MAX_RANK,
} from '../utils/rankSystem';
import { OpponentInspectModal } from '../components/OpponentInspectModal';
import { useGo } from './context';
import { Icon, Portrait } from './icons';
import { nextFoe } from './homeModel';
import { botLabel } from '../utils/botMode';

export const CampaignThemed: React.FC<{
  profile: ProfileData;
  campaign: CampaignData;
  idx: CatalogIndex;
  deckValid: boolean;
  onSelectDeckId: (deckId: string) => void;
  onChallenge: (character: CharacterDef, matchMode: boolean) => void;
}> = ({ profile, campaign, idx, deckValid, onSelectDeckId, onChallenge }) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
  const L = (vi: string, en: string) => (lang === 'vi' ? vi : en);
  const goTo = useGo();
  const [rank, setRank] = useState(profile.rank);
  const [match, setMatch] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [inspect, setInspect] = useState<{ ch: CharacterDef; tier: ColorTier } | null>(null);
  useEffect(() => {
    if (rank > profile.rank) setRank(profile.rank);
  }, [profile.rank]);

  const list = campaign.characters.filter((c) => c.rank === rank).sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
  const cur = list.find((c) => c.id === picked) ?? nextFoe(profile, campaign, rank);
  const rp = getProfileRp(profile);
  const rankDef = campaign.ranks.find((r) => r.rank === rank) ?? campaign.ranks[0];
  const next = getNextRankDef(profile.rank, campaign.ranks);
  const gift = rankDef.milestone_reward;
  const gotGift = rank === 1 || (profile.claimedRankMilestones ?? []).includes(rank);
  const name = (c: CharacterDef) => (lang === 'vi' ? c.name_vi : c.name_en);

  const lockText = (c: CharacterDef): string | null => {
    const u = checkCampaignCharacterUnlock(profile, c, campaign.characters);
    if (u.unlocked) return null;
    return !u.prevCleared && u.prevChar ? L(`Hạ ${u.prevChar.name_vi} để mở`, `Beat ${u.prevChar.name_en} first`) : L(`Cần ${u.needRp} RP`, `Needs ${u.needRp} RP`);
  };
  const tierOf = (c: CharacterDef): ColorTier => (c.is_mystery_boss ? 5 : getCampaignCharacterTier(profile, c.id));

  let hero: React.ReactNode = null;
  if (cur) {
    const tier = tierOf(cur);
    const ts = COLOR_TIERS[tier];
    const lock = lockText(cur);
    const dp = Math.round((match ? cur.reward_dp_match : cur.reward_dp_single) * (cur.is_mystery_boss ? 1 : ts.dpMult));
    hero = (
      <section className="uc-hero">
        <Portrait id={cur.id} className={lock ? 'locked' : ''} />
        <div className="uc-info">
          <div className="uc-kick">
            {cur.is_mystery_boss ? (
              'APEX BOSS'
            ) : (
              <>
                <span className="uc-lv" aria-label={`${L('Độ khó', 'Level')} ${tier}/5`}>
                  {([1, 2, 3, 4, 5] as ColorTier[]).map((n) => (
                    <i key={n} style={n <= tier ? { background: `var(--lv${n})` } : undefined} />
                  ))}
                </span>
                {L('Màu', 'Colour')} {lang === 'vi' ? ts.short_vi : ts.short_en} · {botLabel(profile.settings.botMode, ts.difficulty, lang)}
              </>
            )}
          </div>
          <h1>{name(cur)}</h1>
          <div className="uc-deck">{lang === 'vi' ? cur.archetype_vi : cur.archetype_en}</div>
          <p className="uc-quote">“{lang === 'vi' ? cur.quote_vi : cur.quote_en}”</p>
          <div className="uc-facts">
            <span>
              {L('Thưởng', 'Reward')} <b>+{dp} DP</b>
            </span>
            <span>
              {L('Đã thắng', 'Wins')} <b>{profile.characterWins[cur.id] || 0}</b>
            </span>
          </div>
          <div className="uc-tools">
            <select className="input-stone" aria-label={L('Bộ bài của bạn', 'Your deck')} value={profile.activeDeckId} onChange={(e) => onSelectDeckId(e.target.value)}>
              {profile.decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <div className="uc-mode">
              {[false, true].map((m) => (
                <button
                  key={String(m)}
                  className={m === match ? 'on' : ''}
                  onClick={() => {
                    audio.playSfx('click');
                    setMatch(m);
                  }}
                >
                  {m ? L('3 ván', 'Best of 3') : L('1 ván', 'Single')}
                </button>
              ))}
            </div>
            <button
              className="u-btn uc-eye"
              aria-label={L('Soi bộ bài đối thủ', 'Inspect opponent deck')}
              onClick={() => {
                audio.playSfx('click');
                setInspect({ ch: cur, tier });
              }}
            >
              <Icon name="look" size={20} />
            </button>
          </div>
          {lock ? (
            <div className="uc-lock">
              <Icon name="lock" /> {lock}
            </div>
          ) : deckValid ? (
            <button
              className="u-cta big"
              onClick={() => {
                audio.playSfx('confirm');
                onChallenge(cur, match);
              }}
            >
              <Icon name="sword" size={21} /> {L('Vào trận', 'Duel')}
            </button>
          ) : (
            <button
              className="u-cta big"
              data-campaign="deck"
              onClick={() => {
                audio.playSfx('click');
                goTo('deck_builder');
              }}
            >
              <Icon name="cards" size={21} /> {L('Bộ bài chưa hợp lệ: sửa ngay', 'Deck not legal: repair it')}
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="uc">
      <div className="uc-ranks">
        {campaign.ranks.map((r) => (
          <button
            key={r.rank}
            className={`${r.rank === rank ? 'on' : ''} ${r.rank > profile.rank ? 'off' : ''}`}
            aria-label={`${t.rank} ${r.rank}, ${r.min_rp ?? 0} RP`}
            onClick={() => {
              audio.playSfx('click');
              setRank(r.rank);
              setPicked(null);
            }}
          >
            <span>{r.rank}</span>
          </button>
        ))}
      </div>
      <div className="uc-line">
        <b>{lang === 'vi' ? rankDef.name_vi : rankDef.name_en}</b>
        {rank === profile.rank && next && (
          <i className="uc-rp" aria-hidden="true">
            <i style={{ width: `${Math.min(100, ((rp - (rankDef.min_rp ?? 0)) / Math.max(1, next.min_rp - (rankDef.min_rp ?? 0))) * 100)}%` }} />
          </i>
        )}
        <span>
          {rank > profile.rank
            ? L(`Mở khi đạt ${rankDef.min_rp ?? 0} RP`, `Opens at ${rankDef.min_rp ?? 0} RP`)
            : next && profile.rank < MAX_RANK
              ? `${rp}/${next.min_rp} RP`
              : L('Đã đạt hạng cao nhất', 'Highest rank reached')}
        </span>
        {gift && (
          <span className="uc-gift">
            {gotGift ? L('Quà hạng: đã nhận', 'Rank gift: received') : `${L('Quà hạng', 'Rank gift')}: ${gift.dp} DP + ${gift.cards.map((c) => `${c.count} ${c.rarity}`).join(', ')}`}
          </span>
        )}
        {rankDef.unlock_packs.length > 0 && <span className="uc-gift">{L('Mở gói', 'Opens')} {rankDef.unlock_packs.join(', ')}</span>}
      </div>
      <div className="uc-main">
        {hero}
        <div className="uc-list">
          {list
            .filter((c) => c !== cur)
            .map((c) => {
              const lock = lockText(c);
              const cleared = getMaxClearedTier(profile, c.id);
              return (
                <button
                  key={c.id}
                  className={lock ? 'locked' : ''}
                  onClick={() => {
                    audio.playSfx('click');
                    setPicked(c.id);
                  }}
                >
                  <Portrait id={c.id} />
                  <span>
                    <b>{name(c)}</b>
                    <small>{lock ?? `${L('Độ khó', 'Level')} ${tierOf(c)}/5${cleared ? `, ${L('đã hạ', 'cleared')} ${cleared}/5` : ''}`}</small>
                  </span>
                  <Icon name={lock ? 'lock' : 'next'} />
                </button>
              );
            })}
        </div>
      </div>
      {inspect && (
        <OpponentInspectModal
          botMode={profile.settings.botMode}
          character={inspect.ch}
          allowForbidden={profile.settings.allowForbidden}
          language={lang}
          idx={idx}
          colorTier={inspect.tier}
          hideMysteryDeck={Boolean(inspect.ch.is_mystery_boss)}
          onClose={() => setInspect(null)}
        />
      )}
    </div>
  );
};
