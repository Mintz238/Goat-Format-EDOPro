using System;
using System.Collections.Generic;
using System.Linq;
using YGOSharp.OCGWrapper.Enums;
using WindBot;
using WindBot.Game;
using WindBot.Game.AI;

namespace WindBot.Game.AI.Decks
{
    // How the known combinations of cards are played. A deck's Plan() takes the ones it is built on and then adds its own
    // orders of play. Everything here asks for the cards it needs, so a combination without its cards does nothing.
    public abstract partial class GoatBaseExecutor
    {
        // ---- light and dark -------------------------------------------------------------------------------------------

        protected void PlayChaos()
        {
            Call(C.BlackLusterSoldierEnvoyOfTheBeginning);
            Call(C.ChaosEmperorDragonEnvoyOfTheEnd, () => EndOfAll() || Mons == 0);
            Call(C.ChaosSorcerer, () => Foes > 0 || Mons <= 2);
            Rule(C.ChaosEmperorDragonEnvoyOfTheEnd, EndOfAll);
            Rule(C.ChaosSorcerer, SorcererBanish);
            Keep(900, C.BlackLusterSoldierEnvoyOfTheBeginning, C.ChaosEmperorDragonEnvoyOfTheEnd);
            Keep(500, C.ChaosSorcerer);
            Keep(-900, C.SinisterSerpent);
            Keep(-500, C.ThunderDragon, C.NightAssailant); // they pay for discards and feed the Graveyard
            Fetch(C.BlackLusterSoldierEnvoyOfTheBeginning, () => ChaosFed() && !InHand(C.BlackLusterSoldierEnvoyOfTheBeginning));
        }

        protected bool ChaosFed() { return Bot.Graveyard.Any(g => g.HasAttribute(CardAttribute.Light)) && Bot.Graveyard.Any(g => g.HasAttribute(CardAttribute.Dark)); }

        protected bool EndOfAll()
        {
            if (Bot.LifePoints <= 1000) return false;
            int mine = Mons + Bot.GetSpellCount() + Bot.Hand.Count, theirs = Foes + Backs + Enemy.Hand.Count;
            return (mine + theirs) * 300 >= Enemy.LifePoints || theirs - mine >= 4;
        }

        protected bool SorcererBanish()
        {
            ClientCard target = BestFoe();
            if (target == null) return false;
            // it cannot attack in the same turn: only when attacking is not enough
            if (Combos && BattleAhead() && Card.IsAttack() && MayAttack(Card, 0) && FoePower() < Card.Attack && !Enemy.GetMonsters().Any(m => m.IsMonsterDangerous())) return false;
            return Pick(target);
        }

        // ---- sheep and the thousand eyes ------------------------------------------------------------------------------

        protected void PlayGoats()
        {
            Rule(C.Scapegoat, SheepNow);
            Rule(C.Metamorphosis, MetaNow);
            Rule(C.Tsukuyomi, TsukuyomiEffect);
            Keep(C.Metamorphosis, () => Bot.GetMonsters().Any(m => m.Level == 1) || InHand(C.Scapegoat) || Mine(C.Scapegoat) ? 500 : 0);
            Wish(C.Tsukuyomi, () => OwnUp(C.ThousandEyesRestrict) != null && Foes > 0 || OwnUp(C.MagicianOfFaith) != null || Enemy.GetMonsters().Any(m => m.IsFaceup() && m.Attack >= 1900 && m.Defense < 1100) ? 700 : -300);
            Fusions(C.KingDragun, C.GatlingDragon, C.RyuSenshi, C.DarkBalterTheTerrible, C.DarkBladeTheDragonKnight);
        }

        protected bool SheepNow()
        {
            if (!TheirTurn || Room < 2) return false;
            return Duel.Phase == DuelPhase.End || Attacker() != null && (Pressed() || Mons == 0 && Attacker().Attack >= 1500) || Util.IsChainTarget(Card);
        }

        protected bool MetaNow()
        {
            ClientCard small = Bot.GetMonsters().Where(m => m.Level == 1).OrderBy(m => SacrificeCost(m, true)).FirstOrDefault();
            if (small != null && Bot.ExtraDeck.Any(e => e.IsCode(C.ThousandEyesRestrict)))
                return (Foes > 0 || !Combos) && Pick(small);
            // a tired body becomes a bigger one of the same Level
            ClientCard old = Combos ? Bot.GetMonsters().Where(m => m.IsFaceup() && m.Level >= 5 && m.Level <= 8 && m.Attack < 2100 && !m.IsCode(C.AirknightParshath))
                .OrderBy(m => m.Attack).FirstOrDefault() : null;
            return old != null && Bot.ExtraDeck.Any(e => e.Level == old.Level && e.Attack > old.Attack) && Pick(old);
        }

        // ---- walls: nobody attacks ------------------------------------------------------------------------------------

        protected void PlayLock()
        {
            Rule(C.GravityBind, LockNow);
            Rule(C.LevelLimitAreaB, LockNow);
            Rule(C.MessengerOfPeace, LockNow);
            Rule(C.SwordsOfRevealingLight, LockNow);
            Keep(300, C.GravityBind, C.LevelLimitAreaB, C.MessengerOfPeace, C.SwordsOfRevealingLight);
        }

        // when something of theirs can still attack, and it would hurt
        protected bool LockNow()
        {
            if (Bot.GetSpells().Any(s => s != Card && s.IsFaceup() && s.IsCode(Card.Id))) return false;
            if (!Combos) return Foes > 0;
            // it holds my own big monsters as well: not while they are the stronger ones
            int held = Card.IsCode(C.SwordsOfRevealingLight) ? 0 : Bot.GetMonsters().Where(m => m.IsAttack() && (Card.IsCode(C.MessengerOfPeace) ? m.Attack >= 1500 : m.Level >= 4)).Select(m => m.Attack).DefaultIfEmpty(0).Max();
            if (held > FoePower() && !Pressed()) return false;
            List<ClientCard> free = Enemy.GetMonsters().Where(m => m.IsFacedown() || MayAttack(m, 1)).ToList();
            if (free.Count == 0 && Bot.GetSpells().Any(s => s.IsFaceup() && s.IsCode(C.GravityBind, C.LevelLimitAreaB, C.MessengerOfPeace, C.SwordsOfRevealingLight))) return false;
            if (TheirTurn) return Attacker() != null && WorthStopping(Attacker()) || free.Count > 0 && Duel.Phase == DuelPhase.Standby || Util.IsChainTarget(Card);
            return free.Count > 0 || Enemy.Hand.Count >= 3 && Duel.Turn >= 2;
        }

        // ---- burn -----------------------------------------------------------------------------------------------------

        /// <summary>A second Dark Room of Nightmare is not worth its zone in this deck.</summary>
        protected virtual bool OneRoom { get { return false; } }

        protected void PlayBurn()
        {
            Use(C.WaveMotionCannon, () => Card.Location == CardLocation.SpellZone && Card.IsFaceup() ? CannonNow() : true);
            Use(C.DarkRoomOfNightmare, () => FirstCopy() || !OneRoom && Bot.GetSpellCountWithoutField() <= 3); // two of them add 600 to every hit
            Rule(C.LavaGolem, () => true);
            Call(C.LavaGolem, GolemNow);
            Rule(C.OjamaTrio, () => TheirTurn && Enemy.GetMonsterCount() <= 2 && (Ready(C.JustDesserts) || Ready(C.LavaGolem) || Duel.Phase == DuelPhase.End));
            Rule(C.NightmareWheel, () => { ClientCard g = Enemy.GetMonsters().FirstOrDefault(m => m.IsFaceup() && m.IsCode(C.LavaGolem)) ?? BestFoe(); return g != null && !g.HasType(CardType.Token) && (g.Attack >= 1400 || Combos && !TheirTurn && Duel.Phase == DuelPhase.Main2 || TheirEnd) && Pick(g); });
            Rule(C.Ceasefire, () => CeaseDamage() >= Enemy.LifePoints || CeaseDamage() >= 1000 && (TheirTurn || !Combos));
            Rule(C.CannonSoldier, CannonFodder);
            Keep(400, C.StealthBird, C.WaveMotionCannon, C.LavaGolem);
            WishSet(500, C.StealthBird, C.DesKoala);
            Wish(350, C.SolarFlareDragon, C.Bowganian);
            Flip(C.DesKoala, () => Enemy.Hand.Count >= 3 || Enemy.Hand.Count == 2 && ThreatPower() >= 1800 || Enemy.LifePoints <= Enemy.Hand.Count * 400);
            Flip(C.StealthBird, () => true);
            Fetch(C.StealthBird, () => !Mine(C.StealthBird));
        }

        protected int CeaseDamage() { return 500 * Bot.GetMonsters().Concat(Enemy.GetMonsters()).Count(m => m.IsFacedown() || m.HasType(CardType.Effect)); }

        // two monsters of theirs for one that burns its owner; it must not hit me afterwards
        protected bool GolemNow()
        {
            if (Foes < 2) return false;
            if (!Combos) return true;
            bool held = Bot.GetSpells().Any(s => s.IsFaceup() && s.IsCode(C.GravityBind, C.LevelLimitAreaB, C.MessengerOfPeace, C.SwordsOfRevealingLight) || s.IsCode(C.NightmareWheel, C.GravityBind, C.MagicCylinder))
                || InHand(C.LevelLimitAreaB) || InHand(C.MessengerOfPeace) || InHand(C.SwordsOfRevealingLight);
            if (!held && Bot.LifePoints <= 3500) return false;
            List<ClientCard> two = Enemy.GetMonsters().OrderByDescending(CardValue).Take(2).ToList();
            if (two.Sum(CardValue) < 2400) return false;
            AI.SelectCard(two);
            return true;
        }

        protected bool CannonFodder()
        {
            List<ClientCard> all = Bot.GetMonsters().OrderBy(m => SacrificeCost(m, true)).ToList();
            if (all.Count * 500 >= Enemy.LifePoints) return Pick(all[0]);
            ClientCard token = all.FirstOrDefault(m => m.HasType(CardType.Token));
            return token != null && Duel.Phase == DuelPhase.Main2 && !Pressed() && Pick(token);
        }

        // ---- dragons ----------------------------------------------------------------------------------------------------

        protected void PlayDragons()
        {
            Rule(C.TheFluteOfSummoningDragon, () =>
            {
                List<ClientCard> two = Bot.Hand.Where(c => c.IsMonster() && c.HasRace(CardRace.Dragon)).OrderByDescending(c => c.Attack).Take(2).ToList();
                if (OwnUp(C.LordOfD) == null || two.Count == 0 || Room == 0 || two[0].Attack < 1400) return false;
                AI.SelectCard(two);
                return true;
            });
            Wish(C.LordOfD, () => InHand(C.TheFluteOfSummoningDragon) && Bot.Hand.Any(c => c.HasRace(CardRace.Dragon) && c.Level >= 5) ? 1600 : -200);
            Keep(C.TheFluteOfSummoningDragon, () => Ready(C.LordOfD) ? 500 : -500);
            Keep(C.LordOfD, () => InHand(C.TheFluteOfSummoningDragon) ? 900 : 0);
            Rule(C.DragonsRage, () => FirstCopy() && Bot.GetMonsters().Any(m => m.IsFaceup() && m.HasRace(CardRace.Dragon)));
            Rule(C.KingDragun, () => Bot.Hand.Any(c => c.HasRace(CardRace.Dragon)) && Room > 0);
        }

        // ---- zombies ----------------------------------------------------------------------------------------------------

        protected void PlayZombies()
        {
            Rule(C.BookOfLife, () =>
            {
                ClientCard mine = Bot.Graveyard.Where(c => c.IsMonster() && c.HasRace(CardRace.Zombie)).OrderByDescending(CardValue).FirstOrDefault();
                ClientCard theirs = Enemy.Graveyard.Where(c => c.IsMonster()).OrderByDescending(CardValue).FirstOrDefault();
                if (mine == null || theirs == null || Room == 0 || Combos && mine.Attack < 1600) return false;
                AI.SelectCard(mine);
                AI.SelectNextCard(theirs);
                return true;
            });
            Use(C.CallOfTheMummy, CallOfTheMummyEffect);
            Keep(500, C.VampireLord, C.BookOfLife);
            Keep(C.RyuKokki, () => InHand(C.BookOfLife) ? -400 : 200);
            Fetch(C.VampireLord, () => Enemy.GetMonsters().All(m => m.IsFacedown() || m.GetDefensePower() < 2000));
            Fetch(C.RyuKokki, () => true);
            Rule(C.CreatureSwap, SwapForBetter);
        }

        // the smallest of mine for the only (or smallest) of theirs; recruiters are good presents
        protected bool SwapForBetter()
        {
            ClientCard gift = Bot.GetMonsters().OrderBy(m => CardValue(m) - (Recruiters.Contains(m.Id) ? 600 : 0)).FirstOrDefault();
            ClientCard gain = Enemy.GetMonsters().OrderBy(CardValue).FirstOrDefault(); // they choose what they lose
            if (gift == null || gain == null || CardValue(gain) < CardValue(gift) - (Recruiters.Contains(gift.Id) ? 600 : 0) + 500) return false;
            return Pick(gift);
        }

        // ---- warriors ---------------------------------------------------------------------------------------------------

        // heads: theirs are gone, tails: mine, and half of their ATK as damage
        protected bool TimeRoulette() { return Enemy.GetMonsters().Sum(CardValue) - Bot.GetMonsters().Where(m => m != Card).Sum(CardValue) >= 1000; }

        protected void PlayWarriors()
        {
            Wish(C.MaraudingCaptain, () => Bot.Hand.Count(c => c.IsMonster() && c.Level <= 4) >= 2 && Room >= 2 ? 1100 : -100);
            Wish(C.CommandKnight, () => 150 * Bot.GetMonsters().Count(m => m.HasRace(CardRace.Warrior)));
            Rule(C.MaraudingCaptain, () => { ClientCard next = Bot.Hand.Where(c => c.IsMonster() && c.Level <= 4 && !c.HasType(CardType.Flip)).OrderByDescending(c => FieldAttack(c) + Worth(c)).FirstOrDefault(); return next != null && Pick(next); });
            Rule(C.ExiledForce, () => { ClientCard t = Enemy.GetMonsters().OrderByDescending(CardValue).FirstOrDefault(); return t != null && (CardValue(t) >= 1700 || WinsWithout(t)) && Pick(t); });
            Fetch(C.ExiledForce, () => FoePower() >= 2000 && !InHand(C.ExiledForce));
            Fetch(C.MaraudingCaptain, () => !InHand(C.MaraudingCaptain) && Bot.Hand.Count(c => c.IsMonster() && c.Level <= 4) >= 1);
            EquipNever(C.GearfriedTheIronKnight, C.ExiledForce);
        }

        protected bool WinsWithout(ClientCard foe)
        {
            return BattleAhead() && PlanBattle(ReadyFighters(null), Enemy.GetMonsters().Where(m => m != foe).ToList(), true).Damage >= Enemy.LifePoints;
        }

        // ---- the forbidden one --------------------------------------------------------------------------------------------

        protected static readonly int[] Pieces = { C.ExodiaTheForbiddenOne, C.LeftArmOfTheForbiddenOne, C.RightArmOfTheForbiddenOne, C.LeftLegOfTheForbiddenOne, C.RightLegOfTheForbiddenOne };

        protected int PiecesHeld() { return Pieces.Count(InHand); }

        protected void PlayExodia()
        {
            foreach (int piece in Pieces)
            {
                int p = piece;
                Keep(p, () => Bot.Hand.Count(h => h.IsCode(p)) > 1 ? -800 : 9000);
                Fetch(p, () => !InHand(p));
            }
            NeverSummon(Pieces);
            Use(C.JarOfGreed);
            Use(C.BackupSoldier, () => Bot.Graveyard.Any(g => g.IsCode(Pieces)));
            Use(C.ThunderDragon, () => Card.Location == CardLocation.Hand);
            Rule(C.CardDestruction, () => PiecesHeld() == 0 && Bot.Hand.Count >= 3);
            Rule(C.Reload, () => PiecesHeld() == 0 && Bot.Hand.Count >= 4);
            Rule(C.DarkFactoryOfMassProduction, () => Bot.Graveyard.Count(g => g.IsCode(Pieces)) >= 1);
            Rule(C.MonsterReincarnation, () => { ClientCard p = Bot.Graveyard.FirstOrDefault(g => g.IsCode(Pieces)); return p != null; });
            Rule(C.EmissaryOfTheAfterlife, () => true);
            Wish(500, C.EmissaryOfTheAfterlife, C.Sangan);
        }

        // ---- toons ------------------------------------------------------------------------------------------------------------

        protected void PlayToons()
        {
            Use(C.ToonTableOfContents);
            Rule(C.ToonWorld, () => !Up(C.ToonWorld) && Bot.LifePoints > 2000 && Bot.Hand.Concat(Bot.GetMonsters()).Any(c => c.IsMonster() && c.HasType(CardType.Toon)));
            foreach (int id in new[] { C.ToonGeminiElf, C.ToonGoblinAttackForce, C.ToonMaskedSorcerer, C.ToonSummonedSkull, C.BlueEyesToonDragon })
                Wish(id, () => Up(C.ToonWorld) ? 900 : -900);
            Call(C.ToonMermaid);
            Call(C.ToonSummonedSkull);
            Call(C.BlueEyesToonDragon);
            Keep(C.ToonWorld, () => Up(C.ToonWorld) ? -300 : 900);
            Fetch(C.ToonWorld, () => !Ready(C.ToonWorld));
            Fetch(C.ToonGeminiElf, () => !InHand(C.ToonGeminiElf));
            Fetch(C.ToonGoblinAttackForce, () => true);
        }

        // ---- rituals ----------------------------------------------------------------------------------------------------------

        protected void PlayRelinquished()
        {
            Keep(C.Relinquished, () => InHand(C.BlackIllusionRitual) ? 1500 : 400);
            Keep(C.BlackIllusionRitual, () => InHand(C.Relinquished) ? 1200 : 300);
            Rule(C.BlackIllusionRitual, () => Foes > 0 || !Combos);
            Fetch(C.Relinquished, () => !InHand(C.Relinquished));
            Fetch(C.BlackIllusionRitual, () => !InHand(C.BlackIllusionRitual));
            Wish(500, C.ManjuOfTheTenThousandHands, C.SenjuOfTheThousandHands, C.SonicBird);
        }

        // ---- equipment ----------------------------------------------------------------------------------------------------------

        protected static readonly int[] Arms = { C.UnitedWeStand, C.MagePower, C.AxeOfDespair, C.BigBangShot, C.MalevolentNuzzler, C.MaskOfBrutality };

        // Ben Kei attacks once more for every equipment: collect, clear the way, then everything at once
        protected void PlayBenKei()
        {
            Func<bool> go = () => InHand(C.ArmedSamuraiBenKei) || OwnUp(C.ArmedSamuraiBenKei) != null;
            Func<int> arms = () => Bot.Hand.Count(h => h.IsCode(Arms));
            Rule(C.GiantTrunade, () => Backs > 0 && (go() && arms() >= 2 || BestTurn(Enemy.GetMonsters()) >= 2000));
            Rule(C.HeavyStorm, () => Backs > 0 && (go() && arms() >= 1 || StormNow()));
            Wish(C.ArmedSamuraiBenKei, () => !Combos ? 200 : arms() >= 2 || arms() == 1 && Foes <= 1 && Backs == 0 ? 3500 : -2500);
            foreach (int arm in Arms)
                Rule(arm, () =>
                {
                    ClientCard ben = OwnUp(C.ArmedSamuraiBenKei);
                    if (ben == null || !BattleAhead()) return (!Combos || !go() && Behind()) && EquipBestBotMonster();
                    return Pick(ben);
                });
            Keep(500, Arms);
            Keep(800, C.ArmedSamuraiBenKei);
            Fetch(C.ArmedSamuraiBenKei, () => !InHand(C.ArmedSamuraiBenKei) && OwnUp(C.ArmedSamuraiBenKei) == null);
        }

        // ---- other dimensions ------------------------------------------------------------------------------------------------------

        protected void PlayDimension()
        {
            Rule(C.StrikeNinja, () =>
            {
                bool dodge = Util.IsChainTarget(Card) || Attacker() != null && Bot.BattlingMonster == Card && Attacker().Attack > Card.Attack;
                if (!dodge) return false;
                // Scout Planes come back at the End Phase
                AI.SelectCard(Bot.Graveyard.Where(g => g.HasAttribute(CardAttribute.Dark)).OrderBy(g => g.IsCode(C.DDScoutPlane) ? 0 : 1).ThenBy(g => g.HasType(CardType.Effect) ? 1 : 0).ToList());
                return true;
            });
            Rule(C.ReturnFromTheDifferentDimension, () => ArmyBack(false));
            Rule(C.DimensionFusion, () => Bot.LifePoints > 2000 && ArmyBack(true));
            Keep(-400, C.DDScoutPlane);
            Rule(C.BazooTheSoulEater, () => BattleAhead() && Bot.Graveyard.Count(g => g.IsMonster()) >= 1);
        }

        // everything that was banished attacks together
        protected bool ArmyBack(bool theirsToo)
        {
            if (Duel.Player != 0 || !BattleAhead() || Bot.LifePoints <= 1000) return false;
            List<ClientCard> back = Bot.Banished.Where(c => c.IsMonster() && c.Attack > 0).OrderByDescending(c => c.Attack).Take(Room).ToList();
            if (back.Count == 0) return false;
            List<ClientCard> foes = new List<ClientCard>(Enemy.GetMonsters());
            if (theirsToo) foes.AddRange(Enemy.Banished.Where(c => c.IsMonster()).OrderByDescending(c => c.Attack).Take(5 - foes.Count).Select(c => c.Posed(CardPosition.FaceUpAttack, c.Attack, c.Defense)));
            List<Fighter> all = ReadyFighters(null);
            double before = PlanBattle(all, Enemy.GetMonsters(), false).Value;
            all.AddRange(back.Select(c => new Fighter { Card = c, Attack = c.Attack }));
            if (PlanBattle(all, foes, true).Damage >= Enemy.LifePoints) return true;
            return back.Count >= 3 && PlanBattle(all, foes, false).Value - before >= (theirsToo ? 1500 : 2500 + Bot.LifePoints / 4);
        }

        // ---- machines ------------------------------------------------------------------------------------------------------------------

        protected void PlayMachines()
        {
            Rule(C.LimiterRemoval, LimitersOff);
            Wish(C.DekoichiTheBattlechantedLocomotive, -400);
            WishSet(400, C.DekoichiTheBattlechantedLocomotive);
            Rule(C.HeavyMechSupportPlatform, () => Bot.GetMonsters().Count(m => m.HasRace(CardRace.Machine)) >= 2 && BattleAhead());
            Rule(C.SecondCoinToss, FirstCopy);
            Keep(400, C.LimiterRemoval, C.BarrelDragon, C.Jinzo);
        }

        // twice the ATK, then they are gone: for the win, or for one battle that is worth it
        protected bool LimitersOff()
        {
            if (!InBattlePhase()) return false;
            List<ClientCard> machines = Bot.GetMonsters().Where(m => m.IsFaceup() && m.HasRace(CardRace.Machine)).ToList();
            if (machines.Count == 0) return false;
            ClientCard mine = Bot.BattlingMonster, foe = Enemy.BattlingMonster;
            if (Duel.Player == 0)
            {
                int still = machines.Where(m => m.IsAttack() && (!m.Attacked || m == mine)).Sum(m => m.Attack);
                if ((Foes == 0 || foe == null && mine != null) && still * 2 >= Enemy.LifePoints) return true;
                if (!Combos) return machines.Count >= 2;
            }
            if (mine == null || foe == null || !machines.Contains(mine) || foe.IsFacedown()) return false;
            int theirs = foe.GetDefensePower(), ours = mine.IsAttack() ? mine.Attack : mine.Defense;
            return ours <= theirs && ours * 2 > theirs && CardValue(foe) >= 1700 && machines.Count <= 2;
        }

        // ---- the sea ------------------------------------------------------------------------------------------------------------------------

        protected void PlaySea()
        {
            Use(C.ALegendaryOcean, FieldSpellEffect);
            Rule(C.Terraforming, () => !Ready(C.ALegendaryOcean));
            Keep(C.ALegendaryOcean, () => Up(C.ALegendaryOcean) ? 300 : 1200);
            Rule(C.LeviaDragonDaedalus, () =>
            {
                double theirs = Enemy.GetMonsters().Sum(CardValue) + 1300 * Backs;
                double ours = Bot.GetMonsters().Where(m => m != Card).Sum(CardValue) + 900 * Stake();
                return Foes + Backs > 0 && (Backs + Foes > 0 && BattleAhead() && Card.Attack >= Enemy.LifePoints || theirs - ours >= 1800);
            });
            Wish(C.LeviaDragonDaedalus, () => UmiUp() ? 900 : 0);
            Wish(C.AmphibiousBugrothMK3, () => UmiUp() ? 700 : -200);
            Rule(C.TornadoWall, () => UmiUp() && Foes > 0 && !Up(C.TornadoWall));
            Rule(C.Salvage, () => Bot.Graveyard.Count(g => g.HasAttribute(CardAttribute.Water) && g.IsMonster() && g.Attack <= 1500) >= 2);
            Rule(C.AbyssSoldier, () =>
            {
                ClientCard pay = Bot.Hand.Where(c => c.IsMonster() && c.HasAttribute(CardAttribute.Water)).OrderBy(c => SacrificeCost(c, false)).FirstOrDefault();
                ClientCard target = Enemy.GetMonsters().OrderByDescending(CardValue).FirstOrDefault() ?? Enemy.GetSpells().FirstOrDefault();
                if (pay == null || target == null || Combos && SacrificeCost(pay, false) > 1500) return false;
                AI.SelectCard(pay);
                AI.SelectNextCard(target);
                return true;
            });
            Rule(C.Lekunga, () => Room > 0 && !InHand(C.Salvage));
            Fetch(C.ALegendaryOcean, () => true);
            Fetch(C.AmphibiousBugrothMK3, () => UmiUp());
        }

        // ---- harpies -------------------------------------------------------------------------------------------------------------------------

        protected bool HarpieUp() { return Bot.GetMonsters().Any(m => m.IsFaceup() && m.IsCode(C.HarpieLady, C.HarpieLady1, C.HarpieLady2, C.HarpieLady3)); }

        protected void PlayHarpies()
        {
            Use(C.HarpiesHuntingGround, FieldSpellEffect);
            Rule(C.ElegantEgotist, () => Room > 0 && (HarpieUp() || !Combos));
            Rule(C.TriangleEcstasySpark, () => BattleAhead() && OwnUp(C.HarpieLadySisters) != null && (Backs > 0 || FoePower() >= 1950));
            Rule(C.HarpiesHuntingGround, () => FieldSpellEffect());
            foreach (int id in new[] { C.HarpieLady, C.HarpieLady1, C.HarpieLady2, C.HarpieLady3 })
                Wish(id, () => (Up(C.HarpiesHuntingGround) && Backs > 0 ? 700 : 0) + (InHand(C.ElegantEgotist) ? 900 : 0));
            Fetch(C.HarpieLadySisters, () => true);
            Fetch(C.HarpieLady1, () => true);
            Fetch(C.HarpieLady, () => true);
            Keep(400, C.ElegantEgotist);
        }

        // ---- the valley ------------------------------------------------------------------------------------------------------------------------

        protected void PlayKeepers()
        {
            Use(C.Necrovalley, FieldSpellEffect);
            Use(C.Terraforming, () => !Ready(C.Necrovalley));
            Rule(C.RoyalTribute, () => Up(C.Necrovalley) && Enemy.Hand.Count >= 2 && Bot.Hand.Count(c => c.IsMonster()) <= 1 + Enemy.Hand.Count / 3);
            Rule(C.RiteOfSpirit, () => { ClientCard g = Bot.Graveyard.Where(c => c.IsMonster() && c.HasSetcode(0x2e)).OrderByDescending(CardValue).FirstOrDefault(); return g != null && Room > 0 && (TheirEnd || BattleAhead() || Attacker() != null && Mons == 0) && Pick(g); });
            Rule(C.GravekeepersAssailant, () => { ClientCard t = Enemy.GetMonsters().Where(m => m.IsFaceup()).OrderByDescending(m => m.IsAttack() ? m.Attack - m.Defense : m.Defense - m.Attack).FirstOrDefault(); return t != null && Pick(t); });
            Keep(C.Necrovalley, () => Up(C.Necrovalley) ? 0 : 1300);
            WishSet(800, C.GravekeepersSpy);
            WishSet(C.GravekeepersGuard, () => Foes > 0 ? 500 : 200);
            Flip(C.GravekeepersSpy, () => Room > 0);
            Flip(C.GravekeepersGuard, () => Foes > 0);
            Fetch(C.Necrovalley, () => true);
            Fetch(C.GravekeepersSpy, () => Bot.Deck.Count > 0 && !BattleAhead());
            Fetch(C.GravekeepersAssailant, () => Up(C.Necrovalley));
            Fetch(C.GravekeepersSpearSoldier, () => true);
            Fetch(C.GravekeepersSpy, () => true);
        }

        // ---- heroes ----------------------------------------------------------------------------------------------------------------------------

        protected void PlayFusion(params int[][] recipes)
        {
            // recipes: { result, part, part }
            Func<int[], bool> done = r => Bot.ExtraDeck.Any(e => e.IsCode(r[0])) && r.Skip(1).Count(p => !Ready(p)) <= (InHand(C.KingOfTheSwamp) ? 1 : 0);
            Rule(C.Polymerization, () => (Room > 0 || Mons >= 1) && (!Combos || recipes.Any(r => r.Skip(1).Count(p => !Ready(p)) <= (InHand(C.KingOfTheSwamp) ? 1 : 0) && WorthFusing(r[0]))));
            Rule(C.KingOfTheSwamp, () => Card.Location == CardLocation.Hand && !InHand(C.Polymerization) && recipes.Any(r => r.Skip(1).All(Ready)));
            Keep(C.Polymerization, () => recipes.Any(done) ? 900 : 0);
            Keep(C.KingOfTheSwamp, () => InHand(C.Polymerization) && recipes.Any(done) ? 700 : 0);
            Wish(-700, C.KingOfTheSwamp);
            foreach (int[] recipe in recipes)
            {
                int[] r = recipe;
                foreach (int part in r.Skip(1))
                {
                    int p = part;
                    Fetch(p, () => !Ready(p) && r.Skip(1).Any(Ready));
                }
            }
            Fetch(C.Polymerization, () => true);
        }

        // three cards for one body: it has to be a big one, or the one that turns this battle
        private bool WorthFusing(int id)
        {
            ClientCard big = Bot.ExtraDeck.FirstOrDefault(e => e.IsCode(id));
            return big != null && (big.Attack >= 2100 && big.Attack >= MyPower() + 300 || big.Attack > FoePower() && FoePower() >= MyPower() && Foes > 0);
        }

        // ---- tributes -------------------------------------------------------------------------------------------------------------------------------

        protected int _exchangeTurn = -1; // Soul Exchange: one of theirs pays the Tribute this turn

        protected void PlayTributes(params int[] bosses)
        {
            Rule(C.SoulExchange, () =>
            {
                ClientCard target = Enemy.GetMonsters().OrderByDescending(CardValue).FirstOrDefault();
                if (target == null || _exchangeTurn == Duel.Turn || !Bot.Hand.Any(h => h.IsMonster() && (h.Level == 5 || h.Level == 6 || h.Level >= 7 && Mons >= 1))) return false;
                if (Combos && (CardValue(target) < 1300 || Duel.MainPhase == null || !Duel.MainPhase.SummonableCards.Any(s => s.Level >= 5) && Mons == 0 && Bot.Hand.All(h => h.Level > 6 || h.Level < 5))) return false;
                _exchangeTurn = Duel.Turn;
                return Pick(target);
            });
            foreach (int id in bosses)
            {
                int boss = id;
                Wish(boss, () => { ClientCard b = Bot.Hand.FirstOrDefault(h => h.IsCode(boss)); return b != null && b.Level >= 7 && _exchangeTurn != Duel.Turn ? 0 : 400; }); // two good monsters are a high price
            }
            Wish(C.ZaborgTheThunderMonarch, () => Foes > (_exchangeTurn == Duel.Turn ? 1 : 0) ? 1300 : -800); // it would have to destroy a monster of mine
            Wish(C.MobiusTheFrostMonarch, () => Math.Min(2, Backs) * 700);
            Wish(C.GranmargTheRockMonarch, () => Enemy.GetSpells().Any(s => s.IsFacedown()) ? 700 : -200);
            Wish(C.ThestalosTheFirestormMonarch, () => Enemy.Hand.Count > 0 ? 800 : 0);
            Rule(C.ZaborgTheThunderMonarch, () => Pick(Enemy.GetMonsters().OrderByDescending(CardValue).FirstOrDefault()));
            Rule(C.MobiusTheFrostMonarch, () => { if (Backs == 0) return false; AI.SelectCard(Enemy.GetSpells().OrderByDescending(CardValue).Take(2).ToList()); return true; });
        }

        // ---- cats -----------------------------------------------------------------------------------------------------------------------------------------

        protected void PlayCat()
        {
            Use(C.LastWill, () => BattleAhead() && (OwnUp(C.RescueCat) != null || InHand(C.RescueCat)));
            Rule(C.RescueCat, () => Room >= 1 && (BattleAhead() || Pressed()));
            Wish(C.RescueCat, () => BattleAhead() ? 2200 : -600);
            Keep(700, C.RescueCat);
            Fetch(C.RescueCat, () => !Ready(C.RescueCat) && BattleAhead());
            Fetch(C.GyakuGirePanda, () => Foes >= 1);
            Fetch(C.DesWombat, () => true);
            Fetch(C.MilusRadiant, () => true);
            Keep(-300, C.GyakuGirePanda, C.DesWombat, C.MilusRadiant);
        }

        // ---- jars ----------------------------------------------------------------------------------------------------------------------------------------------

        protected static readonly int[] Jars = { C.MorphingJar, C.CyberJar };

        protected void PlayJars(bool mill)
        {
            Rule(C.BookOfTaiyou, () => Pick(OwnDown(C.MorphingJar, C.CyberJar, C.MagicianOfFaith, C.DekoichiTheBattlechantedLocomotive, C.MagicalMerchant, C.NightAssailant, C.MaskOfDarkness)));
            Rule(C.DesertSunlight, () => TheirTurn && Bot.GetMonsters().Any(m => m.IsFacedown() && m.HasType(CardType.Flip)) && (Duel.Phase == DuelPhase.End || Attacker() != null));
            Rule(C.TheShallowGrave, () => { ClientCard j = Bot.Graveyard.FirstOrDefault(g => g.IsCode(Jars)) ?? Bot.Graveyard.FirstOrDefault(g => g.HasType(CardType.Flip)); return j != null && Room > 0 && Pick(j); });
            if (mill)
            {
                // the Jar is turned face-down again to be flipped once more
                Rule(C.BookOfMoon, () => Duel.Player == 0 && Pick(Bot.GetMonsters().FirstOrDefault(m => m.IsFaceup() && m.IsCode(Jars))) || TheirTurn && Attacker() != null && WorthStopping(Attacker()) && Pick(Attacker()));
                Flip(C.MorphingJar, () => true);
                Flip(C.CyberJar, () => true);
                Keep(1500, Jars);
                Fetch(C.MorphingJar, () => true);
                Fetch(C.CyberJar, () => true);
            }
            WishSet(700, C.MorphingJar);
            WishSet(C.CyberJar, () => Foes >= Mons ? 700 : 0);
        }

        // ---- rows of dragons that grow --------------------------------------------------------------------------------------------------------------------------------

        protected void PlayLevels()
        {
            Use(C.LevelUp, () =>
            {
                ClientCard best = OwnUp(C.HorusTheBlackFlameDragonLV6) ?? OwnUp(C.ArmedDragonLV5) ?? OwnUp(C.HorusTheBlackFlameDragonLV4) ?? OwnUp(C.ArmedDragonLV3) ?? OwnUp(C.MysticSwordsmanLV2);
                return Pick(best);
            });
            Keep(C.LevelUp, () => Bot.GetMonsters().Concat(Bot.Hand).Any(m => m.IsCode(C.HorusTheBlackFlameDragonLV4, C.HorusTheBlackFlameDragonLV6, C.ArmedDragonLV3, C.ArmedDragonLV5)) ? 700 : 0);
            Wish(C.HorusTheBlackFlameDragonLV4, () => InHand(C.LevelUp) ? 1200 : 300);
            Wish(C.ArmedDragonLV3, () => InHand(C.LevelUp) ? 1400 : 400);
            Keep(-700, C.HorusTheBlackFlameDragonLV8, C.ArmedDragonLV7); // they come from the Deck as well
            Rule(C.HorusTheBlackFlameDragonLV8, () => TheirTurn || Duel.LastChainPlayer == 1);
            Rule(C.ArmedDragonLV5, ThrowForRemoval);
            Rule(C.ArmedDragonLV7, ThrowForRemoval);
        }

        // a monster from the hand for theirs with as much ATK or less
        protected bool ThrowForRemoval()
        {
            ClientCard target = Enemy.GetMonsters().Where(m => m.IsFaceup()).OrderByDescending(m => m.Attack).FirstOrDefault(m => Bot.Hand.Any(h => h.IsMonster() && h.Attack >= m.Attack));
            if (target == null) return false;
            ClientCard pay = Bot.Hand.Where(h => h.IsMonster() && h.Attack >= target.Attack).OrderBy(h => SacrificeCost(h, false)).First();
            if (Combos && target.Attack < Card.Attack && BattleAhead() && Foes == 1) return false; // simply run it over
            AI.SelectCard(pay);
            AI.SelectNextCard(target);
            return true;
        }

        // ---- magicians --------------------------------------------------------------------------------------------------------------------------------------------------------

        protected void PlayMagicians()
        {
            Use(C.SkilledDarkMagician, () => { AI.SelectCard(C.DarkMagician); return true; });
            Rule(C.ThousandKnives, () => OwnUp(C.DarkMagician) != null && Pick(Enemy.GetMonsters().OrderByDescending(CardValue).FirstOrDefault()));
            Rule(C.DarkMagicAttack, () => Backs >= 2 || Backs == 1 && BattleAhead());
            Rule(C.DedicationThroughLightAndDarkness, () => OwnUp(C.DarkMagician) != null && Bot.Graveyard.Any(g => g.IsSpell()));
            Rule(C.DiffusionWaveMotion, () => BattleAhead() && Foes >= 2 && Bot.LifePoints > 2500 && MyPower() > FoePower());
            Rule(C.MagicalMarionette, () => { ClientCard t = BestFoe(); return t != null && CardValue(t) >= 1500 && Pick(t); });
            Rule(C.DarkMagicianOfChaos, MagicianOfFaithEffect);
            Wish(C.SkilledDarkMagician, () => 250 + 150 * Bot.Hand.Count(h => h.IsSpell()));
            Keep(C.DarkMagician, () => Bot.Hand.Count(h => h.IsCode(C.DarkMagician)) > 1 || OwnUp(C.SkilledDarkMagician) != null ? -900 : -100); // summoned from the Graveyard as well
            Fetch(C.DarkMagicianOfChaos, () => InHand(C.DedicationThroughLightAndDarkness));
            Fetch(C.OldVindictiveMagician, () => Foes > 0);
            Fetch(C.MagicianOfFaith, () => Bot.Graveyard.Any(g => g.IsSpell()));
            Fetch(C.ApprenticeMagician, () => true);
            WishSet(400, C.ApprenticeMagician);
        }

        // ---- fiends ------------------------------------------------------------------------------------------------------------------------------------------------------------------

        protected void PlayFiends()
        {
            Call(C.DarkNecrofear, () => Combos || Mons == 0);
            Rule(C.DeckDevastationVirus, () =>
            {
                ClientCard pay = Bot.GetMonsters().Where(m => m.IsFaceup() && m.HasAttribute(CardAttribute.Dark) && m.Attack >= 2000).OrderBy(CardValue).FirstOrDefault();
                return pay != null && (Enemy.Hand.Count >= 3 || Enemy.GetMonsters().Count(m => m.IsFaceup() && m.Attack <= 1500) >= 2) && Pick(pay);
            });
            Keep(500, C.DarkNecrofear);
            Keep(-200, C.Kuriboh, C.NightAssailant);
        }

        // ---- flips ----------------------------------------------------------------------------------------------------------------------------------------------------------------------

        protected void PlayFlips()
        {
            WishSet(C.MagicianOfFaith, () => Bot.Graveyard.Any(g => g.IsSpell()) ? 300 : -700);
            WishSet(250, C.DekoichiTheBattlechantedLocomotive, C.MagicalMerchant, C.DesLacooda, C.GravekeepersSpy);
            WishSet(C.NightAssailant, () => Foes > 0 ? 300 : 0);
            WishSet(C.MaskOfDarkness, () => Bot.Graveyard.Any(g => g.IsTrap()) ? 300 : -600);
            WishSet(C.SwarmOfScarabs, () => Foes > 0 ? 500 : 200);
            WishSet(C.SwarmOfLocusts, () => Backs > 0 ? 450 : 100);
            WishSet(C.GuardianSphinx, () => Foes > 0 ? 900 : 300);
            Flip(C.SwarmOfScarabs, () => Foes > 0);
            Flip(C.SwarmOfLocusts, () => Backs > 0);
            Flip(C.GuardianSphinx, () => Foes > 0);
            Flip(C.DesLacooda, () => true);
            Flip(C.MaskOfDarkness, () => Bot.Graveyard.Any(g => g.IsTrap()));
            Flip(C.NightAssailant, () => Foes > 0);
            Rule(C.GuardianSphinx, () => Card.IsFaceup() && Card.Location == CardLocation.MonsterZone || Foes > 0);
            Rule(C.MaskOfDarkness, () =>
            {
                foreach (int id in new[] { C.SolemnJudgment, C.MirrorForce, C.TorrentialTribute, C.RingOfDestruction, C.EmbodimentOfApophis, C.JustDesserts, C.MagicCylinder })
                    if (InGrave(id)) return Pick(Bot.Graveyard.First(g => g.IsCode(id)));
                return Pick(Bot.Graveyard.FirstOrDefault(g => g.IsTrap()));
            });
        }
    }
}
