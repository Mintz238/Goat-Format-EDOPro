using System;
using System.Collections.Generic;
using System.Linq;
using YGOSharp.OCGWrapper.Enums;
using WindBot;
using WindBot.Game;
using WindBot.Game.AI;

namespace WindBot.Game.AI.Decks
{
    // The enemies that only the Journey has.
    // One bot, one deck: Plan() is how its owner plays it. The words used there are explained in BotKit.cs.

    /// <summary>The Phantom Duelist: every forbidden card at once. Clear the field, take what is left, finish quickly.</summary>
    [Deck("PhantomDuelist", "phantom_duelist")]
    public class PhantomDuelistBot : GoatBaseExecutor
    {
        public PhantomDuelistBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.8; } }

        protected override void Plan()
        {
            PlayChaos();
            PlayGoats();
            PlayFlips();
            Rule(C.Raigeki, () => Foes >= 2 || Foes == 1 && (BestTurn(new List<ClientCard>()) >= Enemy.LifePoints * 0.45 || FoePower() >= 2300));
            Rule(C.HarpiesFeatherDuster, () => Backs >= 2 || Backs == 1 && BestTurn(Enemy.GetMonsters()) >= 700);
            Keep(700, C.DarkMagicianOfChaos, C.MonsterReborn, C.Raigeki);
            Keep(400, C.VampireLord);
            Wish(C.Jinzo, () => 600 + 200 * Backs);
            Wish(500, C.VampireLord, C.AirknightParshath);
            Fetch(C.MagicianOfFaith, () => Bot.Graveyard.Any(g => g.IsCode(C.Raigeki, C.PotOfGreed, C.GracefulCharity, C.MonsterReborn, C.ChangeOfHeart)));
            Fetch(C.DDWarriorLady, () => FoePower() >= 1900);
            Fetch(C.ExiledForce, () => true);
        }
    }

    /// <summary>The Shadow plays the deck of your last won run, whatever it was: it knows every strategy and looks for the cards.</summary>
    [Deck("Shadow", "shadow")]
    public class ShadowBot : GoatBaseExecutor
    {
        public ShadowBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override void Plan()
        {
            PlayDragons();
            PlayZombies();
            PlayWarriors();
            PlayToons();
            PlayRelinquished();
            PlaySea();
            PlayHarpies();
            PlayKeepers();
            PlayMachines();
            PlayMagicians();
            PlayFiends();
            PlayLevels();
            PlayCat();
            PlayTributes(C.Jinzo, C.AirknightParshath, C.DarkRulerHaDes);
            PlayDimension();
            PlayGoats();
            PlayFlips();
            PlayBurn();
            PlayLock();
            PlayJars(false);
            PlayExodia();
            PlayFusion(new[] { C.ElementalHEROFlameWingman, C.ElementalHEROAvian, C.ElementalHEROBurstinatrix }, new[] { C.ElementalHEROThunderGiant, C.ElementalHEROSparkman, C.ElementalHEROClayman },
                new[] { C.DarkPaladin, C.DarkMagician, C.BusterBlader }, new[] { C.ThousandDragon, C.TimeWizard, C.BabyDragon });
            PlayChaos();
            Wish(C.BazooTheSoulEater, () => 300 * Math.Min(3, GraveCount(g => g.IsMonster())));
            Use(C.TheSanctuaryInTheSky, () => FieldSpellEffect() && Bot.Hand.Concat(Bot.GetMonsters()).Any(c => c.IsMonster() && c.HasRace(CardRace.Fairy)));
            Rule(C.SkillDrain, () => !Up(C.SkillDrain) && Bot.LifePoints > 2000 && Bot.GetMonsters().Count(m => m.HasType(CardType.Effect)) <= Enemy.GetMonsters().Count(m => m.IsFaceup() && m.HasType(CardType.Effect)));
        }
    }

    /// <summary>Bandit Keith at the table: every card tosses a coin, and he only plays when losing the toss is affordable.</summary>
    [Deck("KeithGambler", "keith_gambler")]
    public class KeithGamblerBot : GoatBaseExecutor
    {
        public KeithGamblerBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.5; } }
        protected override double CrashBonus(ClientCard c) { return base.CrashBonus(c) + (c.IsCode(C.SasukeSamurai4) && Foes > 0 ? 600 : c.IsCode(C.Kryuel) && Foes > 0 ? 350 : 0); }

        protected override void Plan()
        {
            PlayMachines();
            Rule(C.TimeWizard, TimeRoulette);
            Rule(C.AbareUshioni, () => Bot.LifePoints > 1000 && (Enemy.LifePoints <= 1000 || Bot.LifePoints >= Enemy.LifePoints - 500));
            Rule(C.SandGambler, () => Foes > Mons);
            Rule(C.GoddessOfWhim, () => BattleAhead() && Foes == 0);
            Rule(C.RouletteBarrel, () => Foes > 0);
            Rule(C.FiendComedian, () => Enemy.Graveyard.Count >= 5 && Bot.Deck.Count > Enemy.Graveyard.Count + 8 && (TheirEnd || Duel.Player == 0));
            Rule(C.NeedleWall, () => FirstCopy() && Foes > 0);
            Rule(C.BlindDestruction, () => FirstCopy() && Foes > Mons);
            Rule(C.FairyBox, () => Attacker() != null && WorthStopping(Attacker()));
            Wish(C.TimeWizard, () => Foes >= 2 || Foes == 1 && Mons == 0 && FoePower() >= 1900 ? 900 : -500);
            Wish(C.SasukeSamurai4, () => Foes > 0 ? 500 : 0);
            Wish(C.JiraiGumo, () => Bot.LifePoints >= 3000 ? 300 : -500);
            WishSet(600, C.DiceJar);
            Flip(C.DiceJar, () => true);
            Wish(600, C.BarrelDragon, C.BlowbackDragon);
        }
    }

    /// <summary>The oracle has seen the end: five pieces will come, until then no attack goes through.</summary>
    [Deck("IshizuOracle", "ishizu_oracle")]
    public class IshizuOracleBot : GoatBaseExecutor
    {
        public IshizuOracleBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.7; } }
        protected override int SetLimit { get { return 5; } }

        protected override void Plan()
        {
            PlayExodia();
            PlayLock();
            Use(C.UpstartGoblin);
            Rule(C.Scapegoat, SheepNow);
            Rule(C.Waboku, () => Attacker() != null && WorthStopping(Attacker()));
            Rule(C.NegateAttack, () => Attacker() != null && WorthStopping(Attacker()));
            Rule(C.ThreateningRoar, () => TheirTurn && Attacker() == null && Duel.Phase == DuelPhase.BattleStart && Foes >= 1 && Behind() || ThreateningRoarEffect());
            WishSet(700, C.BigShieldGardna, C.SpiritReaper);
            WishSet(500, C.NimbleMomonga);
            Wish(-600, C.SpiritReaper, C.BigShieldGardna, C.NimbleMomonga);
            Fetch(C.NimbleMomonga, () => true);
        }
    }

    /// <summary>The king of dinosaurs hoards giants: one Tribute, one Monarch, one crash after the other.</summary>
    [Deck("RyuzakiKing", "ryuzaki_king")]
    public class RyuzakiKingBot : GoatBaseExecutor
    {
        public RyuzakiKingBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.7; } }

        protected override void Plan()
        {
            PlayTributes(C.BlackTyranno, C.DarkDriceratops, C.LusterDragon2, C.SummonedSkull, C.KaiserGlider, C.RedEyesBlackDragon, C.AirknightParshath);
            PlayDragons();
            Wish(C.BlackTyranno, () => Backs == 0 ? 900 : 500);
            Rule(C.StampingDestruction, StampingDestructionEffect);
            Keep(300, C.SummonedSkull, C.LusterDragon2, C.DarkDriceratops);
            Keep(-300, C.SerpentNightDragon, C.Hyozanryu, C.DarkMagician);
        }
    }

    /// <summary>Odion behind his back row: he does nothing, he only waits for you to make a move.</summary>
    [Deck("OdionTraps", "odion_traps")]
    public class OdionTrapsBot : GoatBaseExecutor
    {
        public OdionTrapsBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.3; } }
        protected override int SetLimit { get { return 5; } }

        protected override void Plan()
        {
            PlayFlips();
            Rule(C.RecklessGreed, () => Bot.GetSpells().Count(s => s.IsCode(C.RecklessGreed)) >= 2 || Util.IsChainTarget(Card) || Pressed() && Bot.Hand.Count <= 1); // two together cost the same two draws
            Rule(C.WidespreadRuin, () => Attacker() != null && Enemy.GetMonsters().Where(m => m.IsAttack()).Select(m => m.Attack).DefaultIfEmpty(0).Max() >= 1500);
            Rule(C.MagicalHats, () => TheirTurn && Attacker() != null && Bot.BattlingMonster != null && Attacker().Attack > Bot.BattlingMonster.GetDefensePower() && Pick(Bot.BattlingMonster));
            Rule(C.Ceasefire, () => CeaseDamage() >= 1500 || CeaseDamage() >= Enemy.LifePoints);
            WishSet(600, C.BigShieldGardna, C.SpiritReaper);
            Wish(-500, C.BigShieldGardna);
            Wish(C.SpiritReaper, () => Foes == 0 && Enemy.Hand.Count > 0 ? 500 : -500);
            Fetch(C.SpiritReaper, () => TheirTurn && Behind());
            Fetch(C.DDWarriorLady, () => FoePower() >= 1900);
            Fetch(C.MysticTomato, () => TheirTurn);
        }
    }

    /// <summary>Duke plays for the stake: more cards than you, always, and the goats look after the rest.</summary>
    [Deck("DukeGreed", "duke_greed")]
    public class DukeGreedBot : GoatBaseExecutor
    {
        public DukeGreedBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override void Plan()
        {
            PlayChaos();
            PlayGoats();
            PlayFlips();
            Rule(C.Ceasefire, () => CeaseDamage() >= 1500 || CeaseDamage() >= Enemy.LifePoints);
            Wish(700, C.AirknightParshath);
            Keep(500, C.PotOfGreed, C.GracefulCharity, C.DelinquentDuo);
            Fetch(C.MagicianOfFaith, () => Bot.Graveyard.Any(g => g.IsCode(C.PotOfGreed, C.GracefulCharity, C.DelinquentDuo)));
            Fetch(C.DDWarriorLady, () => FoePower() >= 1900);
            Fetch(C.MysticTomato, () => TheirTurn);
            Fetch(C.SpiritReaper, () => true);
        }
    }

    /// <summary>The dance: every monster lies face-down first, turns, and something of yours is gone.</summary>
    [Deck("MaiDance", "mai_dance")]
    public class MaiDanceBot : GoatBaseExecutor
    {
        public MaiDanceBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.1; } }

        protected override void Plan()
        {
            PlayFlips();
            PlayHarpies();
            PlayJars(false);
            Rule(C.HarpiesFeatherDuster, () => Backs >= 2 || Backs == 1 && BestTurn(Enemy.GetMonsters()) >= 700);
            WishSet(C.ManEaterBug, () => Foes > 0 ? 800 : 300);
            WishSet(C.OldVindictiveMagician, () => Foes > 0 ? 700 : 300);
            WishSet(C.PenguinSoldier, () => Foes > 1 ? 900 : Foes > 0 ? 500 : 200);
            WishSet(C.HaneHane, () => Foes > 0 ? 500 : 100);
            Flip(C.PenguinSoldier, () => Foes > 0);
            Flip(C.HaneHane, () => Foes > 0);
            Rule(C.BookOfMoon, () => Duel.Player == 0 && Foes > 0 && Pick(Bot.GetMonsters().FirstOrDefault(m => m.IsFaceup() && m.IsCode(C.ManEaterBug, C.OldVindictiveMagician, C.PenguinSoldier))) || SmartTurnDown());
            Rule(C.BookOfTaiyou, () => Foes > 0 && Pick(OwnDown(C.ManEaterBug, C.OldVindictiveMagician, C.PenguinSoldier, C.HaneHane, C.MagicianOfFaith)));
        }
    }
}
