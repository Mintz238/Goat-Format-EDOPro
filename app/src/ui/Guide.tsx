// What this branch has that the main game does not, with a door to each of it. Opens by itself once; later from the settings.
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
  shelf?: 'music' | 'tales';
}

export const DOORS: Door[] = [
  { id: 'journey', icon: '📖', art: 18161786, hue: ['#b8b4c8', '#17142a'], to: 'journey', tab: 'go', name: ['Cuốn sách rách', 'The Torn Book'], text: ['7 chương, 16 vùng đất, mỗi vùng một luật. Có chuyến ngắn, có tháp vô tận.', '7 chapters and 16 lands, each with its own law. Short trips and an endless tower.'] },
  { id: 'souls', icon: '👤', art: 38033121, hue: ['#c58bff', '#241038'], to: 'journey', tab: 'souls', name: ['Linh hồn', 'Souls'], text: ['Chọn ai đi cùng. Đi nhiều thì thân, thân thì họ kể chuyện.', 'Choose who walks with you. Walk long enough and they start talking.'] },
  { id: 'tree', icon: '✦', art: 41420027, hue: ['#8fb4ff', '#101c38'], to: 'journey', tab: 'tree', name: ['Cây ký ức', 'Tree of memory'], text: ['Thua cũng mang về được mảnh vỡ. Đổi chúng lấy sức mạnh lâu dài.', 'Even a lost run brings shards home. Trade them for lasting strength.'] },
  { id: 'raid', icon: '💀', art: 95308449, hue: ['#ff7a59', '#2a0d0a'], to: 'journey', tab: 'raid', name: ['Kẻ Nuốt Trang', 'The Page Eater'], text: ['Trùm của tuần, 5 mặt. Bạn đánh nó bằng những bộ bài đã đưa bạn tới đích.', 'The boss of the week, with 5 faces. Fight it with the decks that won your runs.'] },
  { id: 'puzzles', icon: '♟️', art: 46130346, hue: ['#e3b04b', '#2c1d08'], to: 'journey', tab: 'puzzles', name: ['Cờ thế', 'Endgames'], text: ['24 thế trận, thắng ngay trong một lượt. Có gợi ý, có lời giải.', '24 positions to win in a single turn. With hints and solutions.'] },
  { id: 'daily', icon: '⏳', art: 57728570, hue: ['#8fd6a0', '#0d2c1d'], to: 'journey', tab: 'daily', name: ['Trang hôm nay', 'Page of the day'], text: ['Một chuyến đi mỗi ngày, ai cũng gặp đúng những thứ như nhau.', 'One run a day, the same for everybody.'] },
  { id: 'write', icon: '✒️', art: 44095762, hue: ['#6fd3e8', '#0b2734'], to: 'journey', tab: 'write', name: ['Tự viết trang', 'Write a page'], text: ['Tự chọn luật cho chuyến đi, rồi gửi mã 16 chữ cho bạn bè.', 'Choose the rules of a run and send a friend its 16-letter code.'] },
  { id: 'tales', icon: '🖋️', art: 23424603, hue: ['#d0833a', '#2c160a'], to: 'journey', tab: 'book', shelf: 'tales', name: ['Chuyện của bạn', 'Your tales'], text: ['Mỗi chuyến đi được chép lại thành một câu chuyện.', 'Every run is written down as a story.'] },
  { id: 'draft', icon: '🃏', art: 55144522, hue: ['#6fb7a5', '#0e2620'], to: 'draft', name: ['Bàn draft', 'Draft table'], text: ['Tám người chuyền tay các gói bài, rồi đấu cúp bằng bộ vừa nhặt.', 'Eight players pass packs around, then fight a cup with what they took.'] },
  { id: 'odd', icon: '🎲', art: 31036355, hue: ['#ff9bd0', '#380d26'], to: 'odd', name: ['Trò Lạ', 'Odd duel'], text: ['Mỗi ngày một luật kỳ cục. Thắng thì có tem dán album.', 'A strange rule every day. Win it for a stamp.'] },
  { id: 'lands', icon: '🗺️', art: 87430998, hue: ['#6fae4a', '#17301a'], to: 'free_duel', name: ['Đấu trên vùng đất', 'Duel in a land'], text: ['Đấu Tự Do giờ chọn được luật vùng đất và quyền năng của đối thủ.', 'Free Duel can use the law of a land and the power of the opponent.'] },
  { id: 'music', icon: '🎵', art: 48206762, hue: ['#ffe27a', '#33280a'], to: 'journey', tab: 'book', shelf: 'music', name: ['Hộp nhạc', 'Music box'], text: ['21 giai điệu. Tới vùng đất nào thì nghe lại được bài của vùng đó.', '21 tunes. Visit a land and its tune is yours to play again.'] },
];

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
