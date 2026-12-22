// The story of "The Torn Book": scenes, what the enemies say, and the 16 pages of a diary found in the lands.
// Nothing here changes the rules. A scene is shown once per profile (meta.story) and can be read again in the codex.

import type { JourneyMeta } from './meta.ts';
import { chapterDef, REGIONS, type Text } from './world.ts';

const T = (vi: string, en: string): Text => ({ vi, en });

export interface Line {
  /** character id, '' = narrator, 'you' = the player */
  who: string;
  text: Text;
}
export interface Scene {
  id: string;
  title: Text;
  /** card art behind the scene */
  art: number;
  hue: [string, string];
  lines: Line[];
}
const K = 'phantom_duelist';
const L = (who: string, vi: string, en: string): Line => ({ who, text: T(vi, en) });

const DARK: [string, string] = ['#b8b4c8', '#0e0c16'];

export const SCENES: Scene[] = [
  {
    id: 'prologue', art: 18161786, hue: DARK, title: T('Cuốn Sách Rách', 'The Torn Book'),
    lines: [
      L('', 'Có tiếng giấy sột soạt trong bóng tối.', 'Paper rustles somewhere in the dark.'),
      L(K, 'Tỉnh rồi à? Nhấc chân lên giúp ta. Ngươi đang giẫm lên trang 212.', 'Awake at last? Lift your foot, please. You are standing on page 212.'),
      L(K, 'Cuốn sách này nhớ mọi trận quyết đấu từng diễn ra. Đêm qua có kẻ đã xé nó.', 'This book remembers every duel ever fought. Last night somebody tore it.'),
      L(K, 'Trang rách rơi xuống đâu, chỗ đó mọc lên một vùng đất. Người trong trang cứ đấu mãi một trận, không dừng được.', 'Wherever a page fell, a land grew. The people on it keep fighting the same duel and cannot stop.'),
      L(K, 'Ta không rời khỏi đây được. Ngươi thì có. Cầm bộ bài lên, đi nhặt chúng về cho ta.', 'I cannot leave this place. You can. Take a deck and bring the pages back to me.'),
      L(K, 'Mỗi chuyến đi ngươi sẽ nhớ ra một ít. Đừng vứt những mảnh ký ức đó. Chúng có giá lắm đấy.', 'Every trip you will remember a little. Do not throw those shards away. They are worth more than you think.'),
    ],
  },
  {
    id: 'chapter:kingdom', art: 15259703, hue: ['#e0668a', '#1a1030'], title: T('Vương Quốc Đấu Sĩ', 'Duelist Kingdom'),
    lines: [
      L('', 'Một phong bì màu tím nằm sẵn trên bàn. Bên trong là một chiếc găng tay và ba ngôi sao.', 'A purple envelope waits on the table. Inside: a glove and three stars.'),
      L('pegasus', 'Mỗi ngôi sao là một mạng, cậu bé ạ. Hết sao thì về nhà bơi chó nhé!', 'Each star is a life, my dear. No stars left? Then you swim home!'),
      L(K, 'Đừng nghe hắn. Hắn cũng chỉ là chữ trên giấy. Nhưng cẩn thận, chữ của hắn biết đọc suy nghĩ.', 'Ignore him. He is only ink on paper. Mind you, his ink can read thoughts.'),
    ],
  },
  {
    id: 'chapter:battle_city', art: 62121, hue: ['#4f8ee0', '#101a30'], title: T('Thành Phố Quyết Đấu', 'Battle City'),
    lines: [
      L('', 'Khí cầu của Kaiba Corp lượn trên những mái nhà. Loa phóng thanh rè rè.', 'A Kaiba Corp blimp circles over the roofs. The loudspeakers crackle.'),
      L('kaiba', 'Luật ở đây chỉ có một dòng: thua thì để lại lá bài mạnh nhất. Ai không chịu được thì đi bán vé số.', 'My rule fits on one line: the loser leaves their best card. If you cannot bear it, go sell lottery tickets.'),
      L(K, 'Trong đám đông có người mang theo thứ không nên có ở một giải đấu. Ngươi sẽ biết khi trời tối hẳn.', 'Someone in the crowd carries a thing that has no place in a tournament. You will know when it gets really dark.'),
    ],
  },
  {
    id: 'chapter:academy', art: 33550694, hue: ['#d64a3a', '#241034'], title: T('Học Viện GX', 'Duel Academy GX'),
    lines: [
      L('', 'Chuông vào lớp reo. Bạn trễ mười phút.', 'The bell rings. You are ten minutes late.'),
      L('chronos', 'Mamma mia! Lại một đứa nữa! Cầm lấy hai lá Dung Hợp, ngồi xuống, và đừng làm hỏng giáo án của ta!', 'Mamma mia! Another one! Take two Polymerizations, sit down, and do not ruin my lesson plan!'),
      L('judai', 'Này, thầy ấy khó tính vậy thôi. Giờ ra chơi đấu một trận nhé?', 'Hey, he is not that bad. Duel me at recess?'),
      L(K, 'Trang này ta thích. Ở đây chưa ai bị xóa tên cả.', 'I like this page. Nobody has been erased from it yet.'),
    ],
  },
  {
    id: 'chapter:memory', art: 76754619, hue: ['#e0b850', '#241406'], title: T('Ký Ức Pharaoh', "The Pharaoh's Memory"),
    lines: [
      L('', 'Cát chảy ra từ gáy sách, và không có dấu hiệu dừng lại.', 'Sand runs out of the spine of the book and shows no sign of stopping.'),
      L('shadi', 'Phần này không được viết bằng mực. Đi vào thì đừng gọi tên ai mà ngươi không chắc.', 'This part was not written in ink. Inside, do not call anyone by a name you are not sure of.'),
      L(K, 'Ba vị thần ngủ ở đây. Hạ được kẻ canh cửa thì hỏi mượn. Họ cho mượn nhiều hơn người ta tưởng.', 'Three gods sleep here. Beat the ones at the doors, then ask to borrow them. They lend more often than people think.'),
      L(K, 'Đi chậm thôi. Con đường dài nhất trong cả cuốn sách đấy.', 'Pace yourself. It is the longest road in the whole book.'),
    ],
  },
  {
    id: 'chapter:tower', art: 37313786, hue: ['#8a78b8', '#120c20'], title: T('Tháp Vô Tận', 'The Endless Tower'),
    lines: [
      L(K, 'Mấy trang này ta không xếp được vào đâu, nên chồng chúng lên nhau.', 'I could not find a place for these pages, so I stacked them.'),
      L('', 'Bạn ngước nhìn. Cầu thang đi lên, rồi đi lên tiếp.', 'You look up. The stairs go up, and then up some more.'),
      L(K, 'Không, không có tầng cuối. Đừng hỏi ta nữa. Hỏi tầng cao nhất ngươi tới được ấy.', 'No, there is no last floor. Stop asking. Ask how high you can get instead.'),
    ],
  },
  {
    id: 'chapter:arena', art: 40737112, hue: ['#e08a3a', '#1c0f08'], title: T('Võ Đài Ký Ức', 'The Memory Arena'),
    lines: [
      L('', 'Có tiếng đập cửa từ trong kệ sách. Không phải một, mà rất nhiều.', 'Something is banging on the bookshelf from the inside. Not one thing. Many.'),
      L(K, 'Bộ bài cũ của ngươi đấy. Ta cất chúng vào hộp, chúng không chịu nằm yên.', 'Your old decks. I put them in boxes and they will not lie still.'),
      L('you', 'Chúng muốn gì?', 'What do they want?'),
      L(K, 'Đấu tiếp. Ta đã dọn một góc thư viện cho các ngươi. Làm ơn đánh khẽ thôi, đây vẫn là thư viện.', 'More duels. I cleared a corner of the library for you. Keep it down, please, this is still a library.'),
    ],
  },
  {
    id: 'chapter:last_page', art: 18161786, hue: DARK, title: T('Trang Cuối Cùng', 'The Last Page'),
    lines: [
      L(K, 'Đủ rồi. Bốn chương kia ngươi mang về cả rồi. Sách đọc được rồi. Cảm ơn. Về đi.', 'That will do. You brought four chapters back. The book can be read again. Thank you. Go home.'),
      L('you', 'Còn thiếu một trang.', 'One page is missing.'),
      L(K, 'Ta biết. Ta đang giữ nó.', 'I know. I am holding it.'),
      L('', 'Lần đầu tiên, Người Giữ Sách không nhìn vào bạn khi nói.', 'For the first time the Keeper does not look at you while speaking.'),
      L(K, 'Trên trang này có kẻ biết rõ bộ bài của ngươi. Hắn dùng chính nó. Đừng nói ta không cảnh báo.', 'Someone on this page knows your deck very well. He plays it. Do not say I never warned you.'),
    ],
  },
  {
    id: 'chapter:daily', art: 50913601, hue: ['#d8b038', '#241406'], title: T('Trang Hôm Nay', "Today's Page"),
    lines: [
      L(K, 'Mỗi ngày cuốn sách tự viết thêm một trang, giống nhau với mọi người đọc.', 'Every day the book writes one page by itself, the same for every reader.'),
      L(K, 'Ngày mai nó biến mất. Điểm số thì ở lại.', 'Tomorrow it is gone. The score stays.'),
    ],
  },
  // ------------------------------------------------------------ epilogues
  {
    id: 'end:kingdom', art: 15259703, hue: ['#e0668a', '#1a1030'], title: T('Trang Thứ Nhất Trở Về', 'The First Page Returns'),
    lines: [
      L('pegasus', 'Thua mà vẫn vui, lạ thật. Ta quên mất cảm giác này lâu lắm rồi.', 'I lost and yet it was fun. How odd. I had forgotten that feeling.'),
      L('', 'Hòn đảo gấp lại thành một tờ giấy và nằm gọn trong tay bạn.', 'The island folds into a sheet of paper and settles in your hand.'),
      L(K, 'Nhanh hơn ta nghĩ. Hai nơi khác vừa mở ra: một thành phố, và một trường học. Chọn đi.', 'Quicker than I thought. Two more places have opened: a city and a school. Your choice.'),
    ],
  },
  {
    id: 'end:battle_city', art: 62121, hue: ['#4f8ee0', '#101a30'], title: T('Đèn Thành Phố Tắt Dần', 'The City Lights Go Out'),
    lines: [
      L('', 'Khí cầu hạ cánh. Đám đông vỗ tay rồi mờ đi, từng hàng một.', 'The blimp lands. The crowd claps, then fades, row by row.'),
      L('kaiba', 'Ta không thua. Ta chỉ chưa thắng. Viết câu đó vào sách.', 'I did not lose. I have not won yet. Write that in the book.'),
      L(K, 'Ta viết rồi. Hắn bắt ta viết câu đó bốn mươi lần rồi.', 'I did. He has made me write it forty times.'),
      L(K, 'Dưới nền thành phố có cát. Ngươi biết cát dẫn tới đâu mà.', 'There is sand under the pavement. You know where sand leads.'),
    ],
  },
  {
    id: 'end:academy', art: 33550694, hue: ['#d64a3a', '#241034'], title: T('Lễ Tốt Nghiệp', 'Graduation Day'),
    lines: [
      L('chronos', 'Ta cho ngươi qua môn! Nhưng chữ viết xấu quá, trừ nửa điểm!', 'You pass! Half a point off for the handwriting!'),
      L('judai', 'Trận vừa rồi hay ghê! Mai đấu nữa nhé. Ở đây lúc nào cũng là mai.', 'That was a great duel! Again tomorrow? It is always tomorrow here.'),
      L(K, 'Ngươi thấy không, có người chẳng muốn được cứu. Họ chỉ muốn có người đấu cùng.', 'You see, some of them do not want saving. They only want somebody to duel.'),
    ],
  },
  {
    id: 'end:memory', art: 76754619, hue: ['#e0b850', '#241406'], title: T('Cái Tên', 'The Name'),
    lines: [
      L('yugi', 'Cảm ơn bạn. Thua một trận xứng đáng còn nhẹ lòng hơn thắng một nghìn trận lặp lại.', 'Thank you. One loss worth having is lighter than a thousand wins on repeat.'),
      L('', 'Cát ngừng chảy. Trong cung điện vang lên một cái tên, và bạn nghe rõ nó.', 'The sand stops. A name echoes through the court, and you hear it clearly.'),
      L('', 'Không phải tên của Pharaoh. Là tên của bạn.', "It is not the Pharaoh's name. It is yours."),
      L(K, 'Đừng để ý. Trang giấy cũ, mực nhòe thôi.', 'Never mind that. Old paper. The ink has run.'),
    ],
  },
  {
    id: 'end:last_page', art: 18161786, hue: DARK, title: T('Khép Sách', 'The Book Closes'),
    lines: [
      L('shadow', 'Ngươi thắng ta bằng gì? Bộ bài này là của ta mà.', 'How did you beat me? That deck is mine.'),
      L('you', 'Tôi thua đủ nhiều để biết nó hụt ở đâu.', 'I have lost with it often enough to know where it breaks.'),
      L('', 'Cái bóng nhìn xuống bàn tay mình. Trong tay hắn là mép giấy bị xé, vừa khít với cuốn sách.', 'The shadow looks at its own hand. It holds a torn edge of paper that fits the book exactly.'),
      L(K, 'Hắn là phần ngươi đã xé ra đêm đó: đêm ngươi thua một trận và không chịu được khi nhìn thấy nó nằm trong sách.', 'That is the part you tore out that night, when you lost a duel and could not stand to see it written down.'),
      L(K, 'Ngươi muốn xóa một dòng. Cả cuốn sách rách theo.', 'You wanted one line gone. The whole book came apart with it.'),
      L('you', 'Vậy ông là ai?', 'Then who are you?'),
      L('', 'Người Giữ Sách tháo mặt nạ. Phía sau là trang giấy trắng.', 'The Keeper takes off the mask. Behind it is a blank page.'),
      L(K, 'Là người đọc. Ai cầm cuốn sách thì là ta. Giờ đến lượt ngươi viết dòng cuối.', 'The reader. Whoever holds the book is me. The last line is yours to write.'),
      L('', 'Bạn viết: "Trận đó tôi thua." Nét mực khô rất nhanh.', 'You write: "I lost that one." The ink dries quickly.'),
      L('', 'Cuốn sách khép lại. Rồi, vì vẫn còn rất nhiều giấy trắng, nó lại mở ra.', 'The book closes. Then, since there is plenty of blank paper left, it opens again.'),
    ],
  },
];

const byId = new Map(SCENES.map((s) => [s.id, s]));
export const sceneDef = (id: string): Scene | undefined => byId.get(id);

/** Scenes to play before a run of this chapter: the prologue on the first run ever, the chapter's own the first time. */
export function openingScenes(meta: Pick<JourneyMeta, 'story'>, chapter: string, daily = false): string[] {
  const own = daily ? 'chapter:daily' : `chapter:${chapter}`;
  return ['prologue', own].filter((id) => byId.has(id) && !meta.story.includes(id));
}
/** The epilogue of a chapter just won, when it was not seen yet. */
export function endingScene(meta: Pick<JourneyMeta, 'story'>, chapter: string): string | null {
  const id = `end:${chapter}`;
  return byId.has(id) && !meta.story.includes(id) ? id : null;
}

// ---------------------------------------------------------------- the diary

/** One page per land, found when its boss falls for the first time. Together they tell who tore the book. */
export const PAGES: { region: string; no: number; text: Text }[] = [
  { region: 'forest', no: 1, text: T('Hôm nay tôi mua bộ bài đầu tiên. Bốn mươi lá, đủ hình, chẳng lá nào hợp lá nào. Tôi thấy nó hoàn hảo.', 'I bought my first deck today. Forty cards, every kind of picture, no two that go together. I think it is perfect.') },
  { region: 'sea', no: 2, text: T('Thắng trận đầu! Đối thủ sáu tuổi. Vẫn tính.', 'First win! My opponent was six. It still counts.') },
  { region: 'canyon', no: 3, text: T('Tôi phát hiện ra quái to hơn thì thắng. Ngày mai tôi sẽ mang toàn quái to.', 'I found out that the bigger monster wins. Tomorrow I bring only big ones.') },
  { region: 'sky', no: 4, text: T('Tôi mang toàn quái to và không gọi được con nào. Hóa ra còn có cấp sao.', 'I brought only big monsters and could not summon a single one. Apparently there are levels.') },
  { region: 'casino', no: 5, text: T('Có người bảo tôi may mắn. Tôi bảo họ tôi luyện tập. Thật ra là tôi tung xu.', 'Someone called me lucky. I said I practise. The truth is that I toss coins.') },
  { region: 'toon', no: 6, text: T('Ở tiệm bài có một cuốn sách lớn. Ông chủ nói nó tự viết. Tôi lật ra và thấy trận đấu hôm qua của mình. Sai một chỗ: tôi không khóc.', 'There is a big book in the card shop. The owner says it writes itself. I opened it and found my duel from yesterday. One mistake: I did not cry.') },
  { region: 'academy', no: 7, text: T('Tôi bắt đầu đọc sách trước mỗi trận. Biết trước đối thủ từng thua thế nào thì dễ thắng lắm.', 'I read the book before every duel now. It is easy to win when you know how they lost before.') },
  { region: 'factory', no: 8, text: T('Mười một trận thắng liên tiếp. Người ta thôi gọi tên tôi, họ gọi tôi là "người đó".', 'Eleven wins in a row. People no longer use my name. They say "that one".') },
  { region: 'theatre', no: 9, text: T('Ba mươi trận. Tôi không còn nhớ mặt ai mình đã đấu. Sách nhớ hộ rồi.', 'Thirty wins. I cannot recall the face of anyone I beat. The book does it for me.') },
  { region: 'tower', no: 10, text: T('Bảy mươi trận. Bộ bài của tôi hoàn hảo. Tôi không thay lá nào nữa, cũng không cười nữa.', 'Seventy wins. My deck is perfect. I no longer change cards, and I no longer laugh.') },
  { region: 'maze', no: 11, text: T('Chín mươi chín trận. Đêm nay ông chủ tiệm hỏi tôi có muốn đấu với ông một ván cho vui không. Cho vui. Tôi suýt quên từ đó.', 'Ninety-nine. Tonight the shop owner asked if I would play him, just for fun. For fun. I had nearly forgotten those words.') },
  { region: 'graveyard', no: 12, text: T('Tôi thua.', 'I lost.') },
  { region: 'tomb', no: 13, text: T('Ông ấy bảo: "Ván hay quá!" rồi đi pha trà. Tôi ngồi lại với cuốn sách và nhìn mực hiện lên từng chữ.', '"What a game!" he said, and went to make tea. I stayed with the book and watched the ink appear, word by word.') },
  { region: 'pharaoh', no: 14, text: T('Chỉ một dòng thôi. Một trăm trận, chỉ một dòng xấu. Nếu xé thật khéo thì sẽ không ai biết.', 'A single line. A hundred duels and one ugly line. If I tear carefully, nobody will ever know.') },
  { region: 'shadow', no: 15, text: T('Nó không chịu rách một dòng. Nó kêu như có người ở trong. Tôi vẫn kéo.', 'It would not tear at one line. It cried out as if someone were inside. I kept pulling.') },
  { region: 'void', no: 16, text: T('Tôi không nhớ mình là ai. Có người đeo mặt nạ bảo tôi nhấc chân lên, tôi đang giẫm vào trang 212.', 'I do not remember who I am. Someone in a mask is asking me to lift my foot. I am standing on page 212.') },
];
/** Bosses that end each land, also the ones a chapter puts there. */
const EXTRA_BOSS: Record<string, string[]> = { pharaoh: ['yugi_master'], void: ['shadow'] };
export function pageFound(meta: Pick<JourneyMeta, 'bosses'>, region: string): boolean {
  const def = REGIONS.find((r) => r.id === region);
  return !!def && [...def.bosses, ...(EXTRA_BOSS[region] ?? [])].some((id) => (meta.bosses[id] ?? 0) > 0);
}

// ---------------------------------------------------------------- what the enemies say

export interface Voice {
  /** before the duel */
  hello: Text;
  /** the player won */
  bye: Text;
}
const V = (hv: string, he: string, bv: string, be: string): Voice => ({ hello: T(hv, he), bye: T(bv, be) });

export const VOICES: Record<string, Voice> = {
  anzu: V('Đấu nhẹ tay thôi nhé, mình vừa tập nhảy xong!', 'Go easy on me, I just came from dance practice!', 'Hay lắm! Đứng dậy nào, còn đường dài mà.', 'Nice one! Up you get, it is a long road.'),
  ryuzaki: V('Khủng long tuyệt chủng rồi á? Ai nói với mày thế?', 'Dinosaurs went extinct? Who told you that?', 'Được rồi, giờ thì tuyệt chủng thật.', 'Fine. Now they are extinct.'),
  honda: V('Tôi không rành luật lắm, nhưng tôi đấm rất khỏe.', 'I am shaky on the rules, but I punch hard.', 'Ê, lá đó đọc thế nào ấy nhỉ?', 'Hey, what did that card say again?'),
  mokuba: V('Anh hai bảo tôi canh cửa. Cậu không qua được đâu!', 'My brother told me to guard this door. You are not getting past!', 'Đừng kể với anh hai nhé!', "Don't tell my brother!"),
  haga: V('Hi hi hi. Bướm đêm nhà ta đói rồi.', 'Hee hee hee. My little moth is hungry.', 'Không thể nào! Sâu bọ không bao giờ thua!', 'Impossible! Bugs never lose!'),
  kajiki: V('Biển hôm nay động lắm. Giữ chắc quái của cậu vào!', 'Rough seas today. Hold on to your monsters!', 'Sóng to đấy. Cha tôi mà thấy chắc sẽ thích cậu.', 'That was some wave. My father would have liked you.'),
  bonz: V('Ngươi có nghe thấy tiếng gõ dưới đất không?', 'Do you hear the knocking underground?', 'Họ bảo... hẹn gặp lại ngươi.', 'They say... see you soon.'),
  panik: V('Tắt đèn đi. Rồi ta bắt đầu.', 'Lights out. Then we begin.', 'Đứa nào bật đèn đấy?!', 'Who turned on the lights?!'),
  mai: V('Nước hoa hay trực giác? Đoán xem tôi biết bài trên tay bằng gì.', 'Perfume or intuition? Guess how I know my cards.', 'Cậu có gu đấy. Lần sau tôi không nhường đâu.', 'You have style. Next time I will not go easy.'),
  keith: V('Ở Mỹ, tụi này không chào hỏi.', 'In America we skip the hellos.', 'Cái này gian lận! Tôi biết gian lận trông thế nào mà!', 'You cheated! I know what cheating looks like!'),
  rebecca: V('Teddy bảo bạn sẽ thua trong bảy lượt.', 'Teddy says you lose in seven turns.', 'Teddy tính sai rồi. Lần đầu tiên đấy!', 'Teddy miscounted. That never happens!'),
  duke: V('Tung xúc xắc nhé? Mặt nào cũng là mặt của tôi.', 'Shall we roll? Every side is my side.', 'Hôm nay xúc xắc thích cậu hơn.', 'The dice like you better today.'),
  jonouchi: V('Tới luôn! Tỉ lệ thắng của tôi hôm nay là năm mươi phần trăm. Hoặc hơn!', 'Bring it! My odds today are fifty percent. Or better!', 'Aaa! Suýt nữa thì! Đấu lại không?', 'Argh! So close! Rematch?'),
  espa_roba: V('Sóng não của ngươi đang nói... ngươi có một lá Bẫy.', 'Your brainwaves say... you hold a Trap.', 'Các em ơi, tắt ống nhòm đi, anh thua rồi.', 'Put the binoculars away, boys. I lost.'),
  bakura: V('Ngươi mang linh hồn theo à? Tốt. Ta đang thiếu.', 'You brought your soul along? Good. I was running low.', 'Cứ giữ lấy đi. Ta biết ngươi ngủ ở đâu.', 'Keep it for now. I know where you sleep.'),
  strings: V('...', '...', '... ... ...', '... ... ...'),
  odion: V('Ta không muốn hại ngươi. Nhưng ta đã đặt sẵn bốn cái bẫy.', 'I wish you no harm. I have set four traps all the same.', 'Ngươi thấy cả bốn. Đi đi, đừng để Marik biết.', 'You saw all four. Go, before Marik hears.'),
  ishizu: V('Ta đã thấy trận này kết thúc. Xin lỗi trước nhé.', 'I have already seen how this ends. My apologies in advance.', 'Đoạn này... không có trong những gì ta thấy.', 'This part... was not in what I saw.'),
  arkana: V('Hãy chọn một lá, bất kỳ lá nào. Rồi tạm biệt nó.', 'Pick a card, any card. Then say goodbye to it.', 'Tiết mục này kết thúc sai rồi! Hạ màn, hạ màn!', 'That is not how the act ends! Curtain! Curtain!'),
  paradox: V('Một cửa sống, một cửa chết. Anh em ta nói thật hoặc nói dối.', 'One door is life, one is death. We tell the truth, or we do not.', 'Ngươi đi xuyên tường! Thế là ăn gian!', 'You walked through the wall! That is cheating!'),
  kaiba: V('Ngươi có ba phút. Ta còn cuộc họp.', 'You have three minutes. I have a meeting.', 'Hủy cuộc họp đi. Đấu lại.', 'Cancel the meeting. Again.'),
  yugi: V('Trò chơi bắt đầu! Hãy cho tôi thấy trái tim của bộ bài.', 'It is time to duel! Show me the heart of your deck.', 'Một trận tuyệt vời. Bài của bạn rất yêu bạn.', 'A wonderful duel. Your cards love you.'),
  pegasus: V('Ồ, đừng nghĩ to thế, cậu bé. Ta nghe thấy hết.', 'Oh, do not think so loudly, my dear. I hear all of it.', 'Tuyệt vời! Ta không đoán được cú đó!', 'Fabulous! I did not see that one coming!'),
  marik: V('Từ giờ mỗi con quái ngươi mất, ngươi sẽ cảm thấy nó.', 'From now on you will feel every monster you lose.', 'Đau... thì ra là cảm giác này.', 'So this... is what it feels like.'),
  misawa: V('Tôi đã tính: xác suất cậu thắng là 12,5%.', 'I did the maths: your chance is 12.5%.', 'Vậy tức là hôm nay rơi vào một trên tám.', 'Then today was the one in eight.'),
  manjoume: V('Manjoume Sấm Sét! Nhớ cái tên này, nhớ cả chữ Sấm Sét!', 'Manjoume Thunder! Remember the name, and the Thunder!', 'Một, mười, trăm, nghìn... thua. Hừ!', 'One, ten, hundred, thousand... lost. Hmph!'),
  solomon: V('Ngồi xuống đi cháu. Trà nóng, mà bài cũng nóng.', 'Have a seat, child. The tea is hot, and so are my cards.', 'Ván hay quá! Để ông đi pha thêm trà.', 'What a game! Let me make more tea.'),
  lumis: V('Hai chọi một. Người ta gọi thế là không công bằng. Chúng ta gọi thế là thứ Tư.', 'Two against one. People call it unfair. We call it Wednesday.', 'Tại ngươi đấy! — Không, tại ngươi!', 'This is your fault! — No, yours!'),
  chronos: V('Mamma mia! Đi học muộn mà còn dám thách đấu giáo sư?', 'Mamma mia! Late for class, and now you challenge the professor?', 'Ta... ta để cho ngươi thắng! Vì mục đích sư phạm!', 'I... I let you win! For educational purposes!'),
  judai: V('Gotcha! Hôm nay chắc chắn sẽ vui lắm đây!', 'Gotcha! This is going to be so much fun!', 'Gotcha! Trận đấu vui thật đấy!', 'Gotcha! That was a great duel!'),
  shadi: V('Đặt trái tim ngươi lên cân. Đừng lo, thường thì ta trả lại.', 'Put your heart on the scale. Do not worry, I usually give it back.', 'Nhẹ hơn lông vũ. Hiếm đấy.', 'Lighter than a feather. That is rare.'),
  kaiba_master: V('Ta đã xây lại cả thành phố này chỉ để đấu trận này. Đừng làm ta thất vọng.', 'I rebuilt this whole city for one duel. Do not disappoint me.', 'Ta không thua. Ta chỉ chưa thắng.', 'I did not lose. I have not won yet.'),
  yugi_master: V('Đây là trận cuối của tôi. Xin hãy đấu bằng tất cả những gì bạn có.', 'This is my last duel. Please give it everything you have.', 'Cánh cửa mở rồi. Cảm ơn bạn.', 'The door is open. Thank you.'),
  phantom_duelist: V('Ta đã nói rồi, về đi. Trang này không dành cho ngươi.', 'I told you to go home. This page is not for you.', 'Vậy thì đọc đi. Đọc cho hết.', 'Then read it. Read all of it.'),
  shadow: V('Cuối cùng cũng gặp. Ta giữ trận thắng của ngươi, còn ngươi giữ trận thua của ta.', 'We meet at last. I keep your wins. You keep my loss.', 'Vậy là... ta được phép thua sao?', 'So... I am allowed to lose?'),
  keith_gambler: V('Tất tay. Của ngươi trước.', 'All in. Yours first.', 'Lần sau dùng đồng xu của tôi!', 'Next time we use my coin!'),
  ishizu_oracle: V('Ba lá tới của ngươi: ta đã xem rồi.', 'Your next three cards: I have already looked.', 'Tương lai vừa đổi. Lạ thật.', 'The future just moved. How strange.'),
  ryuzaki_king: V('Quỳ xuống! Vua khủng long đến rồi!', 'On your knees! The dinosaur king is here!', 'Ngai vàng... nứt rồi.', 'The throne... it cracked.'),
  odion_traps: V('Bước nào của ngươi cũng đã có tên trong mộ này.', 'Every step you take already has a name in this tomb.', 'Ngươi đi mà không để lại dấu chân.', 'You walked and left no footprints.'),
  duke_greed: V('Vàng của cậu nghe kêu vui tai quá.', 'Your gold makes such a lovely sound.', 'Thôi được, chia đôi nhé? Không à?', 'All right, half each? No?'),
  mai_dance: V('Khi nhạc bắt đầu thì không ai được ngồi.', 'Once the music starts nobody sits down.', 'Hết nhạc rồi. Cậu nhảy khá đấy.', 'The music stopped. You dance well.'),
};

/** Special words when the soul the player follows meets someone who knows them. */
const MEETINGS: Record<string, Text> = {
  'kaiba>yugi': T('Kaiba? Sao cậu lại đứng sau lưng người khác?', 'Kaiba? Since when do you stand behind someone else?'),
  'kaiba>yugi_master': T('Kaiba, cậu tới tận đây để đấu với tôi lần cuối sao?', 'Kaiba, you came all this way for one last duel?'),
  'kaiba>kaiba': T('Một bản sao của ta? Để ta cho ngươi thấy bản gốc.', 'A copy of me? Let me show you the original.'),
  'kaiba>mokuba': T('Anh hai?! Khoan, em phải đánh với anh à?', 'Big brother?! Wait, I have to fight you?'),
  'kaiba>pegasus': T('Kaiba boy! Công ty của cậu dạo này thế nào?', 'Kaiba-boy! And how is that company of yours?'),
  'yugi>kaiba': T('Yugi. Ta biết ngươi ở trong đó. Ra đây.', 'Yugi. I know you are in there. Come out.'),
  'yugi>kaiba_master': T('Yugi! Cả thành phố này là lời thách đấu gửi ngươi!', 'Yugi! This whole city is my challenge to you!'),
  'yugi>pegasus': T('Yugi boy! Lâu quá không gặp! Con mắt ta nhớ cậu lắm!', 'Yugi-boy! It has been too long! My eye missed you!'),
  'yugi>bakura': T('Pharaoh... Mùi của ngươi ba nghìn năm rồi vẫn thế.', 'Pharaoh... three thousand years and you still smell the same.'),
  'yugi>solomon': T('Yugi đấy à cháu? Ông không nương tay đâu nhé!', 'Is that you, Yugi? Grandpa will not go easy!'),
  'yugi>yugi': T('Tôi đang nhìn vào gương, hay gương đang nhìn vào tôi?', 'Am I looking in a mirror, or is it looking at me?'),
  'jonouchi>yugi': T('Jonouchi! Trận mình hẹn nhau, đấu luôn ở đây nhé!', 'Jonouchi! The duel we promised each other. Here and now!'),
  'jonouchi>kaiba': T('Lại là ngươi à, đồ chó con. Đừng làm bẩn sàn.', 'You again, mutt. Do not dirty the floor.'),
  'jonouchi>mai': T('Jonouchi? Cậu vẫn còn nợ tôi một bữa tối.', 'Jonouchi? You still owe me dinner.'),
  'anzu>yugi': T('Anzu? Vậy thì tôi càng phải đấu hết mình.', 'Anzu? Then I must give it my all.'),
  'anzu>honda': T('Ơ Anzu, cậu cũng ở đây hả? Đợi tớ chỉnh lại tóc!', 'Oh, Anzu, you too? Let me fix my hair!'),
  'mai>jonouchi': T('Mai?! T-tôi có đỏ mặt đâu!', 'Mai?! I-I am not blushing!'),
  'marik>ishizu': T('Em trai của chị... Lần này chị sẽ kéo em ra.', 'My brother... this time I will pull you out.'),
  'marik>odion': T('Chủ nhân Marik. Xin hãy tha thứ cho tôi.', 'Master Marik. Forgive me.'),
  'marik>marik': T('Hai chúng ta trong một cái đầu đã là chật rồi.', 'Two of us in one head was already crowded.'),
  'ishizu>marik': T('Chị à. Chị nhìn thấy gì ở cuối trận này?', 'Sister. What do you see at the end of this one?'),
  'odion>marik': T('Rishid? Ngươi đứng nhầm phía rồi.', 'Rishid? You are standing on the wrong side.'),
  'bakura>yugi': T('Bakura! Trả lại thân xác cho cậu ấy!', 'Bakura! Give him back his body!'),
  'bakura>shadi': T('Kẻ trộm mộ. Cái cân này nhớ ngươi.', 'Tomb robber. This scale remembers you.'),
  'pegasus>kaiba': T('Pegasus. Lần này không có con mắt đó đâu.', 'Pegasus. No Eye to help you this time.'),
  'pegasus>pegasus': T('Ôi, một quý ông thật bảnh! À, là ta.', 'My, what a handsome gentleman! Oh, it is me.'),
  'judai>chronos': T('Judai! Bài tập về nhà đâu?!', 'Judai! Where is your homework?!'),
  'judai>manjoume': T('Judai! Lần này tao cho mày biết thế nào là Sấm Sét!', 'Judai! Today you learn what Thunder means!'),
  'judai>judai': T('Ơ, tớ à? Hay quá, tớ luôn muốn thử đấu với tớ!', 'Huh, me? Awesome, I always wanted to duel me!'),
  'phantom_duelist>phantom_duelist': T('Đừng nhìn ta như vậy. Ngươi cũng từng nói y hệt.', 'Do not look at me like that. You once said the very same.'),
  'phantom_duelist>shadow': T('Ngươi mang cả ông ta theo? Vậy thì ta biết ngươi đã nhớ ra.', 'You even brought him? Then you have remembered.'),
};

/** What the enemy says before the duel. */
export function helloOf(enemyId: string, soul?: string): Text | null {
  return (soul && MEETINGS[`${soul}>${enemyId}`]) || VOICES[enemyId]?.hello || null;
}
export const byeOf = (enemyId: string): Text | null => VOICES[enemyId]?.bye ?? null;

/** The Keeper's words at the end of a lost run. */
const LOST: Text[] = [
  T('Trang này ta viết rồi: "Ngươi thua". Đừng xé nhé.', 'I have written it down: "You lost." Do not tear it out.'),
  T('Ngươi về sớm. Trà còn chưa nguội.', 'You are back early. The tea is still hot.'),
  T('Không sao. Cuốn sách này dày lắm, còn nhiều chỗ để thua.', 'Never mind. It is a thick book, with plenty of room for losses.'),
  T('Ta từng thấy trận tệ hơn. Cũng là của ngươi.', 'I have seen worse duels. Those were yours too.'),
  T('Mảnh ký ức ngươi mang về vẫn sáng. Thế là được.', 'The shards you brought back still glow. That will do.'),
  T('Lần sau thử nhìn đồng hồ của trùm xem. Nó đếm to lắm.', "Next time, watch the boss's clock. It counts quite loudly."),
  T('Thua là một dòng. Bỏ cuộc mới là hết trang.', 'A loss is one line. Giving up is the end of the page.'),
  T('Bộ bài của ngươi hỏi khi nào thì đi tiếp.', 'Your deck is asking when you leave again.'),
];
export const lostLine = (seed: number): Text => LOST[Math.abs(seed) % LOST.length];

/** Name of a scene's speaker that is not an enemy. */
export const SPEAKER: Record<string, Text> = { you: T('Bạn', 'You'), '': T('', '') };

/** Scenes the codex can replay: the ones seen. */
export const seenScenes = (meta: Pick<JourneyMeta, 'story'>): Scene[] => SCENES.filter((s) => meta.story.includes(s.id));
export const chapterOfScene = (id: string): string | null => {
  const c = id.split(':')[1];
  return c && c !== 'daily' ? chapterDef(c).id : null;
};
