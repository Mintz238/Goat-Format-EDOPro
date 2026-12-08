using System;
using System.Collections.Generic;
using System.Linq;
using YGOSharp.OCGWrapper.Enums;
using WindBot;
using WindBot.Game;
using WindBot.Game.AI;

namespace WindBot.Game.AI.Decks
{
    public abstract class GoatBaseExecutor : DefaultExecutor
    {
        protected int Difficulty { get; }

        protected static class GoatCardId
        {
            // Power Spells
            public const int PotOfGreed = 55144522;
            public const int GracefulCharity = 79571449;
            public const int DelinquentDuo = 44763025;
            public const int Confiscation = 17375316;
            public const int TheForcefulSentry = 42829885;
            public const int PainfulChoice = 74191942;
            public const int CardDestruction = 72892473;
            public const int Raigeki = 12580477;
            public const int DarkHole = 53129443;
            public const int HarpiesFeatherDuster = 18144506;
            public const int HeavyStorm = 19613556;
            public const int MysticalSpaceTyphoon = 5318639;
            public const int MonsterReborn = 83764718;
            public const int PrematureBurial = 70828912;
            public const int ChangeOfHeart = 4031928;
            public const int SnatchSteal = 45986603;
            public const int NoblemanOfCrossout = 71044499;
            public const int BookOfMoon = 14087893;
            public const int Scapegoat = 73915051;
            public const int Metamorphosis = 46411259;
            public const int SmashingGround = 97169186;
            public const int Fissure = 66788016;
            public const int EnemyController = 98045062;
            public const int SwordsOfRevealingLight = 72302403;
            public const int ReinforcementOfTheArmy = 32807846;
            public const int TheWarriorReturningAlive = 95281259;
            public const int Terraforming = 73628505;
            public const int Salvage = 96947648;
            public const int GracefulDice = 74137509;
            public const int DianKeto = 84257639;
            public const int LimiterRemoval = 23171610;
            public const int ElegantEgotist = 90219263;
            public const int FluteOfSummoningDragon = 43973174;
            public const int Polymerization = 24094653;
            public const int BlackIllusionRitual = 41426869;
            public const int ToonWorld = 15259703;
            public const int WaveMotionCannon = 38992735;
            public const int MessengerOfPeace = 44656491;
            public const int LevelLimitAreaB = 3136426;
            public const int DarkRoomOfNightmare = 85562745;
            public const int UnitedWeStand = 56747793;
            public const int MagePower = 83746708;
            public const int AxeOfDespair = 40619825;
            public const int MalevolentNuzzler = 99597615;
            public const int SilverBowAndArrow = 1557499;
            public const int Completed7 = 86198326;
            public const int BurstStreamOfDestruction = 17655904;
            public const int CreatureSwap = 31036355;

            // Field Spells
            public const int ALegendaryOcean = 295517;
            public const int Umi = 22702055;
            public const int HarpiesHuntingGround = 75782277;
            public const int TheSanctuaryInTheSky = 56433456;
            public const int Wasteland = 23424603;
            public const int Forest = 87430998;

            // Key Traps
            public const int MirrorForce = 44095762;
            public const int TorrentialTribute = 53582587;
            public const int RingOfDestruction = 83555666;
            public const int CallOfTheHaunted = 97077563;
            public const int BottomlessTrapHole = 29401950;
            public const int TrapHole = 4206964;
            public const int SakuretsuArmor = 56120475;
            public const int MagicCylinder = 62279055;
            public const int DustTornado = 60082869;
            public const int ImperialOrder = 61740673;
            public const int SolemnJudgment = 41420027;
            public const int Waboku = 12607053;
            public const int DrainingShield = 43250041;
            public const int Ceasefire = 36468556;
            public const int OjamaTrio = 29843091;
            public const int NightmareWheel = 54704216;
            public const int GravityBind = 85742772;
            public const int TornadoWall = 18605135;
            public const int MirrorWall = 22359980;
            public const int SkullDice = 126218;
            public const int FairyBox = 21598948;
            public const int Metalmorph = 68540058;
            public const int RareMetalmorph = 12503902;
            public const int DeckDevastationVirus = 35027493;
            public const int MagicJammer = 77414722;
            public const int SolemnWishes = 35346968;
            public const int DestinyBoard = 94212438;

            // Special Summon / Boss Monsters
            public const int BlackLusterSoldierEotB = 72989439;
            public const int ChaosEmperorDragon = 82301904;
            public const int DarkNecrofear = 31829185;
            public const int LavaGolem = 102380;
            public const int Relinquished = 64631466;
            public const int ThousandEyesRestrict = 63519819;
            public const int DarkBalterTheTerrible = 80071763;
            public const int RyuSenshi = 49868263;
            public const int FiendSkullDragon = 66235877;
            public const int KingDragun = 13756293;
            public const int BlueEyesWhiteDragon = 89631139;
            public const int DarkMagician = 46986414;
            public const int Jinzo = 77585513;
            public const int AirknightParshath = 18036057;
            public const int LeviaDragonDaedalus = 37721209;
            public const int BarrelDragon = 81480461;
            public const int BlowbackDragon = 25551951;
            public const int TribeInfectingVirus = 33184167;
            public const int BreakerTheMagicalWarrior = 71413901;
            public const int ExiledForce = 74131780;
            public const int AbyssSoldier = 18318842;
            public const int Tsukuyomi = 34853266;
            public const int InjectionFairyLily = 79575620;
            public const int LordOfD = 17985575;
            public const int ManjuOfTheTenThousandHands = 95492061;
            public const int SenjuOfTheThousandHands = 23401839;
            public const int SonicBird = 57617178;
            public const int MaraudingCaptain = 2460565;

            // Flip / Stall Monsters to Set face-down
            public const int MagicianOfFaith = 31560081;
            public const int ManEaterBug = 54652250;
            public const int CyberJar = 34124316;
            public const int MorphingJar = 33508719;
            public const int OldVindictiveMagician = 45141844;
            public const int NightAssailant = 16226796;
            public const int MaskOfDarkness = 28933734;
            public const int Dekoichi = 87621407;
            public const int StealthBird = 3510565;
            public const int DesKoala = 69579761;
            public const int SpiritReaper = 23205979;
            public const int Sangan = 26202165;
            public const int WitchOfTheBlackForest = 78010363;
            public const int GiantGerm = 95178994;
            public const int PinchHopper = 26185991;
            public const int SwarmOfScarabs = 15383415;
            public const int SwarmOfLocusts = 41872150;
            public const int Ladybug4Starred = 83994646;
            public const int ParasiteParacide = 27911549;
            public const int ShiningAngel = 95956346;
            public const int MotherGrizzly = 57839750;
            public const int FlyingKamakiri1 = 84834865;
            public const int SinisterSerpent = 8131171;
        }

        private static readonly HashSet<int> SetPreferredMonsters = new HashSet<int>
        {
            GoatCardId.MagicianOfFaith, GoatCardId.ManEaterBug, GoatCardId.CyberJar,
            GoatCardId.MorphingJar, GoatCardId.OldVindictiveMagician, GoatCardId.NightAssailant,
            GoatCardId.MaskOfDarkness, GoatCardId.Dekoichi, GoatCardId.StealthBird,
            GoatCardId.DesKoala, GoatCardId.SpiritReaper, GoatCardId.Ladybug4Starred,
            GoatCardId.ParasiteParacide, GoatCardId.SwarmOfScarabs, GoatCardId.SwarmOfLocusts,
            GoatCardId.SinisterSerpent
        };

        private static readonly HashSet<int> EquipSpellIds = new HashSet<int>
        {
            GoatCardId.UnitedWeStand, GoatCardId.MagePower, GoatCardId.AxeOfDespair,
            GoatCardId.MalevolentNuzzler, GoatCardId.SilverBowAndArrow, GoatCardId.Completed7,
            7153114, // Raise Body Heat (if)
            9995766, // fallback
            10000000 // harmless
        };

        protected GoatBaseExecutor(GameAI ai, Duel duel) : base(ai, duel)
        {
            Difficulty = Math.Clamp(Program.BotDifficulty, 1, 7);

            // 1. Draw & Hand Disruption Spells (Always highest priority in Main Phase)
            AddExecutor(ExecutorType.Activate, GoatCardId.PotOfGreed);
            AddExecutor(ExecutorType.Activate, GoatCardId.GracefulCharity, GracefulCharityEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.DelinquentDuo, DelinquentDuoEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Confiscation, HandPeekEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.TheForcefulSentry, HandPeekEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.PainfulChoice);
            AddExecutor(ExecutorType.Activate, GoatCardId.CardDestruction, CardDestructionEffect);

            // 2. Searchers & Field Spells
            AddExecutor(ExecutorType.Activate, GoatCardId.Terraforming, DefaultField);
            AddExecutor(ExecutorType.Activate, GoatCardId.ReinforcementOfTheArmy);
            AddExecutor(ExecutorType.Activate, GoatCardId.TheWarriorReturningAlive);
            AddExecutor(ExecutorType.Activate, GoatCardId.Salvage);
            AddExecutor(ExecutorType.Activate, GoatCardId.ALegendaryOcean, FieldSpellEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Umi, FieldSpellEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.HarpiesHuntingGround, FieldSpellEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.TheSanctuaryInTheSky, FieldSpellEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Wasteland, FieldSpellEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Forest, FieldSpellEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ToonWorld, ToonWorldEffect);

            // 3. Backrow Removal
            AddExecutor(ExecutorType.Activate, GoatCardId.HarpiesFeatherDuster, DefaultHarpiesFeatherDusterFirst);
            AddExecutor(ExecutorType.Activate, GoatCardId.HeavyStorm, DefaultHeavyStorm);
            AddExecutor(ExecutorType.Activate, GoatCardId.MysticalSpaceTyphoon, DefaultMysticalSpaceTyphoon);

            // 4. Board Clears & Targeted Removal
            AddExecutor(ExecutorType.Activate, GoatCardId.Raigeki, DefaultRaigeki);
            AddExecutor(ExecutorType.Activate, GoatCardId.DarkHole, DefaultDarkHole);
            AddExecutor(ExecutorType.Activate, GoatCardId.SmashingGround, DefaultSmashingGround);
            AddExecutor(ExecutorType.Activate, GoatCardId.Fissure, FissureEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.NoblemanOfCrossout, NoblemanEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.BurstStreamOfDestruction, BurstStreamEffect);

            // 5. Revival, Control & Combos
            AddExecutor(ExecutorType.Activate, GoatCardId.ChangeOfHeart, TakeControlEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.SnatchSteal, TakeControlEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.CreatureSwap, CreatureSwapEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.MonsterReborn, ReviveEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.PrematureBurial, PrematureBurialEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.BlackIllusionRitual);
            AddExecutor(ExecutorType.Activate, GoatCardId.Polymerization);
            AddExecutor(ExecutorType.Activate, GoatCardId.FluteOfSummoningDragon, FluteEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ElegantEgotist, ElegantEgotistEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Metamorphosis, MetamorphosisEffect);

            // 6. Special Summon Bosses
            AddExecutor(ExecutorType.SpSummon, GoatCardId.BlackLusterSoldierEotB);
            AddExecutor(ExecutorType.SpSummon, GoatCardId.ChaosEmperorDragon);
            AddExecutor(ExecutorType.SpSummon, GoatCardId.DarkNecrofear);
            AddExecutor(ExecutorType.SpSummon, GoatCardId.LavaGolem, LavaGolemEffect);
            AddExecutor(ExecutorType.SpSummon, GoatCardId.Relinquished);

            // 7. Key Monster Effects
            AddExecutor(ExecutorType.Activate, GoatCardId.BlackLusterSoldierEotB, BlsEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ChaosEmperorDragon, CedEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Relinquished, RelinquishedEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ThousandEyesRestrict, RelinquishedEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.BreakerTheMagicalWarrior, BreakerEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.TribeInfectingVirus, TribeEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ExiledForce, ExiledForceEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.AbyssSoldier, AbyssSoldierEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.LeviaDragonDaedalus, DaedalusEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.BarrelDragon, GunDragonEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.BlowbackDragon, GunDragonEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Tsukuyomi, TsukuyomiEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ManjuOfTheTenThousandHands);
            AddExecutor(ExecutorType.Activate, GoatCardId.SenjuOfTheThousandHands);
            AddExecutor(ExecutorType.Activate, GoatCardId.SonicBird);
            AddExecutor(ExecutorType.Activate, GoatCardId.MagicianOfFaith, MagicianOfFaithEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.StealthBird);
            AddExecutor(ExecutorType.Activate, GoatCardId.SwarmOfScarabs, ScarabsEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.SwarmOfLocusts, LocustsEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.SinisterSerpent);
            AddExecutor(ExecutorType.Activate, GoatCardId.Sangan);
            AddExecutor(ExecutorType.Activate, GoatCardId.WitchOfTheBlackForest);
            AddExecutor(ExecutorType.Activate, GoatCardId.InjectionFairyLily, LilyEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.MaraudingCaptain);

            // 8. Normal Summon & Flip Set
            AddExecutor(ExecutorType.MonsterSet, FlipSetCheck);
            AddExecutor(ExecutorType.Summon, GenericGoatSummon);
            AddExecutor(ExecutorType.MonsterSet, GenericGoatDefenseSet);

            // 9. Equips, Quick-Plays, Floodgates & Burn Spells
            AddExecutor(ExecutorType.Activate, GoatCardId.UnitedWeStand, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.MagePower, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.AxeOfDespair, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.MalevolentNuzzler, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.SilverBowAndArrow, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.Completed7, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.DianKeto);
            AddExecutor(ExecutorType.Activate, GoatCardId.WaveMotionCannon, WaveMotionEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.DarkRoomOfNightmare);
            AddExecutor(ExecutorType.Activate, GoatCardId.MessengerOfPeace, FloodgateEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.SwordsOfRevealingLight, SwordsEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.LimiterRemoval, LimiterRemovalEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.BookOfMoon, DefaultBookOfMoon);
            AddExecutor(ExecutorType.Activate, GoatCardId.EnemyController, EnemyControllerEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Scapegoat, GoatScapegoatEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.GracefulDice, BattleTrickEffect);

            // 10. Position Changes & Spell/Trap Setting
            AddExecutor(ExecutorType.Repos, GoatMonsterRepos);
            AddExecutor(ExecutorType.SpellSet, GoatSpellSet);

            // 11. Traps (scaled by Difficulty)
            AddExecutor(ExecutorType.Activate, GoatCardId.MirrorForce, MirrorForceEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.TorrentialTribute, TorrentialEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.RingOfDestruction, RingOfDestructionEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.SakuretsuArmor, AttackResponseTrap);
            AddExecutor(ExecutorType.Activate, GoatCardId.MagicCylinder, AttackResponseTrap);
            AddExecutor(ExecutorType.Activate, GoatCardId.DrainingShield, AttackResponseTrap);
            AddExecutor(ExecutorType.Activate, GoatCardId.MirrorWall, AttackResponseTrap);
            AddExecutor(ExecutorType.Activate, GoatCardId.BottomlessTrapHole, SummonTrapEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.TrapHole, SummonTrapEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.CallOfTheHaunted, DefaultCallOfTheHaunted);
            AddExecutor(ExecutorType.Activate, GoatCardId.DustTornado, DustTornadoEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ImperialOrder, ImperialOrderEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.SolemnJudgment, SolemnJudgmentEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Waboku, WabokuEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Ceasefire, CeasefireEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.OjamaTrio, OjamaTrioEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.NightmareWheel, NightmareWheelEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.GravityBind, FloodgateEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.LevelLimitAreaB, FloodgateEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.TornadoWall, TornadoWallEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Metalmorph, EquipTrapEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.RareMetalmorph, EquipTrapEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.DeckDevastationVirus);
            AddExecutor(ExecutorType.Activate, GoatCardId.SolemnWishes);
            AddExecutor(ExecutorType.Activate, GoatCardId.DestinyBoard);
            AddExecutor(ExecutorType.Activate, GoatCardId.SkullDice, BattleTrickEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.FairyBox, AttackResponseTrap);
            AddExecutor(ExecutorType.Activate, GoatCardId.MagicJammer, MagicJammerEffect);
        }

        // --- Helpers ---
        private bool GracefulCharityEffect()
        {
            if (Bot.Hand.Count < 1) return false;
            return true;
        }

        private bool DelinquentDuoEffect() => Bot.LifePoints > 1500 && Enemy.Hand.Count >= 2;
        private bool HandPeekEffect() => Bot.LifePoints > 1500 && Enemy.Hand.Count >= 1;
        private bool CardDestructionEffect() => Bot.Hand.Count >= 2 && Enemy.Hand.Count >= 3;

        private bool FieldSpellEffect()
        {
            if (Bot.HasInSpellZone(Card.Id)) return false;
            return DefaultField();
        }

        private bool ToonWorldEffect()
        {
            if (Bot.HasInSpellZone(GoatCardId.ToonWorld) || Bot.LifePoints <= 1500) return false;
            return true;
        }

        private bool FissureEffect() => Enemy.GetMonsters().Any(m => m.IsFaceup());
        private bool NoblemanEffect() => Enemy.GetMonsters().Any(m => m.IsFacedown());
        private bool BurstStreamEffect() => Bot.HasInMonstersZone(GoatCardId.BlueEyesWhiteDragon, true) && Enemy.GetMonsterCount() > 0;

        private bool TakeControlEffect()
        {
            ClientCard best = Util.GetBestEnemyMonster(true, true);
            return best != null && best.Attack >= 1400;
        }

        private bool CreatureSwapEffect()
        {
            ClientCard worstBot = Util.GetWorstBotMonster();
            ClientCard bestEnemy = Util.GetBestEnemyMonster(true);
            return worstBot != null && bestEnemy != null && bestEnemy.Attack > worstBot.Attack + 400;
        }

        private bool ReviveEffect()
        {
            ClientCard best = Bot.Graveyard.GetMatchingCards(c => c.IsCanRevive()).OrderByDescending(c => c.Attack).FirstOrDefault();
            if (best == null) return false;
            AI.SelectCard(best);
            return true;
        }

        private bool PrematureBurialEffect()
        {
            if (Bot.LifePoints <= 1200) return false;
            return ReviveEffect();
        }

        private bool FluteEffect()
        {
            return Bot.HasInMonstersZone(GoatCardId.LordOfD, true)
                && Bot.Hand.Any(c => c.IsMonster() && (c.Race & (int)CardRace.Dragon) != 0);
        }

        private bool ElegantEgotistEffect() => Bot.GetMonsterCount() < 5 && Enemy.GetMonsterCount() >= 0;

        private bool MetamorphosisEffect()
        {
            if (Bot.HasInMonstersZone(73915052, false) || Bot.GetMonsters().Any(m => m.Level == 1))
            {
                AI.SelectCard(Bot.GetMonsters().FirstOrDefault(m => m.Level == 1));
                AI.SelectCard(GoatCardId.ThousandEyesRestrict);
                return true;
            }
            return false;
        }

        private bool LavaGolemEffect()
        {
            return Enemy.GetMonsterCount() >= 2;
        }

        private bool BlsEffect()
        {
            ClientCard target = Util.GetProblematicEnemyMonster(0, true) ?? Util.GetBestEnemyMonster(false, true);
            if (target != null && (Difficulty >= 4 || target.Attack >= 1800))
            {
                AI.SelectCard(target);
                return true;
            }
            return false;
        }

        private bool CedEffect()
        {
            if (Bot.LifePoints <= 1500) return false;
            int enemyTotal = Enemy.GetMonsterCount() + Enemy.GetSpellCount() + Enemy.Hand.Count;
            int botTotal = Bot.GetMonsterCount() + Bot.GetSpellCount() + Bot.Hand.Count;
            return enemyTotal >= botTotal && Enemy.LifePoints <= (enemyTotal + botTotal) * 300 + 1500;
        }

        private bool RelinquishedEffect()
        {
            ClientCard best = Util.GetBestEnemyMonster(false, true);
            if (best == null) return false;
            AI.SelectCard(best);
            return true;
        }

        private bool BreakerEffect()
        {
            ClientCard st = Util.GetBestEnemySpell();
            if (st == null) return false;
            AI.SelectCard(st);
            return true;
        }

        private bool TribeEffect()
        {
            if (Bot.Hand.Count == 0) return false;
            ClientCard best = Util.GetBestEnemyMonster(true);
            return best != null && !Bot.GetMonsters().Any(m => m.Race == best.Race);
        }

        private bool ExiledForceEffect()
        {
            ClientCard best = Util.GetBestEnemyMonster(false, true);
            if (best == null) return false;
            if (best.Attack >= 1700 || best.IsFacedown())
            {
                AI.SelectCard(best);
                return true;
            }
            return false;
        }

        private bool AbyssSoldierEffect()
        {
            ClientCard target = Util.GetBestEnemyMonster(false, true) ?? Util.GetBestEnemySpell();
            if (target == null || !Bot.Hand.Any(c => (c.Attribute & (int)CardAttribute.Water) != 0)) return false;
            AI.SelectCard(target);
            return true;
        }

        private bool DaedalusEffect()
        {
            return Enemy.GetMonsterCount() + Enemy.GetSpellCount() >= 2;
        }

        private bool GunDragonEffect()
        {
            ClientCard target = Util.GetBestEnemyCard(false, true);
            if (target == null) return false;
            AI.SelectCard(target);
            return true;
        }

        private bool TsukuyomiEffect()
        {
            ClientCard threat = Enemy.GetMonsters().FirstOrDefault(m => m.IsFaceup() && m.Attack >= 1500 && m.Defense < 1100);
            if (threat != null)
            {
                AI.SelectCard(threat);
                return true;
            }
            ClientCard mof = Bot.GetMonsters().FirstOrDefault(m => m.IsFaceup() && m.IsCode(GoatCardId.MagicianOfFaith));
            if (mof != null)
            {
                AI.SelectCard(mof);
                return true;
            }
            return false;
        }

        private bool MagicianOfFaithEffect()
        {
            int[] priority = {
                GoatCardId.PotOfGreed, GoatCardId.GracefulCharity, GoatCardId.MonsterReborn,
                GoatCardId.Raigeki, GoatCardId.ChangeOfHeart, GoatCardId.HeavyStorm,
                GoatCardId.DelinquentDuo, GoatCardId.SnatchSteal, GoatCardId.Metamorphosis,
                GoatCardId.PrematureBurial, GoatCardId.BookOfMoon
            };
            foreach (int pid in priority)
            {
                ClientCard c = Bot.Graveyard.FirstOrDefault(g => g.IsCode(pid));
                if (c != null)
                {
                    AI.SelectCard(c);
                    return true;
                }
            }
            ClientCard anySpell = Bot.Graveyard.FirstOrDefault(g => g.IsSpell());
            if (anySpell != null)
            {
                AI.SelectCard(anySpell);
                return true;
            }
            return false;
        }

        private bool ScarabsEffect()
        {
            ClientCard target = Util.GetBestEnemyMonster(false, true);
            if (target == null) return false;
            AI.SelectCard(target);
            return true;
        }

        private bool LocustsEffect()
        {
            ClientCard target = Util.GetBestEnemySpell();
            if (target == null) return false;
            AI.SelectCard(target);
            return true;
        }

        private bool LilyEffect()
        {
            return Bot.LifePoints > 2500 && (Duel.Phase == DuelPhase.Battle || Duel.Phase == DuelPhase.BattleStart);
        }

        private bool FlipSetCheck()
        {
            if (Difficulty <= 1 && !Card.IsCode(GoatCardId.ManEaterBug)) return false;
            if (SetPreferredMonsters.Contains(Card.Id)) return true;
            return Card.Defense >= 1800 && Card.Attack < 1300;
        }

        private bool GenericGoatSummon()
        {
            if (SetPreferredMonsters.Contains(Card.Id) && Difficulty >= 2)
                return false;
            if (Card.Level <= 4)
                return true;
            // Tribute Summon evaluation
            int tributesNeeded = Card.Level >= 7 ? 2 : 1;
            var botMonsters = Bot.GetMonsters();
            if (botMonsters.Count < tributesNeeded)
                return false;
            int myBestAtk = botMonsters.OrderByDescending(m => m.Attack).FirstOrDefault()?.Attack ?? 0;
            // Never tribute a monster that's already stronger than the tribute summon unless it's Jinzo/Airknight/Boss
            if (tributesNeeded == 1 && myBestAtk >= Card.Attack && !Card.IsCode(GoatCardId.Jinzo) && !Card.IsCode(GoatCardId.AirknightParshath))
                return false;
            return DefaultMonsterSummon();
        }

        private bool GenericGoatDefenseSet()
        {
            if (Card.Level > 4) return false;
            return Card.Defense > Card.Attack && Card.Attack < 1400;
        }

        private bool EquipBestBotMonster()
        {
            ClientCard best = Util.GetBestBotMonster(true);
            if (best == null) return false;
            AI.SelectCard(best);
            return true;
        }

        private bool WaveMotionEffect()
        {
            if (Card.Location == CardLocation.SpellZone)
            {
                // Fire Wave-Motion Cannon if it wins the game or has >= 3000 burn
                int counters = Card.Overlays?.Count ?? 0;
                return Enemy.LifePoints <= 2000 || Duel.Turn >= 8;
            }
            return true;
        }

        private bool FloodgateEffect()
        {
            return Util.IsOneEnemyBetter(true) || Enemy.GetMonsterCount() > Bot.GetMonsterCount();
        }

        private bool SwordsEffect()
        {
            return !Bot.HasInSpellZone(GoatCardId.SwordsOfRevealingLight) && Enemy.GetMonsterCount() > 0;
        }

        private bool LimiterRemovalEffect()
        {
            return Duel.Phase == DuelPhase.BattleStart && Bot.GetMonsters().Any(m => m.IsFaceup() && (m.Race & (int)CardRace.Machine) != 0);
        }

        private bool EnemyControllerEffect()
        {
            if (Duel.Player == 1 && Duel.Phase == DuelPhase.BattleStart)
            {
                ClientCard atk = Enemy.BattlingMonster;
                if (atk != null && (Bot.GetMonsterCount() == 0 || atk.Attack >= (Util.GetBestBotMonster()?.Attack ?? 0)))
                {
                    AI.SelectCard(atk);
                    return true;
                }
            }
            return false;
        }

        private bool GoatScapegoatEffect()
        {
            if (Difficulty >= 4)
                return DefaultScapegoat();
            return Duel.Player == 1 && (Duel.Phase == DuelPhase.End || Enemy.GetMonsterCount() > 0);
        }

        private bool BattleTrickEffect()
        {
            return Duel.Phase >= DuelPhase.BattleStart && Duel.Phase <= DuelPhase.Battle;
        }

        private bool GoatMonsterRepos()
        {
            if (SetPreferredMonsters.Contains(Card.Id) && Card.IsFacedown() && Difficulty >= 3)
            {
                // Flip summon Flip monsters when safe or useful
                if (Card.IsCode(GoatCardId.ManEaterBug) || Card.IsCode(GoatCardId.OldVindictiveMagician))
                    return Enemy.GetMonsterCount() > 0;
                if (Card.IsCode(GoatCardId.MagicianOfFaith))
                    return Bot.Graveyard.Any(g => g.IsSpell());
                if (Card.IsCode(GoatCardId.StealthBird) || Card.IsCode(GoatCardId.SwarmOfScarabs) || Card.IsCode(GoatCardId.SwarmOfLocusts))
                    return true;
            }
            return DefaultMonsterRepos();
        }

        private bool GoatSpellSet()
        {
            if (Card.IsTrap() || Card.HasType(CardType.QuickPlay))
                return Bot.GetSpellCountWithoutField() < 4;
            return false;
        }

        private bool MirrorForceEffect()
        {
            if (Duel.Player == 0) return false;
            if (Difficulty >= 5)
            {
                int enemyAtkCount = Enemy.GetMonsters().Count(m => m.IsAttack());
                return enemyAtkCount >= 2 || Util.GetTotalAttackingMonsterAttack(1) >= Bot.LifePoints || (Enemy.BattlingMonster?.Attack ?? 0) >= 1800;
            }
            return DefaultTrap();
        }

        private bool TorrentialEffect()
        {
            if (Difficulty >= 4)
                return DefaultTorrentialTribute();
            return Enemy.GetMonsterCount() > Bot.GetMonsterCount();
        }

        private bool RingOfDestructionEffect()
        {
            ClientCard best = Util.GetBestEnemyMonster(true, true);
            if (best == null) return false;
            if (Enemy.LifePoints <= best.Attack && Bot.LifePoints > best.Attack)
            {
                AI.SelectCard(best);
                return true;
            }
            if (Duel.Player == 1 && best.Attack >= 1700 && Bot.LifePoints > best.Attack + 1000)
            {
                AI.SelectCard(best);
                return true;
            }
            return false;
        }

        private bool AttackResponseTrap()
        {
            if (Duel.Player == 0) return false;
            ClientCard atk = Enemy.BattlingMonster;
            if (atk == null) return false;
            if (Difficulty >= 4)
                return atk.Attack >= 1400 || Util.GetTotalAttackingMonsterAttack(1) >= Bot.LifePoints || Bot.GetMonsterCount() == 0;
            return true;
        }

        private bool SummonTrapEffect()
        {
            if (Duel.Player == 0) return false;
            return Difficulty <= 3 || Enemy.GetMonsters().Any(m => m.Attack >= 1500);
        }

        private bool DustTornadoEffect()
        {
            if (Duel.Player == 1 && (Duel.Phase == DuelPhase.End || Util.IsChainTarget(Card)))
            {
                ClientCard target = Util.GetBestEnemySpell();
                if (target != null)
                {
                    AI.SelectCard(target);
                    return true;
                }
            }
            return false;
        }

        private bool ImperialOrderEffect()
        {
            return Duel.LastChainPlayer == 1 && Bot.LifePoints > 1400;
        }

        private bool SolemnJudgmentEffect()
        {
            if (Bot.LifePoints <= 1200) return false;
            if (Difficulty >= 5)
                return Duel.LastChainPlayer == 1 && DefaultSolemnJudgment();
            return Duel.LastChainPlayer == 1;
        }

        private bool WabokuEffect()
        {
            return Duel.Player == 1 && Duel.Phase == DuelPhase.BattleStart && Enemy.GetMonsterCount() > 0 && Util.IsOneEnemyBetter(true);
        }

        private bool CeasefireEffect()
        {
            int effCount = Bot.GetMonsters().Count(m => m.IsFaceup() && m.HasType(CardType.Effect))
                         + Enemy.GetMonsters().Count(m => m.HasType(CardType.Effect) || m.IsFacedown());
            return effCount >= 2;
        }

        private bool OjamaTrioEffect() => Enemy.GetMonsterCount() <= 2;

        private bool NightmareWheelEffect()
        {
            ClientCard target = Util.GetBestEnemyMonster(true, true);
            if (target == null || target.Attack < 1200) return false;
            AI.SelectCard(target);
            return true;
        }

        private bool TornadoWallEffect() => Bot.HasInSpellZone(GoatCardId.Umi, true) || Bot.HasInSpellZone(GoatCardId.ALegendaryOcean, true);

        private bool EquipTrapEffect()
        {
            if (Duel.Phase != DuelPhase.BattleStart && Duel.Phase != DuelPhase.Damage) return false;
            ClientCard best = Util.GetBestBotMonster(true);
            if (best == null) return false;
            AI.SelectCard(best);
            return true;
        }

        private bool MagicJammerEffect() => Duel.LastChainPlayer == 1 && Bot.Hand.Count > 0;
    }

    [Deck("GoatFairy", "anzu_strict", "Easy")]
    public class GoatFairyExecutor : GoatBaseExecutor { public GoatFairyExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatDino", "ryuzaki_strict", "Easy")]
    public class GoatDinoExecutor : GoatBaseExecutor { public GoatDinoExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatInsect", "haga_strict", "Normal")]
    public class GoatInsectExecutor : GoatBaseExecutor { public GoatInsectExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatWater", "kajiki_strict", "Normal")]
    public class GoatWaterExecutor : GoatBaseExecutor { public GoatWaterExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatHarpie", "mai_strict", "Normal")]
    public class GoatHarpieExecutor : GoatBaseExecutor { public GoatHarpieExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatMachine", "keith_strict", "Normal")]
    public class GoatMachineExecutor : GoatBaseExecutor { public GoatMachineExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatJonouchi", "jonouchi_strict", "Normal")]
    public class GoatJonouchiExecutor : GoatBaseExecutor { public GoatJonouchiExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatPegasus", "pegasus_strict", "Normal")]
    public class GoatPegasusExecutor : GoatBaseExecutor { public GoatPegasusExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatBakura", "bakura_strict", "Hard")]
    public class GoatBakuraExecutor : GoatBaseExecutor { public GoatBakuraExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatMarik", "marik_strict", "Hard")]
    public class GoatMarikExecutor : GoatBaseExecutor { public GoatMarikExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatKaiba", "kaiba_strict", "Hard")]
    public class GoatKaibaExecutor : GoatBaseExecutor { public GoatKaibaExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatYugi", "yugi_strict", "Hard")]
    public class GoatYugiExecutor : GoatBaseExecutor { public GoatYugiExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }

    [Deck("GoatControl", "yugi_master_strict", "Hard")]
    public class GoatControlExecutor : GoatBaseExecutor { public GoatControlExecutor(GameAI ai, Duel duel) : base(ai, duel) { } }
}
