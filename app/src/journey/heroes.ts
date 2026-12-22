// The souls that guide a run: one power in every duel (env kind `soul`, P01..) and one rule outside duels (tune.ts).

import type { Text } from './world.ts';

export interface SoulDef {
  /** character id (picture) */
  id: string;
  /** env def of kind `soul` */
  power: string;
  name: string;
  /** when the name is not the same in English */
  name_en?: string;
  title: Text;
  /** the rule outside duels */
  gift: Text;
  /** the price of that rule, when it has one */
  cost?: Text;
  quote: Text;
  /** memory shards to wake it; 0 = there from the start. Beating the character as a boss wakes it for free. */
  price: number;
}

const T = (vi: string, en: string): Text => ({ vi, en });

export const SOULS: SoulDef[] = [
  {
    id: 'yugi', power: 'P01', name: 'Yugi', price: 0,
    title: T('Trái tim không bỏ cuộc', 'The heart that never folds'),
    gift: T('Mỗi phần thưởng lá bài được đổi 1 lần miễn phí.', 'Every card reward can be rolled again once for free.'),
    quote: T('Tin vào bộ bài đi. Nó cũng đang tin bạn đấy.', 'Trust the deck. It already trusts you.'),
  },
  {
    id: 'jonouchi', power: 'P02', name: 'Jonouchi', price: 0,
    title: T('Con bạc tốt bụng', 'The honest gambler'),
    gift: T('Trò chơi bóng tối và sòng bạc trả thêm 50%. Sự kiện may rủi dễ thắng hơn 15%.', 'Shadow games pay 50% more. Gambles in events are 15% likelier to go well.'),
    quote: T('Năm mươi năm mươi là tỉ lệ đẹp nhất đời tôi rồi!', "Fifty-fifty? Best odds I've ever had!"),
  },
  {
    id: 'anzu', power: 'P09', name: 'Anzu', price: 0,
    title: T('Người luôn cổ vũ', 'The one who cheers'),
    gift: T('Sau mỗi trận thắng hồi 5% LP tối đa.', 'Recover 5% of max LP after every won duel.'),
    quote: T('Thua cũng được, miễn là đứng dậy cùng nhau.', 'Losing is fine, as long as we get up together.'),
  },
  {
    id: 'kaiba', power: 'P03', name: 'Kaiba', price: 80,
    title: T('Chủ tịch', 'The chairman'),
    gift: T('Vàng rơi nhiều hơn 50%.', 'Fights give 50% more gold.'),
    cost: T('Nghỉ chân chỉ hồi một nửa.', 'Rest sites heal half as much.'),
    quote: T('Nghỉ ngơi là việc của kẻ có thời gian.', 'Resting is for people with time.'),
  },
  {
    id: 'mai', power: 'P04', name: 'Mai', price: 60,
    title: T('Nữ hoàng mặc cả', 'The queen of bargains'),
    gift: T('Mọi cửa hàng rẻ hơn 20%.', 'Every shop is 20% cheaper.'),
    quote: T('Đừng trả giá với tôi, cưng. Để tôi trả giá hộ.', "Don't haggle with me, honey. Let me haggle for you."),
  },
  {
    id: 'haga', power: 'P12', name: 'Haga', price: 60,
    title: T('Kẻ bới tổ', 'The one who digs up nests'),
    gift: T('Rương cổ vật xuất hiện nhiều hơn hẳn trên bản đồ.', 'Many more relic chests on the map.'),
    quote: T('Hê hê, chỗ nào ẩm thấp chỗ đó có đồ ngon.', 'Heh heh. Wherever it is damp, there is treasure.'),
  },
  {
    id: 'kajiki', power: 'P13', name: 'Kajiki', price: 60,
    title: T('Người của biển', 'The man of the sea'),
    gift: T('Nghỉ chân hồi thêm 20%.', 'Rest sites heal 20% more.'),
    quote: T('Nằm xuống nghe sóng đi. Sóng chữa được mọi thứ.', 'Lie down and hear the waves. They cure anything.'),
  },
  {
    id: 'rebecca', power: 'P14', name: 'Rebecca', price: 80,
    title: T('Thiên tài nhí', 'The child genius'),
    gift: T('Khi thêm modify, luôn có thêm 1 lựa chọn.', 'Always 1 more choice when you add a modifier.'),
    quote: T('Gấu Teddy đồng ý với tính toán của tớ.', 'Teddy agrees with my numbers.'),
  },
  {
    id: 'solomon', power: 'P16', name: 'Sugoroku', price: 90,
    title: T('Ông chủ tiệm bài', 'The shopkeeper'),
    gift: T('Cửa hàng nào cũng bán ấn ký, và bày thêm 1 lá.', 'Every shop sells a sigil and shows 1 more card.'),
    quote: T('Hàng này không bán. À mà thôi, cho cháu xem.', "This one's not for sale. Well... for you, maybe."),
  },
  {
    id: 'ishizu', power: 'P07', name: 'Ishizu', price: 100,
    title: T('Người thấy trước', 'The one who sees ahead'),
    gift: T('Ở ngã ba, được chọn trong nhiều hơn 1 vùng đất.', '1 more land to choose from at every crossroads.'),
    quote: T('Ta đã thấy lối này. Ngươi đi khá đấy.', 'I have seen this road. You walk it well.'),
  },
  {
    id: 'judai', power: 'P10', name: 'Judai', price: 100,
    title: T('Ngôi sao Slifer Đỏ', 'Star of Slifer Red'),
    gift: T('Tiệm Dung Hợp giảm nửa giá, Dung Hợp dễ gặp gấp đôi.', 'Fusion shops at half price, Polymerization shows up twice as often.'),
    quote: T('Gotcha! Ghép đại đi, biết đâu ra quái mạnh!', 'Gotcha! Just fuse them, who knows what comes out!'),
  },
  {
    id: 'shadi', power: 'P15', name: 'Shadi', price: 100,
    title: T('Người giữ cân', 'Keeper of the scales'),
    gift: T('Phần thưởng khế ước tăng 50%.', 'Contracts pay 50% more.'),
    quote: T('Lời hứa nặng hơn vàng. Ta đã cân thử.', 'A promise outweighs gold. I have weighed both.'),
  },
  {
    id: 'pegasus', power: 'P05', name: 'Pegasus', price: 120,
    title: T('Người đọc suy nghĩ', 'The mind reader'),
    gift: T('Mỗi lần chọn ấn ký có thêm 1 lựa chọn.', '1 more choice whenever you pick a sigil.'),
    cost: T('Bắt đầu với ít hơn 500 LP.', 'Start with 500 LP less.'),
    quote: T('Ồ, cậu định chọn cái bên trái, đúng không, cậu bé?', 'Oh, you were about to pick the left one, Yugi-boy?'),
  },
  {
    id: 'bakura', power: 'P06', name: 'Bakura', price: 120,
    title: T('Linh hồn chiếc vòng', 'Spirit of the Ring'),
    gift: T('Bắt đầu với một ấn ký cực hiếm.', 'Start with an epic sigil.'),
    cost: T('Và một lời nguyền.', 'And a curse.'),
    quote: T('Ta cho ngươi mượn sức mạnh. Lãi suất hơi cao.', 'I lend you power. The interest is steep.'),
  },
  {
    id: 'marik', power: 'P08', name: 'Marik', price: 120,
    title: T('Chủ nhân nỗi đau', 'Master of pain'),
    gift: T('Thiếu vàng ở cửa hàng thì trả bằng LP (10 LP cho 1 vàng).', 'Short of gold in a shop? Pay the rest in LP (10 LP for 1 gold).'),
    quote: T('Đau một chút thôi. Rồi ngươi sẽ có thứ ngươi muốn.', 'It only hurts a little. Then you get what you want.'),
  },
  {
    id: 'phantom_duelist', power: 'P11', name: 'Người Giữ Sách', name_en: 'The Keeper', price: 400,
    title: T('Kẻ viết lại số phận', 'The one who rewrites fate'),
    gift: T('Bắt đầu với một cổ vật hiếm.', 'Start with a rare relic.'),
    cost: T('Địch có thêm 10% LP.', 'Enemies have 10% more LP.'),
    quote: T('Ngươi đã đọc trang cuối rồi mà vẫn quay lại. Thú vị.', 'You have read the last page and still came back. Interesting.'),
  },
];

const byId = new Map(SOULS.map((s) => [s.id, s]));
export const soulDef = (id: string): SoulDef => byId.get(id) ?? SOULS[0];

export const soulName = (s: SoulDef, lang: 'vi' | 'en') => (lang === 'en' ? (s.name_en ?? s.name) : s.name);
