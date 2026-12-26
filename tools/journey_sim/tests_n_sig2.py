"""The other sigils of data/journey/environments.json, after tests_n_sig1.py: the packs (B94-B141), the field (F..), the harmful
ones (H..), the signatures (S..) and the growing ones (B142-B157): lowest and highest tier, player and enemy.

  GOAT_SIM_LOCAL=1 python tools/journey_sim/tests_n_sig2.py [case name part ...]
"""
import sys

import tests_n_sig1 as base
from tests_n_sig1 import *  # the little language of the cases

CASES = base.CASES
CASES.clear()
AXE, MIRROR, BOOK_MOON, TAIYOU, PREMATURE, CHANGE_HEART, SMASHING, SKILL_DRAIN = 40619825, 44095762, 14087893, 38699854, 70828912, 4031928, 97169186, 82732705
MAGICIAN = 31560081  # Magician of Faith
MOBIUS, REAPER = 4929256, 23205979
URABY = 1784619  # Uraby 1500/800 Dinosaur
FLIP_COUNTS = True  # a Flip Summon is a Summon by hand (H10, B19)
GOAT = 73915052  # a Goat Token
ROUND = PASS + PASS


def burn(side, v):
    return run("Duel.Damage($%s,%d,REASON_EFFECT)" % (side, v))


def gain(side, v):
    return run("Duel.Recover($%s,%d,REASON_EFFECT)" % (side, v))


def equip(code):
    """Axe of Despair (+1000 ATK) on the owner's monster."""
    return run("local a=Duel.CreateToken($P,%d) Duel.Equip($P,a,T.mon($P,%d))" % (AXE, code))


def remove(where):
    return run("Duel.Remove(%s,POS_FACEUP,REASON_EFFECT)" % where)


def destroy_all(side, loc):
    return run("Duel.Destroy(Duel.GetFieldGroup($%s,LOCATION_%s,0),REASON_EFFECT)" % (side, loc))


def turn_to(side, code, pos):
    return run("Duel.ChangePosition(T.mon($%s,%d),POS_%s)" % (side, code, pos))


def token(side, code=GOAT):
    return run("Duel.SpecialSummon(T.token($%s,%d),0,$%s,$%s,true,true,POS_FACEUP_DEFENSE)" % (side, code, side, side))


def hp(v, a, x=(8000, 8000)):
    """v% of the owner's max LP: 8000 for the human, the LP it began with for the enemy."""
    return pct(x[a.p], v)


EMPTY = run("Duel.SendtoGrave(Duel.GetFieldGroup(0,LOCATION_HAND,LOCATION_HAND),REASON_RULE)")
SKIP_M2 = run("Duel.SkipPhase(Duel.GetTurnPlayer(),PHASE_MAIN2,RESET_PHASE+PHASE_END,1)")


# ---------------------------------------------------------------- equip
S("B94", "second attack", lambda v, a: a.main + ROUND + equip(MOKEY) + BATTLE + e("1300 + part of it", lp("F"), 8000 - 1300 - pct(1300, v)), [F("P", MOKEY)])
S("B94", "no Equip Card", lambda v, a: a.battle + e("once", lp("F"), 7700), [F("P", MOKEY)])
S("B95", "comes back", lambda v, a: "".join(EMPTY + equip(MOKEY) + destroy_all("P", "SZONE") + e("turn %d" % i, n("P", "HAND", AXE), 1 if i <= v else 0) + EMPTY + equip(MOKEY) + destroy_all("P", "SZONE") + e("once a turn", n("P", "HAND", AXE), 0) + PASS for i in range(1, 5)), [F("P", MOKEY)])
S("B95", "not theirs, not from the hand", lambda v, a: EMPTY + run("local x=Duel.CreateToken($F,%d) Duel.Equip($F,x,T.mon($P,%d)) T.hand($P,%d)" % (AXE, MOKEY, AXE)) + destroy_all("F", "SZONE") + EMPTY + e("none", n("P", "HAND") + "+" + n("F", "HAND"), 0), [F("P", MOKEY)])
S("B96", "DEF and one shield", lambda v, a: equip(OX) + equip(ELF) + e("DEF", dfn("P", OX), 1000 + v) + destroy("P", OX) + e("holds", n("P", "MZONE"), 2) + destroy("P", ELF) + e("one of them a turn", n("P", "MZONE"), 1) + PASS + destroy("P", OX) + e("next turn", n("P", "MZONE"), 1), [F("P", OX), F("P", ELF)])
S("B96", "only armed", lambda v, a: e("DEF", dfn("P", OX), 1000) + destroy("P", OX) + e("gone", n("P", "MZONE"), 0), [F("P", OX)])
# ---------------------------------------------------------------- zoo
S("B97", "attacks again", lambda v, a: a.battle + e("two gone, one left", n("F", "MZONE"), 1) + e("ATK", atk("P", OX), 1700 + v) + PASS + e("until the End Phase", atk("P", OX), 1700), [F("P", OX), F("F", MOKEY), F("F", MOKEY), F("F", MOKEY)])
S("B97", "then directly", lambda v, a: a.battle + e("1400 + 1700 + v", lp("F"), 8000 - 1400 - 1700 - v), [F("P", OX), F("F", MOKEY)])
S("B97", "not when attacked", lambda v, a: a.hit + e("no gain", atk("P", OX), 1700), [F("P", OX), F("F", MOKEY)])
JAR_OPEN = "local c=Duel.GetFieldGroup($F,LOCATION_SZONE,0):GetFirst() local r=c:GetActivateEffect():IsActivatable($F) and 1 or 0 "
S("B98", "their Traps", lambda v, a: run("Z={} local x=Effect.GlobalEffect() x:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) x:SetCode(EVENT_ATTACK_ANNOUNCE) x:SetOperation(function() " + JAR_OPEN + "Z[1]=r end) Duel.RegisterEffect(x,0)")
  + a.battle + e("while attacking", "Z[1]", 0 if 2500 >= v else 1) + run(JAR_OPEN + "Z[2]=r") + e("in Main Phase 2", "Z[2]", 1), [F("P", SKULL), ("F", JAR, SZONE, SET)])
S("B98", "too weak", lambda v, a: run("Z={} local x=Effect.GlobalEffect() x:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) x:SetCode(EVENT_ATTACK_ANNOUNCE) x:SetOperation(function() " + JAR_OPEN + "Z[1]=r end) Duel.RegisterEffect(x,0)")
  + a.battle + e("open", "Z[1]", 0 if 300 >= v else 1), [F("P", MOKEY), ("F", JAR, SZONE, SET)])
S("B99", "grows", lambda v, a: a.battle + e("ATK", atk("P", OX), 1700 + v) + PASS + e("stays", atk("P", OX), 1700 + v), [F("P", OX)])
S("B99", "as the target too", lambda v, a: a.hit + e("ATK", atk("P", OX), 1700 + v) + e("no damage, no gain", atk("P", ELF), 800), [F("P", OX), F("P", ELF), F("F", MOKEY)])
# ---------------------------------------------------------------- ninja
S("B100", "banishes", lambda v, a: a.battle + e("gone", n("F", "MZONE"), 0) + e("banished", n("F", "REMOVED", OX) + "+" + n("F", "REMOVED", MOKEY) + "+" + n("F", "REMOVED", GEMINI), 1), [F("P", MOKEY), F("F", GEMINI, DEFENSE)])
S("B100", "stronger ones", lambda v, a: a.battle + e("only at the top", n("F", "MZONE"), 0 if v == 9999 else 1), [F("P", MOKEY), F("F", BEWD, DEFENSE)])
S("B100", "once a turn, dead ones too", lambda v, a: a.battle + e("banished", n("F", "REMOVED", OX) + "+" + n("F", "REMOVED", MOKEY) + "+" + n("F", "REMOVED", GEMINI), 1) + e("in the GY", n("F", "GRAVE", MOKEY), 1), [F("P", OX), F("P", OX), F("F", MOKEY), F("F", MOKEY)])
S("B100", "when attacked", lambda v, a: a.hit + e("banished", n("F", "REMOVED", OX) + "+" + n("F", "REMOVED", MOKEY) + "+" + n("F", "REMOVED", GEMINI), 1), [F("P", ELF, DEFENSE), F("F", OX)])
S("B101", "three a turn", lambda v, a: remove("Duel.GetFieldGroup($P,LOCATION_GRAVE,LOCATION_GRAVE)") + e("two", lp("F"), 8000 - 2 * v) + remove("T.hand($F,%d)" % OX) + remove("T.hand($P,%d)" % OX) + e("three", lp("F"), 8000 - 3 * v) + PASS + remove("T.hand($P,%d)" % OX) + e("next turn", lp("F"), 8000 - 4 * v) + e("not mine", lp("P"), 8000), [G("P", DIAN), G("F", MOKEY)])
S("B101", "no Tokens", lambda v, a: token("F") + remove("T.mon($F,%d)" % GOAT) + e("nothing", lp("F"), 8000))
S("B102", "returns", lambda v, a: remove("T.mon($P,%d)" % OX) + remove("T.mon($P,%d)" % ELF) + PASS + e("one of two", n("P", "MZONE"), 1), [F("P", OX), F("P", ELF)])
S("B102", "Level", lambda v, a: remove("T.mon($P,%d)" % BEWD) + PASS + e("Level 8", n("P", "MZONE"), 1 if v >= 8 else 0), [F("P", BEWD)])
S("B102", "not from the GY, not later", lambda v, a: remove("Duel.GetFieldGroup($P,LOCATION_GRAVE,0)") + PASS + e("none", n("P", "MZONE"), 0) + remove("T.mon($F,%d)" % OX) + PASS + e("not theirs", n("P", "MZONE"), 0), [G("P", OX), F("F", OX)])
# ---------------------------------------------------------------- skill drain
S("B103", "their monster effects", lambda v, a: a.foe + "T.flip(%d)\n" % MAGICIAN + e("v", lp("F"), 8000 - v) + e("mine", lp("P"), 8000), [F("F", MAGICIAN, SET), G("F", HINOTAMA)])
S("B103", "not mine, no Spells", lambda v, a: a.main + "T.flip(%d)\n" % MAGICIAN + (PASS if not a.p else PASS) + use(DIAN) + e("nothing", lp("F"), 9000), [F("P", MAGICIAN, SET), G("P", HINOTAMA), H("F", DIAN)], owners=(0,), human_max=0)
S("B104", "their Traps", lambda v, a: e("strong", "T.mon($P,%d):IsDisabled()" % MOBIUS, "false") + e("weak", "T.mon($P,%d):IsDisabled()" % REAPER, "true"), [F("P", MOBIUS), F("P", REAPER), ("F", SKILL_DRAIN, SZONE, ATTACK)])
S("B104", "my own Traps", lambda v, a: e("strong", "T.mon($P,%d):IsDisabled()" % MOBIUS, "true"), [F("P", MOBIUS), ("P", SKILL_DRAIN, SZONE, ATTACK)])
S("B105", "their Special Summons", lambda v, a: a.foe + use(GOATS) + e("four Tokens are one", lp("F"), 8000 - v) + PASS + special("F", OX) + e("again", lp("F"), 8000 - 2 * v) + special("P", OX) + e("not mine", lp("F") + "+" + lp("P"), 16000 - 2 * v), [H("F", GOATS)])
# ---------------------------------------------------------------- pacman
S("B106", "Set monster", lambda v, a: a.hit + e("alive", n("P", "MZONE"), 1) + e("weaker", atk("F", GEMINI), 1900 - v) + PASS + e("for good", atk("F", GEMINI), 1900 - v), [F("P", OX, SET), F("F", GEMINI)])
S("B106", "once a turn", lambda v, a: a.hit + e("the second one falls", n("P", "MZONE"), 1), [F("P", MOKEY, SET), F("P", MOKEY, SET), F("F", BEWD), F("F", BEWD)])
S("B106", "face-up", lambda v, a: a.hit + e("gone", n("P", "MZONE"), 0) + e("as before", atk("F", GEMINI), 1900), [F("P", OX, DEFENSE), F("F", GEMINI)])
S("B107", "each attack", lambda v, a: a.hit + e("two", lp("F"), 8000 - 2 * v), [F("P", MOKEY, SET), F("P", MOKEY, SET), F("F", BEWD), F("F", BEWD)])
S("B108", "turned face-down", lambda v, a: turn_to("P", OX, "FACEDOWN_DEFENSE") + e("one", lp("F"), 8000 - v) + run("Duel.ChangePosition(Duel.GetFieldGroup($P,LOCATION_MZONE,0):Filter(Card.IsFaceup,nil),POS_FACEDOWN_DEFENSE)") + e("three a turn", lp("F"), 8000 - 3 * v), [F("P", OX), F("P", ELF), F("P", MOKEY), F("P", GEMINI)])
S("B108", "not theirs, not flipped up", lambda v, a: turn_to("F", OX, "FACEDOWN_DEFENSE") + turn_to("P", ELF, "FACEUP_ATTACK") + e("nothing", lp("F"), 8000), [F("F", OX), F("P", ELF, SET)])
S("B108", "with Hides again (B86)", lambda v, a: a.main + PASS + e("one", lp("F"), 8000 - v), [F("P", MAN_EATER)], more=[("B86", 2)])
# ---------------------------------------------------------------- goat
S("B109", "Goats", lambda v, a: e("v", n("P", "MZONE"), v) + e("Defense", "Duel.GetFieldGroup($P,LOCATION_MZONE,0):FilterCount(Card.IsPosition,nil,POS_FACEUP_DEFENSE)", v) + e("not theirs", n("F", "MZONE"), 0))
S("B109", "a field without room", lambda v, a: e("only the room there is", n("P", "MZONE"), 5), [F("P", OX)] * 4)
S("B110", "stats", lambda v, a: token("P") + token("F") + e("ATK", atk("P", GOAT), v) + e("DEF", dfn("P", GOAT), v) + e("theirs", atk("F", GOAT), 0) + e("others", atk("P", OX), 1700), [F("P", OX)])
S("B111", "Tokens leave", lambda v, a: EMPTY + token("P") * 3 + destroy_all("P", "MZONE") + e("three heal", lp("P"), 1000 + 3 * hp(v, a, (8000, 1000))) + e("one card", n("P", "HAND"), 1) + token("P") + destroy_all("P", "MZONE") + e("heals again", lp("P"), 1000 + 4 * hp(v, a, (8000, 1000))) + e("one draw a turn", n("P", "HAND"), 1), lp=(1000, 8000))
S("B111", "others", lambda v, a: EMPTY + token("F") + destroy_all("F", "MZONE") + destroy_all("P", "MZONE") + e("nothing", lp("P"), 1000) + e("no card", n("P", "HAND"), 0), [F("P", OX)], lp=(1000, 8000))
# ---------------------------------------------------------------- tribes
S("B112", "a big Dragon", lambda v, a: special("P", BEWD) + e("destroyed", n("F", "MZONE"), 0) + run("T.field($F,%d)" % MOKEY) + special("P", BEWD) + e("once a turn", n("F", "MZONE"), 1), [F("F", MOKEY)])
S("B112", "stronger ones and Set ones", lambda v, a: special("P", BEWD) + e("only at the top", n("F", "MZONE"), 1 if v == 9999 else 2), [F("F", BEWD), F("F", MOKEY, SET)])
S("B112", "small Dragon", lambda v, a: special("P", LUSTER) + e("nothing", n("F", "MZONE"), 1), [F("F", MOKEY)])
S("B113", "a Dragon falls", lambda v, a: EMPTY + destroy("P", BEWD) + e("LP", lp("P"), 1000 + hp(v, a, (8000, 1000))) + e("card", n("P", "HAND", LUSTER), 1) + destroy("P", LUSTER) + e("once a turn", n("P", "HAND"), 1), [F("P", BEWD), F("P", LUSTER)], lp=(1000, 8000), decks=([LUSTER, BEWD] * 10, [LUSTER, BEWD] * 10))
S("B113", "no Dragon in the Deck", lambda v, a: EMPTY + destroy("P", BEWD) + e("LP", lp("P"), 1000 + hp(v, a, (8000, 1000))) + e("no card", n("P", "HAND"), 0), [F("P", BEWD)], lp=(1000, 8000), decks=([BEWD] * 20, [BEWD] * 20))
S("B114", "two Warriors", lambda v, a: a.battle + e("both", lp("F"), 8000 - 3000 - 2 * v) + e("only then", atk("P", KOJIKOCY), 1500), [F("P", KOJIKOCY), F("P", KOJIKOCY)])
S("B114", "one and a Set one", lambda v, a: a.battle + e("one", lp("F"), 6500), [F("P", KOJIKOCY), F("P", KOJIKOCY, SET)])
S("B115", "calls another", lambda v, a: EMPTY + a.hit + e("found", n("P", "DECK", KOJIKOCY), 1 if v >= 4 else 2), [F("P", KOJIKOCY), F("P", KOJIKOCY), F("F", BEWD), F("F", BEWD)], decks=([KOJIKOCY] * 2 + [OX] * 18,) * 2)
S("B115", "not by effects", lambda v, a: EMPTY + destroy("P", KOJIKOCY) + e("none", n("P", "HAND"), 0), [F("P", KOJIKOCY)], decks=([KOJIKOCY] * 20,) * 2)
S("B116", "a Spell draws", lambda v, a: a.main + EMPTY + run("for i=1,%d do T.hand($P,%d) end T.hand($P,%d) T.hand($P,%d)" % (v - 1, OX, DIAN, DIAN)) + use(DIAN) + e("drew", n("P", "HAND"), v + 1) + use(DIAN) + e("once a turn", n("P", "HAND"), v), [F("P", ELF)])
S("B116", "too many cards", lambda v, a: a.main + EMPTY + run("for i=1,%d do T.hand($P,%d) end T.hand($P,%d)" % (v + 1, OX, DIAN)) + use(DIAN) + e("none", n("P", "HAND"), v + 1), [F("P", ELF)])
S("B116", "no Spellcaster", lambda v, a: a.main + EMPTY + run("T.hand($P,%d)" % DIAN) + use(DIAN) + e("none", n("P", "HAND"), 0), [F("P", ELF, SET)])
S("B117", "their Spells", lambda v, a: a.foe + use(DIAN) + e("v", lp("F"), 9000 - v) + use(RAIGEKI) + e("even the one that kills the Spellcaster", lp("F"), 9000 - 2 * v) + use(DIAN) + e("none left", lp("F"), 10000 - 2 * v), [F("P", ELF), H("F", DIAN), H("F", DIAN), H("F", RAIGEKI)], human_max=0)
S("B117", "not mine", lambda v, a: a.main + use(DIAN) + e("nothing", lp("F"), 8000), [F("P", ELF), H("P", DIAN)])
S("B118", "discard", lambda v, a: EMPTY + a.battle.replace(BATTLE, EMPTY + run("T.hand($F,%d) T.hand($F,%d)" % (OX, OX)) + BATTLE) + e("one, once a turn", n("F", "HAND"), 1) + e("LP", lp("F"), 8000 - 1800), [F("P", SOULS), F("P", SOULS)])
S("B118", "empty hand", lambda v, a: a.battle.replace(BATTLE, EMPTY + BATTLE) + e("LP", lp("F"), 8000 - 1800 - v), [F("P", SOULS), F("P", SOULS)])
S("B118", "others", lambda v, a: a.battle.replace(BATTLE, EMPTY + BATTLE) + e("LP", lp("F"), 8000 - 1700), [F("P", OX)])
S("B119", "Fiends in the GY", lambda v, a: e("two", atk("P", SOULS), 900 + 2 * v) + run("for i=1,6 do T.grave($P,%d) end" % SOULS) + e("five at most", atk("P", SOULS), 900 + 5 * v) + e("others", atk("P", OX), 1700), [F("P", SOULS), F("P", OX), G("P", SOULS), G("P", SOULS), G("F", SOULS), G("P", OX)])
S("B120", "a Machine falls", lambda v, a: destroy("P", OVERDRIVE) + e("one", n("F", "MZONE"), 1) + destroy("P", OVERDRIVE) + e("once a turn", n("F", "MZONE"), 1), [F("P", OVERDRIVE), F("P", OVERDRIVE), F("F", MOKEY), F("F", MOKEY)])
S("B120", "stronger ones", lambda v, a: destroy("P", OVERDRIVE) + e("only at the top", n("F", "MZONE"), 0 if v == 9999 else 1), [F("P", OVERDRIVE), F("F", BEWD)])
S("B121", "no Machine", lambda v, a: (PASS if a.p else "") + e("back", n("P", "GRAVE", OVERDRIVE), 1), [G("P", OVERDRIVE), G("P", OVERDRIVE)])
S("B121", "a Machine on the field", lambda v, a: PASS + ("" if a.p else PASS) + e("stays", n("P", "GRAVE", OVERDRIVE), 1), [G("P", OVERDRIVE), F("P", OVERDRIVE, SET)])
S("B122", "Normal, Special, Flip Summon", lambda v, a: a.main + summon(OX) + e("Normal", atk("P", OX), 1700 + v) + special("P", OX) + e("each", "Duel.GetFieldGroup($P,LOCATION_MZONE,0):GetSum(Card.GetAttack)", 3400 + 2 * v) + ROUND + e("later", "Duel.GetFieldGroup($P,LOCATION_MZONE,0):GetSum(Card.GetAttack)", 3400), [H("P", OX)])
S("B122", "Flip Summon", lambda v, a: a.main + "T.flip(%d)\n" % OX + e("Flip", atk("P", OX), 1700 + v), [F("P", OX, SET)])
S("B122", "taken over is not summoned", lambda v, a: a.main + run("Duel.GetControl(T.mon($F,%d),$P)" % OX) + e("as it was", atk("P", OX), 1700) + special("P", MOKEY) + e("others", atk("P", MOKEY), 300), [F("F", OX)])
S("B123", "the others grow", lambda v, a: destroy("P", KYONSHEE) + destroy("P", OX) + e("one of two is left", atk("P", OX), 1700 + v) + e("others", atk("P", ELF), 800) + PASS + e("stays", atk("P", OX), 1700 + v), [F("P", OX), F("P", OX), F("P", ELF), F("P", KYONSHEE), F("F", OX)])
S("B124", "takes it", lambda v, a: a.battle + e("on my side", n("P", "MZONE", OX), 1), [F("P", KYONSHEE), F("F", OX)])
S("B124", "as the target", lambda v, a: a.hit + e("on my side", n("P", "MZONE", OX), 1), [F("P", KYONSHEE), F("F", OX)])
S("B124", "without Main Phase 2", lambda v, a: a.battle.replace(BATTLE, SKIP_M2 + BATTLE) + e("on my side", n("P", "MZONE", OX), 1), [F("P", KYONSHEE), F("F", OX)])
S("B124", "Level and once a turn", lambda v, a: a.battle + e("Level 6", n("P", "MZONE", 38033121), 0) + e("one of two", n("P", "MZONE"), 3), [F("P", KYONSHEE), F("P", KYONSHEE), F("F", OX), F("F", OX)])
S("B124", "no Zombie", lambda v, a: a.battle + e("stays dead", n("P", "MZONE"), 1), [F("P", GEMINI), F("F", OX)])
S("B125", "from the GY", lambda v, a: run("Duel.SpecialSummon(T.find($P,LOCATION_GRAVE,%d),0,$P,$P,false,false,POS_FACEUP_ATTACK)" % KYONSHEE) + e("v", lp("F"), 8000 - v) + special("P", KYONSHEE) + run("Duel.SpecialSummon(T.find($P,LOCATION_GRAVE,%d),0,$P,$P,false,false,POS_FACEUP_ATTACK)" % OX) + e("no others", lp("F"), 8000 - v), [G("P", KYONSHEE), G("P", OX)])
S("B126", "the tide", lambda v, a: PASS + ("" if a.p else PASS) + e("one goes back", n("F", "MZONE"), 1 if v == 9999 else 2) + e("in hand", n("F", "HAND", BEWD), 1 if v == 9999 else 0), [F("P", HYOSUBE), F("P", SHARK), F("F", BEWD), F("F", MOKEY, SET)])
S("B126", "weak one", lambda v, a: PASS + ("" if a.p else PASS) + e("goes back", n("F", "MZONE"), 0), [F("P", HYOSUBE), F("P", SHARK), F("F", OX)])
S("B126", "one is not enough", lambda v, a: PASS + ("" if a.p else PASS) + e("stays", n("F", "MZONE"), 1), [F("P", HYOSUBE), F("P", SHARK, SET), F("F", OX)])
S("B126", "far above the limit", lambda v, a: PASS + ("" if a.p else PASS) + e("goes back", n("F", "MZONE"), 0), [F("P", HYOSUBE), F("P", SHARK), F("F", BEWD)], tiers=(3,), foes=[("X24", 250000)])
S("B127", "pressure", lambda v, a: e("two", atk("F", BEWD), max(0, 3000 - 2 * v)) + e("mine", atk("P", HYOSUBE), 1500), [F("P", HYOSUBE), F("P", SHARK), F("P", SHARK, SET), F("F", BEWD)])
S("B128", "another one", lambda v, a: a.hit + e("Set", "Duel.GetFieldGroup($P,LOCATION_MZONE,0):FilterCount(Card.IsFacedown,nil)", 1 if v >= 4 else 0) + e("one", n("P", "MZONE"), 1 if v >= 4 else 0), [F("P", KAMAKIRI), F("F", BEWD)], decks=([KAMAKIRI] * 20,) * 2)
S("B129", "weakened ones", lambda v, a: a.main + run("for tc in aux.Next(Duel.GetFieldGroup($F,LOCATION_MZONE,0):Filter(function(c) return c:GetOriginalCode()~=%d end,nil)) do local x=Effect.CreateEffect(tc) x:SetType(EFFECT_TYPE_SINGLE) x:SetCode(EFFECT_UPDATE_ATTACK) x:SetValue(-100) tc:RegisterEffect(x) end" % BEWD) + PASS + e("two", lp("F"), 8000 - 2 * v), [F("F", OX), F("F", ELF), F("F", BEWD)])
S("B130", "three heals a turn", lambda v, a: setlp("P", 1000) + gain("P", 10) * 4 + e("three", lp("F"), 8000 - 3 * v) + gain("F", 10) + e("not theirs", lp("F"), 8010 - 3 * v) + PASS + gain("P", 10) + e("next turn", lp("F"), 8010 - 4 * v), human_max=0)
S("B131", "a Fairy holds", lambda v, a: destroy("P", MOKEY) + e("alive", n("P", "MZONE"), 1) + e("LP", lp("P"), 1000 + hp(v, a, (8000, 1000))) + destroy("P", MOKEY) + e("once a turn", n("P", "MZONE"), 0) + e("no more LP", lp("P"), 1000 + hp(v, a, (8000, 1000))), [F("P", MOKEY)], lp=(1000, 8000))
S("B131", "in battle, each turn", lambda v, a: a.hit + e("alive", n("P", "MZONE"), 1) + e("LP", lp("P"), 1000 + hp(v, a, (8000, 1000))) + ROUND + BATTLE + e("again", lp("P"), 1000 + 2 * hp(v, a, (8000, 1000))), [F("P", MOKEY, DEFENSE), F("F", OX)], lp=(1000, 8000))
S("B132", "over the monsters", lambda v, a: a.battle + e("part", lp("F"), 8000 - pct(1100, v)), [F("P", REFLECTION), F("F", BEWD, DEFENSE)])
S("B132", "an empty field", lambda v, a: a.battle + e("all of it", lp("F"), 8000 - 1100 - 750), [F("P", REFLECTION), F("P", THUNDERBALL)])
S("B133", "the strongest", lambda v, a: special("P", REFLECTION) + e("weaker", atk("F", BEWD), 3000 - v) + e("the other", atk("F", OX), 1700) + special("P", REFLECTION) + e("once a turn", atk("F", BEWD), 3000 - v), [F("F", BEWD), F("F", OX)])
S("B134", "a flip", lambda v, a: a.main + "T.flip(%d)\n" % STATUE + e("one gone", n("F", "SZONE"), 1) + e("burnt", lp("F"), 8000 - v) + "T.flip(%d)\n" % SOLDIER + e("once a turn", lp("F"), 8000 - v), [F("P", STATUE, SET), F("P", SOLDIER, SET), ("F", JAR, SZONE, SET), ("F", JAR, SZONE, SET)])
S("B134", "nothing to destroy", lambda v, a: a.main + "T.flip(%d)\n" % STATUE + e("burnt", lp("F"), 8000 - v), [F("P", STATUE, SET)])
S("B135", "a wall", lambda v, a: a.hit + e("alive, the other one falls", n("P", "MZONE"), 1) + e("burnt once", lp("F"), 8000 - v), [F("P", STATUE, DEFENSE), F("P", STATUE, DEFENSE), F("F", BEWD), F("F", BEWD)])
S("B135", "Attack Position, Set", lambda v, a: a.hit + e("nothing", lp("F"), 8000), [F("P", STATUE), F("P", STATUE, SET), F("F", BEWD), F("F", BEWD)])
# ---------------------------------------------------------------- families
S("B136", "each kill", lambda v, a: a.battle + e("grew", atk("P", OX), 1700 + v) + PASS + BATTLE + e("as the target too", atk("P", OX), 1700 + 2 * v), [F("P", OX), F("F", MOKEY), F("F", MOKEY)])
S("B137", "a Set wall", lambda v, a: a.hit + e("DEF", "Duel.GetFieldGroup($P,LOCATION_MZONE,0):GetFirst():GetDefense()", 2000 + v), [F("P", ELF, SET), F("F", GEMINI)])
S("B138", "one Spell a turn", lambda v, a: a.main + use(DIAN) + e("1000 + share", lp("P"), 2000 + hp(v, a, (8000, 1000))) + use(DIAN) + e("once", lp("P"), 3000 + hp(v, a, (8000, 1000))), [H("P", DIAN), H("P", DIAN)], lp=(1000, 8000))
S("B139", "a Tribute comes back", lambda v, a: a.main + summon(BEWD) + e("one of two", n("P", "HAND", OX) + "+" + n("P", "HAND", ELF), 1), [H("P", BEWD), F("P", OX), F("P", ELF)])
S("B139", "times per duel", lambda v, a: a.main + "".join(run("T.hand($P,%d) Duel.SendtoGrave(Duel.GetFieldGroup($P,LOCATION_MZONE,0),REASON_RULE)" % SKULL) + run("T.field($P,%d)" % MOKEY) + run("H=T.n($P,LOCATION_HAND,%d)" % MOKEY) + summon(SKULL) + e("time %d" % i, n("P", "HAND", MOKEY) + "-H", 1 if i <= v else 0) + ROUND for i in range(1, 4)))
S("B140", "to the GY", lambda v, a: run("Duel.SendtoGrave(Duel.GetFieldGroup($P,LOCATION_HAND,0),REASON_EFFECT)") + e("v", lp("F"), 8000 - v) + destroy("P", OX) + e("once a turn", lp("F"), 8000 - v) + PASS + run("T.grave($F,%d)" % OX) + run("T.grave($P,%d)" % DIAN) + e("no others", lp("F"), 8000 - v) + destroy("P", ELF) + e("next turn", lp("F"), 8000 - 2 * v), [H("P", OX), F("P", OX), F("P", ELF)])
S("B141", "echo", lambda v, a: a.main + burn("F", 1000) + use(HINOTAMA) + PASS + e("share of both", lp("F"), 8000 - 1500 - pct(1500, v)) + PASS + e("only that turn", lp("F"), 8000 - 1500 - pct(1500, v)), [H("P", HINOTAMA)], owners=(0,))
S("B141", "not battle, not their own", lambda v, a: a.battle + e("hit and H01", lp("F"), 8000 - 1700 - 500) + PASS + e("only H01", lp("F"), 8000 - 1700 - 1000), [F("P", OX)], foes=[("H01", 500)], owners=(0,))

# ---------------------------------------------------------------- the pool, second part
S("B48", "first turns", lambda v, a: a.main + "".join(EMPTY + ROUND + e("turn %d" % i, n("P", "HAND"), 2 if i <= v else 1) for i in range(2, 7)))
S("B58", "attacks with its DEF", lambda v, a: a.battle + e("2000", lp("F"), 6000), [F("P", ELF, DEFENSE), F("P", OX, SET)], tiers=(0,))
S("B59", "their attacker weakens", lambda v, a: a.hit + e("ATK", atk("F", BEWD), 3000 - v) + PASS + e("for good", atk("F", BEWD), 3000 - v), [F("P", ELF, SET), F("F", BEWD)])
S("B59", "before the damage", lambda v, a: a.hit + e("alive", n("P", "MZONE"), 1), [F("P", ELF, DEFENSE), F("F", BEWD)], tiers=(3,), v=1000)
S("B59", "Attack Position", lambda v, a: a.hit + e("as before", atk("F", BEWD), 3000), [F("P", ELF), F("F", BEWD)])
S("B60", "DEF and flips", lambda v, a: a.main + e("DEF", dfn("P", ELF), 2000 + v) + e("not in Attack Position", dfn("P", GEMINI), 900) + "T.flip(%d)\n" % OX + e("ATK", atk("P", OX), 1700 + v) + PASS + e("this turn", atk("P", OX), 1700), [F("P", ELF, DEFENSE), F("P", GEMINI), F("P", OX, SET)])
S("B61", "Traps at the start", lambda v, a: e("Set", n("P", "SZONE"), v) + e("face-down", "Duel.GetFieldGroup($P,LOCATION_SZONE,0):FilterCount(Card.IsFacedown,nil)", v) + e("theirs", n("F", "SZONE"), 0), decks=([OX] * 15 + [JAR] * 5,) * 2)
S("B61", "a Deck without Traps", lambda v, a: e("none", n("P", "SZONE"), 0), decks=([OX] * 20,) * 2)
S("B62", "a Spell strengthens", lambda v, a: a.main + use(DIAN) * 4 + e("ATK", atk("P", OX), 1700 + 500 * v) + e("DEF", dfn("P", OX), 1000 + 500 * v) + ROUND + use(DIAN) + e("again", atk("P", OX), 2200 + 500 * v), [F("P", OX), F("P", ELF, SET)] + [H("P", DIAN)] * 5)
S("B63", "a Trap burns", lambda v, a: a.main + use(JAR) + e("share of the start", lp("F"), 1000 - pct(1000, v)) + a.foe * 0 + PASS + e("once", lp("F"), 1000 - pct(1000, v)), [("P", JAR, SZONE, SET)], lp=(8000, 1000))
S("B64", "Spells and Traps", lambda v, a: a.main + use(DIAN) + use(JAR) + e("twice", dfn("P", OX), 1000 + 2 * v) + PASS + e("the next turn", dfn("P", OX), 1000 + 2 * v) + PASS + e("over", dfn("P", OX), 1000), [F("P", OX), H("P", DIAN), ("P", JAR, SZONE, SET)])
# ---------------------------------------------------------------- the whole field
S("F05", "battle damage", lambda v, a: a.battle + e("mine", lp("F"), 8000 - pct(1700, 100 + v)) + burn("F", 100) + e("not effects", lp("F"), 7900 - pct(1700, 100 + v)), [F("P", OX)])
S("F05", "theirs too", lambda v, a: a.hit + e("theirs", lp("P"), 8000 - pct(1700, 100 + v)), [F("F", OX)])
S("F06", "battle damage", lambda v, a: a.battle + e("mine", lp("F"), 8000 - pct(1700, 100 - v)), [F("P", OX)])
S("F06", "theirs too", lambda v, a: a.hit + e("theirs", lp("P"), 8000 - pct(1700, 100 - v)), [F("F", OX)])
S("F07", "the turn player heals", lambda v, a: e("turn 1", "T.lp(0)", 1000 + v) + PASS + e("turn 2", "T.lp(1)", 1000 + v) + PASS + e("turn 3", "T.lp(0)", 1000 + 2 * v), lp=(1000, 1000))
S("F08", "less DEF", lambda v, a: e("mine", dfn("P", ELF), 2000 - v) + e("theirs", dfn("F", ELF), 2000 - v) + e("Attack Position", dfn("P", STATUE), 1400), [F("P", ELF, DEFENSE), F("F", ELF, DEFENSE), F("P", STATUE)])
S("F09", "the turn player loses", lambda v, a: e("turn 1", "T.lp(0)", 8000 - pct(8000, v)) + PASS + e("turn 2", "T.lp(1)", 8000 - pct(8000, v)) + e("and not the other", "T.lp(0)", 8000 - pct(8000, v)))
S("F10", "one a turn", lambda v, a: PASS + e("one", atk("P", BEWD) + "+" + atk("F", BEWD), 6000 - v) + PASS + e("each turn", atk("P", BEWD) + "+" + atk("F", BEWD), 6000 - 2 * v), [F("P", BEWD), F("F", BEWD)])
S("F11", "big ones", lambda v, a: e("mine", atk("P", BEWD), 3000 + v) + e("theirs", atk("F", SKULL), 2500 + v) + e("small", atk("P", OX), 1700), [F("P", BEWD), F("F", SKULL), F("P", OX)])
S("F12", "all", lambda v, a: e("mine", atk("P", MOKEY), 300 + v) + e("theirs", atk("F", SKULL), 2500 + v), [F("P", MOKEY), F("F", SKULL)])
# ---------------------------------------------------------------- harm
S("H01", "each turn", lambda v, a: a.main + e("once", lp("P"), 8000 - v) + PASS + e("not at theirs", lp("P"), 8000 - v) + PASS + e("again", lp("P"), 8000 - 2 * v))
S("H02", "less ATK", lambda v, a: e("mine", atk("P", OX), 1700 - v) + e("theirs", atk("F", OX), 1700), [F("P", OX), F("F", OX)])
S("H03", "more battle damage", lambda v, a: a.hit + e("hit", lp("P"), 8000 - pct(1700, 100 + v)) + burn("P", 100) + e("not effects", lp("P"), 7900 - pct(1700, 100 + v)), [F("F", OX)])
S("H05", "less healing", lambda v, a: gain("P", 1000) + e("less", lp("P"), 2000 - pct(1000, v)) + gain("F", 100) + e("theirs", lp("F"), 5100), lp=(1000, 5000))
S("H05", "near the maximum", lambda v, a: gain("P", 1000) + e("never less than before", lp("P") + ">=7900", "true"), lp=(7900, 5000), owners=(0,))
S("H06", "own cards", lambda v, a: a.main + use(DIAN) + use(JAR) + e("two", lp("P"), 5000 - 2 * v) + PASS + use(DIAN) + e("not theirs", lp("P"), 5000 - 2 * v), [H("P", DIAN), ("P", JAR, SZONE, SET), H("F", DIAN)], lp=(4000, 8000))
S("H07", "own monsters", lambda v, a: destroy_all("P", "MZONE") + e("two", lp("P"), 8000 - 2 * v) + destroy_all("F", "MZONE") + e("not theirs", lp("P"), 8000 - 2 * v), [F("P", OX), F("P", ELF, SET), F("F", OX)])
S("H08", "at the start", lambda v, a: e("once", lp("P"), 8000 - v) + PASS + e("once only", lp("P"), 8000 - v))
S("H09", "no attacks", lambda v, a: e("mine", "T.mon($P,%d):IsHasEffect(EFFECT_CANNOT_ATTACK)~=nil" % OX, "true") + e("theirs", "T.mon($F,%d):IsHasEffect(EFFECT_CANNOT_ATTACK)~=nil" % OX, "false") + PASS * v + e("over", "T.mon($P,%d):IsHasEffect(EFFECT_CANNOT_ATTACK)~=nil" % OX, "false"), [F("P", OX), F("F", OX)])
S("H10", "own Summons", lambda v, a: a.main + summon(OX) + e("one", lp("P"), 8000 - v) + "T.flip(%d)\n" % ELF + e("a Flip Summon too", lp("P"), 8000 - (2 if FLIP_COUNTS else 1) * v) + special("P", MOKEY) + PASS + summon(OX) + e("no others", lp("P"), 8000 - (2 if FLIP_COUNTS else 1) * v), [H("P", OX), H("F", OX), F("P", ELF, SET)])
S("H12", "when attacking", lambda v, a: a.battle + e("less", lp("F"), 8000 - 1700 + v), [F("P", OX)])
S("H13", "mill", lambda v, a: a.main + run("G=%s D=%s" % (n("P", "GRAVE"), n("P", "DECK"))) + PASS + e("own Deck", "D-" + n("P", "DECK"), v))
S("H13", "a Deck with too few cards", lambda v, a: a.main + run("local g=Duel.GetFieldGroup($P,LOCATION_DECK,0) g:RemoveCard(g:GetFirst()) Duel.SendtoGrave(g,REASON_RULE)") + PASS + e("the last one", n("P", "DECK"), 0) + e("lives", lp("P"), 8000))
S("H14", "they heal", lambda v, a: a.foe + e("at their turn", lp("F"), 1000 + v) + e("not mine", lp("P"), 8000), lp=(8000, 1000))
S("H15", "own big ones", lambda v, a: e("mine", atk("P", BEWD), 3000 - v) + e("small", atk("P", OX), 1700) + e("theirs", atk("F", BEWD), 3000), [F("P", BEWD), F("P", OX), F("F", BEWD)])
S("H16", "more effect damage", lambda v, a: burn("P", 1000) + e("more", lp("P"), 8000 - pct(1000, 100 + v)) + burn("F", 1000) + e("theirs", lp("F"), 7000))
S("H17", "they are stronger", lambda v, a: e("theirs", atk("F", OX), 1700 + v) + e("mine", atk("P", OX), 1700), [F("P", OX), F("F", OX)])
S("H18", "an empty field", lambda v, a: a.main + e("burnt", lp("P"), 8000 - v) + run("T.field($P,%d)" % OX) + ROUND + e("not with a monster", lp("P"), 8000 - v))
# ---------------------------------------------------------------- signatures
S("S01", "Fairies in battle", lambda v, a: a.hit + e("v", lp("P"), 1000 + v) + destroy("P", MOKEY) + e("not by effects", lp("P"), 1000 + v), [F("P", MOKEY, DEFENSE), F("P", MOKEY, DEFENSE), F("F", OX)], lp=(1000, 8000), human_max=0)
S("S02", "Dinosaurs pierce", lambda v, a: a.battle + e("more", lp("F"), 8000 - 1400 - v), [F("P", URABY), F("F", MOKEY, DEFENSE)])
S("S02", "Attack Position", lambda v, a: a.battle + e("no more", lp("F"), 8000 - 1200), [F("P", URABY), F("F", MOKEY)])
S("S03", "two monsters", lambda v, a: a.battle + e("both stronger", lp("F"), 8000 - 1700 - 800 - 2 * v), [F("P", OX), F("P", ELF)])
S("S03", "alone", lambda v, a: a.battle + e("as it is", lp("F"), 6300), [F("P", OX)])
S("S04", "Dragons in Defense", lambda v, a: e("DEF", dfn("P", BEWD), 2500 + v) + e("Attack Position", dfn("P", LUSTER), 1600) + e("others", dfn("P", ELF), 2000), [F("P", BEWD, DEFENSE), F("P", LUSTER), F("P", ELF, DEFENSE)])
S("S05", "their new ones", lambda v, a: special("F", OX) + special("P", OX) + e("theirs", atk("F", OX), 1700 - v) + e("mine", atk("P", OX), 1700) + a.foe + summon(GEMINI) + e("Normal Summon", atk("F", GEMINI), 1900 - v), [H("F", GEMINI)])
S("S06", "not WATER", lambda v, a: e("mine", atk("P", OX), 1700 - v) + e("theirs", atk("F", OX), 1700 - v) + e("WATER", atk("P", HYOSUBE), 1500), [F("P", OX), F("F", OX), F("P", HYOSUBE)])
S("S07", "from the GY", lambda v, a: run("Duel.SpecialSummon(T.find($P,LOCATION_GRAVE,%d),0,$P,$P,false,false,POS_FACEUP_ATTACK)" % OX) + e("v", lp("F"), 8000 - v) + special("P", ELF) + e("not others", lp("F"), 8000 - v), [G("P", OX)])
S("S08", "face-down", lambda v, a: a.hit + e("held or hit", lp("F"), 8000 - max(0, 2000 - (1900 - v))) + PASS + e("only for that battle", atk("F", GEMINI), 1900), [F("P", ELF, SET), F("F", GEMINI)])
S("S09", "their backrow", lambda v, a: destroy_all("F", "SZONE") + e("two", lp("F"), 8000 - 2 * v) + destroy_all("P", "SZONE") + e("not mine", lp("F"), 8000 - 2 * v), [("F", JAR, SZONE, SET), ("F", JAR, SZONE, SET), ("P", JAR, SZONE, SET)])
S("S10", "a Machine a turn", lambda v, a: destroy("P", OVERDRIVE) + e("v", lp("F"), 8000 - v) + destroy("P", OVERDRIVE) + e("the first a turn", lp("F"), 8000 - v) + PASS + destroy("P", OVERDRIVE) + e("next turn", lp("F"), 8000 - 2 * v), [F("P", OVERDRIVE)] * 3)
S("S11", "own effects", lambda v, a: a.main + use(HINOTAMA) + e("more", lp("F"), 8000 - pct(500, 100 + v)) + a.foe * 0 + PASS + use(HINOTAMA) + e("not theirs", lp("P"), 7500), [H("P", HINOTAMA), H("F", HINOTAMA)])
S("S12", "a die", lambda v, a: PASS * 8 + e("some of four", "(%d-%s)%%%d" % (8000, lp("F"), v), 0) + e("not mine", lp("P"), 8000))
S("S14", "their Traps", lambda v, a: a.foe + use(JAR) + e("v", lp("F"), 8000 - v) + use(DIAN) + e("no Spells", lp("F"), 9000 - v), [("F", JAR, SZONE, SET), H("F", DIAN)], human_max=0)
S("S15", "their monsters", lambda v, a: destroy_all("F", "MZONE") + e("two", lp("F"), 8000 - 2 * v) + destroy_all("P", "MZONE") + e("not mine", lp("F"), 8000 - 2 * v), [F("F", OX), F("F", ELF), F("P", OX)])
S("S16", "after battle", lambda v, a: a.hit + e("weaker", atk("F", GEMINI), 1900 - v) + e("not mine", atk("P", ELF), 800), [F("P", ELF, DEFENSE), F("F", GEMINI)])
S("S17", "own Traps", lambda v, a: a.main + use(JAR) + e("v", lp("F"), 8000 - v) + use(DIAN) + e("no Spells", lp("F"), 8000 - v), [("P", JAR, SZONE, SET), H("P", DIAN)])
S("S18", "less battle damage", lambda v, a: a.hit + e("less", lp("P"), 8000 - pct(1700, 100 - v)), [F("F", OX)])
S("S19", "own Spells", lambda v, a: a.main + use(DIAN) + e("v", lp("F"), 8000 - v) + PASS + use(DIAN) + e("not theirs", lp("F"), 9000 - v), [H("P", DIAN), H("F", DIAN)], human_max=0)
S("S20", "Levels in the hand", lambda v, a: e("Level 8", "T.find($P,LOCATION_HAND,%d):GetLevel()" % BEWD, 8 - v) + e("Level 4", "T.find($P,LOCATION_HAND,%d):GetLevel()" % OX, 4) + e("on the field", "T.mon($P,%d):GetLevel()" % BEWD, 8), [H("P", BEWD), H("P", OX), F("P", BEWD)])
S("S21", "own big ones", lambda v, a: special("P", BEWD) + e("v", lp("F"), 8000 - v) + special("P", OX) + special("F", BEWD) + e("no others", lp("F"), 8000 - v))
S("S22", "below half", lambda v, a: EMPTY + setlp("P", 4000) + e("half is not below", n("P", "HAND"), 0) + setlp("P", 3999) + e("draws", n("P", "HAND"), v) + setlp("P", 100) + e("once", n("P", "HAND"), v))
S("S23", "one of theirs", lambda v, a: a.foe + e("one of two", atk("F", BEWD) + "+" + atk("F", SKULL), 5500 - v) + PASS + e("this turn", atk("F", BEWD) + "+" + atk("F", SKULL), 5500), [F("F", BEWD), F("F", SKULL), F("P", OX)])
S("S24", "their turns", lambda v, a: a.foe + e("a share", lp("F"), 8000 - pct(8000, v)) + PASS + e("not at mine", lp("F"), 8000 - pct(8000, v)))
# ---------------------------------------------------------------- growing ones and prices
S("B142", "each kill, all of mine", lambda v, a: e("so far", atk("P", ELF), 800 + 30) + a.battle + e("one more", atk("P", ELF), 800 + 30 + v), [F("P", OX), F("P", ELF, DEFENSE), F("F", MOKEY)], owners=(0,), n=30)
S("B144", "burns what it has", lambda v, a: use(DIAN) + e("50", lp("F"), 7950) + use(DIAN) + e("50 + v", lp("F"), 7900 - v), [H("P", DIAN), H("P", DIAN)], owners=(0,), n=50)
S("B145", "souls", lambda v, a: destroy_all("P", "MZONE") + ROUND + run("T.field($P,%d)" % OX) + BATTLE + e("19 + 1", lp("F"), 8000 - pct(1700, 100 + 2 * v)), [F("P", ELF)], owners=(0,), n=19)
S("B146", "at once", lambda v, a: a.main + "T.sset(%d)\n" % JAR + run("H=%s" % n("P", "HAND")) + use(JAR) + e("drew", n("P", "HAND") + "-H", 1), [H("P", JAR)], tiers=(0,))
S("B147", "two cards for LP", lambda v, a: EMPTY + PASS + PASS + e("two", n("P", "HAND"), 2) + e("price", lp("P"), 8000 - (1 if a.p else 2) * hp(v, a)))
S("B147", "never the last LP", lambda v, a: setlp("P", 5) + ROUND + e("one left", lp("P"), 1))
S("B148", "ATK and no healing", lambda v, a: e("ATK", atk("P", OX), 1700 + v) + gain("P", 500) + e("none", lp("P"), 1000) + gain("F", 500) + e("they can", lp("F"), 5500), [F("P", OX)], lp=(1000, 5000))
S("B148", "a heal that is none sets off nothing", lambda v, a: gain("P", 500) + e("no burn", lp("F"), 5000) + e("no ATK", atk("P", MOKEY), 300 + v), [F("P", MOKEY)], lp=(1000, 5000), more=[("B130", 200), ("B153", 100), ("B67", 100), ("B01", 10)])
S("B149", "both ways", lambda v, a: a.battle + e("dealt", lp("F"), 8000 - pct(1700, 100 + v)) + PASS + e("so far", lp("P"), 8000), [F("P", OX)])
S("B149", "taken", lambda v, a: a.hit + e("half more", lp("P"), 8000 - 2550), [F("F", OX)])
S("B150", "the price", lambda v, a: a.main + summon(OX) + e("free", lp("P"), 8000) + summon(ELF) + "T.mset(%d)\n" % MOKEY + e("two paid", lp("P"), 8000 - 2 * hp(v, a)), [H("P", OX), H("P", ELF), H("P", MOKEY)])
S("B151", "Levels", lambda v, a: e("Level 8", "T.find($P,LOCATION_HAND,%d):GetLevel()" % BEWD, 8 - v) + e("Level 4", "T.find($P,LOCATION_HAND,%d):GetLevel()" % OX, 4) + (a.main + summon(SKULL) + e("no Tribute", n("P", "MZONE"), 1) if v >= 2 else ""), [H("P", BEWD), H("P", OX), H("P", SKULL)])
S("B152", "acts", lambda v, a: EMPTY + gain("P", 1) * (v - 1) + e("not yet", n("P", "HAND"), 0) + gain("P", 1) + e("one", n("P", "HAND"), 1), lp=(1000, 8000), more=[("B153", 100)], v=5, tiers=(3,))
S("B153", "share of a heal", lambda v, a: gain("P", 1000) + e("share", lp("F"), 8000 - pct(1000, v)) + gain("F", 100) + e("not theirs", lp("F"), 8100 - pct(1000, v)), lp=(1000, 8000), human_max=0)
S("B153", "ten a turn", lambda v, a: gain("P", 100) * 12 + e("ten", lp("F"), 8000 - 10 * pct(100, v)), lp=(1000, 8000))
S("B154", "heirs", lambda v, a: destroy("P", BEWD) + e("a share for each", atk("P", OX), 1700 + pct(3000, v)) + e("and", atk("P", ELF), 800 + pct(3000, v)) + e("not theirs", atk("F", OX), 1700), [F("P", BEWD), F("P", OX), F("P", ELF), F("F", OX)])
S("B155", "chance", lambda v, a: a.main + EMPTY + run("T.hand($P,%d) T.hand($P,%d)" % (DIAN, DIAN)) + use(DIAN) + e("back or not", n("P", "HAND", DIAN) + "+" + n("P", "GRAVE", DIAN), 2) + run("G=" + n("P", "GRAVE", DIAN)) + use(DIAN) + e("the second one goes", n("P", "GRAVE", DIAN) + "-G", 1), tiers=(3,))
S("B155", "always", lambda v, a: a.main + EMPTY + run("T.hand($P,%d)" % DIAN) + use(DIAN) + e("back", n("P", "HAND", DIAN), 1) + use(DIAN) + e("once a turn", n("P", "HAND", DIAN), 0), tiers=(3,), v=100)
S("B156", "a twin", lambda v, a: a.main + "".join(run("T.hand($P,%d) Duel.SendtoGrave(Duel.GetFieldGroup($P,LOCATION_MZONE,0),REASON_RULE)" % OX) + summon(OX) + e("time %d" % i, n("P", "MZONE", OX), 2 if i <= v else 1) + ROUND for i in range(1, 4)))
S("B156", "not big ones, not a full field", lambda v, a: a.main + summon(SKULL) + e("no twin", n("P", "MZONE"), 4) + ROUND + summon(OX) + e("no room", n("P", "MZONE"), 5) + e("no error", n("P", "MZONE", OX), 1), [H("P", SKULL), H("P", OX), F("P", MOKEY)] + [F("P", ELF)] * 3)
S("B157", "a quarter left", lambda v, a: e("not yet", atk("P", OX), 1700) + setlp("P", 2000) + e("ATK", atk("P", OX), 1700 + pct(1700, v)) + setlp("P", 2001) + e("above", atk("P", OX), 1700), [F("P", OX)])

# ---------------------------------------------------------------- sigils only enemies have (E..), their rage (R..): the enemy moves second
EGG, POLY, KURIBOH, CALL = 91512836, 24094653, 40640057, 97077563


def E(id, name, lua, cards=(), **kw):
    S(id, name, lua, cards, owners=(1,), **kw)


E("E01", "a used Spell", lambda v, a: use(DIAN) + e("theirs", n("P", "HAND", DIAN), 1) + use(HINOTAMA) + e("times a turn", n("P", "HAND", DIAN) + "+" + n("P", "HAND", HINOTAMA), min(v, 2)), [H("F", DIAN), H("F", HINOTAMA)])
E("E01", "a used Trap, no Equip Card", lambda v, a: EMPTY + run("T.hand($F,%d)" % AXE) + use(AXE) + e("stays", n("P", "HAND"), 0) + use(JAR) + e("the Trap goes", n("P", "HAND", JAR), 1), [F("F", OX), ("F", JAR, SZONE, SET)])
E("E02", "a copy", lambda v, a: summon(GEMINI) + e("copy", n("P", "MZONE", GEMINI), 1) + special("F", BEWD) + e("once a turn", n("P", "MZONE"), 1), [H("F", GEMINI)])
E("E02", "too weak", lambda v, a: summon(MOKEY) + e("only at the top", n("P", "MZONE"), 1 if v == 0 else 0), [H("F", MOKEY)])
E("E02", "a full field", lambda v, a: summon(GEMINI) + e("none", n("P", "MZONE"), 5), [H("F", GEMINI)] + [F("P", ELF)] * 5)
E("E03", "a share of their heal", lambda v, a: gain("F", 1000) + e("share", lp("P"), 1000 + pct(1000, v)) + gain("F", 1000) + e("the first a turn", lp("P"), 1000 + pct(1000, v)), lp=(1000, 1000))
E("E04", "locked", lambda v, a: PASS + PASS + run("Z=0 for tc in aux.Next(Duel.GetFieldGroup($F,LOCATION_HAND,0)) do if tc:IsSummonable(false,nil) then Z=Z+1 end end") + e("some are locked", "Z", 5 - v) + PASS + PASS, [H("F", OX)] * 3, decks=([OX] * 20,) * 2)
E("E05", "rises", lambda v, a: a.battle + e("on my side", n("P", "MZONE", OX), 1) + e("one a turn", n("P", "MZONE"), 3), [F("P", GEMINI), F("P", GEMINI), F("F", OX), F("F", OX)], tiers=(0,))
E("E05", "after a Token, without Main Phase 2", lambda v, a: a.battle.replace(BATTLE, SKIP_M2 + BATTLE) + e("on my side", n("P", "MZONE", OX), 1), [F("P", GEMINI), F("P", GEMINI), F("F", GOAT, DEFENSE), F("F", OX)], tiers=(0,))
E("E06", "a bomb", lambda v, a: PASS + e("gone", n("F", "MZONE"), 0) + e("cost", lp("F"), 8000 - pct(1700, v)), [F("F", OX)])
E("E06", "it attacked", lambda v, a: PASS + PASS + run("T.field($F,%d)" % OX) + PASS + PASS + BATTLE + PASS + e("stays", n("F", "MZONE"), 1), [])
E("E07", "sides", lambda v, a: PASS + ROUND * (v - 1) + e("theirs is here", n("P", "MZONE", BEWD), 1) + e("mine is there", n("F", "MZONE", MOKEY), 1) + PASS + e("back", n("P", "MZONE", MOKEY), 1), [F("P", MOKEY), F("P", ELF), F("F", BEWD), F("F", OX)])
E("E08", "their hand", lambda v, a: EMPTY + run("T.hand($F,%d) T.hand($F,%d)" % (OX, OX)) + e("two", atk("P", OX), 1700 + 2 * v), [F("P", OX)])
E("E09", "comes back", lambda v, a: burn("P", 99999) + e("share of the start", lp("P"), pct(8000, v)) + e("alive", lp("F"), 8000))
W("E09", "only once", "F", lambda v, a: burn("P", 99999) + burn("P", 99999), owners=(1,))
E("E10", "copies", lambda v, a: EMPTY + run("T.hand($F,%d) T.hand($F,%d) T.hand($F,%d)" % (DIAN, HINOTAMA, DIAN)) + use(DIAN) + use(HINOTAMA) + use(DIAN) + e("copies", n("P", "HAND"), min(3, v)) + e("the first", n("P", "HAND", DIAN), 1) + PASS + use(DIAN) + e("it works for them", lp("P"), 8500), human_max=0)
E("E11", "their strongest", lambda v, a: ROUND * (v - 1) + e("in the hand", n("F", "HAND", BEWD), 1) + e("the other", n("F", "MZONE", OX), 1), [F("F", BEWD), F("F", OX)])
E("E12", "a choice", lambda v, a: run("Z=0") + e("one of both", "(T.lp($F)==%d) ~= (T.count($P,LOCATION_HAND)==1)" % (8000 - pct(8000, v)), "true"))
E("E13", "mines", lambda v, a: e("in the Deck", n("F", "DECK", 76321376) + "+" + n("F", "GRAVE", 76321376) + "+" + n("P", "GRAVE", 76321376), v))
E("E13", "the last card is a mine", lambda v, a: run("local g=Duel.GetFieldGroup($F,LOCATION_DECK,0) local m=g:Filter(Card.IsCode,nil,76321376):GetFirst() g:RemoveCard(m) Duel.SendtoGrave(g,REASON_RULE)") + ROUND + e("price", "(8000-T.lp($F))%640", 0) + e("paid", lp("F") + "<8000", "true") + e("goes on", n("F", "DECK"), 0))
E("E14", "the wheel", lambda v, a: PASS + ROUND * 5 + e("goes on", lp("P"), 8000), [F("P", OX), F("F", ELF)] + [("F", JAR, SZONE, SET)] * 3)
E("E15", "from the 5th turn on", lambda v, a: PASS + ROUND * 3 + e("4th", atk("P", OX), 1700) + ROUND + e("5th", atk("P", OX), 1700 + v) + ROUND + e("6th", atk("P", OX), 1700 + 2 * v), [F("P", OX)])
E("E16", "only the strongest", lambda v, a: PASS * (v - 1) + e("one", "T.count(0,LOCATION_MZONE)+T.count(1,LOCATION_MZONE)", 1) + e("the strongest", n("F", "MZONE", BEWD), 1), [F("P", OX), F("P", ELF, SET), F("F", BEWD), F("F", OX)])
E("E17", "not in that turn", lambda v, a: special("F", OX) + e("new", "T.mon($F,%d):IsHasEffect(EFFECT_CANNOT_ATTACK)~=nil" % OX, "true") + e("old", "T.mon($F,%d):IsHasEffect(EFFECT_CANNOT_ATTACK)~=nil" % ELF, "false") + ROUND + e("later", "T.mon($F,%d):IsHasEffect(EFFECT_CANNOT_ATTACK)~=nil" % OX, "false"), [F("F", ELF)], tiers=(0,))
E("E18", "answers", lambda v, a: special("F", OX) + e("one", n("P", "MZONE"), 1 if v >= 4 else 0) + special("F", OX) + e("once a turn", n("P", "MZONE"), 1 if v >= 4 else 0) + PASS * 0, decks=([OX] * 20,) * 2)
E("E18", "Tribute Summon, not a Normal one", lambda v, a: summon(MOKEY) + e("none", n("P", "MZONE"), 0) + ROUND + summon(SKULL) + e("one", n("P", "MZONE"), 1), [H("F", MOKEY), H("F", SKULL)], decks=([GRAVEMAN] * 20,) * 2)
E("E19", "a replacement", lambda v, a: PASS + PASS + BATTLE + e("one", n("P", "MZONE", GRAVEMAN), 1) + e("Defense", "T.mon($P,%d):IsDefensePos()" % GRAVEMAN, "true"), [F("P", MOKEY), F("F", GEMINI)], decks=([GRAVEMAN] * 20,) * 2)
E("E20", "frozen", lambda v, a: PASS + PASS + BATTLE + e("hit", lp("P"), 6100) + PASS + PASS + e("frozen", "T.mon($F,%d):IsHasEffect(EFFECT_CANNOT_ATTACK)~=nil" % GEMINI, "true") + PASS + PASS + e("free", "T.mon($F,%d):IsHasEffect(EFFECT_CANNOT_ATTACK)~=nil" % GEMINI, "false") + BATTLE + e("hits again", lp("P"), 4200), [F("F", GEMINI)], tiers=(0,))
E("E21", "evened out", lambda v, a: setlp("P", pct(8000, v)) + e("not below", lp("F"), 8000) + setlp("P", pct(8000, v) - 2) + e("half each", lp("P") + "*2", 8000 + pct(8000, v) - 2) + e("the same", lp("P") + "-" + lp("F"), 0) + setlp("P", 100) + e("once", lp("P"), 100))
E("E22", "copies", lambda v, a: e("in the hand", n("P", "HAND", KOJIKOCY), v) + e("their Deck", n("F", "DECK"), 19), decks=([OX] * 20, [KOJIKOCY] * 20))
E("E23", "too many cards", lambda v, a: EMPTY + run("for i=1,%d do T.hand($F,%d) end" % (v, KOJIKOCY)) + PASS + e("one taken", n("P", "HAND", KOJIKOCY), 1) + PASS + EMPTY + run("for i=1,%d do T.hand($F,%d) end" % (v - 1, KOJIKOCY)) + PASS + e("one less", n("P", "HAND", KOJIKOCY), 0))
E("E24", "attacks", lambda v, a: PASS + PASS + BATTLE + e("as many", lp("P"), 8000 - 300 * v), [F("F", MOKEY)] * 5)
E("E25", "sentence", lambda v, a: PASS * 2 + e("second turn", n("F", "MZONE", BEWD), 1) + PASS * 2 + e("banished", n("F", "MZONE", BEWD), 0) + e("the other", n("F", "MZONE", OX), 1), [F("F", BEWD), F("F", OX)])
E("R01", "below half", lambda v, a: setlp("P", 4000) + e("not yet", atk("P", OX), 1700) + setlp("P", 3999) + e("ATK", atk("P", OX), 1700 + v) + e("one card gone", n("F", "ONFIELD"), 0) + e("nobody called", n("P", "MZONE"), 1), [F("P", OX), F("F", OX)])
E("R02", "both at once", lambda v, a: EMPTY + setlp("P", 1999) + e("ATK", atk("P", OX), 1700 + v) + e("one card", n("F", "ONFIELD"), 1) + e("draws", n("P", "HAND"), 2) + destroy("P", OX) + e("safe", n("P", "MZONE"), 1) + PASS + destroy("P", OX) + e("that turn", n("P", "MZONE"), 0), [F("P", OX), F("F", OX), F("F", OX)])
E("R03", "sets", lambda v, a: setlp("P", 3999) + e("Set", n("P", "SZONE"), v), decks=([JAR] * 20,) * 2)
E("R04", "heals", lambda v, a: setlp("P", 3999) + e("LP", lp("P"), 3999 + v))
E("R05", "draws", lambda v, a: EMPTY + setlp("P", 3999) + e("cards", n("P", "HAND"), v))
E("R06", "Goats", lambda v, a: setlp("P", 3999) + e("Tokens", n("P", "MZONE"), v))
# ---------------------------------------------------------------- laws: both sides
E("L01", "eggs", lambda v, a: PASS + PASS + BATTLE + e("theirs", n("P", "MZONE", EGG), 1) + PASS + e("grew", atk("P", EGG), 100 + v) + PASS + e("not at the other turn", atk("P", EGG), 100 + v), [F("P", MOKEY), F("F", GEMINI)])
E("L02", "tide", lambda v, a: PASS * (v - 2) + e("not yet", n("P", "MZONE") + "+" + n("F", "MZONE"), 4) + PASS + e("the weakest", n("P", "MZONE", MOKEY) + "+" + n("F", "MZONE", ELF), 0) + e("one each", n("P", "MZONE") + "+" + n("F", "MZONE"), 2), [F("P", MOKEY), F("P", OX), F("F", ELF), F("F", GEMINI)])
E("L03", "big ones", lambda v, a: e("ATK", atk("P", BEWD) + "+" + atk("F", SKULL), 5500 + 2 * v) + e("Level", "T.find($F,LOCATION_HAND,%d):GetLevel()" % BEWD, 7) + e("small", atk("P", OX), 1700), [F("P", BEWD), F("F", SKULL), F("P", OX), H("F", BEWD)])
E("L05", "back from the GY", lambda v, a: e("turn 1", n("F", "MZONE", OX), 1) + PASS + e("turn 2", n("P", "MZONE", SKULL), 1 if v >= 6 else 0), [G("F", OX), G("P", SKULL)])
E("L06", "Attack Position", lambda v, a: PASS + e("theirs", atk("F", OX), 1700 + v) + e("not the others", atk("P", OX), 1700) + e("Defense", atk("F", ELF), 800) + PASS + e("the others", atk("P", OX), 1700 + v), [F("P", OX), F("F", OX), F("F", ELF, DEFENSE)])
E("L07", "dice", lambda v, a: PASS * 11 + e("goes on", lp("P") + ">0", "true"), [F("P", OX), F("F", ELF)])
E("L08", "Traps at once", lambda v, a: setlp("F", 1000) + "T.sset(%d)\n" % JAR + use(JAR) + e("share of max", lp("F"), 1000 + pct(8000, v)), [H("F", JAR)])
E("L09", "walls", lambda v, a: PASS + PASS + "".join(BATTLE + e("wall %d" % i, lp("P"), 8000 if i <= v else 8000 - 1900) + PASS + PASS for i in range(1, v + 2)), [F("F", GEMINI)])
E("L10", "coins", lambda v, a: e("card or LP", "(T.count($F,LOCATION_HAND)==2) ~= (T.lp($F)==%d)" % (8000 - pct(8000, v)), "true"))
E("L11", "the price", lambda v, a: PASS + PASS + BATTLE + e("1600 + share of 300", lp("P"), 8000 - 1600 - pct(300, v)), [F("P", MOKEY), F("F", GEMINI)])
E("L12", "2400 and more", lambda v, a: destroy("P", SKULL) + destroy("P", OX) + e("one stays", n("P", "MZONE"), 1) + PASS + PASS + BATTLE + e("ATK", lp("P"), 8000 - 500 - v), [F("P", SKULL), F("P", OX), F("F", BEWD)])
E("L13", "a Polymerization that works", lambda v, a: e("both", n("P", "HAND", POLY) + "+" + n("F", "HAND", POLY), 2) + e("mine can be used", "T.find($F,LOCATION_HAND,%d):GetActivateEffect():IsActivatable($F,true,true)" % POLY, "true"))
E("L14", "Spells draw", lambda v, a: EMPTY + run("for i=1,3 do T.hand($F,%d) end" % DIAN) + use(DIAN) * 3 + e("cards", n("F", "HAND"), v) + PASS + EMPTY + run("T.hand($P,%d)" % DIAN) + use(DIAN) + e("theirs too", n("P", "HAND"), 1))
E("L15", "less LP", lambda v, a: e("equal", atk("P", OX) + "+" + atk("F", OX), 3400) + setlp("F", 100) + e("mine", atk("F", OX), 1700 + v) + e("theirs", atk("P", OX), 1700), [F("P", OX), F("F", OX)])
E("L16", "a new hand", lambda v, a: PASS * (v - 2) + EMPTY + run("for i=1,3 do T.hand($F,%d) end T.hand($P,%d)" % (KOJIKOCY, KOJIKOCY)) + PASS + e("as many", n("F", "HAND") + "+" + n("P", "HAND"), 5) + e("other cards", n("F", "DECK", KOJIKOCY) + "+" + n("P", "DECK", KOJIKOCY) + ">0", "true"), decks=([OX] * 20,) * 2)
# ---------------------------------------------------------------- powers of the bosses
E("X01", "cocoon", lambda v, a: PASS + e("laid", n("P", "MZONE", 40240595), 1) + ROUND * (v - 1) + e("still", n("P", "MZONE", 40240595), 1) + ROUND + e("hatched", n("P", "MZONE", 14141448), 1) + ROUND * (3 + v) + e("the second one", n("P", "MZONE", 48579379), 1), deck=40)
E("X01", "broken", lambda v, a: PASS + destroy_all("P", "MZONE") + ROUND + e("a turn of rest", n("P", "MZONE"), 0) + ROUND + e("a new one", n("P", "MZONE", 40240595), 1))
E("X02", "tsunami", lambda v, a: PASS + ROUND * 2 + e("two go", n("F", "MZONE"), 2) + e("the strong one stays", n("F", "MZONE", BEWD), 1), [F("F", BEWD), F("F", MOKEY), F("F", ELF), F("F", MOKEY)])
E("X03", "meteor", lambda v, a: PASS + ROUND * 2 + e("strongest", n("F", "MZONE", BEWD), 0) + e("others", n("F", "MZONE"), 1) + e("LP", lp("F"), 8000 - pct(8000, v)), [F("F", BEWD), F("F", MOKEY)])
E("X03", "only Set monsters", lambda v, a: PASS + ROUND * 2 + e("one", n("F", "MZONE"), 1) + e("LP", lp("F"), 8000 - pct(8000, v)), [F("F", ELF, SET), F("F", MOKEY, SET)])
E("X03", "an empty field", lambda v, a: PASS + ROUND * 2 + e("LP", lp("F"), 8000 - pct(8000, 2 * v)))
E("X04", "mirage", lambda v, a: PASS + PASS + "".join(BATTLE + e("attack %d" % i, n("P", "MZONE"), 1 if i <= v else 0) + PASS + PASS for i in range(1, v + 2)), [F("P", ELF, DEFENSE), F("F", BEWD)])
E("X05", "FINAL", lambda v, a: PASS + ROUND * 4 + e("four", lp("F"), 8000) + PASS + e("five", lp("F"), 8000 - pct(8000, v)))
E("X06", "cannon", lambda v, a: PASS + ROUND + e("two", lp("F"), 8000) + destroy("P", OVERDRIVE) + ROUND + e("one lost", lp("F"), 8000) + ROUND + e("fires", lp("F"), 8000 - pct(8000, v)), [F("P", OVERDRIVE)] * 2)
E("X07", "sealed", lambda v, a: PASS + ROUND * 2 + e("away", n("F", "MZONE", BEWD), 0) + PASS + ROUND * (v - 1) + e("back", n("F", "MZONE", BEWD), 1), [F("F", BEWD), F("F", MOKEY)])
E("X08", "tablet", lambda v, a: use(DIAN) + e("Spell", lp("F"), 9000 - pct(8000, v)) + use(JAR) + e("no Trap yet", lp("F"), 9000 - pct(8000, v)) + ROUND + use(DIAN) + e("Spells are free now", lp("F"), 10000 - pct(8000, v)) + use(JAR) + e("Traps are not", lp("F"), 10000 - 2 * pct(8000, v)), [H("F", DIAN), H("F", DIAN), ("F", JAR, SZONE, SET), ("F", JAR, SZONE, SET)], human_max=0)
E("X09", "two doors", lambda v, a: EMPTY + ROUND + e("card or LP", "(T.count($F,LOCATION_HAND)==2) ~= (T.lp($F)==%d)" % (8000 - pct(8000, v)), "true"))
E("X10", "dice", lambda v, a: PASS + ROUND * 6 + e("theirs", lp("F"), 8000), [F("P", OX)])
E("X11", "phoenix", lambda v, a: PASS + PASS + "".join(BATTLE + PASS + e("time %d" % i, n("P", "MZONE", OX), 1 if i <= v else 0) + (e("ATK", atk("P", OX), 1700 + 500) if i <= v else "") + PASS for i in range(1, v + 2)), [F("P", OX), F("F", BEWD)], deck=40)
E("X12", "Blue-Eyes", lambda v, a: PASS + ROUND * (3 * v + 2) + e("as many", n("P", "MZONE", BEWD), v), deck=40)
E("X13", "Kuriboh", lambda v, a: PASS + PASS + "".join(BATTLE + e("hit %d" % i, lp("P"), 8000 if i <= v else 6100) + PASS + PASS for i in range(1, v + 2)), [F("F", GEMINI)])
E("X13", "small ones", lambda v, a: PASS + PASS + BATTLE + e("300", lp("P"), 7700), [F("F", MOKEY)])
E("X14", "gears", lambda v, a: PASS + BATTLE + e("ATK", lp("F"), 8000 - 1700 - v), [F("P", OX), ("F", MIRROR, SZONE, SET)])
E("X15", "saws", lambda v, a: PASS + e("equal: nobody", lp("P") + "+" + lp("F"), 8000 + 4000) + setlp("F", 7000) + PASS + e("a smaller share", lp("F"), 7000 - pct(8000, v)) + e("not the other", lp("P"), 4000), lp=(4000, 8000))
E("X16", "Heroes", lambda v, a: PASS + ROUND * 2 + e("one", n("P", "MZONE"), 1) + e("ATK", atk("P", 35809262), 2100 + v) + ROUND * 3 + e("two", n("P", "MZONE"), 2), deck=40)
E("X17", "Ojamas", lambda v, a: PASS + ROUND * 5 + e("at a time", n("F", "MZONE"), v) + run("H=T.lp($F)") + destroy_all("F", "MZONE") + e("price", "H-T.lp($F)", 300 * v), deck=40)
E("X17", "a place stays free", lambda v, a: PASS + ROUND + e("none", n("F", "MZONE"), 4), [F("F", OX)] * 4)
E("X18", "formula", lambda v, a: PASS + PASS + BATTLE + e("EARTH", atk("F", GEMINI), 1900 - v) + e("LIGHT", atk("F", ELF), 800), [F("P", MOKEY), F("F", GEMINI), F("F", ELF, DEFENSE)])
E("X19", "mask", lambda v, a: PASS + ROUND + e("ATK", atk("F", BEWD), 3000 - v) + e("others", atk("F", OX), 1700) + PASS + e("no attack", "T.mon($F,%d):IsHasEffect(EFFECT_CANNOT_ATTACK)~=nil" % BEWD, "true"), [F("F", BEWD), F("F", OX)])
E("X20", "scales", lambda v, a: PASS + e("two more", lp("F"), 8000 - pct(8000, 2 * v)) + PASS + e("not at their turn", lp("F"), 8000 - pct(8000, 2 * v)), [F("F", OX), F("F", ELF), ("F", JAR, SZONE, SET), F("P", OX)])
E("X21", "half a copy", lambda v, a: special("F", BEWD) + e("ATK", atk("P", BEWD), pct(3000, v)) + special("F", OX) + e("once a turn", n("P", "MZONE"), 1))
E("X22", "shadow", lambda v, a: EMPTY + gain("F", 1000) + e("share", lp("P"), 1000 + pct(1000, v)) + run("Duel.Draw($F,2,REASON_EFFECT)") + run("Duel.Draw($F,1,REASON_EFFECT)") + e("a card for a card, once", n("P", "HAND"), 1), lp=(1000, 1000))
E("X23", "seal", lambda v, a: PASS + ROUND * 3 + e("four", lp("F"), 8000) + ROUND + e("five", lp("F"), 8000 - pct(8000, v)) + e("all gone", n("F", "MZONE"), 0), [F("F", OX), F("F", ELF, SET), F("P", GEMINI, DEFENSE)])
E("X23", "a big hit", lambda v, a: PASS + ROUND + run("Duel.SetLP($P,8000)") + PASS + BATTLE + PASS + ROUND * 2 + e("one less", lp("F"), 8000) + ROUND + e("five", lp("F"), 8000 - pct(8000, v)), [F("F", GEMINI)])
E("X24", "pressure", lambda v, a: e("ATK", atk("P", OX), 1700 + 700) + e("DEF", dfn("P", OX), 1000 + 700) + e("not mine", atk("F", OX), 1700), [F("P", OX), F("F", OX)], n=700, tiers=(0,))
# ---------------------------------------------------------------- souls: the player


def P(id, name, lua, cards=(), **kw):
    S(id, name, lua, cards, owners=(0,), tiers=(0,), **kw)


P("P01", "below half", lambda v, a: EMPTY + setlp("P", 4000) + e("not yet", n("P", "HAND"), 0) + setlp("P", 3999) + e("cards", n("P", "HAND"), v) + setlp("P", 8000) + setlp("P", 100) + e("once", n("P", "HAND"), v))
P("P02", "coin", lambda v, a: e("heads or tails", "({[%d]=1,[%d]=1})[T.atk($P,%d)]" % (1700 + v, 1700 + v // 3, OX), 1) + PASS + e("this turn", atk("P", OX), 1700), [F("P", OX)])
P("P03", "Kaiba", lambda v, a: e("ATK", atk("P", BEWD), 3000 + v) + e("Level", "T.find($P,LOCATION_HAND,%d):GetLevel()" % SKULL, 5) + e("small", atk("P", OX), 1700), [F("P", BEWD), F("P", OX), H("P", SKULL)])
P("P04", "their backrow", lambda v, a: EMPTY + destroy_all("F", "SZONE") + e("one", n("P", "HAND"), 1) + destroy_all("P", "SZONE") + run("T.st($F,%d)" % JAR) + destroy_all("F", "SZONE") + e("a turn", n("P", "HAND"), 1), [("F", JAR, SZONE, SET)] * 2 + [("P", JAR, SZONE, SET)])
P("P05", "open", lambda v, a: e("public", "T.find($F,LOCATION_HAND,%d):IsPublic()" % OX, "true"), [H("F", OX)])
P("P06", "joins", lambda v, a: PASS + PASS + BATTLE + e("one", n("P", "MZONE", ELF), 1) + e("the first only", n("P", "MZONE"), 3), [F("P", GEMINI), F("P", GEMINI), F("F", ELF), F("F", ELF)])
P("P07", "sort", lambda v, a: PASS + PASS + e("goes on", n("P", "DECK"), 18))
P("P08", "thorns", lambda v, a: PASS + BATTLE + e("share", lp("F"), 8000 - pct(1700, v)), [F("F", OX)])
P("P09", "two friends", lambda v, a: PASS + PASS + e("heals", lp("P"), 1000 + 2 * pct(8000, v)) + destroy("P", OX) + ROUND + e("one is not enough", lp("P"), 1000 + 2 * pct(8000, v)), [F("P", OX), F("P", ELF)], lp=(1000, 8000))
P("P10", "Judai", lambda v, a: e("card", n("P", "HAND", POLY), 1) + special("P", 35809262) + e("ATK", atk("P", 35809262), 2100 + v))
P("P11", "the last hit", lambda v, a: EMPTY + setlp("P", 500) + burn("P", 9999) + e("1 LP", lp("P"), 1) + e("card", n("P", "HAND"), v))
P("P11", "in battle, with more battle damage", lambda v, a: EMPTY + setlp("P", 1500) + PASS + BATTLE + e("1 LP", lp("P"), 1) + e("goes on", lp("F"), 8000), [F("F", OX)], foes=[("F05", 125), ("B149", 140)])
W("P11", "only once", "F", lambda v, a: burn("P", 9999) + burn("P", 9999), owners=(0,), tiers=(0,))
P("P12", "the first one", lambda v, a: special("F", GEMINI) + e("weaker", atk("F", GEMINI), 1900 - v) + special("F", OX) + e("the second", atk("F", OX), 1700) + PASS + special("F", ELF) + e("each turn", atk("F", ELF), 800 - v))
P("P13", "weakest", lambda v, a: ROUND * (v - 1) + e("goes", n("F", "MZONE", MOKEY), 0) + e("the other", n("F", "MZONE"), 1), [F("F", MOKEY), F("F", BEWD)])
P("P14", "effects", lambda v, a: burn("F", 1000) + e("more", lp("F"), 8000 - pct(1000, 100 + v)) + burn("P", 1000) + e("not to me", lp("P"), 7000))
P("P15", "fewer cards", lambda v, a: e("turn 1", n("P", "HAND"), 2) + run("T.field($P,%d)" % OX) + ROUND + e("as many", n("P", "HAND"), 3), [F("F", OX)])
P("P16", "one more", lambda v, a: e("cards", n("P", "HAND"), 1 + v))
# ---------------------------------------------------------------- the new faces
S("S25", "Tribute Summon", lambda v, a: a.main + summon(SKULL) + e("v", lp("F"), 8000 - v) + special("P", BEWD) + e("no others", lp("F"), 8000 - v), [H("P", SKULL), F("P", MOKEY)])
S("S26", "Warriors, Fusions", lambda v, a: special("P", 35809262) + e("Fusion", atk("P", 35809262), 2100 + v) + e("Warrior", atk("P", KOJIKOCY), 1500 + v) + e("others", atk("P", OX), 1700), [F("P", KOJIKOCY), F("P", OX)])
S("S27", "Special Summon", lambda v, a: special("P", MOKEY) + e("weaker", atk("F", GEMINI), 1900 - v) + special("F", MOKEY) + e("not theirs", atk("F", GEMINI), 1900 - v), [F("F", GEMINI)])
S("S28", "Attributes", lambda v, a: e("three", atk("P", OX), 1700 + 3 * v), [F("P", OX), F("P", ELF), F("F", SOULS), F("F", GEMINI), F("F", SOLDIER, SET)])
S("S29", "more than mine", lambda v, a: e("weaker", atk("F", OX), 1700 - v) + special("P", MOKEY) + e("as many", atk("F", OX), 1700), [F("F", OX), F("F", ELF, SET), F("P", OX)])
S("S30", "heals", lambda v, a: a.main + e("v", lp("P"), 1000 + v) + PASS + e("own turns", lp("P"), 1000 + v), lp=(1000, 8000))
S("S31", "masked", lambda v, a: special("F", GEMINI) + e("weaker", atk("F", GEMINI), 1900 - v) + special("P", OX) + e("mine", atk("P", OX), 1700))
S("S32", "their Spells", lambda v, a: a.foe + use(DIAN) + e("v", lp("P"), 1000 + v) + PASS + use(DIAN) + e("not mine", lp("P"), 2000 + v), [H("F", DIAN), H("P", DIAN)], lp=(1000, 8000))
S("S33", "their monsters", lambda v, a: e("two", atk("P", OX), 1700 + 2 * v), [F("P", OX), F("F", OX), F("F", ELF, SET)])
S("S34", "Level 7", lambda v, a: a.battle + e("both", lp("F"), 8000 - 3000 - v - 2500), [F("P", BEWD), F("P", SKULL)])
S("S35", "Spellcasters", lambda v, a: e("mine", atk("P", ELF), 800 + v) + e("theirs", atk("F", ELF), 800) + e("others", atk("P", OX), 1700), [F("P", ELF), F("F", ELF), F("P", OX)])

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or any(w in c.name for w in wanted)]
    sys.exit(1 if report(settle(run_cases(cases))) else 0)
