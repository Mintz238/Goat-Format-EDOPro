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
    // Play for every card WITHOUT its own executor: the Goat card pool has ~1800 cards, the executor lists
    // about 190. These rules look only at what any card tells: its type, its EDOPro category bits (datas.category),
    // its text, and the situation (who attacks, what was just summoned or activated). The engine only offers an
    // activation that is legal, so the job here is "is it worth it now?" and "which cards does it use?".
    // Journey variants need nothing special: they keep their original code (ClientCard.SetId), so a modified
    // card without an executor is handled here, and one with an executor by that executor.
    public abstract partial class GoatBaseExecutor
    {
        // datas.category = 1 << (string id - 1100) in strings.conf
        private const uint CatDestroyMonster = 0x1, CatDestroySpell = 0x2, CatDestroyDeck = 0x4, CatDestroyHand = 0x8,
            CatSendGrave = 0x10, CatSendHand = 0x20, CatSendDeck = 0x40, CatBanish = 0x80, CatDraw = 0x100, CatSearch = 0x200,
            CatChangeStat = 0x400, CatLevel = 0x800, CatPosition = 0x1000, CatPiercing = 0x2000, CatDirect = 0x4000,
            CatMultiAttack = 0x8000, CatNegateActivation = 0x10000, CatNegateEffect = 0x20000, CatDamage = 0x40000,
            CatRecover = 0x80000, CatSpSummon = 0x100000, CatControl = 0x40000000;

        private const uint CatNegate = CatNegateActivation | CatNegateEffect;
        private const uint CatRemoval = CatDestroyMonster | CatDestroySpell | CatBanish | CatControl;
        private const uint CatGain = CatDraw | CatSearch | CatRecover | CatSpSummon | CatSendHand;

        private readonly Dictionary<ClientCard, int> _genericUses = new Dictionary<ClientCard, int>();
        private int _genericTurn = -1;

        // ---- what a card tells ------------------------------------------------------------------------------

        // the variant keeps the original code, so the original's database row has the category
        private static NamedCard DataOf(ClientCard card)
        {
            if (card == null) return null;
            return NamedCard.Get(card.Id) ?? card.Data;
        }

        protected static uint CategoryOf(ClientCard card)
        {
            NamedCard data = DataOf(card);
            return data == null ? 0u : data.Category;
        }

        protected static string TextOf(ClientCard card)
        {
            NamedCard data = DataOf(card);
            return data == null || data.Description == null ? "" : data.Description.ToLowerInvariant();
        }

        protected bool HasOwnExecutor(ClientCard card)
            => Executors.Any(e => e.Type == ExecutorType.Activate && e.CardId == card.Id);

        // "Pay 1000 Life Points" -> 1000, "Pay half your Life Points" -> half of the LP, otherwise 0
        protected int LpCost(string text)
        {
            int at = text.IndexOf("pay ", StringComparison.Ordinal);
            if (at < 0) return 0;
            string rest = text.Substring(at + 4);
            if (rest.StartsWith("half", StringComparison.Ordinal)) return Bot.LifePoints / 2;
            int n = 0, i = 0;
            while (i < rest.Length && char.IsDigit(rest[i])) { n = n * 10 + (rest[i] - '0'); i++; }
            return i > 0 && rest.Substring(i).TrimStart().StartsWith("life", StringComparison.Ordinal) ? n : 0;
        }

        // how much a card is worth to its owner (to choose what to throw away and what to take)
        protected int CardValue(ClientCard c)
        {
            if (c.IsFacedown() && c.Controller == 1)
                return c.Location == CardLocation.MonsterZone ? 1500 : 1800;
            if (c.IsMonster())
            {
                int v = Math.Max(c.Attack, c.Defense / 2);
                if (v > GoodAttack) v = GoodAttack + (v - GoodAttack) / 2;
                v += ModWorth(c);
                if (c.Attack < 0) v = 0;
                if (c.Controller == 0) v += Worth(c);
                if (c.HasType(CardType.Effect)) v += 150;
                if (c.Level >= 7) v += 300;
                if (c.HasType(CardType.Fusion) || c.HasType(CardType.Ritual)) v += 300;
                return v;
            }
            uint cat = CategoryOf(c);
            int s = 1200 + ModWorth(c) + (c.Controller == 0 ? Worth(c) : 0);
            if ((cat & (CatDraw | CatSearch | CatDestroyMonster | CatDestroySpell | CatNegate | CatControl | CatSpSummon)) != 0) s += 800;
            if (c.HasType(CardType.Continuous) || c.HasType(CardType.Field)) s += 100;
            return s;
        }

        // ---- activation decisions ---------------------------------------------------------------------------

        protected int GenericUses(ClientCard card)
        {
            if (_genericTurn != Duel.Turn)
            {
                _genericUses.Clear();
                _genericTurn = Duel.Turn;
            }
            int n;
            return _genericUses.TryGetValue(card, out n) ? n : 0;
        }

        protected void GenericUsed(ClientCard card) => _genericUses[card] = GenericUses(card) + 1;

        protected bool EnemyHasTargetFor(uint cat)
        {
            bool required = false, ok = false;
            if ((cat & (CatDestroyMonster | CatControl)) != 0)
            {
                required = true;
                ok |= Enemy.GetMonsterCount() > 0;
            }
            if ((cat & CatDestroySpell) != 0)
            {
                required = true;
                ok |= Enemy.GetSpellCount() > 0;
            }
            if ((cat & CatBanish) != 0)
            {
                required = true;
                ok |= Enemy.GetMonsterCount() > 0 || Enemy.GetSpellCount() > 0 || Enemy.Graveyard.Count > 0;
            }
            return !required || ok;
        }

        // would the effect do more good than harm to me, in this position?
        protected bool GenericBeneficial(ClientCard c)
        {
            uint cat = CategoryOf(c);
            string text = TextOf(c);
            int pay = LpCost(text);
            if (pay > 0 && Bot.LifePoints - pay < 1500) return false;
            if (!EnemyHasTargetFor(cat)) return false;
            // a sweep that hits my own board harder than theirs
            bool sweeps = text.Contains("all monsters on the field") || text.Contains("destroy all monsters")
                || text.Contains("all face-up monsters on the field");
            if (sweeps && (Bot.GetMonsterCount() >= Enemy.GetMonsterCount() || Enemy.GetMonsterCount() == 0)) return false;
            if (text.Contains("destroy all spell and trap cards") && Bot.GetSpellCount() >= Enemy.GetSpellCount()) return false;
            // a cost that needs another card in hand
            if (text.Contains("discard 1 card") && Bot.Hand.Count <= 1) return false;
            // burn that would finish me first
            if ((cat & CatDamage) != 0 && text.Contains("inflict") && HurtsMeToo(text) && Bot.LifePoints <= 1200) return false;
            return true;
        }

        protected bool GenericActivate(bool earlyOnly)
        {
            if (Card == null || Card.Controller != 0 || HasOwnExecutor(Card)) return false;
            uint cat = CategoryOf(Card);
            bool early = (cat & CatGain) != 0;
            if (earlyOnly && !early) return false;
            if (Duel.Phase == DuelPhase.Damage || Duel.Phase == DuelPhase.DamageCal) return false;

            bool reactive = Card.IsTrap() || Card.HasType(CardType.QuickPlay) || Card.Location == CardLocation.Hand && Card.IsMonster()
                || Card.IsMonster() && Context == SelectContext.Chain && Duel.CurrentChain.Count > 0;
            if (IsBurnSpell(Card))
                return GenericUses(Card) < 1 && GenericBeneficial(Card) && BurnSpellNow();
            if (Context == SelectContext.Idle)
            {
                if (Card.IsTrap() && Card.IsFacedown() && Card.Location == CardLocation.SpellZone && !GenericTrapFreeTiming(cat)) return false;
                if (GenericUses(Card) >= 1) return false;
                if (!GenericBeneficial(Card)) return false;
                if (!GenericPickTargets(Card, cat)) return false;
                GenericUsed(Card);
                return true;
            }
            if (Context == SelectContext.Battle)
                return false;

            // Chain / EffectYn
            if (GenericUses(Card) >= 3) return false;
            bool go;
            if (reactive && (Card.IsTrap() || Card.HasType(CardType.QuickPlay) || Card.Location == CardLocation.Hand))
                go = GenericBeneficial(Card) && GenericReactive(Card, cat);
            else
                go = GenericBeneficial(Card) && GenericPickTargets(Card, cat); // an optional trigger of one of my monsters
            if (go) GenericUsed(Card);
            return go;
        }

        protected bool GenericTrapFreeTiming(uint cat)
            => (cat & (CatGain | CatDamage)) != 0 && (cat & CatNegate) == 0;

        // the card the effect should land on, when the engine asks for one
        protected bool GenericPickTargets(ClientCard c, uint cat)
        {
            if (c.HasType(CardType.Equip) && c.IsSpell())
            {
                ClientCard best = EquipTarget();
                if (best == null) return false;
                AI.SelectCard(best);
                return true;
            }
            if (c.HasType(CardType.Field))
                return !Bot.HasInSpellZone(c.Id);
            return true;
        }

        protected bool GenericThreatened(out ClientCard attacker)
        {
            attacker = Enemy.BattlingMonster;
            if (Duel.Player != 1 || attacker == null || !InBattlePhase()) return false;
            if (SmartAt("trap")) return WorthStopping(attacker);
            ClientCard best = Util.GetBestBotMonster(true);
            return Bot.GetMonsterCount() == 0 || attacker.Attack >= 1500 || best != null && attacker.Attack > best.Attack
                || attacker.Attack >= Bot.LifePoints / 2;
        }

        protected bool GenericOpponentSummoned()
        {
            if (Duel.Player != 1 || Duel.LastSummonPlayer != 1) return false;
            ClientCard summoned = Duel.SummoningCards.FirstOrDefault() ?? Duel.LastSummonedCards.FirstOrDefault();
            if (summoned == null) return false;
            ClientCard best = Util.GetBestBotMonster(true);
            return summoned.Attack >= 1700 || best != null && summoned.Attack > best.Attack || Bot.GetMonsterCount() == 0 && summoned.Attack >= 1000;
        }

        // a trap or quick-play spell (or a discard-from-hand monster) answering what just happened
        protected bool GenericReactive(ClientCard c, uint cat)
        {
            string text = TextOf(c);
            bool oppChain = Duel.LastChainPlayer == 1 && Duel.CurrentChain.Count > 0;
            ClientCard attacker;
            bool threatened = GenericThreatened(out attacker);
            bool summoned = GenericOpponentSummoned();
            bool oppEnd = Duel.Player == 1 && Duel.Phase == DuelPhase.End;

            if (c.IsMonster()) // e.g. a monster that is discarded for a defensive effect
                return threatened && (Bot.GetMonsterCount() == 0 || Bot.LifePoints <= attacker.Attack * 2);

            if ((cat & CatNegate) != 0 || text.Contains("negate the activation") || text.Contains("negate the effect"))
                return oppChain;
            if ((cat & CatDestroySpell) != 0 && (cat & (CatDestroyMonster | CatBanish)) == 0)
                return oppChain && Util.GetLastChainCard() != null && (Util.GetLastChainCard().IsSpell() || Util.GetLastChainCard().IsTrap())
                    || oppEnd && Enemy.GetSpells().Any(s => s.IsFaceup());
            if ((cat & (CatDestroyMonster | CatBanish | CatControl | CatPosition | CatChangeStat | CatSendHand | CatSendDeck)) != 0)
                return threatened || summoned || oppEnd && Enemy.GetMonsters().Any(m => m.IsFaceup() && m.Attack >= 1700);
            if ((cat & (CatDraw | CatSearch | CatRecover | CatSpSummon | CatDamage)) != 0)
                return oppEnd || Duel.Player == 0 && Duel.Phase == DuelPhase.Main2;
            // unknown: only when something threatening happens
            return threatened || summoned || oppChain && Util.GetLastChainCard() != null
                && (Util.GetLastChainCard().IsSpell() || Util.GetLastChainCard().IsTrap());
        }

        protected bool GenericSpSummon()
        {
            if (Card == null || Card.Controller != 0 || HasOwnExecutor(Card) && Executors.Any(e => e.Type == ExecutorType.SpSummon && e.CardId == Card.Id)) return false;
            if (Bot.GetMonsterCount() >= 5) return false;
            ClientCard best = Util.GetBestBotMonster(true);
            // the procedure of such a monster usually costs something: only for a body that is worth it
            return Card.Attack >= 2000 || Card.Attack >= 1500 && (best == null || Card.Attack > best.Attack)
                || Bot.GetMonsterCount() == 0 && Card.Attack >= 1000;
        }

        protected bool GenericFlipReposition()
        {
            if (SmartAt("repos") || Card == null || !Card.IsFacedown() || !Card.HasType(CardType.Flip) || SetPreferredMonsters.Contains(Card.Id)) return false;
            return Enemy.GetMonsterCount() > 0 || (CategoryOf(Card) & CatGain) != 0 || Duel.Phase == DuelPhase.Main2;
        }

        // ---- choosing cards when nobody did ----------------------------------------------------------------

        public override IList<ClientCard> OnSelectCardFallback(IList<ClientCard> cards, int min, int max, long hint, bool cancelable)
        {
            if (cards.Count == 0 || max <= 0) return null;
            List<ClientCard> mine = cards.Where(c => c.Controller == 0).ToList();
            List<ClientCard> theirs = cards.Where(c => c.Controller == 1).ToList();
            bool againstThem = hint == HintMsg.Destroy || hint == HintMsg.Remove || hint == HintMsg.Control
                || hint == HintMsg.Disable || hint == HintMsg.Negate || hint == HintMsg.ReturnToHand || hint == HintMsg.ToDeck;
            bool aCost = hint == HintMsg.Discard || hint == HintMsg.Release || hint == HintMsg.Tribute || hint == HintMsg.RemoveXyz
                || hint == HintMsg.DeattachFrom;
            bool aGain = hint == HintMsg.AddToHand || hint == HintMsg.SpSummon || hint == HintMsg.Summon || hint == HintMsg.Set
                || hint == HintMsg.ToField || hint == HintMsg.Equip;

            List<ClientCard> pick = null;
            int count = Math.Max(min, 1);
            if (againstThem)
            {
                if (theirs.Count > 0)
                {
                    pick = theirs.OrderByDescending(CardValue).ToList();
                    count = Math.Max(min, Math.Min(max, pick.Count));
                }
                else if (mine.Count > 0 && min > 0)
                {
                    pick = mine.OrderBy(CardValue).ToList(); // forced to hit my own: the cheapest
                    count = min;
                }
            }
            else if (aCost)
            {
                if (mine.Count > 0)
                {
                    pick = mine.OrderBy(c => SacrificeCost(c, false)).ToList();
                    count = min;
                }
            }
            else if (hint == HintMsg.ToGrave)
            {
                if (theirs.Count > 0 && mine.Count == 0)
                {
                    pick = theirs.OrderByDescending(CardValue).ToList();
                    count = Math.Max(min, Math.Min(max, pick.Count));
                }
                else if (mine.Count > 0)
                {
                    pick = mine.OrderBy(CardValue).ToList();
                    count = min;
                }
            }
            else if (aGain)
            {
                List<ClientCard> from = mine.Count > 0 ? mine : theirs;
                if (hint == HintMsg.Equip)
                    pick = from.Where(c => c.Location == CardLocation.MonsterZone).OrderByDescending(c => c.Attack).ToList();
                else if (hint == HintMsg.SpSummon || hint == HintMsg.Summon)
                    pick = cards.OrderByDescending(CardValue).ToList();
                else
                    pick = from.OrderByDescending(CardValue).ToList();
                count = Math.Max(min, Math.Min(max, pick.Count));
            }
            if (pick == null || pick.Count == 0) return null;
            if (count > pick.Count) count = pick.Count;
            if (count < min) return null;
            return pick.Take(count).ToList();
        }

        // ---- registration (called from the constructor, lowest priority) ----------------------------------

        // draw/search/revive effects go before the Normal Summon, the rest after it
        protected void AddEarlyGenericExecutors()
        {
            AddExecutor(ExecutorType.Activate, () => GenericActivate(true));
        }

        protected void AddLateGenericExecutors()
        {
            PlaceRules();
            AddExecutor(ExecutorType.Activate, () => GenericActivate(false));
            AddExecutor(ExecutorType.SpSummon, GenericSpSummon);
            AddExecutor(ExecutorType.Repos, GenericFlipReposition);
            AddExecutor(ExecutorType.Activate, PlayForMods);
            AddExecutor(ExecutorType.GoToBattlePhase, DefensiveAttackersReady);
        }
    }
}
