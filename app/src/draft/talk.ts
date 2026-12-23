/** What the people at the draft table say (cup.ts decides when). `{card}` is a card name. */

export interface Talk {
  /** seat */
  who: number;
  /** stolen: the player took what they wanted; gift: the player passed something strong; mine: they found their own ace;
   *  bomb: they took something they will not show; scraps: the pack is nearly empty; idle: small talk */
  k: 'stolen' | 'gift' | 'mine' | 'bomb' | 'scraps' | 'idle';
  card?: number;
  /** stolen: how often it happened to them before */
  n?: number;
}
type Text = { vi: string; en: string };
const T = (vi: string, en: string): Text => ({ vi, en });

/** Everybody has their own way to complain about a stolen card. */
const STOLEN: Record<string, Text> = {
  anzu: T('Không sao, bạn bè thì nhường nhau. Nhưng tớ nhớ đấy, {card}.', 'It is fine, friends share. I will remember {card}, though.'),
  honda: T('Ê! {card} của tớ! Ít ra cũng hỏi một câu chứ!', 'Hey! That was my {card}! You could at least ask!'),
  mokuba: T('Em mách anh Seto là bạn lấy {card} đấy!', 'I am telling Seto you took {card}!'),
  ryuzaki: T('{card} mà cũng dám giật à? Khủng long của tao không quên đâu.', 'You dare to snatch {card}? My dinosaurs never forget.'),
  haga: T('Hì hì, cứ lấy {card} đi. Ta đã bôi keo lên nó rồi.', 'Hee hee, take {card}. I put glue on it.'),
  kajiki: T('{card} đã cắn câu mà cậu lại kéo lên trước. Biển cả chứng giám!', '{card} was on my hook and you pulled it in. The sea saw it!'),
  bonz: T('{card}... ta sẽ đợi nó ở nghĩa địa.', '{card}... I shall wait for it in the graveyard.'),
  panik: T('Trong bóng tối, ta vẫn thấy tay cậu cầm {card}.', 'Even in the dark I saw your hand on {card}.'),
  mai: T('{card} à? Mắt nhìn tốt đấy, cưng. Lần sau nhường phụ nữ.', '{card}? Good eye, darling. Ladies first next time.'),
  keith: T('{card} đáng lẽ nằm trong tay áo tao rồi.', '{card} was supposed to be up my sleeve.'),
  espa_roba: T('Ta biết trước cậu sẽ lấy {card}. Biết trước... mà vẫn tức.', 'I foresaw you taking {card}. I foresaw it and it still stings.'),
  paradox: T('Một trong hai câu này là thật: ta không cần {card}, và ta đang khóc.', 'One of these is true: I do not need {card}, and I am crying.'),
  jonouchi: T('Trời ơi {card}! Tớ vừa mơ thấy nó đêm qua xong!', 'No way, {card}! I dreamed of it last night!'),
  pegasus: T('Ồ, {card}! Ta đã đọc được ý nghĩ đó, nhưng tay ta chậm quá.', 'Oh, {card}! I read your mind, but my hand was too slow.'),
  arkana: T('Hay lắm, {card} biến mất ngay trước mắt ta. Đó là nghề của ta!', 'Marvellous, {card} vanished before my eyes. That is my job!'),
  strings: T('... {card} ...', '... {card} ...'),
  bakura: T('Cứ giữ {card} đi. Hồn của cậu sẽ trả giúp.', 'Keep {card}. Your soul will cover the bill.'),
  odion: T('{card} là ý trời. Ta chấp nhận.', '{card} was fate. I accept it.'),
  ishizu: T('Ta đã thấy tương lai có {card}. Chỉ không thấy nó ở tay ai.', 'I saw a future with {card}. I did not see in whose hand.'),
  marik: T('Mày sẽ quỳ xuống trả lại {card} cho tao!', 'You will kneel and give {card} back!'),
  rebecca: T('{card}! Gấu Teddy bảo bạn là đồ xấu tính.', '{card}! Teddy says you are mean.'),
  duke: T('Tôi đổ xúc xắc để lấy {card}, ra một. Hết cách.', 'I rolled a die for {card}. It was a one.'),
  lumis: T('Umbra ơi, nó lấy {card} rồi. À, Umbra ngồi bàn khác.', 'Umbra, they took {card}. Oh. Umbra sits at another table.'),
  kaiba: T('Hừ. {card} ở tay kẻ như cậu là phí.', 'Hmph. {card} is wasted on you.'),
  solomon: T('{card}! Ông từng bán nó giá mười yên. Đau lòng quá.', '{card}! I once sold one for ten yen. It hurts.'),
  shadi: T('Cán cân lệch rồi: {card} nằm sai bên.', 'The scales tip: {card} lies on the wrong side.'),
  yugi: T('Cậu lấy {card} đúng lúc tớ vừa nghĩ ra chiến thuật.', 'You took {card} just as I had a plan for it.'),
  misawa: T('Xác suất cậu lấy {card} là 6%. Tôi phải tính lại từ đầu.', 'The odds of you taking {card} were 6%. Back to the blackboard.'),
  manjoume: T('{card} là của Manjoume Thunder! Của ta! Thunder!', '{card} belongs to Manjoume Thunder! Mine! Thunder!'),
  chronos: T('Mamma mia! {card}! Trừ cậu mười điểm chuyên cần!', 'Mamma mia! {card}! Ten points off your attendance!'),
  judai: T('Á, {card}! Thôi kệ, gặp nhau trên sàn thì tớ xem kỹ hơn!', 'Aw, {card}! Oh well, I will see it up close when we duel!'),
  kaiba_master: T('Ta có ba bản {card} ở nhà. Khung vàng. Ta không buồn.', 'I own three {card} at home. In gold frames. I am not upset.'),
  yugi_master: T('{card} đã chọn cậu. Hãy xứng đáng với nó.', '{card} has chosen you. Be worthy of it.'),
  phantom_duelist: T('{card}. Ta nhớ ra ta từng là chủ của nó.', '{card}. I remember now: it used to be mine.'),
};
const AGAIN: Text[] = [
  T('Lại nữa à? {card} mà cũng không tha?', 'Again? Not even {card} is safe?'),
  T('Tôi có một cuốn sổ. {card} vừa được ghi vào.', 'I keep a little book. {card} just went into it.'),
  T('{card} nữa. Được. Hẹn gặp trên sàn đấu.', '{card} too. Fine. See you in the duel.'),
  T('Cậu đọc được suy nghĩ của tôi à? {card} đấy!', 'Are you reading my mind? That was {card}!'),
];
/** Before the duel, by somebody whose card was taken. */
const REVENGE: Text[] = [
  T('Trận này là vì {card}.', 'This one is for {card}.'),
  T('Tôi vẫn chưa quên {card} đâu.', 'I have not forgotten {card}.'),
  T('Đáng lẽ {card} đang đứng bên phía tôi.', '{card} should be standing on my side.'),
  T('Trả {card} đây, rồi ta nói chuyện.', 'Give back {card}, then we can talk.'),
];
export const sayRevenge = (cardName: string, lang: 'vi' | 'en', seed: number) => REVENGE[Math.abs(seed) % REVENGE.length][lang].replace('{card}', cardName);
const LINES: Record<Exclude<Talk['k'], 'stolen'>, Text[]> = {
  gift: [
    T('Khoan, cậu chuyền {card} thật à? Không đổi ý nhé!', 'Wait, you are passing {card}? No takebacks!'),
    T('{card}! Hôm nay đúng là sinh nhật tôi.', '{card}! It must be my birthday.'),
    T('Cảm ơn vì {card}. Tôi sẽ dùng nó để đánh cậu.', 'Thanks for {card}. I will use it on you.'),
    T('{card} hả? Cậu có đọc chữ trên lá bài không vậy?', '{card}? Did you read what it does?'),
  ],
  mine: [
    T('{card} về với chủ rồi.', '{card} is back with its owner.'),
    T('Cả bàn nghe đây: {card} là của tôi.', 'Listen, everybody: {card} is mine.'),
    T('Xin chào, {card}. Lâu quá không gặp.', 'Hello, {card}. It has been a while.'),
  ],
  bomb: [
    T('Đoán xem tôi vừa rút được gì? Không, đừng đoán.', 'Guess what I just took. No, do not guess.'),
    T('Ha! À không, không có gì. Rút tiếp đi.', 'Ha! I mean, nothing. Carry on.'),
    T('Gói bài này thơm thật.', 'This pack smells lovely.'),
  ],
  scraps: [
    T('Còn đúng từng này thôi à? Có ai để lại cho tôi cái gì không?', 'Is that all? Did nobody leave me anything?'),
    T('Toàn thứ mà bảy người kia chê.', 'Seven people did not want these.'),
    T('Cuối gói bài luôn có mùi thất vọng.', 'The bottom of a pack always smells of regret.'),
  ],
  idle: [
    T('Nhanh lên, trà nguội rồi.', 'Hurry up, the tea is getting cold.'),
    T('Ai đá chân tôi dưới gầm bàn đấy?', 'Who is kicking me under the table?'),
    T('Tôi không nhìn bài của ai cả. Bài cậu đẹp đấy.', 'I am not looking at anybody\'s cards. Yours are nice.'),
    T('Bộ bài này sẽ rất hay, hoặc rất buồn cười.', 'This deck will be very good or very funny.'),
    T('Tôi đang cố giữ mặt lạnh. Có thấy lạnh không?', 'This is my poker face. Is it working?'),
  ],
};
export function sayTalk(t: Talk, foe: string, cardName: (id: number) => string, lang: 'vi' | 'en', seed: number): string {
  const pool = t.k !== 'stolen' ? LINES[t.k] : t.n ? AGAIN : [STOLEN[foe] ?? STOLEN.jonouchi];
  if (t.k === 'stolen' && t.n) seed = t.n - 1;
  return pool[Math.abs(seed) % pool.length][lang].replace('{card}', t.card === undefined ? '' : cardName(t.card));
}

/** One line under a duel of the cup that nobody at our table saw. */
const REPORTS: Text[] = [
  T('{card} chốt trận ở lượt {t}.', '{card} ends it on turn {t}.'),
  T('{t} lượt, và {b} vẫn chưa hiểu chuyện gì xảy ra.', '{t} turns, and {b} still wonders what happened.'),
  T('{b} dẫn điểm suốt trận, trừ lượt cuối.', '{b} led all the way, except at the end.'),
  T('{a} thắng ở lượt {t} rồi xin chữ ký của {b}.', '{a} wins on turn {t} and asks {b} for an autograph.'),
  T('Hai bên cùng hết bài hay. {a} hết sau.', 'Both ran out of good cards. {a} ran out later.'),
  T('{b} úp nhầm một lá bẫy. {a} cảm ơn.', '{b} set the wrong trap. {a} says thanks.'),
  T('{card} đứng yên trên sân {t} lượt. Thế là đủ.', '{card} stood there for {t} turns. That was enough.'),
  T('{a} thắng nhanh tới mức trọng tài lỡ mất.', '{a} won so fast that the referee missed it.'),
];
export function reportOf(win: string, lose: string, ace: string, turns: number, lang: 'vi' | 'en', seed: number): string {
  const slow = REPORTS.filter((r) => !(turns > 9 && r === REPORTS[7]));
  return slow[Math.abs(seed) % slow.length][lang].replace('{a}', win).replace('{b}', lose).replace('{card}', ace).replace('{t}', String(turns));
}
export const VOICES = Object.keys(STOLEN);
