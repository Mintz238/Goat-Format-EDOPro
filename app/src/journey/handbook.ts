// "Sổ tay": what the words of the journey mean. A fact, then what the Keeper thinks of it. Shown in the Book and during a run
// (ui/Handbook.tsx), where the entry of the present screen opens first and `now` tells how things stand in this run.
// The numbers are those of the code; test/journey/handbook.test.ts compares the ones that can be compared.

import type { JourneyData, JourneyRun } from './types.ts';
import type { Text } from './world.ts';

export type HandGroup = 'road' | 'duel' | 'home';
export interface HandEntry {
  id: string;
  group: HandGroup;
  icon: string;
  name: Text;
  /** for the narrow list */
  short?: Text;
  text: Text;
  /** the Keeper, dry as ever */
  aside: Text;
}

const T = (vi: string, en: string): Text => ({ vi, en });

export const HAND_GROUPS: { id: HandGroup; name: Text }[] = [
  { id: 'road', name: T('Trên đường', 'On the road') },
  { id: 'duel', name: T('Trong trận', 'In a duel') },
  { id: 'home', name: T('Ở nhà', 'At home') },
];

export const HANDBOOK: HandEntry[] = [
  // ---- on the road
  {
    id: 'lp', group: 'road', icon: '❤', name: T('LP', 'LP'),
    text: T('LP còn lại sau một trận theo bạn sang trận kế tiếp. Muốn hồi thì tìm lửa trại, cửa hàng, vài kỳ quan, hoặc nâng LP tối đa.', 'The LP you have left after a duel is what you start the next one with. Campfires, shops, some wonders and more max LP bring it back.'),
    aside: T('Ta từng thấy một người thắng trận cuối với đúng 100 LP. Tay họ run suốt.', 'I once saw someone win the last duel with exactly 100 LP. Their hands shook the whole time.'),
  },
  {
    id: 'gold', group: 'road', icon: '💰', name: T('Vàng', 'Gold'),
    text: T('Thắng trận thì có. Dùng ở cửa hàng, tiệm dung hợp, kỳ quan và vài sự kiện. Hết chuyến đi là hết vàng, nên đừng để dành.', 'Won duels bring it. Shops, the fusion shop, wonders and some events take it. It is gone when the journey ends, so do not save it up.'),
    aside: T('Người chết giàu nhất cuốn sách này để lại 1.140 vàng. Không ai nhớ tên.', 'The richest loser in this book left 1,140 gold. Nobody remembers the name.'),
  },
  {
    id: 'land', group: 'road', icon: '🗺', name: T('Vùng đất', 'Lands'),
    text: T('Mỗi vùng có 6 hoặc 8 tầng, một luật riêng, kẻ địch riêng và một trùm. Hạ trùm xong bạn tự chọn vùng kế tiếp.', 'Every land has 6 or 8 floors, a law, its own enemies and a boss. Beat the boss and you choose where to go next.'),
    aside: T('Trước đây chúng là những trang sách. Trang sách thì yên hơn nhiều.', 'They used to be pages. Pages were a lot quieter.'),
  },
  {
    id: 'star', group: 'road', icon: '⭐', name: T('Sao', 'Stars'),
    text: T('Thua một trận mà còn sao thì mất 1 sao và đấu lại kẻ đó, với ít nhất nửa LP tối đa. Ở chương có sao, hạ Tinh Anh được thêm 1 sao, nhiều nhất là 5.', 'Lose a duel with a star left: it costs the star, and you fight again with at least half of your max LP. In chapters with stars an Elite gives one back, up to 5.'),
    aside: T('Ở hòn đảo ấy người ta đeo sao trên găng tay. Ta thấy hơi khoe khoang.', 'On that island they wear them on a glove. A little showy, I thought.'),
  },
  {
    id: 'ante', group: 'duel', icon: '🤝', name: T('Cược bài', 'Ante'),
    text: T('Ở Thành Phố Quyết Đấu, thắng một trận thường thì trong số lá được chọn có lá mạnh nhất của kẻ vừa thua.', 'In Battle City, the cards you may choose after a common fight include the best card of the one you beat.'),
    aside: T('Bạn thua thì cuốn sách giữ bài. Ta giữ hộ. Gần như vậy.', 'If you lose, the book keeps your cards. I keep them safe. More or less.'),
  },
  {
    id: 'rest', group: 'road', icon: '🔥', name: T('Lửa trại', 'Campfire'),
    text: T('Chọn một việc: hồi LP hoặc thêm một modify cho bài. Đôi khi có một linh hồn khác ngồi sẵn ở đó và ngỏ lời giúp.', 'Do one thing: gain LP or add a modifier to a card. Sometimes another soul already sits there with an offer.'),
    aside: T('Củi do ta nhóm. Không ai hỏi, nên giờ ta nói.', 'I light those fires. Nobody ever asked, so now I am telling you.'),
  },
  {
    id: 'wonder', group: 'road', icon: '🗿', name: T('Kỳ quan', 'Wonders'),
    text: T('Mỗi vùng có đúng một nơi không vùng nào khác có. Ở đó có ba giao kèo, thường chỉ làm được một. Vài cái đổi hẳn cả vùng.', 'Every land has one place that exists nowhere else. It offers three deals, usually you may take one. Some change the whole land.'),
    aside: T('Mười sáu nơi. Ta chỉ được mời quay lại chín nơi.', 'Sixteen places. I am welcome back in nine of them.'),
  },
  {
    id: 'special', group: 'road', icon: '👁', name: T('Kẻ thù huyền bí', 'Mysterious enemies'), short: T('Kẻ huyền bí', 'Strange foes'),
    text: T('Rất mạnh, mang một ấn ký mà chỉ chúng có. Thắng thì chắc chắn được một ấn ký Huyền thoại. Biểu tượng con mắt trên bản đồ báo cho bạn biết từ xa.', 'Very strong, with a sigil only they carry. Winning always gives a Legendary sigil. The eye on the map shows them from far away.'),
    aside: T('Con mắt ấy không phải để trang trí. Nó nhìn bạn thật.', 'That eye is not decoration. It really is looking at you.'),
  },
  {
    id: 'nemesis', group: 'road', icon: '💀', name: T('Kẻ thù truyền kiếp', 'Nemesis'), short: T('Truyền kiếp', 'Nemesis'),
    text: T('Kẻ kết thúc chuyến đi của bạn lấy một lá bài rồi chờ ở các chuyến sau. Hạ được thì lấy lại bài, hoặc làm hòa để kẻ đó giúp bạn đánh trùm.', 'Whoever ends your journey takes a card and waits in the next ones. Beat them to get it back, or make peace and they help against the boss.'),
    aside: T('Thù cũ giống sách mượn. Ai rồi cũng phải trả.', 'Old grudges are like borrowed books. Everybody has to return them.'),
  },
  {
    id: 'parcel', group: 'road', icon: '📦', name: T('Bưu kiện', 'Parcels'),
    text: T('Có người nhờ mang hộ vài lá bài. Chúng nằm thật trong bộ bài của bạn tới khi trùm của vùng ngã. Lúc đó giao để nhận thưởng, hoặc giữ luôn và mang lời nguyền.', 'Somebody asks you to carry a few cards. They really are in your deck until the boss of the land falls. Then hand them over for a reward, or keep them and take a curse.'),
    aside: T('Bưu phí do người gửi trả. Lương tâm do người mang trả.', 'The sender pays the postage. The carrier pays the conscience.'),
  },
  // ---- in a duel
  {
    id: 'law', group: 'duel', icon: '📜', name: T('Luật của đất', 'Law of the land'),
    text: T('Mỗi vùng đất có một luật, áp lên cả hai bên trong mọi trận ở đó. Hãy chọn vùng có luật hợp với bộ bài của bạn.', 'Every land has a law that binds both sides in every duel there. Choose lands whose law suits your deck.'),
    aside: T('Luật công bằng cho cả hai. Công bằng không có nghĩa là dễ chịu.', 'It is fair to both. Fair does not mean pleasant.'),
  },
  {
    id: 'power', group: 'duel', icon: '⚡', name: T('Quyền năng của trùm', 'Powers of a boss'), short: T('Quyền năng', 'Boss powers'),
    text: T('Mỗi trùm có một quyền năng riêng, luôn ghi rõ trước trận. Nó luôn là thứ tránh được: một chiếc đồng hồ đếm ngược, hoặc một lựa chọn dành cho bạn.', 'Every boss has one power, written out before the duel. You can always play around it: it is a visible clock, or a choice given to you.'),
    aside: T('Đọc trước khi đánh. Bảy phần mười người thua chưa đọc.', 'Read it before you fight. Seven out of ten who lost had not.'),
  },
  {
    id: 'sigil', group: 'duel', icon: '✦', name: T('Ấn ký', 'Sigils'),
    text: T('Hiệu ứng luôn chạy trong mọi trận tới hết chuyến đi. Ngọc càng nhiều cạnh càng khỏe. Cái nào không cần thì mở danh sách ấn ký và phá để lấy vàng.', 'Effects that work in every duel until the journey ends. The more sides its gem has, the stronger it is. One you do not need can be broken for gold in your sigil list.'),
    aside: T('Chúng không rửa trôi được. Ta thử rồi, bằng giấm.', 'They do not wash off. I tried. With vinegar.'),
  },
  {
    id: 'net', group: 'duel', icon: '🛡', name: T('Đường lui của địch', 'Safety nets of enemies'), short: T('Đường lui', 'Safety nets'),
    text: T('Tinh Anh và trùm có một đường lui khi LP dưới 50%. Đường dễ: úp 1 lá, hồi LP, rút 2 lá hoặc gọi Dê đỡ đòn. Đường khó, về cuối chương, chúng mới gọi quái mạnh ra.', 'Elites and bosses have a way out below 50% LP. Easy roads: a Set card, some LP, 2 cards or a few Goats. Only near the end of hard roads do they call their best monster.'),
    aside: T('Dồn ai đó vào góc thì dễ. Nhớ chừa lại một lá Bẫy cho lúc ấy.', 'Cornering someone is easy. Keep a Trap for what comes next.'),
  },
  {
    id: 'mod', group: 'duel', icon: '💎', name: T('Modify', 'Modifiers'),
    text: T('Thêm ATK hoặc hiệu ứng cho một lá bài. Mỗi cái là một viên ngọc dưới lá: càng nhiều cạnh càng khỏe, đỏ là có hại.', 'More ATK or a new effect for one card. Each is a gem under that card: the more sides, the stronger; red is harmful.'),
    aside: T('Có người gắn chín cái lên một con Kuriboh. Ta đã phải đọc lại hai lần.', 'Someone once put nine on a Kuriboh. I had to read it twice.'),
  },
  {
    id: 'soul', group: 'duel', icon: '👻', name: T('Linh hồn', 'Souls'),
    text: T('Người đồng hành bạn chọn trước khi đi. Mỗi linh hồn cho một sức mạnh trong trận và đổi một luật ngoài trận.', 'The companion you choose before you set out. Each soul gives one power in duels and changes one rule outside of them.'),
    aside: T('Họ là ký ức, không phải ma. Đừng gọi họ là ma. Nhất là Kaiba.', 'They are memories, not ghosts. Do not call them ghosts. Kaiba least of all.'),
  },
  {
    id: 'pact', group: 'duel', icon: '✍', name: T('Khế ước', 'Contracts'),
    text: T('Trước trận bạn có thể ký một điều kiện, ví dụ thắng thật nhanh. Làm được thì có thưởng, không được thì chỉ mất phần thưởng đó.', 'Before a duel you may take on a condition, like winning fast. Keep it and you are paid; miss it and you only miss the pay.'),
    aside: T('Chữ ký của bạn đẹp dần lên. Hoặc mắt ta kém dần đi.', 'Your signature is getting nicer. Or my eyes are getting worse.'),
  },
  {
    id: 'harm', group: 'duel', icon: '🕸', name: T('Lời nguyền', 'Curses'),
    text: T('Ấn ký có hại, bám theo bạn trong mọi trận. Thường đến từ những món quá hời. Vài sự kiện và kỳ quan gỡ được.', 'Harmful sigils that follow you into every duel. Mostly they come with offers that are too good. Some events and wonders take them off.'),
    aside: T('Món hời thì miễn phí. Phần còn lại thì không.', 'The bargain was free. The rest was not.'),
  },
  {
    id: 'combo', group: 'duel', icon: '🎴', name: T('Combo pack và hệ', 'Pack combos and families'), short: T('Combo pack', 'Pack combos'),
    text: T('Lúc khởi đầu, chọn cùng một pack 2, 3 hoặc 5 lần để nhận quà. Chọn 3 hoặc 5 pack khác nhau cùng hệ thì được ấn ký của hệ đó.', 'At the start, take the same pack 2, 3 or 5 times for gifts. Take 3 or 5 different packs of one family for the sigil of that family.'),
    aside: T('Sáu lượt chọn. Ai cũng tiếc lượt thứ tư.', 'Six picks. Everybody regrets the fourth.'),
  },
  {
    id: 'formula', group: 'duel', icon: '✨', name: T('Công thức và bài hợp nhau', 'Formulas and cards that fit'), short: T('Công thức', 'Formulas'),
    text: T('Có những cặp pack ghép thành một bộ bài thật, gọi là công thức. Lá nối sẽ gắn hai pack lại. Mở Bộ bài để xem bạn đang thiếu gì, rồi lấy những lá ghi “Đang thiếu” hoặc “Hợp … lá”.', 'Some pairs of packs make a real deck: a formula. The link card ties the two together. Open your Deck to see what it lacks, then take cards marked “Missing” or “Fits … cards”.'),
    aside: T('Một kế hoạch tầm thường vẫn hơn sáu kế hoạch thiên tài. Ta đã đếm.', 'One plain plan beats six brilliant ones. I have counted.'),
  },
  {
    id: 'break', group: 'duel', icon: '💥', name: T('BREAK', 'BREAK'),
    text: T('Khi các hiệu ứng tự gọi nhau thành vòng, vòng đó chỉ chạy 10 lượt rồi vỡ, trận đấu đi tiếp. Bạn tự tay chọn thì không tính, dùng bao nhiêu lần cũng được.', 'When effects keep setting each other off in a ring, the ring runs 10 times, then breaks and the duel goes on. What you choose by hand never counts, however often.'),
    aside: T('Có trang này tự lật suốt ba năm. Ta phải lấy cái chặn giấy.', 'One page kept turning itself for three years. I had to fetch a paperweight.'),
  },
  // ---- between journeys
  {
    id: 'relic', group: 'home', icon: '🏺', name: T('Cổ vật', 'Relics'),
    text: T('Ấn ký lo chuyện trong trận, cổ vật lo chuyện ngoài trận: đường đi, giá cả, phần thưởng, mạng sống. Chúng nằm trong Túi đồ tới hết chuyến đi.', 'Sigils work inside duels, relics outside: roads, prices, rewards, lives. They stay in your Bag until the journey ends.'),
    aside: T('Xin đừng lắc cái hộp thứ ba.', 'Please do not shake the third box.'),
  },
  {
    id: 'shard', group: 'home', icon: '💠', name: T('Mảnh ký ức', 'Memory shards'), short: T('Mảnh ký ức', 'Shards'),
    text: T('Thứ duy nhất còn lại sau một chuyến đi, thắng hay thua đều có. Dùng để đánh thức linh hồn và mở cây Ký ức. Có thể nhận lại hết để xếp cây khác.', 'The one thing that stays after a journey, won or lost. They wake souls and open the Memory tree. You can take them all back and build another tree.'),
    aside: T('Thua mà vẫn nhớ được gì đó thì chưa hẳn là thua.', 'If you remember something of it, it was not quite a loss.'),
  },
  {
    id: 'bond', group: 'home', icon: '💞', name: T('Gắn bó', 'Bonds'),
    text: T('Đi cùng một linh hồn càng lâu thì càng thân: mở chuyện riêng, rồi mỗi lượt chơi họ đưa ra 3 lá để bạn chọn 1. Càng thân, các lá đó càng mạnh.', 'The longer you travel with a soul, the closer you get: private talks, then 3 cards at the start of every run, of which you may take 1. The closer you are, the stronger they get.'),
    aside: T('Có người chỉ mở lòng ở lần thứ mười. Ta tính theo thế kỷ.', 'Some only open up the tenth time. I count in centuries.'),
  },
  {
    id: 'dark', group: 'home', icon: '🌑', name: T('Bóng tối', 'Darkness'),
    text: T('Thắng một chương thì mở mức tối kế tiếp, tới 15. Mỗi mức thêm một điều khó và giữ mọi điều trước đó, đổi lại thêm 10% mảnh ký ức.', 'Winning a chapter opens its next level of darkness, up to 15. Each adds one hardship, keeps the earlier ones, and pays 10% more shards.'),
    aside: T('Mức 15 không phải để thắng. Rồi có người thắng, nên ta gạch câu ấy đi.', 'Level 15 was not meant to be won. Then someone won it, so I crossed that out.'),
  },
  {
    id: 'note', group: 'home', icon: '📝', name: T('Lời nhắn bên lề', 'Notes in the margin'), short: T('Lời nhắn', 'Notes'),
    text: T('Ba điều nhỏ ta nhờ bạn làm giúp, nằm ở mục Hôm nay. Làm xong được mảnh ký ức và có lời nhắn mới. Mỗi ngày gạch bỏ được một cái.', 'Three small favours I ask of you, under Today. Each pays shards and makes room for a new one. You may cross out one a day.'),
    aside: T('Chữ xấu là do bút. Bút thì do ta gọt.', 'The bad writing is the pen. I cut the pen.'),
  },
  {
    id: 'twist', group: 'home', icon: '🖋', name: T('Trang tự viết', 'Written pages'),
    text: T('Tự chọn luật cho một chuyến đi: khó hơn thì nhiều mảnh hơn, dễ hơn thì ít hơn. Mỗi trang có một mã 16 chữ, gửi cho bạn bè để cùng đi một đường.', 'Choose the rules of a journey: harder ones pay more shards, easier ones fewer. Every page has a code of 16 letters; send it and a friend walks the same road.'),
    aside: T('Bạn viết thì ta khỏi phải chịu trách nhiệm. Ta thích điều đó.', 'When you write it, I am not responsible. I like that.'),
  },
  {
    id: 'hall', group: 'home', icon: '🏛', name: T('Sảnh danh vọng và Võ đài', 'The hall and the arena'), short: T('Võ đài', 'The arena'),
    text: T('Bộ bài của mỗi chuyến thắng được giữ lại. Mang nó lên Võ đài để đánh trùm này nối trùm khác, tới khi thua một trận.', 'The deck of every won journey is kept. Take it into the arena: boss after boss, until you lose one duel.'),
    aside: T('Mười hai chỗ. Chỗ thứ mười ba từng có người xin.', 'Twelve places. Someone once asked for a thirteenth.'),
  },
  {
    id: 'eater', group: 'home', icon: '🐛', name: T('Kẻ Nuốt Trang', 'The Page Eater'), short: T('Nuốt Trang', 'Page Eater'),
    text: T('Trùm của tuần, năm gương mặt. Vết thương giữ nguyên tới Chủ Nhật, nên cứ đánh dần. Mỗi bộ bài trong Sảnh danh vọng ra trận mỗi ngày một lần.', 'The boss of the week, with five faces. Its wounds stay until Sunday, so wear it down. Every deck of the hall may fight once a day.'),
    aside: T('Nó ăn từ trang cuối lên. Vì thế không ai biết kết thúc.', 'It eats from the last page forward. That is why nobody knows the ending.'),
  },
];

const byId = new Map(HANDBOOK.map((e) => [e.id, e]));
export const handEntry = (id: string) => byId.get(id);

/** The entry that explains the screen the run stands on. */
export function handFor(run: JourneyRun): string {
  const s = run.screen;
  switch (s.type) {
    case 'friend_pick':
      return 'bond';
    case 'start_pack':
      return 'formula';
    case 'start_gift':
      return 'combo';
    case 'start_env':
    case 'env_pick':
      return 'sigil';
    case 'reward':
      return s.offers.some((o) => o.ante) ? 'ante' : 'mod';
    case 'shop':
    case 'fusion_shop':
      return 'gold';
    case 'altar':
      return 'harm';
    case 'rest':
    case 'camp':
      return 'rest';
    case 'wonder':
    case 'hatch':
      return 'wonder';
    case 'parcel':
      return 'parcel';
    case 'crossroads':
      return 'land';
    case 'relic_pick':
      return 'relic';
    case 'second_chance':
      return 'star';
    case 'revenge':
      return 'nemesis';
    case 'core_reward':
      return 'special';
    case 'over':
      return 'shard';
    case 'duel':
      if (s.enemy.nemesis) return 'nemesis';
      if (s.enemy.special) return 'special';
      if (s.enemy.kind === 'boss' && run.rules) return 'power';
      return s.contracts?.length ? 'pact' : run.rules ? 'law' : 'sigil';
    default:
      return run.rules ? 'land' : 'lp';
  }
}

/** Entries that mean something in the run without lands (chapter "classic", old saves). */
export const handOpen = (run: JourneyRun | null, data: JourneyData | null) => (run && !run.rules && data ? HANDBOOK.filter((e) => !['star', 'ante', 'wonder', 'law', 'power', 'nemesis', 'pact', 'relic', 'parcel'].includes(e.id)) : HANDBOOK);
