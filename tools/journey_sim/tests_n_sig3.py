"""The sigils of v2.8.0 (B158-B182, engine/journey/journey_sigils2.lua): lowest and highest tier, player and enemy, and odd cases.

  GOAT_SIM_LOCAL=1 python tools/journey_sim/tests_n_sig3.py [case name part ...]
"""
import sys

import tests_n_sig2 as base
from tests_n_sig2 import *  # the little language of the cases

CASES = base.CASES
CASES.clear()
POLY, FLAME_SWORDSMAN, FIRE_MANIP, MASAKI = 24094653, 45231177, 34460851, 44287299
MESSENGER, SOLEMN, BLUFF, PREMATURE = 44656491, 41420027, 27053506, 70828912
GRACEFUL_CHARITY, JAR_GREED, TRAP_HOLE = 79571449, 83968380, 4206964
TURN = "Duel.GetTurnPlayer()"


def own_turn(k, a):
    """From the start of the duel to the Main Phase of the owner's k-th turn."""
    return PASS * (2 * (k - 1) + (1 if a.p else 0))


def given(cards, first=0):
    """Data of the rule under test for the cases from `first` on."""
    for c in CASES[first:]:
        for side in c.rules:
            for i, r in enumerate(side):
                if r[0] == "B173":
                    side[i] = (r[0], r[1], cards)


# ---------------------------------------------------------------- time
S("B158", "skips a turn", lambda v, a: own_turn(v, a) + e("mine", TURN, a.p) + PASS + e("mine again", TURN, a.p) + e("one turn was lost", "Duel.GetTurnCount($P)-Duel.GetTurnCount($F)", 0 if a.p else 1) + PASS + e("theirs", TURN, 1 - a.p) + PASS + PASS + e("once", TURN, 1 - a.p))
S("B158", "their Draw Phase is gone too", lambda v, a: own_turn(v, a) + EMPTY + run("H=T.count($F,LOCATION_HAND) X=T.count($P,LOCATION_HAND)") + PASS + e("they drew nothing", n("F", "HAND") + "-H", 0) + e("I did", n("P", "HAND") + "-X", 1))
S("B160", "loan", lambda v, a: own_turn(1, a) + e("cards", n("P", "HAND"), v) + ROUND + e("turn 2", n("P", "HAND"), v) + ROUND + e("turn 3", n("P", "HAND"), v + 1))
S("B162", "from turn v on", lambda v, a: own_turn(v - 1, a) + burn("F", 1000) + e("before", lp("F"), 7000) + ROUND + burn("F", 1000) + e("twice", lp("F"), 5000) + burn("P", 1000) + e("not me", lp("P"), 7000))
S("B162", "battle", lambda v, a: own_turn(v, a) + run("T.field($P,%d)" % OX) + BATTLE + e("3400", lp("F"), 4600))
S("B182", "comet", lambda v, a: own_turn(v - 1, a) + e("not yet", n("F", "ONFIELD"), 3) + ROUND + e("all gone", n("F", "ONFIELD"), 0) + e("mine stay", n("P", "MZONE"), 1) + run("T.field($F,%d)" % OX) + ROUND + e("once", n("F", "MZONE"), 1), [F("F", OX, SET), F("F", ELF, DEFENSE), ("F", JAR, SZONE, SET), F("P", OX, DEFENSE)])
S("B182", "waits for a target", lambda v, a: own_turn(v, a) + run("T.field($F,%d)" % OX) + ROUND + e("next turn", n("F", "MZONE"), 0))
S("B173", "chest", lambda v, a: own_turn(v, a) + e("the card", n("P", "HAND", BEWD), 1) + (ROUND * v if v < 3 else "") + (e("the next one", n("P", "HAND", RAIGEKI), 1) if v < 3 else "") + e("mine", "T.find($P,LOCATION_HAND,%d):GetOwner()" % BEWD, "$P"))
given([BEWD, RAIGEKI, DIAN])
at = len(CASES)
S("B173", "nothing left", lambda v, a: own_turn(1, a) + ROUND * v * 2 + e("one", n("P", "HAND", BEWD) + "+" + n("P", "GRAVE", BEWD), 1))
given([BEWD], at)
# ---------------------------------------------------------------- ATK
S("B159", "colours", lambda v, a: e("three", atk("P", OX), 1700 + 3 * v) + e("theirs", atk("F", OX), 1700) + special("P", BEWD) + e("LIGHT twice", atk("P", OX), 1700 + 3 * v), [F("P", OX), F("P", ELF), F("P", SOULS), F("P", SOLDIER, SET), F("F", OX), F("F", HYOSUBE)])
S("B161", "empty hand", lambda v, a: EMPTY + e("hand empty", atk("P", OX), 1700 + pct(1700, v)) + run("T.hand($F,%d)" % OX) + e("their hand does not matter", atk("P", OX), 1700 + pct(1700, v)) + run("T.hand($P,%d)" % OX) + e("a card", atk("P", OX), 1700) + e("theirs", atk("F", ELF), 800), [F("P", OX), F("F", ELF)])
S("B165", "second attack", lambda v, a: EMPTY + a.battle.replace(BATTLE, EMPTY + BATTLE) + e("+v", atk("P", MOKEY), 300 + v) + e("a card", n("P", "HAND"), 1) + PASS + e("until the end of the turn", atk("P", MOKEY), 300), [F("P", MOKEY)] * 2)
S("B165", "one is not enough", lambda v, a: a.battle.replace(BATTLE, EMPTY + BATTLE) + e("nothing", atk("P", MOKEY), 300) + e("no card", n("P", "HAND"), 0) + ROUND.replace(PASS, PASS, 1) + BATTLE + e("counted per turn", atk("P", MOKEY), 300), [F("P", MOKEY)])
S("B165", "it hits harder from then on", lambda v, a: a.battle + e("damage", lp("F"), 8000 - 900 - 2 * v), [F("P", MOKEY)] * 3)
HANDS = [("nothing", [OX, SKULL], 0), ("a pair", [OX, ELF], 1), ("a straight", [SERVANT, SOULS, GRAVEMAN], 2), ("three", [OX, ELF, GEMINI], 3), ("four", [OX, ELF, GEMINI, SHARK], 5), ("three and a pair", [OX, ELF, GEMINI, GRAVEMAN, MEISEI], 3), ("a straight with a pair", [SERVANT, SOULS, GRAVEMAN, MEISEI], 2)]
for name, cards, k in HANDS:
    S("B169", name, (lambda k, code, base_atk: lambda v, a: e("Main Phase", atk("P", code), base_atk) + a.battle + e("battle", atk("P", code), base_atk + k * v) + PASS + e("over", atk("P", code), base_atk))(k, cards[0], {OX: 1700, SERVANT: 300}[cards[0]]), [F("P", x) for x in cards], tiers=(0, 3) if k else (3,), lp=(8000, 60000))
S("B169", "only mine, only my Battle Phase", lambda v, a: a.hit + e("nothing", atk("P", OX), 1700) , [F("P", OX), F("P", ELF, DEFENSE), F("F", MOKEY)], tiers=(3,))
S("B169", "Set cards do not count", lambda v, a: a.battle + e("nothing", atk("P", OX), 1700), [F("P", OX), F("P", ELF, SET)], tiers=(3,))
S("B170", "grown", lambda v, a: e("+240", atk("P", OX), 1940) + e("theirs", atk("F", OX), 1700), [F("P", OX), F("F", OX)], n=240)
S("B170", "nothing yet", lambda v, a: e("as it is", atk("P", OX), 1700), [F("P", OX)], n=0)
S("B171", "wrath", lambda v, a: own_turn(1, a) + PASS + burn("P", 2000) + PASS + e("ATK", atk("P", OX), 1700 + pct(2000, v)) + PASS + e("one turn", atk("P", OX), 1700) + PASS + e("nothing new lost", atk("P", OX), 1700) + gain("P", 500) + ROUND + e("more LP", atk("P", OX), 1700), [F("P", OX)])
S("B171", "the first turn", lambda v, a: burn("P", 1000) + (PASS if a.p else ROUND) + e("ATK", atk("P", OX), 1700 + pct(1000, v)), [F("P", OX)])
S("B174", "alone", lambda v, a: e("ATK", atk("P", OX), 1700 + pct(1700, v)) + special("P", ELF) + e("two of them", atk("P", OX), 1700) + destroy("P", ELF) + destroy("P", OX) + e("effects still destroy", n("P", "MZONE"), 0), [F("P", OX)])
S("B174", "once a turn", lambda v, a: a.hit + e("gone", n("P", "MZONE"), 0), [F("P", MOKEY, DEFENSE)] + [F("F", BEWD)] * 2)
S("B174", "in battle", lambda v, a: a.hit + e("stands", n("P", "MZONE"), 1) + e("theirs", atk("F", BEWD), 3000), [F("P", MOKEY, DEFENSE), F("F", BEWD)])
S("B177", "fog", lambda v, a: e("three", atk("F", BEWD), 3000 - 3 * v) + e("mine", atk("P", OX), 1700) + run("Duel.ChangePosition(T.mon($P,%d),POS_FACEUP_ATTACK)" % ELF) + e("two", atk("F", BEWD), 3000 - 2 * v), [F("F", BEWD), F("P", OX), F("P", ELF, SET), ("P", JAR, SZONE, SET), ("P", JAR, SZONE, SET), ("F", JAR, SZONE, SET)])
S("B177", "not below 0", lambda v, a: e("0", atk("F", MOKEY), 0), [F("F", MOKEY)] + [("P", JAR, SZONE, SET)] * 5)
S("B178", "folk", lambda v, a: e("ATK", atk("P", OX), 1700 + v) + e("DEF", dfn("P", OX), 1000 + v) + e("effect monster", atk("P", MAGICIAN), 300) + e("theirs", atk("F", OX), 1700), [F("P", OX), F("P", MAGICIAN), F("F", OX)])
S("B178", "their Trap Hole", lambda v, a: (PASS + "T.sset(%d)\n" % TRAP_HOLE + PASS if not a.p else "T.sset(%d)\n" % TRAP_HOLE + PASS) + summon(OX) + e("stands", n("P", "MZONE"), 1), [H("P", OX), H("F", TRAP_HOLE)], answer=(1, 1))
S("B178", "their Spells work", lambda v, a: a.foe + use(RAIGEKI) + e("gone", n("P", "MZONE"), 0), [F("P", OX), H("F", RAIGEKI)])
for name, mine, theirs, hit in [("fire-water", SOLDIER, HYOSUBE, 1), ("water-fire", HYOSUBE, SOLDIER, 1), ("wind-earth", KAMAKIRI, OX, 1), ("light-dark", ELF, SOULS, 1), ("no clash", SOLDIER, OX, 0)]:
    S("B181", name, (lambda mine, theirs, hit: lambda v, a: run("Z=0 local x=Effect.GlobalEffect() x:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) x:SetCode(EVENT_BATTLED) x:SetOperation(function() Z=Duel.GetAttacker():GetAttack() end) Duel.RegisterEffect(x,0) A=T.atk($P,%d)" % mine)
      + a.battle + e("in the battle", "Z-A", hit * v) + e("over", "(T.mon($P,%d) and T.atk($P,%d) or A)-A" % (mine, mine), 0))(mine, theirs, hit), [F("P", mine), F("F", theirs, DEFENSE)])
S("B181", "as the target", lambda v, a: a.hit + e("stands", n("P", "MZONE"), 1) + e("they take the rest", lp("F"), 8000 - max(0, 800 + v - 900)), [F("P", ELF), F("F", SOULS)], tiers=(1, 3))
S("B181", "a card for the kill, once a turn", lambda v, a: EMPTY + a.battle.replace(BATTLE, EMPTY + BATTLE) + e("a card", n("P", "HAND"), 1) + e("both beaten", n("F", "GRAVE", SOULS), 2), [F("P", ELF)] * 2 + [F("F", SOULS)] * 2)
S("B181", "direct attack", lambda v, a: a.battle + e("1700", lp("F"), 6300), [F("P", SOLDIER)])
# ---------------------------------------------------------------- cards
S("B163", "weakest", lambda v, a: own_turn(1, a) + e("mine", n("P", "MZONE", MOKEY), 1) + e("the strong one", n("F", "MZONE", BEWD), 1) + PASS + e("back", n("F", "MZONE", MOKEY), 1) + PASS + e("again", n("P", "MZONE", MOKEY), 1 if v > 1 else 0), [F("F", MOKEY), F("F", BEWD), F("F", SERVANT, SET)])
S("B163", "nobody there", lambda v, a: own_turn(1, a) + e("nothing", n("P", "MZONE"), 0) + run("T.field($F,%d)" % OX) + ROUND + e("not spent", n("P", "MZONE", OX), 1))
S("B163", "a full field", lambda v, a: own_turn(1, a) + e("stays", n("F", "MZONE"), 1), [F("P", OX)] * 5 + [F("F", MOKEY)])
FOE_KILLS = "Duel.Destroy(%s,REASON_EFFECT,LOCATION_GRAVE,$F)"
S("B164", "mended", lambda v, a: EMPTY + run(FOE_KILLS % "Duel.GetFieldGroup($P,LOCATION_SZONE,0)") + e("not yet", n("P", "HAND"), 0) + PASS + e("back", n("P", "HAND", JAR), min(v, 4)) + e("the rest", n("P", "GRAVE", JAR), 4 - min(v, 4)), [("P", JAR, SZONE, SET)] * 4)
S("B164", "not by my own cards", lambda v, a: EMPTY + run("Duel.Destroy(Duel.GetFieldGroup($P,LOCATION_SZONE,0),REASON_EFFECT,LOCATION_GRAVE,$P)") + PASS + e("stays", n("P", "HAND", JAR), 0), [("P", JAR, SZONE, SET)])
S("B164", "Storm", lambda v, a: a.foe + use(STORM) + PASS + e("back", n("P", "HAND", JAR), 1) + e("not theirs", n("F", "HAND", JAR), 0), [("P", JAR, SZONE, SET), ("F", JAR, SZONE, SET), H("F", STORM)])
DISCARD = "Duel.SendtoGrave(Duel.GetFieldGroup($P,LOCATION_HAND,0),REASON_EFFECT+REASON_DISCARD)"
S("B166", "ash", lambda v, a: EMPTY + run("for i=1,3 do T.hand($P,%d) end T.hand($F,%d)" % (OX, OX)) + run(DISCARD) + e("three", lp("F"), 8000 - 3 * v) + run("for i=1,3 do T.hand($P,%d) end" % OX) + run(DISCARD) + e("five a turn", lp("F"), 8000 - 5 * v) + run(DISCARD.replace("$P", "$F")) + e("not theirs", lp("F"), 8000 - 5 * v) + PASS + EMPTY + run("T.hand($P,%d)" % OX) + run(DISCARD) + e("next turn", lp("F"), 8000 - 6 * v))
S("B166", "used or sent is not discarded", lambda v, a: a.main + EMPTY + run("T.hand($P,%d) T.hand($P,%d)" % (DIAN, OX)) + use(DIAN) + run("Duel.SendtoGrave(Duel.GetFieldGroup($P,LOCATION_HAND,0),REASON_EFFECT)") + e("nothing", lp("F"), 8000))
S("B167", "too few", lambda v, a: run("for i=1,%d do T.grave($P,%d) end" % (v - 1, OX)) + own_turn(2, a) + e("none", n("P", "MZONE"), 0) + run("T.grave($P,%d)" % BEWD) + ROUND + e("the strongest", n("P", "MZONE", BEWD), 1) + run("Duel.SendtoGrave(T.mon($P,%d),REASON_EFFECT)" % BEWD) + ROUND + e("once", n("P", "MZONE"), 0))
S("B167", "a full field", lambda v, a: run("for i=1,%d do T.grave($P,%d) end" % (v, SKULL)) + (PASS if a.p else ROUND) + e("waits", n("P", "GRAVE", SKULL), v) + run("Duel.SendtoGrave(T.mon($P,%d),REASON_EFFECT)" % OX) + ROUND + e("then comes", n("P", "MZONE", SKULL), 1), [F("P", OX, DEFENSE)] * 5)
S("B168", "their first Spell", lambda v, a: a.foe + use(DIAN) + e("nothing", lp("F"), 8000) + use(DIAN) + e("the second", lp("F"), 9000) + ROUND + use(DIAN) + e("next turn", lp("F"), 9000 if v > 1 else 10000), [H("F", DIAN)] * 3, human_max=0)
S("B168", "mine work", lambda v, a: a.main + use(DIAN) + e("LP", lp("P"), 9000), [H("P", DIAN)], human_max=0)
S("B168", "a Continuous Spell leaves", lambda v, a: a.foe + use(MESSENGER) + e("gone", n("F", "SZONE"), 0) + e("in the GY", n("F", "GRAVE", MESSENGER), 1), [H("F", MESSENGER)])
S("B168", "an Equip Spell", lambda v, a: a.foe + use(AXE) + e("no ATK", atk("F", OX), 1700) + e("in the GY", n("F", "GRAVE", AXE), 1), [H("F", AXE), F("F", OX)])
S("B168", "a Trap", lambda v, a: a.foe + "T.sset(%d)\n" % JAR + ROUND + run("H=T.count($F,LOCATION_HAND)") + use(JAR) + e("no card", n("F", "HAND") + "-H", 0) + e("gone", n("F", "GRAVE", JAR), 1), [H("F", JAR)])
S("B179", "Polymerization", lambda v, a: a.main + EMPTY + run("T.hand($P,%d) T.hand($P,%d) T.hand($P,%d)" % (POLY, FIRE_MANIP, MASAKI)) + use(POLY) + e("the Fusion", n("P", "MZONE", FLAME_SWORDSMAN), 1) + e("one material", n("P", "HAND"), 1) + e("the other", n("P", "GRAVE", FIRE_MANIP) + "+" + n("P", "GRAVE", MASAKI), 1), more=[("FUSIONPOOL", 0, [FLAME_SWORDSMAN])])
S("B179", "other Special Summons", lambda v, a: EMPTY + special("P", FLAME_SWORDSMAN) + e("nothing", n("P", "HAND"), 0), [G("P", OX)])
# ---------------------------------------------------------------- LP
S("B172", "rewinds", lambda v, a: own_turn(1, a) + burn("P", 6500) + e("back", lp("P"), 1500 + pct(6500, v)) + burn("P", 3000) + e("safe this turn", lp("P"), 1500 + pct(6500, v)) + PASS + burn("P", 1000) + e("not the next", lp("P"), 500 + pct(6500, v)) + burn("P", pct(6500, v) + 400) + e("once", lp("P"), 100))
S("B172", "to the last turn", lambda v, a: own_turn(1, a) + burn("P", 3000) + e("not below half", lp("P"), 5000) + ROUND + burn("P", 3500) + e("5000", lp("P"), 1500 + pct(3500, v)))
S("B172", "even a deadly blow", lambda v, a: own_turn(1, a) + burn("P", 9000) + e("alive", lp("P"), 1 + pct(7999, v)) + burn("P", 9000) + e("safe", lp("P"), 1 + pct(7999, v)) + PASS + burn("P", pct(7999, v) - 99) + e("not the next turn", lp("P"), 100))
S("B172", "a deadly attack", lambda v, a: own_turn(1, a) + PASS + BATTLE + e("alive", lp("P"), 1 + pct(1999, v)), [F("F", BEWD)], lp=(2000, 2000))
S("B172", "in battle", lambda v, a: own_turn(1, a) + PASS + BATTLE + e("the second one does nothing", lp("P"), 1000 + pct(3000, v)), [F("F", BEWD)] * 2, lp=(4000, 4000))
S("B172", "Oath of No Retreat", lambda v, a: own_turn(1, a) + burn("P", 7000) + e("no way back", lp("P"), 1000), more=[("B148", 800)])
S("B176", "blood", lambda v, a: run("Duel.PayLPCost($P,1000)") + e("ATK", atk("P", OX), 1700 + pct(1000, v)) + run("Duel.PayLPCost($F,1000)") + e("theirs", atk("P", OX), 1700 + pct(1000, v)) + PASS + e("stays", atk("P", OX), 1700 + pct(1000, v)), [F("P", OX)])
S("B176", "their burn does not count", lambda v, a: a.foe + use(HINOTAMA) + e("nothing", atk("P", OX), 1700), [F("P", OX), H("F", HINOTAMA)])
S("B176", "Premature Burial", lambda v, a: a.main + use(PREMATURE) + e("800", atk("P", OX), 1700 + pct(800, v)), [G("P", OX), H("P", PREMATURE)])
S("B180", "60% or more", lambda v, a: own_turn(1, a) + PASS + burn("P", 1000) + e("less", lp("P"), 8000 - pct(1000, 100 - v)) + PASS + burn("P", 4000) + e("own turn", lp("P"), 4000 - pct(1000, 100 - v)) + PASS + burn("P", 1000) + e("less than 60%", lp("P"), 3000 - pct(1000, 100 - v)))
S("B180", "battle", lambda v, a: own_turn(1, a) + PASS + BATTLE + e("less", lp("P"), 8000 - pct(1700, 100 - v)), [F("F", OX)])
# ---------------------------------------------------------------- luck
COINS = "Z=0 for i=1,60 do local a,b=Duel.TossCoin($P,2) Z=Z+a+b end"
S("B175", "coins", lambda v, a: run(COINS) + e("share", "(function() Debug.Message('heads '..Z) return Z>=%d and Z<=%d end)()" % ((120 * (50 + v / 2) / 100) - 22, (120 * (50 + v / 2) / 100) + 22), "true"), owners=(0,))
S("B175", "dice", lambda v, a: run("Z=0 for i=1,60 do local d=Duel.TossDice($P,1) if d<1 or d>6 then Z=-999 end if d==6 then Z=Z+1 end end") + e("share", "Z>=%d and Z<=%d" % (60 * (1 / 6 + 5 / 6 * v / 100) - 15, 60 * (1 / 6 + 5 / 6 * v / 100) + 15), "true"), owners=(0,))
S("B175", "theirs", lambda v, a: run(COINS.replace("$P", "$F")) + e("fair", "Z>=38 and Z<=82", "true"), owners=(0,))

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or any(w in c.name for w in wanted)]
    sys.exit(1 if report(settle(run_cases(cases))) else 0)
