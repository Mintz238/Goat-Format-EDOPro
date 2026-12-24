using System;
using System.Collections.Generic;
using System.Linq;
using YGOSharp.OCGWrapper.Enums;
using WindBot;
using WindBot.Game;
using WindBot.Game.AI;

namespace WindBot.Game.AI.Decks
{
    // The decks of the tournament players: every classic strategy of the format.
    // One bot, one deck: Plan() is how its owner plays it. The words used there are explained in BotKit.cs.

    /// <summary>Goat Control: sheep into the Thousand Eyes, Tsukuyomi to look again, patience until the Soldier comes.</summary>
    [Deck("GoatControl", "goat_control")]
    public class GoatControlBot : GoatBaseExecutor
    {
        public GoatControlBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.1; } }

        protected override void Plan()
        {
            PlayChaos();
            PlayGoats();
            PlayFlips();
            Keep(500, C.Scapegoat, C.Metamorphosis);
            Wish(300, C.AsuraPriest);
            Wish(500, C.AirknightParshath);
            WishSet(300, C.SpiritReaper);
            Fetch(C.MagicianOfFaith, () => Bot.Graveyard.Count(g => g.IsSpell()) >= 2 && !InHand(C.MagicianOfFaith));
            Fetch(C.SinisterSerpent, () => !InGrave(C.SinisterSerpent) && !InHand(C.SinisterSerpent));
            Fetch(C.Tsukuyomi, () => OwnUp(C.ThousandEyesRestrict) != null);
            Fetch(C.ExiledForce, () => FoePower() >= 2300);
            Fetch(C.DDWarriorLady, () => true);
        }
    }

    /// <summary>Chaos Turbo: Thunder Dragons fill the Graveyard, three Sorcerers and the Soldier hit from turn three on.</summary>
    [Deck("ChaosTurbo", "chaos_turbo")]
    public class ChaosTurboBot : GoatBaseExecutor
    {
        public ChaosTurboBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.8; } }

        protected override void Plan()
        {
            PlayChaos();
            PlayGoats();
            PlayFlips();
            Use(C.ThunderDragon, () => Card.Location == CardLocation.Hand);
            Keep(700, C.ChaosSorcerer);
            WishSet(500, C.DekoichiTheBattlechantedLocomotive);
            Fetch(C.MagicianOfFaith, () => !Bot.Graveyard.Any(g => g.HasAttribute(CardAttribute.Light)));
            Fetch(C.NightAssailant, () => true);
        }
    }

    /// <summary>Chaos Control: one card for one card, Solemn Judgment for the card that matters, chaos as the last word.</summary>
    [Deck("ChaosControl", "chaos_control")]
    public class ChaosControlBot : GoatBaseExecutor
    {
        public ChaosControlBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.2; } }

        protected override void Plan()
        {
            PlayChaos();
            PlayGoats();
            PlayFlips();
            Wish(300, C.KycooTheGhostDestroyer, C.BladeKnight);
            Wish(500, C.AirknightParshath);
            Keep(500, C.SolemnJudgment);
            Fetch(C.KycooTheGhostDestroyer, () => Enemy.Graveyard.Count(g => g.IsMonster()) >= 3);
            Fetch(C.DDWarriorLady, () => FoePower() >= 1900);
            Fetch(C.MagicianOfFaith, () => true);
        }
    }

    /// <summary>Reasoning and Monster Gate turn the Deck over until something huge falls out; Dimension Fusion calls the rest.</summary>
    [Deck("ReasoningGate", "reasoning_gate")]
    public class ReasoningGateBot : GoatBaseExecutor
    {
        public ReasoningGateBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.7; } }

        protected override void Plan()
        {
            Use(C.Reasoning, () => Room > 0);
            Use(C.MonsterGate, () => { ClientCard pay = Bot.GetMonsters().OrderBy(m => SacrificeCost(m, true)).FirstOrDefault(); return pay != null && (CardValue(pay) <= 1500 || pay.HasType(CardType.Token)) && Pick(pay); });
            Use(C.DimensionFusion, () => Bot.LifePoints > 2000 && ArmyBack(true));
            PlayChaos();
            PlayGoats();
            PlayTributes(C.Jinzo, C.AirknightParshath, C.BlowbackDragon);
            PlayJars(false);
            Rule(C.Metamorphosis, MetaNow);
            Rule(C.CardDestruction, () => Bot.Hand.Count(h => h.IsMonster() && h.Level >= 7) >= 1 && Bot.Hand.Count >= 3);
            Keep(-800, C.SacredPhoenixOfNephthys, C.DarkMagicianOfChaos); // too big for the hand, right for the Gate
            Keep(600, C.Reasoning, C.MonsterGate);
            Rule(C.GiantTrunade, () => Backs >= 1 && BestTurn(Enemy.GetMonsters()) >= 1500);
            Fetch(C.MagicianOfFaith, () => true);
        }
    }

    /// <summary>Warrior Toolbox: the right Warrior for every problem, one attack more every turn.</summary>
    [Deck("AntiMetaWarriors", "anti_meta_warriors")]
    public class AntiMetaWarriorsBot : GoatBaseExecutor
    {
        public AntiMetaWarriorsBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.7; } }

        protected override void Plan()
        {
            PlayWarriors();
            PlayChaos();
            Fetch(C.DDWarriorLady, () => FoePower() >= 1900 && !InHand(C.DDWarriorLady));
            Fetch(C.MysticSwordsmanLV2, () => Enemy.GetMonsters().Any(m => m.IsFacedown()) && !InHand(C.MysticSwordsmanLV2));
            Fetch(C.DonZaloog, () => Foes == 0);
            Fetch(C.BladeKnight, () => Bot.Hand.Count <= 2);
            Fetch(C.DDAssailant, () => true);
            Wish(C.MysticSwordsmanLV2, () => Enemy.GetMonsters().Any(m => m.IsFacedown()) ? 900 : -400);
            Wish(C.DonZaloog, () => Foes == 0 ? 700 : -100);
            Wish(C.BladeKnight, () => Bot.Hand.Count <= 2 ? 500 : 100);
            Rule(C.RoyalDecree, () => !Up(C.RoyalDecree) && (Duel.LastChainPlayer == 1 && Util.GetLastChainCard() != null && Util.GetLastChainCard().IsTrap() || BattleAhead() && Backs >= 2));
            Rule(C.SmashingGround, () => Foes == 1 && BattleAhead() && MyPower() >= 1500 || SmartDestroyOne(Enemy.GetMonsters().Where(m => m.IsFaceup()).OrderByDescending(m => m.Defense).FirstOrDefault()));
        }
    }

    /// <summary>Earth Beat: 1700 and more every turn, Giant Rat refills the field, Injection Lily when it counts.</summary>
    [Deck("EarthAggro", "earth_aggro")]
    public class EarthAggroBot : GoatBaseExecutor
    {
        public EarthAggroBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.6; } }
        protected override double CrashBonus(ClientCard c) { return base.CrashBonus(c) + (c.IsCode(C.GiantRat) ? 300 : 0); }

        protected override void Plan()
        {
            Wish(250, C.BerserkGorilla, C.EnragedBattleOx);
            Wish(C.InjectionFairyLily, () => Bot.LifePoints > 4000 && Foes > 0 ? 900 : 0);
            Rule(C.InjectionFairyLily, () => Bot.LifePoints > 2000 && (Enemy.BattlingMonster == null && Card.Attack + 3000 >= Enemy.LifePoints || Enemy.BattlingMonster != null && Enemy.BattlingMonster.GetDefensePower() >= Card.Attack));
            Rule(C.ChironTheMage, () => { ClientCard pay = Bot.Hand.Where(h => h.IsSpell()).OrderBy(CardValue).FirstOrDefault(); ClientCard t = Enemy.GetSpells().FirstOrDefault(); if (pay == null || t == null || CardValue(pay) > 2100) return false; AI.SelectCard(pay); AI.SelectNextCard(t); return true; });
            Rule(C.CreatureSwap, SwapForBetter);
            Fetch(C.InjectionFairyLily, () => Bot.LifePoints > 4500 && Foes > 0);
            Fetch(C.ExiledForce, () => FoePower() >= 2300);
            Fetch(C.MysticSwordsmanLV2, () => Enemy.GetMonsters().Any(m => m.IsFacedown()));
            Fetch(C.GiantRat, () => TheirTurn);
            Wish(C.MysticSwordsmanLV2, () => Enemy.GetMonsters().Any(m => m.IsFacedown()) ? 900 : -400);
        }
    }

    /// <summary>P.A.C.M.A.N.: turn down, flip up, every turn a card, a monster or 1000 points, behind walls nobody passes.</summary>
    [Deck("Pacman", "pacman")]
    public class PacmanBot : GoatBaseExecutor
    {
        public PacmanBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.4; } }
        protected override int SetLimit { get { return 5; } }

        protected override void Plan()
        {
            PlayBurn();
            PlayLock();
            PlayFlips();
            PlayTurners();
            Rule(C.SolemnJudgment, () => Bot.LifePoints >= 2000 && (SmartSolemn() || Duel.CurrentChain.Count > 0 && Duel.LastChainPlayer == 1 && Util.GetLastChainCard() != null && (CategoryOf(Util.GetLastChainCard()) & 2) != 0 && Bot.GetSpellCount() >= 2));
            WishSet(700, C.DesLacooda);
            WishSet(C.StealthBird, () => Enemy.LifePoints <= 4000 ? 900 : 500);
            WishSet(500, C.SpiritReaper);
            Fetch(C.DesLacooda, () => !Mine(C.DesLacooda));
            Fetch(C.StealthBird, () => true);
        }
    }

    /// <summary>Burn: count every point. Golem, Birds, Koalas and Just Desserts, and nobody attacks until it is over.</summary>
    [Deck("StallBurn", "stall_burn")]
    public class StallBurnBot : GoatBaseExecutor
    {
        public StallBurnBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.3; } }
        protected override int SetLimit { get { return 5; } }

        protected override void Plan()
        {
            PlayBurn();
            PlayLock();
            PlayFlips();
            Rule(C.Scapegoat, SheepNow);
            WishSet(400, C.SpiritReaper);
            Wish(-300, C.SpiritReaper);
            Keep(500, C.JustDesserts, C.SecretBarrel);
            Rule(C.OjamaTrio, () => TheirTurn && Enemy.GetMonsterCount() <= 2 && (Duel.Phase == DuelPhase.End || Ready(C.JustDesserts)));
            Fetch(C.DesKoala, () => Enemy.Hand.Count >= 4);
            Fetch(C.StealthBird, () => true);
            Flip(C.MorphingJar, () => Bot.Hand.Count <= 1);
        }
    }

    /// <summary>Empty Jar: it never attacks. Morphing Jar is flipped again and again until your Deck has no card left.</summary>
    [Deck("EmptyJar", "empty_jar")]
    public class EmptyJarBot : GoatBaseExecutor
    {
        public EmptyJarBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.5; } }
        protected override int SetLimit { get { return 5; } }

        protected override void Plan()
        {
            PlayJars(true);
            PlayFlips();
            PlayLock();
            Rule(C.CardDestruction, () => Enemy.Hand.Count >= 2 && Bot.Hand.Count >= 2 && !InHand(C.MorphingJar));
            Rule(C.Reload, () => !Bot.Hand.Any(h => h.IsCode(C.MorphingJar, C.CyberJar, C.BookOfTaiyou, C.TheShallowGrave)) && Bot.Hand.Count >= 3 && !Bot.GetMonsters().Any(m => m.IsCode(Jars)));
            Rule(C.SerialSpell, () => Duel.LastChainPlayer == 0 && Util.GetLastChainCard() != null && Util.GetLastChainCard().IsCode(C.CardDestruction, C.PotOfGreed));
            Rule(C.GiantTrunade, () => Backs >= 2);
            Rule(C.SwordsOfRevealingLight, LockNow);
            Never(C.SpellShieldType8);
            WishSet(1500, C.MorphingJar);
            WishSet(C.CyberJar, () => Foes > Mons ? 1300 : 500);
            Wish(-1500, C.MorphingJar, C.CyberJar);
            Wish(-600, C.ApprenticeMagician, C.Sangan);
            WishSet(500, C.ApprenticeMagician, C.Sangan);
            Rule(C.MagicianOfFaith, () => Pick(Bot.Graveyard.FirstOrDefault(g => g.IsCode(C.CardDestruction)) ?? Bot.Graveyard.FirstOrDefault(g => g.IsCode(C.BookOfTaiyou, C.TheShallowGrave, C.PotOfGreed, C.GracefulCharity)) ?? Bot.Graveyard.FirstOrDefault(g => g.IsSpell())));
            Fetch(C.MagicianOfFaith, () => true);
        }
    }

    /// <summary>Soul Control: take one of yours, Tribute it, and the Monarch destroys the next.</summary>
    [Deck("MonarchControl", "monarch_soul_control")]
    public class MonarchControlBot : GoatBaseExecutor
    {
        public MonarchControlBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override void Plan()
        {
            PlayTributes(C.AirknightParshath);
            PlayFlips();
            WishSet(600, C.GravekeepersSpy);
            WishSet(400, C.DekoichiTheBattlechantedLocomotive);
            Flip(C.GravekeepersSpy, () => Room > 0);
            Rule(C.BrainControl, () => Bot.LifePoints > 1500 && (Bot.Hand.Any(h => h.IsMonster() && h.Level >= 5) && Pick(BestFoe()) || SmartTakeControl(false)));
            Keep(700, C.ZaborgTheThunderMonarch, C.SoulExchange);
            Keep(-900, C.SinisterSerpent);
            Fetch(C.GravekeepersSpy, () => true);
            Fetch(C.OldVindictiveMagician, () => Foes > 0);
            Fetch(C.MagicianOfFaith, () => true);
        }
    }

    /// <summary>Rescue Cat: one small cat, two pandas, and Last Will starts it again. It wants to win this turn.</summary>
    [Deck("RescueCat", "rescue_cat_otk")]
    public class RescueCatBot : GoatBaseExecutor
    {
        public RescueCatBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.5; } }

        protected override void Plan()
        {
            PlayCat();
            Rule(C.GiantTrunade, () => Backs >= 1 && (InHand(C.RescueCat) || OwnUp(C.RescueCat) != null || BestTurn(Enemy.GetMonsters()) >= 2000));
            Rule(C.HeavyStorm, () => Backs >= 1 && (InHand(C.RescueCat) || StormNow()));
            Wish(250, C.BerserkGorilla, C.EnragedBattleOx);
            Wish(C.PitchBlackWarwolf, () => Backs >= 1 ? 400 : 100);
            Fetch(C.GiantRat, () => TheirTurn);
            Fetch(C.PitchBlackWarwolf, () => true);
        }
    }

    /// <summary>The library of Exodia: every Spell is a counter, three counters a card, five cards the end.</summary>
    [Deck("LibraryExodia", "library_exodia")]
    public class LibraryExodiaBot : GoatBaseExecutor
    {
        public LibraryExodiaBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.2; } }
        protected override int SetLimit { get { return 5; } }
        private bool Pick2(params int[] ids)
        {
            // two Spells to throw away, then the one to take back
            AI.SelectCard(Bot.Hand.Where(h => h.IsSpell() && h != Card).OrderBy(CardValue).Take(2).ToList());
            AI.SelectNextCard(ids);
            return true;
        }

        protected override void Plan()
        {
            PlayExodia();
            Use(C.RoyalMagicalLibrary);
            Use(C.ToonTableOfContents);
            Use(C.UpstartGoblin);
            Rule(C.ToonWorld, () => OwnUp(C.RoyalMagicalLibrary) != null && Bot.LifePoints > 3000);
            Rule(C.SpellReproduction, () => Bot.Hand.Count(h => h.IsSpell()) >= 3 && Bot.Graveyard.Any(g => g.IsCode(C.PotOfGreed, C.GracefulCharity)) && Pick2(C.PotOfGreed, C.GracefulCharity));
            Rule(C.Reload, () => Bot.Hand.Count >= 4 && PiecesHeld() <= 1 && !InHand(C.PotOfGreed));
            PlayLock();
            Rule(C.MessengerOfPeace, () => !Up(C.MessengerOfPeace));
            Rule(C.LevelLimitAreaB, () => !Up(C.LevelLimitAreaB));
            Rule(C.Scapegoat, SheepNow);
            Rule(C.Waboku, () => Attacker() != null && WorthStopping(Attacker()));
            Fetch(C.ToonTableOfContents, () => true);
            Keep(900, C.RoyalMagicalLibrary);
            Wish(C.RoyalMagicalLibrary, () => Behind() && Foes > 0 ? 800 : 1800);
            Wish(200, C.Sangan);
            Keep(-300, C.ToonWorld);
        }
    }

    /// <summary>Armed Samurai Ben Kei: collect weapons, blow the field empty, then six attacks in one turn.</summary>
    [Deck("BenKei", "ben_kei_otk")]
    public class BenKeiBot : GoatBaseExecutor
    {
        public BenKeiBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.6; } }

        protected override void Plan()
        {
            PlayBenKei();
            PlayWarriors();
            Fetch(C.ArmedSamuraiBenKei, () => !InHand(C.ArmedSamuraiBenKei));
            Fetch(C.MysticTomato, () => TheirTurn);
            Fetch(C.MatazaTheZapper, () => true);
            Wish(300, C.MysticTomato);
            EquipFirst(C.ArmedSamuraiBenKei, C.MatazaTheZapper);
            Flip(C.MorphingJar, () => Bot.Hand.Count <= 2);
            WishSet(C.MorphingJar, () => Bot.Hand.Count <= 3 ? 700 : 0);
        }
    }

    /// <summary>Skill Drain: giants with bad effects lose them, and so does everybody else.</summary>
    [Deck("SkillDrain", "skill_drain_beatdown")]
    public class SkillDrainBot : GoatBaseExecutor
    {
        public SkillDrainBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.6; } }

        protected override void Plan()
        {
            Use(C.SkillDrain, () => !Up(C.SkillDrain) && Bot.LifePoints > 2000 && (Mons > 0 || Enemy.GetMonsters().Any(m => m.IsFaceup() && m.HasType(CardType.Effect))));
            Wish(C.FusilierDragonTheDualModeBeast, () => Up(C.SkillDrain) ? 900 : Mine(C.SkillDrain) ? 300 : -100);
            Wish(C.GoblinAttackForce, () => Up(C.SkillDrain) ? 400 : 100);
            Wish(C.ZombyraTheDark, () => Up(C.SkillDrain) ? 300 : 100);
            Wish(C.GiantOrc, () => Up(C.SkillDrain) ? 300 : 0);
            Wish(C.ExiledForce, () => Up(C.SkillDrain) ? -900 : 0);
            Keep(900, C.SkillDrain);
            Keep(500, C.FusilierDragonTheDualModeBeast);
            Fetch(C.ExiledForce, () => FoePower() >= 2300 && !Up(C.SkillDrain));
            Fetch(C.MorphingJar, () => Bot.Hand.Count <= 1);
            Rule(C.BreakerTheMagicalWarrior, BreakerEffect);
        }
    }

    /// <summary>The Valley of the dead: Necrovalley first, Royal Tribute while the hand is empty, Spies call the guards.</summary>
    [Deck("Gravekeepers", "gravekeepers")]
    public class GravekeepersBot : GoatBaseExecutor
    {
        public GravekeepersBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override void Plan()
        {
            PlayKeepers();
            Keep(300, C.RoyalTribute, C.GravekeepersSpy);
            Wish(C.GravekeepersChief, () => InGrave(C.GravekeepersAssailant) || InGrave(C.GravekeepersSpearSoldier) ? 900 : 100);
            Rule(C.GravekeepersChief, () => Pick(Bot.Graveyard.Where(g => g.IsMonster() && g.HasSetcode(0x2e)).OrderByDescending(CardValue).FirstOrDefault()));
            Never(C.MonsterReborn);
            Rule(C.MagicianOfFaith, () => !Up(C.Necrovalley) && MagicianOfFaithEffect());
        }
    }

    /// <summary>Zoo: Bazoo eats the Graveyard and grows, and everything banished comes back for one last attack.</summary>
    [Deck("ZooBeastdown", "zoo_beastdown")]
    public class ZooBeastdownBot : GoatBaseExecutor
    {
        public ZooBeastdownBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.6; } }
        protected override double CrashBonus(ClientCard c) { return base.CrashBonus(c) + (c.IsCode(C.GiantRat) ? 300 : 0); }

        protected override void Plan()
        {
            PlayDimension();
            Wish(C.BazooTheSoulEater, () => 300 * Math.Min(3, GraveCount(g => g.IsMonster())));
            Wish(250, C.BerserkGorilla, C.EnragedBattleOx);
            Wish(C.PitchBlackWarwolf, () => Backs >= 1 ? 400 : 100);
            Keep(400, C.BazooTheSoulEater);
            Rule(C.ChironTheMage, () => { ClientCard pay = Bot.Hand.Where(h => h.IsSpell()).OrderBy(CardValue).FirstOrDefault(); ClientCard t = Enemy.GetSpells().FirstOrDefault(); if (pay == null || t == null || CardValue(pay) > 2100) return false; AI.SelectCard(pay); AI.SelectNextCard(t); return true; });
            Fetch(C.ExiledForce, () => FoePower() >= 2300);
            Fetch(C.GiantRat, () => TheirTurn);
            Fetch(C.ChironTheMage, () => true);
        }
    }

    /// <summary>Flip Control: Tsukuyomi turns the same flip monsters down again, Time Seal takes your draw.</summary>
    [Deck("FlipControl", "flip_control")]
    public class FlipControlBot : GoatBaseExecutor
    {
        public FlipControlBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.1; } }

        protected override void Plan()
        {
            PlayFlips();
            PlayGoats();
            PlayChaos();
            Rule(C.TimeSeal, () => TheirTurn && (Duel.Phase == DuelPhase.End || Duel.Phase == DuelPhase.Draw));
            Wish(C.Tsukuyomi, () => Bot.GetMonsters().Any(m => m.IsFaceup() && m.HasType(CardType.Flip)) || OwnUp(C.ThousandEyesRestrict) != null && Foes > 0 ? 900 : Foes > 0 ? 100 : -300);
            Rule(C.Tsukuyomi, () => Pick(OwnUp(C.ThousandEyesRestrict) != null && Foes > 0 ? OwnUp(C.ThousandEyesRestrict) : null)
                || Pick(Bot.GetMonsters().Where(m => m.IsFaceup() && m.IsCode(C.MagicianOfFaith, C.NightAssailant, C.DekoichiTheBattlechantedLocomotive, C.MaskOfDarkness, C.GravekeepersSpy)).OrderBy(m => m.IsCode(C.MagicianOfFaith) ? 0 : 1).FirstOrDefault())
                || TsukuyomiEffect());
            WishSet(500, C.GravekeepersSpy, C.DekoichiTheBattlechantedLocomotive);
            Flip(C.GravekeepersSpy, () => Room > 0);
            Fetch(C.Tsukuyomi, () => !InHand(C.Tsukuyomi));
            Fetch(C.MagicianOfFaith, () => true);
            Fetch(C.GravekeepersSpy, () => true);
        }
    }

    /// <summary>Strike Ninja: gone when you aim at him, back at the end of the turn, and the whole banished army with him.</summary>
    [Deck("NinjaShift", "strike_ninja_shift")]
    public class NinjaShiftBot : GoatBaseExecutor
    {
        public NinjaShiftBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override void Plan()
        {
            PlayDimension();
            PlayChaos();
            PlayWarriors();
            Wish(C.StrikeNinja, () => GraveCount(g => g.HasAttribute(CardAttribute.Dark)) >= 2 ? 700 : 200);
            Wish(C.DonZaloog, () => Foes == 0 ? 700 : 0);
            WishSet(C.SpiritReaper, () => Behind() ? 600 : 200);
            Wish(C.SpiritReaper, () => Foes == 0 && Enemy.Hand.Count > 0 ? 700 : -300);
            Fetch(C.DDScoutPlane, () => TheirTurn && Mine(C.StrikeNinja));
            Fetch(C.SpiritReaper, () => TheirTurn && Behind());
            Fetch(C.StrikeNinja, () => !Mine(C.StrikeNinja));
            Fetch(C.DonZaloog, () => Foes == 0);
            Fetch(C.MysticTomato, () => TheirTurn);
        }
    }

    /// <summary>Dimension Fusion Chaos: Sorcerers and Bazoo banish what they eat, then one Spell brings all of it back.</summary>
    [Deck("DimensionChaos", "dimension_fusion_chaos")]
    public class DimensionChaosBot : GoatBaseExecutor
    {
        public DimensionChaosBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.7; } }

        protected override void Plan()
        {
            PlayChaos();
            PlayDimension();
            PlayFlips();
            Use(C.ThunderDragon, () => Card.Location == CardLocation.Hand);
            Wish(C.BazooTheSoulEater, () => 300 * Math.Min(3, GraveCount(g => g.IsMonster())));
            WishSet(700, C.MagicalMerchant);
            Keep(700, C.DimensionFusion);
            Rule(C.GiantTrunade, () => Backs >= 1 && (InHand(C.DimensionFusion) && Bot.Banished.Count(b => b.IsMonster()) >= 2 || BestTurn(Enemy.GetMonsters()) >= 2000));
            Fetch(C.MagicianOfFaith, () => true);
        }
    }

    /// <summary>Relinquished takes your monster and wears it; Tsukuyomi makes it hungry again; chaos follows.</summary>
    [Deck("RitualChaos", "relinquished_ritual_chaos")]
    public class RitualChaosBot : GoatBaseExecutor
    {
        public RitualChaosBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1; } }

        protected override void Plan()
        {
            PlayChaos();
            PlayRelinquished();
            PlayGoats();
            PlayFlips();
            Rule(C.Tsukuyomi, () => Pick(OwnUp(C.Relinquished) != null && OwnUp(C.Relinquished).EquipCards.Count > 0 && Foes > 0 ? OwnUp(C.Relinquished) : null) || TsukuyomiEffect());
            Rule(C.Metamorphosis, () => OwnUp(C.Relinquished) != null && OwnUp(C.Relinquished).EquipCards.Count > 0 && !Bot.GetMonsters().Any(m => m.HasType(CardType.Token)) ? false : MetaNow());
            Keep(500, C.Relinquished);
            Fetch(C.MagicianOfFaith, () => InGrave(C.BlackIllusionRitual));
        }
    }
}
