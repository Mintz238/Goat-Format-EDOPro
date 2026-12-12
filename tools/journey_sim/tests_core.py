"""One or more duels per core of the special enemies (C01..C06): does it do what its text says?

  python tools/journey_sim/tests_core.py [core id ...]

Player 0 owns the core and moves first.
"""
import sys

from journey_sim import Case, run_cases, report, HAND, MZONE, SZONE, GRAVE, DECK, ATTACK, DEFENSE, SET
from tests_mods import e, field, hand, grave, N, SAVE, DELTA, NEXT_TURN
from tests_mods import OX, SKULL, MOKEY, GEMINI, LP0, LP1

TIME_WIZARD, BARREL, GRACEFUL, SKULL_DICE, SAND_GAMBLER = 71625222, 81480460, 74137509, 126218, 50593156
EXODIA = (33396948, 7902349, 70903634, 44519536, 8124921)
WABOKU, RECKLESS = 12607053, 37576645
SPIRIT_REAPER = 23205979

CASES = []


def case(env, v, lua, cards=(), **kw):
    CASES.append(Case(env, lua, cards=cards, rules0=[(env, v)], **kw))


def pieces_in_hand(p):
    return "+".join("T.n(%d,LOCATION_HAND,%d)" % (p, c) for c in EXODIA)


# C01: coins and dice. The simulator's own rolls come out 6 / heads, so the checks use cards
# whose best result is something else.
def toss_for(p, code, toss):
    """Lua: a toss made by player p for card `code`; the result goes to global R."""
    return ("T.run(function() local tc=Duel.CreateToken(%d,%d) local e=Effect.CreateEffect(tc) "
            "e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_CUSTOM+%d) "
            "e:SetOperation(function() R=%s end) Duel.RegisterEffect(e,%d) "
            "Duel.RaiseEvent(tc,EVENT_CUSTOM+%d,e,0,%d,%d,0) end)\n") % (p, code, code, toss, p, code, p, p)


ZORC, DESROOK, TERRORKING = 97642679, 72192100, 35975813
case("C01", 1, toss_for(0, ZORC, "Duel.TossDice(0,1)") + e("Zorc rolls 1", "R", 1))
case("C01", 1, toss_for(0, DESROOK, "Duel.TossDice(0,1)") + e("Desrook rolls 3", "R", 3))
case("C01", 1, toss_for(0, TERRORKING, "Duel.TossDice(0,1)") + e("Terrorking rolls 5", "R", 5))
case("C01", 1, toss_for(0, GRACEFUL, "Duel.TossDice(0,1)") + e("Graceful Dice rolls 6", "R", 6))
# a coin follows the call (tails here), and coins without a call land on heads
case("C01", 1, toss_for(0, TIME_WIZARD, "(function() JourneyEnv.called[0]=COIN_TAILS return Duel.TossCoin(0,1) end)()")
     + e("follows a tails call", "R", 0))
for seed in (1, 2, 3):
    case("C01", 1, toss_for(0, TIME_WIZARD, "Duel.CallCoin(0) and 1 or 0") + e("a called coin is always right", "R", 1), seed=seed)
case("C01", 1, toss_for(0, BARREL, "Duel.CountHeads(Duel.TossCoin(0,3))") + e("3 heads", "R", 3))
# Keith's other dice cards: Dice Jar (both players roll), Needle Wall, Blind Destruction
DICE_JAR, NEEDLE_WALL, BLIND_DESTRUCTION = 3549275, 38299233, 32015116
case("C01", 1, toss_for(0, DICE_JAR, "(function() local a,b=Duel.TossDice(0,1,1) return a*10+b end)()")
     + e("Dice Jar: owner 6, foe 1", "R", 61))
case("C01", 1, toss_for(0, NEEDLE_WALL, "(Duel.TossDice(0,1)==T.find(1,LOCATION_MZONE,%d):GetSequence()+1) and 1 or 0" % GEMINI)
     + e("Needle Wall: zone of the strongest foe", "R", 1),
     [field(1, OX), field(1, GEMINI)])
case("C01", 1, toss_for(0, BLIND_DESTRUCTION, "Duel.TossDice(0,1)") + e("Blind Destruction: Level of the foe", "R", 4),
     [field(0, SKULL), field(1, GEMINI)])
# the player's tosses are left alone
CASES.append(Case("C01", toss_for(1, ZORC, "Duel.TossDice(1,1)") + e("foe not helped", "R~=1", "true"),
                  rules0=[("C01", 1)]))
# real cards, start to end
case("C01", 1, "T.use(%d)\n" % TIME_WIZARD + e("Time Wizard: foes destroyed", N(1, "MZONE"), 0),
     [field(0, TIME_WIZARD), field(1, OX), field(1, GEMINI)])
case("C01", 1, "T.use(%d)\n" % BARREL + e("Barrel Dragon: target destroyed", N(1, "MZONE"), 0),
     [field(0, BARREL), field(1, GEMINI)])

# C02: every v-th Draw Phase the deepest piece of Exodia goes to the top of the Deck.
# Two pieces are put at the bottom, the second one under the first: that one is the deepest.
# No opening hand here; player 0 draws on turn 1 (before BURY runs): NEXT_TURN = 2 draws, NEXT_TURN * 2 = 3.
HEAD, ARM = EXODIA[0], EXODIA[1]
BURY = "T.run(function() for _,code in ipairs({%d,%d}) do Duel.SendtoDeck(Duel.CreateToken(0,code),0,SEQ_DECKBOTTOM,REASON_RULE) end end)\n" % (HEAD, ARM)
case("C02", 3, BURY + NEXT_TURN + e("no piece after 2 draws", pieces_in_hand(0), 0), decks=[[MOKEY] * 20, [MOKEY] * 20])
case("C02", 3, BURY + NEXT_TURN * 2 + e("the deepest piece on the 3rd draw", "T.n(0,LOCATION_HAND,%d)" % ARM, 1)
     + e("only that piece", "T.n(0,LOCATION_HAND,%d)" % HEAD, 0), decks=[[MOKEY] * 20, [MOKEY] * 20])
case("C02", 1, BURY + NEXT_TURN * 2 + e("a piece on each draw after the bury", pieces_in_hand(0), 2), decks=[[MOKEY] * 20, [MOKEY] * 20])
case("C02", 3, e("cannot summon a piece", "T.find(0,LOCATION_HAND,%d):IsSummonable(true,nil) and 1 or 0" % EXODIA[1], 0)
     + e("cannot set a piece", "T.find(0,LOCATION_HAND,%d):IsMSetable(true,nil) and 1 or 0" % EXODIA[1], 0),
     [hand(0, EXODIA[1])])

# C03: Level 5-7 in hand are Level 4 and need no Tribute
case("C03", 7, e("level 4 in hand", "T.find(0,LOCATION_HAND,%d):GetLevel()" % SKULL, 4)
     + "T.summon(%d)\n" % SKULL + e("summoned alone", N(0, "MZONE"), 1)
     + e("level 6 on the field", "T.mon(0,%d):GetLevel()" % SKULL, 6), [hand(0, SKULL)])

# C04: Traps on the turn they are Set, and a draw per Trap
case("C04", 1, "T.sset(%d)\n" % WABOKU + SAVE + "T.use(%d)\n" % WABOKU + e("activated", N(0, "GRAVE"), 1)
     + e("drew one", DELTA, 1), [hand(0, WABOKU)])

# C05: two cards per Draw Phase
case("C05", 2, SAVE + NEXT_TURN + e("drew two", DELTA, 2))

# C06: the first monster destroyed each turn comes back
case("C06", 1, "T.run(function() Duel.Destroy(T.mon(0,%d),REASON_EFFECT) end)\n" % OX + e("back in hand", "T.n(0,LOCATION_HAND,%d)" % OX, 1)
     + "T.summon(%d)\n" % OX + "T.run(function() Duel.Destroy(T.mon(0,%d),REASON_EFFECT) end)\n" % OX
     + e("second stays in GY", "T.n(0,LOCATION_GRAVE,%d)" % OX, 1), [field(0, OX)])
case("C06", 1, "T.run(function() Duel.Destroy(T.mon(1,%d),REASON_EFFECT) end)\n" % GEMINI
     + e("foe monster stays in GY", "T.n(1,LOCATION_GRAVE,%d)" % GEMINI, 1), [field(1, GEMINI)])

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or c.name in wanted]
    sys.exit(1 if report(run_cases(cases)) else 0)
