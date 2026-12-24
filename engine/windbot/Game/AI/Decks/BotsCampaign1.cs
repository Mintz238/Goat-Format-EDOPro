using System;
using System.Collections.Generic;
using System.Linq;
using YGOSharp.OCGWrapper.Enums;
using WindBot;
using WindBot.Game;
using WindBot.Game.AI;

namespace WindBot.Game.AI.Decks
{
    // The duelists of the first two campaigns.
    // One bot, one deck: Plan() is how its owner plays it. The words used there are explained in BotKit.cs.

    /// <summary>Fairies behind the Sanctuary: no battle damage, Maha Vailo carries the weapons, life points go up.</summary>
    [Deck("Anzu", "anzu")]
    public class AnzuBot : GoatBaseExecutor
    {
        public AnzuBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return SanctuaryUp() ? 0.6 : 1.1; } }
        protected override double CrashBonus(ClientCard c) { return base.CrashBonus(c) + (c.IsCode(C.ShiningAngel) && SanctuaryUp() ? 500 : 0); }

        protected override void Plan()
        {
            Use(C.TheSanctuaryInTheSky, FieldSpellEffect);
            Use(C.SolemnWishes, FirstCopy);
            Keep(C.TheSanctuaryInTheSky, () => Up(C.TheSanctuaryInTheSky) ? -400 : 900);
            Keep(500, C.MahaVailo, C.AirknightParshath);
            EquipFirst(C.MahaVailo, C.AirknightParshath, C.Mudora);
            Rule(C.CestusOfDagla, EquipBestBotMonster);
            Rule(C.DianKetoTheCureMaster, () => Bot.LifePoints <= 5000 || Bot.Hand.Count >= 6);
            Never(C.HystericFairy);              // two monsters for 1000 LP is no trade
            Rule(C.TheForgivingMaiden, () => Bot.LifePoints < 1500 && Mons >= 3);
            Wish(C.Hoshiningen, () => 400 * Bot.GetMonsters().Count(m => m.HasAttribute(CardAttribute.Light)) - 300);
            Wish(C.MahaVailo, () => Bot.Hand.Any(h => h.IsCode(C.CestusOfDagla, C.SilverBowAndArrow)) ? 700 : 100);
            WishSet(300, C.MysticalElf, C.TheForgivingMaiden);
            PlayFlips();
            Fetch(C.Mudora, () => GraveCount(g => g.HasRace(CardRace.Fairy)) >= 2);
            Fetch(C.Hoshiningen, () => Mons >= 1);
            Fetch(C.ShiningAngel, () => TheirTurn);
            Fetch(C.Mudora, () => true);
        }
    }

    /// <summary>Dinosaurs run forward: the Wasteland, Gilasaurus as the Tribute, Hammerhead throws big monsters back to the hand.</summary>
    [Deck("Ryuzaki", "ryuzaki")]
    public class RyuzakiBot : GoatBaseExecutor
    {
        public RyuzakiBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.6; } }

        protected override void Plan()
        {
            Use(C.Wasteland, FieldSpellEffect);
            Call(C.Gilasaurus, () => Bot.Hand.Any(h => h.IsMonster() && h.Level >= 5 && h.Level <= 7) && (!Combos || Enemy.Graveyard.Where(g => g.IsMonster()).Select(g => g.Attack).DefaultIfEmpty(0).Max() <= 1500) || Enemy.Graveyard.All(g => !g.IsMonster()));
            Keep(C.UltraEvolutionPill, () => Bot.GetMonsters().Any(m => m.HasRace(CardRace.Reptile)) ? 600 : -900);
            Keep(500, C.BlackTyranno, C.TyrantDragon);
            Wish(C.BlackTyranno, () => Backs == 0 ? 900 : 500);
            Wish(500, C.DarkDriceratops);
            Wish(C.HyperHammerhead, () => FoePower() >= 1700 ? 700 : 0);
            EquipFirst(C.BlackTyranno, C.DarkDriceratops, C.MadSwordBeast);
            Rule(C.RaiseBodyHeat, EquipBestBotMonster);
            Fetch(C.BlackTyranno, () => true);
        }
    }

    /// <summary>A squad of Warriors: Captain brings a friend, Command Knight and The A. Forces make everyone stronger.</summary>
    [Deck("Honda", "honda")]
    public class HondaBot : GoatBaseExecutor
    {
        public HondaBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.8; } }

        protected override void Plan()
        {
            Use(C.Sogen, () => RaceField(CardRace.Warrior));
            Use(C.TheAForces, () => FirstCopy() && Bot.GetMonsters().Count(m => m.HasRace(CardRace.Warrior)) >= 1);
            PlayWarriors();
            Fetch(C.CommandKnight, () => Mons >= 1 && !Mine(C.CommandKnight));
            Fetch(C.GearfriedTheIronKnight, () => true);
            Wish(C.SwampBattleguard, () => 500 * Bot.GetMonsters().Count(m => m.IsCode(C.LavaBattleguard)));
            Wish(C.LavaBattleguard, () => 500 * Bot.GetMonsters().Count(m => m.IsCode(C.SwampBattleguard)));
            WishSet(C.HaneHane, () => Foes > 0 ? 500 : 100);
            Flip(C.HaneHane, () => Foes > 0);
            Rule(C.LegendarySword, EquipBestBotMonster);
            Keep(300, C.CommandKnight, C.TheAForces, C.ReinforcementOfTheArmy);
        }
    }

    /// <summary>Small dragons under the Mountain; Lord of D. and the Flute bring out the big ones.</summary>
    [Deck("Mokuba", "mokuba")]
    public class MokubaBot : GoatBaseExecutor
    {
        public MokubaBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.9; } }

        protected override void Plan()
        {
            Use(C.Mountain, () => RaceField(CardRace.Dragon));
            PlayDragons();
            Rule(C.DragonTreasure, EquipBestBotMonster);
            Rule(C.StampingDestruction, StampingDestructionEffect);
            Fetch(C.LordOfD, () => InHand(C.TheFluteOfSummoningDragon));
            Fetch(C.KoumoriDragon, () => !TheirTurn);
            Fetch(C.WingedDragonGuardianOfTheFortress1, () => true);
            Fetch(C.MaskedDragon, () => TheirTurn);
            Keep(C.CurseOfDragon, () => InHand(C.TheFluteOfSummoningDragon) ? 500 : 0);
            WishSet(200, C.TroopDragon);
        }
    }

    /// <summary>DNA Surgery turns everything into Insects, Insect Barrier forbids those to attack.</summary>
    [Deck("Haga", "haga")]
    public class HagaBot : GoatBaseExecutor
    {
        public HagaBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.2; } }

        protected override void Plan()
        {
            Use(C.InsectBarrier, () => FirstCopy() && (Ready(C.DNASurgery) || Enemy.GetMonsters().Any(m => m.IsFaceup() && m.HasRace(CardRace.Insect)) || InHand(C.ParasiteParacide)));
            Rule(C.DNASurgery, () => { if (Up(C.DNASurgery) || !Ready(C.InsectBarrier) && Foes == 0) return false; AI.SelectRace(CardRace.Insect); return Up(C.InsectBarrier) && Foes > 0 || !Combos; });
            Rule(C.JadeInsectWhistle, () => false); // the opponent has no Insects to be drawn
            Keep(700, C.InsectBarrier, C.DNASurgery);
            Keep(C.DNASurgery, () => Up(C.DNASurgery) ? -500 : 700);
            Keep(-900, C.JadeInsectWhistle, C.PerfectlyUltimateGreatMoth, C.CocoonOfEvolution);
            Keep(500, C.InsectQueen);
            Rule(C.PinchHopper, () => Pick(Bot.Hand.Where(h => h.IsMonster() && h.HasRace(CardRace.Insect)).OrderByDescending(h => h.Attack).FirstOrDefault()));
            Wish(C.InsectQueen, () => 200 * Bot.GetMonsters().Concat(Enemy.GetMonsters()).Count(m => m.IsFaceup() && m.HasRace(CardRace.Insect)));
            PlayFlips();
            PlayTurners();
            WishSet(C.ManEaterBug, () => Foes > 0 ? 700 : 300);
            WishSet(C.ParasiteParacide, () => Ready(C.InsectBarrier) ? 500 : 0);
            WishSet(C.N4StarredLadybugOfDoom, () => Enemy.GetMonsters().Any(m => m.Level == 4) ? 500 : 100);
            Flip(C.N4StarredLadybugOfDoom, () => Enemy.GetMonsters().Any(m => m.IsFaceup() && m.Level == 4));
            Flip(C.ParasiteParacide, () => true);
            Rule(C.LaserCannonArmor, EquipBestBotMonster);
            Rule(C.GravityBind, () => !(Up(C.InsectBarrier) && Up(C.DNASurgery)) && LockNow());
            Fetch(C.PinchHopper, () => InHand(C.InsectQueen));
            Fetch(C.HowlingInsect, () => true);
        }
    }

    /// <summary>A Legendary Ocean makes the big fish small enough to slip under Gravity Bind; Daedalus floods everything.</summary>
    [Deck("Kajiki", "kajiki")]
    public class KajikiBot : GoatBaseExecutor
    {
        public KajikiBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override void Plan()
        {
            PlaySea();
            PlayLock();
            Rule(C.GravityBind, () => (UmiUp() || Behind()) && LockNow());
            Rule(C.LevelLimitAreaB, () => (UmiUp() || Behind()) && LockNow());
            Wish(C.TheLegendaryFisherman, () => UmiUp() ? 700 : 0);
            Wish(100, C.N7ColoredFish);
            Keep(600, C.LeviaDragonDaedalus);
            Fetch(C.MotherGrizzly, () => TheirTurn);
            Fetch(C.AmphibiousBugrothMK3, () => true);
        }
    }

    /// <summary>The dead return: Pyramid Turtle fetches Ryu Kokki, Book of Life and Call of the Mummy do the rest.</summary>
    [Deck("Bonz", "bonz")]
    public class BonzBot : GoatBaseExecutor
    {
        public BonzBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double CrashBonus(ClientCard c) { return base.CrashBonus(c) + (c.IsCode(C.PyramidTurtle) ? 900 : 0); }

        protected override void Plan()
        {
            PlayZombies();
            Use(C.Wasteland, () => Bot.SpellZone[5] == null && Bot.GetMonsters().Concat(Bot.Hand).Count(c => c.IsMonster() && c.HasRace(CardRace.Zombie)) >= 2);
            Wish(C.PyramidTurtle, () => Foes > 0 ? 600 : 200);
            WishSet(300, C.PyramidTurtle);
            WishSet(C.SpiritReaper, () => Behind() ? 700 : 200);
            WishSet(C.CastleOfDarkIllusions, () => Bot.Hand.Concat(Bot.GetMonsters()).Any(c => c.IsCode(C.PumpkingTheKingOfGhosts)) ? 500 : 200);
            Wish(C.PumpkingTheKingOfGhosts, () => Up(C.CastleOfDarkIllusions) ? 700 : -300);
            Wish(-300, C.SpiritReaper);
            Keep(200, C.PatricianOfDarkness);
        }
    }

    /// <summary>A castle in the dark: the Yami field, walls, and a trap for every attacker.</summary>
    [Deck("Panik", "panik")]
    public class PanikBot : GoatBaseExecutor
    {
        public PanikBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.2; } }
        protected override int SetLimit { get { return 5; } }

        protected override void Plan()
        {
            Use(C.Yami, () => RaceField(CardRace.Fiend, CardRace.SpellCaster));
            Rule(C.ShadowSpell, () => { ClientCard t = Attacker() ?? (Duel.Player == 0 && BattleAhead() ? BestFoe() : null); return t != null && t.Attack >= 1500 && Pick(t); });
            Rule(C.SpellbindingCircle, () => Attacker() != null && WorthStopping(Attacker()) && Pick(Attacker()));
            Rule(C.SwordsOfRevealingLight, LockNow);
            Wish(400, C.DarkRulerHaDes, C.KingOfYamimakai, C.LesserFiend);
            WishSet(400, C.WallOfIllusion, C.CastleOfDarkIllusions);
            Wish(200, C.ArchfiendSoldier);
            Flip(C.ReaperOfTheCards, () => Enemy.GetSpells().Any(s => s.IsFacedown()));
            Fetch(C.WallOfIllusion, () => TheirTurn && Behind());
            Fetch(C.GiantGerm, () => true);
        }
    }

    /// <summary>Harpies: the Hunting Ground destroys a card with each Harpie, Elegant Egotist calls the Sisters, the Amazons send the damage back.</summary>
    [Deck("Mai", "mai")]
    public class MaiBot : GoatBaseExecutor
    {
        public MaiBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.8; } }
        protected override double CrashBonus(ClientCard c) { return base.CrashBonus(c) + (c.IsCode(C.AmazonessSwordsWoman) ? 500 : 0); }

        protected override void Plan()
        {
            PlayHarpies();
            Wish(C.AmazonessSwordsWoman, () => FoePower() >= 1800 && Foes > 0 ? 900 : 100);
            Wish(C.AmazonessTiger, () => 300 * Bot.GetMonsters().Count(m => m.IsCode(C.AmazonessPaladin, C.AmazonessSwordsWoman)));
            Wish(150, C.AmazonessPaladin);
            Rule(C.MirrorWall, () => Attacker() != null && WorthStopping(Attacker()));
            Rule(C.ZeroGravity, () => TheirTurn && Attacker() != null && Enemy.GetMonsters().Count(m => m.IsAttack()) >= 2 && Pressed());
            Fetch(C.FlyingKamakiri1, () => TheirTurn && !InHand(C.ElegantEgotist));
            Keep(200, C.HarpiesPetDragon);
        }
    }

    /// <summary>Coins and machines: Barrel and Blowback Dragon shoot first, Limiter Removal ends it.</summary>
    [Deck("Keith", "keith")]
    public class KeithBot : GoatBaseExecutor
    {
        public KeithBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.8; } }

        protected override void Plan()
        {
            Use(C.SecondCoinToss, FirstCopy);
            PlayMachines();
            Use(C.ColdWave, () => BattleAhead() && Backs >= 1 && MyPower() > FoePower());
            Rule(C.TimeSeal, () => TheirTurn && (Duel.Phase == DuelPhase.End || Duel.Phase == DuelPhase.Draw));
            Wish(700, C.BarrelDragon, C.BlowbackDragon);
            Wish(C.HeavyMechSupportPlatform, () => Mons >= 1 ? 100 : -300);
            Rule(C.N7Completed, EquipBestBotMonster);
            EquipFirst(C.BlowbackDragon, C.BarrelDragon, C.Mechanicalchaser);
            Rule(C.Metalmorph, () => OwnUp(C.Zoa) != null ? Pick(OwnUp(C.Zoa)) : Duel.Player == 0 && InBattlePhase() && Bot.BattlingMonster != null && Pick(Bot.BattlingMonster));
            Call(C.Metalzoa);
            Keep(-800, C.Metalzoa);
            Keep(C.Zoa, () => Ready(C.Metalmorph) ? 500 : -300);
        }
    }

    /// <summary>Jinzo and Royal Decree forbid every trap, then the machines walk in.</summary>
    [Deck("EspaRoba", "espa_roba")]
    public class EspaRobaBot : GoatBaseExecutor
    {
        public EspaRobaBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.8; } }

        protected override void Plan()
        {
            Use(C.ColdWave, () => BattleAhead() && Backs >= 1 && MyPower() > FoePower());
            PlayMachines();
            Rule(C.RoyalDecree, () => !Up(C.RoyalDecree) && (Duel.LastChainPlayer == 1 && Util.GetLastChainCard() != null && Util.GetLastChainCard().IsTrap() || Backs >= 1 && (TheirEnd || Duel.Player == 0) || !Combos));
            Rule(C.Amplifier, () => OwnUp(C.Jinzo) != null && Pick(OwnUp(C.Jinzo)));
            Rule(C.GiantTrunade, () => Backs >= 1 && MyPower() > FoePower() && BattleAhead());
            Call(C.TheFiendMegacyber);
            Wish(C.Jinzo, () => 700 + 300 * Backs);
            Wish(C.FusilierDragonTheDualModeBeast, () => FoePower() < 1400 ? 200 : -300);
            Wish(200, C.ReflectBounder);
            Rule(C.CannonSoldier, CannonFodder);
            Keep(900, C.Jinzo);
            Keep(C.Amplifier, () => Ready(C.Jinzo) ? 300 : -600);
            Keep(C.RoyalDecree, () => Up(C.RoyalDecree) || Up(C.Jinzo) ? -500 : 400);
            Fetch(C.MindOnAir, () => TheirTurn);
            Fetch(C.ShiningAngel, () => true);
        }
    }

    /// <summary>The maze: walls of 3000 DEF first, then Soul Exchange and Cost Down for the three gate parts, and Gate Guardian.</summary>
    [Deck("Paradox", "paradox")]
    public class ParadoxBot : GoatBaseExecutor
    {
        public ParadoxBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.1; } }
        private int Pieces3() { return new[] { C.SangaOfTheThunder, C.Kazejin, C.Suijin }.Count(id => OwnUp(id) != null); }

        protected override void Plan()
        {
            PlayTributes(C.SangaOfTheThunder, C.Kazejin, C.Suijin);
            Call(C.GateGuardian);
            Rule(C.CostDown, () =>
            {
                ClientCard big = Bot.Hand.Where(c => c.IsMonster() && (c.Level == 5 || c.Level == 6 || c.Level >= 7 && Mons >= 1)).OrderByDescending(c => Math.Max(c.Attack, c.Defense)).FirstOrDefault();
                if (big == null || Duel.MainPhase == null || Duel.MainPhase.SummonableCards.Count == 0) return false;
                List<ClientCard> pay = Bot.Hand.Where(c => c != big && c != Card).OrderBy(c => SacrificeCost(c, false)).ToList();
                if (pay.Count == 0) return false;
                AI.SelectCard(pay);
                return true;
            });
            PlayLock();
            Keep(C.GateGuardian, () => Pieces3() >= 2 ? 900 : -700);
            Keep(300, C.SangaOfTheThunder, C.Kazejin, C.Suijin);
            Keep(-900, C.WallShadow);
            WishSet(400, C.GiantSoldierOfStone);
            Wish(-900, C.LabyrinthWall);
            WishSet(C.LabyrinthWall, () => Behind() ? 900 : 300);
            Wish(C.JiraiGumo, () => Bot.LifePoints >= 3000 ? 200 : -500);
            Wish(200, C.GiantRat);
            Rule(C.CurseOfAnubis, () => TheirTurn && Attacker() != null && Enemy.GetMonsters().Count(m => m.IsAttack() && m.HasType(CardType.Effect)) >= 1 && WorthStopping(Attacker()));
            Fetch(C.GiantSoldierOfStone, () => TheirTurn);
            Fetch(C.GiantRat, () => true);
        }
    }

    /// <summary>Luck and courage: strong Level 4 Warriors, Time Wizard when it looks bad, Inferno Fire Blast to finish.</summary>
    [Deck("Jonouchi", "jonouchi")]
    public class JonouchiBot : GoatBaseExecutor
    {
        public JonouchiBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 0.6; } }

        protected override void Plan()
        {
            PlayWarriors();
            PlayGoats();
            PlayFusion(new[] { C.ThousandDragon, C.TimeWizard, C.BabyDragon }, new[] { C.FlameSwordsman, C.FlameManipulator, C.MasakiTheLegendarySwordsman });
            Use(C.InfernoFireBlast, () => OwnUp(C.RedEyesBlackDragon) != null && (Enemy.LifePoints <= 2400 || Combos && !WinsNow() && FoePower() >= 2400));
            Rule(C.TimeWizard, TimeRoulette);
            Wish(C.TimeWizard, () => Foes >= 2 && Mons <= 1 ? 900 : -200);
            Call(C.RedEyesDarknessDragon, () => GraveCount(g => g.HasRace(CardRace.Dragon)) >= 1);
            Wish(300, C.GoblinAttackForce);
            Wish(C.MatazaTheZapper, () => Foes == 0 ? 600 : 100);
            Wish(C.DonZaloog, () => Foes == 0 ? 500 : 0);
            Keep(500, C.Jinzo);
            Fetch(C.MatazaTheZapper, () => Foes == 0);
            Fetch(C.DonZaloog, () => true);
            Rule(C.FairyBox, () => Attacker() != null && WorthStopping(Attacker()));
        }
    }

    /// <summary>Toon World: monsters that walk past yours, and Relinquished swallows what is left.</summary>
    [Deck("Pegasus", "pegasus")]
    public class PegasusBot : GoatBaseExecutor
    {
        public PegasusBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return Up(C.ToonWorld) ? 0.6 : 1; } }

        protected override void Plan()
        {
            PlayToons();
            PlayRelinquished();
            PlayGoats();
            Rule(C.HeavyStorm, () => !Up(C.ToonWorld) && StormNow());
            Rule(C.CreatureSwap, SwapForBetter);
            Fetch(C.Relinquished, () => InHand(C.BlackIllusionRitual));
            Keep(600, C.ToonGeminiElf, C.ToonGoblinAttackForce);
        }
    }

    /// <summary>The other Dark Magician: Skilled Dark Magicians feed on Spells, Ectoplasmer throws the used ones at you.</summary>
    [Deck("Arkana", "arkana")]
    public class ArkanaBot : GoatBaseExecutor
    {
        public ArkanaBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override void Plan()
        {
            PlayMagicians();
            Rule(C.Ectoplasmer, () => FirstCopy() && (Mons > Foes || Mons == 0 && Foes > 0) && Enemy.LifePoints <= 5000);
            Rule(C.CreatureSwap, SwapForBetter);
            Rule(C.NightmareWheel, NightmareWheelEffect);
            Rule(C.SpellbindingCircle, () => Attacker() != null && WorthStopping(Attacker()) && Pick(Attacker()));
            Wish(200, C.KycooTheGhostDestroyer);
            Wish(400, C.MagicalMarionette);
            WishSet(500, C.OldVindictiveMagician);
            Fetch(C.DarkMagician, () => true);
        }
    }

    /// <summary>Revival Jam never stays dead: Jam Defender in front, Card of Safe Return draws for every return.</summary>
    [Deck("Strings", "strings")]
    public class StringsBot : GoatBaseExecutor
    {
        public StringsBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return 1.1; } }
        protected override int SetLimit { get { return 5; } }
        protected override double CrashBonus(ClientCard c) { return base.CrashBonus(c) + (c.IsCode(C.RevivalJam) && Bot.LifePoints > 3000 && Up(C.CardOfSafeReturn) ? 1200 : 0); }

        protected override void Plan()
        {
            Use(C.CardOfSafeReturn, FirstCopy);
            PlayLock();
            PlaySea();
            Rule(C.InfiniteCards, () => FirstCopy() && Bot.Hand.Count >= 6);
            Rule(C.JamBreedingMachine, () => FirstCopy() && Bot.Hand.Count(c => c.IsMonster()) == 0);
            Rule(C.JamDefender, () => FirstCopy() && OwnUp(C.RevivalJam) != null);
            Rule(C.RevivalJam, () => Bot.LifePoints > 1500);
            Wish(C.RevivalJam, () => 500 + (Up(C.CardOfSafeReturn) ? 500 : 0));
            Keep(500, C.RevivalJam, C.CardOfSafeReturn);
            WishSet(C.PenguinSoldier, () => Foes > 0 ? 700 : 200);
            Flip(C.PenguinSoldier, () => Foes > 0);
            Fetch(C.RevivalJam, () => true);
        }
    }

    /// <summary>Destiny Board spells five letters while Dark Necrofear and a wall of fiends buy the time.</summary>
    [Deck("Bakura", "bakura")]
    public class BakuraBot : GoatBaseExecutor
    {
        public BakuraBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override double Fear { get { return Up(C.DestinyBoard) ? 1.4 : 1; } }
        protected override int SetLimit { get { return Up(C.DestinyBoard) || Bot.GetSpells().Any(s => s.IsCode(C.DestinyBoard)) ? 1 : 3; } }
        protected override double CrashBonus(ClientCard c) { return base.CrashBonus(c) + (c.IsCode(C.Newdoria) && Foes > 0 ? 700 : 0); }

        protected override void Plan()
        {
            PlayFiends();
            Use(C.DestinyBoard, () => !Up(C.DestinyBoard) && Bot.GetSpellCountWithoutField() <= 1);
            Never(C.SpiritMessageI, C.SpiritMessageN, C.SpiritMessageA, C.SpiritMessageL);
            Keep(C.DestinyBoard, () => Up(C.DestinyBoard) ? -800 : 700);
            Keep(-300, C.SpiritMessageI, C.SpiritMessageN, C.SpiritMessageA, C.SpiritMessageL);
            Rule(C.CardDestruction, () => !Up(C.DestinyBoard) && Bot.Hand.Count >= 3 && GraveCount(g => g.HasRace(CardRace.Fiend)) < 3);
            Wish(500, C.DarkRulerHaDes);
            Wish(200, C.GiantOrc);
            WishSet(C.Newdoria, () => Foes > 0 ? 500 : 200);
            Fetch(C.Newdoria, () => Foes > 0);
            Fetch(C.GiantGerm, () => true);
        }
    }

    /// <summary>Slow pain: Lava Golem for two of yours, birds and koalas that burn, and nobody is allowed to attack.</summary>
    [Deck("Marik", "marik")]
    public class MarikBot : GoatBaseExecutor
    {
        public MarikBot(GameAI ai, Duel duel) : base(ai, duel) { }

        protected override bool OneRoom { get { return true; } }

        protected override double Fear { get { return 1.3; } }
        protected override int SetLimit { get { return 5; } }

        protected override void Plan()
        {
            PlayBurn();
            PlayLock();
            PlayFlips();
            Rule(C.TrapHole, HoleNow);
            Rule(C.BottomlessTrapHole, HoleNow);
            Rule(C.Scapegoat, SheepNow);
            WishSet(C.SpiritReaper, () => Behind() ? 600 : 300);
            Wish(-300, C.SpiritReaper);
            Keep(-700, C.TheWingedDragonOfRa);
            Fetch(C.WaveMotionCannon, () => true);
        }
    }
}
