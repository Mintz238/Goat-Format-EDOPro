// Travelling with a soul brings the player closer to it: talks to read, and a card of three for the starting deck.
// docs/journey/AI_MODIFY.md, "Bonds". The talks change no rules.

import type { JourneyMeta } from './meta.ts';
import type { JourneyRun } from './types.ts';
import type { Line, Scene } from './story.ts';
import type { Text } from './world.ts';

const T = (vi: string, en: string): Text => ({ vi, en });

/** Points for level 1, 2, 3, 4. */
export const BOND_STEPS = [12, 36, 80, 150];
export const BOND_NAMES: Text[] = [T('Người lạ', 'Strangers'), T('Quen mặt', 'Acquainted'), T('Bạn đường', 'Companions'), T('Thân thiết', 'Close friends'), T('Tri kỷ', 'Kindred souls')];
/** What each level brings (index = level). */
export const BOND_GIFTS: Text[] = [
  T('', ''),
  T('Trò chuyện lần đầu', 'A first talk'),
  T('Chọn 1 trong 3 lá tặng khi bắt đầu lượt chơi', 'Take 1 of 3 cards when a run starts'),
  T('Trò chuyện lần hai, lá tặng có 1 modify Hiếm', 'A second talk, the cards carry a Rare modifier'),
  T('Trò chuyện lần ba, lá tặng có thêm 1 modify Cực hiếm', 'A third talk, the cards carry an Epic modifier too'),
];
/** Which talk a level opens. */
const TALK_AT = [1, 3, 4];

export const bondPoints = (meta: Pick<JourneyMeta, 'bond'>, soul: string) => meta.bond?.[soul] ?? 0;
export const bondLevelOf = (points: number) => BOND_STEPS.filter((n) => points >= n).length;
export const bondLevel = (meta: Pick<JourneyMeta, 'bond'>, soul: string) => bondLevelOf(bondPoints(meta, soul));
/** What one run adds: a floor 1, the boss of a land 4, a won chapter 12. */
export const runBond = (run: JourneyRun, won: boolean) => (run.at ? Number(run.at.split('-')[0]) : 0) + run.stats.bossesWon * 4 + (won ? 12 : 0);

/** The cards a soul offers a friend at the start of a run, one to take or none: each is of use alone, in any deck. The first is its favourite. */
export const FRIEND_CARDS: Record<string, [number, number, number]> = {
  yugi: [40640057, 73752131, 65240384], // Kuriboh, Skilled Dark Magician, Big Shield Gardna
  jonouchi: [71625222, 423705, 78658564], // Time Wizard, Gearfried the Iron Knight, Goblin Attack Force
  anzu: [90925163, 95956346, 21297224], // Dancing Fairy, Shining Angel, Hysteric Fairy
  kaiba: [62651957, 39507162, 17444133], // X-Head Cannon, Blade Knight, Kaiser Sea Horse
  mai: [80316585, 94004268, 93920745], // Cyber Harpie Lady, Amazoness Swords Woman, Penguin Soldier
  haga: [54652250, 35052053, 81843628], // Man-Eater Bug, Insect Knight, Needle Worm
  kajiki: [49003308, 85802526, 93920745], // Gagagigo, Cure Mermaid, Penguin Soldier
  rebecca: [45985838, 11384280, 3510565], // Solar Flare Dragon, Cannon Soldier, Stealth Bird
  solomon: [31560081, 45141844, 11091375], // Magician of Faith, Old Vindictive Magician, Luster Dragon
  ishizu: [82108372, 24317029, 37101832], // Mudora, Gravekeeper's Spy, Gravekeeper's Guard
  judai: [57116033, 20721928, 70074904], // Winged Kuriboh, Elemental HERO Sparkman, D.D. Assailant
  shadi: [65240384, 30190809, 31812496], // Big Shield Gardna, Gear Golem the Moving Fortress, Stone Statue of the Aztecs
  pegasus: [69140098, 13215230, 5257687], // Gemini Elf, Dream Clown, Jowls of Dark Demise
  bakura: [23205979, 88240808, 95178994], // Spirit Reaper, Kycoo the Ghost Destroyer, Giant Germ
  marik: [4335645, 52090844, 90980792], // Newdoria, Bowganian, Dark Jeroid
  phantom_duelist: [71413901, 2134346, 88240808], // Breaker the Magical Warrior, Asura Priest, Kycoo the Ghost Destroyer
};
/** The favourite card of each soul: its picture stands for the bond. */
export const SIGNATURE: Record<string, number> = Object.fromEntries(Object.entries(FRIEND_CARDS).map(([soul, ids]) => [soul, ids[0]]));

type Say = [who: 'me' | 'soul' | 'tell', vi: string, en: string];
const talk = (soul: string, n: number, art: number, hue: [string, string], title: Text, says: Say[]): Scene & { soul: string; n: number } => ({
  id: `bond:${soul}:${n}`,
  soul,
  n,
  title,
  art,
  hue,
  lines: says.map(([who, vi, en]): Line => ({ who: who === 'me' ? 'you' : who === 'tell' ? '' : soul, text: T(vi, en) })),
});

const GOLD: [string, string] = ['#e0b850', '#241406'];
const BLUE: [string, string] = ['#4f8ee0', '#101a30'];
const RED: [string, string] = ['#d64a3a', '#241034'];
const ROSE: [string, string] = ['#e0668a', '#1a1030'];
const LEAF: [string, string] = ['#5cb87a', '#0c1e14'];
const DARK: [string, string] = ['#b8b4c8', '#0e0c16'];

export const TALKS = [
  talk('yugi', 1, 40640057, GOLD, T('Con Kuriboh thứ bốn mươi', 'The Fortieth Card'), [
    ['soul', 'Bạn có lá nào ai cũng bảo bỏ đi, mà bạn vẫn giữ không?', 'Do you have a card everyone tells you to cut, and you keep it anyway?'],
    ['me', 'Có. Tôi còn không nhớ vì sao.', 'I do. I do not even remember why.'],
    ['soul', 'Tôi thì là Kuriboh. Ba trăm công. Nó đã cứu tôi nhiều hơn mọi con rồng cộng lại.', 'Mine is Kuriboh. Three hundred ATK. It has saved me more often than all my dragons together.'],
    ['soul', 'Vậy đừng hỏi vì sao. Cứ giữ lấy.', 'Then do not ask why. Just keep it.'],
  ]),
  talk('yugi', 2, 46986414, GOLD, T('Hai giọng nói', 'Two Voices'), [
    ['me', 'Đôi khi cậu nói như một người khác.', 'Sometimes you talk like somebody else.'],
    ['soul', 'Vì đôi khi là người khác thật. Tôi từng sợ chuyện đó lắm.', 'Because sometimes it is somebody else. That used to scare me.'],
    ['soul', 'Rồi tôi nhận ra người kia cũng cô đơn y như tôi. Thế là chúng tôi chơi bài với nhau, trong đầu, suốt giờ Toán.', 'Then I noticed the other one was just as lonely. So we played cards with each other, in my head, all through maths class.'],
    ['me', 'Ai thắng?', 'Who won?'],
    ['soul', 'Giáo viên. Cả hai đứa đều trượt.', 'The teacher. We both failed.'],
  ]),
  talk('yugi', 3, 25833572, GOLD, T('Điều hứa sau cùng', 'The Last Promise'), [
    ['soul', 'Khi mở hết cuốn sách, có thể bạn sẽ gặp một người mình không muốn gặp.', 'When the whole book is open, you may meet someone you would rather not meet.'],
    ['me', 'Cậu biết là ai à?', 'Do you know who?'],
    ['soul', 'Tôi biết cảm giác đó thôi. Trận khó nhất của tôi là trận mà nếu thắng, tôi sẽ mất một người bạn.', 'I only know the feeling. My hardest duel was one where winning meant losing a friend.'],
    ['soul', 'Tôi vẫn đấu hết sức. Đó là cách nói lời tạm biệt tử tế nhất mà tôi biết.', 'I gave it everything anyway. It is the kindest goodbye I know.'],
  ]),

  talk('jonouchi', 1, 71625222, RED, T('Xác suất', 'Probability'), [
    ['soul', 'Này, tôi tung đồng xu này mười lần, chín lần ngửa rồi đấy!', 'Hey, I flipped this coin ten times and got nine heads!'],
    ['me', 'Cho tôi xem đồng xu.', 'Let me see the coin.'],
    ['tell', 'Hai mặt đều là mặt ngửa.', 'Both sides are heads.'],
    ['soul', '...Vậy lần thứ mười là sao?', '...Then what happened the tenth time?'],
  ]),
  talk('jonouchi', 2, 74677422, RED, T('Con rồng đỏ', 'The Red Dragon'), [
    ['soul', 'Rồng Mắt Đỏ của tôi là đồ thắng cược. Sau này tôi tặng nó cho Yugi giữ.', 'I won my Red-Eyes in a bet. Later I gave it to Yugi to look after.'],
    ['me', 'Tặng luôn à?', 'You gave it away?'],
    ['soul', 'Tôi bảo cậu ấy: khi nào tôi thành đấu sĩ thật sự thì trả lại. Có cái mà cố chứ!', 'I told him to hand it back once I was a real duelist. It gave me something to aim for!'],
    ['me', 'Rồi sao?', 'And?'],
    ['soul', 'Lúc cậu ấy đưa lại, tôi mới thấy mình là đấu sĩ thật từ lâu rồi. Đúng là ngốc!', 'When he gave it back, I saw I had been a real one for ages. What an idiot!'],
  ]),
  talk('jonouchi', 3, 56747793, RED, T('Hai nghìn yên', 'Two Thousand Yen'), [
    ['soul', 'Hồi trước tôi đi đánh nhau thuê. Mỗi trận hai nghìn yên.', 'I used to fight for money. Two thousand yen each time.'],
    ['soul', 'Có hôm một thằng nhóc bé tí đứng ra chắn cho tôi. Cho tôi! Kẻ vẫn bắt nạt nó!', 'One day a tiny kid stepped in front of me to protect me. Me! The guy who bullied him!'],
    ['me', 'Yugi.', 'Yugi.'],
    ['soul', 'Ừ. Từ hôm đó tôi thua nhiều hơn hẳn, mà không hôm nào thấy tệ. Cậu cũng vậy đi. Thua cũng được, đừng đi một mình.', 'Yeah. I have lost a lot more since then, and never felt bad about it. You do the same. Lose if you must, just not alone.'],
  ]),

  talk('anzu', 1, 90925163, ROSE, T('Nhịp tám', 'Count of Eight'), [
    ['soul', 'Bạn có biết là bạn gõ chân mỗi khi sắp lật bẫy không?', 'Did you know you tap your foot whenever you are about to flip a trap?'],
    ['me', 'Tôi không gõ.', 'I do not.'],
    ['soul', 'Năm, sáu, bảy, tám, lật! Đều lắm, nhảy theo được luôn.', 'Five, six, seven, eight, flip! So steady that I could dance to it.'],
    ['tell', 'Từ hôm đó bạn để ý chân mình trong mọi trận đấu.', 'From that day on you watch your foot in every duel.'],
  ]),
  talk('anzu', 2, 18036057, ROSE, T('Tiền vé máy bay', 'The Plane Ticket'), [
    ['soul', 'Tôi đang để dành tiền sang New York học múa. Ba công việc làm thêm, một con heo đất.', 'I am saving up to study dance in New York. Three part-time jobs and one piggy bank.'],
    ['me', 'Còn thiếu bao nhiêu?', 'How much is missing?'],
    ['soul', 'Trong trang sách này thì thiếu mãi mãi. Ngày nào con heo cũng quay về đúng số cũ.', 'On this page, always the same. Every morning the pig is back to the old amount.'],
    ['soul', 'Nên tôi quyết định tập luôn, không chờ nữa. Sàn bếp cũng là sân khấu mà.', 'So I stopped waiting and just practise. A kitchen floor is a stage too.'],
  ]),
  talk('anzu', 3, 44762290, ROSE, T('Hình vẽ trên tay', 'The Mark on the Hand'), [
    ['soul', 'Hồi ấy chúng tôi vẽ một hình mặt cười lên tay, mỗi đứa một góc. Đặt tay cạnh nhau mới thành hình trọn vẹn.', 'Back then we drew a smiling face across our hands, one part each. Only together did it make a picture.'],
    ['soul', 'Mực trôi lâu rồi. Đưa tay đây.', 'The ink washed off ages ago. Give me your hand.'],
    ['tell', 'Cô ấy vẽ một nét cong. Nhìn riêng thì chẳng ra gì.', 'She draws one curved line. By itself it looks like nothing.'],
    ['soul', 'Đó. Giờ thì nó thiếu bạn là không xong nữa rồi.', 'There. From now on it is not complete without you.'],
  ]),

  talk('kaiba', 1, 17444133, BLUE, T('Lịch hẹn', 'The Schedule'), [
    ['soul', 'Ngươi có bốn phút. Trợ lý của ta đã xếp ngươi vào giữa hai cuộc họp.', 'You have four minutes. My assistant put you between two meetings.'],
    ['me', 'Trong một cuốn sách thì họp với ai?', 'Meetings with whom? We are in a book.'],
    ['soul', '...Ba phút.', '...Three minutes.'],
  ]),
  talk('kaiba', 2, 89631139, BLUE, T('Công viên', 'The Park'), [
    ['me', 'Sao lại là công viên giải trí?', 'Why theme parks?'],
    ['soul', 'Vì có một thằng nhóc từng vẽ một cái lên giấy nháp, và một đứa bé hơn tin rằng anh nó sẽ xây thật.', 'Because a boy once drew one on scrap paper, and a smaller boy believed his brother would really build it.'],
    ['soul', 'Trẻ mồ côi vào cửa miễn phí. Đừng in câu đó ra. Hại hình ảnh của ta.', 'Orphans get in free. Do not print that. It is bad for my image.'],
  ]),
  talk('kaiba', 3, 17655904, BLUE, T('Tấm thẻ xé đôi', 'The Torn Card'), [
    ['soul', 'Ta từng xé một lá bài. Lá Rồng Trắng thứ tư. Để không ai dùng nó chống lại ta.', 'I once tore up a card. The fourth Blue-Eyes. So that nobody could use it against me.'],
    ['me', 'Có đáng không?', 'Was it worth it?'],
    ['soul', 'Ta thắng nhiều năm sau đó. Và năm nào ta cũng nghe tiếng giấy rách.', 'I kept winning for years. And every year I heard the paper tear.'],
    ['soul', 'Ngươi xé được một thứ thì đừng hy vọng quên được nó. Đó là lời khuyên. Ta tính phí đấy.', 'If you tear something, do not hope to forget it. That was advice. You will get the bill.'],
  ]),

  talk('mai', 1, 80316585, ROSE, T('Nước hoa', 'Perfume'), [
    ['soul', 'Bí quyết của chị à? Chị xịt mỗi lá một mùi nước hoa, úp bài vẫn biết lá nào.', 'My secret? I put a different perfume on every card. I know them face down.'],
    ['me', 'Thế là gian lận mà.', 'That is cheating.'],
    ['soul', 'Là marketing, cưng ạ. Bí quyết thật thì chị không kể đâu.', 'It is marketing, honey. The real secret I keep to myself.'],
  ]),
  talk('mai', 2, 12206212, ROSE, T('Bàn cho một người', 'Table for One'), [
    ['soul', 'Trên du thuyền chị thắng hết tiền của mọi gã giàu, rồi ăn tối một mình. Bàn đẹp nhất phòng.', 'On the cruise ship I won every rich man\'s money, then had dinner alone. Best table in the room.'],
    ['me', 'Nghe cũng oai.', 'Sounds grand.'],
    ['soul', 'Oai được ba tối. Tối thứ tư chị bắt đầu nói chuyện với lọ muối.', 'For three nights. On the fourth I started talking to the salt shaker.'],
    ['soul', 'Nên cảm ơn vì đã ngồi đây. Lọ muối nói chuyện chán lắm.', 'So thank you for sitting here. The salt was dull company.'],
  ]),
  talk('mai', 3, 90219263, ROSE, T('Đồng hồ cát', 'The Hourglass'), [
    ['soul', 'Chị từng bị nhốt trong một cái đồng hồ cát. Cát ngập tới cổ, và chị quên dần tên từng người.', 'I was once locked in an hourglass. Sand up to my neck, and I forgot the names one by one.'],
    ['me', 'Chị nhớ lại bằng cách nào?', 'How did you get them back?'],
    ['soul', 'Có một tên ngốc cứ đứng ngoài gọi tên chị. Khản cả giọng.', 'Some idiot stood outside and kept calling my name. He lost his voice over it.'],
    ['soul', 'Cưng cũng quên gì đó rồi, chị nhìn là biết. Cứ đi tiếp đi, chị gọi cho.', 'You have forgotten something too, honey, I can tell. Keep walking. I will do the calling.'],
  ]),

  talk('haga', 1, 26185991, LEAF, T('Hộp diêm', 'The Matchbox'), [
    ['soul', 'Hê hê, xem này. Trong hộp diêm có con cánh cứng. Nó tên là Nữ Hoàng.', 'Heh heh, look. There is a beetle in this matchbox. Her name is Queen.'],
    ['me', 'Nó đang ngủ à?', 'Is she asleep?'],
    ['soul', 'Nó đang phục kích.', 'She is lying in ambush.'],
    ['tell', 'Con bọ phục kích thêm hai mươi phút nữa. Bạn cũng đợi cùng.', 'The beetle lies in ambush for another twenty minutes. You wait along.'],
  ]),
  talk('haga', 2, 91512835, LEAF, T('Những lá bài dưới biển', 'Cards in the Sea'), [
    ['soul', 'Ngươi nghe chuyện ta ném năm lá Exodia của Yugi xuống biển rồi chứ gì.', 'You have heard that I threw Yugi\'s Exodia cards into the sea, I suppose.'],
    ['me', 'Ai cũng nghe rồi.', 'Everyone has.'],
    ['soul', 'Hôm sau ta quay lại tìm. Lặn cả buổi. Nước lạnh. Nhặt được một cái ủng.', 'I went back the next day to look for them. Dived all morning. Cold water. I found a boot.'],
    ['soul', 'Kể cho ai thì ta chối đấy. Hê hê.', 'If you tell anyone, I will deny it. Heh.'],
  ]),
  talk('haga', 3, 87756343, LEAF, T('Kén', 'Cocoon'), [
    ['soul', 'Ngươi biết trong cái kén có gì không? Không phải con sâu mọc cánh. Nó tan ra thành nước hết.', 'Do you know what is inside a cocoon? Not a worm growing wings. It melts. All of it.'],
    ['soul', 'Rồi từ đống nước đó mới ra con bướm. Vậy mà con bướm vẫn nhớ những gì con sâu đã học.', 'Then the moth is made out of that soup. And the moth still remembers what the worm learned.'],
    ['me', 'Sao tự nhiên kể chuyện này?', 'Why tell me this?'],
    ['soul', 'Thì ngươi cứ hỏi trước đây mình là ai. Hê hê. Tan ra rồi thì bay thôi.', 'You keep asking who you used to be. Heh heh. You have melted already. Now fly.'],
  ]),

  talk('kajiki', 1, 3643300, BLUE, T('Cá nướng', 'Grilled Fish'), [
    ['soul', 'Ăn đi! Vừa câu xong. Đấu sĩ mà bụng đói thì rút bài cũng run tay.', 'Eat! Fresh from the hook. A hungry duelist draws with shaky hands.'],
    ['me', 'Con cá này... có phải nó vừa ở trong bộ bài của anh không?', 'This fish... was it not in your deck a minute ago?'],
    ['soul', 'Ha ha ha! ...Ăn đi.', 'Ha ha ha! ...Eat.'],
  ]),
  talk('kajiki', 2, 37721209, BLUE, T('Người cha', 'The Father'), [
    ['soul', 'Cha tôi ra khơi một ngày bão. Người ta tìm thấy cái thuyền. Không thấy ông.', 'My father went out on a stormy day. They found the boat. They did not find him.'],
    ['me', 'Tôi xin lỗi.', 'I am sorry.'],
    ['soul', 'Đừng! Không thấy nghĩa là còn đang câu. Người Truyền Thuyết đâu có về sớm.', 'Do not be! Not found means still fishing. Legendary men never come home early.'],
    ['soul', 'Mỗi lần thắng tôi lại hét ra biển. Lỡ ông ở gần đó.', 'Every time I win I shout it at the sea. In case he is near.'],
  ]),
  talk('kajiki', 3, 22702055, BLUE, T('Bản đồ nước', 'A Map of Water'), [
    ['soul', 'Biển không có đường. Vậy mà cá voi vẫn về đúng chỗ, năm nào cũng về.', 'There are no roads at sea. Whales still come home to the same place, every year.'],
    ['me', 'Chúng nhớ bằng cách nào?', 'How do they remember?'],
    ['soul', 'Chúng hát cho nhau nghe. Quên thì có con khác hát lại.', 'They sing it to each other. If one forgets, another sings it again.'],
    ['soul', 'Cậu cứ kể tôi nghe chuyến đi của cậu đi. Khi nào quên, tôi kể lại cho.', 'So tell me about your trips. When you forget, I will tell them back to you.'],
  ]),

  talk('rebecca', 1, 64752646, ROSE, T('Teddy bỏ phiếu', 'Teddy Votes'), [
    ['soul', 'Chúng ta sẽ biểu quyết xem đi đường nào. Tớ một phiếu, Teddy một phiếu, cậu một phiếu.', 'We vote on which road to take. One vote for me, one for Teddy, one for you.'],
    ['me', 'Teddy lúc nào cũng bỏ giống cậu.', 'Teddy always votes like you.'],
    ['soul', 'Vì Teddy thông minh.', 'Because Teddy is smart.'],
  ]),
  talk('rebecca', 2, 11384280, ROSE, T('Lớp cuối dãy', 'The Last Row'), [
    ['soul', 'Tớ vào đại học năm mười hai tuổi. Ghế cao quá, chân không chạm đất.', 'I went to university at twelve. The chairs were so high my feet never touched the floor.'],
    ['me', 'Có ai chơi cùng không?', 'Did anyone play with you?'],
    ['soul', 'Có người hỏi bài. Không giống nhau đâu.', 'They asked me for answers. That is not the same thing.'],
    ['soul', 'Cậu chưa hỏi bài tớ lần nào. Teddy để ý đấy.', 'You have never asked me for answers. Teddy noticed.'],
  ]),
  talk('rebecca', 3, 71413901, ROSE, T('Lời giải sai', 'The Wrong Proof'), [
    ['soul', 'Tớ tính ra ai xé cuốn sách rồi. Kiểm tra bốn lần.', 'I worked out who tore the book. I checked it four times.'],
    ['me', 'Là ai?', 'Who?'],
    ['soul', 'Tớ xóa bài giải rồi.', 'I erased the proof.'],
    ['me', 'Sao lại xóa?', 'Why?'],
    ['soul', 'Vì có những bài toán, nếu người khác giải hộ thì cậu sẽ không tin đáp số. Tớ học được điều đó từ Yugi.', 'Because with some problems, if somebody else solves them for you, you will not believe the answer. Yugi taught me that.'],
  ]),

  talk('solomon', 1, 93221206, GOLD, T('Trà và luật', 'Tea and Rules'), [
    ['soul', 'Tiệm ông có hai luật. Một, không chạy trong tiệm. Hai, ai cũng được uống trà.', 'My shop has two rules. One, no running. Two, everybody gets tea.'],
    ['me', 'Nếu cháu làm đổ trà lên bài thì sao ạ?', 'And if I spill the tea on a card?'],
    ['soul', 'Thì có luật số ba.', 'Then there is a third rule.'],
  ]),
  talk('solomon', 2, 33396948, GOLD, T('Lá bài không bán', 'Not for Sale'), [
    ['soul', 'Một người bạn cũ tặng ông lá Rồng Trắng. Có người trả cả gia tài, ông không bán.', 'An old friend gave me a Blue-Eyes. A man offered me a fortune. I did not sell.'],
    ['me', 'Vì nó hiếm ạ?', 'Because it was rare?'],
    ['soul', 'Vì nó còn dính vết trà của ông bạn ấy, ngay góc trái. Người mua chỉ hỏi về số công.', 'Because it still had his tea stain, bottom left. The buyer only asked about the ATK.'],
  ]),
  talk('solomon', 3, 38033121, GOLD, T('Hầm mộ', 'The Tomb'), [
    ['soul', 'Hồi trẻ ông đi khắp các hầm mộ, thắng mọi trò chơi. Một lần ông suýt chết vì một câu đố.', 'When I was young I went through every tomb and beat every game. One riddle nearly killed me.'],
    ['me', 'Câu đố hỏi gì ạ?', 'What did it ask?'],
    ['soul', 'Nó hỏi: "Ngươi chơi để làm gì?" Ông đứng đó cả đêm không trả lời được.', 'It asked: "What do you play for?" I stood there all night without an answer.'],
    ['soul', 'Giờ thì ông mở tiệm bài. Cháu thấy ông trả lời muộn không?', 'Now I run a card shop. Do you think my answer came too late?'],
  ]),

  talk('ishizu', 1, 82108372, GOLD, T('Ba giây nữa', 'Three Seconds from Now'), [
    ['soul', 'Ngươi sắp hỏi ta có thấy số xổ kỳ tới không.', 'You are about to ask me for next week\'s lottery numbers.'],
    ['me', 'Tôi đâu có...', 'I was not...'],
    ['soul', 'Có. Và ta sẽ nói không.', 'You were. And I will say no.'],
  ]),
  talk('ishizu', 2, 80441106, GOLD, T('Bầu trời đầu tiên', 'The First Sky'), [
    ['soul', 'Ta sinh ra dưới lòng đất. Mười mấy năm đầu, ta tưởng trời là một chữ trong sách.', 'I was born under the ground. For my first years I thought the sky was a word in a book.'],
    ['me', 'Lần đầu nhìn thấy thì sao?', 'What was it like to see it?'],
    ['soul', 'Em trai ta khóc. Ta nắm tay nó và nói là chói nắng thôi.', 'My brother cried. I held his hand and told him it was only the glare.'],
    ['soul', 'Ta thấy trước nhiều thứ lắm. Riêng bầu trời thì không thứ gì báo trước được.', 'I have foreseen many things. Nothing can prepare you for the sky.'],
  ]),
  talk('ishizu', 3, 16135253, GOLD, T('Tương lai bị xé', 'A Torn Future'), [
    ['soul', 'Ta từng thấy trận thua của mình, chắc chắn như mặt trời mọc. Rồi có người lật một lá bài, và nó không xảy ra.', 'I once saw my own defeat as surely as the sunrise. Then somebody turned a card and it did not happen.'],
    ['me', 'Vậy tương lai của tôi?', 'And my future?'],
    ['soul', 'Trang đó bị xé rồi. Ta chỉ thấy mép giấy.', 'That page is torn out. I only see the edge of the paper.'],
    ['soul', 'Đừng buồn. Ngươi là người duy nhất ở đây mà ta phải chờ mới biết. Ta thích thế.', 'Do not be sad. You are the only one here I must wait for to find out. I like that.'],
  ]),

  talk('judai', 1, 57116033, RED, T('Bánh mì trứng', 'The Egg Sandwich'), [
    ['soul', 'Căng tin có một cái bánh mì trứng vàng, mỗi ngày đúng một cái, bọc giấy giống hệt mấy cái khác!', 'The canteen has one golden egg sandwich a day, wrapped just like all the others!'],
    ['me', 'Cậu bốc trúng lần nào chưa?', 'Ever drawn it?'],
    ['soul', 'Ngày nào cũng trúng! Tớ có biết sao đâu. Rút bài cũng thế mà!', 'Every day! No idea how. Same as drawing cards!'],
  ]),
  talk('judai', 2, 35809262, RED, T('Ngủ trong lớp', 'Asleep in Class'), [
    ['soul', 'Tớ ngủ trong lớp là vì ban đêm Kuriboh Có Cánh hay kể chuyện.', 'I sleep in class because Winged Kuriboh tells stories at night.'],
    ['me', 'Nó kể gì?', 'What about?'],
    ['soul', 'Kuri kuri, kuri. Đoạn sau buồn lắm.', 'Kuri kuri, kuri. The ending is really sad.'],
    ['tell', 'Bạn gật đầu. Bạn không hiểu gì cả, nhưng đoạn sau đúng là buồn thật.', 'You nod. You understood nothing, and the ending was sad all the same.'],
  ]),
  talk('judai', 3, 21844576, RED, T('Khi hết vui', 'When It Stops Being Fun'), [
    ['soul', 'Có một hồi tớ quên mất đấu bài là vui. Chỉ cần thắng. Bạn bè đi hết lúc nào không hay.', 'There was a time I forgot duels were fun. I only had to win. My friends were gone before I noticed.'],
    ['me', 'Rồi làm sao cậu nhớ lại?', 'How did you remember?'],
    ['soul', 'Tớ thua một trận siêu hay! Hay tới mức tớ cười to lên. Thế là nhớ ra liền.', 'I lost a really great duel! So great that I laughed out loud. Then it all came back.'],
    ['soul', 'Nên nếu sau này cậu gặp một trận thua mà cậu ghét, thử nhìn lại xem. Biết đâu nó hay.', 'So if you ever meet a loss that you hate, take another look. It may have been a good one.'],
  ]),

  talk('shadi', 1, 32012841, DARK, T('Cân thử', 'A Test Weighing'), [
    ['soul', 'Ta cân mọi thứ. Trái tim, lời hứa, và gói bài mua ở cửa hàng.', 'I weigh everything. Hearts, promises, and booster packs in shops.'],
    ['me', 'Gói bài?', 'Booster packs?'],
    ['soul', 'Gói có lá lấp lánh nặng hơn một chút. Ta không tự hào về chuyện này.', 'The ones with a foil are slightly heavier. I am not proud of this.'],
  ]),
  talk('shadi', 2, 72989439, DARK, T('Căn phòng trong tim', 'Rooms of the Heart'), [
    ['soul', 'Chìa khóa của ta mở được căn phòng trong lòng người khác. Phòng của ngươi có rất nhiều kệ sách.', 'My key opens the room inside a heart. Yours is full of bookshelves.'],
    ['me', 'Nghe hay đấy chứ.', 'That sounds nice.'],
    ['soul', 'Kệ nào cũng trống. Chỉ có một cuốn, úp mặt xuống sàn.', 'Every shelf is empty. There is one book, lying face down on the floor.'],
    ['soul', 'Ta không lật nó lên. Đó không phải việc của khách.', 'I did not turn it over. A guest does not do that.'],
  ]),
  talk('shadi', 3, 65458948, DARK, T('Lông vũ', 'The Feather'), [
    ['soul', 'Người ta sợ cái cân vì nghĩ nó phạt kẻ có tội. Sai rồi. Nó chỉ hỏi một câu: ngươi có biết mình đang mang gì không?', 'People fear the scale because they think it punishes the guilty. Wrong. It asks one thing: do you know what you are carrying?'],
    ['me', 'Nếu không biết thì sao?', 'And if I do not?'],
    ['soul', 'Thì nặng. Biết rồi thì nhẹ. Cùng một thứ thôi.', 'Then it is heavy. Once you know, it is light. The very same thing.'],
    ['tell', 'Ông đặt một chiếc lông vũ vào tay bạn. Nó nặng hơn bạn nghĩ.', 'He puts a feather in your hand. It is heavier than you expected.'],
  ]),

  talk('pegasus', 1, 15259703, ROSE, T('Giờ hoạt hình', 'Cartoon Hour'), [
    ['soul', 'Suỵt! Đang chiếu phim. Con thỏ sắp rơi xuống vực rồi.', 'Shh! The cartoon is on. The rabbit is about to fall off the cliff.'],
    ['me', 'Nó có chết không?', 'Does he die?'],
    ['soul', 'Hoạt hình không ai chết cả, cậu bé. Vì thế ta mới xem.', 'Nobody dies in cartoons, my dear. That is why I watch them.'],
  ]),
  talk('pegasus', 2, 42386471, ROSE, T('Bức chân dung', 'The Portrait'), [
    ['me', 'Người trong tranh là ai vậy?', 'Who is the lady in the painting?'],
    ['soul', 'Cecelia. Ta vẽ nàng nhiều lần lắm. Lần nào cũng gần giống.', 'Cecelia. I painted her many times. It always came out almost right.'],
    ['soul', 'Ta tạo ra cả một trò chơi, tìm cả phép thuật cổ đại, chỉ để xóa chữ "gần" đó.', 'I made a whole game and dug up ancient magic, all to get rid of that "almost".'],
    ['soul', 'Uống nước quả nhé? Ta không thích nói chuyện này lúc khát.', 'Some fruit juice? I dislike this subject when I am thirsty.'],
  ]),
  talk('pegasus', 3, 64631466, ROSE, T('Con mắt', 'The Eye'), [
    ['soul', 'Cậu có biết điều tệ nhất khi đọc được suy nghĩ của mọi người không?', 'Do you know the worst part of reading every mind?'],
    ['me', 'Nghe thấy điều họ nghĩ về mình?', 'Hearing what they think of you?'],
    ['soul', 'Không. Là không ai còn kể cho cậu nghe điều gì nữa. Cậu biết hết rồi mà.', 'No. Nobody tells you anything any more. Why would they? You already know.'],
    ['soul', 'Đầu cậu có một góc ta không đọc được, tối om. Tuyệt vời! Kể ta nghe khi nào cậu tìm ra nhé.', 'There is one dark corner in your head I cannot read. Fabulous! Do tell me, once you find out.'],
  ]),

  talk('bakura', 1, 5434080, DARK, T('Hợp đồng', 'The Contract'), [
    ['soul', 'Ký vào đây. Chữ nhỏ thì khỏi đọc.', 'Sign here. Never mind the small print.'],
    ['me', 'Chữ nhỏ ghi: "Linh hồn bên B thuộc về bên A."', 'The small print says: "The soul of party B belongs to party A."'],
    ['soul', 'Hừ. Thời ta trộm mộ, chẳng ai biết đọc cả.', 'Tch. When I robbed tombs, nobody could read.'],
  ]),
  talk('bakura', 2, 31829185, DARK, T('Bánh kem', 'Cream Puffs'), [
    ['tell', 'Giọng nói bỗng nhiên nhẹ hẳn đi.', 'The voice suddenly turns soft.'],
    ['soul', 'Xin lỗi, tôi vừa ngủ gật à? Bạn có ăn bánh su kem không? Tôi mua nhiều quá.', 'Sorry, did I doze off? Would you like a cream puff? I bought too many.'],
    ['me', 'Cậu là... người kia?', 'You are... the other one?'],
    ['soul', 'Tôi là người đầu tiên chứ nhỉ. Mà nhanh lên nhé, hắn không thích đồ ngọt.', 'I think I was here first, actually. Better hurry, he hates sweets.'],
  ]),
  talk('bakura', 3, 67105242, DARK, T('Ngôi làng', 'The Village'), [
    ['soul', 'Có một ngôi làng toàn kẻ trộm. Một đêm, chín mươi chín người bị ném vào vạc vàng để đúc bảy món đồ đẹp.', 'There was a village of thieves. One night ninety-nine of them were thrown into molten gold to make seven pretty things.'],
    ['me', 'Còn người thứ một trăm?', 'And the hundredth?'],
    ['soul', 'Người thứ một trăm là một đứa trẻ, nấp sau bức tường. Nó nhớ hết.', 'The hundredth was a child behind a wall. He remembers all of it.'],
    ['soul', 'Người ta viết sách, rồi bỏ sót trang đó. Nên đừng tin cuốn sách quá. Hỏi xem nó thiếu gì.', 'They wrote the books and left that page out. So do not trust this one too much. Ask what is missing.'],
  ]),

  talk('marik', 1, 4335645, DARK, T('Xe máy', 'The Motorbike'), [
    ['soul', 'Ta từng định thống trị thế giới. Việc đầu tiên ta mua là một chiếc mô tô.', 'I once planned to rule the world. The first thing I bought was a motorbike.'],
    ['me', 'Để làm gì?', 'What for?'],
    ['soul', 'Ngươi thử sống mười năm trong hầm mộ đi, rồi sẽ hiểu gió thổi vào mặt sướng cỡ nào.', 'Try ten years in a tomb. Then you will know how good wind feels on your face.'],
  ]),
  talk('marik', 2, 40659562, DARK, T('Người anh', 'The Brother'), [
    ['soul', 'Odion tự khắc lên mặt mình để giống ta. Không ai bắt anh ấy.', 'Odion carved his own face to be like me. Nobody made him.'],
    ['me', 'Anh ấy thương cậu.', 'He loves you.'],
    ['soul', 'Ta mất rất lâu mới gọi được anh ấy là anh. Hai chữ thôi. Nặng hơn lá bài thần.', 'It took me ages to call him my brother. One word. Heavier than any god card.'],
  ]),
  talk('marik', 3, 102380, DARK, T('Kẻ trong gương', 'The Other One'), [
    ['soul', 'Có một kẻ sinh ra từ cơn giận của ta. Hắn làm những chuyện ta không dám nhớ.', 'Someone was born from my anger. He did things I did not dare to remember.'],
    ['me', 'Cậu đuổi hắn đi bằng cách nào?', 'How did you get rid of him?'],
    ['soul', 'Ta nhận lỗi. Từng chuyện một, trước mặt mọi người. Hắn nhỏ dần đi.', 'I owned up. One thing after another, in front of everyone. He got smaller each time.'],
    ['soul', 'Nếu ở cuối sách ngươi gặp ai giống mình, đừng vội đánh. À không, cứ đánh. Nhưng nghe hắn nói đã.', 'If someone at the end of the book looks like you, do not strike at once. Well, do strike. But listen first.'],
  ]),

  talk('phantom_duelist', 1, 18161786, DARK, T('Kẹp sách', 'The Bookmark'), [
    ['soul', 'Ngươi gấp góc trang làm dấu đấy à?', 'Did you fold the corner to mark your page?'],
    ['me', 'Có một chút.', 'Only a little.'],
    ['tell', 'Người Giữ Sách im lặng rất lâu.', 'The Keeper is silent for a very long time.'],
    ['soul', 'Ta đã tha thứ cho kẻ xé sách. Chuyện này thì ta cần thêm thời gian.', 'I have forgiven whoever tore the book. This one will take me longer.'],
  ]),
  talk('phantom_duelist', 2, 98502113, DARK, T('Mực', 'Ink'), [
    ['me', 'Ông viết mọi trận đấu thật à?', 'Do you really write down every duel?'],
    ['soul', 'Ta chỉ chép lại. Ta thêm vào đúng một thứ: ở mỗi trận thua, ta ghi người thua đã làm gì sáng hôm sau.', 'I only copy. I add one thing: under every loss I note what the loser did the next morning.'],
    ['me', 'Họ thường làm gì?', 'What do they usually do?'],
    ['soul', 'Xáo bài.', 'They shuffle.'],
  ]),
  talk('phantom_duelist', 3, 40737112, DARK, T('Trang trắng', 'The Blank Page'), [
    ['soul', 'Có một câu ta chưa nói với ai. Ta không nhớ mình đã bắt đầu giữ cuốn sách này từ bao giờ.', 'There is one thing I have told nobody. I do not remember when I began to keep this book.'],
    ['me', 'Có ai giữ nó trước ông không?', 'Was there a keeper before you?'],
    ['soul', 'Chắc là có. Chữ ở những trang đầu không phải chữ của ta. Nhưng giống lắm.', 'There must have been. The first pages are not in my hand. They come very close, though.'],
    ['soul', 'Ngươi viết thử một chữ xem nào. ...À. Không có gì. Đi tiếp đi.', 'Write a word for me. ...Ah. It is nothing. Go on.'],
  ]),
];

const byId = new Map(TALKS.map((x) => [x.id, x]));
export const talkDef = (id: string) => byId.get(id);
/** The three talks of a soul: open at this bond, read already. */
export function talksOf(meta: Pick<JourneyMeta, 'bond' | 'story'>, soul: string) {
  const level = bondLevel(meta, soul);
  return TALKS.filter((x) => x.soul === soul).map((x) => ({ talk: x, at: TALK_AT[x.n - 1], open: level >= TALK_AT[x.n - 1], read: meta.story.includes(x.id) }));
}
export const newTalk = (meta: Pick<JourneyMeta, 'bond' | 'story'>, soul: string) => talksOf(meta, soul).find((x) => x.open && !x.read);
