// Parcels: somebody on the road asks the player to carry a few cards to the end of the land. They are real cards of the deck until the
// boss has fallen; then the receiver waits at the gate. docs/journey/AI_MODIFY.md, "Parcels".

import type { CampGain } from './camp.ts';
import type { Text } from './world.ts';

const T = (vi: string, en: string): Text => ({ vi, en });

/** Chance that somebody asks, once per land (never in the last land of a chapter). */
export const PARCEL_CHANCE = 0.55;
/** What the receiver pays when cards are missing. */
export const LIGHT_PAY: CampGain = { gold: 50 };
/** The price of keeping a parcel. */
export const KEEP_PRICE: CampGain = { curse: true };

export interface ParcelDef {
  id: string;
  from: string;
  to: string;
  cards: number[];
  /** the sender hands it over */
  ask: Text;
  /** the receiver, with the parcel in hand */
  thanks: Text;
  /** the sender again, when the player keeps it */
  keep: Text;
  pay: CampGain;
}

const three = (id: number) => [id, id, id];

export const PARCELS: ParcelDef[] = [
  {
    id: 'dragons', from: 'kaiba', to: 'mokuba', cards: three(89631139), pay: { gold: 220 },
    ask: T('Đưa cho Mokuba. Ba lá. Ta đã đếm. Tới nơi ta sẽ đếm lại.', 'For Mokuba. Three cards. I counted them. I will count them again.'),
    thanks: T('Của anh hai! Anh ấy có nhắn gì không? ...Không à. Ừ, đúng là anh ấy rồi.', 'From my brother! Did he say anything? ...No? Yes, that is him.'),
    keep: T('Ta đếm lại rồi. Thiếu ba. Ta có luật sư, và luật sư của ta có trực thăng.', 'I counted again. Three short. I have lawyers. My lawyers have helicopters.'),
  },
  {
    id: 'limbs', from: 'solomon', to: 'yugi', cards: [7902349, 70903634, 44519536, 8124921], pay: { relic: true },
    ask: T('Đưa cho Yugi giúp ông. Hai tay, hai chân. Cái đầu ông để quên ở nhà. Chắc vậy.', 'Take these to Yugi for me. Two arms, two legs. I left the head at home. I think.'),
    thanks: T('Ông gửi à? Thiếu mất cái đầu... Ông cố tình đấy, ông muốn mình về thăm.', 'From Grandpa? The head is missing... He did that on purpose. He wants me to visit.'),
    keep: T('Cháu giữ thì cứ giữ. Nhưng đừng đi tìm cái đầu nhé. Ông nói thật đấy.', 'Keep them, then. Just do not go looking for the head. I mean it.'),
  },
  {
    id: 'larva', from: 'haga', to: 'ryuzaki', cards: three(87756343), pay: { mods: [2, 'B'] },
    ask: T('Quà sinh nhật cho Ryuzaki! Đừng lắc. Chúng nó đang ngủ. Đừng... ĐỪNG LẮC!', 'A birthday present for Ryuzaki! Do not shake it. They are asleep. Do not... DO NOT SHAKE IT!'),
    thanks: T('Haga gửi thì chỉ có sâu. Khoan, nó đục cả lỗ thở à? Thằng này cũng có tâm đấy.', 'From Haga, so it is bugs. Wait, he made air holes? He does have a heart.'),
    keep: T('Ngươi giữ chúng? Vậy cho ăn lá dâu ngày ba bữa. Hát ru nữa. Bè trầm.', 'You keep them? Mulberry leaves, three times a day. And a lullaby. In a low voice.'),
  },
  {
    id: 'fish', from: 'kajiki', to: 'solomon', cards: three(90337190), pay: { lp: 40, maxLp: 300 },
    ask: T('Cá tươi cho ông cụ tiệm bài! Nhanh chân lên, nó chỉ tươi tới hết vùng này thôi!', 'Fresh fish for the old man at the card shop! Hurry, it is only fresh as far as the next gate!'),
    thanks: T('Cá của Kajiki! Để ông nấu. Ngồi xuống đây ăn một bát rồi hãy đi, ông không hỏi đâu, ông bảo.', 'Fish from Kajiki! I will cook. Sit down and eat first. That was not a question.'),
    keep: T('Cậu ăn luôn rồi à? Ha ha! ...Sống hả? Cả ba con?', 'You ate them? Ha ha! ...Raw? All three?'),
  },
  {
    id: 'toon', from: 'pegasus', to: 'rebecca', cards: three(15259703), pay: { shards: 25 },
    ask: T('Truyện tranh cho cô bé Rebecca. Bản có chữ ký. Nếu nó cười thì cứ cười lại, cho phải phép.', 'Comics for little Rebecca. Signed copies. If they laugh, laugh back. It is only polite.'),
    thanks: T('Truyện mới! Teddy đọc trước, rồi tới tớ. Ơ, trang 12 vừa nháy mắt với Teddy.', 'New comics! Teddy reads first, then me. Oh, page 12 just winked at Teddy.'),
    keep: T('Ồ, cậu cũng là fan! Đừng đọc trên giường. Chúng nhảy lên nệm đấy.', 'Oh, a fellow fan! Do not read them in bed. They jump on the mattress.'),
  },
  {
    id: 'note', from: 'jonouchi', to: 'mai', cards: three(88819587), pay: { mods: [1, 'A'] },
    ask: T('Đưa cho Mai giùm. Đừng nói là của tôi. Nói là của Honda. Khoan, ĐỪNG nói là của Honda!', 'Give this to Mai. Do not say it is from me. Say it is from Honda. Wait, do NOT say Honda!'),
    thanks: T('Của Jonouchi. Khỏi chối, gói quà mà dùng băng keo điện thì chỉ có cậu ta.', 'From Jonouchi. Do not deny it. Nobody else wraps a present in duct tape.'),
    keep: T('Ê, cậu giữ luôn hả? Vậy tôi nói với Mai là... thôi, tôi không nói gì hết. Trời ơi.', 'Hey, you kept it? Then I will tell Mai that... no, I will not tell her anything. Oh man.'),
  },
  {
    id: 'uncles', from: 'bonz', to: 'bakura', cards: three(32274490), pay: { sigil: 1 },
    ask: T('Ba ông bác của ta. Họ đi nghỉ mát ở chỗ Bakura. Họ ít nói, nhưng thích ngắm cảnh.', 'My three uncles. They are going on holiday at Bakura\'s. They say little, but they like the view.'),
    thanks: T('Ba ông bác? Được, ta còn phòng trống. Nhiều phòng trống là khác.', 'Three uncles? Fine, I have a free room. I have a great many free rooms.'),
    keep: T('Họ bảo ở với ngươi vui hơn. Họ gõ hàm ba tiếng, thế là vui.', 'They say it is more fun with you. Three clicks of the jaw, that means fun.'),
  },
  {
    id: 'corners', from: 'arkana', to: 'strings', cards: [46986414, 46986414], pay: { gold: 180 },
    ask: T('Hai Pháp Sư cho Strings. Cắt góc? Không, không. Đó là... thiết kế. Cầm đúng chiều nhé.', 'Two Magicians for Strings. Cut corners? No, no. That is... design. Hold them the right way up.'),
    thanks: T('... (Strings nhận gói bài, cúi đầu, rồi dúi vào tay bạn một nắm tiền ấm.)', '... (Strings takes the parcel, bows, and presses some warm coins into your hand.)'),
    keep: T('Ngươi giữ chúng? Vậy là ngươi hiểu nghệ thuật. Hoặc ngươi là kẻ cắp. Ta quý cả hai.', 'You keep them? Then you understand art. Or you are a thief. I like both.'),
  },
  {
    id: 'quiz', from: 'chronos', to: 'judai', cards: three(5990062), pay: { reward: 'elite' },
    ask: T('Bài kiểm tra bù cho cậu Judai! Ba tờ! Đừng để cậu ta giả vờ là không nhận được, nhớ đấy!', 'Make-up tests for Signor Judai! Three of them! And do not let him pretend they got lost!'),
    thanks: T('Kiểm tra bù?! Sao cậu không làm rơi giữa đường giùm tớ... Thôi, rút bài cho đỡ buồn!', 'Make-up tests?! You could have lost them on the way... Fine, let us draw a card and feel better!'),
    keep: T('Cậu tự làm luôn rồi à? Bốn điểm. Giáo sư vẫn chấm vào sổ của cậu Judai.', 'You did them yourself? Four points. They still go on Signor Judai\'s record.'),
  },
  {
    id: 'serpents', from: 'ishizu', to: 'odion', cards: [28649820, 28649820], pay: { maxLp: 900 },
    ask: T('Đưa cho Odion. Ngươi sẽ giao tới nơi. Ta đã thấy rồi. Ta cũng thấy một kết cục khác.', 'Take this to Odion. You will deliver it. I have seen it. I have seen the other ending too.'),
    thanks: T('Tiểu thư gửi sao. Dây buộc vẫn còn nguyên. Ta sẽ nhớ điều đó về ngươi.', 'From my lady. The string is still tied. I will remember that about you.'),
    keep: T('Vậy ra là kết cục kia. Ta đã chuẩn bị sẵn gói thứ hai.', 'The other ending, then. I had a second parcel ready.'),
  },
  {
    id: 'brothers', from: 'manjoume', to: 'chronos', cards: [42941100, 12482652, 79335209], pay: { gold: 160, shards: 10 },
    ask: T('Mang ba đứa này đi đâu cũng được. Càng xa càng tốt. Không, chúng nó KHÔNG phải của tôi!', 'Take these three anywhere. The further the better. No, they are NOT mine!'),
    thanks: T('Mamma mia! Đem ba thứ này ra khỏi lớp của giáo sư ngay! ...Đây, tiền xe về.', 'Mamma mia! Take these things out of my classroom at once! ...Here, for the bus.'),
    keep: T('Cậu giữ chúng nó á? Tối đứa vàng hay kể chuyện. ...Cho tôi thăm chủ nhật nhé.', 'You are keeping them? The yellow one tells stories at night. ...Can I visit on Sundays?'),
  },
  {
    id: 'dice', from: 'duke', to: 'jonouchi', cards: [3549275, 3549275], pay: { gold: 200 },
    ask: T('Hàng mẫu cho Jonouchi: hũ xúc xắc. Cậu ta sẽ lắc. Tránh xa ra khi cậu ta lắc.', 'Samples for Jonouchi: jars full of dice. He will shake them. Stand well back when he does.'),
    thanks: T('Đồ chơi mới của Duke! Để tôi lắc thử một cái... Ui da! Đáng tiền thật.', 'A new toy from Duke! Let me shake it once... Ouch! Worth every coin.'),
    keep: T('Cậu giữ hả? Vậy cậu là khách thử nghiệm. Điền phiếu khảo sát giúp tôi nhé.', 'You kept them? Then you are my test group. Please fill in the survey.'),
  },
  {
    id: 'kuri', from: 'phantom_duelist', to: 'yugi', cards: three(40640057), pay: { sigil: 1 },
    ask: T('Ba con này đi lạc vào sách của ta. Ngoài cổng có người chờ chúng. Chúng hay kêu đêm.', 'These three got lost in my book. Somebody waits for them at the gate. They are noisy at night.'),
    thanks: T('Kuri kuri! Mấy đứa đi đâu cả tháng nay thế? ...Trong một cuốn sách à?', 'Kuri kuri! Where have you been all month? ...In a book?'),
    keep: T('Tùy bạn. Ta sẽ sửa đoạn này thành "đi lạc lần nữa".', 'As you like. I will change this part to "got lost again".'),
  },
];

const byId = new Map(PARCELS.map((p) => [p.id, p]));
export const parcelDef = (id: string) => byId.get(id);

/** Cards of the parcel were lost on the way. */
export const LIGHT = T('Hộp nhẹ hơn tôi tưởng. Thôi, cảm ơn vì đã mang tới đây.', 'It is lighter than I expected. Well, thanks for bringing it this far.');
