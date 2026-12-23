// Wonders: every land has one place that exists nowhere else, on a node of its own. Three things can be done there,
// one of them once; many change the land itself (its law, its boss, the way through it) and not only the player.
// docs/journey/AI_MODIFY.md, "Wonders".

import type { CampGain } from './camp.ts';
import type { Tier } from './types.ts';
import type { Text } from './world.ts';

const T = (vi: string, en: string): Text => ({ vi, en });

export interface WonderGain extends CampGain {
  /** LP of the boss of this land, in % (adds up) */
  boss?: number;
  /** the boss of this land loses its power sigil */
  unpower?: true;
  /** the law of this land: gone until the next land, or replaced by the law of another land */
  law?: 'sleep' | 'swap';
  /** until the end of the land every node of the next floor is open */
  wind?: true;
  /** straight to the last stop before the boss */
  leap?: true;
  /** an egg that hatches after EGG_FIGHTS won duels */
  egg?: true;
  /** one curse is lifted */
  cleanse?: true;
  /** one of these at random; the player only sees "?" */
  oneOf?: WonderGain[];
}
/** What happens to the card the player chooses. */
export type WonderPick = 'copy' | 'redraw' | 'mod' | 'split' | 'burn' | 'bury' | 'bet' | 'offer';

export interface WonderDeal extends WonderGain {
  label: Text;
  after: Text;
  odds?: { pct: number; good: WonderGain; bad: WonderGain };
  /** may be done again while the odds hold: each time dearer and less likely */
  again?: { lp: number; pct: number };
  pick?: { what: WonderPick; n: number; tier?: Tier };
  /** choose one of the cards thrown away in this run */
  dig?: true;
  /** opens another place */
  opens?: 'duel' | 'quiz' | 'fusions';
}
export interface WonderDef {
  name: Text;
  /** card whose picture it wears */
  art: number;
  hello: Text;
  deals: [WonderDeal, WonderDeal, WonderDeal];
}

export const EGG_FIGHTS = 3;
/** What may hatch. */
export const HATCHLINGS = [77585513, 53839837, 18036057, 89631139, 74677422, 22996376, 51632798, 4929256, 60229110, 71200730, 72989439, 40737112];

export const WONDERS: Record<string, WonderDef> = {
  forest: {
    name: T('Cây Mẹ', 'The Mother Tree'), art: 40240595,
    hello: T('Một cái cây to như tòa nhà. Trong thân nó có gì đó đang đập, đều đều, như một trái tim.', 'A tree as big as a house. Something inside the trunk is beating, slow and even, like a heart.'),
    deals: [
      { label: T('Bế một quả trứng đi theo', 'Carry an egg away'), lp: -8, egg: true, after: T('Nó ấm hơn bạn tưởng. Và hình như nó vừa đá bạn một cái.', 'It is warmer than you thought. And you think it just kicked you.') },
      { label: T('Ngủ một giấc dưới tán lá', 'Sleep under the leaves'), lp: 30, after: T('Bạn mơ thấy mình là một chiếc lá. Mơ rất ngon.', 'You dream that you are a leaf. It is a very good dream.') },
      { label: T('Hun khói đuổi côn trùng', 'Smoke out the insects'), gold: -90, boss: -25, after: T('Đâu đó trong rừng có tiếng ho sặc sụa của một người đeo kính.', 'Somewhere in the woods someone with glasses is coughing hard.') },
    ],
  },
  sea: {
    name: T('Xoáy Nước Già', 'The Old Whirlpool'), art: 82999629,
    hello: T('Dân chài nói cái xoáy này biết trao đổi. Chưa ai nói nó đổi có công bằng không.', 'The fishermen say this whirlpool trades. Nobody says whether it trades fairly.'),
    deals: [
      { label: T('Thả một lá bài xuống nước', 'Drop a card into the water'), pick: { what: 'redraw', n: 1 }, after: T('Một lá khác trồi lên, ướt sũng. Các dòng chữ viết tay vẫn còn nguyên.', 'Another card comes up, soaking wet. The handwriting on it is still there.') },
      { label: T('Ném một túi vàng', 'Throw in a bag of gold'), gold: -130, relic: true, after: T('Nước xoáy chậm lại, suy nghĩ, rồi nhả ra thứ gì đó.', 'The water slows down, thinks about it, and spits something out.') },
      { label: T('Ngồi chờ biển rút', 'Wait for the tide to go out'), lp: -12, law: 'sleep', after: T('Biển đi mất. Cả vùng này bỗng yên lặng như chưa từng có sóng.', 'The sea walks away. The whole land goes quiet, as if there had never been a wave.') },
    ],
  },
  canyon: {
    name: T('Bãi Hóa Thạch', 'The Fossil Field'), art: 85519211,
    hello: T('Xương lòi lên khỏi mặt đất to bằng cột nhà. Có cái xẻng ai bỏ lại, còn mới.', 'Bones as thick as pillars stick out of the ground. Someone left a shovel here, almost new.'),
    deals: [
      { label: T('Đào', 'Dig'), lp: -6, again: { lp: 4, pct: 12 }, odds: { pct: 88, good: { oneOf: [{ gold: 120 }, { mods: [1, 'A'] }, { gold: 180 }, { shards: 10 }, { relic: true }, { card: [38670435, 'S'] }] }, bad: { lp: -14 } }, after: T('Đất rung nhẹ dưới chân. Chắc là không sao đâu.', 'The ground shakes a little under your feet. It is probably fine.') },
      { label: T('Gõ trống đá gọi trùm', 'Beat the stone drum'), boss: 25, sigil: 2, after: T('Từ cuối hẻm núi có tiếng gầm đáp lại. Nó biết bạn đang tới rồi.', 'A roar answers from the end of the canyon. It knows you are coming.') },
      { label: T('Ngồi lên một cái đầu lâu', 'Sit on a skull'), lp: 15, maxLp: 400, after: T('Từ trên này mọi vấn đề của bạn trông nhỏ hơn hẳn.', 'From up here all your problems look a good deal smaller.') },
    ],
  },
  sky: {
    name: T('Tổ Gió', 'The Nest of Winds'), art: 98252586,
    hello: T('Gió bốn phía gặp nhau ở đây, cãi nhau, rồi lại đi. Bạn phải bám vào vách đá mới đứng được.', 'The winds of four sides meet here, argue, and leave again. You have to hold on to the rock to stand.'),
    deals: [
      { label: T('Cưỡi gió', 'Ride the wind'), wind: true, after: T('Chân bạn rời mặt đất. Từ giờ tới hết vùng này, muốn đáp xuống đâu cũng được.', 'Your feet leave the ground. Until the end of this land you may touch down wherever you like.') },
      { label: T('Thả 2 lá bài cho gió', 'Give 2 cards to the wind'), pick: { what: 'burn', n: 2 }, maxLp: 300, after: T('Hai lá bài bay thành một chấm nhỏ. Bộ bài nhẹ đi, lòng bạn cũng vậy.', 'The two cards turn into a dot. The deck feels lighter. So do you.') },
      { label: T('Bắt lấy một cơn gió', 'Catch a gust'), card: [63356631, 'A'], lp: -8, after: T('Nó giãy trong tay bạn một lúc, rồi chịu nằm yên giữa những lá bài.', 'It struggles in your hand for a while, then agrees to lie still among the cards.') },
    ],
  },
  graveyard: {
    name: T('Huyệt Mới Đào', 'The Fresh Grave'), art: 82542267,
    hello: T('Trên bia chưa khắc tên ai. Lão phu huyệt ngẩng lên: “Bạn tìm ai, hay gửi ai?”', 'There is no name on the stone yet. The digger looks up: “Looking for someone, or leaving someone?”'),
    deals: [
      { label: T('Tìm một lá đã bỏ đi', 'Look for a card you threw away'), dig: true, after: T('Nó còn nguyên, chỉ hơi giận bạn thôi.', 'It is still whole, only a little angry with you.') },
      { label: T('Chôn một lá', 'Bury a card'), pick: { what: 'bury', n: 1 }, after: T('Đêm đó có gì đấy bò ra khỏi đất và chui vào bộ bài của bạn.', 'That night something crawls out of the earth and into your deck.') },
      { label: T('Thắp một nén nhang', 'Light a stick of incense'), lp: 12, cleanse: true, after: T('Khói đi thẳng lên trời. Có thứ gì vẫn bám theo bạn vừa buông tay.', 'The smoke goes straight up. Something that has been following you lets go.') },
    ],
  },
  factory: {
    name: T('Dây Chuyền Số 9', 'Line Number 9'), art: 90928333,
    hello: T('Dây chuyền duy nhất vẫn chạy khi nhà máy đã đóng cửa mười năm. Không ai dám hỏi nó làm ra cái gì.', 'The only line still running, ten years after the factory closed. Nobody dares to ask what it makes.'),
    deals: [
      { label: T('Đặt một lá lên băng chuyền', 'Put a card on the belt'), gold: -160, pick: { what: 'copy', n: 1 }, after: T('Hai lá chui ra ở đầu bên kia. Bạn không biết đâu là lá cũ.', 'Two cards come out at the other end. You cannot tell which one is yours.') },
      { label: T('Đưa một lá vào máy dập', 'Put a card under the press'), lp: -14, pick: { what: 'mod', n: 1, tier: 'S' }, after: T('RẦM. Lá bài còn nóng, trên mặt có thêm một dòng chữ.', 'WHAM. The card is still hot, and there is one more line on it.') },
      { label: T('Rút phích cắm', 'Pull the plug'), lp: -20, unpower: true, after: T('Cả nhà máy tắt đèn. Ở phòng điều khiển có người chửi thề rất to.', 'The whole factory goes dark. In the control room somebody swears very loudly.') },
    ],
  },
  toon: {
    name: T('Bàn Vẽ Của Họa Sĩ', "The Artist's Desk"), art: 89997728,
    hello: T('Bút còn ướt mực. Trên trang giấy là chính bạn, đang nhìn vào bàn vẽ.', 'The pen is still wet. On the page is you, looking at a drawing desk.'),
    deals: [
      { label: T('Tẩy một lá rồi vẽ lại', 'Rub out a card and draw it again'), pick: { what: 'redraw', n: 1 }, mods: [1, 'B'], after: T('Trông chẳng giống gì cả. Nhưng nó có vẻ khỏe.', 'It looks like nothing at all. But it seems strong.') },
      { label: T('Vẽ thêm ria cho trùm', 'Draw a moustache on the boss'), lp: -8, boss: -20, after: T('Từ phía cuối vùng đất vọng lại tiếng cười. Rồi tiếng cười ngừng hẳn.', 'Laughter comes from the end of the land. Then it stops.') },
      { label: T('Vẽ thật nhiều vàng', 'Draw a lot of gold'), gold: 230, curse: true, after: T('Vàng thật đấy! Chỉ là mỗi đồng đều đang nháy mắt với bạn.', 'It is real gold! Only, every coin is winking at you.') },
    ],
  },
  tomb: {
    name: T('Phòng Kho Báu', 'The Treasure Chamber'), art: 77876207,
    hello: T('Vàng chất tới trần. Trên tường có dòng chữ: “Cứ lấy. Ta đếm cả rồi.”', 'Gold up to the ceiling. The writing on the wall says: “Help yourself. I have counted it all.”'),
    deals: [
      { label: T('Lấy một món', 'Take one thing'), again: { lp: 0, pct: 18 }, odds: { pct: 90, good: { oneOf: [{ gold: 120 }, { gold: 190 }, { relic: true }, { sigil: 1 }, { shards: 10 }] }, bad: { curse: true, lp: -18 } }, after: T('Bạn nghe tiếng cát chảy ở đâu đó sau bức tường.', 'You hear sand running somewhere behind the wall.') },
      { label: T('Khắc lại dòng luật trên cửa', 'Carve a new law over the door'), lp: -6, law: 'swap', after: T('Chữ mới vừa khắc xong, cả vùng đất rùng mình đổi khác.', 'The moment the new words are done the whole land shudders and changes.') },
      { label: T('Cúi đầu rồi đi ra', 'Bow and walk out'), maxLp: 600, after: T('Cánh cửa tự khép sau lưng bạn. Hình như có ai vừa gật đầu.', 'The door closes by itself behind you. You think somebody nodded.') },
    ],
  },
  maze: {
    name: T('Ba Cánh Cửa', 'The Three Doors'), art: 56460688,
    hello: T('“Một cửa có quà. Một cửa có đau. Cửa còn lại thì đến ta cũng quên rồi.”', '“One door holds a gift. One holds pain. What was behind the third, I forget.”'),
    deals: [
      { label: T('Cửa trái, có tiếng nhạc', 'The left door, there is music'), oneOf: [{ relic: true }, { gold: 240 }, { lp: -22, shards: 12 }], after: T('Bản nhạc dừng ngay khi bạn mở cửa.', 'The music stops the moment you open the door.') },
      { label: T('Cửa giữa, rất lạnh', 'The middle door, very cold'), oneOf: [{ sigil: 2 }, { wind: true, boss: -15 }, { curse: true, gold: 160 }], after: T('Hơi lạnh ùa ra và mọi ngọn đuốc cùng tắt.', 'Cold air rushes out and every torch goes dark at once.') },
      { label: T('Cửa phải, có mùi bánh', 'The right door, it smells of cake'), oneOf: [{ lp: 40 }, { mods: [3, 'B'] }, { lp: -10, unpower: true }], after: T('Đúng là có bánh thật. Vấn đề là bánh của ai.', 'There really is cake. The question is whose.') },
    ],
  },
  casino: {
    name: T('Bàn Cược Lớn', 'The High Table'), art: 46303688,
    hello: T('Nhà cái đẩy ghế ra mời. “Ở bàn này chúng tôi không nhận tiền lẻ.”', 'The dealer pulls out a chair for you. “We do not take small change at this table.”'),
    deals: [
      { label: T('Cược một lá bài', 'Bet a card'), pick: { what: 'bet', n: 1 }, after: T('Xúc xắc lăn rất lâu. Cả bàn nín thở.', 'The dice roll for a very long time. The whole table holds its breath.') },
      { label: T('Cược cả ván với trùm', 'Bet on the boss'), odds: { pct: 60, good: { boss: -35 }, bad: { boss: 20 } }, after: T('Có người ghi kết quả vào sổ rồi mang đi ngay.', 'Someone writes the result into a book and hurries away with it.') },
      { label: T('Cược 150 vàng', 'Bet 150 gold'), gold: -150, odds: { pct: 50, good: { gold: 420 }, bad: { shards: 5 } }, after: T('“Đặt cược đi, đặt cược đi.” Nhà cái không bao giờ nháy mắt.', '“Place your bets, place your bets.” The dealer never blinks.') },
    ],
  },
  shadow: {
    name: T('Giếng Không Đáy', 'The Bottomless Well'), art: 69035382,
    hello: T('Bạn thả một viên đá. Rất lâu sau, có ai đó dưới kia nói: “Cảm ơn.”', 'You drop a stone. Much later somebody down there says: “Thank you.”'),
    deals: [
      { label: T('Thả xuống một phần trái tim', 'Drop a piece of your heart'), maxLp: -1000, sigil: 3, after: T('Thứ trồi lên lạnh ngắt, và nó biết tên bạn.', 'What comes up is ice cold, and it knows your name.') },
      { label: T('Thì thầm tên của trùm', 'Whisper the name of the boss'), curse: true, unpower: true, after: T('Giếng nuốt lấy cái tên. Ở đâu đó, hắn vừa quên mất mình giỏi gì.', 'The well swallows the name. Somewhere he has just forgotten what he is good at.') },
      { label: T('Nhìn xuống thật lâu', 'Look down for a long time'), lp: -15, shards: 22, after: T('Bạn thấy mình ngày xưa đang nhìn lên. Cậu ấy vẫy tay.', 'You see yourself from long ago, looking up. Your old self waves.') },
    ],
  },
  tower: {
    name: T('Phòng Mô Phỏng', 'The Simulation Room'), art: 35059553,
    hello: T('“CHÀO MỪNG, KHÁCH KHÔNG MỜI. MỜI CHỌN CHƯƠNG TRÌNH.” Có người đã dán băng keo lên chữ KHÔNG.', '“WELCOME, UNINVITED GUEST. CHOOSE A PROGRAM.” Somebody has put tape over the UN.'),
    deals: [
      { label: T('Đấu với bản mô phỏng', 'Duel the simulation'), opens: 'duel', after: T('Đang tải đối thủ...', 'Loading opponent...') },
      { label: T('Thang máy riêng của chủ tháp', "The owner's private lift"), leap: true, after: T('Thang máy lên thẳng một mạch. Nhạc trong thang do chính chủ tháp hát.', 'The lift goes all the way up. The music in it is sung by the owner himself.') },
      { label: T('Sửa số liệu của trùm', "Edit the boss's numbers"), gold: -140, boss: -30, after: T('“ĐÃ LƯU. HỆ THỐNG SẼ BÁO CHO CHỦ THÁP SAU 3 NGÀY LÀM VIỆC.”', '“SAVED. THE OWNER WILL BE NOTIFIED WITHIN 3 WORKING DAYS.”') },
    ],
  },
  academy: {
    name: T('Thư Viện Cấm', 'The Forbidden Library'), art: 14037717,
    hello: T('Một con cú già đeo kính ngẩng lên khỏi sổ mượn. “Suỵt. Thẻ học sinh?”', 'An old owl with glasses looks up from the loan book. “Hush. Student card?”'),
    deals: [
      { label: T('Vào thi vấn đáp', 'Take the oral exam'), opens: 'quiz', after: T('“Câu thứ nhất.”', '“Question one.”') },
      { label: T('Lẻn vào kho Dung Hợp', 'Sneak into the Fusion store'), opens: 'fusions', after: T('Cửa không khóa. Trên kệ có bảng giá, ai cẩn thận thế không biết.', 'The door is not locked. There are price tags on the shelves. Somebody is very tidy.') },
      { label: T('Chép bài trong sách cấm', 'Copy from the forbidden books'), lp: -10, mods: [2, 'A'], curse: true, after: T('Mực trong sách bò sang tay bạn, rồi sang bộ bài.', 'The ink crawls out of the book, over your hand, and into your deck.') },
    ],
  },
  theatre: {
    name: T('Chiếc Hộp Cưa Đôi', 'The Sawing Box'), art: 81210420,
    hello: T('Trên sân khấu trống có một chiếc hộp, một cái cưa, và một tràng vỗ tay không biết từ đâu.', 'On the empty stage: a box, a saw, and applause from nowhere.'),
    deals: [
      { label: T('Cho một lá vào hộp', 'Put a card into the box'), pick: { what: 'split', n: 1 }, after: T('Tèn ten! Hai lá, mỗi lá một nửa phép thuật, và một chút mới.', 'Ta-da! Two cards, each with half the magic, and a little that is new.') },
      { label: T('Tự mình chui vào', 'Climb in yourself'), lp: -16, gold: 200, after: T('Khán giả thích lắm. Bạn thì đi hơi lệch một lúc.', 'The audience loves it. You walk a little crooked for a while.') },
      { label: T('Đổi tấm phông sân khấu', 'Change the backdrop'), law: 'swap', gold: -40, after: T('Phông mới kéo xuống, và ngoài cửa sổ mọi thứ cũng đổi theo.', 'The new backdrop comes down, and outside the window everything changes with it.') },
    ],
  },
  pharaoh: {
    name: T('Chiếc Cân Trái Tim', 'The Scales of the Heart'), art: 55256016,
    hello: T('Một bên cân là chiếc lông vũ. Bên kia để trống, và Anubis đang nhìn bạn.', 'A feather lies on one side of the scales. The other side is empty, and Anubis is looking at you.'),
    deals: [
      { label: T('Đặt trái tim lên cân', 'Put your heart on the scales'), lp: -30, sigil: 2, maxLp: 500, after: T('Cân đung đưa rất lâu, rồi đứng yên. Bạn được giữ nó.', 'The scales swing for a long time and come to rest. You may keep it.') },
      { label: T('Đặt một lá bài yêu quý', 'Put a card you love on them'), pick: { what: 'offer', n: 1 }, after: T('Anubis cúi đầu. Thứ ngài trao lại nặng hơn một lá bài.', 'Anubis bows his head. What he gives back is heavier than a card.') },
      { label: T('Xin ngài xử công bằng', 'Ask for a fair trial'), gold: -80, unpower: true, after: T('“Không ai được mang phép riêng vào phiên tòa này.”', '“Nobody brings powers of their own into this court.”') },
    ],
  },
  void: {
    name: T('Câu Chưa Viết Xong', 'The Unfinished Sentence'), art: 21840375,
    hello: T('“Và rồi người ấy” – câu văn dừng ở đó. Cây bút nằm ngay bên cạnh, còn ấm.', '“And then they” – the sentence stops there. The pen lies next to it, still warm.'),
    deals: [
      { label: T('“...viết tên một lá bài lần nữa.”', '“...wrote the name of a card once more.”'), pick: { what: 'copy', n: 1 }, curse: true, after: T('Mực khô ngay khi bạn nhấc bút. Đúng là có hai lá thật.', 'The ink dries the moment you lift the pen. There really are two of them now.') },
      { label: T('“...gạch tên kẻ đang chờ ở cuối.”', '“...crossed out the name of the one at the end.”'), maxLp: -500, boss: -30, after: T('Nét gạch không che hết được cái tên. Nhưng nó mờ đi nhiều.', 'The line does not cover the whole name. But it is a good deal fainter.') },
      { label: T('“...và xóa hết luật lệ ở đây.”', '“...and rubbed out all the rules here.”'), lp: -10, law: 'sleep', after: T('Trang giấy trắng lại. Lần đầu tiên không ai bắt bạn phải làm gì.', 'The page is blank again. For the first time nobody tells you what to do.') },
    ],
  },
};
export const wonderDef = (region: string): WonderDef | undefined => WONDERS[region];
