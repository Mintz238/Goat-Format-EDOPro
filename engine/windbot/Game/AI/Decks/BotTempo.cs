using System;
using System.Collections.Generic;
using System.Linq;
using YGOSharp.OCGWrapper.Enums;
using WindBot;
using WindBot.Game;
using WindBot.Game.AI;

namespace WindBot.Game.AI.Decks
{
    // Decks that are half removal: one card of mine for one of theirs. The shared rules wait for a target that is worth
    // a card; a hand full of removal waits too long and loses to a Sangan that attacks every turn. Here the price
    // falls with every spare removal card and when nothing stands in front of my Life Points.
    public abstract partial class GoatBaseExecutor
    {
        private static readonly int[] OneForOne =
        {
            C.Fissure, C.SmashingGround, C.TrapHole, C.BottomlessTrapHole, C.SakuretsuArmor, C.CompulsoryEvacuationDevice
        };

        // removal cards besides the one that is being asked about
        protected int Spare() { return Math.Min(3, Bot.Hand.Concat(Bot.GetSpells()).Count(c => c != Card && c.IsCode(OneForOne))); }

        protected bool Open() { return Mons == 0 && Foes > 0; }

        /// <summary>Fissure and Smashing Ground at once, for a deck that holds many of them.</summary>
        protected void PlayRemoval()
        {
            Rule(C.Fissure, () => WorthACard(Enemy.GetMonsters().Where(m => m.IsFaceup()).OrderBy(m => m.Attack).FirstOrDefault()));
            Rule(C.SmashingGround, () => WorthACard(HighestDefense()));
        }

        // what Smashing Ground takes
        protected ClientCard HighestDefense() { return Enemy.GetMonsters().Where(m => m.IsFaceup()).OrderByDescending(m => m.Defense).FirstOrDefault(); }

        protected bool WorthACard(ClientCard target)
        {
            if (target == null) return false;
            double price = Pressed() ? 900 : 1500;
            if (Open()) price -= 300;
            price -= 250 * Spare();
            return RemovalGain(new List<ClientCard> { target }) + Math.Max(0, ModWorth(Card)) >= Math.Max(500, price);
        }

        // the monster that was just Summoned, not any monster that is there
        protected bool HoleNow()
        {
            ClientCard s = Duel.SummoningCards.FirstOrDefault() ?? Duel.LastSummonedCards.LastOrDefault();
            if (s == null || s.Controller != 1) return Enemy.GetMonsters().Any(m => m.Attack >= 1500);
            if (IgnoresMyTraps(s) || Duel.CurrentChain.Any(c => c.Controller == 0 && c.IsTrap())) return false;
            return s.Attack >= 1500 || CardValue(s) + 150 * Spare() + (Open() ? 200 : 0) >= 1500;
        }

        private static readonly int[] PaidByDiscard = { C.MagicJammer, C.DivineWrath };

        // Magic Jammer and Divine Wrath cost a card from the hand: with an empty hand they say nothing. The cheapest
        // card stays there instead of being Set.
        private bool KeptToPay(ClientCard c)
        {
            if (c.IsCode(PaidByDiscard)) return false;
            List<ClientCard> hand = Bot.Hand.Where(h => !h.IsCode(PaidByDiscard)).ToList();
            if (!Bot.Hand.Concat(Bot.GetSpells()).Any(h => h.IsCode(PaidByDiscard)) || hand.Count == 0) return false;
            return hand.OrderBy(PayPrice).First() == c;
        }

        private int PayPrice(ClientCard c)
        {
            if (c.IsCode(C.TrapDustshoot)) return Enemy.Hand.Count >= 4 ? 2500 : 500;
            if (c.IsCode(C.DustTornado)) return Backs > 0 ? 2000 : 1100;
            if (c.IsCode(C.BlockAttack)) return 900;
            return SacrificeCost(c, false);
        }

        // Block Attack only opens the way for my own attack: the opponent simply turns the monster back next turn
        protected bool BlockNow()
        {
            if (!BattleAhead()) return false;
            List<ClientCard> foes = Enemy.GetMonsters();
            double before = BestTurn(foes), best = 600;
            ClientCard pick = null;
            foreach (ClientCard f in foes.Where(m => m.IsFaceup() && m.IsAttack() && !SpellProof(m)))
            {
                List<ClientCard> after = foes.Where(m => m != f).ToList();
                after.Add(f.Posed(CardPosition.FaceUpDefence, f.Attack, f.Defense));
                double gain = BestTurn(after) - before;
                if (gain >= best) { best = gain; pick = f; }
            }
            return Pick(pick);
        }

        // ---- monsters that turn themselves face-down to be flipped again ---------------------------------------------

        protected void PlayTurners()
        {
            Rule(C.DesLacooda, () => Context != SelectContext.Idle || DownAgain());
            Rule(C.SwarmOfScarabs, () => Context == SelectContext.Idle ? DownAgain() : ScarabsEffect());
            Rule(C.SwarmOfLocusts, () => Context == SelectContext.Idle ? DownAgain() : LocustsEffect());
            Rule(C.GuardianSphinx, () => Context != SelectContext.Idle ? Foes > 0 : DownAgain());
            Flip(C.DesLacooda, CardsToDraw);
            Flip(C.SwarmOfScarabs, () => Foes > 0 || FreeWay());
            Flip(C.SwarmOfLocusts, () => Backs > 0 || FreeWay());
        }

        // a card every turn also empties the Deck: near its end only while the opponent's runs out first
        private bool CardsToDraw() { return Bot.Deck.Count >= 12 || Bot.Deck.Count > Enemy.Deck.Count + 1; }

        // Always down again before the turn ends, even when its effect just took the last target: face-up it does
        // nothing next turn. But first it attacks when that brings something.
        private bool DownAgain()
        {
            if (Duel.Phase != DuelPhase.Main1 || !BattleAhead() || !Card.IsAttack() || !MayAttack(Card, 0)) return true;
            List<ClientCard> foes = Enemy.GetMonsters();
            double more = PlanBattle(ReadyFighters(null), foes, false).Value - PlanBattle(ReadyFighters(new[] { Card }), foes, false).Value;
            return more < (Backs <= 1 ? 100 : 400);
        }

        // nobody is there: a small monster that turns itself down again may as well attack
        private bool FreeWay() { return Foes == 0 && BattleAhead() && Backs <= 1; }
    }
}
