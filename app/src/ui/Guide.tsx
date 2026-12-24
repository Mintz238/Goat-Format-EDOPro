// What came with 2.0 and later, with a door to each of it. Opens by itself once; later from the settings.
import React from 'react';
import type { AppScreen } from '../types';
import { audio } from '../utils/audio';
import { Art } from './JourneyRooms';
import { hueVars, say, type Lang } from './JourneyLands';
import { hubLink, type HubTab } from './hubLink';

interface Door {
  id: string;
  icon: string;
  art: number;
  hue: [string, string];
  name: [string, string];
  text: [string, string];
  to: AppScreen;
  tab?: HubTab;
  shelf?: 'music' | 'tales' | 'hand';
}

export const DOORS: Door[] = [
  { id: 'mail', icon: '✉', art: 74677422, hue: ['#ff8a78', '#3a1210'], to: 'home', name: ['Hộp thư', 'Letters'], text: ['32 tay đấu viết thư nhờ bạn. Giúp đủ hai lần, họ tặng bài.', '32 duelists ask for favours. Help one twice for their card.'] },
  { id: 'journey', icon: '📖', art: 18161786, hue: ['#b8b4c8', '#17142a'], to: 'journey', tab: 'go', name: ['Cuốn sách rách', 'The Torn Book'], text: ['7 chương, 16 vùng đất, mỗi vùng một luật riêng.', '7 chapters, 16 lands, each with its own law.'] },
  { id: 'souls', icon: '👤', art: 38033121, hue: ['#c58bff', '#241038'], to: 'journey', tab: 'souls', name: ['Linh hồn', 'Souls'], text: ['Chọn người đi cùng. Đi nhiều thì họ kể chuyện.', 'Choose who walks with you. In time they talk.'] },
  { id: 'tree', icon: '💠', art: 41420027, hue: ['#8fb4ff', '#101c38'], to: 'journey', tab: 'tree', name: ['Cây ký ức', 'Tree of memory'], text: ['Thua cũng có mảnh vỡ. Đổi lấy sức mạnh lâu dài.', 'Lost runs bring shards too. Trade them for strength.'] },
  { id: 'raid', icon: '💀', art: 95308449, hue: ['#ff7a59', '#2a0d0a'], to: 'journey', tab: 'raid', name: ['Kẻ Nuốt Trang', 'The Page Eater'], text: ['Trùm của tuần, 5 mặt. Đánh bằng những bộ bài đã thắng.', 'The boss of the week. Fight it with decks that won.'] },
  { id: 'puzzles', icon: '♟', art: 46130346, hue: ['#e3b04b', '#2c1d08'], to: 'journey', tab: 'puzzles', name: ['Cờ thế', 'Endgames'], text: ['24 thế trận, thắng ngay trong một lượt.', '24 positions to win in a single turn.'] },
  { id: 'daily', icon: '⏳', art: 57728570, hue: ['#8fd6a0', '#0d2c1d'], to: 'journey', tab: 'daily', name: ['Trang hôm nay', 'Page of the day'], text: ['Một chuyến mỗi ngày, ai cũng gặp như nhau.', 'One run a day, the same for everybody.'] },
  { id: 'write', icon: '✒', art: 44095762, hue: ['#6fd3e8', '#0b2734'], to: 'journey', tab: 'write', name: ['Tự viết trang', 'Write a page'], text: ['Tự chọn luật, rồi gửi mã 16 chữ cho bạn bè.', 'Choose the rules, send a friend the 16-letter code.'] },
  { id: 'tales', icon: '🖋', art: 23424603, hue: ['#d0833a', '#2c160a'], to: 'journey', tab: 'book', shelf: 'tales', name: ['Chuyện của bạn', 'Your tales'], text: ['Mỗi chuyến đi được chép thành một câu chuyện.', 'Every run is written down as a story.'] },
  { id: 'draft', icon: '🃏', art: 55144522, hue: ['#6fb7a5', '#0e2620'], to: 'draft', name: ['Bàn draft', 'Draft table'], text: ['Tám người chuyền gói bài, nhặt bộ rồi đấu cúp.', 'Eight players pass packs, then fight a cup.'] },
  { id: 'odd', icon: '🎲', art: 31036355, hue: ['#ff9bd0', '#380d26'], to: 'odd', name: ['Trò Lạ', 'Odd duel'], text: ['Mỗi ngày một luật kỳ cục. Thắng thì có tem.', 'A strange rule every day. Win it for a stamp.'] },
  { id: 'lands', icon: '🗺', art: 87430998, hue: ['#6fae4a', '#17301a'], to: 'free_duel', name: ['Đấu ở vùng đất', 'Duel in a land'], text: ['Đấu Tự Do có luật vùng đất và quyền năng.', 'Free Duel with the law of a land and powers.'] },
  { id: 'handbook', icon: '📔', art: 91595718, hue: ['#e8c26a', '#33220a'], to: 'journey', tab: 'book', shelf: 'hand', name: ['Sổ tay', 'Handbook'], text: ['Mọi khái niệm của Hành Trình, giải thích bằng hai câu.', 'Every word of the Journey, explained in two sentences.'] },
  { id: 'decks', icon: '🖐', art: 55144522, hue: ['#9fd0ff', '#10263a'], to: 'deck_builder', name: ['Xếp bài', 'Build decks'], text: ['Nhờ nhân vật xếp hộ một bộ, rồi rút thử tay.', 'Ask a duelist to build a deck, then test its hands.'] },
  { id: 'music', icon: '🎵', art: 48206762, hue: ['#ffe27a', '#33280a'], to: 'journey', tab: 'book', shelf: 'music', name: ['Hộp nhạc', 'Music box'], text: ['21 giai điệu. Tới vùng nào thì có bài vùng đó.', '21 tunes. Visit a land to own its tune.'] },
];

/** What a brand new profile reads instead: where to begin, three doors only. */
export const FirstSteps: React.FC<{ lang: Lang; /** picture of the first deck */ art: number; deck: string; onGo: (to: AppScreen) => void; onClose: () => void }> = ({ lang, art, deck, onGo, onClose }) => {
  const L = say(lang);
  const steps: { to: AppScreen; icon: string; art: number; hue: [string, string]; name: string; text: string; go: string }[] = [
    { to: 'campaign', icon: '⚔', art, hue: ['#ffd60a', '#0f1b52'], name: L('Đấu trận đầu tiên', 'Fight your first duel'), text: L(`Mang bộ bài ${deck} đi gặp Anzu. Thắng thì có DP để mở gói bài.`, `Take the ${deck} deck to Anzu. A win pays DP for booster packs.`), go: L('Vào Chiến dịch', 'To the Campaign') },
    { to: 'journey', icon: '📖', art: 18161786, hue: ['#c58bff', '#241038'], name: L('Đi một Hành Trình', 'Set out on a Journey'), text: L('Không cần bài sẵn. Vừa đi vừa nhặt bài và ấn ký, mỗi chuyến một khác.', 'No cards needed. You collect cards and sigils on the way, never the same twice.'), go: L('Vào Hành Trình', 'To the Journey') },
    { to: 'deck_builder', icon: '🃏', art: 55144522, hue: ['#9fd0ff', '#10263a'], name: L('Xem bộ bài của bạn', 'Look at your deck'), text: L('Chạm vào một lá để đọc, rồi thử rút tay bài mở đầu.', 'Touch a card to read it, then test an opening hand.'), go: L('Vào Bộ bài', 'To the Deck') },
  ];
  return (
    <div className="modal-backdrop">
      <div className="stone-panel gold-frame u-modal land-win gd gd-first" role="dialog" aria-label={L('Bắt đầu từ đâu?', 'Where to begin?')}>
        <div className="u-modal-head lp-head">
          <span className="gold-title">{L('Bắt đầu từ đâu?', 'Where to begin?')}</span>
          <small>{L('Chọn một lối, hai lối kia luôn chờ ở màn hình chính.', 'Take one, the other two wait on the main screen.')}</small>
          <button className="btn-stone lp-x" aria-label={L('Đóng', 'Close')} data-guide="close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="gd-grid">
          {steps.map((s, i) => (
            <button key={s.to} data-guide={s.to} className={i === 0 ? 'first' : ''} style={hueVars(s.hue)} onClick={() => { audio.playSfx('confirm'); onGo(s.to); }}>
              <Art id={s.art} />
              <b>{s.icon} {s.name}</b>
              <span>{s.text}</span>
              <i>{s.go}</i>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const Guide: React.FC<{
  lang: Lang;
  /** doors that were used */
  seen: string[];
  /** a run is under way: the hub's tabs are closed until it ends */
  running: boolean;
  onGo: (id: string, to: AppScreen) => void;
  onClose: () => void;
}> = ({ lang, seen, running, onGo, onClose }) => {
  const L = say(lang);
  const i = lang === 'vi' ? 0 : 1;
  const go = (d: Door) => {
    audio.playSfx('confirm');
    hubLink.tab = d.tab;
    hubLink.shelf = d.shelf;
    onGo(d.id, d.to);
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="stone-panel gold-frame u-modal land-win gd" role="dialog" aria-label={L('Có gì mới', 'What is new')} onClick={(e) => e.stopPropagation()}>
        <div className="u-modal-head lp-head">
          <span className="gold-title">{L('Có gì mới', 'What is new')}</span>
          <small>{running ? L('Đang có một hành trình dở dang: các mục của cuốn sách chờ bạn đi xong.', 'A journey is under way: the book waits until it ends.') : L('Chạm vào một ô để tới thẳng đó. Mở lại bảng này trong Cài đặt.', 'Touch a tile to go there. Find this again in the settings.')}</small>
          <button className="btn-stone lp-x" aria-label={L('Đóng', 'Close')} data-guide="close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="gd-grid">
          {DOORS.map((d) => (
            <button key={d.id} data-guide={d.id} style={hueVars(d.hue)} disabled={running && Boolean(d.tab)} onClick={() => go(d)}>
              <Art id={d.art} />
              <b>{d.icon} {d.name[i]}{seen.includes(d.id) && <em> ✓</em>}</b>
              <span>{d.text[i]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
