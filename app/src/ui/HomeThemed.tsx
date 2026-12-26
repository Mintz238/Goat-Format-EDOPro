// Start page of the themed interfaces. Same facts and same doors in all five; each has its own composition.
import { plural } from '../utils/num';
import React from 'react';
import type { AppScreen, CampaignData, CatalogData, ProfileData, UiThemeId } from '../types';
import type { JourneyData, NodeKind } from '../journey/types';
import { getCollectionStats } from '../utils/deckRules';
import { audio } from '../utils/audio';
import { missingPic } from '../utils/missingPic';
import { getNextRankDef, getProfileRp } from '../utils/rankSystem';
import { Icon, IconName, Portrait } from './icons';
import { homeRun, nextFoe } from './homeModel';

const ACTS = { vi: ['Đồng hoang', 'Rừng thẳm', 'Thành trì bóng tối'], en: ['Wildlands', 'Deep Forest', 'Shadow Keep'] };
const KINDS: Record<'vi' | 'en', Record<NodeKind, string>> = {
  vi: { fight: 'Trận thường', elite: 'Tinh anh', boss: 'Trùm', rest: 'Nghỉ', shop: 'Cửa hàng', event: 'Sự kiện', fusion_shop: 'Tiệm Dung Hợp', treasure: 'Rương cổ vật', game: 'Trò Chơi Bóng Tối', wonder: 'Kỳ quan' },
  en: { fight: 'Duel', elite: 'Elite', boss: 'Boss', rest: 'Rest', shop: 'Shop', event: 'Event', fusion_shop: 'Fusion shop', treasure: 'Relic chest', game: 'Shadow Game', wonder: 'Wonder' },
};

export const HomeThemed: React.FC<{
  ui: UiThemeId;
  profile: ProfileData;
  catalog: CatalogData;
  campaign: CampaignData;
  journeyData: JourneyData | null;
  deckValid: boolean;
  gifts: number;
  onNavigate: (s: AppScreen) => void;
}> = ({ ui, profile, catalog, campaign, journeyData, deckValid, gifts, onNavigate }) => {
  const lang = profile.settings.language;
  const L = (vi: string, en: string) => (lang === 'vi' ? vi : en);
  const go = (s: AppScreen) => () => {
    audio.playSfx('click');
    onNavigate(s);
  };
  const run = homeRun(profile, journeyData);
  const foe = nextFoe(profile, campaign);
  const foeName = foe ? (lang === 'vi' ? foe.name_vi : foe.name_en) : '';
  const deck = profile.decks.find((d) => d.id === profile.activeDeckId) || profile.decks[0];
  const lead = deck?.main?.[0]?.id;
  const col = getCollectionStats(catalog, profile.inventory);
  const nextRank = getNextRankDef(profile.rank, campaign.ranks);
  const rpLeft = nextRank ? Math.max(0, (nextRank.min_rp ?? 0) - getProfileRp(profile)) : 0;

  const jStatus = run ? (run.over ? L('Đã kết thúc', 'Finished') : L(`Đang dở, tầng ${run.floor}/${run.floors}`, `In progress, floor ${run.floor}/${run.floors}`)) : L('Chưa có hành trình', 'No run yet');
  const jTitle = run ? (run.land ? run.land[lang] : ACTS[lang][run.act]) : L('Hành Trình', 'Journey');
  const jText = run
    ? L(`Còn ${run.lp} LP, ${run.gold} vàng, ${run.deck} lá bài.`, `${run.lp} LP, ${run.gold} gold, ${plural(run.deck, 'card')} left.`)
    : L('Chọn một chương, mời một linh hồn, rồi viết tiếp cuốn sách.', 'Pick a chapter, invite a soul and write on in the book.');
  const jGo = run ? (run.over ? L('Xem kết quả', 'See result') : L('Đi tiếp', 'Continue')) : L('Bắt đầu', 'Start');
  const jNext = run?.next.length ? `${L('Phía trước', 'Ahead')}: ${run.next.map((k) => KINDS[lang][k]).join(L(' hoặc ', ' or '))}.` : '';
  const jArt = run?.art ?? 'yugi_master';
  const cText = foe ? L(`Trận kế: ${foeName}`, `Next: ${foeName}`) : '';
  const cRank = nextRank ? L(`Còn ${rpLeft} RP để lên hạng ${nextRank.rank}`, `${rpLeft} RP to rank ${nextRank.rank}`) : L('Đã đạt hạng cao nhất', 'Highest rank reached');
  const fText = L('Chọn đối thủ, không tính hạng', 'Pick any opponent, unranked');
  const art = foe?.id ?? 'kaiba_master';

  const T = { camp: L('Chiến Dịch', 'Campaign'), free: L('Đấu Tự Do', 'Free Duel'), journey: L('Hành Trình', 'Journey') };
  const cta = (extra = '') => (
    <button className={`u-cta ${extra}`} data-nav="journey" onClick={go('journey')}>
      {jGo} <Icon name="next" size={20} />
    </button>
  );
  const pack = (code: string) => <img src={`goat://packs/${code}.webp`} alt="" draggable={false} />;
  const leadPic = lead ? <img src={`goat://pics/${lead}.jpg`} alt="" draggable={false} onError={missingPic} /> : null;
  const deckLine = `${deck?.main?.length ?? 0} ${L('lá', 'cards')}, ${deckValid ? L('hợp lệ', 'legal') : L('chưa hợp lệ', 'not legal')}`;
  const giftText = gifts ? L(`${gifts} quà thành tựu chờ nhận`, `${gifts} achievement rewards to claim`) : L('Hồ sơ và thành tựu', 'Profile and achievements');

  if (ui === 'pharaoh') {
    return (
      <div className="hp">
        <section className="hp-main">
          <div className="hp-kick">{jStatus}</div>
          <h1>{jTitle}</h1>
          <p>
            {jNext} {jText}
          </p>
          <div className="hp-row">
            {cta('big')}
            <button className="u-btn big" onClick={go('deck_builder')}>
              <Icon name="cards" /> {L('Xếp bài', 'Edit deck')}
            </button>
          </div>
          <button className="hp-deck" onClick={go('deck_builder')}>
            <span className="u-lead">{leadPic}</span>
            <span>
              <small>{L('Bộ bài đang dùng', 'Deck in use')}</small>
              <b>{deck?.name}</b>
              <small className={deckValid ? 'ok' : 'bad'}>{deckLine}</small>
            </span>
          </button>
        </section>
        <aside className="hp-side">
          {(
            [
              ['campaign', art, T.camp, cText],
              ['free_duel', 'jonouchi', T.free, fText],
            ] as const
          ).map(([s, id, title, text]) => (
            <button key={s} className="hp-mode" data-nav={s} onClick={go(s)}>
              <Portrait id={id} />
              <span>
                <b>{title}</b>
                <small>{text}</small>
              </span>
              <Icon name="next" size={20} />
            </button>
          ))}
          <div className="hp-two">
            <button data-nav="shop" onClick={go('shop')}>
              <b>{L('Mở pack', 'Open packs')}</b>
              {pack('LOB')}
            </button>
            <button data-nav="trader" onClick={go('trader')}>
              <b>{L('Chợ bài hiếm', 'Rare market')}</b>
              {pack('MRD')}
            </button>
          </div>
          <button className="hp-gift" onClick={go('info')}>
            <Icon name="star" /> <b>{giftText}</b> <Icon name="next" />
          </button>
        </aside>
      </div>
    );
  }

  if (ui === 'battle') {
    const dock: [AppScreen, IconName, string][] = [
      ['deck_builder', 'cards', L('Bộ bài', 'Deck')],
      ['album', 'book', L('Bảo tàng', 'Album')],
      ['shop', 'pack', L('Mở pack', 'Packs')],
      ['trader', 'coin', L('Chợ bài', 'Market')],
      ['draft', 'crown', L('Draft', 'Draft')],
      ['odd', 'dice', L('Trò lạ', 'Odd duel')],
      ['replays', 'play', L('Replay', 'Replays')],
      ['info', 'user', L('Hồ sơ', 'Profile')],
    ];
    return (
      <div className="hb">
        <div className="hb-lanes">
          <button className="hb-lane a" data-nav="campaign" onClick={go('campaign')}>
            <Portrait id={art} />
          </button>
          <button className="hb-lane b" data-nav="journey" onClick={go('journey')}>
            <Portrait id={jArt === art ? 'yugi_master' : jArt} />
          </button>
          <button className="hb-lane c" data-nav="free_duel" onClick={go('free_duel')}>
            <Portrait id={art === 'jonouchi' ? 'mai' : 'jonouchi'} />
          </button>
          <div className="hb-txt a">
            <h2>{T.camp}</h2>
            <p>
              {cText}
              <br />
              {cRank}
            </p>
          </div>
          <div className="hb-txt b">
            <p className="hi">{jStatus}</p>
            <h1>{T.journey}</h1>
            {cta('big')}
          </div>
          <div className="hb-txt c">
            <h2>{T.free}</h2>
            <p>{fText}</p>
          </div>
        </div>
        <div className="hb-dock">
          {dock.map(([s, icon, text]) => (
            <button key={s} data-nav={s} onClick={go(s)}>
              <Icon name={icon} size={22} />
              {text}
              {s === 'info' && gifts > 0 && <em className="u-dot">{gifts}</em>}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (ui === 'map') {
    const pyramid = (
      <svg viewBox="0 0 200 92" aria-hidden="true">
        <path className="ink f" d="M8 88 66 6l66 82z" />
        <path className="sh" d="M66 6l16 82h50z" />
        <path className="ink f" d="M108 88 150 34l42 54z" />
        <path className="sh" d="M150 34l10 54h32z" />
      </svg>
    );
    const place = (cls: string, s: AppScreen, title: string, text: string, pic: React.ReactNode) => (
      <button className={`hm-place ${cls}`} data-nav={s} onClick={go(s)}>
        {pic}
        <b>{title}</b>
        {text && <small>{text}</small>}
      </button>
    );
    return (
      <div className="hm">
        <svg className="hm-land" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="dune" d="M0 30q12-9 26-2t28-2 28 2 18-3M0 86q14-8 27-1t28-2 27 1 18-2" />
          <path className="river" d="M-1 64C12 48 22 78 36 66S50 30 63 43 80 84 101 68" />
          <path className="river2" d="M-1 64C12 48 22 78 36 66S50 30 63 43 80 84 101 68" />
          <path className="way" d="M20 52C26 60 34 64 42 68M58 68C66 62 70 52 78 50M20 60C18 66 17 70 16 76M81 62C83 68 84 72 84 76" />
        </svg>
        {place('p1', 'campaign', T.camp, cText, (
          <svg viewBox="0 0 90 56" aria-hidden="true">
            <path className="ink f" d="M6 54V20h12v8h12V8h30v20h12v-8h12v34z" />
            <path className="ink" d="M36 54V36h18v18M40 18h10" />
          </svg>
        ))}
        {place('p2', 'free_duel', T.free, L('Chọn đối thủ bất kỳ', 'Any opponent'), (
          <svg viewBox="0 0 90 56" aria-hidden="true">
            <path className="ink f" d="M6 52c0-26 78-26 78 0z" />
            <path className="ink" d="M14 40h62M20 52V41M32 52V41M44 52V41M56 52V41M68 52V41M24 32h42" />
          </svg>
        ))}
        {place('p3', 'album', L('Bảo tàng bài', 'Card museum'), `${col.unlockedUnique}/${col.totalUnique}`, (
          <svg viewBox="0 0 90 56" aria-hidden="true">
            <path className="ink f" d="M8 54V22h74v32zM2 22 45 4l43 18z" />
            <path className="ink" d="M20 54V28M34 54V28M56 54V28M70 54V28" />
          </svg>
        ))}
        {place('p4', 'shop', L('Quầy mở pack', 'Pack stall'), L(`${profile.dp.toLocaleString('vi-VN')} DP trong túi`, `${profile.dp.toLocaleString('en-US')} DP to spend`), (
          <svg viewBox="0 0 90 56" aria-hidden="true">
            <path className="ink f" d="M8 24 16 8h58l8 16zM14 24v30h62V24" />
            <path className="ink" d="M8 24q9 9 18 0 9 9 19 0 9 9 19 0 9 9 18 0M30 54V38h16v16" />
          </svg>
        ))}
        <div className="hm-heart">{pyramid}</div>
        <div className="hm-note">
          <small>{jStatus}</small>
          <h1>{run ? jTitle : T.journey}</h1>
          <p>{jText}</p>
          {cta()}
        </div>
      </div>
    );
  }

  if (ui === 'table') {
    const frame = (cls: string, s: AppScreen, icon: IconName, title: string, id: string, body: React.ReactNode) => (
      <button className={`u-frame ht-card ${cls}`} data-nav={s} onClick={go(s)}>
        <span className="fr-name">
          {title} <Icon name={icon} size={18} />
        </span>
        <Portrait id={id} className="fr-art" />
        <span className="fr-text">{body}</span>
      </button>
    );
    return (
      <div className="ht">
        <div className="ht-hand">
          {frame('fr-orange a', 'campaign', 'sword', T.camp, art, (
            <>
              <b>{cText}</b>
              <span>{cRank}</span>
            </>
          ))}
          <button className="ht-pack" data-nav="shop" onClick={go('shop')}>
            {pack('LOB')}
            <b>{L('Mở pack', 'Packs')}</b>
          </button>
          {frame('fr-teal b', 'journey', 'compass', T.journey, jArt === art ? 'yugi_master' : jArt, (
            <>
              <b>{jStatus}</b>
              <span>{jText}</span>
              <span className="u-cta">{jGo}</span>
            </>
          ))}
          <button className="ht-pack r" data-nav="trader" onClick={go('trader')}>
            {pack('MRD')}
            <b>{L('Chợ bài', 'Market')}</b>
          </button>
          {frame('fr-violet c', 'free_duel', 'bolt', T.free, art === 'jonouchi' ? 'mai' : 'jonouchi', (
            <>
              <b>{L('Đối thủ bất kỳ', 'Any opponent')}</b>
              <span>{L('Không tính hạng', 'Unranked')}</span>
            </>
          ))}
        </div>
        <div className="ht-foot">
          <button className="u-btn" data-nav="deck_builder" onClick={go('deck_builder')}>
            <Icon name="cards" /> {L('Xếp bài', 'Deck')}
          </button>
          <button className="u-btn" data-nav="album" onClick={go('album')}>
            <Icon name="book" /> {L('Bảo tàng', 'Album')} {col.unlockedUnique}/{col.totalUnique}
          </button>
          <button className="u-btn" data-nav="info" onClick={go('info')}>
            <Icon name="user" /> {L('Hồ sơ', 'Profile')}
            {gifts > 0 && <em className="u-dot">{gifts}</em>}
          </button>
        </div>
      </div>
    );
  }

  // manga
  return (
    <div className="hg">
      <button className="hg-p p1" data-nav="journey" onClick={go('journey')}>
        <span className="in speed">
          <Portrait id={jArt === art ? 'yugi_master' : jArt} />
        </span>
      </button>
      <button className="hg-p p2" data-nav="campaign" onClick={go('campaign')}>
        <span className="in">
          <Portrait id={art} />
          <span className="fade">
            <b>{T.camp}</b>
            <span>{cText}</span>
            <span>{cRank}</span>
          </span>
        </span>
      </button>
      <button className="hg-p p3" data-nav="free_duel" onClick={go('free_duel')}>
        <span className="in">
          <Portrait id={art === 'jonouchi' ? 'mai' : 'jonouchi'} />
          <span className="bar">
            <b>{T.free}</b>
            <span>{L('Không tính hạng', 'Unranked')}</span>
          </span>
        </span>
      </button>
      <button className="hg-p p4" data-nav="shop" onClick={go('shop')}>
        <span className="in tone">
          {pack('LOB')}
          <b>{L('Mở pack', 'Packs')}</b>
        </span>
      </button>
      <button className="hg-p p5" data-nav="deck_builder" onClick={go('deck_builder')}>
        <span className="in red">
          <b>{L('Xếp bài', 'Deck')}</b>
          <span>{deckLine}</span>
          {leadPic}
        </span>
      </button>
      <div className="hg-box">
        <small>{jStatus}</small>
        <h1>{T.journey}</h1>
        {cta('big')}
      </div>
    </div>
  );
};
