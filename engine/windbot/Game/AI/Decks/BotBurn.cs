using System;
using System.Collections.Generic;
using System.Linq;
using WindBot.Game;
using YGOSharp.OCGWrapper.Enums;

namespace WindBot.Game.AI.Decks
{
    // Damage by effects, the way people play it: collect burn cards while the sigils make the second and third damage of a
    // turn stronger, spend them together, wait for a full board with Just Desserts and Secret Barrel, and count whether
    // everything in the hand and on the field is lethal.
    public abstract partial class GoatBaseExecutor
    {
        private int _burnTurn = -1, _burnHits;
        private readonly Dictionary<ClientCard, int> _cannonSince = new Dictionary<ClientCard, int>();

        private int HitsThisTurn() { return _burnTurn == Duel.Turn ? _burnHits : 0; }

        /// <summary>Called for every card this bot activates.</summary>
        private void NoteBurn(ClientCard card)
        {
            if (card == null) return;
            if (card.IsCode(GoatCardId.WaveMotionCannon) && !_cannonSince.ContainsKey(card)) _cannonSince[card] = Duel.Turn;
            if (BurnOf(card) <= 0) return;
            _burnHits = HitsThisTurn() + 1 + DarkRooms();
            _burnTurn = Duel.Turn;
        }

        private int DarkRooms() { return Bot.GetSpells().Count(s => s.IsFaceup() && s.IsCode(GoatCardId.DarkRoomOfNightmare)); }

        // "inflict 1000 points of damage to your opponent" -> 1000 (by hand: the phone's trimmed runtime has no Regex)
        private static int Inflicts(string text)
        {
            int at = text.IndexOf("inflict ", StringComparison.Ordinal);
            if (at < 0) return 0;
            int i = at + 8, n = 0;
            while (i < text.Length && char.IsDigit(text[i])) n = n * 10 + (text[i++] - '0');
            int end = text.IndexOf('.', i);
            string rest = end < 0 ? text.Substring(i) : text.Substring(i, end - i);
            return rest.Contains("damage") && rest.Contains("opponent") ? n : 0;
        }

        // the damage one activation deals before any sigil
        private int BurnOf(ClientCard c)
        {
            int own = 0;
            if (c.IsCode(GoatCardId.JustDesserts)) own = 500 * Enemy.GetMonsterCount();
            else if (c.IsCode(GoatCardId.SecretBarrel)) own = 200 * (Enemy.Hand.Count + Enemy.GetMonsterCount() + Enemy.GetSpellCount());
            else if (c.IsCode(GoatCardId.WaveMotionCannon))
            {
                int since;
                own = _cannonSince.TryGetValue(c, out since) ? 1000 * ((Duel.Turn - since) / 2) : 0;
            }
            else if (c.IsSpell() && !c.HasType(CardType.Continuous))
            {
                own = Inflicts(TextOf(c));
            }
            own += own * Mod(c, "fx_burn") / 100;
            if (c.IsMonster()) return own;
            return own + Mod(c, "scorch") + Mod(c, "siphon") + Mod(c, "ember") + Mod(c, "dice_burn") * 7 / 2
                + Mod(c, "host_burn") * Enemy.GetMonsterCount() + Mod(c, "hand_burn") * Enemy.Hand.Count;
        }

        // what a list of burn cards deals one after the other from now on, with the sigils that add up within a turn
        private double BurnTogether(IEnumerable<ClientCard> cards)
        {
            int rooms = DarkRooms(), k = HitsThisTurn();
            double sum = 0, field = 1 + (Sigil(0, "F01") + Sigil(1, "F01")) / 100.0;
            foreach (int v in cards.Select(BurnOf).Where(v => v > 0).OrderBy(v => v))
            {
                for (int i = 0; i <= rooms; i++)
                {
                    k++;
                    sum += (i == 0 ? v : 300) * (1 + Sigil(0, "B82") * k / 100.0) * (1 + Sigil(0, "B141") * k / 100.0) * field;
                }
            }
            return sum;
        }

        private bool BurnStacks() { return Sigil(0, "B82") > 0 || Sigil(0, "B141") > 0 || Sigil(0, "B84") > 0; }

        private List<ClientCard> BurnReady(bool withTraps)
        {
            return Bot.Hand.Where(c => c.IsSpell() && BurnOf(c) > 0)
                .Concat(withTraps ? Bot.GetSpells().Where(c => BurnOf(c) > 0) : new List<ClientCard>()).ToList();
        }

        private bool InDanger()
        {
            return Enemy.GetMonsters().Where(m => m.IsFaceup()).Sum(m => Math.Max(0, m.Attack)) >= Bot.LifePoints * 0.8;
        }

        private bool IsBurnSpell(ClientCard c) { return c.IsSpell() && !c.HasType(CardType.Continuous) && BurnOf(c) > 0 && (CategoryOf(c) & CatDamage) != 0; }

        private bool BurnSpellNow()
        {
            if (Duel.Player != 0) return false;
            if (!Combos || !BurnStacks() || HitsThisTurn() > 0 || InDanger()) return true;
            List<ClientCard> all = BurnReady(true);
            return BurnTogether(all) >= Enemy.LifePoints || all.Count >= 3 || Bot.Hand.Count >= 6
                || Sigil(0, "B84") > 0 && BurnTogether(BurnReady(false)) >= Sigil(0, "B84");
        }

        private bool BurnTrap()
        {
            int v = BurnOf(Card);
            if (v <= 0) return false;
            if (!Combos) return v >= 800;
            if (BurnTogether(new[] { Card }) >= Enemy.LifePoints || Duel.Player == 0 && BurnTogether(BurnReady(true)) >= Enemy.LifePoints) return true;
            if (Util.IsChainTarget(Card)) return true;
            if (Duel.LastChainPlayer == 1 && Util.GetLastChainCard() != null && (CategoryOf(Util.GetLastChainCard()) & CatDestroySpell) != 0) return true;
            if (InDanger() && v >= 500) return true;
            if (HitsThisTurn() >= 2 && v >= 800) return true;
            return v >= (Duel.Player == 1 && Duel.Phase == DuelPhase.End ? 1000 : 1500);
        }

        private bool CannonNow()
        {
            if (Util.IsChainTarget(Card) && BurnOf(Card) > 0) return true;
            return BurnTogether(new[] { Card }) >= Enemy.LifePoints || Duel.Player == 0 && BurnTogether(BurnReady(true)) >= Enemy.LifePoints
                || BurnOf(Card) >= 1000 && InDanger() && Bot.GetMonsterCount() == 0;
        }
    }
}
