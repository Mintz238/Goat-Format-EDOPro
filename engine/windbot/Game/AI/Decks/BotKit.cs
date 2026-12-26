using System;
using System.Collections.Generic;
using System.Linq;
using YGOSharp.OCGWrapper.Enums;
using WindBot;
using WindBot.Game;
using WindBot.Game.AI;

namespace WindBot.Game.AI.Decks
{
    /// <summary>The three ways every bot can play, from the difficulty number the lobby sends (1-3, 4-7, 8-10).</summary>
    public enum BotMode { Easy, Normal, Hard }

    // What a bot of its own is made of. A deck's class (Bots*.cs) overrides Plan() and says there, in the deck's own
    // words: which cards come first (Use, Call), which shared rule is wrong for it (Rule), what is precious (Keep), what
    // to Summon or Set (Wish), what to search (Fetch), when to flip (Flip). The shared rules fill in everything else.
    public abstract partial class GoatBaseExecutor
    {
        // ---- the three modes --------------------------------------------------------------------------------------

        protected static readonly BotMode Mode = Program.BotDifficulty <= 3 ? BotMode.Easy : Program.BotDifficulty <= 7 ? BotMode.Normal : BotMode.Hard;

        // Easy: overlooks many of its cards, attacks by simple rules, hardly thinks of the next turn, Sets little.
        // Normal: plays its plan with the planner, but now and then overlooks a card and picks the second best Summon.
        // Hard: no mistakes on purpose.
        private static readonly int[] Overlooked = { 60, 28, 0 };      // % of the cards it could activate in a turn
        private static readonly int[] Hesitation = { 800, 330, 0 };    // points a Summon's score may be off
        private static readonly double[] Caution = { 0.1, 0.5, 1 };    // weight of the opponent's next turn

        protected static bool Combos { get { return Mode != BotMode.Easy; } }
        protected static bool Sharp { get { return Mode == BotMode.Hard; } }

        private readonly Dictionary<ClientCard, int> _seen = new Dictionary<ClientCard, int>();

        // decided once per card and turn, so asking again does not find it after all
        private bool Overlooks(ClientCard c)
        {
            int chance = Overlooked[(int)Mode];
            if (chance == 0 || Context == SelectContext.EffectYn) return false;
            int known;
            if (_seen.TryGetValue(c, out known) && known / 2 == Duel.Turn) return known % 2 == 1;
            bool missed = Rand.Next(100) < (c.IsMonster() ? chance / 2 : chance);
            _seen[c] = Duel.Turn * 2 + (missed ? 1 : 0);
            return missed;
        }

        private int Hesitate() { int n = Hesitation[(int)Mode]; return n == 0 ? 0 : Rand.Next(-n, n + 1); }

        // ---- the plan of a deck -----------------------------------------------------------------------------------

        private bool _planning;
        private readonly HashSet<long> _claimed = new HashSet<long>();
        private readonly Dictionary<int, Func<bool>> _rules = new Dictionary<int, Func<bool>>(), _flips = new Dictionary<int, Func<bool>>();
        private readonly HashSet<int> _placed = new HashSet<int>(), _neverSet = new HashSet<int>();
        private readonly Dictionary<int, Func<int>> _worth = new Dictionary<int, Func<int>>();
        private readonly Dictionary<int, Func<int>> _face = new Dictionary<int, Func<int>>(), _set = new Dictionary<int, Func<int>>();
        private readonly List<KeyValuePair<int, Func<bool>>> _fetch = new List<KeyValuePair<int, Func<bool>>>();
        private readonly Dictionary<int, int> _equip = new Dictionary<int, int>();
        private readonly List<int> _fusions = new List<int>();

        protected virtual void Plan() { }

        /// <summary>How much this deck minds the opponent's next turn: below 1 it races, above 1 it plays safe.</summary>
        protected virtual double Fear { get { return 1; } }

        /// <summary>Spells and Traps this deck likes to have on its field (without the Field Spell).</summary>
        protected virtual int SetLimit { get { return 4; } }

        /// <summary>First thing to do when it is legal, in the order of the plan.</summary>
        protected void Use(int id, Func<bool> when = null) { AddExecutor(ExecutorType.Activate, id, when); }
        protected void Call(int id, Func<bool> when = null) { AddExecutor(ExecutorType.SpSummon, id, when); }

        /// <summary>Same place in the order as the shared rule, but this deck's own condition.</summary>
        protected void Rule(int id, Func<bool> when) { _rules[id] = when; }
        protected void Never(params int[] ids) { foreach (int id in ids) { _rules[id] = () => false; _neverSet.Add(id); } }
        protected void DontSet(params int[] ids) { foreach (int id in ids) _neverSet.Add(id); }

        /// <summary>Extra value of a card for this deck: kept longer, searched and revived sooner. Negative: thrown away first.</summary>
        protected void Keep(int value, params int[] ids) { foreach (int id in ids) _worth[id] = () => value; }
        protected void Keep(int id, Func<int> value) { _worth[id] = value; }

        protected void Wish(int value, params int[] ids) { foreach (int id in ids) _face[id] = () => value; }
        protected void Wish(int id, Func<int> value) { _face[id] = value; }
        protected void WishSet(int value, params int[] ids) { foreach (int id in ids) _set[id] = () => value; }
        protected void WishSet(int id, Func<int> value) { _set[id] = value; }
        protected const int No = -20000;
        protected void NeverSummon(params int[] ids) { Wish(No, ids); WishSet(No, ids); }

        /// <summary>What to take when a card may be searched or recruited: the first one whose condition holds.</summary>
        protected void Fetch(int id, Func<bool> when) { _fetch.Add(new KeyValuePair<int, Func<bool>>(id, when)); }
        protected void Fetch(params int[] ids) { foreach (int id in ids) Fetch(id, () => !InHand(id)); }

        protected void Flip(int id, Func<bool> when) { _flips[id] = when; }
        protected void EquipFirst(params int[] ids) { for (int i = 0; i < ids.Length; i++) _equip[ids[i]] = 2000 - 300 * i; }
        protected void EquipNever(params int[] ids) { foreach (int id in ids) _equip[id] = No; }
        protected void Fusions(params int[] ids) { _fusions.AddRange(ids); }

        protected new void AddExecutor(ExecutorType type, int cardId, Func<bool> func)
        {
            long key = (long)type << 32 | (uint)cardId;
            if (_planning) _claimed.Add(key);
            else if (_claimed.Contains(key)) return;
            else if (type == ExecutorType.Activate && _rules.ContainsKey(cardId))
            {
                _placed.Add(cardId);
                func = _rules[cardId];
            }
            base.AddExecutor(type, cardId, func);
        }

        protected new void AddExecutor(ExecutorType type, int cardId) { AddExecutor(type, cardId, null); }

        // rules for cards the shared list does not know
        private void PlaceRules()
        {
            foreach (KeyValuePair<int, Func<bool>> rule in _rules)
                if (!_placed.Contains(rule.Key) && !_claimed.Contains((long)ExecutorType.Activate << 32 | (uint)rule.Key))
                    base.AddExecutor(ExecutorType.Activate, rule.Key, rule.Value);
        }

        protected int Worth(ClientCard c)
        {
            Func<int> value;
            return _worth.TryGetValue(c.Id, out value) ? value() : 0;
        }

        protected int SummonWish(ClientCard c, bool set)
        {
            Func<int> value;
            int wish = (set ? _set : _face).TryGetValue(c.Id, out value) ? value() : 0;
            return !set && c.IsCode(C.ExiledForce) ? wish + ExiledWish() : wish;
        }

        // Exiled Force leaves at once and takes one of theirs along
        private int ExiledWish()
        {
            ClientCard t = Up(C.SkillDrain) || !Combos ? null : Enemy.GetMonsters().OrderByDescending(CardValue).FirstOrDefault();
            return t == null || CardValue(t) < 1500 ? 0 : (int)(0.5 * RemovalGain(new List<ClientCard> { t }));
        }

        // ---- short words for the plans ------------------------------------------------------------------------------

        protected bool InHand(int id) { return Bot.HasInHand(id); }
        protected bool InGrave(int id) { return Bot.HasInGraveyard(id); }
        protected bool Up(int id) { return Bot.GetMonsters().Concat(Bot.GetSpells()).Any(c => c.IsFaceup() && !c.IsDisabled() && c.IsCode(id)); }
        protected bool Mine(int id) { return Bot.GetMonsters().Concat(Bot.GetSpells()).Any(c => c.IsCode(id)); }
        protected bool Ready(int id) { return InHand(id) || Mine(id); }
        protected bool AnyUp(params int[] ids) { return ids.Any(Up); }
        protected bool TheirTurn { get { return Duel.Player == 1; } }
        protected bool TheirEnd { get { return Duel.Player == 1 && Duel.Phase == DuelPhase.End; } }
        protected int Foes { get { return Enemy.GetMonsterCount(); } }
        protected int Backs { get { return Enemy.GetSpellCount(); } }
        protected int Mons { get { return Bot.GetMonsterCount(); } }
        protected int Room { get { return 5 - Bot.GetMonsterCount(); } }
        protected ClientCard BestFoe() { return Enemy.GetMonsters().Where(m => m.IsFaceup() && !m.IsShouldNotBeTarget()).OrderByDescending(CardValue).FirstOrDefault(); }
        protected int FoePower() { return Enemy.GetMonsters().Where(m => m.IsFaceup()).Select(m => m.GetDefensePower()).DefaultIfEmpty(0).Max(); }
        protected int MyPower() { return Bot.GetMonsters().Where(m => m.IsAttack()).Select(m => m.Attack).DefaultIfEmpty(0).Max(); }
        protected bool Behind() { return ThreatPower() > MyPower() || Foes > Mons; }
        protected ClientCard Own(int id) { return Bot.GetMonsters().FirstOrDefault(m => m.IsCode(id)); }
        protected ClientCard OwnUp(int id) { return Bot.GetMonsters().FirstOrDefault(m => m.IsFaceup() && m.IsCode(id)); }
        protected ClientCard OwnDown(params int[] ids) { return Bot.GetMonsters().FirstOrDefault(m => m.IsFacedown() && m.IsCode(ids)); }
        protected int GraveCount(Func<ClientCard, bool> what) { return Bot.Graveyard.Count(what); }
        protected ClientCard Attacker() { return Duel.Player == 1 && InBattlePhase() ? Enemy.BattlingMonster : null; }

        protected bool Pick(ClientCard c)
        {
            if (c == null) return false;
            AI.SelectCard(c);
            return true;
        }

        protected bool WinsNow() { return BattleAhead() && PlanBattle(ReadyFighters(null), Enemy.GetMonsters(), true).Damage >= Enemy.LifePoints; }

        // Spells and Traps of mine that a Heavy Storm would take, the ones that carry the plan twice
        protected int Stake()
        {
            return Bot.GetSpells().Where(s => s != Card).Sum(s => s.IsFaceup() && (s.HasType(CardType.Continuous) || s.HasType(CardType.Field) || s.HasType(CardType.Equip)) ? 2 : 1);
        }

        protected bool StormNow()
        {
            if (!Combos) return Backs > Bot.GetSpellCount();
            int gain = Backs - Stake();
            return gain >= 2 || gain >= 1 && Backs >= 1 && BestTurn(Enemy.GetMonsters()) >= 900;
        }

        // ---- facts of single cards the planner needs -----------------------------------------------------------------

        protected static readonly HashSet<int> Recruiters = new HashSet<int>
        {
            C.ShiningAngel, C.GiantRat, C.MysticTomato, C.MotherGrizzly, C.FlyingKamakiri1, C.PyramidTurtle, C.MaskedDragon, C.GiantGerm,
            C.NimbleMomonga, C.HowlingInsect, C.TroopDragon, C.Newdoria, C.PinchHopper, C.Birdface
        };

        protected bool SanctuaryUp() { return Bot.GetSpells().Concat(Enemy.GetSpells()).Any(s => s.IsFaceup() && s.IsCode(C.TheSanctuaryInTheSky)); }
        protected bool UmiUp() { return Bot.GetSpells().Concat(Enemy.GetSpells()).Any(s => s.IsFaceup() && s.IsCode(C.ALegendaryOcean, GoatCardId.Umi)); }

        protected bool HitsDirect(ClientCard c)
        {
            if (c.HasType(CardType.Toon)) return Up(C.ToonWorld) && !Enemy.GetMonsters().Any(m => m.IsFaceup() && m.HasType(CardType.Toon));
            if (c.IsCode(C.AmphibiousBugrothMK3)) return UmiUp();
            if (c.IsCode(C.BlackTyranno)) return Backs == 0 && Foes > 0 && Enemy.GetMonsters().All(m => m.IsDefense());
            return false;
        }

        // attacks a monster has in one Battle Phase
        protected int Attacks(ClientCard c)
        {
            int n = 1;
            if (Mod(c, "double_attack") + Mod(c, "overheat") > 0 || c.EquipCards.Any(e => Mod(e, "twin_blades") > 0) || c.IsCode(C.MatazaTheZapper)) n++;
            if (c.IsCode(C.ArmedSamuraiBenKei)) n += c.EquipCards.Count;
            if (c.IsCode(C.BlackLusterSoldierEnvoyOfTheBeginning) && Foes > 0) n++; // after it destroyed a monster
            return n;
        }

        // points for losing this monster in battle on purpose, on top of "it is not really gone" (ComesBack)
        protected virtual double CrashBonus(ClientCard c)
        {
            if (c.IsCode(C.HyperHammerhead)) return 700;                       // returns what it fought to the hand
            if (c.IsCode(C.GiantGerm)) return 500 * LpWeight(1);
            if (c.IsCode(C.DDAssailant, C.DDWarriorLady)) return 900;          // takes the other one with it
            return 0;
        }

        protected virtual ClientCard EquipTarget()
        {
            if (Combos && !BattleAhead() && Bot.Hand.Count <= 6) return null; // before an attack, not for the opponent's Heavy Storm
            return Bot.GetMonsters().Where(m => m.IsFaceup() && !m.IsCode(C.GearfriedTheIronKnight) && EquipWorth(m) > -5000)
                .OrderByDescending(EquipWorth).FirstOrDefault();
        }

        private int EquipWorth(ClientCard m)
        {
            int extra;
            _equip.TryGetValue(m.Id, out extra);
            return m.Attack + extra + (m.IsAttack() ? 500 : 0) + (Attacks(m) - 1) * 600 + (MayAttack(m, 0) ? 0 : -1500);
        }

        // Fusion Monsters for Metamorphosis and Polymerization
        private IList<ClientCard> PickFusion(IList<ClientCard> cards, int min)
        {
            if (min != 1 || cards.Count < 2 || AI.HaveSelectedCards() || !cards.All(c => c.Location == CardLocation.Extra)) return null;
            ClientCard ter = cards.FirstOrDefault(c => c.IsCode(C.ThousandEyesRestrict));
            if (ter != null) return new List<ClientCard> { ter };
            foreach (int id in _fusions)
            {
                ClientCard c = cards.FirstOrDefault(x => x.IsCode(id));
                if (c != null) return new List<ClientCard> { c };
            }
            return new List<ClientCard> { cards.OrderByDescending(CardValue).First() };
        }

        // searches: from the Deck to the hand or the field, and Warriors, Spells and pieces taken back from the Graveyard
        private IList<ClientCard> PickFetch(IList<ClientCard> cards, int min, int max, long hint)
        {
            if (hint != HintMsg.AddToHand && hint != HintMsg.SpSummon || AI.HaveSelectedCards()) return null;
            if (max < 1 || cards.Count <= min || !cards.All(c => c.Controller == 0 && (c.Location == CardLocation.Deck || c.Location == CardLocation.Grave))) return null;
            List<ClientCard> pick = new List<ClientCard>();
            // Shining Angel and the like call it to the field face-up: a Flip monster would only stand there with 300 ATK
            ClientCard caller = Util.GetLastChainCard();
            bool faceUp = hint == HintMsg.SpSummon && (caller == null || !TextOf(caller).Contains("face-down defense"));
            foreach (KeyValuePair<int, Func<bool>> f in _fetch)
            {
                if (pick.Count >= max) break;
                ClientCard c = cards.FirstOrDefault(x => x.IsCode(f.Key) && !pick.Contains(x));
                if (c == null || !f.Value()) continue;
                if (faceUp && (IsSetFlip(c) || SetPreferredMonsters.Contains(c.Id))) continue;
                pick.Add(c);
            }
            if (pick.Count == 0) return null;
            foreach (ClientCard c in cards.OrderByDescending(CardValue))
                if (pick.Count < max && !pick.Contains(c)) pick.Add(c);
            return pick;
        }

        private bool SetsSpell(ClientCard c)
        {
            if (_neverSet.Contains(c.Id) || Combos && KeptToPay(c)) return false;
            if (c.IsTrap() && Combos && (AnyUp(C.Jinzo) || Up(C.RoyalDecree) && !c.IsCode(C.RoyalDecree))) return false;
            // a second copy of a card that only works once
            return !c.HasType(CardType.Continuous) || !Bot.GetSpells().Any(s => s.IsCode(c.Id));
        }

        private int SetCap() { return Mode == BotMode.Easy ? Math.Min(2, SetLimit) : Mode == BotMode.Normal ? Math.Max(3, SetLimit - 1) : SetLimit; }

        // "to you" that is not the start of "to your opponent"
        private static bool HurtsMeToo(string text)
        {
            for (int i = text.IndexOf("to you", StringComparison.Ordinal); i >= 0; i = text.IndexOf("to you", i + 6, StringComparison.Ordinal))
                if (i + 6 >= text.Length || text[i + 6] != 'r') return true;
            return text.Contains("both players");
        }
    }
}
