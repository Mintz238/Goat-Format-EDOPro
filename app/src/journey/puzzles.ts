/**
 * "Cờ thế" (Endgames): a board is laid out and the duel must be won in this very turn.
 *
 * A puzzle is played with the real engine: RULES.PUZZLE (engine/journey/journey_realm.lua) puts both sides' cards
 * in place and takes the duel back when the turn ends. The foe has nothing it could answer with, so what is on
 * the board is all there is to know. Every puzzle is played out by the simulator (tools/journey_sim/puzzles.py):
 * the line written here wins, and thousands of random play-outs showed which other ways there are.
 */

import { RULE_BASE } from './env.ts';
import type { JourneyMeta } from './meta.ts';
import { settlePuzzleNotes } from './notes.ts';

export type Place = 'atk' | 'def' | 'set';
export type Spot = number | [code: number, place: Place];

export interface PuzzleDef {
  id: string;
  stars: 1 | 2 | 3;
  vi: string;
  en: string;
  /** who asks it (an enemy id, for the portrait) */
  by: string;
  /** LP: mine, the foe's */
  lp: [number, number];
  hand: number[];
  /** my monsters (face-up attack unless said otherwise) */
  mine?: Spot[];
  /** my Set Spell/Trap cards; they may be used at once */
  back?: number[];
  grave?: number[];
  /** from the top down; nothing else is in the deck */
  deck?: number[];
  extra?: number[];
  foe?: Spot[];
  /** the foe's face-up Spell/Trap cards */
  foeBack?: number[];
  hint_vi: string;
  hint_en: string;
  /** the solution as the simulator plays it (tools/journey_sim/sim.cpp, "script"): `what:card` */
  line: string[];
  /** what makes it work */
  why_vi: string;
  why_en: string;
}

/** Shards for the first time a puzzle is solved, by stars. */
export const PUZZLE_SHARDS = [0, 6, 10, 16];
/** Puzzles that must be solved before those with two and three stars open. */
export const PUZZLE_GATE = [0, 0, 4, 10];

const step = (what: string) => (code: number) => `${what}:${code}`;
const summon = step('summon');
const special = step('spsummon');
const turn = step('turn');
const use = step('use');
const set = step('sets');
const pick = step('pick');
const attack = step('attack');
/** activated in the Battle Phase or as an answer */
const chain = step('chain');

const KURIBOH = 40640057;
const MOKEY = 27288416;
const GEMINI = 69140098;
const BLUE_EYES = 89631139;
const SKULL = 70781052;
const GARDNA = 65240384;
const STONE = 13039848;
const GOBLIN = 78658564;
const REAPER = 23205979;
const LILY = 79575620;
const MATAZA = 22609617;
const CANNON = 11384280;
const GOLEM = 30190809;
const DRILLAGO = 99050989;
const ZABORG = 51945556;
const EXILED = 74131780;
const JINZO = 77585513;
const SANGAN = 26202165;
const ENVOY = 72989439;
const FAITH = 31560081;
const AIRKNIGHT = 18036057;
const DREAM_CLOWN = 13215230;
const CRASS_CLOWN = 93889755;
const LABYRINTH = 67284908;
const SHIELD = 32012841;
const AVIAN = 21844576;
const BURSTINATRIX = 58932615;
const WINGMAN = 35809262;
const RESTRICT = 63519819;
const BALTER = 80071763;
const RYU = 49868263;
const GORILLA = 39168895;
const CONTROLLER = 98045062;
const SWAP = 31036355;
const RUSH = 70046172;
const CRUSH = 97687912;
const BIND = 85742772;
const DIAN = 84257639;
const FISSURE = 66788016;
const SMASHING = 97169186;
const HAMMER = 26412047;
const AXE = 40619825;
const SHIELD_SWORD = 52097679;
const SCAPEGOAT = 73915051;
/** the four Sheep Tokens of Scapegoat: SHEEP to SHEEP + 3 */
const SHEEP = 73915052;
const UNITED = 56747793;
const PREMATURE = 70828912;
const TRUNADE = 42703248;
const MEGAMORPH = 22046459;
const BIG_BANG = 61127349;
const MAGE_POWER = 83746708;
const LIMITER = 23171610;
const TYPHOON = 5318639;
const PEACE = 44656491;
const POLY = 24094653;
const TRIO = 29843091;
const DESSERTS = 24068492;
const VORTEX = 69162969;
const META = 46411259;
const DOOMED = 79759861;
const SNATCH = 45986603;
const BOOK = 14087893;
const RING = 83555666;

export const PUZZLES: PuzzleDef[] = [
  {
    id: 'Q01', stars: 1, by: 'kaiba', vi: 'Mượn dao', en: 'A Borrowed Blade', lp: [1000, 4900],
    hand: [CONTROLLER, GEMINI], mine: [MOKEY], foe: [BLUE_EYES],
    hint_vi: 'Con rồng ấy đâu nhất thiết phải đứng bên kia.',
    hint_en: 'That dragon need not stay on the other side.',
    line: [summon(GEMINI), use(CONTROLLER), 'option2', pick(MOKEY), pick(BLUE_EYES), 'battle', attack(BLUE_EYES), attack(GEMINI)],
    why_vi: 'Enemy Controller có hai cách dùng. Hiến tế lá yếu nhất để mượn lá mạnh nhất: sân bên kia trống trơn, còn bạn có 4900 ATK.',
    why_en: 'Enemy Controller can do two things. Tribute your weakest to borrow their strongest: their side is empty and you hold 4900 ATK.',
  },
  {
    id: 'Q02', stars: 1, by: 'jonouchi', vi: 'Món quà', en: 'The Gift', lp: [1000, 4100],
    hand: [SWAP, GEMINI], mine: [KURIBOH], foe: [SKULL],
    hint_vi: 'Tặng quà trước đã, rồi hãy mời bạn đến.',
    hint_en: 'Give the gift first. Then call your friend.',
    line: [use(SWAP), pick(KURIBOH), summon(GEMINI), 'battle', attack(SKULL), pick(KURIBOH), attack(GEMINI)],
    why_vi: 'Khi bạn chỉ có Kuriboh, đối thủ chỉ có Summoned Skull thì Creature Swap là món hời nhất đời. Triệu hồi Gemini Elf sau khi đổi: 2200 + 1900.',
    why_en: 'With Kuriboh against Summoned Skull, Creature Swap is the bargain of a lifetime. Summon Gemini Elf after the trade: 2200 + 1900.',
  },
  {
    id: 'Q03', stars: 1, by: 'bonz', vi: 'Bóng ma', en: 'The Phantom', lp: [1000, 2600],
    hand: [RUSH, CRUSH], mine: [GEMINI], foe: [[REAPER, 'def']],
    hint_vi: 'Kiếm không giết được nó. Nhưng nó rất sợ bị… chỉ tay vào mặt.',
    hint_en: 'No blade can kill it. But it cannot stand being pointed at.',
    line: [use(CRUSH), pick(REAPER), use(RUSH), pick(GEMINI), 'battle', attack(GEMINI)],
    why_vi: 'Spirit Reaper tan biến ngay khi bị chọn làm mục tiêu, kể cả bởi một lá Trang bị. Để dành Rush Recklessly cho Gemini Elf: đúng 2600.',
    why_en: 'Spirit Reaper is destroyed the moment it is targeted, even by an Equip Spell. Save Rush Recklessly for Gemini Elf: exactly 2600.',
  },
  {
    id: 'Q04', stars: 1, by: 'anzu', vi: 'Nhẹ như lông', en: 'Light as a Feather', lp: [1500, 3400],
    hand: [DIAN, LILY, GEMINI], foeBack: [BIND],
    hint_vi: 'Trọng lực chỉ giữ chân kẻ nặng. Còn cái giá thì phải trả nổi đã.',
    hint_en: 'Gravity only holds the heavy ones. But first you must be able to pay the price.',
    line: [use(DIAN), summon(LILY), 'battle', attack(LILY), chain(LILY)],
    why_vi: 'Gravity Bind chỉ chặn quái Cấp 4 trở lên. Injection Fairy Lily Cấp 3, và trả 2000 LP để có thêm 3000 ATK; vì thế phải hồi LP trước.',
    why_en: 'Gravity Bind stops Level 4 and up. Injection Fairy Lily is Level 3, and 2000 LP buys her 3000 ATK; so heal first.',
  },
  {
    id: 'Q05', stars: 1, by: 'honda', vi: 'Ai đi trước?', en: 'Who Goes First?', lp: [1000, 2500],
    hand: [FISSURE, SMASHING, HAMMER], mine: [SKULL], foe: [BLUE_EYES, [LABYRINTH, 'def'], GEMINI],
    hint_vi: 'Ba lá, ba mục tiêu. Cây búa kia chẳng phân biệt bạn thù đâu.',
    hint_en: 'Three cards, three targets. That hammer does not care whose side it hits.',
    line: [use(HAMMER), use(SMASHING), use(FISSURE), 'battle', attack(SKULL)],
    why_vi: 'Hammer Shot đập con mạnh nhất trên CẢ sân: phải dùng khi Blue-Eyes còn đó, nếu không nó đập trúng Summoned Skull của bạn.',
    why_en: 'Hammer Shot hits the strongest monster on the WHOLE field: use it while Blue-Eyes is there, or it falls on your own Summoned Skull.',
  },
  {
    id: 'Q06', stars: 1, by: 'mai', vi: 'Hai nhát kiếm', en: 'Two Cuts', lp: [1000, 4300],
    hand: [MATAZA, GORILLA, AXE], foe: [KURIBOH],
    hint_vi: 'Chỉ được triệu hồi một. Người mạnh hơn, hay người nhanh hơn?',
    hint_en: 'Only one summon. The stronger one, or the faster one?',
    line: [summon(MATAZA), use(AXE), pick(MATAZA), 'battle', attack(MATAZA), pick(KURIBOH), attack(MATAZA)],
    why_vi: 'Mataza the Zapper đánh được hai lần, nên 1000 ATK của Axe of Despair được tính hai lần: 2000 + 2300.',
    why_en: 'Mataza the Zapper attacks twice, so the 1000 ATK of Axe of Despair counts twice: 2000 + 2300.',
  },
  {
    id: 'Q07', stars: 1, by: 'mokuba', vi: 'Đổi trắng thay đen', en: 'Inside Out', lp: [1000, 3400],
    hand: [SHIELD_SWORD, STONE, GEMINI], mine: [[GARDNA, 'def']], foe: [SKULL, GOBLIN],
    hint_vi: 'Khi khiên thành kiếm, kẻ hung hăng nhất lại là kẻ trần trụi nhất.',
    hint_en: 'When shields turn into swords, the fiercest turns out to be the most naked.',
    line: [summon(STONE), turn(GARDNA), use(SHIELD_SWORD), 'battle', attack(GARDNA), pick(GOBLIN), attack(STONE), pick(SKULL)],
    why_vi: 'Shield & Sword đổi ATK với DEF của mọi quái: Gardna thành 2600, Giant Soldier 2000, còn Goblin Attack Force còn 0. Nhớ xoay Gardna sang thế công.',
    why_en: 'Shield & Sword swaps ATK and DEF of every monster: Gardna has 2600, Giant Soldier 2000, and Goblin Attack Force 0. Do not forget to turn Gardna to attack.',
  },
  {
    id: 'Q08', stars: 1, by: 'duke', vi: 'Hai anh hề', en: 'Two Clowns', lp: [1000, 3250],
    hand: [GEMINI], mine: [DREAM_CLOWN, [CRASS_CLOWN, 'def']], foe: [BLUE_EYES, SKULL],
    hint_vi: 'Một anh ngồi xuống, một anh đứng lên. Đó là cả tiết mục.',
    hint_en: 'One sits down, one stands up. That is the whole act.',
    line: [summon(GEMINI), turn(DREAM_CLOWN), pick(BLUE_EYES), turn(CRASS_CLOWN), pick(SKULL), 'battle', attack(GEMINI), attack(CRASS_CLOWN)],
    why_vi: 'Dream Clown hủy một quái khi chuyển sang thế thủ, Crass Clown trả một quái về tay khi chuyển sang thế công. Đổi thế bằng tay cũng tính.',
    why_en: 'Dream Clown destroys a monster when it goes to defense, Crass Clown sends one back when it goes to attack. Turning them by hand counts.',
  },
  {
    id: 'Q09', stars: 2, by: 'rebecca', vi: 'Đoàn kết', en: 'All Together', lp: [1000, 3600],
    hand: [SCAPEGOAT, UNITED, RUSH, GORILLA], mine: [GEMINI], foe: [BLUE_EYES],
    hint_vi: 'Con khỉ đột rất khoẻ. Nhưng bốn chú cừu thì đông hơn.',
    hint_en: 'The gorilla is strong. But four sheep are more.',
    line: [use(SCAPEGOAT), use(UNITED), pick(GEMINI), use(RUSH), pick(GEMINI), 'battle', attack(GEMINI), pick(BLUE_EYES)],
    why_vi: 'United We Stand cộng 800 cho mỗi quái ngửa của bạn. Scapegoat cho bốn quái, với điều kiện bạn không triệu hồi ai trong lượt này.',
    why_en: 'United We Stand gives 800 for each face-up monster you have. Scapegoat brings four of them, as long as you Summon nothing else this turn.',
  },
  {
    id: 'Q10', stars: 2, by: 'bakura', vi: 'Hai lần gọi hồn', en: 'Raised Twice', lp: [1700, 5500],
    hand: [PREMATURE, TRUNADE], grave: [SKULL, BLUE_EYES], foeBack: [BIND],
    hint_vi: 'Người chết không quan tâm sợi dây có còn buộc họ hay không.',
    hint_en: 'The dead do not care whether the string is still tied.',
    line: [use(PREMATURE), pick(BLUE_EYES), use(TRUNADE), use(PREMATURE), pick(SKULL), 'battle', attack(BLUE_EYES), attack(SKULL)],
    why_vi: 'Premature Burial chỉ kéo quái đi theo khi bị HỦY. Giant Trunade trả nó về tay: quái ở lại, Gravity Bind biến mất, và bạn dùng nó thêm lần nữa.',
    why_en: 'Premature Burial takes its monster along only when it is DESTROYED. Giant Trunade returns it to the hand: the monster stays, Gravity Bind is gone, and you use it again.',
  },
  {
    id: 'Q11', stars: 2, by: 'ishizu', vi: 'Cái cân', en: 'The Scales', lp: [4500, 3800],
    hand: [MEGAMORPH, PREMATURE], mine: [GEMINI], grave: [MOKEY], foe: [KURIBOH],
    hint_vi: 'Muốn lớn gấp đôi, trước hết phải là người đang thua.',
    hint_en: 'To be twice as strong, you must first be the one who is losing.',
    line: [use(PREMATURE), pick(MOKEY), use(MEGAMORPH), pick(GEMINI), 'battle', attack(GEMINI), pick(KURIBOH), attack(MOKEY)],
    why_vi: 'Megamorph nhân đôi khi LP của bạn thấp hơn. Trả 800 LP cho Premature Burial là vừa đủ thấp: 3700 dưới 3800. Mokey Mokey lo 300 cuối cùng.',
    why_en: 'Megamorph doubles while your LP is lower. The 800 LP for Premature Burial makes it so: 3700 against 3800. Mokey Mokey deals the last 300.',
  },
  {
    id: 'Q12', stars: 2, by: 'kaiba_master', vi: 'Không tiếc gì cả', en: 'No Regrets', lp: [1000, 3000],
    hand: [CONTROLLER, ZABORG], mine: [KURIBOH], foe: [BLUE_EYES, [GARDNA, 'def']],
    hint_vi: 'Vua cũng chỉ là một quân cờ.',
    hint_en: 'Even a king is only a piece.',
    line: [summon(ZABORG), pick(KURIBOH), pick(GARDNA), use(CONTROLLER), 'option2', pick(ZABORG), pick(BLUE_EYES), 'battle', attack(BLUE_EYES)],
    why_vi: 'Zaborg đã làm xong việc ngay khi vừa đến. Hiến tế chính vị vua ấy để mượn Blue-Eyes: 3000, không thiếu một điểm.',
    why_en: 'Zaborg has done his work the moment he arrives. Tribute the king himself to borrow Blue-Eyes: 3000, not a point short.',
  },
  {
    id: 'Q13', stars: 2, by: 'honda', vi: 'Đội cảm tử', en: 'Twice Exiled', lp: [900, 1900],
    hand: [EXILED, PREMATURE], mine: [GEMINI], foe: [BLUE_EYES, [LABYRINTH, 'def']],
    hint_vi: 'Anh em ấy sẵn sàng làm lại lần nữa.',
    hint_en: 'They would gladly do it again.',
    line: [summon(EXILED), use(EXILED), pick(BLUE_EYES), use(PREMATURE), pick(EXILED), use(EXILED), pick(LABYRINTH), 'battle', attack(GEMINI)],
    why_vi: 'Exiled Force tự hiến tế để hủy một quái. Premature Burial gọi họ dậy, và họ làm y như thế với quái thứ hai.',
    why_en: 'Exiled Force Tributes itself to destroy a monster. Premature Burial brings them back, and they do the same to the second.',
  },
  {
    id: 'Q14', stars: 2, by: 'keith', vi: 'Mũi khoan', en: 'The Drill', lp: [1000, 3200],
    hand: [LIMITER, FISSURE, TYPHOON], mine: [DRILLAGO], foe: [BLUE_EYES, KURIBOH], foeBack: [PEACE],
    hint_vi: 'Mũi khoan này chỉ xuyên qua những kẻ to xác. Dọn hết phần còn lại đi.',
    hint_en: 'This drill only passes through the big ones. Clear away the rest.',
    line: [use(TYPHOON), pick(PEACE), use(FISSURE), use(LIMITER), 'battle', attack(DRILLAGO)],
    why_vi: 'Drillago đánh thẳng nếu bên kia CHỈ có quái ngửa từ 1600 ATK. Hãy để Blue-Eyes đứng yên đó, bỏ Kuriboh và Messenger of Peace đi.',
    why_en: 'Drillago attacks directly if they control ONLY face-up monsters with 1600 ATK or more. Leave Blue-Eyes where it is; remove Kuriboh and Messenger of Peace.',
  },
  {
    id: 'Q15', stars: 2, by: 'judai', vi: 'Đôi cánh lửa', en: 'Wings of Flame', lp: [1000, 2800],
    hand: [POLY, AVIAN, BURSTINATRIX, RUSH, BOOK], extra: [WINGMAN], foe: [SKULL],
    hint_vi: 'Kẻ thù càng mạnh, ngọn lửa càng cao.',
    hint_en: 'The stronger the enemy, the higher the flames.',
    line: [use(POLY), pick(WINGMAN), pick(AVIAN), pick(BURSTINATRIX), use(RUSH), pick(WINGMAN), 'battle', attack(WINGMAN), pick(SKULL)],
    why_vi: 'Flame Wingman gây sát thương bằng ATK của quái nó hạ: 300 + 2500. Book of Moon cũng hạ được Summoned Skull, nhưng thiếu đúng 300 kia.',
    why_en: 'Flame Wingman burns for the ATK of what it destroys: 300 + 2500. Book of Moon would beat Summoned Skull too, but be short of those 300.',
  },
  {
    id: 'Q16', stars: 2, by: 'manjoume', vi: 'Quà nhà Ojama', en: 'The Ojamas Send Their Love', lp: [1000, 4800],
    hand: [VORTEX, KURIBOH], mine: [GEMINI], back: [TRIO, DESSERTS], foe: [SKULL],
    hint_vi: 'Một nhà ba anh em, càng đông càng vui, vui nhất là lúc họ về.',
    hint_en: 'Three brothers: the more the merrier, and merriest when they leave.',
    line: [use(TRIO), use(DESSERTS), use(VORTEX), pick(KURIBOH), 'battle', attack(GEMINI)],
    why_vi: 'Ba Ojama làm Just Desserts đau thêm 1500, rồi mỗi đứa bị hủy lại trừ 300. Lightning Vortex dọn sạch, Gemini Elf đánh thẳng: 2000 + 900 + 1900.',
    why_en: 'Three Ojamas make Just Desserts hurt 1500 more, and each costs 300 when destroyed. Lightning Vortex clears them all, Gemini Elf attacks directly: 2000 + 900 + 1900.',
  },
  {
    id: 'Q17', stars: 2, by: 'pegasus', vi: 'Nghìn con mắt', en: 'A Thousand Eyes', lp: [1000, 3000],
    hand: [META, KURIBOH, GEMINI], extra: [RESTRICT, BALTER, RYU], foe: [BLUE_EYES],
    hint_vi: 'Con mắt nhỏ nhất nhìn thấy con rồng to nhất.',
    hint_en: 'The smallest eye sees the biggest dragon.',
    line: [summon(KURIBOH), use(META), pick(KURIBOH), pick(RESTRICT), use(RESTRICT), pick(BLUE_EYES), 'battle', attack(RESTRICT)],
    why_vi: 'Metamorphosis đổi quái lấy Fusion cùng Cấp. Cấp 1 là Thousand-Eyes Restrict: nó nuốt Blue-Eyes và mang luôn 3000 ATK.',
    why_en: 'Metamorphosis trades a monster for a Fusion of the same Level. Level 1 is Thousand-Eyes Restrict: it swallows Blue-Eyes and takes its 3000 ATK.',
  },
  {
    id: 'Q18', stars: 2, by: 'solomon', vi: 'Lật lại trang cũ', en: 'An Old Page', lp: [1000, 5500],
    hand: [CONTROLLER], mine: [[FAITH, 'set']], grave: [SNATCH, FISSURE, DIAN, RUSH], foe: [BLUE_EYES, SKULL],
    hint_vi: 'Ông già này chỉ lấy lại một lá thôi. Và cô pháp sư thì cũng xong việc rồi.',
    hint_en: 'An old man takes back just one card. And the magician girl has done her part.',
    line: [turn(FAITH), pick(SNATCH), use(SNATCH), pick(BLUE_EYES), use(CONTROLLER), 'option2', pick(FAITH), pick(SKULL), 'battle', attack(BLUE_EYES), attack(SKULL)],
    why_vi: 'Magician of Faith lấy lại Snatch Steal, rồi chính cô là vật hiến tế cho Enemy Controller. Cả hai quái bên kia đổi chủ: 5500.',
    why_en: 'Magician of Faith brings back Snatch Steal, then is herself the Tribute for Enemy Controller. Both of their monsters change sides: 5500.',
  },
  {
    id: 'Q19', stars: 2, by: 'shadi', vi: 'Lá bài chưa rút', en: 'The Card Not Drawn', lp: [1000, 4300],
    hand: [], mine: [GEMINI, AIRKNIGHT], deck: [RUSH, FISSURE], foe: [[KURIBOH, 'def']],
    hint_vi: 'Tay bạn trống. Nhưng lá trên cùng của bộ bài đang gõ cửa.',
    hint_en: 'Your hand is empty. But the top card of your deck is knocking.',
    line: ['battle', attack(AIRKNIGHT), pick(KURIBOH), attack(GEMINI), chain(RUSH), pick(GEMINI)],
    why_vi: 'Airknight Parshath xuyên thủ và cho rút bài ngay giữa trận. Rush Recklessly là Phép Nhanh: rút được là dùng được. 1700 + 2600.',
    why_en: 'Airknight Parshath pierces, and draws in the middle of the battle. Rush Recklessly is a Quick-Play Spell: use it as soon as it is drawn. 1700 + 2600.',
  },
  {
    id: 'Q20', stars: 3, by: 'misawa', vi: 'Lỗ thủng', en: 'The Leak', lp: [1000, 2300],
    hand: [BIG_BANG, TRUNADE], mine: [GEMINI], foe: [[SHIELD, 'def']],
    hint_vi: 'Đọc dòng cuối cùng của lá Trang bị. Rồi hỏi: ai nên mang nó?',
    hint_en: 'Read the last line of the Equip Spell. Then ask: who should be wearing it?',
    line: [use(BIG_BANG), pick(SHIELD), use(TRUNADE), use(BIG_BANG), pick(GEMINI), 'battle', attack(GEMINI)],
    why_vi: 'Big Bang Shot rời sân thì quái mang nó bị trục xuất. Đeo nó cho kẻ địch, dùng Giant Trunade thu về tay, rồi đeo lại cho Gemini Elf: 2300.',
    why_en: 'When Big Bang Shot leaves the field, its wearer is banished. Put it on the enemy, take it back with Giant Trunade, then give it to Gemini Elf: 2300.',
  },
  {
    id: 'Q21', stars: 3, by: 'keith_gambler', vi: 'Vắt kiệt', en: 'To the Last Drop', lp: [1000, 6400],
    hand: [SCAPEGOAT, CONTROLLER], mine: [CANNON], foe: [SKULL],
    hint_vi: 'Mọi thứ trên sân đều là đạn. Kể cả khẩu pháo.',
    hint_en: 'Everything on the field is ammunition. Even the cannon.',
    line: [use(SCAPEGOAT), use(CONTROLLER), 'option2', pick(SHEEP), pick(SKULL), 'battle', attack(CANNON), attack(SKULL), 'main2', use(CANNON), pick(SKULL), use(CANNON), pick(SHEEP + 1), use(CANNON), pick(SHEEP + 2), use(CANNON), pick(SHEEP + 3), use(CANNON)],
    why_vi: 'Một chú cừu đổi lấy Summoned Skull. Đánh hết đã: 3900. Sang Main Phase 2 mới bắn từng con một, sau cùng là chính khẩu pháo: 5 × 500.',
    why_en: 'One sheep buys Summoned Skull. Attack with everything first: 3900. Only in Main Phase 2 fire them one by one, the cannon itself last: 5 × 500.',
  },
  {
    id: 'Q22', stars: 3, by: 'chronos', vi: 'Cỗ máy trả góp', en: 'The Machine on Credit', lp: [900, 3500],
    hand: [MAGE_POWER, RUSH, DIAN, FISSURE, BIND], mine: [GOLEM], foe: [BLUE_EYES, BLUE_EYES],
    hint_vi: 'Úp càng nhiều càng mạnh, nhưng nhớ chừa lại một chỗ trống.',
    hint_en: 'The more you Set, the stronger it gets. But leave one zone free.',
    line: [use(GOLEM), use(MAGE_POWER), pick(GOLEM), set(DIAN), set(FISSURE), set(BIND), 'battle', attack(GOLEM), chain(RUSH), pick(GOLEM)],
    why_vi: 'Mage Power cộng 500 cho mỗi Phép/Bẫy trên sân bạn, kể cả lá úp. Nhưng úp cả Rush Recklessly thì không dùng được nó nữa: chừa một ô, dùng từ trên tay: 2800 + 700.',
    why_en: 'Mage Power gives 500 for each Spell/Trap you control, Set ones too. But a Rush Recklessly that is Set cannot be used: keep a zone free and play it from the hand: 2800 + 700.',
  },
  {
    id: 'Q23', stars: 3, by: 'yugi_master', vi: 'Kiếm sĩ hỗn mang', en: 'The Envoy', lp: [1000, 5600],
    hand: [ENVOY, DOOMED, KURIBOH, GEMINI], grave: [FAITH], foe: [GOBLIN, [LABYRINTH, 'def']],
    hint_vi: 'Một ánh sáng đã ở dưới mộ. Còn thiếu một bóng tối, và một bức tường quá dày.',
    hint_en: 'One light already lies in the Graveyard. A darkness is missing, and a wall is too thick.',
    line: [use(DOOMED), pick(KURIBOH), pick(LABYRINTH), special(ENVOY), pick(FAITH), pick(KURIBOH), summon(GEMINI), 'battle', attack(ENVOY), pick(GOBLIN), 'yes', attack(ENVOY), attack(GEMINI)],
    why_vi: 'Bỏ Kuriboh cho Tribute to the Doomed: vừa phá tường, vừa đưa một quái DARK xuống mộ. Black Luster Soldier hạ Goblin rồi đánh thêm lần nữa: 700 + 3000 + 1900.',
    why_en: 'Discard Kuriboh for Tribute to the Doomed: the wall falls and a DARK monster is in the Graveyard. Black Luster Soldier beats the Goblins and attacks again: 700 + 3000 + 1900.',
  },
  {
    id: 'Q24', stars: 3, by: 'phantom_duelist', vi: 'Kẻ khoá bẫy', en: 'The Trap Lock', lp: [2000, 3400],
    hand: [BOOK], mine: [GEMINI, SANGAN], back: [RING, DESSERTS], foe: [JINZO],
    hint_vi: 'Khi Jinzo nhắm mắt, mọi cái bẫy đều thức dậy. Thứ tự là tất cả.',
    hint_en: 'When Jinzo closes its eyes, every trap wakes up. The order is everything.',
    line: [use(BOOK), pick(JINZO), use(DESSERTS), 'battle', attack(GEMINI), pick(JINZO), attack(SANGAN), chain(RING), pick(GEMINI)],
    why_vi: 'Book of Moon úp Jinzo: bẫy dùng được. Just Desserts phải dùng khi Jinzo còn trên sân. Gemini Elf hạ nó, Sangan đánh thẳng, rồi Ring of Destruction nổ đúng Gemini Elf đã đánh xong: 500 + 1000 + 1900.',
    why_en: 'Book of Moon turns Jinzo face-down: traps work. Just Desserts must come while Jinzo is still there. Gemini Elf destroys it, Sangan attacks directly, then Ring of Destruction blows up the Gemini Elf that has already attacked: 500 + 1000 + 1900.',
  },
];

const LOCATION = { deck: 1, hand: 2, mzone: 4, szone: 8, grave: 16, extra: 64 };
const POSITION: Record<Place, number> = { atk: 1, def: 4, set: 8 };
const FACEUP = 1;
const FACEDOWN = 10; // POS_FACEDOWN

/** The cards of a puzzle as RULES.PUZZLE reads them: owner (0: the player), code, location, position, ... */
export function puzzleBoard(p: PuzzleDef): number[] {
  const out: number[] = [];
  const add = (who: number, codes: number[] | undefined, loc: number, pos: number) => {
    for (const code of codes ?? []) out.push(who, code, loc, pos);
  };
  const field = (who: number, spots: Spot[] | undefined) => {
    for (const s of spots ?? []) {
      const [code, place] = typeof s === 'number' ? [s, 'atk' as const] : s;
      out.push(who, code, LOCATION.mzone, POSITION[place]);
    }
  };
  field(1, p.foe);
  add(1, p.foeBack, LOCATION.szone, FACEUP);
  add(0, p.grave, LOCATION.grave, FACEUP);
  add(0, p.deck, LOCATION.deck, FACEDOWN);
  add(0, p.extra, LOCATION.extra, FACEDOWN);
  field(0, p.mine);
  add(0, p.back, LOCATION.szone, FACEDOWN);
  add(0, p.hand, LOCATION.hand, FACEUP);
  return out;
}

/** One step of a solution, for reading: what is done with which card, and what it is pointed at. */
export interface SolutionStep {
  do: 'summon' | 'turn' | 'use' | 'set' | 'attack' | 'phase';
  card?: number;
  /** phase: 'battle' or 'main2' */
  phase?: string;
  at: number[];
}
export function solutionSteps(p: PuzzleDef): SolutionStep[] {
  const out: SolutionStep[] = [];
  for (const token of p.line) {
    const [what, code] = token.split(':');
    if (what === 'battle' || what === 'main2') out.push({ do: 'phase', phase: what, at: [] });
    else if (what === 'pick') out[out.length - 1].at.push(Number(code));
    else if (code) out.push({ do: what === 'spsummon' ? 'summon' : what === 'chain' || what === 'quick' ? 'use' : what === 'sets' ? 'set' : (what as 'summon'), card: Number(code), at: [] });
  }
  return out;
}
/** Tokens have no card of their own in the catalog. */
export const isSheep = (code: number) => code >= SHEEP && code <= SHEEP + 3;

export const puzzleDef = (id: string) => PUZZLES.find((p) => p.id === id);

// ---------------------------------------------------------------- progress

/** What is kept of a puzzle: tries, whether it was won, whether its solution was read before that. */
export interface PuzzleState {
  n: number;
  won?: true;
  read?: true;
}
export const puzzlesWon = (meta: JourneyMeta) => PUZZLES.filter((p) => meta.puzzles?.[p.id]?.won).length;
/** Puzzles still to be won before this one opens. */
export const puzzleLock = (meta: JourneyMeta, p: PuzzleDef) => Math.max(0, PUZZLE_GATE[p.stars] - puzzlesWon(meta));
/** The solution may be read once it was won, or after this many tries. */
export const TRIES_FOR_SOLUTION = 2;
export const canRead = (meta: JourneyMeta, p: PuzzleDef) => {
  const s = meta.puzzles?.[p.id];
  return !!s && (!!s.won || s.n >= TRIES_FOR_SOLUTION);
};
/** Shards for winning it now: all of them, half after reading the solution, none the second time. */
export function puzzleWorth(meta: JourneyMeta, p: PuzzleDef): number {
  const s = meta.puzzles?.[p.id];
  if (s?.won) return 0;
  return s?.read ? PUZZLE_SHARDS[p.stars] / 2 : PUZZLE_SHARDS[p.stars];
}
/** Feats of the puzzles: given at once, not at the end of a run. */
const PUZZLE_FEATS: [id: string, won: number, shards: number][] = [
  ['puzzles8', 8, 40],
  ['puzzles24', PUZZLES.length, 200],
];

export interface PuzzleGain {
  shards: number;
  feats: string[];
  /** notes in the margin it answered (notes.ts) */
  notes?: string[];
}
/** After a try at puzzle `id`. */
export function puzzleTried(src: JourneyMeta, id: string, won: boolean): { meta: JourneyMeta; gain: PuzzleGain } {
  const p = puzzleDef(id);
  if (!p) return { meta: src, gain: { shards: 0, feats: [] } };
  const gain: PuzzleGain = { shards: won ? puzzleWorth(src, p) : 0, feats: [] };
  const old = src.puzzles?.[id];
  const meta: JourneyMeta = { ...src, puzzles: { ...src.puzzles, [id]: { ...old, n: (old?.n ?? 0) + 1, ...(won ? { won: true as const } : {}) } } };
  for (const [feat, need, shards] of PUZZLE_FEATS) {
    if (meta.feats.includes(feat) || puzzlesWon(meta) < need) continue;
    meta.feats = [...meta.feats, feat];
    gain.feats.push(feat);
    gain.shards += shards;
  }
  if (won && !old?.won) {
    const { notes, gain: wish } = settlePuzzleNotes(meta, id);
    meta.notes = notes;
    gain.shards += wish.shards;
    if (wish.done.length) gain.notes = wish.done;
  }
  meta.shards += gain.shards;
  meta.earned += gain.shards;
  return { meta, gain };
}
export function readSolution(meta: JourneyMeta, id: string): JourneyMeta {
  const s = meta.puzzles?.[id];
  if (!s || s.won || s.read) return meta;
  return { ...meta, puzzles: { ...meta.puzzles, [id]: { ...s, read: true } } };
}

// ---------------------------------------------------------------- the duel

/** launchDuel payload of a puzzle: a Journey duel without a run (see buildDuelPayload in run.ts). */
export function puzzlePayload(p: PuzzleDef, o: { slot: number; language: 'vi' | 'en'; playerName: string; botName: string; duelMat?: string }) {
  const en = o.language === 'en';
  // the decks only have to exist: RULES.PUZZLE puts them away before it lays the board
  const none = [MOKEY];
  return {
    mode: 'journey' as const,
    slot: o.slot,
    language: o.language,
    playerName: o.playerName,
    botName: o.botName,
    botAi: 'GoatControl',
    botDifficulty: 5,
    ...(o.duelMat !== undefined ? { duelMat: o.duelMat } : {}),
    matchMode: false,
    mainIds: none,
    extraIds: [] as number[],
    sideIds: [] as number[],
    variants: [],
    botDeckIds: { main: none, extra: [] as number[] },
    playerLp: p.lp[0],
    botLp: p.lp[1],
    playerLpCap: 8000,
    playerRules: [
      {
        code: RULE_BASE + 1,
        env: 'PUZZLE',
        value: 0,
        name: en ? `Endgame: ${p.en}` : `Cờ thế: ${p.vi}`,
        text: String.fromCharCode(0xe003) + (en ? `Win in this turn. When it ends, you lose. “${p.hint_en}”` : `Thắng ngay trong lượt này. Hết lượt là thua. “${p.hint_vi}”`),
        data: puzzleBoard(p),
      },
    ],
    botRules: [],
    systemRules: [{ code: RULE_BASE + 2, env: 'MAXLP', value: 8000, name: 'LP', text: '' }],
    playerHandBonus: -4,
    botHandBonus: -4,
  };
}
