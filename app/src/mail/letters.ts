// Who writes and what they ask for (mail/mail.ts). Every duelist has two letters; answering both brings their card.
import type { Ask } from './mail.ts';

type Text = { vi: string; en: string };
const T = (vi: string, en: string): Text => ({ vi, en });

export interface LetterDef {
  ask: Ask;
  text: Text;
  /** what they write back */
  thanks: Text;
}
export interface Writer {
  id: string;
  /** the card they send in the end: the picture on their stamp */
  card: number;
  letters: [LetterDef, LetterDef];
}
const W = (id: string, card: number, ...letters: [LetterDef, LetterDef]): Writer => ({ id, card, letters });
const l = (ask: Ask, vi: string, en: string, tvi: string, ten: string): LetterDef => ({ ask, text: T(vi, en), thanks: T(tvi, ten) });

/** monster types, as the card data has them */
const WARRIOR = 0x1;
const INSECT = 0x800;

export const WRITERS: Writer[] = [
  W('anzu', 18036057,
    l({ k: 'free', n: 2 }, 'Mình để dành tiền học nhảy nên hết tiền mua bài rồi. Cậu thắng giúp mình hai trận rồi kể lại nhé? Kể chi tiết vào!', 'I am saving for dance school, so no new cards for me. Win two duels for me and tell me about them? Every detail!', 'Đọc mà như được ngồi hàng ghế đầu ấy. Cảm ơn cậu!', 'It was like sitting in the front row. Thank you!'),
    l({ k: 'safe', n: 5000 }, 'Ai cũng kể mấy trận suýt thua. Mình thì thích nghe một trận mà chẳng ai bị làm sao. Có không?', 'Everybody tells me about duels they nearly lost. I would love to hear of one where nobody got hurt. Is there one?', 'Một trận yên ổn. Đúng thứ mình cần tối nay.', 'A quiet one. Just what I needed tonight.')),
  W('honda', 423705,
    l({ k: 'tribe', race: WARRIOR, n: 5 }, 'Tôi cược với Jonouchi là bộ bài có năm Chiến Binh vẫn thắng được. Chứng minh giúp tôi đi. Không cần đẹp, cứ đấm.', 'I bet Jonouchi that a deck with five Warriors still wins. Prove it for me. No need to be pretty, just punch.', 'Tôi biết mà! Đấm cũng là chiến thuật. Cậu ta nợ tôi một tô mì.', 'I knew it! Punching is a strategy. He owes me ramen.'),
    l({ k: 'slay', n: 8 }, 'Đến phiên tôi trực nhật mà lớp học thì toàn quái. Dọn hộ tôi tám con, ở đâu cũng được.', 'It is my turn to clean the classroom and it is full of monsters. Clear out eight for me, anywhere you like.', 'Sạch bong. Cô giáo hỏi ai dọn, tôi nói là tôi.', 'Spotless. The teacher asked who did it. I said me.')),
  W('mokuba', 67724379,
    l({ k: 'packs', n: 2 }, 'Anh hai bảo em mở pack thế là đủ rồi. Nhưng anh ấy đâu có cấm CẬU. Mở hai gói rồi tả cho em nghe với!', 'My brother says I have opened enough packs. He never said YOU have. Open two and tell me what was inside!', 'Biết ngay mà! Đừng nói với anh hai nhé. Nhất là vụ em dùng thẻ của anh ấy gửi thư này.', 'I knew it! Not a word to my brother. Above all about whose card paid for this stamp.'),
    l({ k: 'odd' }, 'Em phải trực văn phòng cả ngày, mà ngoài kia đang có Trò Lạ! Chơi thay em một ván đi. Phải thắng đấy.', 'I am stuck in the office all day and there is an Odd Duel out there! Play one for me. And win it.', 'Luật gì mà kỳ thế! Mai em đem ra họp hội đồng quản trị.', 'What a weird rule! I am bringing it to the next board meeting.')),
  W('ryuzaki', 94568601,
    l({ k: 'land', land: 'canyon' }, 'Hẻm núi của tao dạo này vắng teo. Xuống đó thắng một trận đi, cho lũ khủng long có cái mà xem.', 'My canyon has been dead quiet lately. Go down there and win one, give the dinosaurs something to watch.', 'Tụi nó khoái lắm. Một con vỗ tay. Tay nó ngắn nên hơi lâu.', 'They loved it. One of them clapped. Short arms, so it took a while.'),
    l({ k: 'hit', n: 2800 }, 'Đo giúp tao cú cắn của mày mạnh cỡ nào. Dưới 2800 thì khỏi viết thư lại.', 'Measure your bite for me. Anything under 2800, do not bother writing back.', 'Ừ. Cũng được. Hồi nhỏ tao cắn mạnh hơn.', 'Yeah. Not bad. I bit harder as a kid.')),
  W('haga', 91512835,
    l({ k: 'tribe', race: INSECT, n: 4 }, 'Hi hi hi. Nhét bốn con côn trùng vào bộ bài rồi thắng một trận đi. Chúng nó cần ra ngoài phơi nắng.', 'Hee hee hee. Put four insects in your deck and win a duel. They need to get some sun.', 'Chúng nó về rồi, béo ra hẳn. Ngươi cho ăn gì thế?', 'They are back, and fatter. What did you feed them?'),
    l({ k: 'beat', foe: 'jonouchi' }, 'Jonouchi cứ nhắc mãi vụ ta quẳng bài của Yugi xuống biển. Làm cho hắn im một hôm đi.', "Jonouchi keeps bringing up the time I threw Yugi's cards into the sea. Shut him up for a day.", 'Im thật rồi. Hi hi. Mà này, mấy lá Exodia đó trôi tới đâu rồi nhỉ?', 'Silence at last. Hee hee. By the way, where do you think those Exodia cards drifted off to?')),
  W('kajiki', 37721209,
    l({ k: 'land', land: 'sea' }, 'Biển đang động, đúng lúc để học bơi. Thắng một trận dưới đó rồi viết cho tôi: nước có lạnh không?', 'The sea is rough, the perfect time to learn to swim. Win a duel down there and write me: was the water cold?', 'Lạnh chứ gì. Cha tôi bảo lạnh là biển đang nhớ tên cậu.', 'Cold, right? My father used to say that is the sea learning your name.'),
    l({ k: 'late', n: 14 }, 'Câu cá dạy tôi một điều: đừng giật cần sớm. Thử thắng một trận dài từ 14 lượt trở lên xem.', 'Fishing taught me one thing: never pull too early. Try to win a duel of 14 turns or more.', 'Con cá to nhất luôn cắn câu sau cùng. Chúc mừng, ngư phủ!', 'The biggest fish always bites last. Congratulations, fisherman!')),
  W('bonz', 29155212,
    l({ k: 'land', land: 'graveyard' }, 'Họ nói ngươi không dám xuống nghĩa địa. Ta bảo là ngươi dám. Ta đã cược cái xẻng của ta rồi đấy.', 'They say you would not dare come to the graveyard. I say you would. I have bet my shovel on it.', 'Ta giữ được cái xẻng. Họ thì... vẫn nằm đó thôi.', 'I kept my shovel. And they... well, they are not going anywhere.'),
    l({ k: 'brink', n: 1000 }, 'Ta muốn nghe chuyện của người suýt thành hàng xóm của ta. Thắng một trận khi chỉ còn 1000 LP trở xuống nhé.', 'I like stories of people who almost became my neighbours. Win a duel with 1000 LP or less left.', 'Suýt nữa thì. Ta đã quét sẵn chỗ cho ngươi rồi.', 'So close. I had already swept a spot for you.')),
  W('panik', 69455834,
    l({ k: 'raid', n: 3000 }, 'Trong cuốn sách có một kẻ còn thích bóng tối hơn cả ta. Ta không ưa có đối thủ. Rút của Kẻ Nuốt Trang 3000 LP.', 'Something in that book likes the dark even more than I do. I do not care for rivals. Take 3000 LP off the Page Eater.', 'Tốt. Bóng tối ở khu này vẫn là của ta.', 'Good. The dark in this neighbourhood is still mine.'),
    l({ k: 'quick', n: 8 }, 'Cứ bật đèn là ta thấy đói. Kết thúc một trận trong 8 lượt, trước khi có người tìm ra công tắc.', 'Light makes me hungry. Finish a duel within 8 turns, before anybody finds the switch.', 'Nhanh đấy. Ai đó vừa tìm ra công tắc. Ta đi đây.', 'Fast. Somebody just found the switch. I must go.')),
  W('mai', 52040216,
    l({ k: 'land', land: 'sky' }, 'Lũ Harpie chán tập với nhau lắm rồi. Lên trời thắng một trận cho chúng xem kiểu mới đi, cưng.', 'My Harpies are bored of training with each other. Go up and show them a new style, darling.', 'Chúng nó bắt chước kiểu tóc của cậu. Phiền thật đấy.', 'Now they are copying your hair. How annoying.'),
    l({ k: 'safe', n: 6000 }, 'Thắng mà tóc tai bù xù thì tính làm gì. Cho tôi xem một trận mà cậu còn từ 6000 LP trở lên.', 'A win with messy hair hardly counts. Show me one with 6000 LP or more left.', 'Không một vết xước. Cậu học nhanh hơn Jonouchi nhiều.', 'Not a scratch. You learn a lot faster than Jonouchi.')),
  W('keith', 81480460,
    l({ k: 'beat', foe: 'pegasus' }, 'Pegasus. Đừng hỏi. Cứ hạ hắn đi, rồi tao đãi một chầu. Mày trả tiền.', 'Pegasus. Do not ask. Just beat him and I will take you out for a drink. You are paying.', 'Ha! Ước gì tao thấy cái mặt hắn. Hóa đơn tao gửi sau.', 'Ha! I would have paid to see his face. Well, no. Bill is in the mail.'),
    l({ k: 'land', land: 'factory' }, 'Nhà máy của tao sắp bị thanh tra. Vào đó thắng một trận cho nó ra vẻ đang hoạt động.', 'My factory is up for inspection. Win a duel in there so it looks busy.', 'Thanh tra bỏ chạy rồi. Làm tốt lắm.', 'The inspector ran away. Nice work.')),
  W('espa_roba', 77585513,
    l({ k: 'traps', n: 5 }, 'Sóng não của cậu nói cậu sắp lật 5 lá Bẫy. Làm ơn lật đi, không thì các em tôi lại bảo tôi bịa.', 'Your brainwaves say you are about to flip 5 Traps. Please do, or my little brothers will say I made it up.', 'Thấy chưa các em! Anh đã nói mà! ...Đội ơn cậu.', 'See, boys? I told you! ...I owe you one.'),
    l({ k: 'packs', n: 1 }, 'Tôi thấy trước gói bài tiếp theo của cậu: bên trong có NĂM lá bài. Mở ra xem tôi có đúng không!', 'I foresee your next pack: it holds FIVE cards. Open it and see if I am right!', 'Đúng năm lá! Các em tôi vỗ tay suốt một phút.', 'Five it was! My brothers clapped for a whole minute.')),
  W('paradox', 25833572,
    l({ k: 'land', land: 'maze' }, 'Một trong hai anh em ta nói thật: "Mê Cung không có lối ra." Vào đó thắng một trận rồi cho biết ai nói dối.', 'One of us tells the truth: "The Maze has no way out." Win a duel in there and tell us who lied.', 'Vậy là em ta nói dối! — Không, anh ta nói dối! — Thôi, vào ăn cơm.', 'So my brother lied! — No, he did! — Enough. Dinner is ready.'),
    l({ k: 'puzzle' }, 'Anh ra câu đố, em ra câu đố, chẳng ai trong nhà chịu trả lời. Giải hộ một ván Cờ thế đi, cho có không khí.', 'He asks riddles, I ask riddles, and nobody in this house ever answers. Solve an Endgame for us, for a change.', 'Có người trả lời thật! Hai anh em ta không biết phải nói gì tiếp.', 'Somebody answered! Now neither of us knows what to say next.')),
  W('jonouchi', 74677422,
    l({ k: 'free', n: 3 }, 'Shizuka hỏi dạo này tôi thắng mấy trận. Tôi lỡ miệng nói ba. Cậu thắng hộ tôi ba trận được không? Gấp!', 'Shizuka asked how many duels I have won lately. I said three. Could you win three for me? It is urgent!', 'Cứu tôi một bàn thua trông thấy! Nó bảo "anh giỏi quá". Tôi nói "ờ".', 'You saved my life! She said "you are amazing". I said "yeah".'),
    l({ k: 'odd' }, 'Trò Lạ hôm nay tôi thua ba ván liền mà vẫn chưa hiểu luật. Cậu thắng một ván rồi giảng cho tôi với!', 'I lost the Odd Duel three times today and still do not get the rule. Win one and explain it to me!', 'À, ra thế! Hiểu rồi! ...Khoan, thế còn lá bài úp?', 'Oh, that is how! Got it! ...Wait, what about the face-down one?')),
  W('pegasus', 64631466,
    l({ k: 'land', land: 'toon' }, 'Funny Bunny xuất bản số mới mà thiếu một cảnh đấu bài! Vào Thế Giới Hoạt Hình thắng một trận làm mẫu cho ta vẽ nhé.', 'The new Funny Bunny is missing a duel scene! Win one in Toon World and I shall draw it from life.', 'Tuyệt vời! Ta vẽ bạn thành một con vịt. Con vịt rất đẹp trai.', 'Fabulous! I drew you as a duck. A very handsome duck.'),
    l({ k: 'cup' }, 'Ta vẽ ra hàng nghìn lá mà ai cũng chỉ chơi bốn mươi lá quen tay! Ngồi vào Bàn draft, thắng một trận bằng bài lạ đi.', 'I drew thousands of cards and everybody plays the same forty! Sit down at the Draft Table and win a match with strangers.', 'Thấy chưa? Lá nào cũng có ngày của nó. Trừ lá ta vẽ lúc ngủ gật.', 'You see? Every card has its day. Except the one I drew while asleep.')),
  W('arkana', 46986414,
    l({ k: 'land', land: 'theatre' }, 'Đêm nay nhà hát thiếu người chọn từ khán giả. Lên sân khấu thắng một trận nhé. Lưỡi cưa chỉ là đạo cụ. Phần lớn.', 'Tonight my theatre needs a volunteer from the audience. Come on stage and win a duel. The saws are props. Mostly.', 'Khán giả đứng cả dậy! Có người đứng dậy để đi về, nhưng vẫn tính.', 'A standing ovation! Some of them stood up to leave, but it counts.'),
    l({ k: 'spells', n: 8 }, 'Ảo thuật là cho khán giả nhìn tay này trong lúc tay kia làm việc. Kích hoạt tám lá Phép, và đừng để ai nhìn tay kia.', 'Magic means showing one hand while the other does the work. Activate eight Spells and let nobody see the other hand.', 'Ta nhìn suốt mà không thấy gì. Hoặc bạn rất giỏi, hoặc ta cần thay kính.', 'I watched all along and saw nothing. Either you are very good, or I need new glasses.')),
  W('strings', 31709826,
    l({ k: 'summon', n: 10 }, '... (Trong phong bì là một tờ giấy trắng. Ở góc có vẽ mười con quái que.)', '... (The envelope holds a blank sheet. Ten stick monsters are drawn in a corner.)', '... ... (Lần này có vẽ một mặt cười. Trông hơi sợ.)', '... ... (This time there is a smiley face. It is a little scary.)'),
    l({ k: 'floors', n: 4 }, '... (Một tấm bản đồ của cuốn sách rách. Bốn trận được khoanh đỏ.)', '... (A map of the torn book. Four duels are circled in red.)', '... ... ... (Có tới ba cụm dấu chấm. Hẳn là vui lắm.)', '... ... ... (Three sets of dots. That must mean joy.)')),
  W('bakura', 31829185,
    l({ k: 'boss' }, 'Cuốn sách kia giữ vài linh hồn mà bộ sưu tập của ta còn thiếu. Hạ một trùm vùng đất đi. Phần còn lại cứ để ta.', 'That book holds a few souls my collection lacks. Bring down the boss of a land. Leave the rest to me.', 'Ta đặt nó lên kệ rồi. Cạnh cái lọ có tên ngươi. Lọ rỗng. Tạm thời.', 'It is on my shelf now, next to the jar with your name. An empty jar. For now.'),
    l({ k: 'raid', n: 4000 }, 'Kẻ Nuốt Trang ăn linh hồn mà không thèm xin phép ta. Thật vô lễ. Rút của nó 4000 LP.', 'The Page Eater eats souls without asking me first. How rude. Take 4000 LP off it.', 'Tốt. Giờ thì nó biết phép lịch sự.', 'Good. Now it has manners.')),
  W('odion', 40659562,
    l({ k: 'traps', n: 8 }, 'Hôm nay ta bận canh lăng nên không đặt bẫy được. Ngươi lật thay ta tám lá. Nhẹ tay thôi.', 'I am guarding the tomb today and cannot set my traps. Flip eight in my place. Be gentle.', 'Tám lá, không lá nào thừa. Ngươi có thể làm nghề này.', 'Eight, and not one wasted. You could do this for a living.'),
    l({ k: 'land', land: 'tomb' }, 'Lăng mộ lâu rồi không có khách. Hãy vào thắng một trận. Xin đừng dẫm lên viên gạch thứ ba.', 'The tomb has had no visitors for so long. Come in and win a duel. Please avoid the third tile.', 'Ngươi dẫm lên rồi. Không sao, ai cũng dẫm lên cả.', 'You stepped on it. Never mind, everybody does.')),
  W('ishizu', 82108372,
    l({ k: 'quick', n: 10 }, 'Ta đã thấy ngươi đọc thư này, gãi đầu, rồi thắng một trận trong 10 lượt. Cứ làm như ta chưa nói gì nhé.', 'I have seen you read this letter, scratch your head and win a duel within 10 turns. Just act as if I never told you.', 'Đúng như ta thấy. Trừ chỗ gãi đầu: ngươi gãi tay bên kia.', 'Just as I saw it. Except for the scratching: it was the other hand.'),
    l({ k: 'floors', n: 5 }, 'Ta thấy năm chiến thắng trên một con đường chưa ai vẽ xong. Ta không thấy tên ai. Ta đoán là ngươi.', 'I see five victories on a road nobody has finished drawing. I see no name. My guess is you.', 'Lần đầu tiên ta đoán, và ta đoán đúng. Cảm giác lạ thật.', 'My first guess ever, and I was right. What a strange feeling.')),
  W('marik', 102380,
    l({ k: 'land', land: 'shadow' }, 'Cõi Bóng Tối đang có giờ mở cửa cho khách tham quan. Vào thắng một trận. Vé về mua ở trong.', 'The Shadow Realm is open to visitors today. Come in and win a duel. Return tickets are sold inside.', 'Ngươi về được à? Để ta hỏi lại quầy vé.', 'You made it back? I must have a word with the ticket office.'),
    l({ k: 'slay', n: 12 }, 'Mỗi con quái bị phá hủy là một tiếng hét. Gửi cho ta mười hai tiếng. Ta đang phối thành nhạc chuông.', 'Every monster destroyed is a scream. Send me twelve. I am making a ringtone.', 'Nghe du dương lắm. Rishid bảo ta tắt đi.', 'It sounds lovely. Rishid asked me to turn it off.')),
  W('rebecca', 64752646,
    l({ k: 'puzzle' }, 'Teddy giải Cờ thế trong bốn giây. Bạn thử một ván đi, cứ từ từ, Teddy không cười đâu. (Nó đang cười.)', 'Teddy solves Endgames in four seconds. Try one, take your time, Teddy will not laugh. (He is laughing.)', 'Teddy hết cười rồi. Giờ nó đòi đấu lại.', 'Teddy stopped laughing. Now he wants a rematch.'),
    l({ k: 'cup' }, 'Em tính xong mọi lượt nhặt ở Bàn draft rồi, chỉ thiếu người ngồi vào thử. Thắng một trận cho em lấy số liệu nhé!', 'I have calculated every pick at the Draft Table and only need somebody to sit there. Win a match, for science!', 'Số liệu lệch 40 phần trăm so với dự đoán. Em thích bạn rồi đấy.', 'You were 40 percent off my prediction. I am starting to like you.')),
  W('duke', 41006930,
    l({ k: 'land', land: 'casino' }, 'Sòng bạc của tôi đang có khuyến mãi: ai thắng một trận trong đó thì được tôi gật đầu công nhận. Chỉ hôm nay thôi. Hôm nào cũng thế.', 'A special offer at my casino: win a duel there and I will nod at you with respect. Today only. Every day.', '*gật đầu* Đấy. Không phải ai cũng có đâu.', '*nods* There. Not everybody gets one.'),
    l({ k: 'free', n: 2 }, 'Tôi vừa tung xúc xắc xem hôm nay bạn thắng mấy trận. Ra hai. Đừng làm xúc xắc của tôi mất mặt.', 'I rolled a die to see how many duels you would win. It said two. Do not embarrass my die.', 'Xúc xắc của tôi không bao giờ sai. Sáu lần tung trước không tính.', 'My dice are never wrong. The six rolls before that do not count.')),
  W('lumis', 53982768,
    l({ k: 'summon', n: 12 }, 'UMBRA: Triệu hồi mười hai con quái đi. LUMIS: Để làm gì? UMBRA: Mỗi đứa một cái mặt nạ. Ta lỡ đặt dư.', 'UMBRA: Summon twelve monsters. LUMIS: What for? UMBRA: One mask each. I ordered too many.', 'UMBRA: Vừa khít! LUMIS: Cái cuối đội ngược. UMBRA: Thời trang.', 'UMBRA: A perfect fit! LUMIS: The last one is upside down. UMBRA: Fashion.'),
    l({ k: 'late', n: 12 }, 'LUMIS: Thắng một trận từ 12 lượt trở lên. UMBRA: Sao phải lâu thế? LUMIS: Để ta kịp đọc xong báo.', 'LUMIS: Win a duel of 12 turns or more. UMBRA: Why so long? LUMIS: So I can finish my newspaper.', 'LUMIS: Đọc xong rồi. UMBRA: Có gì hay? LUMIS: Trang thời tiết.', 'LUMIS: Finished. UMBRA: Anything good? LUMIS: The weather.')),
  W('kaiba', 89631139,
    l({ k: 'hit', n: 3000 }, 'Phòng thí nghiệm cần dữ liệu. Tung một đòn từ 3000 sát thương trở lên và gửi số liệu về. Không cần thư cảm ơn.', 'My laboratory needs data. Land one hit of 3000 or more and send in the numbers. No thank-you note required.', 'Đã nhận. Hệ thống mới sẽ mang tên KaibaCorp, không mang tên ngươi.', 'Received. The new system will bear the name KaibaCorp, not yours.'),
    l({ k: 'beat', foe: 'yugi' }, 'Hãy đánh bại Yugi, ghi lại từng nước đi rồi gửi báo cáo cho thư ký của ta. Đây không phải là nhờ vả.', 'Defeat Yugi, note down every move and send the report to my secretary. This is not a favour.', 'Bản báo cáo có hai lỗi chính tả. Nước đi thì không có lỗi nào. Hừ.', 'Your report has two spelling mistakes. Your play has none. Hmph.')),
  W('solomon', 33396948,
    l({ k: 'packs', n: 3 }, 'Kho nhà ông còn mấy thùng pack mà lưng ông thì đau. Cháu mở bớt ba gói cho nhẹ kho nhé.', 'There are still crates of packs in my storeroom, and my back is not what it was. Open three and lighten the load, child.', 'Nhẹ hẳn! Giờ còn có bốn trăm chín mươi bảy gói thôi.', 'So much lighter! Only four hundred and ninety-seven to go.'),
    l({ k: 'brink', n: 1500 }, 'Hồi trẻ ông từng thắng khi chỉ còn nghìn rưỡi LP. Kể mãi mà không ai tin. Cháu làm lại cho họ xem đi.', 'When I was young I won with only fifteen hundred LP left. Nobody believes me. Show them it can be done.', 'Đấy, thấy chưa! Mà hồi đó ông còn phải lội tuyết tới sàn đấu nữa.', 'There, you see! And in my day we walked to the arena through the snow.')),
  W('shadi', 72989439,
    l({ k: 'late', n: 12 }, 'Chiếc cân của ta đang lệch về phía nóng vội. Hãy thắng một trận từ 12 lượt trở lên. Cân sẽ tự thẳng lại.', 'My scales tip towards haste. Win a duel of 12 turns or more, and they will right themselves.', 'Cân đã thẳng. Mèo nhà ta đã nằm lên đó, nhưng cân vẫn thẳng.', 'The scales are even. The cat lay down on them, and they are still even.'),
    l({ k: 'raid', n: 5000 }, 'Kẻ Nuốt Trang nặng hơn mọi thứ ta từng cân. Lấy bớt của nó 5000 LP, kẻo gãy mất cái cân.', 'The Page Eater weighs more than anything I ever weighed. Take 5000 LP off it before my scales break.', 'Nhẹ hơn rồi. Trái tim ngươi thì nặng thêm một chút. Đó là lòng tốt.', 'It is lighter now. Your heart is a little heavier. That is kindness.')),
  W('yugi', 38033121,
    l({ k: 'boss' }, 'Cuốn sách rách vẫn đang chờ người viết tiếp. Hãy hạ một trùm vùng đất. Tôi tin vào bộ bài của bạn.', 'The torn book is still waiting for someone to write on. Bring down the boss of a land. I believe in your deck.', 'Trang đó giờ đã có chữ. Là nét chữ của bạn.', 'There are words on that page now. In your handwriting.'),
    l({ k: 'land', land: 'pharaoh' }, 'Cung điện cũ của tôi lâu rồi không có tiếng xào bài. Hãy đến thắng một trận, để những bức tường nhớ lại.', 'My old palace has not heard a deck being shuffled for so long. Come and win a duel, so that the walls remember.', 'Tôi nghe thấy từ tận đây. Cảm ơn bạn.', 'I could hear it all the way here. Thank you.')),
  W('misawa', 48229808,
    l({ k: 'quick', n: 9 }, 'Theo phương trình số 17, trận đấu tối ưu kết thúc trong 9 lượt. Tôi cần người kiểm chứng. Bảng của tôi hết chỗ rồi.', 'By equation 17, the optimal duel ends within 9 turns. I need somebody to verify it. My blackboard is full.', 'Phương trình đúng! Tôi vừa viết nó lên trần nhà.', 'The equation holds! I have just written it on the ceiling.'),
    l({ k: 'spells', n: 10 }, 'Tôi thiếu dữ liệu về bài Phép: mười lần kích hoạt là đủ. Không cần ghi giờ. À, mà ghi được thì tốt.', 'I lack data on Spells: ten activations will do. No need to note the time. Although, if you could.', 'Mười điểm dữ liệu, một đường thẳng tuyệt đẹp. Tôi xúc động quá.', 'Ten data points, one beautiful straight line. I am quite moved.')),
  W('manjoume', 73879377,
    l({ k: 'damage', n: 10000 }, 'MỘT! MƯỜI! TRĂM! NGHÌN! Gây đủ mười nghìn sát thương rồi hô tên ta. Nhớ cả chữ Sấm Sét!', 'ONE! TEN! HUNDRED! THOUSAND! Deal ten thousand damage and shout my name. Do not forget the Thunder!', 'Ta nghe thấy rồi. Ngươi hô thiếu chữ Sấm. Nhưng thôi, tha.', 'I heard you. You left out the Thunder. I will let it pass.'),
    l({ k: 'beat', foe: 'judai' }, 'Thằng Slifer Red đó hôm nay lại cười. Khó chịu không tả được. Hạ Judai hộ ta.', 'That Slifer Red was grinning again today. It is unbearable. Beat Judai for me.', 'Cái gì? Thua rồi mà vẫn cười à?!', 'What? He lost and he is STILL grinning?!')),
  W('chronos', 83104731,
    l({ k: 'land', land: 'academy' }, 'Kiểm tra đột xuất! Thắng một trận ở Học Viện. Đi trễ trừ điểm! Không đi cũng trừ điểm! Mamma mia!', 'Surprise test! Win a duel at the Academy. Points off for being late! Points off for not coming! Mamma mia!', 'Điểm A... trừ. Dấu trừ là để em còn cố gắng.', 'An A... minus. The minus is to keep you motivated.'),
    l({ k: 'hit', n: 3000 }, 'Cỗ máy cổ đại của ta bị ế, sinh viên chỉ thích anh hùng. Cho chúng thấy một đòn 3000 sát thương trông ra sao đi!', 'Nobody wants my ancient machines, the students only like heroes. Show them what a hit of 3000 looks like!', 'Magnifico! Có ba em xin đổi lớp. Sang lớp ta!', 'Magnifico! Three students asked to change class. Into mine!')),
  W('judai', 35809262,
    l({ k: 'cup' }, 'Gotcha! Bàn draft chưa bao giờ ra hai lần giống nhau. Vào nhặt đại một bộ rồi thắng một trận đi, vui lắm!', 'Gotcha! No two drafts are ever the same. Grab whatever comes and win a match, it is so much fun!', 'Biết ngay là cậu sẽ thích mà! Lần sau rủ tôi với!', 'I knew you would like it! Take me along next time!'),
    l({ k: 'floors', n: 5 }, 'Tối qua tôi mơ thấy một cuốn sách có bản đồ bên trong! Cậu vào thắng năm trận rồi kể tôi nghe có giống không!', 'I dreamed of a book with a map inside! Go in, win five duels and tell me if it was the same one!', 'Giống y hệt! Trừ con cá biết nói. Cậu không gặp con cá à?', 'It is the same one! Except for the talking fish. You did not meet the fish?')),
  W('phantom_duelist', 34853266,
    l({ k: 'land', land: 'void' }, 'Trang trắng lạnh lắm. Hãy vào thắng một trận, để có ai đó viết lên nó. Đừng hỏi ta là ai.', 'The blank page is cold. Come and win a duel, so that somebody writes on it. Do not ask who I am.', 'Ấm hơn rồi. Ta đọc lại dòng đó ba lần.', 'It is warmer now. I have read that line three times.'),
    l({ k: 'raid', n: 6000 }, 'Kẻ Nuốt Trang từng là một người đọc, như ngươi. Rút của nó 6000 LP. Chỉ thế nó mới ngủ được.', 'The Page Eater was once a reader, like you. Take 6000 LP off it. It is the only way it can sleep.', 'Nó ngủ rồi. Khẽ thôi khi lật trang.', 'It sleeps. Turn the pages softly.')),
];
