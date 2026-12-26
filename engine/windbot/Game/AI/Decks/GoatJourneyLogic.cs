using System;
using System.Collections.Generic;
using System.Linq;
using YGOSharp.OCGWrapper;
using YGOSharp.OCGWrapper.Enums;
using WindBot;
using WindBot.Game;
using WindBot.Game.AI;

namespace WindBot.Game.AI.Decks
{
    /// <summary>
    /// What the lobby tells the bot about a Journey duel. The run database (duelLaunch.ts) carries it in
    /// texts.str16: "@mods power=500 insight=1" on a modified card, "@env B05=300 bot" (or "player") on a sigil.
    /// Without such a row the duel is no Journey duel and everything in GoatJourneyLogic stays off.
    /// </summary>
    internal static class JourneyInfo
    {
        private static readonly Dictionary<string, int> None = new Dictionary<string, int>();
        private static readonly Dictionary<int, Dictionary<string, int>> Mods = new Dictionary<int, Dictionary<string, int>>();
        private static readonly Dictionary<string, int> Mine = new Dictionary<string, int>();
        private static readonly Dictionary<string, int> Theirs = new Dictionary<string, int>();
        private static bool _loaded, _active;

        public static bool Active { get { Load(); return _active; } }

        private static void Load()
        {
            if (_loaded) return;
            _loaded = true;
            foreach (NamedCard card in NamedCardsManager.GetAllCards())
            {
                if (card.Id < ClientCard.JourneyVariantBase || string.IsNullOrEmpty(card.Tag)) continue;
                string[] parts = card.Tag.Split(' ');
                if (parts[0] == "@mods")
                {
                    _active = true;
                    Dictionary<string, int> mods = new Dictionary<string, int>();
                    for (int i = 1; i < parts.Length; i++) Add(mods, parts[i]);
                    Mods[card.Id] = mods;
                }
                else if (parts[0] == "@env" && parts.Length >= 3)
                {
                    _active = true;
                    Add(parts[2] == "bot" ? Mine : Theirs, parts[1]);
                }
            }
        }

        private static void Add(Dictionary<string, int> into, string pair)
        {
            int eq = pair.IndexOf('=');
            int value;
            if (eq <= 0 || !int.TryParse(pair.Substring(eq + 1), out value)) return;
            string key = pair.Substring(0, eq);
            int old;
            into[key] = into.TryGetValue(key, out old) ? old + value : value;
        }

        public static Dictionary<string, int> ModsOf(ClientCard card)
        {
            Load();
            Dictionary<string, int> mods;
            return card != null && card.VariantId != 0 && Mods.TryGetValue(card.VariantId, out mods) ? mods : None;
        }

        /// <summary>Value of a sigil owned by one side (0 = this bot, 1 = its opponent), 0 when it has none.</summary>
        public static int Sigil(int side, string id)
        {
            Load();
            int v;
            return (side == 0 ? Mine : Theirs).TryGetValue(id, out v) ? v : 0;
        }
    }

    // Journey only: what to Summon or Set, what to attack, positions and traps, decided by estimating the next
    // battle with the mods on the cards and the sigils of both sides. Scores are in "ATK points": a monster is
    // worth about its ATK, one LP of damage is worth LpWeight points.
    public abstract partial class GoatBaseExecutor
    {
        // GOAT_BOT_TRACE=1 prints the board and every decision (windbot_arena.py run --trace --keep-logs)
        private static readonly bool Trace = Environment.GetEnvironmentVariable("GOAT_BOT_TRACE") == "1";

        protected static string Show(ClientCard c)
        {
            if (c == null) return "-";
            string mods = string.Join(",", JourneyInfo.ModsOf(c).Select(m => m.Key + "=" + m.Value));
            return (c.IsMonster() ? (c.IsFacedown() ? "set " : c.IsDefense() && c.Location == CardLocation.MonsterZone ? "def " : "") : c.IsFacedown() ? "set " : "")
                + (c.Name ?? "?") + (c.IsMonster() ? " " + c.Attack + "/" + c.Defense : "") + (mods == "" ? "" : " {" + mods + "}");
        }

        protected void Say(string text) { if (Trace) Console.WriteLine("T " + text); }

        protected void ShowBoard(string title)
        {
            if (!Trace) return;
            Say("== " + title + " LP " + Bot.LifePoints + " vs " + Enemy.LifePoints);
            Say("  me:    " + string.Join(" | ", Bot.GetMonsters().Select(Show)) + "  ##  " + string.Join(" | ", Bot.GetSpells().Select(Show)));
            Say("  hand:  " + string.Join(" | ", Bot.Hand.Select(Show)));
            Say("  enemy: " + string.Join(" | ", Enemy.GetMonsters().Select(Show)) + "  ##  " + string.Join(" | ", Enemy.GetSpells().Select(Show)) + "  hand " + Enemy.Hand.Count);
        }

        public override void OnNewPhase()
        {
            base.OnNewPhase();
            if (Duel.Phase == DuelPhase.Main1 || Duel.Phase == DuelPhase.BattleStart || Duel.Phase == DuelPhase.End)
                ShowBoard("turn " + Duel.Turn + (Duel.Player == 0 ? " ME " : " THEM ") + Duel.Phase);
        }

        private int _wabokuTurn = -1;
        protected bool WabokuUp { get { return _wabokuTurn == Duel.Turn; } }

        public override void OnChaining(int player, ClientCard card)
        {
            base.OnChaining(player, card);
            if (player == 0) NoteBurn(card);
            if (player == 0 && card != null && card.IsCode(C.Waboku)) _wabokuTurn = Duel.Turn;
            Say((player == 0 ? "  I activate " : "  they activate ") + Show(card));
        }

        // GOAT_BOT_OFF=battle,summon,... switches parts off, to measure each one in the arena
        private static readonly string Off = Environment.GetEnvironmentVariable("GOAT_BOT_OFF") ?? "";
        // the Easy mode keeps the planner only for its Summons
        protected static bool SmartAt(string part) { return (Combos || part == "summon" || part == "position") && !Off.Contains(part); }

        // the ATK beyond this counts less: a card is a card, a trap takes a big monster as easily as a small one
        private const int GoodAttack = 1800;
        private const int UnknownDefense = 1400; // what a face-down monster is taken for

        protected static int Mod(ClientCard card, string id)
        {
            int v;
            return JourneyInfo.ModsOf(card).TryGetValue(id, out v) ? v : 0;
        }

        protected static int Sigil(int side, string id) { return JourneyInfo.Sigil(side, id); }

        // ---- values -----------------------------------------------------------------------------------------

        // what the mods of a card in my hand/field are worth beyond its ATK (positive = keep it)
        protected int ModWorth(ClientCard c)
        {
            int s = 0;
            foreach (KeyValuePair<string, int> m in JourneyInfo.ModsOf(c))
            {
                int v = Math.Max(1, m.Value);
                switch (m.Key)
                {
                    case "insight": case "fx_draw": s += 700 * v; break;
                    case "purge": case "sweep": case "clamp": case "avenger": case "revenge": s += 500; break;
                    case "double_cast": case "snatch": case "time_skip": s += 600; break;
                    case "soul_price": case "echo": case "twin_call": case "phoenix": case "heirloom": s += 400; break;
                    case "devour": case "soul_eater": case "ascend": case "endure": case "attuned": case "bloodlust": case "flip_growth": case "tribute_pride": case "foundation": case "chain_lightning": s += 200; break;
                    case "overload": case "ember": s += v / 3; break;
                    case "trapbreaker": case "harass": case "recollect": case "salvage": case "necro": case "vanguard": s += 350; break;
                    case "slayer": case "plunder": case "pickpocket": case "sunder": case "double_attack": case "scout": s += 350; break;
                    case "scorch": case "siphon": case "impact": case "regal": case "last_gasp": s += v / 3; break;
                    case "command": case "drain": case "aura": case "sentinel": case "homeland": case "wasteland": s += v; break;
                    case "unyielding": case "stoic": case "stalwart": case "stand_firm": case "returner": s += 300; break;
                    case "pierce": case "ambush": case "shield_bearer": case "flank": case "overrun": s += 200; break;
                    case "backlash": s -= v / 3; break;
                    case "leak": case "fumble": s -= 500 * v; break;
                    case "glass": case "sluggish": case "burden": case "turncoat": s -= 200; break;
                    case "refill": case "null_ward": case "relief": case "evolve": case "spirit_tide": case "unfuse": s += 450; break;
                    case "mulligan": case "return_exile": case "drop_in": case "flock": case "grave_theft": case "omen": case "sanctuary": case "barricade": s += 350; break;
                    case "possess": case "kin_call": case "reborn_deck": case "mirage": case "guardian": case "curse_touch": case "flip_call": case "flip_curse": case "dread_lord": case "overheat": s += 300; break;
                    case "momentum": case "rainbow": case "swarm": case "aging": case "lucky_die": case "hibernate": case "corpse_eater": case "aftershock": case "petrify": case "storm": case "double_tribute": case "reflect": s += 150; break;
                }
            }
            return s;
        }

        // cards that like to go to the Graveyard are the first to be discarded or Tributed
        protected int SacrificeCost(ClientCard c, bool tribute)
        {
            int s = CardValue(c) - 600 * Mod(c, "legacy") - 200 * Mod(c, "brittle") / 1000;
            if (tribute)
            {
                s -= Mod(c, "offering") > 0 ? 600 : 0;
                if (c.HasType(CardType.Token)) s -= 800;
                s += CanFight(c) ? 0 : -100;
            }
            else if (c.Location == CardLocation.Hand && c.IsMonster() && c.Level >= 5)
            {
                // stuck in the hand without Tributes; the second one even more so
                int missing = (c.Level >= 7 ? 2 : 1) - Bot.GetMonsterCount();
                if (missing > 0) s -= 700 * missing;
                if (Bot.Hand.Count(h => h.IsMonster() && h.Level >= 5) > 1) s -= 400;
            }
            return s;
        }

        protected double LpWeight(int side)
        {
            int lp = Math.Max(1, side == 0 ? Bot.LifePoints : Enemy.LifePoints);
            return 0.45 * Math.Min(2.2, Math.Max(0.6, 4000.0 / lp));
        }

        // ---- stats ------------------------------------------------------------------------------------------

        protected static bool Low(ClientCard c) { return c.Level <= 4; }

        // ATK a card of mine will have once it is on the field: sigils and conditional mods do not count in the hand
        protected int FieldAttack(ClientCard c)
        {
            int atk = Math.Max(0, c.Attack);
            if (c.Location == CardLocation.MonsterZone && c.IsFaceup()) return atk;
            atk += Sigil(0, "B05") - Sigil(0, "H02") + Sigil(1, "H17") + (Low(c) ? Sigil(0, "B32") : Sigil(0, "B33") - Sigil(0, "H15"));
            atk += Sigil(0, "B148") + Sigil(0, "E08") * Enemy.Hand.Count + (c.HasRace(CardRace.Fiend) ? Sigil(0, "B43") : 0);
            if (c.HasAttribute(CardAttribute.Water)) atk += Math.Max(0, c.Defense) * Sigil(0, "B37") / 100;
            int others = Bot.GetMonsters().Count(m => m != c);
            atk -= others == 0 ? Mod(c, "lonely") : 0;
            atk += Mod(c, "pack") * others + Sigil(0, "B26") * (others + 1);
            int inGrave = Bot.Graveyard.Count(g => g.IsMonster());
            atk += (Mod(c, "grave_power") + Sigil(0, "B25")) * inGrave;
            atk += Mod(c, "blood_pact") + Math.Max(0, c.BaseAttack) * Mod(c, "glass_blade") / 100;
            if (Mod(c, "soul_link") > 0) atk += Mod(c, "soul_link") * JourneyInfo.ModsOf(c).Count;
            if (Bot.LifePoints < Enemy.LifePoints) atk += Sigil(0, "B27");
            if (Bot.LifePoints <= Share(0, 25)) atk += Math.Max(0, c.BaseAttack) * Sigil(0, "B157") / 100;
            if (Mod(c, "bastion") > 0) atk += Math.Max(0, c.Defense) * Mod(c, "bastion") / 100;
            if (Sigil(0, "B159") > 0) atk += Sigil(0, "B159") * Colours(Bot.GetMonsters().Where(m => m.IsFaceup()).Aggregate(c.Attribute, (seen, m) => seen | m.Attribute));
            if (Mod(c, "rainbow") > 0) atk += Mod(c, "rainbow") * Colours(Bot.GetMonsters().Concat(Enemy.GetMonsters()).Where(m => m.IsFaceup()).Aggregate(c.Attribute, (seen, m) => seen | m.Attribute));
            if (others == 0) atk += Math.Max(0, c.BaseAttack) * Sigil(0, "B174") / 100;
            if (Bot.Hand.Count == (c.Location == CardLocation.Hand ? 1 : 0)) atk += Math.Max(0, c.BaseAttack) * Sigil(0, "B161") / 100;
            if (Sigil(1, "B177") > 0) atk -= Sigil(1, "B177") * (Enemy.GetMonsters().Count(m => m.IsFacedown()) + Enemy.GetSpells().Count(m => m.IsFacedown()));
            return Math.Max(0, atk);
        }

        // how many Attributes are in the bits
        private static int Colours(int bits)
        {
            int n = 0;
            for (; bits != 0; bits &= bits - 1) n++;
            return n;
        }

        // Elemental Clash (B181): FIRE and WATER, WIND and EARTH, LIGHT and DARK
        private static bool Opposite(ClientCard a, ClientCard b)
        {
            return OneEach(a, b, CardAttribute.Fire, CardAttribute.Water) || OneEach(a, b, CardAttribute.Wind, CardAttribute.Earth)
                || OneEach(a, b, CardAttribute.Light, CardAttribute.Dark);
        }
        private static bool OneEach(ClientCard a, ClientCard b, CardAttribute one, CardAttribute two)
        {
            return a.HasAttribute(one) && b.HasAttribute(two) || a.HasAttribute(two) && b.HasAttribute(one);
        }

        protected int FieldDefense(ClientCard c)
        {
            int def = Math.Max(0, c.Defense);
            if (c.Location == CardLocation.MonsterZone && c.IsFaceup()) return def;
            return def + Sigil(0, "B60");
        }

        // ---- sigils of one Attribute or Type (rules in journey_env.lua, reworked in v1.22) --------------------------

        protected static bool IsBeast(ClientCard c) { return c.HasRace(CardRace.Beast) || c.HasRace(CardRace.BeastWarrior); }
        protected static bool IsSea(ClientCard c) { return c.HasRace(CardRace.Aqua) || c.HasRace(CardRace.Fish) || c.HasRace(CardRace.SeaSerpent); }
        protected static bool IsSwarm(ClientCard c) { return c.HasRace(CardRace.Insect) || c.HasRace(CardRace.Plant) || c.HasRace(CardRace.Reptile); }
        protected static bool IsSky(ClientCard c) { return c.HasRace(CardRace.WindBeast) || c.HasRace(CardRace.Thunder); }
        protected static bool IsEarthen(ClientCard c) { return c.HasRace(CardRace.Rock) || c.HasRace(CardRace.Pyro) || c.HasRace(CardRace.Dinosaur); }

        // LP that a share of the max LP stands for: the most LP seen on that side is close enough
        private readonly int[] _mostLp = new int[2];
        protected int Share(int side, int percent)
        {
            _mostLp[side] = Math.Max(_mostLp[side], side == 0 ? Bot.LifePoints : Enemy.LifePoints);
            return _mostLp[side] * percent / 100;
        }

        // ATK that only counts while this monster attacks: other Machines add a share of theirs
        protected int AttackBonus(ClientCard attacker, int side)
        {
            int v = attacker.HasRace(CardRace.Machine) ? Sigil(side, "B44") : 0;
            if (v == 0) return 0;
            return (side == 0 ? Bot : Enemy).GetMonsters().Where(m => m != attacker && m.IsFaceup() && m.HasRace(CardRace.Machine)).Sum(m => Math.Max(0, m.Attack)) * v / 100;
        }

        // what destroying a monster with theirAtk by battle brings on top
        protected double KillBonus(ClientCard attacker, int side, int theirAtk, double hurt)
        {
            double s = 0;
            if (attacker.HasAttribute(CardAttribute.Dark)) s += theirAtk * Sigil(side, "B34") / 100 * 0.6;
            if (IsSky(attacker)) s += theirAtk * Sigil(side, "B68") / 100 * hurt;
            if (IsBeast(attacker) && Sigil(side, "B45") > 0) s += 350;
            s += 0.6 * (Mod(attacker, "devour") + theirAtk * Mod(attacker, "soul_eater") / 100) + Sigil(side, "B142");
            if (Mod(attacker, "chain_lightning") > 0) s += 300;
            // it becomes the next Level at the end of this turn
            if (side == 0 && !attacker.IsDisabled() && attacker.IsCode(C.HorusTheBlackFlameDragonLV4, C.HorusTheBlackFlameDragonLV6)) s += 900;
            return s;
        }

        protected static bool FightsInDefense(ClientCard c, int side)
        {
            return Mod(c, "shield_bash") > 0 || Sigil(side, "B58") > 0;
        }

        // ---- one battle ---------------------------------------------------------------------------------------

        protected struct Clash
        {
            public double Value;       // for the attacking side
            public int Damage;         // battle damage to the defending side
            public int SelfDamage;
            public bool Kills, Dies;
        }

        protected bool SurvivesBattle(ClientCard c, int side, ClientCard foe, bool inDefense)
        {
            if (Mod(c, "unyielding") > 0 || inDefense && Mod(c, "stand_firm") > 0) return true;
            if (Mod(c, "stoic") > 0 && foe != null && foe.HasType(CardType.Effect)) return true;
            if (c.IsMonsterInvincible()) return true;
            if (Sigil(side, "B38") > 0 && c.HasAttribute(CardAttribute.Earth)) return true; // the first one each turn
            if (Sigil(side, "B174") > 0 && (side == 0 ? Bot : Enemy).GetMonsterCount() == 1) return true;
            return Sigil(side, "B20") > 0 && c.Level > 0 && c.Level <= Sigil(side, "B20");
        }

        // side = who attacks (0 = me). baseAtk < 0: the card's own current power. defender null = direct attack.
        protected Clash Fight(ClientCard attacker, int side, int baseAtk, ClientCard defender)
        {
            Clash r = new Clash();
            int other = 1 - side;
            int atk = baseAtk >= 0 ? baseAtk
                : attacker.IsDefense() && FightsInDefense(attacker, side) ? attacker.Defense : attacker.Attack;
            atk += AttackBonus(attacker, side) - Mod(attacker, "hesitant") + Sigil(side, "B07") - Sigil(side, "H12") + Mod(attacker, "lucky_die") * 7 / 2;
            bool noDamageToThem = Sigil(other, "B22") > 0 && Duel.Turn <= Sigil(other, "B22") * 2;
            bool noDamageToUs = Sigil(side, "B22") > 0 && Duel.Turn <= Sigil(side, "B22") * 2 || Mod(attacker, "shield_bearer") > 0;
            if (SanctuaryUp())
            {
                noDamageToUs |= attacker.HasRace(CardRace.Fairy);
                noDamageToThem |= defender != null && defender.HasRace(CardRace.Fairy);
            }
            double hurt = LpWeight(other), pain = LpWeight(side);
            if (defender == null)
            {
                if (!noDamageToThem) r.Damage = Math.Max(0, atk);
                r.Damage = Reduced(r.Damage, other);
                r.Value = r.Damage * hurt + HitBonus(attacker, r.Damage) - (Mod(attacker, "glass") + Mod(attacker, "glass_blade") > 0 ? CardValue(attacker) : 0)
                    + AttackExtras(attacker, side, atk, r.Damage, hurt, pain);
                return r;
            }

            bool hidden = defender.IsFacedown();
            bool inDefense = defender.IsDefense();
            int theirAtk = Math.Max(0, defender.Attack);
            int power = hidden ? (other == 0 ? Math.Max(0, defender.Defense) : UnknownDefense + Sigil(other, "B60") + Sigil(other, "B137"))
                : inDefense ? defender.Defense : theirAtk;
            if (inDefense)
                atk -= Sigil(other, "B59");
            if (!hidden)
            {
                atk -= Mod(defender, "frost") + Mod(defender, "riposte");
                if (!inDefense) power -= Mod(attacker, "frost");
                if (Opposite(attacker, defender))
                {
                    atk += Sigil(side, "B181");
                    if (!inDefense) power += Sigil(other, "B181");
                }
            }
            else if (other == 0 && Mod(defender, "flip_curse") > 0) atk = 0; // they do not know it yet
            atk = Math.Max(0, atk);
            power = Math.Max(0, power);

            bool spared = SurvivesBattle(defender, other, attacker, inDefense) && (!hidden || other == 0)
                || hidden && Sigil(other, "B106") > 0 || inDefense && Sigil(other, "B135") > 0 && defender.HasRace(CardRace.Rock);
            if (atk > power)
            {
                r.Kills = !spared;
                bool pierces = Mod(attacker, "pierce") > 0 || Sigil(side, "B21") > 0
                    || attacker.EquipCards.Any(e => Mod(e, "keen_edge") > 0) || (CategoryOf(attacker) & CatPiercing) != 0;
                if (!inDefense) r.Damage = atk - power;
                else if (pierces) r.Damage = atk - power + Sigil(side, "B21");
            }
            else if (atk < power)
            {
                r.SelfDamage = power - atk;
                r.Dies = !inDefense && !SurvivesBattle(attacker, side, defender, false);
            }
            else if (!inDefense)
            {
                r.Kills = !spared;
                r.Dies = !SurvivesBattle(attacker, side, defender, false);
            }
            if (noDamageToThem || Mod(defender, "shield_bearer") > 0) r.Damage = 0;
            r.Damage = Reduced(r.Damage, other);
            r.SelfDamage = noDamageToUs ? 0 : Reduced(r.SelfDamage, side);
            r.SelfDamage *= Mod(attacker, "reckless") > 0 ? 2 : 1;
            if (attacker.IsCode(C.AmazonessSwordsWoman)) { r.Damage += r.SelfDamage; r.SelfDamage = 0; } // the other side takes it
            if (defender.IsCode(C.AmazonessSwordsWoman)) { r.SelfDamage += r.Damage; r.Damage = 0; }
            if (attacker.EquipCards.Any(e => Mod(e, "reflect") > 0)) { r.Damage += r.SelfDamage; r.SelfDamage = 0; }
            if (defender.EquipCards.Any(e => Mod(e, "reflect") > 0)) { r.SelfDamage += r.Damage; r.Damage = 0; }
            // paid just for attacking
            int toll = Mod(defender, "thorns") + (hidden ? Sigil(other, "B107") : 0);
            r.SelfDamage += toll;

            int worthMine = CardValue(attacker), worthTheirs = other == 0 && Duel.Player == 0 ? CardValue(defender) / 2
                : hidden && other == 1 ? 1300 : CardValue(defender);
            r.Value = r.Damage * hurt - r.SelfDamage * pain;
            if (r.Kills)
            {
                r.Value += worthTheirs + Mod(attacker, "slayer") * 500 + Share(side, Sigil(side, "B08")) * pain + Sigil(side, "B09") * hurt
                    + KillBonus(attacker, side, hidden ? 0 : theirAtk, hurt);
                r.Value -= Mod(defender, "legacy") * 400 + (Mod(defender, "revenge") > 0 && !r.Dies ? worthMine : 0)
                    + Mod(defender, "last_gasp") * pain + (Mod(defender, "avenger") > 0 ? worthMine * 0.7 : 0) + Sigil(other, "B10") * pain;
                if (ComesBack(defender, other)) r.Value -= worthTheirs * 0.5;
                if (!hidden && !r.Dies) r.Value -= worthMine * (Mod(defender, "possess") > 0 ? 0.9 : Mod(defender, "curse_touch") * 0.006);
            }
            if (r.Dies)
            {
                r.Value -= worthMine - Mod(attacker, "legacy") * 400 - (Mod(attacker, "revenge") > 0 && !r.Kills ? worthTheirs : 0);
                if (ComesBack(attacker, side)) r.Value += worthMine * 0.5;
                if (side == 0) r.Value += CrashBonus(attacker);
            }
            else if (Mod(attacker, "glass") + Mod(attacker, "glass_blade") > 0) r.Value -= worthMine;
            if (hidden && other == 1) r.Value -= 150; // it may be a Flip monster
            else if (defender.IsMonsterDangerous()) r.Value -= worthMine;
            r.Value += HitBonus(attacker, r.Damage) + AttackExtras(attacker, side, atk, r.Damage, hurt, pain);
            if (!hidden && Mod(defender, "mirage") > 0) r.Value *= 0.5; // half of the attacks do not happen
            return r;
        }

        // what attacking brings by itself: FIRE burns, LIGHT drains, growth on damage
        protected double AttackExtras(ClientCard attacker, int side, int atk, int damage, double hurt, double pain)
        {
            double s = damage * Mod(attacker, "bloodlust") / 100 * 0.6 + damage * Mod(attacker, "aftershock") / 100 * hurt;
            if (attacker.HasAttribute(CardAttribute.Fire)) s += Math.Max(0, atk) * Sigil(side, "B36") / 100 * hurt;
            if (attacker.HasAttribute(CardAttribute.Light)) s += damage * Sigil(side, "B35") / 100 * pain * 0.6;
            return s;
        }

        // a destroyed monster that is not really gone
        protected static bool ComesBack(ClientCard c, int side)
        {
            return Mod(c, "returner") > 0 || Mod(c, "phoenix") > 0 || c.HasRace(CardRace.Zombie) && c.Level <= Sigil(side, "B46") || Recruiters.Contains(c.Id);
        }

        protected static int Reduced(int damage, int side)
        {
            int cut = Math.Min(95, Sigil(side, "B03"));
            damage = damage * (100 - cut) / 100 * (100 + Sigil(side, "H03")) / 100;
            damage = damage * (100 + Sigil(1 - side, "B149")) / 100; // Berserker: deals more...
            return Sigil(side, "B149") > 0 ? damage * 3 / 2 : damage; // ...and takes half more
        }

        protected static int HitBonus(ClientCard attacker, int damage)
        {
            if (damage <= 0) return 0;
            return (Mod(attacker, "plunder") > 0 ? 450 : 0) + (Mod(attacker, "pickpocket") > 0 ? 350 : 0) + (Mod(attacker, "sunder") > 0 ? 300 : 0);
        }

        // ---- the whole Battle Phase -----------------------------------------------------------------------------

        protected class Fighter
        {
            public ClientCard Card;
            public int Attack = -1;        // -1: read it from the card
            public bool Direct;
        }

        protected class BattlePlan
        {
            public double Value;
            public int Damage;
            public int First = -1;         // index of the attacker to use now, -1: stop attacking
            public int Target = -1;        // index of its target, -1: direct
            public int FoesLeft;           // bits of the defenders still there afterwards
            public List<ClientCard> Lost;  // attackers destroyed on the way
        }

        // Best order of attacks, by trying them all (each attacker once; a defender leaves when it is destroyed).
        // byDamage: only the total damage counts (is there a win this turn?).
        protected BattlePlan PlanBattle(List<Fighter> mine, List<ClientCard> foes, bool byDamage, int side = 0)
        {
            if (mine.Count > 7) mine = mine.Take(7).ToList();
            if (foes.Count > 5) foes = foes.Take(5).ToList();
            Clash[,] table = new Clash[mine.Count, foes.Count + 1];
            for (int i = 0; i < mine.Count; i++)
                for (int j = 0; j <= foes.Count; j++)
                    table[i, j] = Fight(mine[i].Card, side, mine[i].Attack, j == foes.Count ? null : foes[j]);
            Dictionary<int, BattlePlan> memo = new Dictionary<int, BattlePlan>();
            return PlanFrom(mine, foes, table, (1 << mine.Count) - 1, (1 << foes.Count) - 1, byDamage, side, memo);
        }

        protected BattlePlan PlanFrom(List<Fighter> mine, List<ClientCard> foes, Clash[,] table, int left, int alive, bool byDamage, int side, Dictionary<int, BattlePlan> memo)
        {
            int key = left << 5 | alive;
            BattlePlan best;
            if (memo.TryGetValue(key, out best)) return best;
            best = new BattlePlan { FoesLeft = alive };
            for (int i = 0; i < mine.Count; i++)
            {
                if ((left & 1 << i) == 0) continue;
                ClientCard me = mine[i].Card;
                for (int j = 0; j <= foes.Count; j++)
                {
                    bool direct = j == foes.Count;
                    if (direct)
                    {
                        if (alive != 0 && !mine[i].Direct || Mod(me, "timid") > 0) continue;
                    }
                    else
                    {
                        if ((alive & 1 << j) == 0) continue;
                        if (Mod(foes[j], "bodyguard") > 0 && (alive & ~(1 << j)) != 0) continue;
                        if (Mod(me, "cowardly") > 0 && foes[j].IsFaceup() && foes[j].Attack >= me.Attack) continue;
                    }
                    Clash c = table[i, j];
                    if (c.SelfDamage >= (side == 0 ? Bot.LifePoints : Enemy.LifePoints)) continue;
                    BattlePlan rest = PlanFrom(mine, foes, table, left & ~(1 << i), c.Kills ? alive & ~(1 << j) : alive, byDamage, side, memo);
                    double value = byDamage ? c.Damage + rest.Damage : c.Value + rest.Value;
                    if (value > (byDamage ? best.Damage : best.Value) + 0.5)
                    {
                        best = new BattlePlan { Value = c.Value + rest.Value, Damage = c.Damage + rest.Damage, First = i, Target = direct ? -1 : j,
                            FoesLeft = rest.FoesLeft, Lost = rest.Lost };
                        if (c.Dies)
                        {
                            best.Lost = rest.Lost == null ? new List<ClientCard>() : new List<ClientCard>(rest.Lost);
                            best.Lost.Add(me);
                        }
                    }
                }
            }
            memo[key] = best;
            return best;
        }

        private readonly Dictionary<ClientCard, int> _attacks = new Dictionary<ClientCard, int>();
        private int _attackTurn = -1;

        protected int AttacksDone(ClientCard c)
        {
            if (_attackTurn != Duel.Turn)
            {
                _attacks.Clear();
                _attackTurn = Duel.Turn;
            }
            int n;
            return _attacks.TryGetValue(c, out n) ? n : 0;
        }

        public override BattlePhaseAction OnBattle(IList<ClientCard> attackers, IList<ClientCard> defenders)
        {
            if (!SmartAt("battle") || attackers.Count == 0) return base.OnBattle(attackers, defenders);
            // weakest first: on equal plans it baits the traps and leaves the strong ones for later
            List<Fighter> mine = new List<Fighter>();
            foreach (ClientCard c in attackers.OrderBy(c => c.Attack))
            {
                Fighter f = new Fighter { Card = c, Direct = c.CanDirectAttack };
                for (int k = Math.Max(1, Attacks(c) - AttacksDone(c)); k > 0; k--) mine.Add(f);
            }
            List<ClientCard> foes = defenders.ToList();
            BattlePlan plan = PlanBattle(mine, foes, true);
            if (plan.Damage < Enemy.LifePoints || plan.First < 0) plan = PlanBattle(mine, foes, false);
            if (plan.First >= 0)
            {
                ClientCard attacker = mine[plan.First].Card;
                Say("  attack " + Show(attacker) + " -> " + (plan.Target < 0 ? "direct" : Show(foes[plan.Target])) + " plan " + (int)plan.Value + " dmg " + plan.Damage);
                _attacks[attacker] = AttacksDone(attacker) + 1;
                return AI.Attack(attacker, plan.Target < 0 ? null : foes[plan.Target]);
            }
            Say("  no attack");
            BattlePhase battle = Duel.BattlePhase;
            if (battle.CanMainPhaseTwo) return new BattlePhaseAction(BattlePhaseAction.BattleAction.ToMainPhaseTwo);
            if (battle.CanEndPhase) return new BattlePhaseAction(BattlePhaseAction.BattleAction.ToEndPhase);
            return null; // something must attack
        }

        // ---- what the opponent can do to a monster of mine ------------------------------------------------------

        protected int ThreatPower()
        {
            int best = 0;
            foreach (ClientCard e in Enemy.GetMonsters())
            {
                if (e.IsFacedown()) continue;
                int p = (e.IsDefense() && FightsInDefense(e, 1) ? Math.Max(e.Attack, e.Defense) : e.Attack)
                    + AttackBonus(e, 1) - Mod(e, "hesitant") + Sigil(1, "B07") - Sigil(1, "H12");
                if (p > best) best = p;
            }
            return best;
        }

        // ---- Main Phase: which monster, and how -------------------------------------------------------------------

        protected bool BattleAhead()
        {
            return Duel.Player == 0 && Duel.Phase == DuelPhase.Main1 && Duel.MainPhase != null && Duel.MainPhase.CanBattlePhase
                && !(Sigil(0, "H09") > 0 && Duel.Turn <= Sigil(0, "H09") * 2);
        }

        protected List<Fighter> ReadyFighters(ICollection<ClientCard> without)
        {
            List<Fighter> list = new List<Fighter>();
            foreach (ClientCard m in Bot.GetMonsters())
            {
                if (without != null && without.Contains(m) || m.IsFacedown()) continue;
                if ((m.IsAttack() || FightsInDefense(m, 0)) && MayAttack(m, 0)) list.Add(new Fighter { Card = m, Direct = HitsDirect(m) });
            }
            return list;
        }

        protected bool CanFight(ClientCard m) { return m.IsAttack() || m.IsFaceup() && FightsInDefense(m, 0); }

        // Swords of Revealing Light, Gravity Bind and the like
        protected bool MayAttack(ClientCard c, int side)
        {
            ClientField foe = side == 0 ? Enemy : Bot;
            if (foe.GetSpells().Any(s => s.IsFaceup() && s.IsCode(GoatCardId.SwordsOfRevealingLight))) return false;
            foreach (ClientCard s in Bot.GetSpells().Concat(Enemy.GetSpells()))
            {
                if (s.IsFacedown()) continue;
                if (s.IsCode(GoatCardId.GravityBind) && c.Level >= 4) return false;
                if (s.IsCode(GoatCardId.LevelLimitAreaB) && c.Level >= 4) return false;
                if (s.IsCode(GoatCardId.MessengerOfPeace) && c.Attack >= 1500) return false;
            }
            return true;
        }

        // How good this board of mine is: my best battle now (if there is one), minus the best battle the
        // opponent then has against what is left of it. The monsters may be Posed copies.
        protected double Outlook(List<ClientCard> mine, bool battle)
        {
            List<ClientCard> foes = Enemy.GetMonsters();
            double value = 0;
            if (battle)
            {
                List<Fighter> fighters = new List<Fighter>();
                foreach (ClientCard m in mine.OrderBy(m => m.Attack))
                {
                    if (!CanFight(m) || !MayAttack(m, 0) || Mod(m, "sluggish") > 0 && !Bot.GetMonsters().Contains(m)) continue;
                    Fighter f = new Fighter { Card = m, Direct = HitsDirect(m) };
                    for (int k = Attacks(m); k > 0; k--) fighters.Add(f);
                }
                if (PlanBattle(fighters, foes, true).Damage >= Enemy.LifePoints) return 20000;
                BattlePlan plan = PlanBattle(fighters, foes, false);
                value = plan.Value;
                foes = foes.Where((f, j) => j >= 5 || (plan.FoesLeft & 1 << j) != 0).ToList();
                if (plan.Lost != null) mine = mine.Where(m => !plan.Lost.Contains(m)).ToList();
            }
            return value - Fear * Caution[(int)Mode] * NextTurn(mine, foes);
        }

        // The opponent's next Battle Phase. What they have now is certain; what they Summon is a guess (1700 ATK).
        protected double NextTurn(List<ClientCard> mine, List<ClientCard> foes)
        {
            List<Fighter> threats = new List<Fighter>();
            foreach (ClientCard e in foes)
            {
                if (e.IsFacedown() || !MayAttack(e, 1)) continue;
                ClientCard ready = e.IsAttack() || FightsInDefense(e, 1) && e.Defense > e.Attack ? e : e.Posed(CardPosition.FaceUpAttack, e.Attack, e.Defense);
                threats.Add(new Fighter { Card = ready });
            }
            double now = LossTo(threats, mine);
            if (Enemy.Hand.Count + Enemy.GetMonsterCount() == 0) return now;
            ClientCard guess = new ClientCard(0, CardLocation.MonsterZone, -1, (int)CardPosition.FaceUpAttack, 1)
                .Posed(CardPosition.FaceUpAttack, 1700, 1000);
            if (Bot.GetSpells().Any(s => s.IsFaceup() && s.IsCode(GoatCardId.SwordsOfRevealingLight, GoatCardId.GravityBind, GoatCardId.LevelLimitAreaB, GoatCardId.MessengerOfPeace))) return now;
            threats.Add(new Fighter { Card = guess });
            double chance = Enemy.Hand.Count >= 2 ? 0.6 : 0.4;
            return now * (1 - chance) + LossTo(threats, mine) * chance;
        }

        protected double LossTo(List<Fighter> threats, List<ClientCard> mine)
        {
            if (threats.Count == 0) return 0;
            if (PlanBattle(threats, mine, true, 1).Damage >= Bot.LifePoints) return 6000;
            return PlanBattle(threats, mine, false, 1).Value;
        }

        protected double BattleValue(List<Fighter> mine)
        {
            List<ClientCard> foes = Enemy.GetMonsters();
            BattlePlan win = PlanBattle(mine, foes, true);
            if (win.Damage >= Enemy.LifePoints) return 20000;
            return PlanBattle(mine, foes, false).Value;
        }

        // one-off effects of the mods when the card enters the field this way
        protected double EntryBonus(ClientCard c, bool set, bool tributed)
        {
            double s = 0;
            foreach (KeyValuePair<string, int> m in JourneyInfo.ModsOf(c))
            {
                if (set)
                {
                    switch (m.Key)
                    {
                        case "flip_draw": s += 500 * m.Value; break;
                        case "flip_destroy": case "flip_bounce": s += 700; break;
                        case "flip_salvage": s += 350; break;
                        case "flip_burn": s += m.Value * LpWeight(1); break;
                        case "flip_heal": s += Share(0, m.Value) * LpWeight(0) * 0.6; break;
                        case "flip_growth": s += m.Value * 0.8; break;
                    }
                    continue;
                }
                switch (m.Key)
                {
                    case "scout": case "recruit": s += 500; break;
                    case "scavenger": s += Bot.Graveyard.Any(g => g.IsSpell()) ? 450 : 0; break;
                    case "impact": s += m.Value * LpWeight(1); break;
                    case "heal_on_summon": s += Share(0, m.Value) * LpWeight(0) * 0.6; break;
                    case "ascend": s += m.Value * 0.8; break;
                    case "tribute_pride": s += tributed ? m.Value * 0.8 : 0; break;
                    case "twin_call": s += Bot.GetMonsterCount() < 4 ? 0.4 * Math.Max(0, c.Attack) * m.Value / 100 + 300 : 0; break;
                    case "intimidate": s += Enemy.GetMonsters().Any(e => e.IsFaceup()) ? m.Value * 0.5 : 0; break;
                    case "shatter": s += Enemy.GetSpellCount() > 0 ? 600 : 0; break;
                    case "command": case "banner": case "kinship": s += m.Value * 0.6 * Bot.GetMonsterCount(); break;
                    case "drain": s += m.Value * 0.6 * Enemy.GetMonsterCount(); break;
                    case "toll": s -= m.Value * LpWeight(0); break;
                    case "herald": s -= m.Value * LpWeight(1) * 0.6; break;
                    case "regal": s += tributed ? m.Value * LpWeight(1) : 0; break;
                    case "descent": s += tributed && Enemy.GetMonsterCount() + Enemy.GetSpellCount() > 0 ? 900 : 0; break;
                    case "enthrone": s += tributed ? 500 * m.Value : 0; break;
                }
            }
            if (set) return s;
            s -= (Sigil(0, "H10") + Sigil(1, "B19")) * LpWeight(0);
            // sigils that answer to a Summon of one Attribute or Type
            bool foeUp = Enemy.GetMonsters().Any(e => e.IsFaceup());
            if (c.HasAttribute(CardAttribute.Wind) && Sigil(0, "B39") > 0) s += Sigil(0, "B39") * 0.6 + (Enemy.GetSpellCount() > 0 ? 500 : 0);
            if (c.HasRace(CardRace.Warrior)) s += Sigil(0, "B40") * 0.6 * (1 + Bot.GetMonsters().Count(m => m.HasRace(CardRace.Warrior)));
            if (c.HasRace(CardRace.SpellCaster) && Sigil(0, "B41") > 0 && Bot.Graveyard.Any(g => g.IsSpell())) s += 300;
            if (IsSea(c) && foeUp) s += Sigil(0, "B65") * 0.6;
            if (IsSwarm(c) && Sigil(0, "B66") > 0) s += 600;
            if (IsEarthen(c)) s += Math.Max(0, c.Attack) * Sigil(0, "B69") / 100 * LpWeight(1);
            if (c.Level <= 4 && Sigil(0, "B156") > 0) s += 0.3 * Math.Max(0, c.Attack);
            return s;
        }

        protected class SummonPlan
        {
            public ClientCard Card;
            public bool Set;
            public double Score;
        }

        private SummonPlan _plan;
        private MainPhase _planFor;

        // Best use of the Normal Summon now; Card == null: keep everything in the hand
        private SummonPlan BestSummon()
        {
            MainPhase main = Duel.MainPhase;
            if (_plan != null && ReferenceEquals(_planFor, main)) return _plan;
            _planFor = main;
            _plan = new SummonPlan();
            if (main == null) return _plan;
            bool battle = BattleAhead();
            List<ClientCard> board = Bot.GetMonsters();
            double before = Outlook(board, battle);
            int summonCost = Sigil(0, "H10") + Sigil(1, "B19");
            // monsters piling up in the hand do nothing
            double crowded = 80 * Math.Max(0, Bot.Hand.Count(h => h.IsMonster()) - 1);

            foreach (ClientCard c in main.SummonableCards)
            {
                if (!c.IsMonster() || summonCost + Mod(c, "toll") >= Bot.LifePoints) continue;
                int atk = FieldAttack(c), def = FieldDefense(c);
                List<ClientCard> tributes = TributesFor(c);
                if (tributes == null) continue;
                if (ComesHalved(c, tributes.Count)) { atk /= 2; def /= 2; }
                List<ClientCard> after = board.Where(m => !tributes.Contains(m)).ToList();
                after.Add(c.Posed(CardPosition.FaceUpAttack, atk, def));
                double score = 0.3 * atk + EntryBonus(c, false, tributes.Count > 0) + crowded + Outlook(after, battle) - before;
                foreach (ClientCard t in tributes) score -= Math.Max(0, SacrificeCost(t, true)) * 0.75;
                if (tributes.Count > 0) score += CardValue(c) * 0.75;
                // a Flip monster wastes its effect face-up
                if (SetPreferredMonsters.Contains(c.Id) || IsSetFlip(c)) score -= 500;
                score += SummonWish(c, false);
                Offer(c, false, score);
            }
            foreach (ClientCard c in main.MonsterSetableCards)
            {
                // with a Tribute only what the deck's plan wants to lie face-down
                if (!c.IsMonster() || c.Level > 4 && SummonWish(c, true) <= 0) continue;
                List<ClientCard> tributes = TributesFor(c);
                int atk = FieldAttack(c), def = FieldDefense(c);
                List<ClientCard> after = board.Where(m => !tributes.Contains(m)).ToList();
                after.Add(c.Posed(CardPosition.FaceDownDefence, atk, def));
                double score = 0.12 * Math.Max(atk, def) + EntryBonus(c, true, false) + crowded + Outlook(after, battle) - before;
                foreach (ClientCard t in tributes) score -= Math.Max(0, SacrificeCost(t, true)) * 0.75;
                if (tributes.Count > 0) score += CardValue(c) * 0.75;
                if (SetPreferredMonsters.Contains(c.Id) || IsSetFlip(c)) score += 550;
                score += SummonWish(c, true);
                Offer(c, true, score);
            }
            if (_plan.Score <= 0) _plan = new SummonPlan();
            return _plan;
        }

        protected void Offer(ClientCard c, bool set, double score)
        {
            if (score > No / 2) score += Hesitate();
            Say("    " + (set ? "set " : "summon ") + Show(c) + " = " + (int)score);
            if (_plan.Card == null || score > _plan.Score)
                _plan = new SummonPlan { Card = c, Set = set, Score = score };
        }

        // the monsters that would be Tributed, null when there are not enough worth less than the new one
        protected List<ClientCard> TributesFor(ClientCard c)
        {
            int level = c.Level;
            NamedCard data = NamedCard.Get(c.Id);
            // sigils that lower Levels in the hand, unless the card already shows it
            if (data != null && level == data.Level) level -= Sigil(0, "B151") * (level >= 5 ? 1 : 0) + (c.HasRace(CardRace.Dragon) ? Sigil(0, "B42") : 0);
            int need = level <= 4 ? 0 : c.IsCode(C.ObeliskTheTormentor, C.SliferTheSkyDragon, C.TheWingedDragonOfRa) ? 3 : level <= 6 ? 1 : 2;
            if (need == 0) return new List<ClientCard>();
            ClientCard horse = need == 2 && c.HasAttribute(CardAttribute.Light) ? Bot.GetMonsters().FirstOrDefault(m => m.IsFaceup() && m.IsCode(C.KaiserSeaHorse)) : null;
            if (horse != null) return new List<ClientCard> { horse }; // counts as two Tributes
            List<ClientCard> all = Bot.GetMonsters().Where(m => !m.IsCode(73915052)).OrderBy( // Sheep Tokens cannot be Tributed
                m => SacrificeCost(m, true)).ToList();
            // offered with fewer monsters than its Level asks for: it needs no Tribute (Fusilier Dragon, a sigil...)
            return all.Count < need ? new List<ClientCard>() : all.Take(need).ToList();
        }

        // Fusilier Dragon and the like halve their stats when they are Normal Summoned without a Tribute
        protected bool ComesHalved(ClientCard c, int tributes)
        {
            return c.Level >= 5 && tributes == 0 && TextOf(c).Contains("halved");
        }

        protected bool SmartSummon()
        {
            if (!SmartAt("summon")) return false;
            SummonPlan p = BestSummon();
            return p.Card == Card && !p.Set;
        }

        protected bool SmartSet()
        {
            if (!SmartAt("summon")) return false;
            SummonPlan p = BestSummon();
            return p.Card == Card && p.Set;
        }

        // ---- positions ----------------------------------------------------------------------------------------------

        protected bool SmartRepos()
        {
            bool battle = BattleAhead();
            int atk = Card.IsFacedown() ? FieldAttack(Card) : Card.Attack;
            int def = Card.IsFacedown() ? FieldDefense(Card) : Math.Max(0, Card.Defense);
            if (Card.IsMonsterInvincible()) return Card.IsFaceup() && Card.IsAttack();
            if (Card.IsFacedown() && (SetPreferredMonsters.Contains(Card.Id) || Card.HasType(CardType.Flip)))
                return SmartFlip();
            if (FightsInDefense(Card, 0) && def >= atk && Card.IsFaceup()) return Card.IsAttack();
            if (!Card.IsAttack() && !battle) return false; // nothing to gain before the opponent's turn
            List<ClientCard> now = Bot.GetMonsters();
            List<ClientCard> turned = now.Where(m => m != Card).ToList();
            turned.Add(Card.Posed(Card.IsAttack() ? CardPosition.FaceUpDefence : CardPosition.FaceUpAttack, atk, def));
            return Outlook(turned, battle) > Outlook(now, battle) + 50;
        }

        protected bool SmartFlip()
        {
            Func<bool> own;
            if (_flips.TryGetValue(Card.Id, out own)) return own();
            if (Card.IsCode(GoatCardId.ManEaterBug) || Card.IsCode(GoatCardId.OldVindictiveMagician) || Mod(Card, "flip_destroy") > 0 || Mod(Card, "flip_bounce") > 0)
                return Enemy.GetMonsterCount() > 0;
            if (Card.IsCode(GoatCardId.MagicianOfFaith)) return Bot.Graveyard.Any(g => g.IsSpell());
            if (Card.IsCode(GoatCardId.CyberJar)) return Enemy.GetMonsterCount() > Bot.GetMonsterCount();
            if (Card.IsCode(GoatCardId.MorphingJar)) return Bot.Hand.Count <= 2 && Bot.Hand.Count <= Enemy.Hand.Count;
            if (Mod(Card, "flip_draw") > 0 || Mod(Card, "flip_burn") > 0 || Mod(Card, "flip_heal") > 0 || Mod(Card, "flip_salvage") > 0) return true;
            if (Card.IsCode(GoatCardId.StealthBird)) return true;
            if (Card.IsCode(GoatCardId.DesKoala)) return Enemy.Hand.Count >= 2 || Enemy.LifePoints <= Enemy.Hand.Count * 400;
            return (CategoryOf(Card) & CatGain) != 0 || Enemy.GetMonsterCount() > 0 && (CategoryOf(Card) & CatRemoval) != 0;
        }

        public override CardPosition OnSelectPosition(int cardId, IList<CardPosition> positions)
        {
            if (!SmartAt("position")) return base.OnSelectPosition(cardId, positions);
            NamedCard data = NamedCard.Get(cardId);
            if (data == null || !positions.Contains(CardPosition.FaceUpAttack) || !positions.Contains(CardPosition.FaceUpDefence))
                return base.OnSelectPosition(cardId, positions);
            int atk = Math.Max(0, data.Attack) + Sigil(0, "B05") + Sigil(0, "B148") - Sigil(0, "H02"), def = Math.Max(0, data.Defense);
            int threat = ThreatPower();
            if (BattleAhead() && atk > 0)
            {
                List<ClientCard> foes = Enemy.GetMonsters();
                if (foes.Count == 0 || foes.Any(e => atk > (e.IsFacedown() ? UnknownDefense : e.GetDefensePower()))) return CardPosition.FaceUpAttack;
            }
            if (atk == 0 || threat >= atk && (def > atk || threat - atk >= 400 || def >= threat)) return CardPosition.FaceUpDefence;
            return CardPosition.FaceUpAttack;
        }

        // attackers that fight from Defense Position do not make GameAI enter the Battle Phase by itself
        protected bool DefensiveAttackersReady()
        {
            return SmartAt("battle") && BattleAhead() && ReadyFighters(null).Any(f => f.Card.IsDefense()) && BattleValue(ReadyFighters(null)) > 0;
        }

        // ---- choices --------------------------------------------------------------------------------------------------

        public override IList<ClientCard> OnSelectCard(IList<ClientCard> cards, int min, int max, long hint, bool cancelable)
        {
            if ((hint == HintMsg.Release || hint == HintMsg.Tribute) && min > 0 && cards.Count > min
                && cards.All(c => c.Controller == 0 && c.Location == CardLocation.MonsterZone))
                return cards.OrderBy(c => SacrificeCost(c, true)).Take(min).ToList();
            return PickFusion(cards, min) ?? PickFetch(cards, min, max, hint) ?? base.OnSelectCard(cards, min, max, hint, cancelable);
        }

        // LP that activating the card costs because of its mods and the sigils
        protected int ActivationCost(ClientCard c)
        {
            int lp = Mod(c, "backlash");
            if (c.IsSpell()) lp += Sigil(1, "B30") + Sigil(1, "B117") + Sigil(0, "H06");
            else if (c.IsTrap()) lp += Sigil(0, "H06");
            else lp += Sigil(1, "B103");
            return lp;
        }

        public override bool OnPreActivate(ClientCard card)
        {
            int cost = ActivationCost(card);
            if (cost > 0 && cost >= Bot.LifePoints) return false;
            if (Overlooks(card)) return false;
            // Horus LV8 says no to every Spell
            if (Combos && card.IsSpell() && (card.Location != CardLocation.SpellZone || card.IsFacedown()) && Enemy.GetMonsters().Any(m => m.IsFaceup() && !m.IsDisabled() && m.IsCode(C.HorusTheBlackFlameDragonLV8))) return false;
            // one answer per attack or Summon: my own trap is already on the chain
            if (Duel.Player == 1 && Duel.LastChainPlayer == 0 && (card.IsTrap() || card.HasType(CardType.QuickPlay))
                && Duel.CurrentChain.Any(c => c.Controller == 0 && (c.IsTrap() || c.HasType(CardType.QuickPlay)))
                && (CategoryOf(card) & (CatRemoval | CatPosition | CatChangeStat | CatSendHand | CatDamage)) != 0) return false;
            return base.OnPreActivate(card);
        }

        // Is the attack that was just declared worth a trap?
        protected bool WorthStopping(ClientCard attacker)
        {
            if (attacker == null || WabokuUp) return false; // nothing is lost in this Battle Phase
            Clash c = Fight(attacker, 1, -1, Bot.BattlingMonster);
            if (c.Damage >= Bot.LifePoints) return true;
            if (Enemy.GetMonsters().Where(m => m.IsAttack() && !m.Attacked).Sum(m => m.Attack) >= Bot.LifePoints) return true;
            if (c.Dies && !c.Kills) return false; // it runs into my monster by itself
            return c.Value >= 500 || CardValue(attacker) >= 1800;
        }

        protected bool SmartReborn()
        {
            ClientCard best = Bot.Graveyard.Concat(Enemy.Graveyard).Where(c => c.IsCanRevive()).OrderByDescending(CardValue).FirstOrDefault();
            if (best == null || best.Attack < 1000 && Bot.GetMonsterCount() > 0) return false;
            AI.SelectCard(best);
            return true;
        }

        // The best battle this turn against these monsters, counting the monster I could still Summon
        protected double BestTurn(List<ClientCard> foes)
        {
            if (!BattleAhead()) return 0;
            List<Fighter> ready = ReadyFighters(null);
            double best = TurnValue(ready, foes);
            foreach (ClientCard c in Duel.MainPhase.SummonableCards)
            {
                if (!c.IsMonster() || Mod(c, "sluggish") > 0) continue;
                List<ClientCard> tributes = TributesFor(c);
                List<Fighter> with = tributes.Count == 0 ? new List<Fighter>(ready) : ReadyFighters(tributes);
                int atk = FieldAttack(c);
                with.Add(new Fighter { Card = c, Attack = ComesHalved(c, tributes.Count) ? atk / 2 : atk });
                best = Math.Max(best, TurnValue(with, foes) - tributes.Sum(t => Math.Max(0, SacrificeCost(t, true))));
            }
            return best;
        }

        protected double TurnValue(List<Fighter> mine, List<ClientCard> foes)
        {
            if (PlanBattle(mine, foes, true).Damage >= Enemy.LifePoints) return 20000;
            return PlanBattle(mine, foes, false).Value;
        }

        // What removing these monsters is worth: their value, plus the damage it lets through, minus what my
        // attacks would have done to them anyway. A removal card should buy more than itself.
        protected double RemovalGain(List<ClientCard> gone)
        {
            if (Card != null && Card.IsSpell()) gone = gone.Where(g => !SpellProof(g)).ToList();
            if (gone.Count == 0) return 0;
            List<ClientCard> foes = Enemy.GetMonsters();
            double before = BestTurn(foes);
            double after = BestTurn(foes.Where(f => !gone.Contains(f)).ToList());
            return after - before + gone.Sum(g => g.IsFacedown() ? 1100 : CardValue(g));
        }

        protected bool Pressed()
        {
            int all = Enemy.GetMonsters().Where(m => m.IsAttack()).Sum(m => m.Attack);
            return all >= Bot.LifePoints || all * 2 >= Bot.LifePoints && Bot.GetMonsterCount() == 0;
        }

        protected bool SmartSweep(bool mineToo)
        {
            List<ClientCard> foes = Enemy.GetMonsters();
            if (foes.Count == 0) return false;
            double gain = RemovalGain(foes);
            if (mineToo) gain -= Bot.GetMonsters().Sum(m => CardValue(m));
            return gain >= (Pressed() ? 900 : 1700);
        }

        // one Set card is enough when my attack depends on it
        protected bool SmartDuster()
        {
            int cards = Enemy.GetSpellCount();
            return cards >= 2 || cards == 1 && BestTurn(Enemy.GetMonsters()) >= 700;
        }

        protected bool SmartDestroyOne(ClientCard target)
        {
            if (target == null) return false;
            return RemovalGain(new List<ClientCard> { target }) + Math.Max(0, ModWorth(Card)) >= (Pressed() ? 900 : 1500);
        }

        // Book of Moon / Enemy Controller: turn the attacker down, or open a way for my own attack
        protected bool SmartTurnDown()
        {
            if (Duel.CurrentChain.Any(c => c.Controller == 0)) return false;
            if (Duel.Player == 1)
            {
                if (!InBattlePhase() || !WorthStopping(Enemy.BattlingMonster)) return false;
                AI.SelectCard(Enemy.BattlingMonster);
                return true;
            }
            if (!BattleAhead() || Bot.GetMonsterCount() == 0) return false;
            int best = ReadyFighters(null).Select(f => f.Card.Attack).DefaultIfEmpty(0).Max();
            ClientCard wall = Enemy.GetMonsters().Where(m => m.IsFaceup() && !SpellProof(m) && m.IsAttack() && m.Attack >= best && m.Attack >= 1700 && m.Defense < best)
                .OrderByDescending(CardValue).FirstOrDefault();
            if (wall == null) return false;
            AI.SelectCard(wall);
            return true;
        }

        protected bool SmartCallOfTheHaunted()
        {
            if (Bot.GetMonsterCount() >= 5) return false;
            ClientCard best = Bot.Graveyard.Where(c => c.IsCanRevive()).OrderByDescending(CardValue).FirstOrDefault();
            if (best == null || best.Attack < 1300) return false;
            bool now;
            if (Duel.Player == 0)
                now = Duel.Phase == DuelPhase.Main1 && BattleAhead() && Enemy.GetMonsters().All(m => m.IsFacedown() || m.GetDefensePower() < best.Attack);
            else
                now = Duel.Phase == DuelPhase.End || InBattlePhase() && Enemy.BattlingMonster != null && Bot.BattlingMonster == null
                    && best.Attack > Enemy.BattlingMonster.Attack;
            if (now) AI.SelectCard(best);
            return now;
        }

        // half my LP: only against something that decides the duel
        protected bool SmartSolemn()
        {
            ClientCard chained = Util.GetLastChainCard();
            if (Duel.CurrentChain.Count > 0)
            {
                if (Duel.LastChainPlayer != 1 || chained == null) return false;
                uint cat = CategoryOf(chained);
                bool hurts = (cat & (CatDestroyMonster | CatControl)) != 0 && Bot.GetMonsterCount() > 0
                    || (cat & CatDestroySpell) != 0 && Bot.GetSpellCount() >= 3 || (cat & CatSpSummon) != 0;
                return hurts && Bot.LifePoints >= 2000;
            }
            return Duel.LastSummonPlayer == 1 && Duel.SummoningCards.Any(c => c.Attack >= 2000 || c.Attack >= Bot.LifePoints);
        }

        // Change of Heart and Brain Control give the monster back in the End Phase: only for an attack
        protected bool SmartTakeControl(bool forGood)
        {
            ClientCard best = Enemy.GetMonsters().Where(m => m.IsFaceup() && !m.IsShouldNotBeTarget()).OrderByDescending(CardValue).FirstOrDefault();
            if (best == null || Bot.GetMonsterCount() >= 5) return false;
            if (forGood)
            {
                if (best.Attack < 1400) return false;
            }
            else
            {
                if (!BattleAhead()) return false;
                List<Fighter> mine = ReadyFighters(null);
                List<ClientCard> foes = Enemy.GetMonsters();
                double before = PlanBattle(mine, foes, false).Value;
                foes.Remove(best);
                mine.Add(new Fighter { Card = best, Attack = best.Attack });
                bool wins = PlanBattle(mine, foes, true).Damage >= Enemy.LifePoints;
                bool tribute = Bot.Hand.Any(c => c.IsMonster() && c.Level >= 5 && c.Level <= 6);
                if (!wins && !tribute && PlanBattle(mine, foes, false).Value - before < 1200) return false;
            }
            AI.SelectCard(best);
            return true;
        }

        // "unaffected by any Spell Cards": Horus LV6, Mars, some monsters of the sea while Umi is there
        protected bool SpellProof(ClientCard m)
        {
            if (m.IsFacedown() || m.IsDisabled()) return false;
            string text = TextOf(m);
            int at = text.IndexOf("unaffected by", StringComparison.Ordinal);
            if (at < 0 || text.Contains("monster will be unaffected") || text.IndexOf("spell", at, StringComparison.Ordinal) - at > 40 || text.IndexOf("spell", at, StringComparison.Ordinal) < 0) return false;
            return !text.Contains("\"umi\"") || UmiUp();
        }

        // the opponent's sigil that makes strong monsters ignore my traps
        protected bool IgnoresMyTraps(ClientCard c)
        {
            return Mod(c, "holy_ward") > 0 || Sigil(1, "B104") > 0 && c.BaseAttack >= Sigil(1, "B104");
        }

        // A Spell whose mods alone make it worth playing, when its own rule sees no use for it
        protected bool PlayForMods()
        {
            if (!Card.IsSpell() || Context != SelectContext.Idle) return false;
            if (Card.HasType(CardType.Equip) || (CategoryOf(Card) & (CatRemoval | CatNegate)) != 0) return false;
            if (GenericUses(Card) >= 1 || !GenericBeneficial(Card)) return false;
            if (ModWorth(Card) - ActivationCost(Card) * LpWeight(0) < 500) return false;
            GenericUsed(Card);
            return true;
        }
    }
}
