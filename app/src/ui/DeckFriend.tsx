// "Bộ bài mới": an empty deck, or one built by a duelist from the player's own cards (utils/deckFor.ts).
import React, { useMemo, useState } from 'react';
import type { CardEntry, DeckData } from '../types';
import type { CatalogIndex } from '../utils/deckRules';
import { getCardLimit, getOwnedCountForArtId } from '../utils/deckRules';
import { audio } from '../utils/audio';
import { missingPic } from '../utils/missingPic';
import { getCube } from '../draft/data';
import { tasteOf } from '../draft/cup';
import { WRITERS } from '../mail/letters';
import { buildFor, type OwnedCard } from '../utils/deckFor';
import { handOdds } from '../utils/openingHand';
import { Portrait } from './icons';
import { shortName } from './Mailbox';
import { handCard, TestHand } from './TestHand';
import { say, tr, type Lang } from './JourneyLands';

const T = (vi: string, en: string) => ({ vi, en });
/** What they say about the deck they hand over. */
const WORDS: Record<string, { vi: string; en: string }> = {
  anzu: T('Nhiều Tiên, thêm vài lá cho dễ thở. Đánh bài cũng phải thở chứ.', 'Plenty of Fairies and some room to breathe. Duelists need to breathe too.'),
  honda: T('Chiến Binh, Chiến Binh, rồi thêm Chiến Binh. Hết.', 'Warriors, Warriors, and then more Warriors. The end.'),
  mokuba: T('Em xếp rồng cho giống anh hai. Anh ấy mà thấy chắc sửa lại hết.', 'I used dragons, just like my brother. He would change all of it.'),
  ryuzaki: T('Khủng long đứng trước. Mấy thứ khác tự biết đường mà tránh.', 'Dinosaurs go first. Everything else had better move.'),
  haga: T('Hi hi hi. Càng nhiều chân càng tốt.', 'Hee hee hee. The more legs, the better.'),
  kajiki: T('Tôi chỉ nhặt những lá còn mặn mùi biển.', 'I only picked cards that still smell of salt.'),
  bonz: T('Toàn kẻ đã chết một lần. Chúng chẳng còn sợ gì nữa.', 'They have all died once. Nothing scares them now.'),
  panik: T('Ta xếp trong bóng tối. Có lộn lá nào thì cũng tại ngươi bật đèn.', 'I built it in the dark. Any mistake is your fault for turning on the light.'),
  mai: T('Nhanh, đẹp, có móng vuốt. Giống tôi.', 'Fast, pretty, with claws. Like me.'),
  keith: T('Máy móc. Không mệt, không sợ, không đòi chia tiền.', 'Machines. Never tired, never scared, never ask for a cut.'),
  espa_roba: T('Tôi đọc thấy bộ này trong đầu cậu từ trước rồi. Các em tôi làm chứng.', 'I read this deck in your mind beforehand. My brothers are witnesses.'),
  paradox: T('Ta chọn một nửa, em ta chọn một nửa. Đừng hỏi nửa nào tốt.', 'I chose one half, my brother the other. Do not ask which half is good.'),
  jonouchi: T('Có sức, có liều, có tình bạn. Thua thì tại xúc xắc!', 'Muscle, guts and friendship. If it loses, blame the dice!'),
  pegasus: T('Ta chọn theo tranh vẽ. Lá nào đẹp thì mạnh, nguyên tắc nghệ thuật đấy.', 'I chose by the pictures. A beautiful card is a strong card, that is art.'),
  arkana: T('Pháp sư bóng tối cả. Mỗi lá sờn một góc, cho dễ nhận ra. Bạn hiểu mà.', 'Dark magicians, all of them. Each with one worn corner, to know them by. You understand.'),
  strings: T('... (Bộ bài được xếp ngay ngắn đến mức đáng sợ.)', '... (The deck is stacked so neatly that it is scary.)'),
  bakura: T('Ác quỷ cả đấy. Ta để lẫn một linh hồn vào trong, xem ngươi có tìm ra không.', 'Fiends, every one. I hid a soul among them. See if you can find it.'),
  odion: T('Nhiều bẫy hơn người ta khuyên. Vẫn ít hơn ta muốn.', 'More traps than people advise. Fewer than I would like.'),
  ishizu: T('Ta đã thấy ngươi thắng với bộ này. Ta không nói là trận nào.', 'I have seen you win with this deck. I will not say which duel.'),
  marik: T('Bộ này làm đau người ngồi đối diện. Đôi khi làm đau cả người cầm.', 'This deck hurts whoever sits across from you. Sometimes it hurts its owner.'),
  rebecca: T('Thủ thật chắc rồi đốt từ từ. Teddy đã kiểm tra hai lần.', 'Hold the line, burn them slowly. Teddy checked it twice.'),
  duke: T('Lá nào tôi cũng tung xúc xắc mà chọn. Kết quả đẹp bất ngờ.', 'I rolled a die for every card. It came out surprisingly well.'),
  lumis: T('LUMIS: Ta chọn quỷ mạnh. UMBRA: Ta chọn quỷ hợp với mặt nạ.', 'LUMIS: I chose strong fiends. UMBRA: I chose fiends that suit a mask.'),
  kaiba: T('Rồng. Sức mạnh. Phần còn lại để rồng có chỗ đứng.', 'Dragons. Power. The rest is there to give the dragons a place to stand.'),
  solomon: T('Toàn những lá ông từng bán. Ông nhớ từng lá một, kể cả giá.', 'I have sold every one of these. I remember them all, and the prices.'),
  shadi: T('Ánh sáng một bên, bóng tối một bên. Cân không lệch.', 'Light on one side, darkness on the other. The scales are even.'),
  yugi: T('Pháp sư, và những lá biết chờ đúng lúc. Hãy tin chúng.', 'Magicians, and cards that know how to wait for their moment. Trust them.'),
  misawa: T('Tỉ lệ này là tối ưu. Phần chứng minh dài sáu trang, tôi có mang theo.', 'This ratio is optimal. The proof is six pages long. I brought it with me.'),
  manjoume: T('Đúng kiểu Sấm Sét. Không có con Ojama nào trong đó. KHÔNG CÓ!', 'Pure Thunder. There is no Ojama in it. There is NOT!'),
  chronos: T('Máy cổ đại, hàng tuyển của giáo sư! Đừng để sinh viên khác thấy.', "Ancient machines, the professor's own selection! Do not let the other students see."),
  judai: T('Rút lá nào cũng vui! Còn kết hợp ra sao thì... từ từ tính, he he.', 'Every draw is fun! How they work together... we will figure it out, heh.'),
  phantom_duelist: T('Bộ bài ta nhớ được từ năm 2005. Có vài lá đã phai.', 'The deck I remember from 2005. A few of the cards have faded.'),
};

export const DeckFriend: React.FC<{
  lang: Lang;
  idx: CatalogIndex;
  cards: readonly CardEntry[];
  inventory: Record<string, number>;
  allowForbidden: boolean;
  decks: number;
  onDone: (d: Pick<DeckData, 'name' | 'main' | 'extra'>) => void;
  onClose: () => void;
}> = ({ lang, idx, cards, inventory, allowForbidden, decks, onDone, onClose }) => {
  const L = say(lang);
  const [who, setWho] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [testing, setTesting] = useState(false);
  const cube = useMemo(() => getCube(cards), [cards]);
  // one entry for every artwork: a deck counts copies of the artwork, the rules count the card
  const box = useMemo(() => {
    const out: OwnedCard[] = [];
    for (const c of cards) {
      const limit = getCardLimit(c, allowForbidden);
      if (!limit) continue;
      for (const art of [c.id, ...(c.alt_ids ?? [])]) {
        const n = getOwnedCountForArtId(art, inventory);
        if (n) out.push({ art, id: c.rule_alias, copies: Math.min(limit, n), type: c.type, level: c.level, atk: c.atk, def: c.def, race: c.race, attribute: c.attribute });
      }
    }
    return out;
  }, [cards, inventory, allowForbidden]);
  const built = useMemo(() => (who ? buildFor(cube, tasteOf(cube, who), box) : null), [who, cube, box]);
  const few = useMemo(() => box.reduce((s, c) => s + c.copies, 0) < 160, [box]);
  const hand = useMemo(() => built?.main.flatMap((id) => { const c = idx.byAnyId.get(id); return c ? [handCard(c, lang, id)] : []; }) ?? [], [built, idx, lang]);
  const groups = useMemo(() => {
    const n = new Map<number, number>();
    for (const id of built?.main ?? []) n.set(id, (n.get(id) ?? 0) + 1);
    return [...n];
  }, [built]);
  const count = (k: string) => hand.filter((c) => c.kind === k).length;
  const good = built && hand.length ? handOdds(hand, 6).good : 0;
  const called = name.trim() || (who ? L(`${shortName(who, lang)} xếp`, `By ${shortName(who, lang)}`) : `Goat Deck ${decks + 1}`);
  const star = built?.star !== undefined ? idx.byAnyId.get(built.star) : undefined;
  const pick = (id: string) => {
    audio.playSfx('card_flip');
    setWho(id === who ? null : id);
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 60 }} onClick={onClose}>
      <div className="stone-panel gold-frame u-modal land-win df" role="dialog" aria-label={L('Bộ bài mới', 'New deck')} onClick={(e) => e.stopPropagation()}>
        <div className="u-modal-head lp-head">
          <span className="gold-title">{L('Bộ bài mới', 'New deck')}</span>
          <small>{L('Nhờ ai đó xếp hộ từ kho bài của bạn, hoặc bắt đầu với bộ trống.', 'Ask somebody to build it from your own cards, or start with an empty one.')}</small>
          <button className="btn-stone lp-x" aria-label={L('Đóng', 'Close')} data-friend="close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="df-main">
          <div className="df-left">
            <div className="df-people">
              {WRITERS.map((w) => (
                <button key={w.id} className={who === w.id ? 'on' : ''} aria-pressed={who === w.id} aria-label={shortName(w.id, lang)} data-friend={w.id} onClick={() => pick(w.id)}>
                  <Portrait id={w.id} />
                </button>
              ))}
            </div>
            <div className="df-name">
              <input className="input-stone" value={name} maxLength={28} placeholder={called} aria-label={L('Tên bộ bài', 'Deck name')} onChange={(e) => setName(e.target.value)} />
              <button
                className="btn-gold"
                data-friend="take"
                onClick={() => {
                  audio.playSfx('confirm');
                  const ref = (id: number) => ({ id, finish: 'normal' as const });
                  onDone({ name: called, main: (built?.main ?? []).map(ref), extra: (built?.extra ?? []).map(ref) });
                }}
              >
                {who ? L('Lấy bộ này', 'Take this deck') : L('Tạo bộ trống', 'Empty deck')}
              </button>
            </div>
          </div>
          {built && who ? (
            <div className="df-deck">
              <div className="df-say">
                <Portrait id={who} />
                <p>
                  {who !== 'lumis' && <b>{shortName(who, lang)}</b>} {tr(WORDS[who], lang)}
                </p>
              </div>
              <div className="df-cards" key={who}>
                {groups.map(([id, n], i) => (
                  <span key={id} title={idx.byAnyId.get(id)?.[lang === 'vi' ? 'name_vi' : 'name_en']} style={{ '--i': i } as React.CSSProperties} data-star={id === built.star ? 1 : undefined}>
                    <img src={`goat://pics/${id}.jpg`} alt="" draggable={false} onError={missingPic} />
                    {n > 1 && <em>×{n}</em>}
                  </span>
                ))}
              </div>
              <div className="df-foot">
                <p>
                  {hand.length < 40
                    ? L(`Kho của bạn mới đủ ${hand.length} lá hợp lệ. Mở thêm pack rồi nhờ lại nhé.`, `Your box has only ${hand.length} fitting cards. Open more packs and ask again.`)
                    : (
                      <>
                        {L(`${count('m')} quái, ${count('s')} phép, ${count('t')} bẫy.`, `${count('m')} monsters, ${count('s')} Spells, ${count('t')} Traps.`)} {L('Tay đầu chơi được', 'Playable first hand')} <b>{Math.round(good * 100)}%</b>.
                        {star && <> {L('Ngôi sao', 'Star')}: <b>{lang === 'vi' ? star.name_vi : star.name_en}</b>.</>}
                      </>
                    )}
                </p>
                <button className="btn-stone" data-friend="hand" disabled={hand.length < 6} onClick={() => (audio.playSfx('click'), setTesting(true))}>
                  {L('Thử tay', 'Test hand')}
                </button>
              </div>
            </div>
          ) : (
            <div className="df-none">
              <p>{L('Chạm vào một người. Ai cũng xếp theo gu của riêng họ, và chỉ dùng bài bạn đang có.', 'Touch somebody. They all build after their own taste, and only with cards you own.')}</p>
              {few && <p><small>{L('Kho của bạn còn ít bài nên bây giờ ai xếp cũng na ná nhau. Càng có nhiều bài, mỗi người càng khác.', 'Your box is still small, so for now their decks look alike. The more cards you own, the more they differ.')}</small></p>}
            </div>
          )}
        </div>
      </div>
      {testing && <div onClick={(e) => e.stopPropagation()}><TestHand lang={lang} deck={hand} onClose={() => setTesting(false)} /></div>}
    </div>
  );
};
