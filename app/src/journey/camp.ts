// Guests at the campfire: at a rest site in the lands another soul may already sit there with two offers of its own.
// Whatever is taken brings the player a little closer to it (bonds.ts). docs/journey/AI_MODIFY.md, "Guests".

import type { FightKind, Tier } from './types.ts';
import type { Text } from './world.ts';

const T = (vi: string, en: string): Text => ({ vi, en });

/** Chance of a guest at a rest site; at most one per land, nobody twice in a run. */
export const GUEST_CHANCE = 0.45;
/** Bond points for taking an offer / for just sitting together. */
export const OFFER_BOND = 3;
export const SIT_BOND = 7;

export interface CampGain {
  gold?: number;
  /** % of max LP */
  lp?: number;
  maxLp?: number;
  /** random cards get a mod of this tier */
  mods?: [n: number, tier: Tier];
  /** a card with a mod of this tier */
  card?: [base: number, tier: Tier];
  /** a relic to choose */
  relic?: true;
  /** a random sigil of this tier (0 to 2) */
  sigil?: number;
  curse?: true;
  /** a card reward like after this fight */
  reward?: FightKind;
  shards?: number;
}
export interface CampDeal extends CampGain {
  label: Text;
  /** what the guest says afterwards */
  after: Text;
  /** `good` with this chance, else `bad`, on top of the rest */
  odds?: { pct: number; good: CampGain; bad: CampGain };
}
export interface CampGuest {
  hello: Text;
  deals: [CampDeal, CampDeal];
}

export const GUESTS: Record<string, CampGuest> = {
  yugi: {
    hello: T('Bạn cũng không ngủ được à? Tôi còn thiếu đúng một mảnh ghép.', 'Cannot sleep either? I am one piece short of finishing this puzzle.'),
    deals: [
      { label: T('Cùng xếp hình tới sáng', 'Work on the puzzle till dawn'), lp: -15, mods: [2, 'B'], after: T('Xong rồi! Ơ, trời sáng rồi kìa.', 'Done! Oh, it is morning.') },
      { label: T('Xin một lá để nhớ', 'Ask for a card to remember him by'), card: [40640057, 'A'], after: T('Nó nhỏ thôi, nhưng nó sẽ đứng trước mặt bạn.', 'It is small, but it will stand in front of you.') },
    ],
  },
  jonouchi: {
    hello: T('Ê! Tung đồng xu không? Đồng này hai mặt khác nhau thật mà!', 'Hey! Flip a coin? This one really has two different sides!'),
    deals: [
      { label: T('Cược với cậu ấy', 'Take the bet'), gold: -100, odds: { pct: 55, good: { gold: 320 }, bad: {} }, after: T('Ha! Tôi chẳng bao giờ biết trước cả. Vui ở chỗ đó!', 'Ha! I never know how it lands. That is the fun!') },
      { label: T('Ăn chung tô mì', 'Share the noodles'), lp: 18, after: T('Chừa tôi cái trứng! ...Thôi, cho cậu đấy.', 'Leave me the egg! ...Fine, take it.') },
    ],
  },
  anzu: {
    hello: T('Lửa cháy theo nhịp đấy, bạn nghe không? Đứng lên nào!', 'The fire crackles in time, can you hear it? Up you get!'),
    deals: [
      { label: T('Nhảy một bài', 'Dance one song'), lp: -8, maxLp: 700, after: T('Khá lắm! Mai đau chân thì đừng trách tôi.', 'Not bad! Do not blame me for your legs tomorrow.') },
      { label: T('Nghe cô ấy kể chuyện', 'Listen to her stories'), lp: 22, after: T('...và thế là cả bốn đứa cùng bị phạt. Ngủ ngon nhé.', '...and so all four of us got detention. Sleep well.') },
    ],
  },
  kaiba: {
    hello: T('Lửa trại. Không có điện, không có mạng. Các ngươi sống kiểu gì vậy?', 'A campfire. No power, no network. How do you people live?'),
    deals: [
      { label: T('Bán cho hắn ít thời gian', 'Sell him some of your time'), gold: 260, maxLp: -400, after: T('Giao dịch xong. Ngươi vừa bán rẻ đấy.', 'Deal closed. You sold cheap, by the way.') },
      { label: T('Thuê hắn chỉnh bộ bài', 'Hire him to fix your deck'), gold: -120, mods: [1, 'A'], after: T('Lá này đáng ra phải thế này từ đầu.', 'That is what this card should have been from the start.') },
    ],
  },
  mai: {
    hello: T('Ngồi xuống đi cưng. Bộ bài của cưng trông tả tơi quá, để chị sửa cho.', 'Sit down, honey. Your deck looks a mess. Let me fix it up.'),
    deals: [
      { label: T('Để chị ấy trang điểm bộ bài', 'Let her dress up your deck'), mods: [3, 'C'], after: T('Đó, giờ thì ra đường được rồi.', 'There. Now you can be seen in public.') },
      { label: T('Vay chị ấy ít tiền', 'Borrow some money'), gold: 130, after: T('Không cần trả. Nhưng chị sẽ nhắc cả đời.', 'No need to pay it back. I will mention it for ever, though.') },
    ],
  },
  haga: {
    hello: T('Suỵt! Đừng dẫm! Nữ Hoàng của ta đang đi dạo.', 'Shh! Watch your feet! My Queen is out for a walk.'),
    deals: [
      { label: T('Nuôi giúp một cái trứng lạ', 'Look after a strange egg'), curse: true, relic: true, after: T('Hê hê. Nó không cắn đâu. Chắc thế.', 'Heh heh. It does not bite. Probably.') },
      { label: T('Đổi lấy một con bọ', 'Trade for a bug'), gold: -60, card: [91512835, 'A'], after: T('Cho nó ăn đúng giờ. Nó nhớ mặt đấy.', 'Feed her on time. She remembers faces.') },
    ],
  },
  kajiki: {
    hello: T('Bạn đường! Cá đang chín, vừa kịp lúc!', 'Friend! The fish is just done, right on time!'),
    deals: [
      { label: T('Ăn cho no', 'Eat your fill'), lp: 30, after: T('Ha ha! Xương thì để cho mèo!', 'Ha ha! Leave the bones for the cat!') },
      { label: T('Lặn tìm ngọc trai', 'Dive for pearls'), lp: -10, gold: 170, after: T('Nín thở được lâu đấy! Biển thích cậu rồi.', 'You can hold your breath! The sea likes you.') },
    ],
  },
  rebecca: {
    hello: T('Teddy bảo cậu đang bí. Teddy hiếm khi sai lắm.', 'Teddy says you are stuck. Teddy is rarely wrong.'),
    deals: [
      { label: T('Học một buổi với Teddy', 'Take a lesson from Teddy'), lp: -10, mods: [1, 'A'], after: T('Được bảy điểm. Teddy cho thêm nửa điểm vì cố gắng.', 'Seven out of ten. Teddy adds half a point for trying.') },
      { label: T('Chép bài vào sổ', 'Copy her notes'), shards: 15, after: T('Đừng chép cả lỗi chính tả của tớ chứ!', 'Do not copy my spelling mistakes too!') },
    ],
  },
  solomon: {
    hello: T('Ông mang theo ấm trà. Đi đâu ông cũng mang. Ngồi đi cháu.', 'I brought the teapot. I take it everywhere. Sit down.'),
    deals: [
      { label: T('Uống trà, ăn bánh', 'Tea and cakes'), lp: 12, maxLp: 300, after: T('Bánh này tám mươi năm tuổi. Công thức ấy, không phải cái bánh.', 'Eighty years old, this cake. The recipe, I mean.') },
      { label: T('Hỏi hàng dưới quầy', 'Ask what is under the counter'), gold: -110, relic: true, after: T('Đừng nói với ai là ông bán giá đó nhé.', 'Do not tell anyone I sold it at that price.') },
    ],
  },
  ishizu: {
    hello: T('Ta biết ngươi sẽ dừng ở đây. Ta đã chừa chỗ ngồi bên trái.', 'I knew you would stop here. I kept the seat on the left free.'),
    deals: [
      { label: T('Nhìn vào vòng cổ', 'Look into the necklace'), lp: -18, sigil: 1, after: T('Ngươi đã thấy rồi. Đừng kể cho ta, ta cũng thấy.', 'Now you have seen it. No need to tell me, I saw it too.') },
      { label: T('Nghe một lời khuyên', 'Hear some advice'), shards: 12, after: T('Mang ô theo. Ngày mai không mưa, nhưng cứ mang.', 'Take an umbrella. It will not rain tomorrow. Take it anyway.') },
    ],
  },
  judai: {
    hello: T('Oa, lửa trại! Có bánh mì trứng không? Không à? Vậy rút bài đi!', 'Whoa, a campfire! Any egg sandwiches? No? Then let us draw!'),
    deals: [
      { label: T('Rút lá may mắn cùng cậu ấy', 'Make a lucky draw with him'), reward: 'elite', after: T('Gotcha! Lá nào cũng là lá hay nếu mình tin nó!', 'Gotcha! Every card is a good one if you believe in it!') },
      { label: T('Ngủ một giấc thật đã', 'Take a really good nap'), lp: 25, after: T('Khò... khò... Kuri kuri... khò...', 'Zzz... kuri kuri... zzz...') },
    ],
  },
  shadi: {
    hello: T('Ngọn lửa này nặng đúng bằng không. Ta đã cân thử.', 'This fire weighs exactly nothing. I have checked.'),
    deals: [
      { label: T('Đặt tim lên cân', 'Put your heart on the scale'), maxLp: -800, sigil: 2, after: T('Nhẹ hơn ta tưởng. Đó là lời khen.', 'Lighter than I thought. That was praise.') },
      { label: T('Đặt túi vàng lên cân', 'Put your purse on the scale'), gold: -120, mods: [2, 'B'], after: T('Cán cân đã nghiêng về phía bộ bài.', 'The scale has tipped toward your deck.') },
    ],
  },
  pegasus: {
    hello: T('Tuyệt vời! Ta vừa định chiếu phim lên vách đá. Có nước nho nữa!', 'Fabulous! I was about to show a film on that cliff. There is grape juice!'),
    deals: [
      { label: T('Xem phim với hắn', 'Watch the film'), card: [42386471, 'A'], after: T('Suỵt, đoạn này hay! ...Cứ giữ lấy cô ấy, cô ấy thích cậu.', 'Shh, best part! ...Do keep her, she likes you.') },
      { label: T('Uống ly nước nho', 'Drink the grape juice'), lp: 14, gold: 60, after: T('Cạn ly! À, có đồng xu dưới đáy. Thói quen cũ của ta.', 'Cheers! Oh, coins at the bottom. An old habit of mine.') },
    ],
  },
  bakura: {
    hello: T('Lửa của ngươi sáng quá. Cả nghĩa địa dậy hết rồi.', 'Your fire is too bright. You woke the whole graveyard.'),
    deals: [
      { label: T('Đổi máu lấy báu vật', 'Trade blood for treasure'), lp: -25, relic: true, after: T('Đừng hỏi ta lấy nó từ mộ của ai.', 'Do not ask whose tomb it came from.') },
      { label: T('Đổ xúc xắc linh hồn', 'Roll the soul dice'), odds: { pct: 60, good: { sigil: 1 }, bad: { curse: true } }, after: T('Xúc xắc không gian lận. Ta thì có.', 'The dice do not cheat. I do.') },
    ],
  },
  marik: {
    hello: T('Tắt máy xe rồi. Ta chỉ ghé sưởi tay thôi, đừng làm lớn chuyện.', 'Engine is off. I am only here to warm my hands. Do not make a fuss.'),
    deals: [
      { label: T('Để hắn khắc lên bài', 'Let him carve your cards'), lp: -20, mods: [2, 'A'], after: T('Đau chứ? Mọi thứ đáng nhớ đều đau một chút.', 'It hurt? Things worth remembering always do, a little.') },
      { label: T('Im lặng nghe gió', 'Listen to the wind'), lp: 12, maxLp: 250, after: T('...Cảm ơn vì không hỏi gì.', '...Thanks for not asking.') },
    ],
  },
  phantom_duelist: {
    hello: T('Ta chỉ đi kiểm tra kệ sách. Ngươi làm ơn để lửa cách xa giấy ra.', 'I am only checking the shelves. Kindly keep that fire away from the paper.'),
    deals: [
      { label: T('Xin đọc trước một trang', 'Ask to read ahead'), shards: 20, after: T('Chỉ một trang. Và đừng gấp góc.', 'One page. And do not fold the corner.') },
      { label: T('Mượn một món trong kho', 'Borrow something from the archive'), gold: -90, curse: true, sigil: 2, after: T('Trễ hạn thì phạt. Ngươi thấy lời nguyền chưa? Đó là phí.', 'Late returns are fined. See the curse? That is the fee.') },
    ],
  },
};

/** Said when the player only sits down. */
const QUIET: Text[] = [
  T('Hai người ngồi nhìn lửa. Không ai nói gì, mà thấy dễ chịu.', 'You both watch the fire. Nobody says anything, and it feels good.'),
  T('Khói bay về phía bạn. Người kia đổi chỗ cho bạn.', 'The smoke drifts your way. Your guest swaps seats with you.'),
  T('Các bạn đếm sao. Tới bốn mươi thì cãi nhau vì đếm trùng.', 'You count stars together. At forty you argue about counting one twice.'),
  T('Bạn kể về trận thua ngớ ngẩn nhất của mình. Người kia kể một trận còn ngớ ngẩn hơn.', 'You tell of your silliest loss. Your guest knows a sillier one.'),
];
export const quietLine = (seed: number): Text => QUIET[Math.abs(seed) % QUIET.length];
