import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CardEntry, CharacterDef, Language, ProfileData } from '../types';
import { CatalogIndex } from '../utils/deckRules';
import { audio } from '../utils/audio';
import { CardDetailPanel } from './CardDetailPanel';
import { TIERS, type EnvInst, type JourneyData, type JourneyRun, type MapNode, type ModOffer, type NodeKind, type PackDef, type PackTrait, type RunCard, type Tier } from '../journey/types';
import { envDef, envText, envValue } from '../journey/env';
import { cardView, groupDeck, hasDebuff, isDebuff, modifyLine, modTier, variantKey } from '../journey/cards';
import * as R from '../journey/run';
import { bundleCards } from '../journey/rewards';
import { enemyDef } from '../journey/enemies';
import { newSeed } from '../journey/rng';
import { missingPic } from '../utils/missingPic';
import { lpNum } from '../utils/num';
import { getCardKindTag } from '../utils/rarity';
import { isMonsterCard } from '../utils/deckRules';
import { useUi } from '../ui/context';
import { Icon, Portrait } from '../ui/icons';
import { JourneyDuel, JourneyHud, JourneyMap, JourneyReward, type RoadInfo } from '../ui/JourneyThemed';
import { CardTies, DeckCheckup, DeckStrip, FitBar, formulaName, PackAbout, packFits, STYLE_TEXT, WhyTag } from '../ui/DeckTies';
import { formulasDone, formulasWith, whyFits } from '../journey/synergy';
import { Gem, Gems, lookAs, lookName, lookOf, ModChips, modName, ModRow, ModRows, TierBand, type ModLine } from '../ui/TierMark';
import { ask } from '../ui/Ask';
import { SigilShelf } from '../ui/SigilShelf';
import { effectIcon, eventScene, Gold, Options, PackDraft, RollBtn, Room, SCENES, Service, Sigil, Stats, type Option } from '../ui/JourneyRooms';
import { JourneyHub } from '../ui/JourneyHub';
import { EndgameTable, type PuzzleOutcome } from '../ui/JourneyPuzzles';
import type { RaidGain } from '../journey/raid';
import { TaleView } from '../ui/JourneyTales';
import { handCard, TestHand } from '../ui/TestHand';
import { Handbook } from '../ui/Handbook';
import { handFor } from '../journey/handbook';
import { Bag, Blessing, Campfire, Parcel, contractNote, Contracts, Crossroads, floorsOf, FriendPick, Grudge, LandBackdrop, LandBanner, LandLaw, RelicPick, Revenge, RunGainsView, SecondChance, ShadowGame, StoryScene, tauntOf, tr } from '../ui/JourneyLands';
import { runData, knobsOf } from '../journey/tune';
import { emptyMeta, type JourneyMeta } from '../journey/meta';
import { Hatch, Wonder, WonderFace, wonderName } from '../ui/JourneyWonders';
import { byeOf, endingScene, helloOf, sceneDef } from '../journey/story';
import { regionDef } from '../journey/world';

// ---------------------------------------------------------------- text

const TX = {
  vi: {
    title: 'HÀNH TRÌNH',
    intro:
      'Chế độ roguelike: mở 6 pack để tạo bộ bài 30 lá, chọn một ấn ký, đi qua bản đồ nhiều nhánh, thắng trận để nhận lá bài cường hóa. Mỗi đối thủ có ấn ký riêng. Thua một trận là mất cả hành trình. LP mang qua các trận.',
    start: 'Bắt đầu hành trình',
    records: 'Kỷ lục',
    runs: 'Số lần đi',
    wins: 'Chiến thắng',
    bestFloor: 'Tầng cao nhất',
    mostFights: 'Nhiều trận thắng nhất',
    bestWinLp: 'LP cao nhất khi thắng',
    floor: 'Tầng',
    gold: 'Vàng',
    deck: 'Bộ bài',
    giveUp: 'Bỏ hành trình',
    giveUpConfirm: 'Hành trình dừng ở đây và tính là thua. Muốn nghỉ thì cứ thoát game: lần sau vào lại chơi tiếp đúng chỗ này.',
    yes: 'Đồng ý',
    no: 'Hủy',
    chooseNode: 'Chọn điểm đến tiếp theo',
    mapActs: ['Chặng I · Đồng hoang', 'Chặng II · Rừng thẳm', 'Chặng III · Thành trì bóng tối'],
    kinds: {
      fight: 'Trận thường',
      elite: 'Tinh anh',
      boss: 'Trùm',
      rest: 'Nghỉ',
      shop: 'Cửa hàng',
      event: 'Sự kiện',
      fusion_shop: 'Tiệm Dung Hợp/Nghi Lễ',
      treasure: 'Rương cổ vật',
      game: 'Trò Chơi Bóng Tối',
      wonder: 'Kỳ quan',
    } as Record<NodeKind, string>,
    enemyLp: 'LP đối thủ',
    yourLp: 'LP của bạn',
    moddedCards: 'Bài có modify của đối thủ',
    enterDuel: '⚔ Vào trận',
    duelWarn: 'Thoát giữa trận = thua trận và mất cả hành trình.',
    duelRescued: 'Trận bị ngắt giữa chừng nên được đấu lại, mỗi hành trình 1 lần.',
    rewardTitle: 'Chọn 1 lá cường hóa',
    takeCard: 'Lấy lá này',
    copies: (n: number) => `+${n} bản`,
    restTitle: 'Lửa trại',
    restHeal: (n: number) => `Hồi ${lpNum(n)} LP`,
    restAddMod: 'Thêm 1 modify',
    shopTitle: 'Cửa hàng',
    buy: 'Mua',
    tapCard: 'Chạm vào một lá để xem chi tiết.',
    sold: 'Đã bán',
    services: 'Dịch vụ',
    removeCard: 'Loại 1 lá',
    healLp: (n: number) => `Hồi ${lpNum(n)} LP`,
    addMod: 'Thêm 1 modify',
    oncePerVisit: '1 lần',
    leave: 'Rời đi',
    fusionTitle: 'Tiệm Dung Hợp / Nghi Lễ',
    bundleFusion: 'Gói Dung Hợp',
    bundleRitual: 'Gói Nghi Lễ',
    eventContinue: 'Tiếp tục',
    eventCalm: 'Không có gì xảy ra.',
    blocked: {
      lp: 'Không đủ LP',
      gold: 'Không đủ vàng',
      deck: 'Bộ bài quá ít lá',
      mod: 'Không lá nào nhận thêm modify được',
      maxlp: 'LP tối đa quá thấp',
      harm: 'Bạn không có lời nguyền nào',
      env: 'Bạn không có ấn ký phù hợp',
      debuff: 'Không lá nào mang debuff',
    } as Record<string, string>,
    coinWin: 'Đồng xu ngửa: bạn thắng!',
    coinLose: 'Đồng xu sấp: bạn thua.',
    chanceWin: 'May mắn mỉm cười!',
    chanceLose: 'Vận xui đã đến...',
    maxLp: 'LP tối đa',
    envGained: 'Nhận ấn ký',
    envLost: 'Mất ấn ký',
    envUp: 'Ấn ký lên bậc',
    added: 'Nhận',
    removed: 'Loại bỏ',
    modded: 'Nhận modify',
    pickCards: (n: number, what: string) => `Chọn ${n} lá để ${what}`,
    pickVerb: { duplicate: 'nhân bản', remove: 'loại bỏ', cleanse: 'thanh tẩy debuff', transform: 'biến đổi' } as Record<string, string>,
    confirm: 'Xác nhận',
    cancel: 'Hủy',
    chooseOffer: 'Chọn 1 lá nhận thêm modify',
    newMod: 'Modify mới',
    choose: 'Chọn',
    noOffers: 'Không lá nào nhận thêm modify được.',
    wonTitle: 'HÀNH TRÌNH HOÀN THÀNH',
    lostTitle: 'HÀNH TRÌNH KẾT THÚC',
    finish: 'Về trang Hành Trình',
    statFloor: 'Tầng đạt được',
    statFights: 'Trận thắng',
    statTurns: 'Tổng số lượt',
    statDealt: 'Sát thương gây ra',
    statTaken: 'Sát thương nhận',
    statGold: 'Vàng kiếm được',
    statCards: 'Lá nhận thêm',
    statMods: 'Modify đã thêm',
    deckTitle: 'Bộ bài hành trình',
    close: 'Đóng',
    main: 'Bộ chính',
    extra: 'Bộ phụ',
    noMods: 'Chưa cường hóa',
    startEnvTitle: 'Chọn ấn ký khởi đầu',
    startEnvHint: 'Mỗi ô được đổi một lần. Ấn ký theo bạn suốt hành trình.',
    packTitle: (round: number, of: number) => `Chọn pack để mở — lần ${round}/${of}`,
    packHint: (n: number, k: number) => `Chọn 1 trong ${k} pack, nhận ${n} lá ngẫu nhiên. Chạm vào pack để xem bên trong.`,
    draftHint: 'Mới chơi thì chọn pack có chữ “Dễ chơi”. Từ lần mở thứ hai, game chỉ ra pack nào hợp với bài bạn đang có.',
    packEasy: 'Dễ chơi',
    packBest: 'Nên chọn',
    packBegun: (n: number) => `Đang góp ${n}`,
    formulaNew: 'Công thức mới',
    packViewHint: (n: number) => `Mở pack này sẽ nhận ${n} lá ngẫu nhiên khác nhau trong danh sách dưới đây. Chạm vào lá để xem.`,
    packCardsCount: (n: number) => `${n} lá`,
    packMonsters: 'Quái thú',
    packSpellTrap: 'Phép & Bẫy',
    packModHint: 'Pack cuối: mọi lá nhận được đều có 1 modify ngẫu nhiên!',
    packReroll: '🎲 Đổi pack khác',
    packCounts: (m: number, st: number) => `${m} quái thú · ${st} phép/bẫy`,
    packOpen: 'Chọn pack',
    packGot: (name: string) => `Bạn nhận được từ pack ${name}`,
    packNext: 'Tiếp tục',
    packDeck: (n: number) => `Bộ bài: ${n} lá`,
    packSigil: (n: number) => `${n} ấn ký riêng`,
    packKind: { tribe: 'Tộc', deck: 'Deck meta' },
    packComboHint: (a: number, b: number, c: number) =>
      `Combo pack cùng loại: ${a} pack = quà nhỏ · ${b} pack = quà lớn · ${c} pack = quà lớn +1 bậc. Một bộ bài có thể có nhiều combo cùng lúc.`,
    traitHint: (a: number, b: number) => `Hệ: mở ${a} pack khác nhau cùng hệ = ấn ký hệ · ${b} pack = ấn ký hệ mạnh hơn. Mở lại pack cũ không tính thêm.`,
    traitTitle: 'Hệ của pack này',
    traitGift: (n: number) => `Đủ ${n} pack khác nhau`,
    linkTitle: (n: number) => `Lá nối: chọn 1 trong ${n}`,
    draftSigils: 'Thưởng chọn pack',
    awakenHint: (n: number) => `Mở pack này đủ ${n} lần: nhận trọn bộ ấn ký riêng của pack.`,
    comboStep: ['Quà nhỏ', 'Quà lớn', 'Quà lớn +1 bậc'],
    comboNext: (n: number, label: string) => `còn ${n} → ${label}`,
    packGiftsTitle: 'Quà combo của pack này',
    packGiftsHint: (a: number) => `Mở pack này ${a} lần trở lên để chọn quà: ấn ký, lá trùm hoặc modify cho bài của pack.`,
    giftTitle: (i: number, n: number) => `Quà combo ${i}/${n}`,
    giftSub: (name: string, n: number, step: string) => `${name} ×${n} — ${step}`,
    giftHint: (k: number) => `Chọn 1 trong ${k} món quà. Chạm vào lá bài để xem.`,
    giftKind: { sigil: 'Ấn ký của pack', mech: 'Ấn ký cơ chế', boss: 'Lá trùm', mods: 'Modify cho bài' } as Record<string, string>,
    giftBoss: (n: number) => `Thêm ${n} lá trùm vào bộ bài`,
    giftMods: (n: number) => `${n} lá trong bộ bài nhận modify mới`,
    startBonus: 'Thưởng chọn pack: nhận thêm ấn ký này',
    reroll: '⟳ Đổi',
    rerolled: 'Đã đổi',
    envPickTitle: 'Chọn 1 ấn ký',
    specialKind: 'Kẻ thù huyền bí',
    nemesisKind: 'Kẻ thù truyền kiếp',
    coreRewardTitle: 'Chiến lợi phẩm: 1 ấn ký Huyền thoại',
    coreRewardHint: 'Được đổi một lần trước khi nhận.',
    fieldTitle: 'Vùng đất lạ',
    fieldHint: 'Ấn ký cả sân này được tặng miễn phí, nhưng nó tác động lên cả kẻ địch.',
    take: 'Nhận',
    decline: 'Bỏ đi',
    trialTitle: 'Thử thách',
    trialText: 'Một đấu sĩ chặn đường và thách đấu. Thắng thì được chọn 1 phần thưởng.',
    trialNote: 'Mạnh như Tinh anh; thua là hết hành trình.',
    trialFight: 'Nhận lời thách đấu',
    trialRewardTitle: 'Chiến thắng! Chọn 1 phần thưởng',
    trialExodia: 'Bộ 5 lá Exodia',
    trialGold: (n: number) => `${lpNum(n)} vàng`,
    ransomTitle: 'Chuộc mạng',
    ransomText: (n: number) => `Bạn đã thua, nhưng Tiền chuộc mạng cứu bạn: mất ${lpNum(n)} vàng, còn 1 LP.`,
    ransomRetry: 'Trùm cuối vẫn phải bị đánh bại: đấu lại với 1 LP.',
    ransomGo: 'Tiếp tục',
    goldNote: (total: number, parts: string) => `+${lpNum(total)} vàng${parts ? ` (${parts})` : ''}`,
    goldParts: { fight: 'trận', interest: 'lãi', bounty: 'tiền thưởng', loot: 'cướp' },
    skip: 'Bỏ qua',
    yourEnv: 'Ấn ký của bạn',
    foeEnv: 'Ấn ký của đối thủ',
    noEnv: 'Chưa có ấn ký nào.',
    envButton: 'Ấn ký',
    go: 'Đi tới',
    maxLpUp: (n: number) => `+${lpNum(n)} LP tối đa`,
    envForSale: 'Ấn ký đang bán',
    altarTitle: 'Bàn thờ',
    altarText: 'Một bàn thờ cổ ban sức mạnh cho ai chịu trả giá.',
    altarLp: (n: number) => `Hiến ${lpNum(n)} LP`,
    altarCards: (n: number) => `Hiến ${n} lá, hoặc 1 lá có modify`,
    altarPickCards: (n: number) => `Chọn ${n} lá, hoặc 1 lá có modify, để hiến`,
    altarPickFrom: (tier: string) => `Chọn 1 trong 3 ấn ký, từ bậc ${tier}`,
    altarChallenge: 'Thử thách: đấu một Tinh anh mạnh hơn',
    altarChallengeNote: 'thua là hết hành trình',
    altarCurse: 'Nhận lời nguyền (cả hai)',
    challengeTag: 'Thử thách',
    roads: {
      fight: 'Thắng: chọn 1 lá cường hóa.',
      elite: 'Đối thủ mạnh hơn. Thắng: chọn 1 trong 3 ấn ký.',
      boss: 'Trùm của chặng này, phải thắng mới đi tiếp.',
      special: 'Rất mạnh. Thắng: 1 ấn ký Huyền thoại.',
      nemesis: 'Từng hạ bạn và giữ bài của bạn. Mạnh như Tinh anh.',
      shop: 'Mua lá, hồi LP, loại bớt lá yếu.',
      event: 'Chuyện bất ngờ: có thể lợi, có thể hại.',
      fusion_shop: 'Mua gói Dung Hợp hoặc Nghi Lễ.',
      treasure: 'Rương cổ: chọn 1 cổ vật giữ đến hết lượt chơi.',
      game: 'Trò Chơi Bóng Tối: thắng lấy vàng, thua mất LP.',
      wonder: 'Kỳ quan của vùng này. Ba việc có thể làm, chỉ được chọn một.',
    },
    roadRest: (n: number) => `Hồi ${lpNum(n)} LP, hoặc thêm 1 modify cho một lá.`,
    winPrize: { fight: 'chọn 1 lá cường hóa.', elite: 'chọn 1 trong 3 ấn ký.', boss: 'đi tiếp chặng sau.', last: 'hoàn thành hành trình!', special: 'nhận 1 ấn ký Huyền thoại.', nemesis: 'lấy lại bài hoặc làm hòa, rồi chọn 1 ấn ký.', trial: 'chọn 1 phần thưởng.' },
  },
  en: {
    title: 'JOURNEY',
    intro:
      'Roguelike mode: open 6 packs to build a 30-card deck, pick one sigil, travel a branching map and win duels to earn enhanced cards. Every opponent has sigils of their own. Lose one duel and the whole journey ends. LP carries over between duels.',
    start: 'Start a journey',
    records: 'Records',
    runs: 'Runs',
    wins: 'Wins',
    bestFloor: 'Highest floor',
    mostFights: 'Most duels won',
    bestWinLp: 'Best LP on a win',
    floor: 'Floor',
    gold: 'Gold',
    deck: 'Deck',
    giveUp: 'End this journey',
    giveUpConfirm: 'The journey stops here and counts as a loss. To take a break just close the game: you come back to this very spot.',
    yes: 'Yes',
    no: 'Cancel',
    chooseNode: 'Choose where to go next',
    mapActs: ['Act I · Wildlands', 'Act II · Deep Forest', 'Act III · Shadow Keep'],
    kinds: {
      fight: 'Duel',
      elite: 'Elite',
      boss: 'Boss',
      rest: 'Rest',
      shop: 'Shop',
      event: 'Event',
      fusion_shop: 'Fusion/Ritual Shop',
      treasure: 'Relic chest',
      game: 'Shadow Game',
      wonder: 'Wonder',
    } as Record<NodeKind, string>,
    enemyLp: 'Opponent LP',
    yourLp: 'Your LP',
    moddedCards: "Opponent's modified cards (red = debuff)",
    enterDuel: '⚔ Duel',
    duelWarn: 'Leaving mid-duel loses the duel and the whole journey.',
    duelRescued: 'The duel was cut off, so it starts over (once per journey).',
    rewardTitle: 'Choose 1 enhanced card',
    takeCard: 'Take this card',
    copies: (n: number) => `+${n} ${n === 1 ? 'copy' : 'copies'}`,
    restTitle: 'Campfire',
    restHeal: (n: number) => `Gain ${lpNum(n)} LP`,
    restAddMod: 'Add a modifier',
    shopTitle: 'Shop',
    buy: 'Buy',
    tapCard: 'Tap a card to see it here.',
    sold: 'Sold',
    services: 'Services',
    removeCard: 'Remove a card',
    healLp: (n: number) => `Gain ${lpNum(n)} LP`,
    addMod: 'Add a modifier',
    oncePerVisit: 'once',
    leave: 'Leave',
    fusionTitle: 'Fusion / Ritual Shop',
    bundleFusion: 'Fusion bundle',
    bundleRitual: 'Ritual bundle',
    eventContinue: 'Continue',
    eventCalm: 'Nothing happens.',
    blocked: {
      lp: 'Not enough LP',
      gold: 'Not enough gold',
      deck: 'Deck too small',
      mod: 'No card can take another modifier',
      maxlp: 'Max LP too low',
      harm: 'You have no curse',
      env: 'You have no fitting sigil',
      debuff: 'No card has a debuff',
    } as Record<string, string>,
    coinWin: 'Heads: you win!',
    coinLose: 'Tails: you lose.',
    chanceWin: 'Luck is with you!',
    chanceLose: 'Bad luck...',
    maxLp: 'Max LP',
    envGained: 'Gained sigil',
    envLost: 'Lost sigil',
    envUp: 'Sigil raised',
    added: 'Gained',
    removed: 'Removed',
    modded: 'Gained a modifier',
    pickCards: (n: number, what: string) => `Choose ${n} card(s) to ${what}`,
    pickVerb: { duplicate: 'copy', remove: 'remove', cleanse: 'cleanse', transform: 'transform' } as Record<string, string>,
    confirm: 'Confirm',
    cancel: 'Cancel',
    chooseOffer: 'Choose a card to gain a modifier',
    newMod: 'New modifier',
    choose: 'Choose',
    noOffers: 'No card can take another modifier.',
    wonTitle: 'JOURNEY COMPLETE',
    lostTitle: 'JOURNEY OVER',
    finish: 'Back to Journey',
    statFloor: 'Floor reached',
    statFights: 'Duels won',
    statTurns: 'Total turns',
    statDealt: 'Damage dealt',
    statTaken: 'Damage taken',
    statGold: 'Gold earned',
    statCards: 'Cards gained',
    statMods: 'Modifiers added',
    deckTitle: 'Journey deck',
    close: 'Close',
    main: 'Main Deck',
    extra: 'Extra Deck',
    noMods: 'Not enhanced',
    startEnvTitle: 'Choose a starting sigil',
    startEnvHint: 'Each slot can be rolled again once. The sigil stays for the whole journey.',
    packTitle: (round: number, of: number) => `Choose a pack to open: ${round}/${of}`,
    packHint: (n: number, k: number) => `Choose 1 of ${k} packs and get ${n} random cards. Tap a pack to look inside.`,
    draftHint: 'New here? Take a pack marked “Easy”. From the second pack on, the game shows which ones fit your cards.',
    packEasy: 'Easy',
    packBest: 'Best fit',
    packBegun: (n: number) => `${n} begun`,
    formulaNew: 'New formula',
    packViewHint: (n: number) => `Opening this pack gives ${n} different random cards from the list below. Tap a card to read it.`,
    packCardsCount: (n: number) => `${n} cards`,
    packMonsters: 'Monsters',
    packSpellTrap: 'Spells & Traps',
    packModHint: 'Last pack: every card you get carries a random modifier!',
    packReroll: '🎲 Roll new packs',
    packCounts: (m: number, st: number) => `${m} monsters · ${st} Spells/Traps`,
    packOpen: 'Choose pack',
    packGot: (name: string) => `You got from the ${name} pack`,
    packNext: 'Continue',
    packDeck: (n: number) => `Deck: ${n} cards`,
    packSigil: (n: number) => `${n} own sigils`,
    packKind: { tribe: 'Tribe', deck: 'Meta deck' },
    packComboHint: (a: number, b: number, c: number) =>
      `Same-pack combos: ${a} packs = small gift · ${b} packs = big gift · ${c} packs = big gift, one tier up. A deck can have several combos.`,
    traitHint: (a: number, b: number) => `Families: ${a} different packs of one family = its sigil · ${b} packs = a stronger one. The same pack again does not count.`,
    traitTitle: 'Families of this pack',
    traitGift: (n: number) => `${n} different packs`,
    linkTitle: (n: number) => `Link card: choose 1 of ${n}`,
    draftSigils: 'Pack reward',
    awakenHint: (n: number) => `Open this pack ${n} times: you get all of its own sigils.`,
    comboStep: ['Small gift', 'Big gift', 'Big gift +1 tier'],
    comboNext: (n: number, label: string) => `${n} more → ${label}`,
    packGiftsTitle: 'Combo gifts of this pack',
    packGiftsHint: (a: number) => `Open this pack ${a} times or more to choose a gift: a sigil, boss cards or mods for the pack's cards.`,
    giftTitle: (i: number, n: number) => `Combo gift ${i}/${n}`,
    giftSub: (name: string, n: number, step: string) => `${name} ×${n} — ${step}`,
    giftHint: (k: number) => `Choose 1 of ${k} gifts. Tap a card to read it.`,
    giftKind: { sigil: 'Pack sigil', mech: 'Mechanic sigil', boss: 'Boss cards', mods: 'Card mods' } as Record<string, string>,
    giftBoss: (n: number) => `${n} boss ${n === 1 ? 'card joins' : 'cards join'} your deck`,
    giftMods: (n: number) => `${n} ${n === 1 ? 'card of your deck gets' : 'cards of your deck get'} a new mod`,
    startBonus: 'Pack reward: you also get this sigil',
    reroll: '⟳ Reroll',
    rerolled: 'Used',
    envPickTitle: 'Choose 1 sigil',
    specialKind: 'Mystic Foe',
    nemesisKind: 'Nemesis',
    coreRewardTitle: 'Spoils: 1 Legendary sigil',
    coreRewardHint: 'You may roll it again once before taking it.',
    fieldTitle: 'Strange Land',
    fieldHint: 'This field sigil is free, but it works for the enemy as well.',
    take: 'Take',
    decline: 'Leave it',
    trialTitle: 'Trial',
    trialText: 'A duelist blocks the road and challenges you. Win to choose 1 prize.',
    trialNote: 'As strong as an Elite; losing ends the journey.',
    trialFight: 'Accept the challenge',
    trialRewardTitle: 'Victory! Choose 1 prize',
    trialExodia: 'The 5 Exodia cards',
    trialGold: (n: number) => `${lpNum(n)} gold`,
    ransomTitle: 'Ransom',
    ransomText: (n: number) => `You lost, but Ransom saved you: ${lpNum(n)} gold gone, 1 LP left.`,
    ransomRetry: 'The final boss must still be beaten: fight again with 1 LP.',
    ransomGo: 'Continue',
    goldNote: (total: number, parts: string) => `+${lpNum(total)} gold${parts ? ` (${parts})` : ''}`,
    goldParts: { fight: 'duel', interest: 'interest', bounty: 'bounty', loot: 'loot' },
    skip: 'Skip',
    yourEnv: 'Your sigils',
    foeEnv: "Opponent's sigils",
    noEnv: 'No sigils yet.',
    envButton: 'Sigils',
    go: 'Go there',
    maxLpUp: (n: number) => `+${lpNum(n)} max LP`,
    envForSale: 'Sigil for sale',
    altarTitle: 'Altar',
    altarText: 'An old altar grants power to whoever pays its price.',
    altarLp: (n: number) => `Offer ${lpNum(n)} LP`,
    altarCards: (n: number) => `Offer ${n} cards, or 1 modified card`,
    altarPickCards: (n: number) => `Choose ${n} cards, or 1 modified card, to offer`,
    altarPickFrom: (tier: string) => `Choose 1 of 3 sigils, ${tier} or better`,
    altarChallenge: 'Challenge: duel a stronger Elite',
    altarChallengeNote: 'losing ends the journey',
    altarCurse: 'Accept the curse (both)',
    challengeTag: 'Challenge',
    roads: {
      fight: 'Win: pick 1 enhanced card.',
      elite: 'A stronger enemy. Win: pick 1 of 3 sigils.',
      boss: 'Boss of this act: win to go on.',
      special: 'Very strong. Win: 1 Legendary sigil.',
      nemesis: 'Beat you before and kept your card. As strong as an Elite.',
      shop: 'Buy cards, heal, remove weak cards.',
      event: 'Anything can happen, good or bad.',
      fusion_shop: 'Buy a Fusion or Ritual bundle.',
      treasure: 'An old chest: pick 1 relic that lasts the whole run.',
      game: 'A Shadow Game: win gold, or lose LP.',
      wonder: 'The wonder of this land. Three things to do there, and you may do one.',
    },
    roadRest: (n: number) => `Heal ${lpNum(n)} LP, or add 1 mod to a card.`,
    winPrize: { fight: 'pick 1 enhanced card.', elite: 'pick 1 of 3 sigils.', boss: 'on to the next act.', last: 'the journey is complete!', special: 'get 1 Legendary sigil.', nemesis: 'take your cards back or make peace, then pick 1 sigil.', trial: 'pick 1 prize.' },
  },
};

type Text = typeof TX.vi;

export const NODE_ICON: Record<NodeKind, string> = {
  fight: '⚔',
  elite: '💀',
  boss: '👑',
  rest: '🔥',
  shop: '💰',
  event: '❓',
  fusion_shop: '🌀',
  treasure: '🎁',
  game: '🎲',
  wonder: '🗿',
};

/** Map nodes holding a special enemy (MapNode.special). */
export const SPECIAL_ICON = '🔮';
const SPECIAL_COLOR = '#c77dff';
const NEMESIS_ICON = '😈';
const NEMESIS_COLOR = '#ff5a6e';
type NodeLook = { kind: NodeKind; special?: boolean; nemesis?: unknown };
const nodeIcon = (n: NodeLook) => (n.special ? SPECIAL_ICON : n.nemesis ? NEMESIS_ICON : NODE_ICON[n.kind]);
const nodeLabel = (t: Text, n: NodeLook) => (n.special ? t.specialKind : n.nemesis ? t.nemesisKind : t.kinds[n.kind]);
/** Picture of an enemy: special enemies reuse a character's. */
const enemyArt = (def: { id: string; art?: string }) => `goat://characters/${def.art ?? def.id}.png`;

export const TIER_COLOR: Record<Tier, string> = { C: '#b9c4cf', B: '#6fc3ff', A: '#d58cff', S: '#ffcf4a' };
const BUFF_TEXT = '#bfe6c8';
const DEBUFF_TEXT = '#ff9a9a';

/** Border of a choice tile: white with a glow when it is the card shown in the left column. */
const choiceBorder = (selected: boolean, tier: Tier): React.CSSProperties =>
  selected
    ? { border: '2px solid #ffffff', boxShadow: '0 0 10px 2px rgba(255, 216, 107, 0.9)', background: 'rgba(255, 216, 107, 0.12)' }
    : { border: `2px solid ${TIER_COLOR[tier]}` };

// ---------------------------------------------------------------- helpers

/** Catalog entry with the run card's stats, for CardDetailPanel. */
export function moddedEntry(data: JourneyData, idx: CatalogIndex, card: RunCard): CardEntry | null {
  const entry = idx.byId.get(card.base);
  if (!entry) return null;
  // no banlist in Journey: never show a limit badge
  const free = { ...entry, limit_strict: 3, limit_traditional: 3 };
  if (card.mods.length === 0) return free;
  const vi = cardView(data, card, 'vi');
  return {
    ...free,
    atk: vi.atk,
    def: vi.def,
    level: vi.level,
  };
}

/** Modifier lines of a run card, each with its name and tier. */
function modLines(data: JourneyData, card: RunCard, lang: Language): ModLine[] {
  return card.mods.map((m) => ({ name: modName(data, m, lang), text: modifyLine(data, m, lang), look: lookOf(data, card.base, m) }));
}

function cardName(idx: CatalogIndex, id: number, lang: Language): string {
  const e = idx.byId.get(id);
  return e ? (lang === 'vi' ? e.name_vi : e.name_en) : String(id);
}

/** The three prizes of the trial: the Exodia cards, gold, a sigil (shown once it is rolled). */
const TrialPrizes: React.FC<{
  data: JourneyData;
  lang: 'vi' | 'en';
  t: (typeof TX)['vi'];
  env?: EnvInst;
  onFocus: (c: RunCard) => void;
  onTake?: (prize: R.TrialPrize) => void;
}> = ({ data, lang, t, env, onFocus, onTake }) => {
  const trial = data.env.trial;
  const themed = useUi() !== 'classic';
  const box: React.CSSProperties = { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' };
  const take = (prize: R.TrialPrize, label: string) =>
    onTake && (
      <button className="btn-gold" data-journey={`trial-${prize}`} style={{ fontSize: 13, width: '100%' }} onClick={() => onTake(prize)}>
        {label}
      </button>
    );
  return (
    <ChoiceRow>
      <div className="stone-panel" style={{ ...box, padding: 8 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--gold-bright)' }}>{t.trialExodia}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'center' }}>
          {trial.cards.map((base) => (
            <RunCardTile key={base} data={data} card={{ base, mods: [] }} size={themed ? 46 : 36} onClick={() => onFocus({ base, mods: [] })} />
          ))}
        </div>
        {take('exodia', t.take)}
      </div>
      <div className="stone-panel" style={{ ...box, padding: 8, justifyContent: 'space-between' }}>
        <div style={{ fontSize: 20, fontWeight: 900, color: '#ffe08a', marginTop: themed ? 'auto' : 18, marginBottom: themed ? 'auto' : undefined, display: themed ? 'flex' : undefined, alignItems: 'center', gap: 8 }}>
          {themed ? <Icon name="coin" size={24} /> : '💰'} {t.trialGold(trial.gold)}
        </div>
        {take('gold', t.take)}
      </div>
      <div style={box}>
        {env ? (
          <div style={{ flex: 1, display: 'grid', width: '100%' }}>
            <EnvCard data={data} env={instView(data, env)} owner="player" lang={lang} />
          </div>
        ) : (
          <div className="stone-panel" style={{ flex: 1, width: '100%', padding: 8, fontSize: 12.5, fontWeight: 800, color: 'var(--gold-bright)', textAlign: 'center', ...(themed ? { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 17, minHeight: 84 } : null) }}>
            {themed ? <Icon name="sigil" size={24} /> : '✦'} {themed && (lang === 'vi' ? '1 ấn ký ' : '1 sigil, ')}
            {data.env.tiers[trial.env_tier][lang]}
          </div>
        )}
        {take('env', t.take)}
      </div>
    </ChoiceRow>
  );
};

/** A card picture with its copy count and, under it, the gems of its modifiers. */
export const RunCardTile: React.FC<{
  data: JourneyData;
  card: RunCard;
  size?: number;
  count?: number;
  selected?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
}> = ({ data, card, size = 64, count, selected, dimmed, onClick }) => {
  const buffed = card.mods.some((m) => !isDebuff(data, m));
  const cursed = hasDebuff(data, card);
  const tier = buffed ? cardView(data, card, 'en').tier : null;
  return (
    <div
      className={tier ? `journey-mod-glow journey-mod-glow-${tier}` : undefined}
      onClick={onClick}
      style={{
        position: 'relative',
        width: size,
        height: size,
        borderRadius: 5,
        overflow: 'hidden',
        cursor: onClick ? 'pointer' : 'default',
        border: `2px solid ${selected ? '#4ea5ff' : tier ? TIER_COLOR[tier] : cursed ? '#d04545' : '#4a3a24'}`,
        opacity: dimmed ? 0.35 : 1,
        flexShrink: 0,
        background: '#0c0907',
      }}
    >
      <img src={`goat://pics/${card.base}.jpg`} alt="" draggable={false} onError={missingPic} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      <Gems data={data} card={card} />
      {count !== undefined && count > 1 && (
        <div
          style={{
            position: 'absolute',
            right: 2,
            top: 2,
            fontSize: 12,
            fontWeight: 900,
            padding: '0 4px',
            borderRadius: 3,
            background: 'rgba(0,0,0,0.75)',
            color: '#ffe9b0',
          }}
        >
          x{count}
        </div>
      )}
    </div>
  );
};

/** Name + modifier effects under a card. */
const CardCaption: React.FC<{ data: JourneyData; idx: CatalogIndex; card: RunCard; lang: Language }> = ({ data, idx, card, lang }) => {
  return (
    <div style={{ minWidth: 0, flex: 1 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: '#ffe9b0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {cardName(idx, card.base, lang)}
      </div>
      <ModRows data={data} card={card} lang={lang} />
    </div>
  );
};

/** Short form for small tiles: name and tier of each mod. */
const ModNames: React.FC<{ data: JourneyData; idx: CatalogIndex; card: RunCard; lang: Language; room?: number }> = ({ data, idx, card, lang, room }) => (
  <div className="tm-names" style={{ width: '100%', minWidth: 0, textAlign: 'center' }}>
    {/* two lines for every name, so that the tiles of a row stay level */}
    <div className="nm" style={{ fontSize: 12, fontWeight: 800, color: '#ffe9b0', lineHeight: 1.15, minHeight: '2.3em', overflow: 'hidden', overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>
      {cardName(idx, card.base, lang)}
    </div>
    <ModChips data={data} card={card} lang={lang} room={room} />
  </div>
);

// ---------------------------------------------------------------- environment buffs

const envColor = (tier: number) => TIER_COLOR[TIERS[tier]];

/** One buff: name in its tier colour, tier word and effect worded for its owner. Harmful ones are marked. */
const EnvCard: React.FC<{
  data: JourneyData;
  env: { id: string; value: number; tier: number; count?: number; n?: number; cards?: number[] };
  owner: 'player' | 'enemy';
  lang: Language;
  children?: React.ReactNode;
}> = ({ data, env, owner, lang, children }) => {
  const harm = envDef(data, env.id).kind === 'harm';
  const { name, text } = envText(data, env, owner, lang);
  const themed = useUi() !== 'classic';
  if (themed) {
    return (
      <Sigil id={env.id} tier={TIERS[env.tier]} tierName={data.env.tiers[env.tier][lang]} name={name} count={env.count} text={text} harm={harm} harmName={`${lookName('XC', lang)} · ${data.env.tiers[env.tier][lang]}`}>
        {children}
      </Sigil>
    );
  }
  return (
    <div
      className="stone-panel"
      data-env={env.id}
      style={{ border: `2px solid ${envColor(env.tier)}`, padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
        <span style={{ fontSize: 12.5, fontWeight: 900, color: envColor(env.tier) }}>
          {harm ? '☠ ' : ''}
          {name}
          {env.count && env.count > 1 ? ` ×${env.count}` : ''}
        </span>
        <span style={{ fontSize: 12, color: '#c9b79a', whiteSpace: 'nowrap' }}>{data.env.tiers[env.tier][lang]}</span>
      </div>
      <div style={{ fontSize: 12, lineHeight: 1.35, color: harm ? DEBUFF_TEXT : '#e8dcc6' }}>{text}</div>
      {children}
    </div>
  );
};

/** One owned or offered buff, before any combining. */
/** Sigils an event gave or took before it opened a "choose one" screen (that screen replaces the event's result). */
/** `lead`: one label for the whole list, and the sigils side by side (a screen that also needs room for a choice). */
const EnvChanges: React.FC<{ screen: { envAdded?: EnvInst[]; envRemoved?: EnvInst[] }; data: JourneyData; lang: Language; t: (typeof TX)['vi']; lead?: string }> = ({ screen, data, lang, t, lead }) => {
  const rows = (
    [
      [t.envGained, screen.envAdded],
      [t.envLost, screen.envRemoved],
    ] as [string, EnvInst[] | undefined][]
  ).filter(([, list]) => list?.length);
  if (!rows.length) return null;
  return (
    <div data-journey="env-changes" className="jl-gifts">
      {lead && (
        <b>
          <Gem look="S" /> {lead}
        </b>
      )}
      {rows.map(([label, list]) => (
        <React.Fragment key={label}>
          {!lead && <b>{label}</b>}
          {list!.map((e, i) => (
            <EnvCard key={i} data={data} env={instView(data, e)} owner="player" lang={lang} />
          ))}
        </React.Fragment>
      ))}
    </div>
  );
};

/** A family of packs and how many different packs of it were opened, out of the next step. */
const TraitChip: React.FC<{ data: JourneyData; trait: PackTrait; count: number; gain?: boolean; lang: Language }> = ({ data, trait, count, gain, lang }) => {
  const steps = data.economy.start_packs.traits.steps;
  const step = R.traitStep(data, count);
  const next = steps[step + 1] ?? steps[steps.length - 1];
  const color = step >= 0 ? envColor(steps[step].tier) : gain ? '#9ee0ff' : '#d8c2a8';
  return (
    <span
      data-journey={`trait-${trait.id}`}
      style={{ fontSize: 12, fontWeight: 800, color, whiteSpace: 'nowrap', padding: '1px 6px', borderRadius: 9, border: `1px solid ${color}` }}
    >
      {trait.icon} {lang === 'vi' ? trait.name_vi : trait.name_en} {count}/{next.at}
      {step >= 0 ? ' ✓' : ''}
    </span>
  );
};

/** Top bar of the starting draft, one line: how the deck plays and what it lacks, then the combos, formulas and families
 * that are reached. What is only begun stands on the packs that would go on with it; the whole list opens with one tap.
 * `brief` (an opened pack is shown below): without that button. */
const PackProgress: React.FC<{ data: JourneyData; run: JourneyRun; brief?: boolean; lang: Language; t: (typeof TX)['vi'] }> = ({ data, run, brief, lang, t }) => {
  const [all, setAll] = useState(false);
  const steps = data.economy.start_packs.combo.steps;
  const traits = R.traitCounts(run, data);
  const allRows = [...R.packCounts(run)]
    .map(([id, n]) => ({ pack: data.packs.find((p) => p.id === id)!, n }))
    .filter((r) => r.pack)
    .sort((a, b) => b.n - a.n);
  const allFamilies = data.traits
    .map((x) => ({ x, n: traits.get(x.id) ?? 0 }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n);
  const rows = allRows.filter((r) => all || r.n >= steps[0].at);
  const families = allFamilies.filter((r) => all || R.traitStep(data, r.n) >= 0);
  const begun = brief ? 0 : allRows.filter((r) => r.n < steps[0].at).length + allFamilies.filter((r) => R.traitStep(data, r.n) < 0).length;
  const started = traits.size > 0;
  // under an opened pack a new formula has its own banner
  const formulas = brief ? [] : formulasDone(data, R.packCounts(run).keys());
  const frame: React.CSSProperties = { flexShrink: 0, padding: '5px 9px', borderRadius: 7, background: 'rgba(14, 10, 8, 0.92)' };
  return (
    <div data-journey="pack-progress" style={{ ...frame, border: '1px solid rgba(199, 152, 56, 0.35)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '4px 14px' }}>
      {started && <DeckStrip data={data} deck={run.deck} lang={lang} />}
      {rows.length + formulas.length + families.length + begun > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, justifyContent: 'center' }}>
          {formulas.map((f) => (
            <span key={f.id} className="dt-why" data-tone="gold" data-journey="formula">
              ✨ {formulaName(f, lang)}
            </span>
          ))}
          {rows.map((r) => {
            const step = R.comboStep(data, r.n);
            const next = steps[step + 1];
            const color = step >= 0 ? envColor(steps[step].tier) : '#d8c2a8';
            return (
              <span
                key={r.pack.id}
                data-journey={`pack-combo-${r.pack.id}`}
                data-tier={step >= 0 ? steps[step].tier : undefined}
                style={{ fontSize: 12, fontWeight: 800, color, whiteSpace: 'nowrap', padding: '2px 7px', borderRadius: 10, border: `1px solid ${color}` }}
              >
                {r.pack.icon} {lang === 'vi' ? r.pack.name_vi : r.pack.name_en} ×{r.n}
                {step >= 0 ? ` ✓ ${t.comboStep[step]}` : ''}
                {next && r.n >= steps[0].at ? <span style={{ fontWeight: 600, color: '#c9b79a' }}> ({t.comboNext(next.at - r.n, t.comboStep[step + 1])})</span> : null}
              </span>
            );
          })}
          {families.map(({ x, n }) => (
            <TraitChip key={x.id} data={data} trait={x} count={n} lang={lang} />
          ))}
          {begun > 0 && (
            <button className="dt-more" data-journey="pack-progress-all" aria-expanded={all} onClick={() => (audio.playSfx('click'), setAll(!all))}>
              {t.packBegun(begun)}
            </button>
          )}
        </div>
      )}
      {/* one line for a newcomer until the first pack is open; the rules of combos and families are in the pack itself */}
      {!started && <div style={{ fontSize: 12, color: '#e8dcc6', textAlign: 'center' }}>{t.draftHint}</div>}
    </div>
  );
};

const instView = (data: JourneyData, e: EnvInst, owner: 'player' | 'enemy' = 'player') => ({ ...e, value: envValue(data, envDef(data, e.id), e.tier, owner) });

/** A side's sigils, one card each: two of a kind are two sigils. */
const EnvList: React.FC<{ data: JourneyData; list: EnvInst[]; owner: 'player' | 'enemy'; lang: Language; title: string; empty: string }> = ({
  data,
  list,
  owner,
  lang,
  title,
  empty,
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, width: '100%' }}>
    <div style={{ fontSize: 12, fontWeight: 800, color: owner === 'player' ? '#7ee08a' : '#ff8a8a' }}>{title}</div>
    {list.length === 0 && <div style={{ fontSize: 12, color: '#c9b79a' }}>{empty}</div>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 6 }}>
      {list.map((e, i) => (
        <EnvCard key={`${e.id}-${i}`} data={data} env={instView(data, e, owner)} owner={owner} lang={lang} />
      ))}
    </div>
  </div>
);

/** Cards side by side, for "choose one" screens. */
const ChoiceRow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ display: 'flex', gap: 10, justifyContent: 'center', alignItems: 'stretch', width: '100%', maxWidth: 780 }}>{children}</div>
);

/** Wrapper colour of each start pack. */
const PACK_COLORS: Record<string, string> = {
  dragon: '#9a2e1c',
  warrior: '#8a6420',
  caster: '#56308a',
  fiend: '#6a1838',
  machine: '#3f5466',
  beast: '#6b4520',
  sea: '#1f5a8c',
  swarm: '#3f7224',
  fairy: '#9a8a44',
  zombie: '#3e5240',
  sky: '#2c76a4',
  earth: '#8a3e12',
  burn: '#b2401a',
  flip: '#4b3c6e',
  monarch: '#8c7420',
  chaos: '#3a3a52',
  equip: '#6e5a44',
  zoo: '#5e4a18',
  ninja: '#2a2a2a',
  skilldrain: '#6a2244',
  pacman: '#3a2a6a',
  goat: '#4c6a3a',
};

/** A booster wrapper drawn in CSS: foil crimps, the cover card's artwork and the theme icon. */
const PackArt: React.FC<{ pack: PackDef; cover: number; width?: number }> = ({ pack, cover, width = 112 }) => {
  const color = PACK_COLORS[pack.id] ?? '#5a4630';
  const crimp: React.CSSProperties = {
    position: 'absolute',
    left: 0,
    right: 0,
    height: '6%',
    background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.38) 0 3px, rgba(0,0,0,0.28) 3px 6px)',
  };
  return (
    <div
      style={{
        position: 'relative',
        width,
        aspectRatio: '2 / 3',
        flexShrink: 0,
        borderRadius: 6,
        overflow: 'hidden',
        background: `linear-gradient(160deg, ${color} 0%, ${color} 35%, #120d09 120%)`,
        border: '1px solid rgba(255, 225, 150, 0.6)',
        boxShadow: '0 6px 14px rgba(0, 0, 0, 0.85)',
      }}
    >
      <div style={{ ...crimp, top: 0 }} />
      <div style={{ ...crimp, bottom: 0 }} />
      {/* the artwork part of the cover card (the card picture is 421 x 614, its art box about 321 wide from x 50, y 110) */}
      <div
        style={{
          position: 'absolute',
          left: '9%',
          right: '9%',
          top: '11%',
          aspectRatio: '1 / 1',
          overflow: 'hidden',
          borderRadius: 4,
          border: '2px solid rgba(255, 225, 150, 0.75)',
          background: '#0c0907',
        }}
      >
        <img src={`goat://pics/${cover}.jpg`} alt="" draggable={false} onError={missingPic} style={{ position: 'absolute', width: '131.2%', left: '-15.6%', top: '-34.3%' }} />
      </div>
      {/* between the artwork and the bottom crimp; the name is always written beside the wrapper */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: '67%',
          bottom: '6%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          lineHeight: 1.05,
        }}
      >
        <div style={{ fontSize: Math.round(width * 0.24) }}>{pack.icon}</div>
      </div>
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.16) 45%, transparent 60%)' }} />
    </div>
  );
};

/** The screen's main button(s): stays at the bottom of a scrolling screen, so it is never pushed out of sight. */
const StickyBar: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      position: 'sticky',
      bottom: 0,
      zIndex: 2,
      alignSelf: 'stretch',
      display: 'flex',
      justifyContent: 'center',
      gap: 8,
      padding: '10px 0 8px',
      background: 'linear-gradient(180deg, rgba(16, 12, 9, 0) 0%, rgba(16, 12, 9, 0.94) 40%)',
    }}
  >
    {children}
  </div>
);

// ---------------------------------------------------------------- deck picker / mod offers

interface PickRequest {
  count: number;
  title: string;
  /** when the selection may be confirmed (default: exactly `count` cards) */
  ready?: (indices: number[]) => boolean;
  /** only these cards can be chosen (default: all) */
  only?: (card: RunCard) => boolean;
  onConfirm: (indices: number[]) => void;
}

const DeckGrid: React.FC<{
  data: JourneyData;
  idx: CatalogIndex;
  deck: RunCard[];
  t: Text;
  selected: number[];
  footer?: React.ReactNode;
  only?: (card: RunCard) => boolean;
  lang: Language;
  onTap: (group: { card: RunCard; indices: number[] }) => void;
}> = ({ data, idx, deck, t, selected, footer, only, lang, onTap }) => {
  const themed = useUi() !== 'classic';
  const groups = groupDeck(deck).filter((g) => !only || only(g.card));
  // few cards to choose from: large tiles with their modifiers named
  const big = themed && groups.length <= 18;
  const isExtra = (id: number) => {
    const e = idx.byId.get(id);
    return !!e && (e.type & 0x1) !== 0 && (e.type & 0x40) !== 0;
  };
  const section = (label: string, list: typeof groups) =>
    list.length > 0 && (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ fontSize: 12, color: '#d8c2a8', fontWeight: 700 }}>
          {label} ({list.reduce((a, g) => a + g.count, 0)})
        </div>
        <div className="tm-grid" data-big={big || undefined}>
          {list.map((g) => {
            const sel = g.indices.filter((i) => selected.includes(i)).length;
            return (
              <div key={variantKey(g.card)} className={sel > 0 ? 'cell on' : 'cell'}>
                <RunCardTile data={data} card={g.card} count={g.count} size={big ? 92 : themed ? 66 : 48} selected={sel > 0} onClick={() => onTap(g)} />
                {g.card.parcel && <i className="jl-parcelmark">📦</i>}
                {sel > 0 && <i className="tick">✓{sel > 1 ? sel : ''}</i>}
                {big && (
                  <span className="cap" onClick={() => onTap(g)}>
                    <b>{cardName(idx, g.card.base, lang)}</b>
                    <ModChips data={data} card={g.card} lang={lang} />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {section(t.main, groups.filter((g) => !isExtra(g.card.base)))}
      {section(t.extra, groups.filter((g) => isExtra(g.card.base)))}
      {footer}
    </div>
  );
};

/** `fill`: the dialog takes the full height and its body does not scroll (for a Split inside). */
/** `top`: the buttons sit in the title row, so a long list gets the height (`fill` does so too and always takes all of it). */
const Modal: React.FC<{ title: string; children: React.ReactNode; footer?: React.ReactNode; width?: number; fill?: boolean; top?: boolean }> = ({
  title,
  children,
  footer,
  width = 760,
  fill,
  top = fill,
}) => (
  <div className="modal-backdrop" style={{ zIndex: 60 }}>
    <div
      className={`stone-panel gold-frame u-modal ${fill ? 'fill' : ''}`}
      style={{
        width: `min(96%, ${width}px)`,
        ...(fill ? { height: '94%' } : { maxHeight: top ? '94%' : '92%' }),
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: fill ? '8px 10px' : '12px 14px',
      }}
    >
      {/* full-height dialogs keep their buttons in the title row: the body gets the height */}
      <div className="u-modal-head" style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, minWidth: 0 }}>
        <div className="gold-title" style={{ fontSize: 14, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {title}
        </div>
        {top && footer && <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>{footer}</div>}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: fill ? 'hidden' : 'auto', display: fill ? 'flex' : 'block' }}>{children}</div>
      {!top && footer && <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexShrink: 0 }}>{footer}</div>}
    </div>
  </div>
);

/** Fixed card column: the full card (stats after mods + modifier box) and, under it, the action for that card. */
const DetailPane: React.FC<{
  data: JourneyData;
  idx: CatalogIndex;
  card: RunCard | null;
  lang: Language;
  t: Text;
  /** the run's deck: shows what the card needs and which cards of it work together */
  deck?: readonly RunCard[];
  children?: React.ReactNode;
}> = ({ data, idx, card, lang, t, deck, children }) => {
  const entry = card ? moddedEntry(data, idx, card) : null;
  const modGlow = card && card.mods.some((m) => !isDebuff(data, m)) ? cardView(data, card, 'en').tier : null;
  return (
    <div style={{ width: 200, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 5, minHeight: 0 }}>
      <div style={{ flex: 1, minHeight: 0, display: 'grid' }}>
        {entry ? (
          <CardDetailPanel card={entry} hideRarity modGlowTier={modGlow} language={lang} allowForbidden compactVertical modLines={card ? modLines(data, card, lang) : undefined} />
        ) : (
          <div className="stone-panel tm-nocard">
            <Icon name="cards" size={46} />
            {t.tapCard}
          </div>
        )}
      </div>
      {card && deck && <CardTies data={data} card={card} deck={deck} nameOf={(id) => cardName(idx, id, lang)} lang={lang} />}
      {children && <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>{children}</div>}
    </div>
  );
};

/** Detail column on the left, scrolling content on the right. */
const Split: React.FC<{ pane: React.ReactNode; children: React.ReactNode }> = ({ pane, children }) => (
  <div style={{ display: 'flex', gap: 8, flex: 1, minHeight: 0, minWidth: 0, height: '100%' }}>
    {pane}
    <div style={{ flex: 1, minWidth: 0, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column', gap: 8 }}>{children}</div>
  </div>
);

/** "Add a mod": 3 deck cards side by side, each with one new mod; take one. */
const OfferModal: React.FC<{
  data: JourneyData;
  idx: CatalogIndex;
  lang: Language;
  t: Text;
  offers: ModOffer[];
  /** in a shop: what the offer costs, or null when it cannot be paid */
  price?: (o: ModOffer) => React.ReactNode | null;
  onTake: (i: number) => void;
  onInspect: (c: RunCard) => void;
  onClose: () => void;
}> = ({ data, idx, lang, t, offers, price, onTake, onInspect, onClose }) => (
  <Modal
    title={t.chooseOffer}
    fill
    footer={
      <button className="btn-stone" data-journey="offer-cancel" onClick={onClose}>
        {t.cancel}
      </button>
    }
  >
    {offers.length === 0 && <div style={{ color: '#ff9a9a', fontSize: 13 }}>{t.noOffers}</div>}
    <div className="tm-offers" data-n={offers.length}>
      {offers.map((o, i) => {
        const cost = price?.(o);
        const old = { ...o.result, mods: o.result.mods.slice(0, -1) };
        return (
          <article key={i} data-journey={`offer-${i}`} data-tier={o.tier}>
            <TierBand look={o.tier}>{lookName(o.tier, lang)}</TierBand>
            <header>
              <button className="pic" aria-label={cardName(idx, o.result.base, lang)} onClick={() => onInspect(o.result)}>
                <img src={`goat://pics/${o.result.base}.jpg`} alt="" draggable={false} onError={missingPic} />
                <i>
                  <Icon name="search" size={14} />
                </i>
                <Gems data={data} card={o.result} />
              </button>
              <div>
                <b>{cardName(idx, o.result.base, lang)}</b>
                {old.mods.length > 0 && (
                  <>
                    <small>{lang === 'vi' ? 'Đang có' : 'Already has'}</small>
                    <ModChips data={data} card={old} lang={lang} />
                  </>
                )}
              </div>
            </header>
            <ModRow data={data} base={o.result.base} m={o.mod} lang={lang} isNew />
            <button className="u-cta" data-journey="offer-take" disabled={cost === null} onClick={() => onTake(i)}>
              {t.choose}
              {cost ?? (price && <Gold n={R.modOfferPrice(data, o)} />)}
            </button>
          </article>
        );
      })}
    </div>
  </Modal>
);

// ---------------------------------------------------------------- map

/** The map's three acts (floors 1-8, 9-16, 17-end on a 24-floor map): background tint and name. */
const MAP_ACTS = [
  { tint: 'rgba(120, 150, 70, 0.16)', edge: 'rgba(150, 190, 90, 0.35)', label: 'rgba(170, 205, 110, 0.6)' },
  { tint: 'rgba(50, 120, 150, 0.16)', edge: 'rgba(90, 170, 210, 0.35)', label: 'rgba(120, 190, 230, 0.6)' },
  { tint: 'rgba(150, 40, 60, 0.2)', edge: 'rgba(220, 80, 100, 0.4)', label: 'rgba(235, 110, 120, 0.65)' },
];
const actRanges = (floors: number): [number, number][] => {
  const a = Math.round(floors / 3);
  const b = Math.round((floors * 2) / 3);
  return [
    [1, a],
    [a + 1, b],
    [b + 1, floors],
  ];
};

const MapBoard: React.FC<{
  run: JourneyRun;
  t: Text;
  onEnter: (id: string) => void;
  onPreview: (node: MapNode) => void;
  /** the land the player is in: its name and its scenery instead of the three acts */
  land?: { name: string; back: React.ReactNode };
  /** nodes the Blink Boots can reach */
  jumps?: MapNode[];
}> = ({ run, t, onEnter, onPreview, land, jumps = [] }) => {
  const hop = new Set(jumps.map((n) => n.id));
  const floors = run.map.length;
  const scrollRef = useRef<HTMLDivElement>(null);
  const pos = (n: MapNode) => {
    const count = run.map[n.floor - 1].length;
    return { x: ((n.floor - 0.5) / floors) * 100, y: ((n.index + 0.5) / count) * 100 };
  };
  const avail = new Set(R.availableNodes(run).map((n) => n.id));
  const visited = new Set(run.path);
  const here = run.at ? run.map.flat().find((n) => n.id === run.at) ?? null : null;
  // nodes still reachable from where the player stands; the others are dimmed
  const reach = new Set<string>();
  const queue = here ? [...here.next] : run.map[0].map((n) => n.id);
  while (queue.length) {
    const id = queue.pop()!;
    if (reach.has(id)) continue;
    reach.add(id);
    const n = run.map.flat().find((x) => x.id === id);
    if (n) queue.push(...n.next);
  }
  const links: { a: MapNode; b: MapNode; on: boolean; open: boolean }[] = [];
  for (const nodes of run.map)
    for (const n of nodes)
      for (const id of n.next) {
        const b = run.map[n.floor]?.find((x) => x.id === id);
        if (b) links.push({ a: n, b, on: visited.has(n.id) && visited.has(b.id), open: (n.id === run.at || reach.has(n.id)) && reach.has(b.id) });
      }
  const curve = (a: MapNode, b: MapNode) => {
    const p = pos(a);
    const q = pos(b);
    const mx = (p.x + q.x) / 2;
    return `M ${p.x} ${p.y} C ${mx} ${p.y}, ${mx} ${q.y}, ${q.x} ${q.y}`;
  };
  const boardWidth = Math.max(680, floors * 84);
  const floorNow = R.currentFloor(run);
  const acts = actRanges(floors);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const targetX = ((floorNow + 0.5) / floors) * boardWidth - el.clientWidth * 0.4;
    el.scrollTo({ left: Math.max(0, targetX), behavior: 'smooth' });
  }, [run.at, floors, boardWidth]);
  const RULER = 16;
  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0, margin: '6px 10px', borderRadius: 8, overflow: 'hidden', border: '1px solid rgba(140, 104, 40, 0.45)', background: '#120d08' }}>
      {land?.back}
      <div ref={scrollRef} style={{ position: 'absolute', inset: 0, overflowX: 'auto', overflowY: 'hidden' }}>
        <div
          style={{
            position: 'relative',
            width: boardWidth,
            minWidth: '100%',
            height: '100%',
            background: land
              ? undefined
              : 'radial-gradient(rgba(255, 235, 190, 0.035) 1px, transparent 1.2px) 0 0 / 16px 16px, linear-gradient(180deg, #1d160e 0%, #120d08 100%)',
          }}
        >
          {land && <div className="jl-classicland">{land.name}</div>}
          {/* the three acts */}
          {!land && acts.map(([lo, hi], i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: `${((lo - 1) / floors) * 100}%`,
                width: `${((hi - lo + 1) / floors) * 100}%`,
                background: `linear-gradient(180deg, ${MAP_ACTS[i].tint} 0%, transparent 55%, ${MAP_ACTS[i].tint} 100%)`,
                borderLeft: i ? `1px dashed ${MAP_ACTS[i].edge}` : undefined,
                pointerEvents: 'none',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 14,
                  textAlign: 'center',
                  fontFamily: 'var(--font-display)',
                  fontSize: 12,
                  letterSpacing: 2,
                  textTransform: 'uppercase',
                  color: MAP_ACTS[i].label,
                  textShadow: '0 1px 3px rgba(0, 0, 0, 0.9)',
                  whiteSpace: 'nowrap',
                }}
              >
                {t.mapActs[i]}
              </div>
            </div>
          ))}
          {/* floor ruler */}
          {run.map.map((_, i) => {
            const f = i + 1;
            const now = f === floorNow;
            return (
              <div
                key={f}
                style={{
                  position: 'absolute',
                  top: 2,
                  left: `calc(${((f - 0.5) / floors) * 100}% - 14px)`,
                  width: 28,
                  textAlign: 'center',
                  fontSize: now ? 11 : 9,
                  fontWeight: now ? 700 : 400,
                  color: now ? '#ffd86b' : f < floorNow ? 'rgba(201, 183, 154, 0.35)' : 'rgba(201, 183, 154, 0.6)',
                  pointerEvents: 'none',
                }}
              >
                {f}
              </div>
            );
          })}
          <div style={{ position: 'absolute', left: 0, right: 0, top: RULER, bottom: 30 }}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}>
              {links.map(({ a, b, on, open }, i) => {
                const next = run.at === a.id && avail.has(b.id);
                if (on || next) return null;
                return (
                  <path
                    key={i}
                    d={curve(a, b)}
                    fill="none"
                    stroke={open ? '#7a5f36' : '#3d2f1c'}
                    strokeWidth={open ? 1.6 : 1.1}
                    strokeDasharray="4 4"
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
              {/* the route walked so far: a glow under a bright line */}
              {links
                .filter((l) => l.on)
                .map(({ a, b }, i) => (
                  <g key={`on${i}`}>
                    <path d={curve(a, b)} fill="none" stroke="rgba(255, 200, 80, 0.25)" strokeWidth={8} vectorEffect="non-scaling-stroke" />
                    <path d={curve(a, b)} fill="none" stroke="#ffd86b" strokeWidth={2.6} vectorEffect="non-scaling-stroke" />
                  </g>
                ))}
              {/* where the player can go now: moving dashes */}
              {links
                .filter(({ a, b }) => run.at === a.id && avail.has(b.id))
                .map(({ a, b }, i) => (
                  <path
                    key={`next${i}`}
                    d={curve(a, b)}
                    fill="none"
                    stroke="#9ed6ff"
                    strokeWidth={2.6}
                    strokeDasharray="6 5"
                    vectorEffect="non-scaling-stroke"
                    style={{ animation: 'journeyDash 0.9s linear infinite' }}
                  />
                ))}
            </svg>
            {run.map.flat().map((n) => {
              const p = pos(n);
              const can = avail.has(n.id);
              const done = visited.has(n.id);
              const isHere = run.at === n.id;
              const boss = n.kind === 'boss';
              const missed = !done && !can && !reach.has(n.id);
              const size = boss ? 58 : 38;
              return (
                <button
                  key={n.id}
                  data-node={n.id}
                  disabled={!can && !n.foe && !hop.has(n.id)}
                  onClick={() => {
                    audio.playSfx('click');
                    // a duel node shows who waits there first
                    if (n.foe) onPreview(n);
                    else onEnter(n.id);
                  }}
                  title={nodeLabel(t, n)}
                  style={{
                    position: 'absolute',
                    left: `calc(${p.x}% - ${size / 2}px)`,
                    top: `calc(${p.y}% - ${size / 2}px)`,
                    width: size,
                    height: size,
                    borderRadius: '50%',
                    fontSize: boss ? 26 : 16,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: can || n.foe || hop.has(n.id) ? 'pointer' : 'default',
                    outline: hop.has(n.id) ? '3px solid #ffd86b' : undefined,
                    outlineOffset: 2,
                    border: `2px solid ${isHere ? '#ffffff' : done ? '#ffd86b' : n.special ? SPECIAL_COLOR : n.nemesis ? NEMESIS_COLOR : can ? '#9ed6ff' : boss ? '#b8433a' : '#5b4628'}`,
                    background: done
                      ? 'radial-gradient(circle, #6b4c14 0%, #2a1c07 100%)'
                      : can
                        ? 'radial-gradient(circle, #1f4a72 0%, #0b1a2a 100%)'
                        : boss
                          ? 'radial-gradient(circle, #4a1612 0%, #170605 100%)'
                          : 'radial-gradient(circle, #2b2118 0%, #120d08 100%)',
                    boxShadow: can
                      ? `0 0 14px ${n.special ? 'rgba(199, 125, 255, 0.95)' : n.nemesis ? 'rgba(255, 70, 95, 0.95)' : 'rgba(120, 200, 255, 0.85)'}`
                      : isHere
                        ? '0 0 12px rgba(255,255,255,0.6)'
                        : boss && !done
                          ? '0 0 18px rgba(255, 70, 50, 0.6)'
                          : (n.special || n.nemesis) && !done && !missed
                            ? `0 0 10px ${n.nemesis ? 'rgba(255, 70, 95, 0.8)' : 'rgba(199, 125, 255, 0.7)'}`
                            : undefined,
                    opacity: missed ? 0.28 : !can && !done && !isHere ? 0.72 : 1,
                    filter: missed ? 'grayscale(0.85)' : undefined,
                    animation: can ? 'journeyPulse 1.4s ease-in-out infinite' : undefined,
                    padding: 0,
                    color: '#ffe9b0',
                  }}
                >
                  {n.nemesis && n.foe && !done ? <Portrait id={n.foe.enemyId} className="jl-foeface" /> : n.kind === 'wonder' ? <WonderFace run={run} className="jl-foeface" /> : nodeIcon(n)}
                </button>
              );
            })}
            {/* the player's marker */}
            {here && (
              <div
                style={{
                  position: 'absolute',
                  left: `calc(${pos(here).x}% - 9px)`,
                  top: `calc(${pos(here).y}% - 42px)`,
                  fontSize: 18,
                  pointerEvents: 'none',
                  filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.8))',
                  animation: 'journeyBob 1.6s ease-in-out infinite',
                }}
              >
                🚩
              </div>
            )}
          </div>
        </div>
      </div>
      {/* old-map vignette over the scrolling board */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          boxShadow: 'inset 0 0 40px 12px rgba(0, 0, 0, 0.75)',
          borderRadius: 8,
        }}
      />
    </div>
  );
};

// ---------------------------------------------------------------- main view

interface Props {
  profile: ProfileData;
  data: JourneyData;
  idx: CatalogIndex;
  characters: CharacterDef[];
  duelBusy: boolean;
  onCommit: (run: JourneyRun | null) => void;
  /** progress between runs changed (perks, souls, scenes read) */
  onMeta: (meta: JourneyMeta) => void;
  onStartDuel: () => void;
  /** `atTable`: the endgame of a shadow game, whose tries belong to the run */
  onPuzzle: (id: string, atTable?: boolean) => Promise<PuzzleOutcome>;
  /** sends a deck against a face of the boss of the week (journey/raid.ts) */
  onRaid: (face: number, deck: string) => Promise<RaidGain | null>;
}

export const JourneyView: React.FC<Props> = ({ profile, data: plain, idx, characters, duelBusy, onCommit, onMeta, onStartDuel, onPuzzle, onRaid }) => {
  const lang = profile.settings.language;
  const t = TX[lang];
  const themed = useUi() !== 'classic';
  const loaded = R.loadRun(profile.journey?.run);
  const run = useMemo(() => (loaded ? R.sanitizeRun(loaded, plain) : null), [loaded, plain]);
  // the numbers this run plays with: chapter, darkness, soul, perks and relics change them
  const data = useMemo(() => (run ? runData(plain, run) : plain), [run, plain]);
  const records = profile.journey?.records ?? R.emptyRecords();
  const meta = useMemo(() => ({ ...emptyMeta(), ...(profile.journey?.meta ?? {}) }), [profile.journey?.meta]);
  const [showBag, setShowBag] = useState(false);
  /** entry the handbook opens with */
  const [hand, setHand] = useState<string | null>(null);
  const [showTale, setShowTale] = useState(false);
  const [focus, setFocus] = useState<RunCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDeck, setShowDeck] = useState(false);
  const [testing, setTesting] = useState(false);
  const [pick, setPick] = useState<PickRequest | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [offerReq, setOfferReq] = useState<{ offers: ModOffer[]; priced: boolean; onTake: (i: number) => void } | null>(null);
  /** reward / shop card shown in the left column */
  const [sel, setSel] = useState(0);
  /** card shown in the left column of the deck and picker dialogs */
  const [deckFocus, setDeckFocus] = useState<RunCard | null>(null);
  const [preview, setPreview] = useState<MapNode | null>(null);
  const [showEnv, setShowEnv] = useState(false);
  /** card shown in the left column of the starting-pack screen */
  const [packCard, setPackCard] = useState<RunCard | null>(null);
  // start packs: the pack whose card list is open
  const [packInspect, setPackInspect] = useState<number | null>(null);

  const act = (fn: () => JourneyRun | null, sfx: Parameters<typeof audio.playSfx>[0] = 'confirm') => {
    try {
      const next = fn();
      audio.playSfx(sfx);
      setError(null);
      onCommit(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const giveUp = async () => {
    if (await ask({ title: `${t.giveUp}?`, text: t.giveUpConfirm, yes: t.giveUp, danger: true })) act(() => null, 'click');
  };

  const openPicker = (req: PickRequest) => {
    setPicked([]);
    setDeckFocus(null);
    setPick(req);
  };

  const openOffers = (offers: ModOffer[], priced: boolean, take: (i: number) => JourneyRun) =>
    setOfferReq({
      offers,
      priced,
      onTake: (i) => {
        setOfferReq(null);
        act(() => take(i));
      },
    });

  // a new screen starts without a tapped card
  const screenKey = run
    ? `${run.path.length}:${run.screen.type}` + (run.screen.type === 'start_pack' ? `:${run.screen.round}:${run.screen.opened ? 1 : 0}` : '') +
      (run.screen.type === 'start_gift' ? `:${run.screen.index}` : '')
    : '';
  useEffect(() => {
    setFocus(null);
    setSel(0);
    setPreview(null);
    setPackInspect(null);
    // the cards of a just opened pack: show the first one
    setPackCard(run?.screen.type === 'start_pack' ? run.screen.opened?.[0] ?? null : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenKey]);

  const focusEntry = useMemo(() => (focus ? moddedEntry(data, idx, focus) : null), [focus, data, idx]);
  const focusModGlow = focus && focus.mods.some((m) => !isDebuff(data, m)) ? cardView(data, focus, 'en').tier : null;

  // ---------------- no run: the hub
  if (!run) {
    return (
      <JourneyHub
        data={plain}
        meta={meta}
        records={records}
        characters={characters}
        playerName={profile.name}
        lang={lang}
        themed={themed}
        busy={duelBusy}
        onMeta={onMeta}
        onPuzzle={onPuzzle}
        onRaid={onRaid}
        onStart={(r) =>
          act(
            () =>
              R.newRun(
                plain,
                r.seed ?? newSeed(),
                undefined,
                r.rules ? { rules: r.rules, scenes: r.scenes, hall: r.hall, shadow: r.rival ? { deck: r.rival.deck, env: r.rival.env } : meta.lastWin ? { deck: meta.lastWin.deck, env: meta.lastWin.env } : undefined, nemesis: meta.nemesis, boon: meta.boon, solved: Object.keys(meta.puzzles ?? {}).filter((p) => meta.puzzles![p].won) } : {},
              ),
            'pack_open',
          )
        }
      />
    );
  }

  const s = run.screen;
  const floor = R.currentFloor(run);
  const heal = data.economy.shop.heal;
  const canPay = (price: number) => R.lpPrice(run, data, price) !== null;
  /** what a purchase takes: gold, and LP for the gold that is missing (Blood Pact, Marik) */
  const cost = (price: number) => {
    const lp = R.lpPrice(run, data, price);
    return lp ? (
      <span className="ur-cost">
        {run.gold > 0 && <Gold n={run.gold} />} {lpNum(lp)} LP
      </span>
    ) : (
      <Gold n={price} />
    );
  };
  const stage = R.currentStage(run);
  const landHere = stage ? { name: `${regionDef(stage.region).icon} ${tr(regionDef(stage.region).name, lang)}`, back: <LandBackdrop run={run} /> } : undefined;
  const lands = !!run.rules;
  // where gold is spent: a door to the sigils that can be broken for more of it
  const breakDoor = run.env.some((_, i) => !R.breakBlocked(run, data, i)) && (
    <button
      className="u-btn"
      data-journey="shop-break"
      onClick={() => {
        audio.playSfx('click');
        setShowEnv(true);
      }}
    >
      <Icon name="break" size={16} /> {lang === 'vi' ? 'Phá ấn ký lấy vàng' : 'Break sigils for gold'}
    </button>
  );
  const ui = { run, data, lang, themed, act };
  // the handbook: a dot in the first journeys while the present screen has an entry the player never read
  const handNow = handFor(run);
  const handNew = records.runs < 3 && !meta.hand?.includes(handNow);
  const openHand = () => {
    audio.playSfx('card_flip');
    setHand(handNow);
    if (!meta.hand?.includes(handNow)) onMeta({ ...meta, hand: [...(meta.hand ?? []), handNow] });
  };
  const readScene = (id: string) => onMeta({ ...meta, story: [...new Set([...meta.story, id])] });

  // ---------------- screens
  let body: React.ReactNode = null;
  let packModal: React.ReactNode = null;
  /** the way out of a themed room */
  const leave = (label = t.leave, main = false) => (
    <button className={main ? 'u-cta' : 'u-btn'} data-journey="leave" onClick={() => act(() => R.leaveNode(run), 'click')}>
      {label} <Icon name="next" size={16} />
    </button>
  );
  /** a sigil offered in a themed room, with its buttons under it */
  const sigilChoice = (key: React.Key, env: EnvInst, buttons: React.ReactNode) => (
    <div key={key} className="ur-pick">
      <EnvCard key={`${env.id}${env.tier}`} data={data} env={instView(data, env)} owner="player" lang={lang} />
      {buttons}
    </div>
  );
  // rest sites of the lands: two more things to do, and what was done already
  const did = lang === 'vi' ? 'Đã làm rồi' : 'Already done';
  // with full LP nothing may be left that is worth doing: nobody has to burn a card to go on
  const restLeave = s.type === 'rest' && (!!s.done?.length || run.lp >= run.maxLp);
  const restMore: Option[] =
    s.type === 'rest' && lands
      ? [
          {
            key: 'rest-forge',
            icon: 'swap',
            title: lang === 'vi' ? 'Rèn: chuyển modify' : 'Forge: move modifiers',
            note: lang === 'vi' ? 'Phá một lá, dồn mọi modify của nó sang lá khác' : 'Destroy a card, its modifiers go to another one',
            disabled: !run.deck.some((c) => c.mods.length > 0),
            why: s.done?.includes('forge') ? did : undefined,
            onClick: () =>
              openPicker({
                count: 1,
                title: lang === 'vi' ? 'Phá lá nào? Modify của nó sẽ chuyển đi' : 'Which card is destroyed? Its modifiers move on',
                only: (c) => c.mods.length > 0,
                onConfirm: ([from]) =>
                  openPicker({
                    count: 1,
                    title: lang === 'vi' ? `Chuyển modify của ${cardName(idx, run.deck[from].base, lang)} sang lá nào?` : `Where do the modifiers of ${cardName(idx, run.deck[from].base, lang)} go?`,
                    only: (c) => R.forgePreview(run, data, from, run.deck.indexOf(c)) !== null,
                    onConfirm: ([to]) => act(() => R.restForge(run, data, from, to), 'rank_up'),
                  }),
              }),
          },
          {
            key: 'rest-remove',
            icon: 'fire',
            title: lang === 'vi' ? 'Đốt 1 lá' : 'Burn 1 card',
            note: lang === 'vi' ? 'Bỏ hẳn một lá yếu khỏi bộ bài' : 'A weak card leaves the deck for good',
            why: s.done?.includes('remove') ? did : undefined,
            onClick: () => openPicker({ count: 1, title: lang === 'vi' ? 'Đốt lá nào?' : 'Which card burns?', onConfirm: ([i]) => act(() => R.restRemove(run, data, i), 'card_flip') }),
          },
        ]
      : [];
  // rewards of the lands: other cards, or none
  const rolls = s.type === 'reward' && s.source !== 'event' && lands ? knobsOf(data).rewardRerolls - (s.rolled ?? 0) : 0;
  const skipGold = knobsOf(data).skipGold;
  const rewardTools =
    s.type === 'reward' && lands ? (
      <>
        {rolls > 0 && (
          <RollBtn dj="reward-reroll" label={lang === 'vi' ? 'Đổi lá khác' : 'Other cards'} left={rolls} onClick={() => act(() => R.rewardReroll(run, data), 'card_flip')} />
        )}
        <button className={themed ? 'u-btn' : 'btn-stone'} data-journey="reward-skip" onClick={() => act(() => R.skipReward(run, data), 'click')}>
          {skipGold ? (lang === 'vi' ? `Bỏ qua, nhận ${skipGold} vàng` : `Skip for ${skipGold} gold`) : lang === 'vi' ? 'Không lấy lá nào' : 'Take none'}
        </button>
      </>
    ) : undefined;
  // the first screen after a won duel: what the beaten enemy says
  const beaten = run.stats.beaten?.at(-1);
  const bye = lands && run.lastGold && beaten && (s.type === 'reward' || s.type === 'env_pick' || s.type === 'core_reward' || (s.type === 'relic_pick' && s.source === 'boss')) ? tr(byeOf(beaten), lang) : '';
  const pactNote = s.type !== 'map' && s.type !== 'duel' ? contractNote(run, lang) : null;
  // gold of the duel just won, by source, while its reward screen is open
  const lg = run.lastGold;
  const goldLine =
    lg && lg.fight + lg.interest + lg.bounty + lg.loot > 0 && s.type !== 'map' && s.type !== 'over'
      ? t.goldNote(
          lg.fight + lg.interest + lg.bounty + lg.loot,
          lg.interest + lg.bounty + lg.loot > 0
            ? (['fight', 'interest', 'bounty', 'loot'] as const)
                .filter((k) => lg[k] > 0)
                .map((k) => `${t.goldParts[k]} +${lpNum(lg[k])}`)
                .join(' · ')
            : '',
        )
      : null;

  if (s.type === 'crossroads') body = <Crossroads {...ui} />;
  else if (s.type === 'relic_pick') body = <RelicPick {...ui} />;
  else if (s.type === 'friend_pick') body = <FriendPick {...ui} />;
  else if (s.type === 'game') body = s.game.kind === 'endgame' ? <EndgameTable {...ui} busy={duelBusy} onPlay={(id) => onPuzzle(id, true)} /> : <ShadowGame {...ui} />;
  else if (s.type === 'second_chance') body = <SecondChance {...ui} />;
  else if (s.type === 'revenge') body = <Revenge {...ui} />;
  else if (s.type === 'camp') body = <Campfire {...ui} sigils={<div className="jl-campenv">{s.result?.env.map((e, i) => <EnvCard key={i} data={data} env={instView(data, e)} owner="player" lang={lang} />)}</div>} />;
  else if (s.type === 'parcel') body = <Parcel key={s.at} {...ui} sigils={<div className="jl-campenv">{s.result?.env.map((e, i) => <EnvCard key={i} data={data} env={instView(data, e)} owner="player" lang={lang} />)}</div>} />;
  else if (s.type === 'wonder') body = <Wonder {...ui} pick={openPicker} sigils={<div className="jl-campenv">{s.result?.env.map((e, i) => <EnvCard key={i} data={data} env={instView(data, e)} owner="player" lang={lang} />)}</div>} />;
  else if (s.type === 'hatch')
    body = (
      <Hatch
        {...ui}
        detail={
          <ModRows data={data} card={s.card} lang={lang} />
        }
      />
    );
  else if (s.type === 'blessing') body = <Blessing {...ui} sigil={<EnvCard data={data} env={instView(data, s.env)} owner="player" lang={lang} />} />;
  else if (s.type === 'story') {
    const scene = sceneDef(s.scene);
    const done = () => {
      readScene(s.scene);
      act(() => R.storyNext(run), 'click');
    };
    body = scene ? <StoryScene key={scene.id} scene={scene} data={data} characters={characters} playerName={profile.name} lang={lang} themed={themed} onDone={done} /> : <button className="btn-gold" onClick={done}>→</button>;
  } else if (s.type === 'start_pack') {
    const sp = data.economy.start_packs;
    const packName = (p: PackDef) => (lang === 'vi' ? p.name_vi : p.name_en);
    const envName = (id: string) => {
      const d = data.envDefs.get(id);
      return d ? (lang === 'vi' ? d.name_vi : d.name_en) : id;
    };
    const traitNow = R.traitCounts(run, data);
    const isMonster = (id: number) => ((idx.byId.get(id)?.type ?? 0) & 0x1) !== 0;
    const packs = s.offers.map((id) => data.packs.find((p) => p.id === id)!).filter(Boolean);
    const opened = s.opened;
    const openedPack = s.openedIndex !== undefined ? packs[s.openedIndex] : undefined;
    const openPack = (i: number) => {
      audio.playSfx('card_flip');
      act(() => R.packOpen(run, data, i));
    };
    if (opened) {
      // the cards of the opened pack, face up
      const link = s.link && s.link.options.length > 1 ? s.link : null;
      const fresh = run.packPicks ? formulasWith(data, run.packPicks.slice(0, -1), run.packPicks[run.packPicks.length - 1]) : [];
      const packTile = (c: RunCard, id: string, on: boolean, onClick: () => void, chosen = false, why?: React.ReactNode) => {
        const buffed = c.mods.some((m) => !isDebuff(data, m));
        const tier = buffed ? cardView(data, c, 'en').tier : null;
        return (
          <div key={id} className="ot" style={{ width: link ? 60 : 96, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div
              data-journey={id}
              className={tier ? `journey-mod-glow journey-mod-glow-${tier}` : undefined}
              onClick={onClick}
              style={{
                position: 'relative',
                aspectRatio: '421 / 614',
                borderRadius: 6,
                overflow: 'hidden',
                cursor: 'pointer',
                background: '#0c0907',
                border: `2px solid ${on ? '#ffffff' : tier ? TIER_COLOR[tier] : '#6f501a'}`,
                boxShadow: on ? '0 0 10px 2px rgba(255, 216, 107, 0.9)' : '0 4px 12px rgba(0,0,0,0.78)',
                opacity: id.startsWith('pack-link') && !chosen ? 0.6 : 1,
              }}
            >
              <img src={`goat://pics/${c.base}.jpg`} alt="" draggable={false} onError={missingPic} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              <Gems data={data} card={c} />
              {chosen && (
                <div style={{ position: 'absolute', right: 3, top: 3, padding: '0 5px', borderRadius: 8, background: '#1d6b3a', color: '#fff', fontSize: 12, fontWeight: 900 }}>✓</div>
              )}
            </div>
            <ModNames data={data} idx={idx} card={c} lang={lang} />
            {why}
          </div>
        );
      };
      const newFormula = fresh.length > 0 && (
        <div className="dt-new" data-journey="formula-new">
          {fresh.slice(0, 1).map((f) => (
            <React.Fragment key={f.id}>
              <b>
                ✨ {t.formulaNew}: {formulaName(f, lang)}
              </b>
              <span>{lang === 'vi' ? f.how_vi : f.how_en}</span>
            </React.Fragment>
          ))}
        </div>
      );
      const cards = (link ? opened.slice(0, -1) : opened).map((c, i) => packTile(c, `pack-card-${i}`, packCard === c, () => setPackCard(c)));
      const links = link?.options.map((c, i) =>
        packTile(
          c,
          `pack-link-${i}`,
          link.pick === i,
          () => {
            if (link.pick !== i) act(() => R.packLink(run, data, i), 'click');
            setPackCard(c);
          },
          link.pick === i,
          <WhyTag data={data} why={link.why?.[i]} noFormula lang={lang} />,
        ),
      );
      body = themed ? (
        <section className="ur-opened">
          <DetailPane data={data} idx={idx} card={packCard} lang={lang} t={t} deck={run.deck} />
          <div className="main">
            <div className="ur-bar">
              <h1>{t.packGot(openedPack ? packName(openedPack) : '')}</h1>
              <span className="hint">{!s.link && t.packDeck(run.deck.length)}</span>
              <button className="u-cta" data-journey="pack-next" onClick={() => act(() => R.packNext(run, data))}>
                {t.packNext} <Icon name="next" size={16} />
              </button>
            </div>
            <PackProgress data={data} run={run} brief lang={lang} t={t} />
            {newFormula}
            <div className="ur-cards" key={screenKey} data-link={link ? 1 : undefined}>
              {cards}
              {link && (
                <div className="ur-link" data-journey="pack-link">
                  <b>{t.linkTitle(link.options.length)}</b>
                  <div>{links}</div>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : (
        <Split pane={<DetailPane data={data} idx={idx} card={packCard} lang={lang} t={t} deck={run.deck} />}>
          <div className="gold-title" style={{ fontSize: 15, textAlign: 'center' }}>
            {openedPack ? `${openedPack.icon} ` : ''}
            {t.packGot(openedPack ? packName(openedPack) : '')}
          </div>
          <PackProgress data={data} run={run} brief lang={lang} t={t} />
          {newFormula}
          {!s.link && <div style={{ fontSize: 12, color: '#d8c2a8', textAlign: 'center' }}>{t.packDeck(run.deck.length)}</div>}
          <div style={{ flex: 1, display: 'flex', gap: link ? 6 : 8, justifyContent: 'center', alignItems: 'center', flexWrap: link ? 'nowrap' : 'wrap', padding: '4px 0' }}>
            {/* 4 cards of the pack and, beside them, the link card options (the chosen one is the 5th card) */}
            {cards}
            {link && (
              <div data-journey="pack-link" style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '5px 6px', borderRadius: 8, border: '1px solid rgba(158, 224, 255, 0.55)', background: 'rgba(20, 40, 56, 0.35)' }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#9ee0ff', textAlign: 'center' }}>{t.linkTitle(link.options.length)}</div>
                <div style={{ display: 'flex', gap: 7, justifyContent: 'center' }}>
                  {links}
                </div>
              </div>
            )}
          </div>
          <StickyBar>
            <button className="btn-gold" data-journey="pack-next" style={{ fontSize: 13, minWidth: 160 }} onClick={() => act(() => R.packNext(run, data))}>
              {t.packNext}
            </button>
          </StickyBar>
        </Split>
      );
    } else {
      const fits = packFits(data, packs, run.deck);
      const openedIds = [...R.packCounts(run).keys()];
      /** What a pack brings, in two lines: how it plays (or how well it fits), and the formula it would complete. */
      const packTies = (p: PackDef, i: number) => {
        const f = formulasWith(data, openedIds, p.id)[0];
        const st = STYLE_TEXT[p.style];
        return (
          <>
            <span className="dt-style">
              {st.icon} {lang === 'vi' ? st.name[0] : st.name[1]}
            </span>
            {run.deck.length > 0 && <FitBar {...fits[i]} lang={lang} />}
            {f && <WhyTag data={data} why={{ k: 'formula', id: f.id }} lang={lang} />}
          </>
        );
      };
      const ribbon = (i: number) => (fits[i].best || (packs[i].easy && !run.deck.length)) && <span className="dt-ribbon">{run.deck.length ? t.packBest : t.packEasy}</span>;
      const cover = (p: PackDef) =>
        p.cards.filter(isMonster).sort((a, b) => (idx.byId.get(b)?.atk ?? 0) - (idx.byId.get(a)?.atk ?? 0))[0] ?? p.cards[0];
      body = themed ? (
        <PackDraft
          title={t.packTitle(s.round, sp.rounds)}
          progress={<PackProgress data={data} run={run} lang={lang} t={t} />}
          tools={
            <>
              {s.round === 1 && (
                <>
                  <span className="hint">{t.packHint(sp.cards, packs.length)}</span>
                  <RollBtn
                    dj="pack-reroll"
                    label={t.packReroll.replace('🎲 ', '')}
                    onClick={() => {
                      setPackInspect(null);
                      setPackCard(null);
                      act(() => R.packReroll(run, data), 'card_flip');
                    }}
                  />
                </>
              )}
              {s.round >= sp.mod_round && <span className="hint good">{t.packModHint}</span>}
            </>
          }
          packs={packs.map((p, i) => {
            const n = R.packCounts(run).get(p.id) ?? 0;
            return {
              id: p.id,
              name: packName(p),
              ribbon: ribbon(i),
              ties: packTies(p, i),
              chips: data.traits
                .filter((x) => p.traits.includes(x.id))
                .map((x) => <TraitChip key={x.id} data={data} trait={x} count={(traitNow.get(x.id) ?? 0) + (n > 0 ? 0 : 1)} gain={n === 0} lang={lang} />),
              art: <PackArt pack={p} cover={cover(p)} width={92} />,
              opened: n,
            };
          })}
          open={t.packOpen}
          seeInside={lang === 'vi' ? 'Xem các lá trong pack' : 'See the cards inside'}
          onOpen={openPack}
          onInspect={(i) => {
            audio.playSfx('click');
            setPackCard(null);
            setPackInspect(i);
          }}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minHeight: 0, overflowY: 'auto', padding: '2px 4px' }}>
          <div className="gold-title" style={{ fontSize: 15, textAlign: 'center' }}>
            {t.packTitle(s.round, sp.rounds)}
          </div>
          <PackProgress data={data} run={run} lang={lang} t={t} />
          {s.round === 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn-stone"
                data-journey="pack-reroll"
                style={{ fontSize: 12, padding: '3px 12px' }}
                onClick={() => {
                  setPackInspect(null);
                  setPackCard(null);
                  act(() => R.packReroll(run, data), 'click');
                }}
              >
                {t.packReroll}
              </button>
              <span style={{ fontSize: 12, color: '#c9b79a', maxWidth: 420 }}>{t.packHint(sp.cards, packs.length)}</span>
            </div>
          )}
          {s.round >= sp.mod_round && <div style={{ fontSize: 12, fontWeight: 800, color: BUFF_TEXT, textAlign: 'center' }}><Gem look="S" /> {t.packModHint}</div>}
          <div style={{ display: 'flex', gap: 7, justifyContent: 'center', alignItems: 'stretch', flex: 1, minHeight: 190, padding: '4px 0' }}>
            {packs.map((p, i) => {
              const opened = R.packCounts(run).get(p.id) ?? 0;
              return (
                <div
                  key={p.id}
                  data-journey={`pack-${i}`}
                  className="stone-panel gold-frame"
                  style={{
                    position: 'relative',
                    flex: '1 1 0',
                    maxWidth: 180,
                    minWidth: 0,
                    minHeight: 0,
                    padding: 6,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    background: 'linear-gradient(165deg, rgba(42, 31, 20, 0.96), rgba(14, 10, 8, 0.98))',
                  }}
                >
                  {ribbon(i)}
                  {/* this part scrolls when it is too long: the button under it is always there */}
                  <div className="jp-body">
                  <div
                    data-journey={`pack-view-${i}`}
                    onClick={() => {
                      audio.playSfx('click');
                      setPackCard(null);
                      setPackInspect(i);
                    }}
                    style={{
                      position: 'relative',
                      display: 'flex',
                      justifyContent: 'center',
                      padding: '4px 6px',
                      borderRadius: 7,
                      background: 'radial-gradient(circle at 50% 45%, rgba(245, 209, 108, 0.20), rgba(10, 8, 6, 0.90) 76%)',
                      border: '1px solid rgba(199, 152, 56, 0.35)',
                      cursor: 'pointer',
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        top: 6,
                        right: 6,
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        background: 'rgba(14, 11, 8, 0.85)',
                        border: '1px solid var(--gold-mid)',
                        color: '#9ee0ff',
                        fontSize: 12,
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 2,
                      }}
                    >
                      ⓘ
                    </span>
                    <div className="jp-art">
                      <PackArt pack={p} cover={cover(p)} width={66} />
                    </div>
                    {opened > 0 && (
                      <span
                        style={{
                          position: 'absolute',
                          top: 6,
                          left: 6,
                          padding: '1px 6px',
                          borderRadius: 9,
                          background: 'rgba(14, 11, 8, 0.88)',
                          border: '1px solid #59d68a',
                          color: '#59d68a',
                          fontSize: 12,
                          fontWeight: 900,
                          zIndex: 2,
                        }}
                      >
                        ×{opened}
                      </span>
                    )}
                  </div>
                  <div style={{ textAlign: 'center', cursor: 'pointer' }} onClick={() => setPackInspect(i)}>
                    <div style={{ fontSize: 12.5, fontWeight: 900, color: 'var(--gold-bright)' }}>{packName(p)}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>{packTies(p, i)}</div>
                    {/* the count each family would have with this pack */}
                    <div className="dt-chips" style={{ marginTop: 4 }}>
                      {data.traits
                        .filter((x) => p.traits.includes(x.id))
                        .map((x) => (
                          <TraitChip key={x.id} data={data} trait={x} count={(traitNow.get(x.id) ?? 0) + (opened > 0 ? 0 : 1)} gain={opened === 0} lang={lang} />
                        ))}
                    </div>
                  </div>
                  </div>
                  <button className="btn-gold" data-journey={`pack-open-${i}`} style={{ fontSize: 13, marginTop: 'auto', flexShrink: 0 }} onClick={() => openPack(i)}>
                    {t.packOpen}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      );
      const ip = packInspect !== null ? packs[packInspect] : undefined;
      if (ip) {
        const section = (label: string, ids: number[]) => (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 12, color: '#d8c2a8', fontWeight: 700 }}>
              {label} ({ids.length})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {ids.map((id) => (
                <RunCardTile
                  key={id}
                  data={data}
                  card={{ base: id, mods: [] }}
                  size={56}
                  selected={packCard?.base === id}
                  onClick={() => setPackCard({ base: id, mods: [] })}
                />
              ))}
            </div>
          </div>
        );
        packModal = (
          <Modal
            title={`${ip.icon} ${packName(ip)} — ${t.packCardsCount(ip.cards.length)}`}
            fill
            footer={
              <>
                <button className="btn-stone" data-journey="pack-view-close" onClick={() => setPackInspect(null)}>
                  {t.close}
                </button>
                <button className="btn-gold" data-journey="pack-view-open" onClick={() => openPack(packInspect!)}>
                  {t.packOpen}
                </button>
              </>
            }
          >
            <Split pane={<DetailPane data={data} idx={idx} card={packCard} lang={lang} t={t} deck={run.deck.length ? run.deck : ip.cards.map((base) => ({ base, mods: [] }))} />}>
              <PackAbout data={data} pack={ip} opened={openedIds} lang={lang} />
              <div style={{ fontSize: 12, color: '#c9b79a' }}>
                {t.packCounts(ip.cards.filter(isMonster).length, ip.cards.filter((id) => !isMonster(id)).length)}. {t.packViewHint(sp.cards)}
              </div>
              {section(t.packMonsters, ip.cards.filter(isMonster))}
              {section(t.packSpellTrap, ip.cards.filter((id) => !isMonster(id)))}
              <div data-journey="pack-view-gifts" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontSize: 12, color: '#e0b654', fontWeight: 800 }}>{t.packGiftsTitle}</div>
                <div style={{ fontSize: 12, color: '#c9b79a' }}>{t.packGiftsHint(sp.combo.steps[0].at)}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 5 }}>
                  {ip.sigils.filter((id) => data.envDefs.has(id)).map((id) => (
                    <EnvCard key={id} data={data} env={instView(data, { id, tier: 0 })} owner="player" lang={lang} />
                  ))}
                </div>
                <div style={{ fontSize: 12, color: '#c9b79a' }}>{t.awakenHint(sp.awaken.at)}</div>
                {section(t.giftKind.boss, ip.boss ?? [])}
                <div style={{ fontSize: 12, color: '#9ee0ff', fontWeight: 800 }}>{t.traitTitle}</div>
                <div style={{ fontSize: 12, color: '#c9b79a' }}>{t.traitHint(sp.traits.steps[0].at, sp.traits.steps[1].at)}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 5 }}>
                  {data.traits
                    .filter((x) => ip.traits.includes(x.id))
                    .flatMap((x) =>
                      sp.traits.steps.map((st) => (
                        <div key={x.id + st.at} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <div style={{ fontSize: 12, color: '#d8c2a8' }}>
                            {x.icon} {lang === 'vi' ? x.name_vi : x.name_en} · {t.traitGift(st.at)}
                          </div>
                          <EnvCard data={data} env={instView(data, { id: x.sigil, tier: st.tier })} owner="player" lang={lang} />
                        </div>
                      )),
                    )}
                </div>
              </div>
            </Split>
          </Modal>
        );
      }
    }
  } else if (s.type === 'start_gift') {
    const combo = s.combos[s.index];
    const pack = data.packs.find((p) => p.id === combo.pack);
    const packLabel = pack ? `${pack.icon} ${lang === 'vi' ? pack.name_vi : pack.name_en}` : combo.pack;
    const tiles = (cards: RunCard[]) => {
      // [cell, picture]: two of them fit side by side on the narrow canvases
      const [cell, pic] = !themed || cards.length > 4 ? [64, 56] : cards.length > 1 ? [80, 76] : [96, 84];
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
          {cards.map((c, k) => (
            <div key={k} style={{ width: cell, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
              <RunCardTile data={data} card={c} size={pic} selected={packCard === c} onClick={() => setPackCard(c)} />
              <ModNames data={data} idx={idx} card={c} lang={lang} />
            </div>
          ))}
        </div>
      );
    };
    const giftBody = (g: (typeof combo.options)[number]) =>
      g.kind === 'sigil' || g.kind === 'mech' ? (
        <EnvCard data={data} env={instView(data, g.env)} owner="player" lang={lang} />
      ) : g.kind === 'boss' ? (
        <>
          <p>{t.giftBoss(g.cards.length)}</p>
          {tiles(g.cards)}
        </>
      ) : g.kind !== 'mods' ? null : (
        <>
          <p>{t.giftMods(g.targets.length)}</p>
          {tiles(g.targets.filter((x) => run.deck[x.index]).map((x) => ({ ...run.deck[x.index], mods: [...run.deck[x.index].mods, x.mod] })))}
        </>
      );
    // something to look at from the start: the first card of a gift; nothing at all when every gift is a sigil
    const giftCard = combo.options.flatMap((g): RunCard[] => {
      if (g.kind === 'boss') return g.cards;
      if (g.kind !== 'mods') return [];
      return g.targets.filter((x) => run.deck[x.index]).map((x) => ({ ...run.deck[x.index], mods: [...run.deck[x.index].mods, x.mod] }));
    })[0];
    body = themed ? (
      <section className="ur-opened">
        {(packCard ?? giftCard) && <DetailPane data={data} idx={idx} card={packCard ?? giftCard} lang={lang} t={t} deck={run.deck} />}
        <div className="main">
          <div className="ur-bar">
            <h1>{t.giftTitle(s.index + 1, s.combos.length)}</h1>
            <span className="hint good">{t.giftSub(packLabel, combo.count, t.comboStep[combo.step])}</span>
          </div>
          <p className="ur-note">{t.giftHint(combo.options.length)}</p>
          <div className="ur-row ur-gifts">
            {combo.options.map((g, i) => (
              <article key={i} className="ur-bundle" data-journey={`gift-${i}`}>
                <b>{t.giftKind[g.kind]}</b>
                <div className="what">{giftBody(g)}</div>
                <button className="u-cta" data-journey={`gift-pick-${i}`} onClick={() => act(() => R.giftPick(run, data, i))}>
                  {t.choose}
                </button>
              </article>
            ))}
          </div>
        </div>
      </section>
    ) : (
      <Split pane={<DetailPane data={data} idx={idx} card={packCard} lang={lang} t={t} deck={run.deck} />}>
        <div className="gold-title" style={{ fontSize: 15, textAlign: 'center' }}>
          {t.giftTitle(s.index + 1, s.combos.length)}
        </div>
        <div style={{ fontSize: 12.5, fontWeight: 900, color: envColor(data.economy.start_packs.combo.steps[combo.step].tier), textAlign: 'center' }}>
          {t.giftSub(packLabel, combo.count, t.comboStep[combo.step])}
        </div>
        <div style={{ fontSize: 12, color: '#d8c2a8', textAlign: 'center' }}>{t.giftHint(combo.options.length)}</div>
        <ChoiceRow>
          {combo.options.map((g, i) => (
            <div
              key={i}
              data-journey={`gift-${i}`}
              className="stone-panel"
              style={{ flex: '1 1 0', minWidth: 0, padding: 7, display: 'flex', flexDirection: 'column', gap: 6, border: '1px solid rgba(199, 152, 56, 0.45)' }}
            >
              <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--gold-bright)', textAlign: 'center' }}>{t.giftKind[g.kind]}</div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5, justifyContent: 'center' }}>
                {(g.kind === 'sigil' || g.kind === 'mech') && <EnvCard data={data} env={instView(data, g.env)} owner="player" lang={lang} />}
                {g.kind === 'boss' && (
                  <>
                    <div style={{ fontSize: 12, color: '#d8c2a8', textAlign: 'center' }}>{t.giftBoss(g.cards.length)}</div>
                    {tiles(g.cards)}
                  </>
                )}
                {g.kind === 'mods' && (
                  <>
                    <div style={{ fontSize: 12, color: '#d8c2a8', textAlign: 'center' }}>{t.giftMods(g.targets.length)}</div>
                    {tiles(
                      g.targets
                        .filter((x) => run.deck[x.index])
                        .map((x) => ({ ...run.deck[x.index], mods: [...run.deck[x.index].mods, x.mod] })),
                    )}
                  </>
                )}
              </div>
              <button className="btn-gold" data-journey={`gift-pick-${i}`} style={{ fontSize: 13 }} onClick={() => act(() => R.giftPick(run, data, i))}>
                {t.choose}
              </button>
            </div>
          ))}
        </ChoiceRow>
      </Split>
    );
  } else if (s.type === 'start_env' && themed) {
    body = (
      <Room
        kind="sigils"
        wide
        art={SCENES.start_env}
        title={t.startEnvTitle}
        text={t.startEnvHint}
        note={
          <>
            {s.bonus && (
              <div data-journey="start-bonus" className="ur-bonus">
                <div className="ur-note">{t.startBonus}</div>
                <EnvCard data={data} env={instView(data, s.bonus)} owner="player" lang={lang} />
              </div>
            )}
          </>
        }
      >
        <div className="ur-row">
          {s.slots.map((slot, i) =>
            sigilChoice(
              i,
              slot.env,
              <div className="btns">
                <button className="u-cta" data-journey={`start-env-${i}`} onClick={() => act(() => R.startPick(run, i))}>
                  {t.choose}
                </button>
                <RollBtn dj={`start-reroll-${i}`} label={t.reroll.replace('⟳ ', '')} done={t.rerolled} used={slot.rerolled} onClick={() => act(() => R.startReroll(run, data, i), 'card_flip')} />
              </div>,
            ),
          )}
        </div>
        <EnvChanges screen={s} data={data} lang={lang} t={t} lead={t.draftSigils} />
      </Room>
    );
  } else if (s.type === 'ransom' && themed) {
    body = (
      <Room
        kind="ransom"
        art={SCENES.ransom}
        title={t.ransomTitle}
        text={t.ransomText(s.paid)}
        foot={
          <button className="u-cta big" data-journey="ransom-go" onClick={() => act(() => R.ransomContinue(run))}>
            {t.ransomGo}
          </button>
        }
      >
        {s.retry && <div className="ur-note bad">{t.ransomRetry}</div>}
      </Room>
    );
  } else if (s.type === 'core_reward' && themed) {
    body = (
      <Room kind="sigils" art={SCENES.core_reward} title={t.coreRewardTitle} text={t.coreRewardHint}>
        <div className="ur-row">
          {sigilChoice(
            0,
            s.env,
            <div className="btns">
              <button className="u-cta" data-journey="core-take" onClick={() => act(() => R.coreTake(run))}>
                {t.choose}
              </button>
              <RollBtn dj="core-reroll" label={t.reroll.replace('⟳ ', '')} done={t.rerolled} used={s.rerolled} onClick={() => act(() => R.coreReroll(run, data), 'card_flip')} />
            </div>,
          )}
        </div>
      </Room>
    );
  } else if (s.type === 'env_pick' && themed) {
    const field = s.source === 'field';
    body = (
      <Room
        kind="sigils"
        wide={s.offers.length > 1}
        art={field ? SCENES.field : SCENES.env_pick}
        title={field ? t.fieldTitle : t.envPickTitle}
        text={field ? t.fieldHint : undefined}
        note={<EnvChanges screen={s} data={data} lang={lang} t={t} />}
        foot={
          <button className="u-btn" data-journey="env-skip" onClick={() => act(() => R.pickEnv(run, null), 'click')}>
            {field ? t.decline : t.skip}
          </button>
        }
      >
        <div className="ur-row">
          {s.offers.map((o, i) =>
            sigilChoice(
              i,
              o,
              <div className="btns">
                <button className="u-cta" data-journey={`env-pick-${i}`} onClick={() => act(() => R.pickEnv(run, i))}>
                  {field ? t.take : t.choose}
                </button>
              </div>,
            ),
          )}
        </div>
      </Room>
    );
  } else if (s.type === 'trial' && themed) {
    body = (
      <Room
        kind="trial"
        wide
        art={SCENES.trial}
        title={t.trialTitle}
        text={t.trialText}
        foot={
          <>
            {leave()}
            <button className="u-cta" data-journey="trial-fight" onClick={() => act(() => R.trialFight(run, data))}>
              <Icon name="sword" size={18} /> {t.trialFight.replace('⚔ ', '')}
            </button>
          </>
        }
      >
        <TrialPrizes data={data} lang={lang} t={t} onFocus={setFocus} />
        <div className="ur-note bad">{t.trialNote}</div>
      </Room>
    );
  } else if (s.type === 'trial_reward' && themed) {
    body = (
      <Room kind="trial" wide art={SCENES.trial_reward} title={t.trialRewardTitle}>
        <TrialPrizes data={data} lang={lang} t={t} env={s.env} onFocus={setFocus} onTake={(prize) => act(() => R.trialTake(run, data, prize))} />
      </Room>
    );
  } else if (s.type === 'altar' && themed) {
    const altar = data.env.altar;
    const cost = R.altarLpCost(run, data);
    const tierName = (tier: number) => data.env.tiers[tier][lang].toLowerCase();
    body = (
      <Room kind="altar" wide art={SCENES.altar} title={t.altarTitle} text={t.altarText} foot={leave()}>
        <div className="ur-altar">
          <Options
            list={[
              {
                key: 'altar-lp',
                icon: 'heart',
                tone: 'danger',
                title: t.altarLp(cost),
                note: t.altarPickFrom(tierName(altar.sacrifice_min_tier)),
                disabled: cost <= 0,
                onClick: () => act(() => R.altarSacrificeLp(run, data)),
              },
              {
                key: 'altar-cards',
                icon: 'cards',
                title: t.altarCards(altar.cards_cost),
                note: t.altarPickFrom(tierName(altar.sacrifice_min_tier)),
                onClick: () =>
                  openPicker({
                    count: altar.cards_cost,
                    title: t.altarPickCards(altar.cards_cost),
                    ready: (ids) => ids.length === altar.cards_cost || (ids.length === 1 && run.deck[ids[0]].mods.length > 0),
                    onConfirm: (ids) => act(() => R.altarSacrificeCards(run, data, ids)),
                  }),
              },
              {
                key: 'altar-challenge',
                icon: 'sword',
                title: t.altarChallenge,
                note: `${t.altarPickFrom(tierName(altar.challenge_min_tier))}; ${t.altarChallengeNote}`,
                onClick: () => act(() => R.altarChallenge(run, data)),
              },
            ]}
          />
          <div className="ur-curse">
            <EnvCard data={data} env={instView(data, s.curse.buff)} owner="player" lang={lang} />
            <EnvCard data={data} env={instView(data, s.curse.harm)} owner="player" lang={lang} />
            <button className="u-btn" data-journey="altar-curse" onClick={() => act(() => R.altarCurse(run))}>
              <Icon name="skull" size={17} /> {t.altarCurse}
            </button>
          </div>
        </div>
      </Room>
    );
  } else if (s.type === 'start_env') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: 14, overflowY: 'auto' }}>
        <div className="gold-title" style={{ fontSize: 16 }}>
          {t.startEnvTitle}
        </div>
        <div style={{ fontSize: 12, color: '#d8c2a8' }}>{t.startEnvHint}</div>
        {s.bonus && (
          <div data-journey="start-bonus" style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: BUFF_TEXT, textAlign: 'center' }}><Gem look="S" /> {t.startBonus}</div>
            <EnvCard data={data} env={instView(data, s.bonus)} owner="player" lang={lang} />
          </div>
        )}
        <ChoiceRow>
          {s.slots.map((slot, i) => (
            <div key={i} style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ flex: 1, display: 'grid' }}>
                <EnvCard data={data} env={instView(data, slot.env)} owner="player" lang={lang} />
              </div>
              <button className="btn-gold" data-journey={`start-env-${i}`} style={{ fontSize: 13 }} onClick={() => act(() => R.startPick(run, i))}>
                {t.choose}
              </button>
              <button
                className="btn-stone"
                data-journey={`start-reroll-${i}`}
                style={{ fontSize: 12 }}
                disabled={slot.rerolled}
                onClick={() => act(() => R.startReroll(run, data, i), 'click')}
              >
                {t.reroll}
              </button>
            </div>
          ))}
        </ChoiceRow>
        <EnvChanges screen={s} data={data} lang={lang} t={t} lead={t.draftSigils} />
      </div>
    );
  } else if (s.type === 'ransom') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 14, height: '100%' }}>
        <div className="gold-title" style={{ fontSize: 16 }}>
          💰 {t.ransomTitle}
        </div>
        <div style={{ fontSize: 12, color: '#d8c2a8', textAlign: 'center' }}>{t.ransomText(s.paid)}</div>
        {s.retry && <div style={{ fontSize: 12, color: '#f0a090', textAlign: 'center' }}>{t.ransomRetry}</div>}
        <button className="btn-gold" data-journey="ransom-go" style={{ fontSize: 13, minWidth: 160 }} onClick={() => act(() => R.ransomContinue(run))}>
          {t.ransomGo}
        </button>
      </div>
    );
  } else if (s.type === 'core_reward') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 14, height: '100%' }}>
        <div className="gold-title" style={{ fontSize: 16 }}>
          {SPECIAL_ICON} {t.coreRewardTitle}
        </div>
        <div style={{ fontSize: 12, color: '#d8c2a8' }}>{t.coreRewardHint}</div>
        <div style={{ width: 'min(100%, 300px)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'grid' }}>
            <EnvCard data={data} env={instView(data, s.env)} owner="player" lang={lang} />
          </div>
          <button className="btn-gold" data-journey="core-take" style={{ fontSize: 13 }} onClick={() => act(() => R.coreTake(run))}>
            {t.choose}
          </button>
          <button
            className="btn-stone"
            data-journey="core-reroll"
            style={{ fontSize: 12 }}
            disabled={s.rerolled}
            onClick={() => act(() => R.coreReroll(run, data), 'click')}
          >
            {t.reroll}
          </button>
        </div>
      </div>
    );
  } else if (s.type === 'env_pick') {
    const field = s.source === 'field';
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 14, height: '100%' }}>
        <div className="gold-title" style={{ fontSize: 16 }}>
          {field ? t.fieldTitle : t.envPickTitle}
        </div>
        <EnvChanges screen={s} data={data} lang={lang} t={t} />
        {field && <div style={{ fontSize: 12, color: '#d8c2a8', textAlign: 'center' }}>{t.fieldHint}</div>}
        <ChoiceRow>
          {s.offers.map((o, i) => (
            <div key={i} style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ flex: 1, display: 'grid' }}>
                <EnvCard data={data} env={instView(data, o)} owner="player" lang={lang} />
              </div>
              <button className="btn-gold" data-journey={`env-pick-${i}`} style={{ fontSize: 13 }} onClick={() => act(() => R.pickEnv(run, i))}>
                {field ? t.take : t.choose}
              </button>
            </div>
          ))}
        </ChoiceRow>
        <button className="btn-stone" data-journey="env-skip" onClick={() => act(() => R.pickEnv(run, null), 'click')}>
          {field ? t.decline : t.skip}
        </button>
      </div>
    );
  } else if (s.type === 'trial') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 14, height: '100%' }}>
        <div className="gold-title" style={{ fontSize: 17 }}>
          ⚔ {t.trialTitle}
        </div>
        <div style={{ fontSize: 12.5, color: '#e8dcc6', fontStyle: 'italic', textAlign: 'center' }}>{t.trialText}</div>
        <TrialPrizes data={data} lang={lang} t={t} onFocus={setFocus} />
        <div style={{ fontSize: 12, color: '#ffb48a' }}>{t.trialNote}</div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn-gold" data-journey="trial-fight" style={{ fontSize: 14 }} onClick={() => act(() => R.trialFight(run, data))}>
            {t.trialFight}
          </button>
          <button className="btn-stone" data-journey="leave" onClick={() => act(() => R.leaveNode(run), 'click')}>
            {t.leave} →
          </button>
        </div>
      </div>
    );
  } else if (s.type === 'trial_reward') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 14, height: '100%' }}>
        <div className="gold-title" style={{ fontSize: 16 }}>
          {t.trialRewardTitle}
        </div>
        <TrialPrizes
          data={data}
          lang={lang}
          t={t}
          env={s.env}
          onFocus={setFocus}
          onTake={(prize) => act(() => R.trialTake(run, data, prize))}
        />
      </div>
    );
  } else if (s.type === 'altar') {
    const altar = data.env.altar;
    const cost = R.altarLpCost(run, data);
    const tierName = (tier: number) => data.env.tiers[tier][lang].toLowerCase();
    const option: React.CSSProperties = { padding: '8px 11px', fontSize: 12.5, textAlign: 'left' };
    const note: React.CSSProperties = { display: 'block', fontSize: 12, color: '#c9b79a', fontWeight: 400 };
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', minHeight: '100%', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="gold-title" style={{ fontSize: 17 }}>
              ⛩ {t.altarTitle}
            </div>
            <div style={{ fontSize: 12, color: '#e8dcc6', fontStyle: 'italic' }}>{t.altarText}</div>
          </div>
          <button className="btn-gold" data-journey="leave" style={{ flexShrink: 0 }} onClick={() => act(() => R.leaveNode(run), 'click')}>
            {t.leave} →
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8, alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button className="btn-stone" data-journey="altar-lp" style={option} disabled={cost <= 0} onClick={() => act(() => R.altarSacrificeLp(run, data))}>
              {t.altarLp(cost)}
              <span style={note}>{t.altarPickFrom(tierName(altar.sacrifice_min_tier))}</span>
            </button>
            <button
              className="btn-stone"
              data-journey="altar-cards"
              style={option}
              onClick={() =>
                openPicker({
                  count: altar.cards_cost,
                  title: t.altarPickCards(altar.cards_cost),
                  ready: (ids) => ids.length === altar.cards_cost || (ids.length === 1 && run.deck[ids[0]].mods.length > 0),
                  onConfirm: (ids) => act(() => R.altarSacrificeCards(run, data, ids)),
                })
              }
            >
              {t.altarCards(altar.cards_cost)}
              <span style={note}>{t.altarPickFrom(tierName(altar.sacrifice_min_tier))}</span>
            </button>
            <button className="btn-stone" data-journey="altar-challenge" style={option} onClick={() => act(() => R.altarChallenge(run, data))}>
              {t.altarChallenge}
              <span style={note}>
                {t.altarPickFrom(tierName(altar.challenge_min_tier))}; {t.altarChallengeNote}
              </span>
            </button>
          </div>
          <div className="stone-panel" style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <EnvCard data={data} env={instView(data, s.curse.buff)} owner="player" lang={lang} />
            <EnvCard data={data} env={instView(data, s.curse.harm)} owner="player" lang={lang} />
            <button className="btn-stone" data-journey="altar-curse" style={{ fontSize: 13 }} onClick={() => act(() => R.altarCurse(run))}>
              {t.altarCurse}
            </button>
          </div>
        </div>
      </div>
    );
  } else if (s.type === 'map' && themed) {
    const road = (n: MapNode): RoadInfo => {
      const def = n.foe ? enemyDef(data, n.foe.enemyId) : null;
      return {
        kind: nodeLabel(t, n),
        title: def ? (lang === 'vi' ? def.name_vi : def.name_en) : n.kind === 'rest' ? t.restTitle : n.kind === 'wonder' ? wonderName(run, lang) : nodeLabel(t, n),
        text: n.special ? t.roads.special : n.nemesis ? t.roads.nemesis : n.kind === 'rest' ? t.roadRest(R.lpShare(run, data.economy.rest.heal_pct)) : t.roads[n.kind],
        art: def ? def.art ?? def.id : undefined,
      };
    };
    body = (
      <JourneyMap
        lang={lang}
        run={run}
        actNames={t.mapActs}
        land={landHere}
        jumps={R.jumpNodes(run)}
        label={(n) => nodeLabel(t, n)}
        road={road}
        onEnter={(id) => act(() => R.enterNode(run, data, id), 'click')}
        onPreview={setPreview}
      />
    );
  } else if (s.type === 'map') {
    body = (
      <>
        <div style={{ fontSize: 12, color: '#d8c2a8', textAlign: 'center', marginTop: 4 }}>{t.chooseNode}</div>
        <MapBoard run={run} t={t} land={landHere} jumps={R.jumpNodes(run)} onEnter={(id) => act(() => R.enterNode(run, data, id), 'click')} onPreview={setPreview} />
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', fontSize: 12, color: '#c9b79a', paddingBottom: 4 }}>
          {(Object.keys(NODE_ICON) as NodeKind[]).filter((k) => run.map.flat().some((n) => n.kind === k)).map((k) => (
            <span key={k}>
              {NODE_ICON[k]} {t.kinds[k]}
            </span>
          ))}
          {run.map.flat().some((n) => n.special) && (
            <span style={{ color: SPECIAL_COLOR }}>
              {SPECIAL_ICON} {t.specialKind}
            </span>
          )}
          {run.map.flat().some((n) => n.nemesis) && (
            <span style={{ color: NEMESIS_COLOR }}>
              {NEMESIS_ICON} {t.nemesisKind}
            </span>
          )}
        </div>
      </>
    );
  } else if (s.type === 'duel') {
    const def = enemyDef(data, s.enemy.enemyId);
    const ch = characters.find((c) => c.id === def.id);
    const modded = groupDeck(s.enemy.main.filter((c) => c.mods.length));
    const moddedBox = modded.length > 0 && (
      <div className="stone-panel" style={{ padding: '8px 10px', width: '100%' }}>
        <div className="uj-cap" style={{ fontSize: 12, color: '#ffb0b0', fontWeight: 800, marginBottom: 6 }}>{t.moddedCards}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {modded.map((g) => (
            <div key={variantKey(g.card)} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flex: '1 1 235px', minWidth: 0 }}>
              <RunCardTile data={data} card={g.card} size={46} count={g.count} onClick={() => setFocus(g.card)} />
              <CardCaption data={data} idx={idx} card={g.card} lang={lang} />
            </div>
          ))}
        </div>
      </div>
    );
    const hello = s.enemy.nemesis ? tauntOf(run, data, s.enemy, lang) : lands ? tr(helloOf(s.enemy.enemyId, run.rules!.soul), lang) : '';
    const grudge = <Grudge enemy={s.enemy} data={data} lang={lang} tile={(c) => <RunCardTile data={data} card={c} size={44} count={1} onClick={() => setFocus(c)} />} />;
    const duelWarn = run.rescuedAt === s.nodeId ? t.duelRescued : lands && run.lives ? (lang === 'vi' ? 'Thoát giữa trận = thua trận, mất 1 lần đấu lại.' : 'Leaving mid-duel = a lost duel, one star gone.') : t.duelWarn;
    const pacts = lands ? <Contracts run={run} lang={lang} act={act} /> : null;
    const law = s.enemy.law ? <LandLaw data={data} law={s.enemy.law} lang={lang} /> : null;
    const foeLp = R.duelEnemyLp(s);
    const start = (
      <button className="btn-gold" data-journey="duel" disabled={duelBusy} style={{ fontSize: 16, padding: '10px 40px' }} onClick={onStartDuel}>
        {t.enterDuel}
      </button>
    );
    const prize = s.enemy.special ? 'special' : s.enemy.nemesis ? 'nemesis' : s.trial ? 'trial' : s.challenge ? 'elite' : s.enemy.kind === 'boss' && (lands ? s.enemy.final : s.enemy.floor >= run.map.length) ? 'last' : (s.enemy.kind as 'fight' | 'elite' | 'boss');
    body = themed ? (
      <JourneyDuel
        lang={lang}
        art={def.art ?? def.id}
        icon={s.enemy}
        kind={`${s.enemy.special ? t.specialKind : s.enemy.nemesis ? t.nemesisKind : s.challenge ? t.challengeTag : s.trial ? t.trialTitle : t.kinds[s.enemy.kind]}, ${t.floor.toLowerCase()} ${s.enemy.floor}`}
        name={lang === 'vi' ? def.name_vi : def.name_en}
        title={ch ? (lang === 'vi' ? ch.title_vi : ch.title_en) : undefined}
        hello={hello}
        foeLp={foeLp}
        myLp={R.duelStartLp(data, run)}
        myName={profile.name}
        win={t.winPrize[prize]}
        warn={duelWarn}
        foeEnv={<EnvList data={data} list={s.enemy.env} owner="enemy" lang={lang} title={t.foeEnv} empty={t.noEnv} />}
        myEnv={<EnvList data={data} list={run.env} owner="player" lang={lang} title={t.yourEnv} empty={t.noEnv} />}
        pacts={pacts}
        law={law}
        grudge={grudge}
        extra={moddedBox}
        go={t.enterDuel.replace('⚔ ', '')}
        busy={duelBusy}
        onStart={onStartDuel}
      />
    ) : (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 14, overflowY: 'auto' }}>
        {s.enemy.special ? (
          <span className="pill" style={{ color: SPECIAL_COLOR, border: `1px solid ${SPECIAL_COLOR}`, background: 'rgba(80, 30, 110, 0.6)' }}>
            {SPECIAL_ICON} {t.specialKind} — {t.floor} {s.enemy.floor}
          </span>
        ) : (
          <span className={`pill ${s.enemy.kind === 'fight' ? 'pill-blue' : s.enemy.kind === 'elite' ? 'pill-red' : 'pill-gold'}`}>
            {nodeIcon(s.enemy)} {s.enemy.nemesis ? t.nemesisKind : s.challenge ? t.challengeTag : s.trial ? t.trialTitle : t.kinds[s.enemy.kind]} — {t.floor} {s.enemy.floor}
          </span>
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 14 }}>
          <img
            src={enemyArt(def)}
            alt=""
            style={{ width: 72, height: 72, borderRadius: 8, objectFit: 'cover', border: `2px solid ${s.enemy.special ? SPECIAL_COLOR : '#ffd86b'}` }}
          />
          <div>
            <div style={{ fontSize: 20, fontWeight: 900, color: '#ffe6b8' }}>{lang === 'vi' ? def.name_vi : def.name_en}</div>
            {ch && <div style={{ fontSize: 12, color: '#d8c2a8' }}>{lang === 'vi' ? ch.title_vi : ch.title_en}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              <span className="pill pill-red">
                {t.enemyLp}: {foeLp}
              </span>
              <span className="pill pill-green">
                {t.yourLp}: {R.duelStartLp(data, run)}
              </span>
            </div>
          </div>
          {lands && start}
        </div>
        {lands && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, width: '100%', alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {hello && <div className="jl-say">{hello}</div>}
              {grudge}
              {law}
            </div>
            {pacts}
          </div>
        )}
        <div style={{ fontSize: 12, color: '#ffb48a' }}>{duelWarn}</div>
        {!lands && start}
        <EnvList data={data} list={s.enemy.env} owner="enemy" lang={lang} title={t.foeEnv} empty={t.noEnv} />
        <EnvList data={data} list={run.env} owner="player" lang={lang} title={t.yourEnv} empty={t.noEnv} />
        {moddedBox}
      </div>
    );
  } else if (s.type === 'reward' && themed) {
    body = (
      <JourneyReward
        title={t.rewardTitle}
        tools={rewardTools}
        note={<EnvChanges screen={s} data={data} lang={lang} t={t} />}
        cards={s.offers.map((o, i) => {
          const e = moddedEntry(data, idx, o.card);
          const monster = !!e && isMonsterCard(e);
          return {
            id: o.card.base,
            frame: !e || monster ? 'monster' : e.type & 0x2 ? 'spell' : 'trap',
            tier: o.tier,
            tierName: (o.ante ? (lang === 'vi' ? 'Lá cược' : 'Ante') : o.found ? (lang === 'vi' ? 'Trở về' : 'Returned') : '') || lookName(o.tier, lang),
            name: cardName(idx, o.card.base, lang),
            why: <WhyTag data={data} why={whyFits(data, run.deck, o.card.base, run.packPicks)} lang={lang} />,
            line: e ? (monster ? `${lang === 'vi' ? 'Cấp' : 'Level'} ${e.level}, ATK ${e.atk < 0 ? '?' : e.atk} / DEF ${e.def < 0 ? '?' : e.def}` : getCardKindTag(e, lang)) : '',
            text: e ? (lang === 'vi' ? e.desc_vi : e.desc_en) : '',
            gems: <Gems data={data} card={o.card} />,
            mods: <ModRows data={data} card={o.card} lang={lang} />,
            take: `${t.takeCard} (${t.copies(o.ante || o.found ? 1 : R.pickCopies(run, data, o.card, s.source))})`,
            onTake: () => act(() => R.takeReward(run, data, i)),
            onInspect: () => setFocus(o.card),
          };
        })}
      />
    );
  } else if (s.type === 'reward') {
    const cur = s.offers[sel] ?? s.offers[0];
    body = (
      <Split
        pane={
          <DetailPane data={data} idx={idx} card={cur?.card ?? null} lang={lang} t={t} deck={run.deck}>
            {cur && (
              <button className="btn-gold" data-journey="reward-take" style={{ fontSize: 12 }} onClick={() => act(() => R.takeReward(run, data, s.offers.indexOf(cur)))}>
                {t.takeCard} ({t.copies(cur.ante || cur.found ? 1 : R.pickCopies(run, data, cur.card, s.source))})
              </button>
            )}
          </DetailPane>
        }
      >
        <div className="gold-title" style={{ fontSize: 15, textAlign: 'center' }}>
          {t.rewardTitle}
        </div>
        <EnvChanges screen={s} data={data} lang={lang} t={t} />
        {rewardTools && <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>{rewardTools}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
          {s.offers.map((o, i) => (
            <div
              key={i}
              data-journey={`reward-${i}`}
              className="stone-panel"
              onClick={() => setSel(i)}
              style={{
                flex: '1 1 0',
                minWidth: 0,
                maxWidth: 165,
                padding: 6,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
                ...choiceBorder(o === cur, o.tier),
              }}
            >
              <RunCardTile data={data} card={o.card} size={72} />
              <ModNames data={data} idx={idx} card={o.card} lang={lang} />
              <WhyTag data={data} why={whyFits(data, run.deck, o.card.base, run.packPicks)} lang={lang} />
            </div>
          ))}
        </div>
      </Split>
    );
  } else if (s.type === 'rest' && themed) {
    body = (
      <Room kind="rest" art={SCENES.rest} foot={restLeave ? leave() : undefined} title={t.restTitle} text={lang === 'vi' ? `Lửa ấm, đêm dài. Bạn chỉ kịp làm ${knobsOf(data).restActions > 1 ? 'hai' : 'một'} việc trước khi trời sáng.` : `A warm fire, a long night. There is time for ${knobsOf(data).restActions > 1 ? 'two things' : 'one thing'} before dawn.`}>
        <Options
          list={([
            {
              key: 'rest-heal',
              icon: 'heart',
              tone: 'main',
              title: t.restHeal(R.lpShare(run, data.economy.rest.heal_pct)),
              note: `LP ${lpNum(run.lp)} → ${lpNum(Math.min(run.maxLp, run.lp + R.lpShare(run, data.economy.rest.heal_pct)))}/${lpNum(run.maxLp)}`,
              why: s.done?.includes('heal') ? did : run.lp >= run.maxLp ? (lang === 'vi' ? 'LP đã đầy' : 'LP is full') : undefined,
              onClick: () => act(() => R.restHeal(run, data)),
            },
            {
              key: 'rest-mod',
              icon: 'gem',
              title: t.restAddMod,
              note: !s.offers.length ? (lang === 'vi' ? 'Không lá nào nhận thêm được' : 'No card can take one more') : lang === 'vi' ? `Chọn 1 trong ${s.offers.length} lá để cường hóa` : `Choose 1 of ${s.offers.length} cards to improve`,
              disabled: s.offers.length === 0,
              why: s.done?.includes('mod') ? did : undefined,
              onClick: () => openOffers(s.offers, false, (i) => R.restAddMod(run, i, data)),
            },
            ...restMore,
          ] as Option[]).filter((o) => !restLeave || !o.why)}
        />
      </Room>
    );
  } else if (s.type === 'shop' && themed) {
    const cur = s.cards[sel] ?? s.cards[0];
    const lpSale = R.lpOffer(run, data);
    const minModPrice = Math.min(...s.modOffers.map((o) => R.modOfferPrice(data, o)));
    body = (
      <section className="ur-shop" data-sigil={s.envOffer ? 1 : undefined}>
        <DetailPane data={data} idx={idx} card={cur?.card ?? null} lang={lang} t={t} deck={run.deck}>
          {cur && (
            <button className="u-cta" data-journey="shop-buy" disabled={cur.sold || !canPay(cur.price)} onClick={() => act(() => R.shopBuyCard(run, data, s.cards.indexOf(cur)))}>
              {cur.sold ? (
                t.sold
              ) : (
                <>
                  {t.buy} {cost(cur.price)} <small>({t.copies(R.pickCopies(run, data, cur.card, 'shop'))})</small>
                </>
              )}
            </button>
          )}
        </DetailPane>
        <div className="ur-shelf">
          <h1 className="ur-title">{t.shopTitle}</h1>
          <div className="ur-goods">
            {s.cards.map((o, i) => (
              <button
                key={i}
                data-journey={`shop-card-${i}`}
                data-tier={o.tier}
                className={`${o === cur ? 'on' : ''} ${o.sold ? 'sold' : ''} ${!o.sold && !canPay(o.price) ? 'poor' : ''}`}
                onClick={() => {
                  audio.playSfx('click');
                  setSel(i);
                }}
              >
                <RunCardTile data={data} card={o.card} size={70} />
                <ModNames data={data} idx={idx} card={o.card} lang={lang} room={1} />
                {!o.sold && <WhyTag data={data} why={whyFits(data, run.deck, o.card.base, run.packPicks)} lang={lang} />}
                <em>{o.sold ? t.sold : cost(o.price)}</em>
              </button>
            ))}
          </div>
          <div className="ur-deal">
            {s.envOffer && (
              <EnvCard data={data} env={instView(data, s.envOffer.env)} owner="player" lang={lang}>
                <button className="u-cta" data-journey="shop-env" disabled={s.envOffer.sold || !canPay(s.envOffer.price)} onClick={() => act(() => R.shopBuyEnv(run, data))}>
                  {s.envOffer.sold ? (
                    t.sold
                  ) : (
                    <>
                      {t.buy} {cost(s.envOffer.price)}
                    </>
                  )}
                </button>
              </EnvCard>
            )}
            <div className="ur-servs">
              <Service
                dj="shop-mod"
                icon="gem"
                label={t.addMod}
                note={t.oncePerVisit}
                price={Number.isFinite(minModPrice) ? <Gold n={`${minModPrice}+`} /> : '—'}
                disabled={s.modUsed || s.modOffers.length === 0 || !canPay(minModPrice)}
                onClick={() => openOffers(s.modOffers, true, (i) => R.shopAddMod(run, data, i))}
              />
              <Service
                dj="shop-remove"
                icon="cross"
                label={t.removeCard}
                note={t.oncePerVisit}
                price={data.economy.shop.remove_card ? cost(data.economy.shop.remove_card) : lang === 'vi' ? 'Miễn phí' : 'Free'}
                disabled={s.removeUsed || !canPay(data.economy.shop.remove_card)}
                onClick={() => openPicker({ count: 1, title: t.pickCards(1, t.pickVerb.remove), onConfirm: ([i]) => act(() => R.shopRemoveCard(run, data, i)) })}
              />
              <Service
                dj="shop-heal"
                icon="heart"
                label={t.healLp(R.lpShare(run, heal.pct))}
                price={<Gold n={heal.price} />}
                disabled={run.gold < heal.price || run.lp >= run.maxLp}
                onClick={() => act(() => R.shopHeal(run, data))}
              />
              <Service
                dj="shop-lp"
                icon="crown"
                label={t.maxLpUp(lpSale.lp)}
                note={t.oncePerVisit}
                price={cost(lpSale.price)}
                disabled={s.lpUsed || !canPay(lpSale.price)}
                onClick={() => act(() => R.shopBuyLp(run, data))}
              />
            </div>
          </div>
          <div className="ur-foot">
            {breakDoor}
            {leave()}
          </div>
        </div>
      </section>
    );
  } else if (s.type === 'fusion_shop' && themed) {
    body = (
      <Room
        kind="fusion"
        wide
        art={SCENES.fusion_shop}
        title={t.fusionTitle}
        foot={
          <>
            {breakDoor}
            {leave()}
          </>
        }
      >
        <div className="ur-row">
          {s.bundles.map((b, i) => (
            <article key={i} className={`ur-bundle ${b.sold ? 'sold' : ''}`}>
              <small>{b.kind === 'fusion' ? t.bundleFusion : t.bundleRitual}</small>
              <b>{cardName(idx, b.id, lang)}</b>
              <div className="cards">
                {bundleCards(data, b).map((c, k) => (
                  <RunCardTile key={k} data={data} card={c} size={58} onClick={() => setFocus(c)} />
                ))}
              </div>
              <button className="u-cta" data-journey={`bundle-${i}`} disabled={b.sold || !canPay(b.price)} onClick={() => act(() => R.buyBundle(run, data, i))}>
                {b.sold ? (
                  t.sold
                ) : (
                  <>
                    {t.buy} {cost(b.price)}
                  </>
                )}
              </button>
            </article>
          ))}
        </div>
      </Room>
    );
  } else if (s.type === 'rest') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, height: '100%' }}>
        <div style={{ fontSize: 48 }}>🔥</div>
        <div className="gold-title" style={{ fontSize: 18 }}>
          {t.restTitle}
        </div>
        <div style={{ display: 'flex', gap: 14 }}>
          <button
            className="btn-gold"
            data-journey="rest-heal"
            style={{ padding: '12px 22px', fontSize: 14 }}
            disabled={run.lp >= run.maxLp || s.done?.includes('heal')}
            onClick={() => act(() => R.restHeal(run, data))}
          >
            ❤ {t.restHeal(R.lpShare(run, data.economy.rest.heal_pct))}
          </button>
          <button
            className="btn-gold"
            data-journey="rest-mod"
            style={{ padding: '12px 22px', fontSize: 14 }}
            disabled={s.offers.length === 0 || s.done?.includes('mod')}
            onClick={() => openOffers(s.offers, false, (i) => R.restAddMod(run, i, data))}
          >
            ✦ {t.restAddMod}
          </button>
          {restMore.map((o) => (
            <button key={o.key} className="btn-gold" data-journey={o.key} style={{ padding: '12px 22px', fontSize: 14 }} title={o.why} disabled={o.disabled || !!o.why} onClick={o.onClick}>
              {o.title}
            </button>
          ))}
        </div>
        {restLeave && (
          <button className="btn-stone" data-journey="leave" onClick={() => act(() => R.leaveNode(run), 'click')}>
            {t.leave}
          </button>
        )}
      </div>
    );
  } else if (s.type === 'shop') {
    const cur = s.cards[sel] ?? s.cards[0];
    const lpSale = R.lpOffer(run, data);
    const minModPrice = Math.min(...s.modOffers.map((o) => R.modOfferPrice(data, o)));
    body = (
      <Split
        pane={
          <DetailPane data={data} idx={idx} card={cur?.card ?? null} lang={lang} t={t} deck={run.deck}>
            {cur && (
              <button
                className="btn-gold"
                data-journey="shop-buy"
                style={{ fontSize: 12 }}
                disabled={cur.sold || !canPay(cur.price)}
                onClick={() => act(() => R.shopBuyCard(run, data, s.cards.indexOf(cur)))}
              >
                {cur.sold ? t.sold : `${t.buy} ${cur.price}💰 (${t.copies(R.pickCopies(run, data, cur.card, 'shop'))})`}
              </button>
            )}
          </DetailPane>
        }
      >
        <div className="gold-title" style={{ fontSize: 15 }}>
          💰 {t.shopTitle}
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {s.cards.map((o, i) => (
            <div
              key={i}
              data-journey={`shop-card-${i}`}
              className="stone-panel"
              onClick={() => setSel(i)}
              style={{
                flex: '1 1 0',
                minWidth: 0,
                maxWidth: 100,
                padding: 3,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 3,
                cursor: 'pointer',
                opacity: o.sold ? 0.45 : 1,
                ...choiceBorder(o === cur, o.tier),
              }}
            >
              <RunCardTile data={data} card={o.card} size={50} />
              <ModNames data={data} idx={idx} card={o.card} lang={lang} />
              {!o.sold && <WhyTag data={data} why={whyFits(data, run.deck, o.card.base, run.packPicks)} lang={lang} />}
              <div style={{ fontSize: 12, fontWeight: 800, color: o.sold ? '#c9b79a' : !canPay(o.price) ? '#ff9a9a' : '#ffe47a' }}>
                {o.sold ? t.sold : `${o.price}💰`}
              </div>
            </div>
          ))}
        </div>
        {s.envOffer && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--gold-bright)' }}>{t.envForSale}:</div>
            <EnvCard data={data} env={instView(data, s.envOffer.env)} owner="player" lang={lang}>
              <button
                className="btn-gold"
                data-journey="shop-env"
                style={{ fontSize: 12, alignSelf: 'flex-start', padding: '4px 14px' }}
                disabled={s.envOffer.sold || !canPay(s.envOffer.price)}
                onClick={() => act(() => R.shopBuyEnv(run, data))}
              >
                {s.envOffer.sold ? t.sold : `${t.buy} ${s.envOffer.price}💰`}
              </button>
            </EnvCard>
          </div>
        )}
        <div className="stone-panel" style={{ padding: '6px 8px', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--gold-bright)' }}>{t.services}:</span>
          <button
            className="btn-stone"
            style={{ fontSize: 12, padding: '5px 8px' }}
            data-journey="shop-mod"
            disabled={s.modUsed || s.modOffers.length === 0 || !canPay(minModPrice)}
            onClick={() => openOffers(s.modOffers, true, (i) => R.shopAddMod(run, data, i))}
          >
            ✦ {t.addMod} ({t.oncePerVisit})
          </button>
          <button
            className="btn-stone"
            style={{ fontSize: 12, padding: '5px 8px' }}
            data-journey="shop-remove"
            disabled={s.removeUsed || !canPay(data.economy.shop.remove_card)}
            onClick={() =>
              openPicker({
                count: 1,
                title: t.pickCards(1, t.pickVerb.remove),
                onConfirm: ([i]) => act(() => R.shopRemoveCard(run, data, i)),
              })
            }
          >
            ✂ {t.removeCard} ({data.economy.shop.remove_card}💰)
          </button>
          <button
            className="btn-stone"
            style={{ fontSize: 12, padding: '5px 8px' }}
            data-journey="shop-heal"
            disabled={run.gold < heal.price || run.lp >= run.maxLp}
            onClick={() => act(() => R.shopHeal(run, data))}
          >
            ❤ {t.healLp(R.lpShare(run, heal.pct))} ({heal.price}💰)
          </button>
          <button
            className="btn-stone"
            style={{ fontSize: 12, padding: '5px 8px' }}
            data-journey="shop-lp"
            disabled={s.lpUsed || !canPay(lpSale.price)}
            onClick={() => act(() => R.shopBuyLp(run, data))}
          >
            ⬆ {t.maxLpUp(lpSale.lp)} ({lpSale.price}💰, {t.oncePerVisit})
          </button>
          <div style={{ flex: 1 }} />
          <button className="btn-gold" data-journey="leave" onClick={() => act(() => R.leaveNode(run), 'click')}>
            {t.leave} →
          </button>
        </div>
      </Split>
    );
  } else if (s.type === 'fusion_shop') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 12px 0', minHeight: '100%', flexShrink: 0 }}>
        <div className="gold-title" style={{ fontSize: 16 }}>
          🌀 {t.fusionTitle}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {s.bundles.map((b, i) => {
            const cards = bundleCards(data, b);
            return (
              <div key={i} className="stone-panel" style={{ flex: '1 1 220px', padding: 8, display: 'flex', flexDirection: 'column', gap: 8, opacity: b.sold ? 0.45 : 1 }}>
                <div style={{ fontSize: 13, fontWeight: 900, color: '#ffe6b8' }}>
                  {b.kind === 'fusion' ? t.bundleFusion : t.bundleRitual}: {cardName(idx, b.id, lang)}
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {cards.map((c, k) => (
                    <RunCardTile key={k} data={data} card={c} size={46} onClick={() => setFocus(c)} />
                  ))}
                </div>
                <button
                  className="btn-gold"
                  data-journey={`bundle-${i}`}
                  disabled={b.sold || !canPay(b.price)}
                  onClick={() => act(() => R.buyBundle(run, data, i))}
                >
                  {b.sold ? t.sold : `${t.buy} ${b.price}💰`}
                </button>
              </div>
            );
          })}
        </div>
        <StickyBar>
          <button className="btn-gold" data-journey="leave" onClick={() => act(() => R.leaveNode(run), 'click')}>
            {t.leave} →
          </button>
        </StickyBar>
      </div>
    );
  } else if (s.type === 'event') {
    const ev = data.events.find((e) => e.id === s.eventId)!;
    const out = s.outcome;
    const openPick = () => {
              const p = s.pick!;
              if (p.action === 'add_mod') {
                openOffers(p.offers ?? [], false, (i) => R.eventAddMod(run, i));
              } else {
                openPicker({
                  count: p.count,
                  title: t.pickCards(p.count, t.pickVerb[p.action]),
                  only: p.action === 'cleanse' ? (c) => hasDebuff(data, c) : undefined,
                  onConfirm: (ids) => act(() => R.eventPick(run, data, ids)),
                });
              }
    };
    const signed = (n: number) => `${n > 0 ? '+' : '−'}${lpNum(Math.abs(n))}`;
    const calm = out && !(out.coin || out.chance || out.maxLpDelta || out.lpDelta || out.goldDelta || out.envAdded?.length || out.envRemoved?.length || out.envUpgraded?.length || out.cardsAdded.length || out.cardsRemoved.length || out.modded.length);
    const outcome = out && (
              <div className="stone-panel" style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 300 }}>
                {calm && <div style={{ color: '#d8c2a8' }}>{t.eventCalm}</div>}
                {out.coin && <div style={{ fontWeight: 800, color: out.coin === 'win' ? '#9effb5' : '#ff9a9a' }}>{out.coin === 'win' ? t.coinWin : t.coinLose}</div>}
                {out.chance && <div style={{ fontWeight: 800, color: out.chance === 'win' ? '#9effb5' : '#ff9a9a' }}>{out.chance === 'win' ? t.chanceWin : t.chanceLose}</div>}
                {!!out.maxLpDelta && (
                  <div style={{ color: out.maxLpDelta > 0 ? '#9effb5' : '#ff9a9a' }}>
                    {t.maxLp} {signed(out.maxLpDelta)}
                  </div>
                )}
                {(
                  [
                    [t.envGained, out.envAdded],
                    [t.envLost, out.envRemoved],
                    [t.envUp, out.envUpgraded],
                  ] as [string, EnvInst[] | undefined][]
                ).map(
                  ([label, list]) =>
                    !!list?.length && (
                      <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ fontSize: 12, color: '#d8c2a8' }}>{label}:</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 6 }}>
                          {list.map((e, i) => (
                            <EnvCard key={i} data={data} env={instView(data, e)} owner="player" lang={lang} />
                          ))}
                        </div>
                      </div>
                    ),
                )}
                {out.lpDelta !== 0 && (
                  <div style={{ color: out.lpDelta > 0 ? '#9effb5' : '#ff9a9a' }}>
                    LP {signed(out.lpDelta)}
                  </div>
                )}
                {out.goldDelta !== 0 && (
                  <div style={{ color: out.goldDelta > 0 ? '#ffe47a' : '#ff9a9a' }}>
                    {t.gold} {signed(out.goldDelta)}
                  </div>
                )}
                {(
                  [
                    [t.added, out.cardsAdded],
                    [t.removed, out.cardsRemoved],
                    [t.modded, out.modded],
                  ] as [string, RunCard[]][]
                ).map(
                  ([label, list]) =>
                    list.length > 0 && (
                      <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ fontSize: 12, color: '#d8c2a8' }}>{label}:</div>
                        {groupDeck(list).map((g) => (
                          <div key={variantKey(g.card)} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <RunCardTile data={data} card={g.card} size={40} count={g.count} onClick={() => setFocus(g.card)} />
                            <CardCaption data={data} idx={idx} card={g.card} lang={lang} />
                          </div>
                        ))}
                      </div>
                    ),
                )}
              </div>
            );
    const pickLabel = s.pick && (s.pick.action === 'add_mod' ? t.addMod : t.pickCards(s.pick.count, t.pickVerb[s.pick.action]));
    body = themed ? (
      <Room
        kind={s.choice !== null ? 'outcome' : 'event'}
        art={eventScene(ev.id)}
        title={lang === 'vi' ? ev.name_vi : ev.name_en}
        text={lang === 'vi' ? ev.text_vi : ev.text_en}
        foot={s.choice !== null && !s.pick ? leave(t.eventContinue, true) : undefined}
      >
        {s.choice === null ? (
          <Options
            list={ev.choices.map((c, i) => {
              const blocked = R.eventChoiceBlocked(run, data, c.effect);
              return {
                key: `event-${i}`,
                icon: effectIcon(c.effect),
                tone: Object.keys(c.effect).length ? undefined : ('leave' as const),
                title: lang === 'vi' ? c.vi : c.en,
                why: blocked ? t.blocked[blocked] : undefined,
                onClick: () => act(() => R.eventChoose(run, data, i)),
              };
            })}
          />
        ) : s.pick ? (
          <button className="u-cta big" data-journey="event-pick" onClick={openPick}>
            <Icon name={s.pick.action === 'add_mod' ? 'gem' : 'cards'} size={20} /> {pickLabel}
          </button>
        ) : (
          <div className="ur-out">{outcome}</div>
        )}
      </Room>
    ) : (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 9, padding: '12px 14px 0', minHeight: '100%', flexShrink: 0 }}>
        <div className="gold-title" style={{ fontSize: 18 }}>
          ❓ {lang === 'vi' ? ev.name_vi : ev.name_en}
        </div>
        <div style={{ fontSize: 13, color: '#e8dcc6', fontStyle: 'italic', textAlign: 'center' }}>{lang === 'vi' ? ev.text_vi : ev.text_en}</div>
        {s.choice === null ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: 'min(100%, 520px)' }}>
            {ev.choices.map((c, i) => {
              const blocked = R.eventChoiceBlocked(run, data, c.effect);
              return (
                <button
                  key={i}
                  className="btn-stone"
                  data-journey={`event-${i}`}
                  disabled={!!blocked}
                  style={{ padding: '10px 12px', fontSize: 13, textAlign: 'left' }}
                  onClick={() => act(() => R.eventChoose(run, data, i))}
                >
                  {lang === 'vi' ? c.vi : c.en}
                  {blocked && <span style={{ color: '#ff9a9a', marginLeft: 8, fontSize: 12 }}>({t.blocked[blocked]})</span>}
                </button>
              );
            })}
          </div>
        ) : s.pick ? (
          <button
            className="btn-gold"
            data-journey="event-pick"
            onClick={openPick}
          >
            {s.pick.action === 'add_mod' ? '✦ ' : ''}
            {pickLabel}
          </button>
        ) : (
          <>
            {outcome}
            <StickyBar>
              <button className="btn-gold" data-journey="leave" onClick={() => act(() => R.leaveNode(run), 'click')}>
                {t.eventContinue} →
              </button>
            </StickyBar>
          </>
        )}
      </div>
    );
  } else if (s.type === 'over') {
    const st = run.stats;
    const end = s.won && run.rules && !run.rules.daily ? endingScene(meta, run.rules.chapter) : null;
    const arena = run.rules?.hall ? (run.landBosses?.length ?? 0) : 0;
    // where nothing can be won there is only how far one came
    const endTitle = s.won ? t.wonTitle : run.rules?.hall ? (lang === 'vi' ? `ĐÃ HẠ ${arena} TRÙM` : `${arena} BOSSES BEATEN`) : run.rules?.chapter === 'tower' ? (lang === 'vi' ? `DỪNG Ở TẦNG ${floor}` : `STOPPED ON FLOOR ${floor}`) : t.lostTitle;
    const gains = <RunGainsView run={run} meta={meta} data={data} lang={lang} />;
    const readTale = meta.tales?.[0]?.seed === run.seed && (
      <button
        className={themed ? 'u-btn' : 'btn-stone'}
        data-journey="tale"
        onClick={() => {
          audio.playSfx('card_flip');
          setShowTale(true);
        }}
      >
        📖 {lang === 'vi' ? 'Đọc chuyện vừa rồi' : 'Read this tale'}
      </button>
    );
    body = end ? (
      <StoryScene key={end} scene={sceneDef(end)!} data={data} characters={characters} playerName={profile.name} lang={lang} themed={themed} onDone={() => readScene(end)} />
    ) : themed ? (
      <Room
        kind={s.won ? 'won' : 'lost'}
        art={s.won ? SCENES.won : SCENES.lost}
        title={endTitle}
        foot={
          <>
            {readTale}
            <button className="u-cta big" data-journey="finish" onClick={() => act(() => null, 'click')}>
              {t.finish}
            </button>
          </>
        }
      >
        {gains}
        <Stats
          rows={[
            [t.statFloor, floor],
            [t.statFights, st.fightsWon + st.elitesWon + st.bossesWon],
            [t.statTurns, st.turns],
            [t.statDealt, st.damageDealt],
            [t.statTaken, st.damageTaken],
            [t.statGold, st.goldEarned],
            [t.statCards, st.cardsAdded],
            [t.statMods, st.modsAdded],
          ]}
        />
      </Room>
    ) : (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: lands ? 'flex-start' : 'center', gap: lands ? 9 : 14, padding: lands ? '10px 0' : 0, minHeight: '100%' }}>
        <div style={{ display: 'flex', flexDirection: lands ? 'row' : 'column', alignItems: 'center', gap: 14 }}>
          <div style={{ fontSize: lands ? 30 : 46 }}>{s.won ? '🏆' : '💀'}</div>
          <div className="gold-title" style={{ fontSize: 22, color: s.won ? undefined : '#ff9a9a' }}>
            {endTitle}
          </div>
          {readTale}
          {lands && (
            <button className="btn-gold" data-journey="finish" style={{ padding: '8px 24px', fontSize: 14 }} onClick={() => act(() => null, 'click')}>
              {t.finish}
            </button>
          )}
        </div>
        {gains}
        <div className="stone-panel" style={{ padding: '10px 16px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, textAlign: 'center' }}>
          {[
            [t.statFloor, floor],
            [t.statFights, st.fightsWon + st.elitesWon + st.bossesWon],
            [t.statTurns, st.turns],
            [t.statDealt, st.damageDealt],
            [t.statTaken, st.damageTaken],
            [t.statGold, st.goldEarned],
            [t.statCards, st.cardsAdded],
            [t.statMods, st.modsAdded],
          ].map(([k, v]) => (
            <div key={String(k)}>
              <div style={{ fontSize: 17, fontWeight: 900, color: '#fff4d2' }}>{v}</div>
              <div style={{ fontSize: 12, color: '#c9b79a' }}>{k}</div>
            </div>
          ))}
        </div>
        {!lands && (
          <button className="btn-gold" data-journey="finish" style={{ padding: '10px 30px', fontSize: 14 }} onClick={() => act(() => null, 'click')}>
            {t.finish}
          </button>
        )}
      </div>
    );
  }

  // ---------------- layout
  const nowrap: React.CSSProperties = { whiteSpace: 'nowrap', flexShrink: 0 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', minHeight: 0 }}>
      <style>{`@keyframes journeyPulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.09); } }
@keyframes journeyDash { to { stroke-dashoffset: -22; } }
@keyframes journeyBob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }`}</style>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0, minHeight: 0 }}>
        {themed ? (
          <JourneyHud
            lang={lang}
            run={run}
            floor={floor}
            floors={floorsOf(run)}
            onBag={lands ? () => setShowBag(true) : undefined}
            onEnv={() => setShowEnv(true)}
            onHand={openHand}
            handNew={handNew}
            onDeck={() => {
              setDeckFocus(run.deck[0] ?? null);
              setShowDeck(true);
            }}
            onGiveUp={s.type === 'over' ? undefined : giveUp}
          />
        ) : (
          <div className="stone-panel jc-bar" style={{ padding: '5px 9px', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <span className="gold-title jc-long" style={{ fontSize: 13, ...nowrap }} title={t.title}>
              🧭
            </span>
            <span className="pill pill-green" style={nowrap} data-journey-lp={run.lp}>
              ❤ {run.lp}/{run.maxLp}
            </span>
            <span className="pill pill-gold" style={nowrap} data-journey-gold={run.gold}>
              💰 {run.gold}
            </span>
            <span className="pill pill-blue" style={nowrap}>
              {t.floor} {floor}/{floorsOf(run)}
            </span>
            {!!run.lives && run.lives > 0 && <span className="jl-hudstars" title={lang === 'vi' ? 'Số lần được đấu lại' : 'Lost duels you may fight again'}>{run.lives > 5 ? `⭐×${run.lives}` : '⭐'.repeat(run.lives)}</span>}
            <div style={{ flex: 1 }} />
            <button className={`btn-stone ${handNew ? 'fresh' : ''}`} data-journey="hand" style={{ fontSize: 12, padding: '4px 10px', ...nowrap }} title={lang === 'vi' ? 'Sổ tay' : 'Handbook'} onClick={openHand}>
              📖
            </button>
            {lands && (
              <button className="btn-stone" data-journey="bag" style={{ fontSize: 12, padding: '4px 10px', ...nowrap }} onClick={() => setShowBag(true)}>
                🎒 {lang === 'vi' ? 'Túi đồ' : 'Bag'} ({run.relics?.length ?? 0})
              </button>
            )}
            <button className="btn-stone" data-journey="env" style={{ fontSize: 12, padding: '4px 10px', ...nowrap }} onClick={() => setShowEnv(true)}>
              ✦ {t.envButton} ({run.env.length})
            </button>
            <button className="btn-stone" data-journey="deck" style={{ fontSize: 12, padding: '4px 10px', ...nowrap }} onClick={() => {
                setDeckFocus(null);
                setShowDeck(true);
              }}>
              🃏 {t.deck} ({run.deck.length})
            </button>
            {s.type !== 'over' && (
              <button className="btn-stone" data-journey="giveup" title={t.giveUp} aria-label={t.giveUp} style={{ fontSize: 12, padding: '4px 10px', ...nowrap }} onClick={giveUp}>
                ⚑ <span className="jc-long">{t.giveUp}</span>
              </button>
            )}
          </div>
        )}
        {error && (
          <div className="pill pill-red" style={{ alignSelf: 'center', cursor: 'pointer' }} onClick={() => setError(null)}>
            ⚠ {error}
          </div>
        )}
        {(goldLine || pactNote || bye) && (
          <div className="jl-notes">
            {bye && <q>{bye}</q>}
            {goldLine && (
              <div className="pill" data-journey-gold-note style={{ fontSize: 12, color: '#ffd76a' }}>
                {themed ? '' : '💰 '}{goldLine}
              </div>
            )}
            {pactNote && (
              <div className={`jl-note ${pactNote.ok ? 'ok' : ''}`} data-journey-pact={pactNote.ok ? 1 : 0}>
                {pactNote.text}
              </div>
            )}
          </div>
        )}
        <div className="stone-panel" data-journey-screen={s.type} style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflowX: 'hidden', overflowY: 'auto' }}>
          {body}
          {s.type === 'map' && <LandBanner run={run} data={data} lang={lang} />}
        </div>
      </div>
      {packModal}

      {hand && (
        <Modal
          title={lang === 'vi' ? 'Sổ tay của Người Giữ Sách' : "The Keeper's handbook"}
          fill
          footer={
            <button className="btn-gold" data-journey="hand-close" onClick={() => setHand(null)}>
              {t.close}
            </button>
          }
        >
          <div className="jl">
            <Handbook lang={lang} first={hand} run={run} data={data} />
          </div>
        </Modal>
      )}

      {showBag && lands && (
        <Modal
          title={lang === 'vi' ? 'Túi đồ' : 'Bag'}
          width={720}
          footer={
            <button className="btn-gold" data-journey="bag-close" onClick={() => setShowBag(false)}>
              {t.close}
            </button>
          }
        >
          <Bag run={run} meta={meta} data={data} lang={lang} />
        </Modal>
      )}

      {showTale && run?.endedAt && meta.tales?.[0] && (
        <Modal
          title={lang === 'vi' ? 'Người Giữ Sách chép lại' : 'As the Keeper wrote it down'}
          fill
          footer={
            <button className="btn-gold" data-journey="tale-close" onClick={() => setShowTale(false)}>
              {t.close}
            </button>
          }
        >
          <TaleView tale={meta.tales[0]} data={data} lang={lang} fresh />
        </Modal>
      )}

      {testing && <TestHand lang={lang} deck={run.deck.flatMap((c) => { const card = data.cards.get(c.base); return card ? [handCard(card as unknown as Parameters<typeof handCard>[0], lang)] : []; })} onClose={() => setTesting(false)} />}
      {showDeck && (
        <Modal
          title={`${t.deckTitle} (${run.deck.length})`}
          fill
          footer={
            <>
              <button className="btn-stone" data-hand="open" onClick={() => setTesting(true)}>
                {lang === 'vi' ? 'Thử tay' : 'Test hand'}
              </button>
              <button className="btn-gold" data-journey="deck-close" onClick={() => setShowDeck(false)}>
                {t.close}
              </button>
            </>
          }
        >
          <Split pane={<DetailPane data={data} idx={idx} card={deckFocus} lang={lang} t={t} deck={run.deck} />}>
            <DeckCheckup data={data} run={run} lang={lang} />
            <DeckGrid data={data} idx={idx} deck={run.deck} t={t} lang={lang} selected={[]} onTap={(g) => setDeckFocus(g.card)} />
          </Split>
        </Modal>
      )}

      {pick && (
        <Modal
          title={pick.title}
          fill
          footer={
            <button className="btn-stone" data-back onClick={() => setPick(null)}>
              {t.cancel}
            </button>
          }
        >
          <Split
            pane={
              <DetailPane data={data} idx={idx} card={deckFocus} lang={lang} t={t} deck={run.deck}>
                <button
                  className="btn-gold"
                  data-journey="pick-confirm"
                  disabled={pick.ready ? !pick.ready(picked) : picked.length !== pick.count}
                  onClick={() => {
                    const req = pick;
                    setPick(null);
                    req.onConfirm(picked);
                  }}
                >
                  {t.confirm} ({picked.length}/{pick.count})
                </button>
              </DetailPane>
            }
          >
            <DeckGrid
              data={data}
              idx={idx}
              deck={run.deck}
              t={t}
              lang={lang}
              selected={picked}
              only={pick.only}
              footer={
                pick.count > 1 &&
                picked.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
                    {picked.map((i) => (
                      <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <RunCardTile data={data} card={run.deck[i]} size={34} />
                        <CardCaption data={data} idx={idx} card={run.deck[i]} lang={lang} />
                      </div>
                    ))}
                  </div>
                )
              }
              onTap={(g) => {
                setDeckFocus(g.card);
                const mine = g.indices.filter((i) => picked.includes(i));
                const free = g.indices.find((i) => !picked.includes(i));
                if (pick.count === 1) setPicked([g.indices[0]]);
                else if (free !== undefined && picked.length < pick.count) setPicked([...picked, free]);
                else if (mine.length) setPicked(picked.filter((i) => !mine.includes(i)));
              }}
            />
          </Split>
        </Modal>
      )}

      {showEnv && (
        <Modal
          top
          title={t.yourEnv}
          footer={
            <button className="btn-gold" data-journey="env-close" onClick={() => setShowEnv(false)}>
              {t.close}
            </button>
          }
        >
          <SigilShelf
            run={run}
            data={data}
            lang={lang}
            empty={t.noEnv}
            card={(e, foot) => (
              <EnvCard data={data} env={instView(data, e)} owner="player" lang={lang}>
                {foot}
              </EnvCard>
            )}
            onBreak={(i, id) => act(() => R.breakSigil(run, data, i, id), 'rare_pull')}
          />
        </Modal>
      )}

      {preview?.foe &&
        (() => {
          const def = enemyDef(data, preview.foe.enemyId);
          const reachable = R.availableNodes(run).some((n) => n.id === preview.id);
          return (
            <Modal
              title={`${nodeIcon(preview)} ${nodeLabel(t, preview)} — ${t.floor} ${preview.floor}`}
              width={560}
              footer={
                <>
                  <button className="btn-stone" data-journey="preview-close" onClick={() => setPreview(null)}>
                    {t.close}
                  </button>
                  {reachable && (
                    <button
                      className="btn-gold"
                      data-journey="preview-go"
                      onClick={() => {
                        setPreview(null);
                        act(() => R.enterNode(run, data, preview.id), 'click');
                      }}
                    >
                      {t.go} →
                    </button>
                  )}
                </>
              }
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img
                    src={enemyArt(def)}
                    alt=""
                    style={{ width: 52, height: 52, borderRadius: 8, objectFit: 'cover', border: `2px solid ${preview.special ? SPECIAL_COLOR : '#ffd86b'}` }}
                  />
                  <div style={{ fontSize: 17, fontWeight: 900, color: '#ffe6b8' }}>{lang === 'vi' ? def.name_vi : def.name_en}</div>
                </div>
                <EnvList data={data} list={preview.foe.env} owner="enemy" lang={lang} title={t.foeEnv} empty={t.noEnv} />
              </div>
            </Modal>
          );
        })()}

      {offerReq && (
        <OfferModal
          data={data}
          idx={idx}
          lang={lang}
          t={t}
          offers={offerReq.offers}
          price={offerReq.priced ? (o) => (canPay(R.modOfferPrice(data, o)) ? cost(R.modOfferPrice(data, o)) : null) : undefined}
          onTake={offerReq.onTake}
          onInspect={setFocus}
          onClose={() => setOfferReq(null)}
        />
      )}

      {focus && focusEntry && (
        <Modal
          title={cardName(idx, focus.base, lang)}
          width={330}
          footer={
            <button className="btn-gold" data-journey="detail-close" onClick={() => setFocus(null)}>
              {t.close}
            </button>
          }
        >
          <div style={{ height: 285, display: 'flex' }}>
            <CardDetailPanel card={focusEntry} hideRarity modGlowTier={focusModGlow} language={lang} allowForbidden compactVertical modLines={modLines(data, focus, lang)} />
          </div>
        </Modal>
      )}

    </div>
  );
};
