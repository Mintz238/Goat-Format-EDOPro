using System;
using System.Collections.Generic;
using System.Linq;
using YGOSharp.OCGWrapper.Enums;
using WindBot;
using WindBot.Game;
using WindBot.Game.AI;

namespace WindBot.Game.AI.Decks
{
    public abstract partial class GoatBaseExecutor : DefaultExecutor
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
            public const int Reasoning = 58577036;
            public const int MonsterGate = 43040603;
            public const int DimensionFusion = 23557835;
            public const int BookOfTaiyou = 38699854;
            public const int TheShallowGrave = 43434803;
            public const int SoulExchange = 68005187;
            public const int BrainControl = 87910978;
            public const int UpstartGoblin = 70368879;
            public const int ToonTableOfContents = 89997728;
            public const int GiantTrunade = 42703248;
            public const int LevelUp = 25290459;
            public const int RoyalTribute = 72405967;
            public const int Necrovalley = 47355498;
            public const int BigBangShot = 61127349;
            public const int LastWill = 85602018;
            public const int OjamaDeltaHurricane = 8251996;

            // Equips, fields and other cards of the character decks
            public const int Amplifier = 303660;
            public const int TheAForces = 403847;
            public const int DragonTreasure = 1435851;
            public const int CestusOfDagla = 28106077;
            public const int RaiseBodyHeat = 51267887;
            public const int LegendarySword = 61854111;
            public const int LaserCannonArmor = 77007920;
            public const int Mountain = 50913601;
            public const int Sogen = 86318356;
            public const int Yami = 59197169;
            public const int BookOfLife = 2204140;
            public const int CallOfTheMummy = 4861205;
            public const int DarkMagicAttack = 2314238;
            public const int ThousandKnives = 63391643;
            public const int SoulRelease = 5758500;
            public const int TriangleEcstasySpark = 12181376;
            public const int HarpieLadySisters = 12206212;
            public const int DeSpell = 19159413;
            public const int JamBreedingMachine = 21770260;
            public const int UltraEvolutionPill = 22431243;
            public const int CostDown = 23265313;
            public const int InsectBarrier = 23615409;
            public const int Riryoku = 34016756;
            public const int SecondCoinToss = 36562627;
            public const int InfernoFireBlast = 52684508;
            public const int RedEyesBlackDragon = 74677422;
            public const int CardOfSafeReturn = 57953380;
            public const int ColdWave = 60682203;
            public const int StampingDestruction = 81385346;
            public const int InfiniteCards = 94163677;
            public const int Ectoplasmer = 97342942;
            public const int Reinforcements = 17814387;
            public const int RushRecklessly = 70046172;
            public const int CastleWalls = 44209392;
            public const int SpellbindingCircle = 18807108;
            public const int ShadowSpell = 29267084;
            public const int JamDefender = 21558682;
            public const int EmbodimentOfApophis = 28649820;
            public const int ThreateningRoar = 36361633;
            public const int DivineWrath = 49010598;
            public const int EmergencyProvisions = 53046408;
            public const int DragonsRage = 54178050;
            public const int TrapDustshoot = 64697231;
            public const int CurseOfAnubis = 66742250;
            public const int MystikWok = 80161395;
            public const int ZeroGravity = 83133491;
            public const int BlastHeldByATribute = 89041555;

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
            public const int SkillDrain = 82732705;
            public const int RoyalDecree = 51452091;
            public const int ReturnFromDifferentDimension = 27174286;
            public const int RiteOfSpirit = 30450531;
            public const int SecretBarrel = 27053506;
            public const int JustDesserts = 24068492;
            public const int TimeSeal = 35316708;
            public const int DropOff = 55773067;
            public const int CompulsoryEvacuationDevice = 94192409;

            // Additional Bosses & Meta Engines
            public const int ChaosSorcerer = 9596126;
            public const int ThunderDragon = 31786629;
            public const int RescueCat = 14878871;
            public const int StrikeNinja = 41006930;
            public const int BazooTheSoulEater = 40133511;
            public const int ZaborgTheThunderMonarch = 51945556;
            public const int MobiusTheFrostMonarch = 4929256;
            public const int GatlingDragon = 87751584;
            public const int DarkBladeTheDragonKnight = 86805855;
            public const int ReaperOnTheNightmare = 85684223;
            public const int GravekeepersSpy = 24317029;
            public const int DesLacooda = 2326738;
            public const int ApprenticeMagician = 9156135;
            public const int MagicalMerchant = 32362575;
            public const int ArmedDragonLV5 = 46384672;
            public const int ArmedDragonLV7 = 73879377;
            public const int XYZDragonCannon = 91998119;
            public const int KingOfTheSwamp = 79109599;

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
            public const int NightAssailant = 16226786;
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
            GoatCardId.SinisterSerpent, GoatCardId.GravekeepersSpy, GoatCardId.DesLacooda,
            GoatCardId.ApprenticeMagician, GoatCardId.MagicalMerchant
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
            Difficulty = Math.Clamp(Program.BotDifficulty, 1, 10);

            // 0. Only legal as the first action of Main Phase 1
            AddExecutor(ExecutorType.Activate, GoatCardId.ColdWave, () => Enemy.GetSpellCount() >= 2 && Bot.GetMonsterCount() > 0);

            // 1. Draw, Thinning & Hand Disruption Spells (Always highest priority in Main Phase)
            AddExecutor(ExecutorType.Activate, GoatCardId.ThunderDragon, ThunderDragonEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.UpstartGoblin);
            AddExecutor(ExecutorType.Activate, GoatCardId.ToonTableOfContents);
            AddExecutor(ExecutorType.Activate, GoatCardId.PotOfGreed);
            AddExecutor(ExecutorType.Activate, GoatCardId.GracefulCharity, GracefulCharityEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.DelinquentDuo, DelinquentDuoEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Confiscation, HandPeekEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.TheForcefulSentry, HandPeekEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.PainfulChoice);
            AddExecutor(ExecutorType.Activate, GoatCardId.RoyalTribute, RoyalTributeEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.CardDestruction, CardDestructionEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.KingOfTheSwamp, KingOfTheSwampEffect);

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
            AddExecutor(ExecutorType.Activate, GoatCardId.Necrovalley, FieldSpellEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Mountain, () => RaceField(CardRace.Dragon, CardRace.WindBeast, CardRace.Thunder));
            AddExecutor(ExecutorType.Activate, GoatCardId.Sogen, () => RaceField(CardRace.Warrior, CardRace.BeastWarrior));
            AddExecutor(ExecutorType.Activate, GoatCardId.Yami, () => RaceField(CardRace.Fiend, CardRace.SpellCaster));
            AddExecutor(ExecutorType.Activate, GoatCardId.ToonWorld, ToonWorldEffect);

            // 3. Backrow Removal
            AddExecutor(ExecutorType.Activate, GoatCardId.DeSpell, DeSpellEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.StampingDestruction, StampingDestructionEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.DarkMagicAttack, () => Enemy.GetSpellCount() > 0);
            AddExecutor(ExecutorType.Activate, GoatCardId.HarpiesFeatherDuster, () => SmartAt("spell") ? SmartDuster() : DefaultHarpiesFeatherDusterFirst());
            AddExecutor(ExecutorType.Activate, GoatCardId.HeavyStorm, SmartHeavyStormEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.GiantTrunade, GiantTrunadeEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.MysticalSpaceTyphoon, SmartMstEffect);

            // 4. Board Clears & Targeted Removal
            AddExecutor(ExecutorType.Activate, GoatCardId.ThousandKnives, ThousandKnivesEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Raigeki, () => SmartAt("spell") ? SmartSweep(false) : DefaultRaigeki());
            AddExecutor(ExecutorType.Activate, GoatCardId.DarkHole, () => SmartAt("spell") ? SmartSweep(true) : DefaultDarkHole());
            AddExecutor(ExecutorType.Activate, GoatCardId.SmashingGround, () => SmartAt("spell")
                ? SmartDestroyOne(Enemy.GetMonsters().Where(m => m.IsFaceup()).OrderByDescending(m => m.Defense).FirstOrDefault()) : DefaultSmashingGround());
            AddExecutor(ExecutorType.Activate, GoatCardId.Fissure, FissureEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.NoblemanOfCrossout, NoblemanEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.BurstStreamOfDestruction, BurstStreamEffect);

            // 5. Revival, Control & Combos
            AddExecutor(ExecutorType.Activate, GoatCardId.BookOfLife, BookOfLifeEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.CallOfTheMummy, CallOfTheMummyEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.UltraEvolutionPill, EvolutionPillEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.CostDown, CostDownEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.SoulRelease, SoulReleaseEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.Reasoning);
            AddExecutor(ExecutorType.Activate, GoatCardId.MonsterGate, MonsterGateEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.DimensionFusion, DimensionFusionEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.LevelUp);
            AddExecutor(ExecutorType.Activate, GoatCardId.OjamaDeltaHurricane);
            AddExecutor(ExecutorType.Activate, GoatCardId.LastWill);
            AddExecutor(ExecutorType.Activate, GoatCardId.BookOfTaiyou, BookOfTaiyouEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.TheShallowGrave, ShallowGraveEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.BrainControl, BrainControlEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.SoulExchange, SoulExchangeEffect);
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
            AddExecutor(ExecutorType.SpSummon, GoatCardId.ChaosSorcerer);
            AddExecutor(ExecutorType.SpSummon, GoatCardId.XYZDragonCannon);
            AddExecutor(ExecutorType.SpSummon, GoatCardId.DarkNecrofear);
            AddExecutor(ExecutorType.SpSummon, GoatCardId.LavaGolem, LavaGolemEffect);
            AddExecutor(ExecutorType.SpSummon, GoatCardId.Relinquished);

            // 7. Key Monster Effects
            AddExecutor(ExecutorType.Activate, GoatCardId.BlackLusterSoldierEotB, BlsEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ChaosEmperorDragon, CedEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ChaosSorcerer, ChaosSorcererEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.RescueCat, RescueCatEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.BazooTheSoulEater, BazooEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.StrikeNinja, StrikeNinjaEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ArmedDragonLV5, ArmedDragonEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ArmedDragonLV7, ArmedDragonEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.XYZDragonCannon, GunDragonEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ZaborgTheThunderMonarch, GunDragonEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.MobiusTheFrostMonarch, LocustsEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.DesLacooda);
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

            // 7b. Draw / search / revive effects of cards without an executor of their own
            AddEarlyGenericExecutors();

            // 8. Normal Summon & Flip Set
            AddExecutor(ExecutorType.MonsterSet, SmartSet);   // Journey: see GoatJourneyLogic
            AddExecutor(ExecutorType.Summon, SmartSummon);
            AddExecutor(ExecutorType.MonsterSet, FlipSetCheck);
            AddExecutor(ExecutorType.Summon, GenericGoatSummon);
            AddExecutor(ExecutorType.MonsterSet, GenericGoatDefenseSet);

            // 9. Equips, Quick-Plays, Floodgates & Burn Spells
            AddExecutor(ExecutorType.Activate, GoatCardId.UnitedWeStand, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.MagePower, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.AxeOfDespair, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.MalevolentNuzzler, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.SilverBowAndArrow, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.BigBangShot, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.Completed7, EquipBestBotMonster);
            AddExecutor(ExecutorType.Activate, GoatCardId.DianKeto);
            AddExecutor(ExecutorType.Activate, GoatCardId.Amplifier, () => SelectOwn(m => m.IsCode(GoatCardId.Jinzo)));
            AddExecutor(ExecutorType.Activate, GoatCardId.DragonTreasure, () => EquipRace(CardRace.Dragon));
            AddExecutor(ExecutorType.Activate, GoatCardId.CestusOfDagla, () => EquipRace(CardRace.Fairy));
            AddExecutor(ExecutorType.Activate, GoatCardId.RaiseBodyHeat, () => EquipRace(CardRace.Dinosaur));
            AddExecutor(ExecutorType.Activate, GoatCardId.LegendarySword, () => EquipRace(CardRace.Warrior));
            AddExecutor(ExecutorType.Activate, GoatCardId.LaserCannonArmor, () => EquipRace(CardRace.Insect));
            AddExecutor(ExecutorType.Activate, GoatCardId.TheAForces,
                () => FirstCopy() && Bot.GetMonsters().Any(m => m.IsFaceup() && m.HasRace(CardRace.Warrior)));
            AddExecutor(ExecutorType.Activate, GoatCardId.TriangleEcstasySpark,
                () => Bot.GetMonsters().Any(m => m.IsAttack() && m.IsCode(GoatCardId.HarpieLadySisters)));
            AddExecutor(ExecutorType.Activate, GoatCardId.Riryoku, RiryokuEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.InfernoFireBlast,
                () => Enemy.LifePoints <= 2400 || Util.IsOneEnemyBetter(true));
            AddExecutor(ExecutorType.Activate, GoatCardId.JamBreedingMachine,
                () => FirstCopy() && !Bot.Hand.Any(c => c.IsMonster() && c.Level <= 4));
            AddExecutor(ExecutorType.Activate, GoatCardId.SecondCoinToss, FirstCopy);
            AddExecutor(ExecutorType.Activate, GoatCardId.CardOfSafeReturn, FirstCopy);
            AddExecutor(ExecutorType.Activate, GoatCardId.InfiniteCards, () => FirstCopy() && Bot.Hand.Count >= 6);
            AddExecutor(ExecutorType.Activate, GoatCardId.InsectBarrier,
                () => FirstCopy() && Enemy.GetMonsters().Any(m => m.IsFaceup() && m.HasRace(CardRace.Insect)));
            // the turn player tributes: wait until only the opponent has something to lose
            AddExecutor(ExecutorType.Activate, GoatCardId.Ectoplasmer,
                () => FirstCopy() && Bot.GetMonsterCount() == 0 && Enemy.GetMonsterCount() > 0);
            AddExecutor(ExecutorType.Activate, GoatCardId.WaveMotionCannon, WaveMotionEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.DarkRoomOfNightmare);
            AddExecutor(ExecutorType.Activate, GoatCardId.MessengerOfPeace, FloodgateEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.SwordsOfRevealingLight, SwordsEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.LimiterRemoval, LimiterRemovalEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.BookOfMoon, () => SmartAt("spell") ? SmartTurnDown() : DefaultBookOfMoon());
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
            AddExecutor(ExecutorType.Activate, GoatCardId.CallOfTheHaunted, () => SmartAt("trap") ? SmartCallOfTheHaunted() : DefaultCallOfTheHaunted());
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
            AddExecutor(ExecutorType.Activate, GoatCardId.SkillDrain, SkillDrainEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.RoyalDecree, RoyalDecreeEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ReturnFromDifferentDimension, ReturnDimensionEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.RiteOfSpirit);
            AddExecutor(ExecutorType.Activate, GoatCardId.SecretBarrel, BurnTrapEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.JustDesserts, BurnTrapEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.TimeSeal, DrawPhaseTrapEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.DropOff, DrawPhaseTrapEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.CompulsoryEvacuationDevice, AttackResponseTrap);

            // 12. Battle tricks and traps of the character decks
            AddExecutor(ExecutorType.Activate, GoatCardId.Reinforcements, () => BattleBoost(500, 0));
            AddExecutor(ExecutorType.Activate, GoatCardId.RushRecklessly, () => BattleBoost(700, 0));
            AddExecutor(ExecutorType.Activate, GoatCardId.CastleWalls, () => BattleBoost(0, 500));
            AddExecutor(ExecutorType.Activate, GoatCardId.SpellbindingCircle, BindAttacker);
            AddExecutor(ExecutorType.Activate, GoatCardId.ShadowSpell, BindAttacker);
            AddExecutor(ExecutorType.Activate, GoatCardId.JamDefender, () => Duel.Player == 1);
            AddExecutor(ExecutorType.Activate, GoatCardId.BlastHeldByATribute, () => Duel.Player == 1);
            AddExecutor(ExecutorType.Activate, GoatCardId.EmbodimentOfApophis,
                () => Duel.Player == 1 || Bot.GetMonsterCount() == 0);
            AddExecutor(ExecutorType.Activate, GoatCardId.ThreateningRoar, ThreateningRoarEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.CurseOfAnubis,
                () => Duel.Player == 1 && InBattlePhase() && Enemy.GetMonsters().Any(m => m.IsAttack() && m.HasType(CardType.Effect)));
            AddExecutor(ExecutorType.Activate, GoatCardId.DivineWrath, () => Duel.LastChainPlayer == 1 && Bot.Hand.Count > 0);
            AddExecutor(ExecutorType.Activate, GoatCardId.EmergencyProvisions, EmergencyProvisionsEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.DragonsRage,
                () => FirstCopy() && Bot.GetMonsters().Any(m => m.IsFaceup() && m.HasRace(CardRace.Dragon)));
            AddExecutor(ExecutorType.Activate, GoatCardId.TrapDustshoot);
            AddExecutor(ExecutorType.Activate, GoatCardId.MystikWok, MystikWokEffect);
            AddExecutor(ExecutorType.Activate, GoatCardId.ZeroGravity, ZeroGravityEffect);

            // 13. Everything else (cards without an executor of their own)
            AddLateGenericExecutors();
        }

        // --- Helpers ---
        // Only the bot's own monsters are offered as targets of a buff: with none, the engine
        // could still allow the card on an opponent's monster.
        private bool SelectOwn(Func<ClientCard, bool> filter)
        {
            List<ClientCard> targets = Bot.GetMonsters().Where(m => m.IsFaceup() && filter(m))
                .OrderByDescending(m => m.Attack).ToList();
            if (targets.Count == 0) return false;
            AI.SelectCard(targets);
            return true;
        }

        private bool EquipRace(CardRace race) => SelectOwn(m => m.HasRace(race));

        // continuous cards: a second face-up copy adds nothing
        private bool FirstCopy() => Card.Location == CardLocation.SpellZone && Card.IsFaceup()
            || !Bot.GetSpells().Any(c => c.IsFaceup() && c.IsCode(Card.Id));

        private bool RaceField(params CardRace[] races) => Bot.SpellZone[5] == null
            && Bot.GetMonsters().Concat(Bot.Hand).Any(c => c.IsMonster() && races.Any(r => c.HasRace(r)));

        private bool InBattlePhase() => Duel.Phase >= DuelPhase.BattleStart && Duel.Phase <= DuelPhase.Battle;

        // only when the bonus turns a lost battle into a won (attack) or survived (defense) one
        private bool BattleBoost(int atk, int def)
        {
            ClientCard mine = Bot.BattlingMonster, foe = Enemy.BattlingMonster;
            if (mine == null || foe == null || !InBattlePhase()) return false;
            int theirs = foe.IsAttack() ? foe.Attack : foe.Defense;
            bool helps = mine.IsAttack()
                ? atk > 0 && mine.Attack <= theirs && mine.Attack + atk > theirs
                : def > 0 && mine.Defense < theirs && mine.Defense + def >= theirs;
            if (helps) AI.SelectCard(mine);
            return helps;
        }

        private bool BindAttacker()
        {
            if (Duel.Player != 1 || Enemy.BattlingMonster == null) return false;
            AI.SelectCard(Enemy.BattlingMonster);
            return true;
        }

        private bool DeSpellEffect()
        {
            ClientCard target = Util.GetBestEnemySpell();
            if (target == null) return false;
            AI.SelectCard(target);
            return true;
        }

        private bool StampingDestructionEffect()
            => Bot.GetMonsters().Any(m => m.IsFaceup() && m.HasRace(CardRace.Dragon)) && DeSpellEffect();

        private bool ThousandKnivesEffect()
        {
            ClientCard target = Util.GetBestEnemyMonster(false, true);
            if (target == null) return false;
            AI.SelectCard(target);
            return true;
        }

        private bool BookOfLifeEffect()
        {
            ClientCard zombie = Bot.Graveyard.Where(c => c.IsMonster() && c.HasRace(CardRace.Zombie))
                .OrderByDescending(c => c.Attack).FirstOrDefault();
            ClientCard theirs = Enemy.Graveyard.Where(c => c.IsMonster())
                .OrderByDescending(c => c.Attack).FirstOrDefault();
            if (zombie == null || theirs == null) return false;
            AI.SelectCard(zombie);
            AI.SelectNextCard(theirs);
            return true;
        }

        private bool CallOfTheMummyEffect()
        {
            ClientCard zombie = Bot.Hand.Where(c => c.IsMonster() && c.HasRace(CardRace.Zombie))
                .OrderByDescending(c => c.Attack).FirstOrDefault();
            if (zombie == null || !FirstCopy()) return false;
            if (Card.Location == CardLocation.SpellZone) AI.SelectCard(zombie);
            return true;
        }

        private bool EvolutionPillEffect()
        {
            ClientCard reptile = Bot.GetMonsters().Where(m => m.HasRace(CardRace.Reptile))
                .OrderBy(m => m.Attack).FirstOrDefault();
            ClientCard dino = Bot.Hand.Where(c => c.IsMonster() && c.HasRace(CardRace.Dinosaur))
                .OrderByDescending(c => c.Attack).FirstOrDefault();
            if (reptile == null || dino == null || dino.Attack <= reptile.Attack) return false;
            AI.SelectCard(reptile);
            AI.SelectNextCard(dino);
            return true;
        }

        // with no monster to tribute, make a Level 5-6 in hand summonable
        private bool CostDownEffect()
        {
            ClientCard big = Bot.Hand.Where(c => c.IsMonster() && (c.Level == 5 || c.Level == 6))
                .OrderByDescending(c => c.Attack).FirstOrDefault();
            if (big == null || Bot.GetMonsterCount() > 0) return false;
            List<ClientCard> discard = Bot.Hand.Where(c => c != big && c != Card).OrderBy(c => c.IsMonster()).ToList();
            if (discard.Count == 0) return false;
            AI.SelectCard(discard);
            return true;
        }

        private bool SoulReleaseEffect()
        {
            if (Enemy.Graveyard.Count < 3) return false;
            AI.SelectCard(Enemy.Graveyard.ToList());
            return true;
        }

        private bool RiryokuEffect()
        {
            ClientCard mine = Bot.GetMonsters().Where(m => m.IsAttack()).OrderByDescending(m => m.Attack).FirstOrDefault();
            ClientCard foe = Enemy.GetMonsters().Where(m => m.IsFaceup()).OrderByDescending(m => m.Attack).FirstOrDefault();
            if (mine == null || foe == null || Duel.Turn == 1 || mine.Attack > foe.Attack) return false;
            AI.SelectCard(new List<ClientCard> { foe, mine });
            AI.SelectNextCard(foe); // the one whose ATK is halved
            return true;
        }

        private bool ThreateningRoarEffect()
        {
            if (Duel.Player != 1 || !InBattlePhase()) return false;
            List<ClientCard> attackers = Enemy.GetMonsters().Where(m => m.IsAttack()).ToList();
            return attackers.Count > 0
                && (Bot.GetMonsterCount() == 0 || Util.IsOneEnemyBetter(true) || attackers.Sum(m => m.Attack) >= Bot.LifePoints);
        }

        // in answer to the opponent (their removal would take the cards anyway) or when low on LP
        private bool EmergencyProvisionsEffect()
        {
            List<ClientCard> others = Bot.GetSpells().Where(c => c != Card).ToList();
            bool answer = Duel.LastChainPlayer == 1 && others.Count >= 2;
            if (!answer && !(Bot.LifePoints <= 1500 && others.Count >= 1)) return false;
            AI.SelectCard(others);
            return true;
        }

        private bool MystikWokEffect()
        {
            ClientCard mine = Bot.BattlingMonster, foe = Enemy.BattlingMonster;
            if (Duel.Player != 1 || mine == null || foe == null || foe.Attack <= mine.Attack) return false;
            AI.SelectCard(mine);
            return true;
        }

        private bool ZeroGravityEffect()
        {
            ClientCard foe = Enemy.BattlingMonster;
            if (Duel.Player != 1 || foe == null) return false;
            ClientCard best = Util.GetBestBotMonster();
            return best == null || foe.Attack > best.Attack;
        }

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
            // my own copy that lies face-down in the Field Zone can be turned up
            if (Card.Location == CardLocation.SpellZone && Card.IsFacedown()) return true;
            if (Bot.HasInSpellZone(Card.Id, false, true)) return false;
            return DefaultField() || Smart && Bot.SpellZone[5].IsFacedown();
        }

        private bool ToonWorldEffect()
        {
            if (Bot.HasInSpellZone(GoatCardId.ToonWorld) || Bot.LifePoints <= 1500) return false;
            return true;
        }

        private bool FissureEffect() => SmartAt("spell")
            ? SmartDestroyOne(Enemy.GetMonsters().Where(m => m.IsFaceup()).OrderBy(m => m.Attack).FirstOrDefault())
            : Enemy.GetMonsters().Any(m => m.IsFaceup());
        private bool NoblemanEffect() => Enemy.GetMonsters().Any(m => m.IsFacedown());
        private bool BurstStreamEffect() => Bot.HasInMonstersZone(GoatCardId.BlueEyesWhiteDragon, true) && Enemy.GetMonsterCount() > 0;

        private bool TakeControlEffect()
        {
            if (Smart) return SmartTakeControl(Card.IsCode(GoatCardId.SnatchSteal));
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
            if (Smart && Card.IsCode(GoatCardId.MonsterReborn)) return SmartReborn();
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
            if (Difficulty >= 6)
            {
                var lv5 = Bot.GetMonsters().FirstOrDefault(m => m.Level == 5 && m.Attack < 2000);
                if (lv5 != null)
                {
                    AI.SelectCard(lv5);
                    AI.SelectCard(GoatCardId.DarkBalterTheTerrible, GoatCardId.ReaperOnTheNightmare);
                    return true;
                }
                var lv6 = Bot.GetMonsters().FirstOrDefault(m => m.Level == 6 && m.Attack < 2200);
                if (lv6 != null)
                {
                    AI.SelectCard(lv6);
                    AI.SelectCard(GoatCardId.RyuSenshi, GoatCardId.FiendSkullDragon);
                    return true;
                }
                var lv7 = Bot.GetMonsters().FirstOrDefault(m => m.Level == 7 && m.Attack < 2400);
                if (lv7 != null)
                {
                    AI.SelectCard(lv7);
                    AI.SelectCard(GoatCardId.KingDragun);
                    return true;
                }
            }
            return false;
        }

        private bool ThunderDragonEffect() => Card.Location == CardLocation.Hand && Difficulty >= 3;
        private bool RoyalTributeEffect() => Bot.HasInSpellZone(GoatCardId.Necrovalley, true) && Enemy.Hand.Count >= 2;
        private bool KingOfTheSwampEffect() => Card.Location == CardLocation.Hand && !Bot.HasInHand(GoatCardId.Polymerization);

        private bool SmartHeavyStormEffect()
        {
            if (Difficulty >= 7)
            {
                // Avoid blowing up our own critical floodgates/field engines
                if (Bot.HasInSpellZone(GoatCardId.SkillDrain, true)
                    || Bot.HasInSpellZone(GoatCardId.Necrovalley, true)
                    || Bot.HasInSpellZone(GoatCardId.MessengerOfPeace, true)
                    || Bot.HasInSpellZone(GoatCardId.GravityBind, true)
                    || Bot.HasInSpellZone(GoatCardId.LevelLimitAreaB, true))
                {
                    return false;
                }
            }
            return DefaultHeavyStorm();
        }

        private bool GiantTrunadeEffect()
        {
            return Enemy.GetSpellCount() >= 2 || (Enemy.GetSpellCount() >= 1 && Bot.GetMonsterCount() >= 2);
        }

        private bool SmartMstEffect()
        {
            if (Difficulty >= 7 && Card.Location == CardLocation.SpellZone && Duel.Player == 1 && Duel.Phase != DuelPhase.End && !Util.IsChainTarget(Card))
            {
                // Hold set MST for End Phase or chainable face-up threats
                bool hasFaceupThreat = Enemy.GetSpells().Any(s => s.IsFaceup() && (s.HasType(CardType.Continuous) || s.HasType(CardType.Field) || s.HasType(CardType.Equip)));
                if (!hasFaceupThreat) return false;
            }
            return DefaultMysticalSpaceTyphoon();
        }

        private bool MonsterGateEffect()
        {
            return Bot.GetMonsterCount() > 0 && (Bot.GetMonsters().Any(m => m.Attack <= 1400 || m.Level <= 3));
        }

        private bool DimensionFusionEffect()
        {
            if (Bot.LifePoints <= 2200) return false;
            int myBanished = Bot.Banished.Count(c => c.IsMonster());
            return myBanished >= 2;
        }

        private bool ReturnDimensionEffect()
        {
            if (Bot.LifePoints <= 1000) return false;
            int myBanished = Bot.Banished.Count(c => c.IsMonster());
            return myBanished >= 2 && (Duel.Player == 0 || Duel.Phase == DuelPhase.BattleStart);
        }

        private bool BookOfTaiyouEffect()
        {
            var jar = Bot.GetMonsters().FirstOrDefault(m => m.IsFacedown() && (m.IsCode(GoatCardId.MorphingJar) || m.IsCode(GoatCardId.CyberJar)));
            if (jar != null)
            {
                AI.SelectCard(jar);
                return true;
            }
            return false;
        }

        private bool ShallowGraveEffect()
        {
            return Bot.Graveyard.Any(g => g.IsMonster() && g.IsCanRevive()) && Bot.GetMonsterCount() < 5;
        }

        private bool BrainControlEffect()
        {
            if (Bot.LifePoints <= 1200) return false;
            return TakeControlEffect();
        }

        private bool SoulExchangeEffect()
        {
            return Enemy.GetMonsterCount() > 0 && Bot.Hand.Any(c => c.IsMonster() && c.Level >= 5);
        }

        private bool ChaosSorcererEffect()
        {
            ClientCard target = Util.GetProblematicEnemyMonster(0, true) ?? Util.GetBestEnemyMonster(true, true);
            if (target != null && (Difficulty >= 6 || target.Attack >= 1700))
            {
                AI.SelectCard(target);
                return true;
            }
            return false;
        }

        private bool RescueCatEffect() => Bot.GetMonsterCount() <= 4;

        private bool BazooEffect()
        {
            return Bot.Graveyard.Count(c => c.IsMonster()) >= 2;
        }

        private bool StrikeNinjaEffect()
        {
            if (Difficulty < 6) return false;
            return Util.IsChainTarget(Card) || (Duel.Player == 1 && Duel.Phase == DuelPhase.BattleStart && Util.IsOneEnemyBetter(true));
        }

        private bool ArmedDragonEffect()
        {
            ClientCard target = Util.GetBestEnemyMonster(true, true);
            return target != null && Bot.Hand.Any(c => c.IsMonster());
        }

        private bool SkillDrainEffect()
        {
            if (Bot.LifePoints <= 1500) return false;
            return Enemy.GetMonsters().Any(m => m.IsFaceup() && m.HasType(CardType.Effect)) || Bot.GetMonsterCount() > 0;
        }

        private bool RoyalDecreeEffect()
        {
            return Duel.LastChainPlayer == 1 || Enemy.GetSpellCount() >= 2;
        }

        private bool BurnTrapEffect()
        {
            if (Enemy.LifePoints <= 1500) return true;
            return (Enemy.GetMonsterCount() + Enemy.GetSpellCount() + Enemy.Hand.Count) >= 5;
        }

        private bool DrawPhaseTrapEffect()
        {
            return Duel.Player == 1 && (Duel.Phase == DuelPhase.Draw || Duel.Phase == DuelPhase.Standby);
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
            // High-tier Goat Control signature lock: flip own Thousand-Eyes Restrict face-down to reset its absorb!
            if (Difficulty >= 8)
            {
                ClientCard ter = Bot.GetMonsters().FirstOrDefault(m => m.IsFaceup() && m.IsCode(GoatCardId.ThousandEyesRestrict));
                if (ter != null && Enemy.GetMonsterCount() > 0)
                {
                    AI.SelectCard(ter);
                    return true;
                }
            }
            ClientCard threat = Enemy.GetMonsters().FirstOrDefault(m => m.IsFaceup() && m.Attack >= 1500 && m.Defense < 1100);
            if (threat != null)
            {
                AI.SelectCard(threat);
                return true;
            }
            ClientCard mof = Bot.GetMonsters().FirstOrDefault(m => m.IsFaceup() && (m.IsCode(GoatCardId.MagicianOfFaith) || m.IsCode(GoatCardId.Dekoichi) || m.IsCode(GoatCardId.MaskOfDarkness)));
            if (mof != null && Difficulty >= 5)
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
            if (SmartAt("summon")) return false;
            if (Difficulty <= 1 && !Card.IsCode(GoatCardId.ManEaterBug)) return false;
            if (SetPreferredMonsters.Contains(Card.Id)) return true;
            // every other Flip monster (its FLIP effect, or a Journey "when flipped" mod) is Set too, so it can happen
            if (IsSetFlip(Card)) return true;
            return Card.Defense >= 1800 && Card.Attack < 1300;
        }

        /// <summary>A Flip monster that needs no Tribute: worth Setting rather than Normal Summoning face-up.</summary>
        private static bool IsSetFlip(ClientCard card)
        {
            return card != null && card.HasType(CardType.Flip) && card.Level <= 4;
        }

        private bool GenericGoatSummon()
        {
            if (SmartAt("summon")) return false;
            if (SetPreferredMonsters.Contains(Card.Id) && Difficulty >= 2)
                return false;
            if (IsSetFlip(Card) && Difficulty >= 2)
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
            if (SmartAt("summon")) return false;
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
            if (SmartAt("spell")) return SmartTurnDown();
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
            if (Difficulty >= 6)
                return DefaultScapegoat();
            return Duel.Player == 1 && (Duel.Phase == DuelPhase.End || Enemy.GetMonsterCount() > 0);
        }

        private bool BattleTrickEffect()
        {
            return Duel.Phase >= DuelPhase.BattleStart && Duel.Phase <= DuelPhase.Battle;
        }

        private bool GoatMonsterRepos()
        {
            if (SmartAt("repos")) return SmartRepos();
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
            {
                int maxSet = Difficulty <= 2 ? 2 : (Difficulty <= 5 ? 3 : 4);
                return Bot.GetSpellCountWithoutField() < maxSet;
            }
            return false;
        }

        private bool MirrorForceEffect()
        {
            if (Duel.Player == 0) return false;
            if (Difficulty >= 7)
            {
                int enemyAtkCount = Enemy.GetMonsters().Count(m => m.IsAttack());
                return enemyAtkCount >= 2 || Util.GetTotalAttackingMonsterAttack(1) >= Bot.LifePoints || (Enemy.BattlingMonster?.Attack ?? 0) >= 1900;
            }
            return DefaultTrap();
        }

        private bool TorrentialEffect()
        {
            if (Difficulty >= 6)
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
            if (SmartAt("trap")) return !IgnoresMyTraps(atk) && WorthStopping(atk);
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
            if (SmartAt("trap")) return SmartSolemn();
            if (Difficulty >= 7)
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
