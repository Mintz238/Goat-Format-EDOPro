/**
 * "Chuyện của bạn" (Your tales): the book writes itself, so every run becomes a page of it.
 *
 * run.ts notes what happens (`run.log`); when the run ends, meta.ts keeps the moments worth telling as a `Tale`.
 * `tellTale` turns a tale into prose. Nothing of the text is saved, only the moments: the same tale always reads the
 * same way (its seed picks the sentences) and it can be read in the other language later.
 */

import { derivedRng, type Rng } from './rng.ts';
import { soulDef, soulName } from './heroes.ts';
import { relicDef } from './relics.ts';
import { byeOf } from './story.ts';
import { parcelDef } from './parcels.ts';
import { puzzleDef } from './puzzles.ts';
import { chapterDef, regionDef, type Text } from './world.ts';
import { wonderDef } from './wonders.ts';
import type { JourneyData, JourneyRun, Moment } from './types.ts';

export type Lang = 'vi' | 'en';

export interface Tale {
  seed: number;
  at: string;
  /** '' for the classic journey */
  chapter: string;
  soul?: string;
  level?: number;
  daily?: string;
  won: boolean;
  /** how it ended: 'win', 'duel' (lost), anything else: given up */
  end: string;
  floor: number;
  /** who ended it, or the last one beaten */
  foe?: string;
  turns: number;
  duels: number;
  /** the card the winner kept */
  stolen?: number;
  /** the most modified card of the deck: it gets a picture */
  hero?: number;
  lands: { r: string; f: number; boss: string }[];
  log: Moment[];
}

export interface TalePart {
  /** card picture and face at the head of the paragraph */
  art: number;
  face: string;
  head: string;
  text: string;
}
export interface TalePage {
  title: string;
  lead: string;
  parts: TalePart[];
  end: string;
}

/** Tales that are kept, newest first. */
export const TALES_KEPT = 12;
const LANDS_TOLD = 7;

const T = (vi: string, en: string): Text => ({ vi, en });

// ---------------------------------------------------------------- the sentences

const TITLES: Record<'won' | 'lost' | 'gaveup' | 'tower', Text[]> = {
  won: [
    T('Ngày {foe} cúi đầu', 'The Day {foe} Bowed'),
    T('Một Trang Không Ai Dám Xé', 'A Page Nobody Dares to Tear'),
    T('{soul} và Kẻ Đi Cùng', '{soul} and Company'),
    T('Chuyện Kể Về Lá {card}', 'The Tale of {card}'),
    T('{duels} Trận và Một Cái Kết Đẹp', '{duels} Duels and a Good Ending'),
    T('Tới Nơi Rồi, Lạ Chưa', 'They Made It, Oddly Enough'),
  ],
  lost: [
    T('{foe} và Dòng Cuối', '{foe} and the Last Line'),
    T('Dừng Ở Tầng {floor}', 'Stopped on Floor {floor}'),
    T('Gần Được Rồi', 'So Close'),
    T('Đêm {foe} Cười To', 'The Night {foe} Laughed'),
    T('Lần Sau Mang Thêm Bẫy', 'Bring More Traps Next Time'),
    T('Mực Đổ Ở Tầng {floor}', 'Spilled Ink on Floor {floor}'),
  ],
  gaveup: [T('Trang Bỏ Dở', 'An Unfinished Page'), T('Người Viết Đi Uống Nước', 'The Writer Went for a Drink')],
  tower: [T('{floor} Tầng Không Thang Máy', '{floor} Floors and No Lift'), T('Tháp Vẫn Còn Cao', 'The Tower Goes On')],
};

const LEADS: Text[] = [
  T('{chapter}. Bạn mở cửa, {soul} bước vào trước.', '{chapter}. You open the door and {soul} walks in first.'),
  T('Chuyện bắt đầu ở {chapter}, với một bộ bài còn thơm mùi giấy mới và {soul} đi bên cạnh.', 'It begins in {chapter}, with a deck that still smells of new paper and {soul} at your side.'),
  T('Sách mở ra ở {chapter}. {soul} hỏi bạn có chắc không. Bạn nói chắc.', 'The book opens at {chapter}. {soul} asks if you are sure. You say you are.'),
  T('Đây là chuyện xảy ra ở {chapter}, chép lại đúng như ta thấy.', 'This is what happened in {chapter}, written down as I saw it.'),
];
const DARK_LEAD: Text[] = [
  T('Trời tối hơn thường lệ, Bóng Tối {level}. Bạn vẫn đi.', 'It is darker than usual, Darkness {level}. You go anyway.'),
  T('Bóng Tối {level}. Người tỉnh táo sẽ mang đèn. Bạn mang bài.', 'Darkness {level}. A sensible person brings a lamp. You brought cards.'),
];
const CLASSIC_LEAD = T('Đường Xưa. Không linh hồn, không luật lạ, chỉ có bạn và hai mươi bốn tầng.', 'The Old Road. No soul, no strange laws, only you and twenty-four floors.');

const ENTER: Record<string, Text> = {
  forest: T('Rừng đầy trứng, và quả nào cũng nhúc nhích.', 'The forest is full of eggs, and every one of them moves.'),
  sea: T('Nước lên tới mắt cá ngay từ tầng đầu.', 'The water stands ankle-deep from the first floor on.'),
  canyon: T('Hẻm núi rung lên mỗi khi có gì đó to bước qua. Có rất nhiều thứ to.', 'The canyon shakes whenever something big walks by. There are many big things.'),
  sky: T('Lên tới mây thì gió giật phăng mất mũ của bạn. Trước đó bạn không đội mũ.', 'Up in the clouds the wind takes your hat. You were not wearing one.'),
  graveyard: T('Nghĩa địa mở cửa đón khách. Khách cũ đứng xếp hàng chào.', 'The graveyard is open to visitors. The earlier ones line up to say hello.'),
  factory: T('Nhà máy chạy ba ca. Không ai biết nó làm ra cái gì.', 'The factory runs three shifts. Nobody knows what it makes.'),
  toon: T('Ở đây mọi thứ đều cười, kể cả cái đe đang rơi.', 'Everything smiles here, even the falling anvil.'),
  tomb: T('Cát chui vào giày, vào tay áo, vào giữa các lá bài.', 'Sand gets into your shoes, your sleeves and between your cards.'),
  maze: T('Bạn rẽ trái bốn lần và về đúng chỗ cũ. Mê cung vỗ tay.', 'You turn left four times and are back where you started. The maze applauds.'),
  casino: T('Sòng bạc cho bạn một ly nước miễn phí. Đó là thứ miễn phí cuối cùng.', 'The casino offers you a free drink. It is the last free thing there.'),
  shadow: T('Đèn tắt. Không phải bạn tắt.', 'The light goes out. It was not you.'),
  tower: T('Tháp Kaiba có thang máy, nhưng chỉ dành cho Kaiba.', 'Kaiba Tower has a lift, but it is for Kaiba only.'),
  academy: T('Trường học bắt bạn ký tên vào sổ đi trễ trước khi cho vào.', 'The school makes you sign the late book before it lets you in.'),
  theatre: T('Người soát vé cưa đôi tấm vé của bạn. Cả bàn tay bạn suýt đi theo.', 'The usher saws your ticket in half, and very nearly your hand.'),
  pharaoh: T('Cung điện im lặng tới mức nghe được tiếng bài chạm nhau.', 'The court is so quiet that you hear the cards touch.'),
  void: T('Từ đây giấy trắng. Bạn đi tới đâu, chữ hiện ra tới đó.', 'From here on the paper is blank. The words appear where you step.'),
};
const AGAIN: Text[] = [
  T('Lại là {land}. Lần này bạn biết đường.', '{land} again. This time you know the way.'),
  T('{land} trông vẫn thế, chỉ có mọi thứ mạnh hơn.', '{land} looks the same, only stronger.'),
  T('Thêm một lần {land}.', '{land}, once more.'),
];
const QUIET: Text[] = [
  T('Vùng này trôi qua êm. Ta ngáp một cái và lật trang.', 'This land goes by quietly. I yawn and turn the page.'),
  T('Chẳng có gì đáng chép giữa đường.', 'Nothing on the way was worth the ink.'),
  T('Mọi việc suôn sẻ tới mức đáng ngờ.', 'Everything goes suspiciously well.'),
];
const SKIPPED: Text[] = [
  T('Sau đó là {n} vùng đất nữa. Tay ta mỏi, nên chép gọn: bạn đi qua hết.', 'Then come {n} more lands. My hand is tired, so in short: you got through them all.'),
  T('{n} vùng đất tiếp theo ta đọc rồi, và bạn thắng cả. Bỏ qua cho nhanh.', 'I have read the next {n} lands and you win them all. Let us skip ahead.'),
];

const SKIPPED_ONE = T('Sau đó là một vùng đất nữa mà ta lỡ làm đổ trà lên. Bạn đi qua được, ta nhớ thế.', 'Then comes a land I spilled my tea on. You got through it, as I recall.');

const SAY: Record<string, Text[]> = {
  first: [
    T('Người đầu tiên chặn đường là {foe}. Mất {turns} lượt.', 'The first to stand in the way is {foe}. It takes {turns} turns.'),
    T('{foe} được đấu trận mở màn, và cũng là người đầu tiên về nhà.', '{foe} gets the opening duel, and is the first to go home.'),
    T('Trận đầu gặp {foe}. Bài còn cứng, tay còn run, vẫn thắng.', 'The first duel is against {foe}. Stiff cards, shaky hands, still a win.'),
  ],
  narrow: [
    T('Trước {foe}, bạn còn đúng {lp}% máu lúc lá bài cuối rơi xuống.', 'Against {foe} you have {lp}% of your LP left when the last card falls.'),
    T('{foe} chỉ cần thêm một đòn nữa thôi. Đòn đó không tới.', '{foe} needed one more hit. It never came.'),
    T('Thắng {foe} với {lp}% máu. Bạn gọi đó là tính toán. Ta không sửa lại.', 'You beat {foe} with {lp}% LP. You call it planning. I let that stand.'),
    T('Có một lúc, trước {foe}, ta đã viết sẵn chữ "thua". Ta phải gạch đi.', 'For a moment, against {foe}, I had already written "lost". I had to cross it out.'),
    T('{foe} đã đứng dậy ăn mừng khi máu bạn còn {lp}%. Hơi sớm.', '{foe} was already celebrating when you had {lp}% left. A bit early.'),
  ],
  fast: [
    T('{foe} chưa kịp giới thiệu xong thì trận đấu đã hết: {turns} lượt.', '{foe} was still doing introductions when it ended: {turns} turns.'),
    T('Trận với {foe} dài {turns} lượt. Ta chấm mực xong thì không còn gì để viết.', 'The duel with {foe} lasted {turns} turns. By the time I had dipped the pen it was over.'),
    T('{turns} lượt là đủ cho {foe}.', '{turns} turns are enough for {foe}.'),
    T('{foe} xin đấu lại vì "chưa sẵn sàng". Sau {turns} lượt thì đúng là chưa thật.', '{foe} asks for a rematch, "I was not ready". After {turns} turns, that seems fair.'),
  ],
  long: [
    T('Trận với {foe} kéo dài {turns} lượt. Có lúc cả hai quên mất đang tới lượt ai.', 'The duel with {foe} takes {turns} turns. At times neither of you remembers whose turn it is.'),
    T('{turns} lượt với {foe}. Mặt trời lặn, rồi mọc, rồi chán.', '{turns} turns with {foe}. The sun sets, rises and loses interest.'),
    T('{foe} không chịu thua suốt {turns} lượt. Ta thay bút hai lần.', '{foe} refuses to lose for {turns} turns. I change pens twice.'),
  ],
  elite: [
    T('{foe} mạnh hơn hẳn đám còn lại, nhưng chưa đủ.', '{foe} is well above the rest, and still not enough.'),
    T('Bạn chọn con đường có {foe} dù còn đường khác. Rồi bạn thắng.', 'There was a road without {foe}. You took the other one, and won.'),
    T('{foe} gục sau {turns} lượt và để lại một món đáng giá.', '{foe} falls after {turns} turns and leaves something of value.'),
    T('Ta đã khuyên bạn tránh {foe}. Bạn không đọc phần ghi chú.', 'I did advise you to avoid {foe}. You never read the notes.'),
    T('{foe} có bộ bài đắt tiền hơn. Bạn có bộ bài thắng.', '{foe} had the more expensive deck. You had the one that won.'),
    T('Trận với {foe} đi đúng như bạn tính, trừ lượt đầu, lượt giữa và lượt cuối.', 'The duel with {foe} goes as planned, apart from the beginning, the middle and the end.'),
  ],
  special: [
    T('Rồi {foe} hiện ra, kẻ mà bản đồ chỉ dám đánh dấu bằng một dấu lạ. Bạn hạ được.', 'Then {foe} appears, whom the map marks only with a strange sign. You win.'),
    T('Ít ai gặp {foe} mà còn kể lại. Bạn kể hơi to.', 'Few meet {foe} and tell of it. You tell it rather loudly.'),
    T('{foe} mang theo một ấn ký huyền thoại. Giờ thì hết mang.', '{foe} carried a legendary sigil. Past tense.'),
  ],
  nemesis: [
    T('{foe} chờ sẵn, tay cầm chính lá bài của bạn. Món nợ được trả trong {turns} lượt.', '{foe} was waiting with your own card in hand. The debt is paid in {turns} turns.'),
    T('Bạn nhận ra {foe} trước khi thấy mặt: hắn đang dùng bài của bạn. Hắn dùng không khéo bằng.', 'You know it is {foe} before you see a face: those are your cards. You play them better.'),
  ],
  star: [
    T('{foe} thắng bạn một lần. Ngôi sao trên tay áo vỡ thay.', '{foe} beats you once. The star on your sleeve breaks in your place.'),
    T('Ta đã chép: "{foe} thắng". Rồi một ngôi sao nổ tung và cả hai đấu lại từ đầu.', 'I had written "{foe} wins". Then a star burst and the two of you started over.'),
    T('Bạn ngã trước {foe}, đứng dậy, phủi áo, đòi đấu lại.', 'You fall to {foe}, get up, dust yourself off and demand another go.'),
  ],
  ransom: [T('Bạn thua {foe}, rồi mua lại mạng mình bằng {gold} vàng. Đắt, nhưng có hóa đơn.', 'You lose to {foe} and buy your life back for {gold} gold. Expensive, but you got a receipt.')],
  relic: [
    T('Trong túi có thêm {relic}.', '{relic} goes into the bag.'),
    T('Bạn nhặt được {relic} và giả vờ biết cách dùng.', 'You find {relic} and pretend to know how it works.'),
    T('{relic} đổi chủ.', '{relic} changes hands.'),
    T('Có {relic} rồi, ba lô nặng thêm một chút, lòng nhẹ đi một chút.', 'With {relic} the bag gets a little heavier and the mind a little lighter.'),
    T('{relic}: không nhãn, không hướng dẫn, không hoàn tiền. Bạn vẫn lấy.', '{relic}: no label, no manual, no refund. You take it anyway.'),
  ],
  wonder: [
    T('Bạn dừng lại ở {wonder}, nơi mà người khôn thường đi vòng.', 'You stop at {wonder}, which wise people walk around.'),
    T('{wonder} đòi một cái giá. Bạn trả.', '{wonder} names a price. You pay it.'),
    T('Có người dặn đừng chạm vào {wonder}. Bạn chạm.', 'Somebody said not to touch {wonder}. You touch it.'),
  ],
  'wonder.good': [T('Ở {wonder}, vận may đứng về phía bạn. Chuyện hiếm.', 'At {wonder} luck is on your side. That is rare.'), T('{wonder} cho nhiều hơn nó lấy. Ta kiểm tra lại hai lần.', '{wonder} gives more than it takes. I checked twice.')],
  'wonder.bad': [T('{wonder} lấy tiền, lấy máu và cười.', '{wonder} takes your money, your blood, and laughs.'), T('Về chuyện ở {wonder}, bạn nhờ ta đừng chép. Ta chép.', 'You asked me not to write about {wonder}. I am writing about it.')],
  guest: [
    T('Đêm đó {soul} ghé qua đống lửa. Hai người trao đổi vài thứ, chủ yếu là chuyện cũ.', 'That night {soul} comes by the fire. You trade a few things, mostly old stories.'),
    T('Bên lửa trại, {soul} đưa ra một lời đề nghị. Bạn gật đầu trước khi nghe hết.', 'At the campfire {soul} makes an offer. You nod before it is finished.'),
    T('{soul} ngồi xuống bên lửa như thể đã hẹn từ trước.', '{soul} sits down by the fire as if you had arranged it.'),
  ],
  'guest.good': [T('{soul} rủ bạn thử vận may bên đống lửa, và bạn thắng.', '{soul} invites you to try your luck by the fire, and you win.')],
  'guest.bad': [T('{soul} rủ bạn thử vận may bên đống lửa. Đáng lẽ bạn nên đi ngủ.', '{soul} invites you to try your luck by the fire. You should have gone to bed.')],
  alone: [T('Bên lửa trại, bạn và {soul} ngồi im nhìn tàn lửa bay. Trang này để trống một dòng.', 'You and {soul} sit by the fire and watch the sparks. One line of this page stays empty.')],
  parcel: [
    T('Bạn mang hộ {from} một gói bài qua cả vùng đất, và {to} đứng chờ sẵn ở cổng.', 'You carry a parcel for {from} through the whole land, and {to} is waiting at the gate.'),
    T('Gói bài của {from} tới tay {to}, hơi nhăn ở một góc. Ta không thấy ai phàn nàn.', 'The parcel of {from} reaches {to} with one bent corner. Nobody complains.'),
  ],
  kept: [
    T('{from} nhờ đưa một gói bài cho {to}. Bạn quên đưa. Ta viết chữ "quên" trong ngoặc kép.', '{from} asks you to take a parcel to {to}. You forget. I put "forget" in quotation marks.'),
    T('{to} chờ ở cổng tới tối. Gói bài của {from} thì ở trong bộ bài của bạn.', '{to} waits at the gate until dark. The parcel of {from} is in your deck.'),
  ],
  egg: [T('Quả trứng mang theo suốt mấy trận bỗng nứt ra, và {card} thò đầu nhìn bạn.', 'The egg you carried through all those duels cracks, and {card} looks up at you.'), T('Trứng nở. {card} tưởng bạn là mẹ. Ta không cải chính.', 'The egg hatches. {card} takes you for its mother. I say nothing.')],
  god: [T('Trong cung điện, bạn đưa tay ra và {card} trả lời.', 'In the court you hold out your hand, and {card} answers.')],
  'endgame.good': [T('Có người bày sẵn một thế cờ. Bạn nhìn một lúc rồi giải xong trong một lượt.', 'Somebody had laid out an endgame. You look at it for a while and solve it in one turn.'), T('Thế cờ "{puzzle}" đã đứng đó nhiều năm. Hôm nay nó được dọn đi.', 'The endgame "{puzzle}" had stood there for years. Today it was cleared away.')],
  'endgame.bad': [T('Thế cờ "{puzzle}" vẫn còn nguyên trên bàn. Bạn bảo đèn hơi tối.', 'The endgame "{puzzle}" is still on the table. You say the light was bad.')],
  'game.good': [T('Bàn trò chơi bóng tối thua bạn {gold} vàng.', 'The shadow table loses {gold} gold to you.'), T('Bạn đứng dậy khỏi bàn trò chơi với thêm {gold} vàng. Không ai làm được thế hai lần.', 'You get up from the shadow table {gold} gold richer. Nobody does that twice.')],
  'game.bad': [T('Ở bàn trò chơi bóng tối, bạn học được một bài học và mất sạch tiền cược.', 'At the shadow table you learn a lesson and lose the whole pot.'),
    T('Trò chơi bóng tối luôn có người thắng. Hôm nay không phải bạn.', 'Every shadow game has a winner. Today it is not you.'),
    T('Bạn thề không bao giờ ngồi vào bàn trò chơi bóng tối nữa. Ta có ghi ngày giờ.', 'You swear never to sit down at a shadow table again. I noted the date.'),
  ],
  peace: [T('Hạ {foe} xong, bạn không đòi lại bài. Hai người bắt tay. Ta phải đi tìm từ khác thay cho "kẻ thù".', 'After beating {foe} you do not ask for your cards. You shake hands. I had to look for another word than "enemy".')],
  took: [T('Bạn lấy lại đồ của mình từ tay {foe}, từng lá một.', 'You take back what is yours from {foe}, card by card.')],
};

const BOSS: Record<'plain' | 'narrow' | 'fast' | 'long', Text[]> = {
  plain: [
    T('Cuối đường là {foe}. {turns} lượt sau, đường thông.', 'At the end of the road stands {foe}. {turns} turns later the road is clear.'),
    T('{foe} giữ cửa. Cửa giờ không còn ai giữ.', '{foe} guards the gate. Nobody guards it now.'),
    T('{foe} thua trong {turns} lượt và đưa bạn một trang giấy, gấp làm tư.', '{foe} loses in {turns} turns and hands you a page, folded twice.'),
    T('Tới lượt {foe}. Trận này ta chép bằng mực đỏ.', 'Then comes {foe}. For this duel I use the red ink.'),
    T('{foe} đã chuẩn bị cả một bài diễn văn cho lúc thắng. Bài diễn văn vẫn còn nguyên.', '{foe} had prepared a victory speech. The speech is still unused.'),
    T('Vùng đất này thuộc về {foe} suốt nhiều năm, tính tới {turns} lượt trước.', 'This land belonged to {foe} for many years, until {turns} turns ago.'),
    T('{foe} tung hết bài mạnh, rồi tung nốt bài yếu, rồi hết bài.', '{foe} plays every strong card, then every weak one, then there are none.'),
    T('Rồi tới {foe}. Bạn hít một hơi, rút bài, và {turns} lượt sau thì thở ra.', 'Then {foe}. You breathe in, draw, and breathe out {turns} turns later.'),
  ],
  narrow: [
    T('{foe} đẩy bạn xuống còn {lp}% máu rồi mới chịu ngã. Bạn ngồi xuống một lúc trước khi đi tiếp.', '{foe} drives you down to {lp}% LP before falling. You sit down for a while before going on.'),
    T('Trước {foe}, bạn thắng bằng {lp}% máu cuối cùng. Người đọc nào cũng sẽ nghĩ ta thêm thắt.', 'You beat {foe} with your last {lp}% LP. Every reader will think I made it up.'),
  ],
  fast: [
    T('{foe}, chủ vùng đất, trụ được {turns} lượt. Ta hỏi lại hai lần. Đúng {turns}.', '{foe}, lord of the land, lasts {turns} turns. I asked twice. Yes, {turns}.'),
    T('Cả vùng đất run sợ trước {foe}. Bạn cần {turns} lượt.', 'The whole land fears {foe}. You need {turns} turns.'),
  ],
  long: [T('Trận với {foe} dài {turns} lượt và chiếm gần hết trang này.', 'The duel with {foe} takes {turns} turns and most of this page.'), T('{turns} lượt. {foe} cúi đầu trước, bạn cúi đầu ngay sau đó, vì mệt.', '{turns} turns. {foe} bows first. You bow right after, out of exhaustion.')],
};

/** Their own words, now and then. */
const LAST_WORDS: Text[] = [
  T('Lời cuối của {foe}: “{quote}”', 'Last words of {foe}: “{quote}”'),
  T('“{quote}” {foe} nói với theo.', '“{quote}” {foe} calls after you.'),
  T('Trước khi trang lật, {foe} còn nói: “{quote}”', 'Before the page turns, {foe} adds: “{quote}”'),
  T('{foe} chỉ bảo: “{quote}”', '{foe} only says: “{quote}”'),
];

const ENDS: Record<'won' | 'lost' | 'far' | 'gaveup' | 'stolen' | 'arena', Text[]> = {
  won: [
    T('Hết. {duels} trận, {turns} lượt, và lá {card} mòn cả mép. Ta đóng sách lại, nhẹ tay.', 'The end. {duels} duels, {turns} turns, and a {card} with worn edges. I close the book gently.'),
    T('Trang này có hậu. Loại này ta không có nhiều.', 'This page ends well. I do not have many of those.'),
    T('Sau {duels} trận, không còn ai đứng chắn đường nữa. Bạn hỏi giờ làm gì. Ta chỉ vào trang tiếp theo.', 'After {duels} duels nobody stands in the way any more. You ask what now. I point at the next page.'),
    T('Người ta sẽ hỏi có thật không. Cứ đưa họ xem lá {card}.', 'People will ask if it is true. Show them the {card}.'),
  ],
  lost: [
    T('Chuyện dừng ở tầng {floor}. {foe} thắng, và bạn đọc lại dòng đó ba lần. Đừng xé. Trang nào cũng có chỗ.', 'It stops on floor {floor}. {foe} wins, and you read that line three times. Do not tear it out. Every page has its place.'),
    T('Tầng {floor}. {foe} đặt lá bài cuối xuống. Ta chấm một dấu chấm, không phải dấu chấm hết.', 'Floor {floor}. {foe} puts down the last card. I write a full stop, and leave room after it.'),
    T('Bạn thua {foe} ở tầng {floor}. Có những người chưa từng lên tới tầng đó. Ta cũng chưa.', 'You lose to {foe} on floor {floor}. Some never got that far. Neither did I.'),
    T('{foe} ở tầng {floor}. Ta không chép lại lượt cuối, vì bạn đang nhìn.', '{foe}, floor {floor}. I leave out the last turn, since you are watching.'),
  ],
  far: [
    T('Chỉ còn một trận nữa thôi. {foe} biết điều đó, và bạn cũng biết.', 'It was one duel away. {foe} knew it, and so did you.'),
    T('Tầng cuối. Bạn đã nhìn thấy cửa ra ngay sau lưng {foe}.', 'The last floor. You could see the door right behind {foe}.'),
  ],
  gaveup: [T('Rồi bạn đặt bài xuống và đi. Trang giấy nằm mở, mực còn ướt.', 'Then you put your cards down and leave. The page lies open, the ink still wet.'), T('Tới đây thì không còn chữ nào nữa. Bạn dừng ở tầng {floor}, chẳng ai ép.', 'Here the words stop. You left on floor {floor}, and nobody made you.')],
  stolen: [T('Trên đường về, {foe} cầm theo lá {prize} của bạn. Chuyện đó sẽ còn được nhắc lại.', '{foe} walks home with your {prize}. We will hear of that again.'), T('{foe} giữ lại lá {prize} làm kỷ niệm. Kỷ niệm của ai thì chưa biết.', '{foe} keeps your {prize} as a souvenir. Whose souvenir it is remains to be seen.')],
  arena: [T('Võ đài không có cửa ra, chỉ có người gục. Hôm nay {n} trùm gục trước bạn.', 'The arena has no way out, only people who fall. Today {n} bosses fell before you.')],
};

// ---------------------------------------------------------------- what is worth telling

const low = (m: Moment) => (m.lp ?? 100) <= 15;
const fast = (m: Moment) => (m.t ?? 9) <= 5;
const long = (m: Moment) => (m.t ?? 9) >= 25;

/** Is a won duel worth a note at all? (An endless run has hundreds of them.) */
export function notable(m: Moment, first: boolean): boolean {
  return first || (!!m.e && m.e !== 'fight') || low(m) || fast(m) || long(m);
}

function weight(m: Moment): number {
  switch (m.k) {
    case 'won':
      if (m.e === 'nemesis') return 10;
      return Math.max(m.e === 'special' ? 7 : m.e === 'elite' ? 2 : 1, low(m) ? 8 - (m.lp ?? 0) / 10 : 0, long(m) ? 5 : 0, fast(m) ? 4 : 0);
    case 'first':
      return low(m) ? 8 : 3;
    case 'star':
      return 8.5;
    case 'ransom':
      return 10;
    case 'peace':
    case 'took':
      return 8;
    case 'god':
      return 8;
    case 'egg':
      return 7;
    case 'wonder':
      return m.ok === undefined ? 5.5 : 6.5;
    case 'endgame':
      return m.ok ? 6 : 4.5;
    case 'guest':
      return m.ok === undefined ? 4.8 : 6;
    case 'parcel':
    case 'kept':
      return 6;
    case 'alone':
      return 3.5;
    case 'game':
      return (m.n ?? 0) >= 150 ? 5 : m.n ? 1.5 : 3;
    case 'relic':
      return 2;
  }
  return 0;
}

/** The tale of a run that is over; only the moments that `tellTale` will use are kept. */
export function taleOf(run: JourneyRun): Tale {
  const won = run.screen.type === 'over' && run.screen.won;
  const st = run.stats;
  const beaten = st.beaten ?? [];
  const hero = [...run.deck].sort((a, b) => b.mods.length - a.mods.length)[0];
  const lands = (run.stages ?? []).map((s) => ({ r: s.region, f: s.from, boss: s.boss }));
  const log = run.log ?? [];
  // the floors of each land, or six at a time on the Old Road
  const parts = lands.length ? lands.map((l, i) => log.filter((m) => m.f >= l.f && m.f < (lands[i + 1]?.f ?? Infinity))) : classicParts(log);
  const cap = parts.length > 3 ? 3 : 4;
  const told = new Set<Moment>();
  for (const part of parts) {
    const rest = part.filter((m) => m.e !== 'boss');
    for (const m of [...rest].sort((a, b) => weight(b) - weight(a)).slice(0, cap)) told.add(m);
    for (const m of part) if (m.k === 'won' && m.e === 'boss') told.add(m);
  }
  const node = run.at ? run.map.flat().find((n) => n.id === run.at) : undefined;
  return {
    seed: run.seed,
    at: run.endedAt ?? run.startedAt,
    chapter: run.rules?.chapter ?? '',
    ...(run.rules ? { soul: run.rules.soul, level: run.rules.level } : {}),
    ...(run.rules?.daily ? { daily: run.rules.daily } : {}),
    won,
    end: won ? 'win' : st.lostTo && !st.ended ? 'duel' : 'gaveup',
    floor: node?.floor ?? 0,
    ...(won ? (beaten.length ? { foe: beaten[beaten.length - 1] } : {}) : st.lostTo ? { foe: st.lostTo } : {}),
    turns: st.turns,
    duels: st.duels ?? beaten.length,
    ...(run.stolen && !won ? { stolen: run.stolen.base } : {}),
    ...(hero ? { hero: hero.base } : {}),
    lands,
    log: log.filter((m) => told.has(m)),
  };
}
const classicParts = (log: Moment[]) => [1, 7, 13, 19].map((f) => log.filter((m) => m.f >= f && m.f < f + 6));

/** A tale as the hub keeps it. */
export function keepTale(tales: Tale[] | undefined, run: JourneyRun): Tale[] {
  const tale = taleOf(run);
  // a run that ended before its first duel is no story
  if (!tale.duels && !tale.log.length) return tales ?? [];
  return [tale, ...(tales ?? []).filter((t) => t.seed !== tale.seed || t.at !== tale.at)].slice(0, TALES_KEPT);
}

// ---------------------------------------------------------------- telling it

/** Draws sentences of a pool one after another in a shuffled order, so nothing is said twice before all is said. */
function teller(rng: Rng) {
  const left = new Map<Text[], Text[]>();
  return (pool: Text[]): Text => {
    let own = left.get(pool);
    if (!own?.length) left.set(pool, (own = rng.shuffle([...pool])));
    return own.pop()!;
  };
}

export function tellTale(tale: Tale, data: JourneyData, lang: Lang): TalePage {
  const pick = teller(derivedRng(tale.seed, 'tale'));
  const enemy = (id?: string) => {
    const e = data.enemies.enemies.find((x) => x.id === id);
    // "Yami Yugi (Goat Control)": the part in brackets is for the duel screen
    return ((e && (lang === 'vi' ? e.name_vi : e.name_en)) ?? id ?? '').replace(/ \(.*\)$/, '');
  };
  const soul = (id: string) => soulName(soulDef(id), lang);
  const card = (id?: number) => {
    const c = data.cards.get(id ?? 0) as { name?: string; name_en?: string } | undefined;
    return c?.name_en ?? c?.name ?? '';
  };
  const land = (r: string) => regionDef(r).name[lang];
  const fill = (t: Text, more: Record<string, string | number> = {}) => {
    const words: Record<string, string | number> = {
      foe: enemy(tale.foe), floor: tale.floor, duels: tale.duels, turns: tale.turns, card: card(tale.hero),
      soul: tale.soul ? soul(tale.soul) : '', level: tale.level ?? 0, chapter: tale.chapter ? chapterDef(tale.chapter).name[lang] : '',
      ...more,
    };
    const s = t[lang].replace(/\{(\w+)\}/g, (_, k: string) => String(words[k] ?? ''));
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  /** a sentence of the pool that has all it needs */
  const choose = (pool: Text[], has: (t: Text) => boolean) => {
    for (let i = 0; i < pool.length; i++) {
      const t = pick(pool);
      if (has(t)) return t;
    }
    return pool.find(has) ?? pool[0];
  };

  const say = (m: Moment): string => {
    const box = m.k === 'parcel' || m.k === 'kept' ? parcelDef(m.id!) : undefined;
    const words = {
      from: box ? enemy(box.from) : '', to: box ? enemy(box.to) : '',
      foe: enemy(m.id), turns: m.t ?? 0, lp: Math.max(1, m.lp ?? 0), gold: m.n ?? 0, card: card(m.c),
      soul: m.k === 'guest' || m.k === 'alone' ? soul(m.id!) : '',
      relic: m.k === 'relic' ? (relicDef(m.id!)?.name[lang] ?? '') : '',
      wonder: m.k === 'wonder' ? (wonderDef(m.id!)?.name[lang] ?? '') : '',
      puzzle: m.k === 'endgame' ? (puzzleDef(m.id!)?.[lang] ?? '') : '',
    };
    const luck = m.ok === undefined ? '' : m.ok ? '.good' : '.bad';
    let key: string = m.k;
    if (m.k === 'won') key = m.e === 'nemesis' ? 'nemesis' : m.e === 'special' && !low(m) ? 'special' : low(m) ? 'narrow' : fast(m) ? 'fast' : long(m) ? 'long' : m.e === 'elite' ? 'elite' : 'first';
    else if (m.k === 'first') key = low(m) ? 'narrow' : fast(m) ? 'fast' : 'first';
    else if (m.k === 'wonder' || m.k === 'guest') key = `${m.k}${luck}`;
    else if (m.k === 'endgame') key = `endgame${luck || '.bad'}`;
    else if (m.k === 'game') key = m.n ? 'game.good' : 'game.bad';
    return fill(pick(SAY[key]), words);
  };
  let quoted = false;
  const boss = (m: Moment) => {
    const text = fill(pick(BOSS[low(m) ? 'narrow' : fast(m) ? 'fast' : long(m) ? 'long' : 'plain']), { foe: enemy(m.id), turns: m.t ?? 0, lp: Math.max(1, m.lp ?? 0) });
    const quote = byeOf(m.id ?? '')?.[lang];
    // every other boss gets a word in
    quoted = !quoted && !!quote;
    return quoted ? `${text} ${fill(pick(LAST_WORDS), { foe: enemy(m.id), quote: quote! })}` : text;
  };
  const paragraph = (list: Moment[]) => {
    const way = list.filter((m) => m.e !== 'boss');
    const end = list.find((m) => m.k === 'won' && m.e === 'boss');
    return [...(way.length ? way.map(say) : end ? [fill(pick(QUIET))] : []), ...(end ? [boss(end)] : [])].join(' ');
  };

  const parts: TalePart[] = [];
  const at = (from: number, to: number) => tale.log.filter((m) => m.f >= from && m.f < to);
  if (tale.lands.length) {
    const lands = tale.lands.map((l, i) => ({ ...l, log: at(l.f, tale.lands[i + 1]?.f ?? Infinity) }));
    // a long climb: the first land, the last ones and the most eventful in between
    const heat = (i: number) => (i === 0 || i === lands.length - 1 ? 1000 : lands[i].log.reduce((n, m) => n + weight(m), 0));
    const told = new Set(lands.map((_, i) => i).sort((a, b) => heat(b) - heat(a) || a - b).slice(0, LANDS_TOLD));
    const seen = new Set<string>();
    let gap = 0;
    lands.forEach((l, i) => {
      if (!told.has(i)) {
        gap++;
        return;
      }
      const lead = gap ? `${gap === 1 ? SKIPPED_ONE[lang] : fill(pick(SKIPPED), { n: gap })} ` : '';
      gap = 0;
      const enter = seen.has(l.r) ? fill(pick(AGAIN), { land: land(l.r) }) : ENTER[l.r]?.[lang];
      seen.add(l.r);
      parts.push({ art: regionDef(l.r).art, face: l.boss, head: `${regionDef(l.r).icon} ${land(l.r)}`, text: [lead + (enter ?? ''), paragraph(l.log)].filter(Boolean).join(' ') });
    });
  } else {
    classicParts(tale.log).forEach((list, i) => {
      if (!list.length) return;
      const who = [...list].reverse().find((m) => m.k === 'won' || m.k === 'first');
      parts.push({ art: tale.hero ?? 0, face: who?.id ?? '', head: lang === 'vi' ? `Tầng ${i * 6 + 1} đến ${i * 6 + 6}` : `Floors ${i * 6 + 1} to ${i * 6 + 6}`, text: paragraph(list) });
    });
  }

  const has = (t: Text) => (!t.vi.includes('{card}') || !!tale.hero) && (!t.vi.includes('{soul}') || !!tale.soul) && (!t.vi.includes('{foe}') || !!tale.foe);
  const chapter = tale.chapter ? chapterDef(tale.chapter) : null;
  const endless = tale.chapter === 'tower';
  const titles = tale.won ? TITLES.won : endless ? TITLES.tower : tale.end === 'duel' ? TITLES.lost : TITLES.gaveup;
  const title = fill(choose(titles, has));
  const lead = [chapter ? fill(pick(LEADS)) : CLASSIC_LEAD[lang], (tale.level ?? 0) > 0 ? fill(pick(DARK_LEAD)) : ''].filter(Boolean).join(' ');
  const ends: string[] = [];
  const last = tale.lands.at(-1);
  if (chapter?.arena) ends.push(fill(pick(ENDS.arena), { n: tale.log.filter((m) => m.k === 'won' && m.e === 'boss').length }));
  if (tale.won) ends.push(fill(choose(ENDS.won, has)));
  else if (tale.end === 'duel') {
    const near = !!last && !endless && !chapter?.arena && tale.foe === last.boss && tale.lands.length === chapter?.stages.length;
    ends.push(fill(choose(near ? ENDS.far : ENDS.lost, has)));
    if (tale.stolen) ends.push(fill(pick(ENDS.stolen), { prize: card(tale.stolen) }));
  } else ends.push(fill(pick(ENDS.gaveup)));
  return { title, lead, parts, end: ends.join(' ') };
}
