using System;
using System.Collections.Generic;
using System.Linq;
using YGOSharp.OCGWrapper.Enums;
using WindBot;
using WindBot.Game;
using WindBot.Game.AI;

namespace WindBot.Game.AI.Decks
{
    // The duelists of the later campaigns and of the Duel Academy.
    // One bot, one deck: Plan() is how its owner plays it. The words used there are explained in BotKit.cs.

    /// <summary>Everything is a trap: Apophis stands up from the back row, the Sphinx sends the field home, Solemn Judgment says no.</summary>
    [Deck("Odion", "odion")]
    public class OdionBot : GoatBaseExecutor
    {
        public OdionBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.3; } }
        protected override int SetLimit { get { return 5; } }

        protected override void Plan()
        {
            PlayFlips();
            PlayTurners();
            Use(C.EmbodimentOfApophis, ApophisNow);
            Rule(C.SwordsOfRevealingLight, () => Foes > 0 && Behind() && LockNow());
            Rule(C.TrapDustshoot, () => true);
            Rule(C.Tsukuyomi, TsukuyomiEffect);
            Wish(-600, C.Tsukuyomi);
            Keep(500, C.GuardianSphinx, C.SolemnJudgment);
            Keep(300, C.EmbodimentOfApophis);
        }

        // only in a Main Phase: in mine to attack at once, in theirs as a wall in front of an empty field
        private bool ApophisNow()
        {
            if (Room == 0 || Duel.CurrentChain.Any(c => c.Controller == 0)) return false;
            if (Util.IsChainTarget(Card)) return true;
            if (TheirTurn) return true; // it did not cost my Summon and attacks next turn
            return BattleAhead() && FoePower() < 1600 && (Mons == 0 || !Enemy.GetMonsters().Any(m => m.IsFacedown()));
        }
    }

    /// <summary>The gravekeeper of the future: Mudora grows, Keldo and Soul Release empty your Graveyard, tributes are punished.</summary>
    [Deck("Ishizu", "ishizu")]
    public class IshizuBot : GoatBaseExecutor
    {
        public IshizuBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return SanctuaryUp() ? 0.7 : 1.1; } }
        protected override double CrashBonus(ClientCard c) { return base.CrashBonus(c) + (c.IsCode(C.Agido) && GraveCount(g => g.HasRace(CardRace.Fairy)) >= 3 ? 400 : 0); }

        protected override void Plan()
        {
            PlayTributes(C.AirknightParshath);
            Use(C.TheSanctuaryInTheSky, () => FieldSpellEffect() && Bot.Hand.Concat(Bot.GetMonsters()).Count(c => c.IsMonster() && c.HasRace(CardRace.Fairy)) >= 1);
            Rule(C.SoulRelease, () =>
            {
                // what they could still use: light and dark for chaos, big bodies, flip Spells
                List<ClientCard> worst = Enemy.Graveyard.Where(g => g.IsMonster() || g.IsCode(C.PotOfGreed, C.GracefulCharity)).OrderByDescending(CardValue).Take(5).ToList();
                if (worst.Count < 3) return false;
                AI.SelectCard(worst);
                return true;
            });
            Rule(C.Keldo, () => { AI.SelectCard(Enemy.Graveyard.OrderByDescending(CardValue).Take(2).ToList()); return true; });
            Rule(C.BlastHeldByATribute, () => TheirTurn);
            Wish(C.Mudora, () => 150 * GraveCount(g => g.IsMonster() && g.HasRace(CardRace.Fairy)));
            WishSet(C.Kelbek, () => Behind() ? 500 : 0);
            WishSet(200, C.CobraJar, C.Mudora);
            Wish(500, C.AirknightParshath);
            Keep(-300, C.Zolga, C.Agido);
        }
    }

    /// <summary>Every healed point burns: Fire Princess with Solemn Wishes and Darklord Marie, Cannon Soldier for the rest.</summary>
    [Deck("Rebecca", "rebecca")]
    public class RebeccaBot : GoatBaseExecutor
    {
        public RebeccaBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return OwnUp(C.FirePrincess) != null ? 1.5 : 1.2; } }
        protected override int SetLimit { get { return 5; } }

        protected override void Plan()
        {
            PlayBurn();
            PlayLock();
            Use(C.SolemnWishes, () => !Up(C.SolemnWishes) || OwnUp(C.FirePrincess) != null);
            Rule(C.Scapegoat, SheepNow);
            Rule(C.EmergencyProvisions, () => OwnUp(C.FirePrincess) != null && Enemy.LifePoints <= 500 || Bot.LifePoints <= 1500 && Bot.GetSpellCount() >= 2 && Attacker() != null || Util.IsChainTarget(Card) || Duel.LastChainPlayer == 1 && Bot.GetSpells().Any(s => s != Card && Util.IsChainTarget(s)));
            Rule(C.MystikWok, () => OwnUp(C.FirePrincess) != null && Enemy.LifePoints <= 500 && Pick(Bot.GetMonsters().OrderBy(CardValue).FirstOrDefault()) || Attacker() != null && Bot.BattlingMonster != null && !Bot.BattlingMonster.IsCode(C.FirePrincess) && Attacker().Attack > Bot.BattlingMonster.GetDefensePower() && Pick(Bot.BattlingMonster));
            Keep(700, C.FirePrincess);
            Keep(-1200, C.DarklordMarie);             // she heals from the Graveyard
            Wish(C.FirePrincess, () => 400 + 200 * GraveCount(g => g.IsCode(C.DarklordMarie)) + (Up(C.SolemnWishes) ? 500 : 0));
            WishSet(400, C.NimbleMomonga);
            Fetch(C.NimbleMomonga, () => true);
        }
    }

    /// <summary>The dice of another dimension: Strike Ninja and Scout Planes step out, Dimension Fusion brings the army back.</summary>
    [Deck("Duke", "duke")]
    public class DukeBot : GoatBaseExecutor
    {
        public DukeBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.8; } }

        protected override void Plan()
        {
            PlayDimension();
            PlayWarriors();
            Rule(C.GracefulDice, () => BattleBoost(300, 300));
            Rule(C.SkullDice, () => Attacker() != null && Bot.BattlingMonster != null && Attacker().Attack - Bot.BattlingMonster.GetDefensePower() is int d && d > 0 && d <= 400);
            Wish(C.StrikeNinja, () => GraveCount(g => g.HasAttribute(CardAttribute.Dark)) >= 2 ? 600 : 100);
            Wish(C.DonZaloog, () => Foes == 0 ? 700 : 0);
            Wish(C.BladeKnight, () => Bot.Hand.Count <= 2 ? 400 : 100);
            Fetch(C.StrikeNinja, () => !Mine(C.StrikeNinja) && GraveCount(g => g.HasAttribute(CardAttribute.Dark)) >= 2);
            Fetch(C.DDAssailant, () => FoePower() >= 1800);
            Fetch(C.DonZaloog, () => Foes == 0);
            Fetch(C.DDScoutPlane, () => TheirTurn && Mine(C.StrikeNinja));
            Fetch(C.StrikeNinja, () => true);
        }
    }

    /// <summary>Masks: Skill Drain wakes the giants, the Accursed Mask binds yours, Mask of Restrict forbids every Tribute.</summary>
    [Deck("Lumis", "lumis")]
    public class LumisBot : GoatBaseExecutor
    {
        public LumisBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.8; } }

        protected override void Plan()
        {
            Use(C.SkillDrain, () => !Up(C.SkillDrain) && Bot.LifePoints > 2500 && (Bot.GetMonsters().Any(m => m.IsCode(C.FusilierDragonTheDualModeBeast, C.GiantOrc)) || Enemy.GetMonsters().Any(m => m.IsFaceup() && m.HasType(CardType.Effect))));
            Use(C.MaskOfRestrict, () => !Up(C.MaskOfRestrict) && (TheirTurn || Bot.Hand.All(h => !h.IsMonster() || h.Level <= 4 || h.IsCode(C.FusilierDragonTheDualModeBeast))));
            Rule(C.MaskOfTheAccursed, () => { ClientCard t = Enemy.GetMonsters().Where(m => m.IsFaceup() && MayAttack(m, 1) && m.EquipCards.Count == 0).OrderByDescending(m => m.Attack).FirstOrDefault(); return t != null && (t.Attack > MyPower() || !Combos) && Pick(t); });
            Rule(C.MaskOfBrutality, () => Bot.LifePoints > 3000 && BattleAhead() && EquipBestBotMonster());
            Rule(C.MaskOfDispel, () => Pick(Enemy.GetSpells().FirstOrDefault(s => s.IsFaceup() && s.IsSpell() && s.HasType(CardType.Continuous | CardType.Field | CardType.Equip))));
            Rule(C.CursedSealOfTheForbiddenSpell, () => Duel.LastChainPlayer == 1 && Bot.Hand.Any(h => h.IsSpell()));
            Wish(C.FusilierDragonTheDualModeBeast, () => Up(C.SkillDrain) ? 1500 : Ready(C.SkillDrain) ? 700 : -200);
            Wish(C.GiantOrc, () => Up(C.SkillDrain) ? 700 : 200);
            Keep(700, C.SkillDrain);
            Keep(400, C.FusilierDragonTheDualModeBeast);
        }
    }

    /// <summary>Power: Kaiser Sea Horse pays for a Blue-Eyes alone, the Flute calls two, Burst Stream clears the field.</summary>
    [Deck("Kaiba", "kaiba")]
    public class KaibaBot : GoatBaseExecutor
    {
        public KaibaBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.7; } }

        protected override void Plan()
        {
            Use(C.TheFluteOfSummoningDragon, () => { List<ClientCard> two = Bot.Hand.Where(c => c.HasRace(CardRace.Dragon) && c.IsMonster()).OrderByDescending(c => c.Attack).Take(2).ToList(); if (OwnUp(C.LordOfD) == null || two.Count == 0 || Room == 0) return false; AI.SelectCard(two); return true; });
            PlayDragons();
            PlayFusion(new[] { C.KingDragun, C.LordOfD, C.KingOfTheSwamp });
            Rule(C.Polymerization, () => OwnUp(C.LordOfD) != null || !InHand(C.TheFluteOfSummoningDragon));
            Rule(C.BurstStreamOfDestruction, () => OwnUp(C.BlueEyesWhiteDragon) != null && (Foes >= 2 || Foes == 1 && FoePower() >= 3000 || Foes >= 1 && !BattleAhead()));
            Rule(C.StampingDestruction, StampingDestructionEffect);
            Wish(C.KaiserSeaHorse, () => InHand(C.BlueEyesWhiteDragon) ? 1000 : 100);
            Wish(C.BlueEyesWhiteDragon, () => OwnUp(C.KaiserSeaHorse) != null ? 1500 : 500);
            Keep(C.BlueEyesWhiteDragon, () => Ready(C.KaiserSeaHorse) || InHand(C.TheFluteOfSummoningDragon) ? 900 : 200);
            Keep(700, C.KaiserSeaHorse);
            Keep(-500, C.TwinHeadedBehemoth);
            Wish(200, C.LusterDragon, C.SpearDragon);
            Keep(-300, C.DeckDevastationVirus);
        }
    }

    /// <summary>The heart of the cards: the Skilled ones become the Dark Magician, and he becomes the Magician of Chaos.</summary>
    [Deck("Yugi", "yugi")]
    public class YugiBot : GoatBaseExecutor
    {
        public YugiBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override void Plan()
        {
            PlayMagicians();
            PlayGoats();
            PlayFlips();
            PlayFusion(new[] { C.DarkPaladin, C.DarkMagician, C.BusterBlader });
            Keep(700, C.DarkMagicianOfChaos);
            Rule(C.DarkPaladin, () => Duel.LastChainPlayer == 1 && Bot.Hand.Count > 0);
            Wish(C.BusterBlader, () => Enemy.GetMonsters().Concat(Enemy.Graveyard).Count(m => m.HasRace(CardRace.Dragon)) * 300);
            Wish(300, C.BreakerTheMagicalWarrior);
            Fusions(C.DarkPaladin);
            Fetch(C.MagicianOfFaith, () => true);
        }
    }

    /// <summary>Grandfather's treasure: hide behind walls, draw, and collect the five pieces of Exodia.</summary>
    [Deck("Solomon", "solomon")]
    public class SolomonBot : GoatBaseExecutor
    {
        public SolomonBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.6; } }
        protected override int SetLimit { get { return 5; } }

        protected override void Plan()
        {
            PlayExodia();
            PlayLock();
            PlayJars(false);
            Rule(C.Scapegoat, SheepNow);
            Rule(C.Waboku, () => Attacker() != null && WorthStopping(Attacker()));
            Flip(C.MorphingJar, () => Bot.Hand.Count <= 2 && PiecesHeld() == 0);
            WishSet(600, C.SpiritReaper);
            Wish(-600, C.SpiritReaper);
            WishSet(C.CyberJar, () => Foes >= 2 ? 700 : 0);
        }
    }

    /// <summary>The Millennium scales: flip effects twice with Tsukuyomi, Book of Taiyou and Desert Sunlight, chaos at the end.</summary>
    [Deck("Shadi", "shadi")]
    public class ShadiBot : GoatBaseExecutor
    {
        public ShadiBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override void Plan()
        {
            PlayChaos();
            PlayGoats();
            PlayFlips();
            PlayJars(false);
            Wish(600, C.AirknightParshath);
            WishSet(400, C.MagicalMerchant);
            Fetch(C.MagicianOfFaith, () => Bot.Graveyard.Any(g => g.IsSpell()));
            Fetch(C.NightAssailant, () => Foes > 0);
            Fetch(C.MysticTomato, () => TheirTurn);
        }
    }

    /// <summary>Kaiba without mercy: the White Dragon Ritual turns into a Blue-Eyes, chaos and other dimensions wait behind.</summary>
    [Deck("KaibaMaster", "kaiba_master")]
    public class KaibaMasterBot : GoatBaseExecutor
    {
        public KaibaMasterBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.8; } }

        protected override void Plan()
        {
            PlayChaos();
            PlayDragons();
            PlayDimension();
            PlayFusion(new[] { C.KingDragun, C.LordOfD, C.KingOfTheSwamp });
            Rule(C.WhiteDragonRitual, () => true);
            Rule(C.PaladinOfWhiteDragon, () => Context != SelectContext.Idle || !BattleAhead() || Foes == 0 || FoePower() >= 1900);
            Rule(C.BurstStreamOfDestruction, () => OwnUp(C.BlueEyesWhiteDragon) != null && (Foes >= 2 || Foes == 1 && FoePower() >= 3000));
            Fetch(C.WhiteDragonRitual, () => InHand(C.PaladinOfWhiteDragon) && !InHand(C.WhiteDragonRitual));
            Fetch(C.PaladinOfWhiteDragon, () => !InHand(C.PaladinOfWhiteDragon));
            Fetch(C.BlueEyesWhiteDragon, () => true);
            Fetch(C.MaskedDragon, () => TheirTurn);
            Wish(500, C.ManjuOfTheTenThousandHands);
            Wish(300, C.KaiserGlider);
            Keep(C.WhiteDragonRitual, () => InHand(C.PaladinOfWhiteDragon) ? 900 : 200);
            Keep(-300, C.BlueEyesWhiteDragon);         // it is called from the hand or the Deck, never wanted in a bad hand
            Keep(-300, C.DeckDevastationVirus);
        }
    }

    /// <summary>The king of games plays Goat Control: sheep, Metamorphosis, the Thousand Eyes, and the Black Luster Soldier.</summary>
    [Deck("YugiMaster", "yugi_master")]
    public class YugiMasterBot : GoatBaseExecutor
    {
        public YugiMasterBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.1; } }

        protected override void Plan()
        {
            PlayChaos();
            PlayGoats();
            PlayMagicians();
            PlayFlips();
            Rule(C.Metamorphosis, MetaNow);
            Keep(400, C.Scapegoat, C.Metamorphosis);
            Keep(700, C.DarkMagicianOfChaos);
            Fetch(C.MagicianOfFaith, () => Bot.Graveyard.Count(g => g.IsSpell()) >= 2);
            Fetch(C.SinisterSerpent, () => !InGrave(C.SinisterSerpent) && !InHand(C.SinisterSerpent));
            Fetch(C.Tsukuyomi, () => OwnUp(C.ThousandEyesRestrict) != null);
        }
    }

    /// <summary>The formula: Horus climbs from Level 4 to 8 and forbids Spells, Royal Decree forbids Traps.</summary>
    [Deck("Misawa", "misawa")]
    public class MisawaBot : GoatBaseExecutor
    {
        public MisawaBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override void Plan()
        {
            PlayLevels();
            PlayFlips();
            PlayRemoval();
            Rule(C.RoyalDecree, () => !Up(C.RoyalDecree) && (OwnUp(C.HorusTheBlackFlameDragonLV6) != null || OwnUp(C.HorusTheBlackFlameDragonLV8) != null || OwnUp(C.HorusTheBlackFlameDragonLV4) != null && BattleAhead() || Duel.LastChainPlayer == 1));
            // a Horus is never the price of the next one, nor of Jinzo
            Func<bool> payer = () => Bot.GetMonsters().Any(m => !m.IsCode(C.HorusTheBlackFlameDragonLV4, C.HorusTheBlackFlameDragonLV6, C.HorusTheBlackFlameDragonLV8, C.Jinzo));
            Wish(C.HorusTheBlackFlameDragonLV6, () => payer() ? 700 : OwnUp(C.HorusTheBlackFlameDragonLV4) != null ? 300 : No);
            Wish(C.Jinzo, () => payer() ? 500 + 200 * Backs : No);
            Keep(C.HorusTheBlackFlameDragonLV6, () => OwnUp(C.HorusTheBlackFlameDragonLV6) != null ? 2500 : 600);
            Keep(C.HorusTheBlackFlameDragonLV8, () => OwnUp(C.HorusTheBlackFlameDragonLV8) != null ? 4000 : -700);
            Keep(600, C.HorusTheBlackFlameDragonLV4);
            Rule(C.SmashingGround, () => OwnUp(C.HorusTheBlackFlameDragonLV4) != null && BattleAhead() && Foes >= 2 || WorthACard(HighestDefense()));
            EquipFirst(C.HorusTheBlackFlameDragonLV4, C.HorusTheBlackFlameDragonLV6);
            Fetch(C.HorusTheBlackFlameDragonLV4, () => !Ready(C.HorusTheBlackFlameDragonLV4));
            Fetch(C.MagicianOfFaith, () => true);
        }
    }

    /// <summary>Armed Dragons grow every Standby Phase, X, Y and Z come together, and the Ojamas get in your way.</summary>
    [Deck("Manjoume", "manjoume")]
    public class ManjoumeBot : GoatBaseExecutor
    {
        public ManjoumeBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override void Plan()
        {
            PlayLevels();
            Call(C.XYZDragonCannon);
            PlayFusion(new[] { C.OjamaKing, C.OjamaBlack, C.OjamaGreen, C.OjamaYellow });
            Use(C.OjamaDeltaHurricane, () => Foes + Backs > 0);
            Rule(C.OjamaTrio, () => TheirTurn && Enemy.GetMonsterCount() <= 3 && Duel.Phase == DuelPhase.End);
            Rule(C.XYZDragonCannon, () => { ClientCard t = Enemy.GetMonsters().OrderByDescending(CardValue).FirstOrDefault() ?? Enemy.GetSpells().FirstOrDefault(); ClientCard pay = Bot.Hand.OrderBy(h => SacrificeCost(h, false)).FirstOrDefault(); if (t == null || pay == null) return false; AI.SelectCard(pay); AI.SelectNextCard(t); return true; });
            Func<int> parts = () => new[] { C.XHeadCannon, C.YDragonHead, C.ZMetalTank }.Count(Mine);
            Wish(C.XHeadCannon, () => 100 + 400 * parts());
            Wish(C.YDragonHead, () => 400 * parts());
            Wish(C.ZMetalTank, () => 400 * parts());
            Never(C.XHeadCannon, C.YDragonHead, C.ZMetalTank); // no Union equips: the three must stand side by side
            Keep(-500, C.OjamaBlack, C.OjamaGreen, C.OjamaYellow);
            Fetch(C.ArmedDragonLV3, () => !Ready(C.ArmedDragonLV3) && !Mine(C.ArmedDragonLV5));
            Fetch(C.MaskedDragon, () => true);
            WishSet(300, C.MaskedDragon);
        }
    }

    /// <summary>Ancient Gears: no Spell or Trap may answer their attack; Soul Exchange pays for the Golem with your own monster.</summary>
    [Deck("Chronos", "chronos")]
    public class ChronosBot : GoatBaseExecutor
    {
        public ChronosBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.8; } }

        protected override void Plan()
        {
            PlayTributes(C.AncientGearGolem, C.AncientGearBeast, C.Jinzo);
            PlayMachines();
            PlayFlips();
            Rule(C.SoulExchange, () => { ClientCard t = Enemy.GetMonsters().OrderByDescending(CardValue).FirstOrDefault(); if (t == null || _exchangeTurn == Duel.Turn || !Bot.Hand.Any(h => h.IsCode(C.AncientGearGolem, C.AncientGearBeast, C.Jinzo) && (h.Level <= 6 || Mons >= 1))) return false; _exchangeTurn = Duel.Turn; return Pick(t); });
            Wish(900, C.AncientGearGolem);
            Wish(C.AncientGearSoldier, () => Backs >= 2 ? 300 : 0);
            Keep(600, C.AncientGearGolem, C.Jinzo);
            Wish(-300, C.CyberJar);
            EquipFirst(C.AncientGearGolem, C.AncientGearBeast);
        }
    }

    /// <summary>Elemental HEROES: two in the hand, Polymerization, and Flame Wingman or Thunder Giant is there.</summary>
    [Deck("Judai", "judai")]
    public class JudaiBot : GoatBaseExecutor
    {
        public JudaiBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.8; } }

        protected override void Plan()
        {
            PlayFusion(new[] { C.ElementalHEROFlameWingman, C.ElementalHEROAvian, C.ElementalHEROBurstinatrix }, new[] { C.ElementalHEROThunderGiant, C.ElementalHEROSparkman, C.ElementalHEROClayman });
            Use(C.Polymerization, () => true);
            Use(C.ElementalHEROThunderGiant, () => { ClientCard t = Enemy.GetMonsters().Where(m => m.IsFaceup() && m.BaseAttack <= 2400).OrderByDescending(CardValue).FirstOrDefault(); ClientCard pay = Bot.Hand.OrderBy(h => SacrificeCost(h, false)).FirstOrDefault(); if (t == null || pay == null || Combos && CardValue(t) < 1500 && !WinsWithout(t)) return false; AI.SelectCard(pay); AI.SelectNextCard(t); return true; });
            Fusions(C.ElementalHEROThunderGiant, C.ElementalHEROFlameWingman);
            PlayWarriors();
            PlayFlips();
            Fetch(C.ElementalHEROSparkman, () => !InHand(C.ElementalHEROSparkman));
            Keep(-900, C.SinisterSerpent);
            Keep(-300, C.WingedKuriboh);
            Rule(C.WingedKuriboh, () => true);
            WishSet(200, C.WingedKuriboh);
        }
    }
}
