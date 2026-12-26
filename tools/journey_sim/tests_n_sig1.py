"""The first 79 sigils of data/journey/environments.json (B01-B47, B65-B93, F01-F04): each at the lowest and the highest tier, for the
player and for the enemy, against what its text says; then the cases that once broke them.

  GOAT_SIM_LOCAL=1 python tools/journey_sim/tests_n_sig1.py [case name part ...]

The numbers come from environments.json, so a balance change needs no change here.
In the Lua of a case $P is the owner of the sigil and $F the other side. Player 0 is the human and moves first.
"""
import io
import json
import os
import sys

from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, REMOVED, ATTACK, DEFENSE, SET, ROOT

DEFS = {d["id"]: d for d in json.load(io.open(os.path.join(ROOT, "data", "journey", "environments.json"), encoding="utf-8"))["defs"]}
# vanilla monsters: name = code  # ATK/DEF Level Type Attribute
OX = 5053103  # 1700/1000 4 Beast-Warrior EARTH
ELF = 15025844  # 800/2000 4 Spellcaster LIGHT
SKULL = 70781052  # 2500/1200 6 Fiend DARK
MOKEY = 27288416  # 300/100 1 Fairy LIGHT
GEMINI = 69140098  # 1900/900 4 Spellcaster EARTH
GRAVEMAN = 32864  # 1200/900 3 Zombie DARK
SOLDIER = 5388481  # 1700/1150 4 Pyro FIRE
HYOSUBE = 2118022  # 1500/900 4 Aqua WATER
KAMAKIRI = 3134241  # 1500/800 4 Insect WIND
REFLECTION = 2863439  # 1100/1400 4 Winged Beast LIGHT
KOJIKOCY = 1184620  # 1500/1200 4 Warrior EARTH
MEISEI = 2468169  # 1100/900 3 Spellcaster DARK
LUSTER = 11091375  # 1900/1600 4 Dragon WIND
SOULS = 4920010  # 900/200 2 Fiend DARK
OVERDRIVE = 2311603  # 1600/1500 4 Machine EARTH
SHARK = 13429800  # 1600/800 4 Fish WATER
THUNDERBALL = 21817254  # 750/600 2 Thunder WIND
STATUE = 10262698  # 1100/1400 4 Rock EARTH
BEWD = 89631139  # 3000/2500 8 Dragon LIGHT
SERVANT = 32274490  # 300/200 1 Zombie DARK
KYONSHEE = 24530661  # 1750/1000 4 Zombie EARTH
MAN_EATER = 54652250  # Man-Eater Bug: FLIP
DIAN, HINOTAMA, OOKAZI, JAR, RAIGEKI, STORM = 84257639, 46130346, 19523799, 83968380, 12580477, 19613556
GOATS, JAMMER, MONSTER_REBORN = 73915051, 77414722, 83764718

PASS, BATTLE = "T.pass()\n", "T.battle()\n"
CASES = []


def e(name, expr, want):
    return "T.expect('%s',function() return %s end,%s)\n" % (name, expr, want)


def run(lua):
    return "T.run(function() %s end)\n" % lua


def value(id, tier, owner):
    d = DEFS[id]
    return (d.get("values_enemy") or d["values"] if owner else d["values"])[tier]


def pct(x, p):
    return x * p // 100


class At:
    """What a case needs to know about the owner: $P/$F and how to reach a moment of the duel."""

    def __init__(self, p):
        self.p = p
        self.main = PASS if p else ""  # the owner's first Main Phase
        self.foe = "" if p else PASS  # the Main Phase of the other side
        self.battle = PASS + BATTLE if p else PASS + PASS + BATTLE  # the owner's first Battle Phase, from the start
        self.hit = PASS + PASS + BATTLE if p else PASS + BATTLE  # the other side's first one


def put(text, p):
    return text.replace("$P", str(p)).replace("$F", str(1 - p))


def on_side(cards, p):
    return [((p if side == "P" else 1 - p), code, loc, pos) for side, code, loc, pos in cards]


def F(side, code, pos=ATTACK):
    return (side, code, MZONE, pos)


def H(side, code):
    return (side, code, HAND, SET)


def G(side, code):
    return (side, code, GRAVE, ATTACK)


def S(id, name, lua, cards=(), tiers=(0, 3), owners=(0, 1), more=(), foes=(), lp=(8000, 8000), human_max=8000, left=False, v=None, decks=None, n=None, **kw):
    """lua(v, at) -> steps. more/foes: other sigils (id, value) of the owner / of the other side. lp and decks: (owner, other side)."""
    for tier in tiers:
        for p in owners:
            val = value(id, tier, p) if v is None else v
            mine, theirs = [(id, val) if n is None else (id, val, [], n)] + list(more), list(foes)
            rules = [theirs, mine] if p else [mine, theirs]
            rules[0].append(("MAXLP", human_max) + (([1],) if left else ()))
            CASES.append(Case(f"{id} {name} T{tier} {'enemy' if p else 'player'}", put(lua(val, At(p)), p),
                              cards=on_side(cards(val) if callable(cards) else cards, p), rules0=rules[0], rules1=rules[1],
                              lp=lp[::-1] if p else lp, cap=(human_max, 0), decks=(decks[::-1] if p else decks) if decks else None, **kw))


def lp(side):
    return "T.lp($%s)" % side


def atk(side, code):
    return "T.atk($%s,%d)" % (side, code)


def dfn(side, code):
    return "T.def($%s,%d)" % (side, code)


def n(side, loc, code=None):
    return "T.n($%s,LOCATION_%s,%d)" % (side, loc, code) if code else "T.count($%s,LOCATION_%s)" % (side, loc)


def use(code):
    return "T.use(%d)\n" % code


def summon(code):
    return "T.summon(%d)\n" % code


def special(side, code, loc="T.token($%s,%d)"):
    return run("Duel.SpecialSummon(" + loc % (side, code) + ",0,$%s,$%s,true,true,POS_FACEUP_ATTACK)" % (side, side))


def destroy(side, code, reason="REASON_EFFECT"):
    return run("Duel.Destroy(T.mon($%s,%d),%s)" % (side, code, reason))


def setlp(side, x):
    return run("Duel.SetLP($%s,%d)" % (side, x))


SAVE = run("H=T.count($P,LOCATION_HAND) L=T.lp($P) M=T.lp($F)")

# ---------------------------------------------------------------- B01-B10, B13
S("B01", "heals", lambda v, a: a.main + e("share of max LP", lp("P"), 4000 + pct(4000 if a.p else 8000, v)) + PASS + e("not at the foe turn", lp("P"), 4000 + pct(4000 if a.p else 8000, v)), lp=(4000, 8000))
S("B01", "not over the max", lambda v, a: e("at the cap", lp("P"), 8000), owners=(0,), lp=(7990, 8000))
S("B02", "burns", lambda v, a: a.main + e("not yet", lp("F"), 6000) + PASS + e("burnt", lp("F"), 6000 - pct(6000, v)) + PASS + e("not at the foe End Phase", lp("F"), 6000 - pct(6000, v)), lp=(8000, 6000))
S("B02", "of the LP left", lambda v, a: a.main + setlp("F", 1000) + PASS + e("share of 1000", lp("F"), 1000 - pct(1000, v)), left=True)
S("B03", "less battle damage", lambda v, a: a.hit + e("hit", lp("P"), 8000 - pct(1900, 100 - v)), [F("F", GEMINI)])
S("B03", "not effects", lambda v, a: a.foe + use(HINOTAMA) + e("burnt", lp("P"), 7500), [H("F", HINOTAMA)])
S("B04", "less from Spells", lambda v, a: a.foe + use(HINOTAMA) + e("Spell", lp("P"), 8000 - pct(500, 100 - v)), [H("F", HINOTAMA)])
S("B04", "not sigils", lambda v, a: a.foe + PASS + e("Embers", lp("P"), 8000 - 800), foes=[("B02", 10)])
S("B05", "ATK", lambda v, a: e("mine", atk("P", OX), 1700 + v) + e("DEF", dfn("P", OX), 1000) + e("theirs", atk("F", GEMINI), 1900), [F("P", OX), F("F", GEMINI)])
S("B07", "attacks", lambda v, a: a.battle + e("direct", lp("F"), 8000 - 1700 - v) + e("over", atk("P", OX), 1700), [F("P", OX)])
S("B07", "not when attacked", lambda v, a: a.hit + e("200", lp("P"), 7800), [F("P", OX), F("F", GEMINI)])
S("B08", "kill heals", lambda v, a: a.battle + e("healed", lp("P"), 4000 + pct(4000 if a.p else 8000, v)), [F("P", OX), F("F", MOKEY)], lp=(4000, 8000))
S("B08", "as defender", lambda v, a: a.hit + e("healed", lp("P"), 4000 + pct(4000 if a.p else 8000, v)), [F("P", OX), F("F", MOKEY)], lp=(4000, 8000))
S("B08", "not theirs", lambda v, a: a.hit + e("only the hit", lp("P"), 3800), [F("P", OX), F("F", GEMINI)], lp=(4000, 8000))
S("B09", "kill burns", lambda v, a: a.battle + e("1400 + v", lp("F"), 8000 - 1400 - v), [F("P", OX), F("F", MOKEY)])
S("B09", "both destroyed", lambda v, a: a.battle + e("v", lp("F"), 8000 - v) + e("mine", lp("P"), 8000) + e("gone", n("P", "MZONE") + "+" + n("F", "MZONE"), 0), [F("P", OX), F("F", OX)])
S("B10", "destroyed", lambda v, a: a.hit + e("v", lp("F"), 8000 - v) + a.main * 0 + run("Duel.Destroy(Duel.GetFieldGroup($P,LOCATION_MZONE,0),REASON_EFFECT)") + e("2 more at once", lp("F"), 8000 - 3 * v),
  [F("P", MOKEY), F("P", ELF, DEFENSE), F("P", STATUE, SET), F("F", GEMINI)])
S("B10", "not theirs", lambda v, a: destroy("F", OX) + e("nothing", lp("F"), 8000), [F("F", OX)])
S("B13", "one more", lambda v, a: a.main + summon(OX) + summon(OX) + e("two", n("P", "MZONE"), 2) + e("no third", "T.find($P,LOCATION_HAND,%d):IsSummonable(false,nil)" % OX, "false"), [H("P", OX)] * 3)
S("B13", "Set and Summon", lambda v, a: a.main + "T.mset(%d)\n" % OX + summon(OX) + e("two", n("P", "MZONE"), 2) + e("no third", "T.find($P,LOCATION_HAND,%d):IsSummonable(false,nil) or T.find($P,LOCATION_HAND,%d):IsMSetable(false,nil)" % (OX, OX), "false"), [H("P", OX)] * 3)
S("B13", "how long", lambda v, a: a.main + (PASS + PASS) * min(v, 4) + summon(OX) + e("still one more", "T.find($P,LOCATION_HAND,%d):IsSummonable(false,nil)" % OX, "true" if v > 4 else "false"), [H("P", OX)] * 3)
S("B13", "not for the foe", lambda v, a: a.foe + summon(OX) + e("no", "T.find($F,LOCATION_HAND,%d):IsSummonable(false,nil)" % OX, "false"), [H("F", OX)] * 2)
# ---------------------------------------------------------------- the whole field
S("F01", "more burn", lambda v, a: a.main + use(HINOTAMA) + e("foe", lp("F"), 8000 - pct(500, 100 + v)) + PASS + (PASS if 0 else "") + use(HINOTAMA) + e("owner", lp("P"), 8000 - pct(500, 100 + v)), [H("P", HINOTAMA), H("F", HINOTAMA)])
S("F01", "not battle", lambda v, a: a.battle + e("1700", lp("F"), 6300), [F("P", OX)])
S("F02", "both attack harder", lambda v, a: a.battle + e("owner", lp("F"), 8000 - (1700 + v)), [F("P", OX)])
S("F02", "the foe too", lambda v, a: a.hit + e("foe", lp("P"), 8000 - (1700 + v)), [F("F", OX)])
S("F03", "big ones lose ATK", lambda v, a: e("mine", atk("P", SKULL), 2500 - v) + e("theirs", atk("F", BEWD), 3000 - v) + e("small", atk("P", OX), 1700), [F("P", SKULL), F("P", OX), F("F", BEWD)])
S("F04", "Special Summon", lambda v, a: special("P", OX) + e("owner pays", lp("P"), 8000 - v) + e("foe not", lp("F"), 8000) + special("F", OX) + e("foe pays", lp("F"), 8000 - v))
S("F04", "several at once", lambda v, a: run("for i=1,3 do Duel.SpecialSummonStep(T.token($P,%d),0,$P,$P,true,true,POS_FACEUP_ATTACK) end Duel.SpecialSummonComplete()" % OX) + e("one Summon", lp("P"), 8000 - v))
S("F04", "not a Normal Summon", lambda v, a: a.main + summon(OX) + e("free", lp("P"), 8000), [H("P", OX)])
# ---------------------------------------------------------------- B14-B24
S("B14", "start", lambda v, a: e("healed", lp("P"), 4000 + pct(4000 if a.p else 8000, v)), lp=(4000, 8000))
S("B15", "start", lambda v, a: e("hit", lp("F"), 8000 - v) + PASS + PASS + e("once", lp("F"), 8000 - v))
S("B16", "reflects battle damage", lambda v, a: a.hit + e("took", lp("P"), 6100) + e("gave", lp("F"), 8000 - pct(1900, v)), [F("F", GEMINI)])
S("B16", "not effects", lambda v, a: a.foe + use(HINOTAMA) + e("nothing", lp("F"), 8000), [H("F", HINOTAMA)])
S("B17", "reflects effects", lambda v, a: a.foe + use(HINOTAMA) + e("took", lp("P"), 7500) + e("gave", lp("F"), 8000 - pct(500, v)), [H("F", HINOTAMA)])
S("B17", "not battle", lambda v, a: a.hit + e("nothing", lp("F"), 8000), [F("F", GEMINI)])
S("B17", "not sigils", lambda v, a: a.foe + PASS + e("nothing", lp("F"), 8000), foes=[("B02", 10)])
S("B17", "both own it", lambda v, a: a.foe + use(HINOTAMA) + e("took", lp("P"), 7500) + e("gave, and nothing comes back", lp("F"), 8000 - pct(500, v)), [H("F", HINOTAMA)], foes=[("B17", 70)])
S("B18", "Spells heal", lambda v, a: a.main + use(DIAN) + e("1000 + share", lp("P"), 5000 + pct(4000 if a.p else 8000, v)) + PASS + use(DIAN) + e("not theirs", lp("P"), 5000 + pct(4000 if a.p else 8000, v)), [H("P", DIAN), H("F", DIAN)], lp=(4000, 8000))
S("B18", "not Traps", lambda v, a: a.main + "T.sset(%d)\n" % JAR + PASS + PASS + use(JAR) + e("no LP", lp("P"), 4000), [H("P", JAR)], lp=(4000, 8000))
S("B19", "Normal Summon", lambda v, a: a.foe + summon(OX) + e("v", lp("F"), 8000 - v) + PASS + summon(OX) + e("not mine", lp("P"), 8000), [H("F", OX), H("P", OX)])
S("B19", "flip", lambda v, a: a.foe + "T.flip(%d)\n" % OX + e("v", lp("F"), 8000 - v), [F("F", OX, SET)])
S("B19", "a Set is free", lambda v, a: a.foe + "T.mset(%d)\n" % OX + e("free", lp("F"), 8000) + special("F", OX) + e("Special Summon free", lp("F"), 8000), [H("F", OX)])
S("B20", "first one holds", lambda v, a: a.hit + e("one left", n("P", "MZONE"), 0) + e("one hit", lp("P"), 8000 - 2 * 1600), [F("P", MOKEY), F("F", GEMINI), F("F", GEMINI)])
S("B20", "one attack", lambda v, a: a.hit + e("alive", n("P", "MZONE"), 1) + PASS + PASS + BATTLE + e("again next turn", n("P", "MZONE"), 1), [F("P", MOKEY), F("F", GEMINI)])
S("B20", "Level", lambda v, a: a.hit + e("Level 4", n("P", "MZONE"), 1 if v >= 4 else 0), [F("P", OX), F("F", GEMINI)])
S("B20", "not effects", lambda v, a: destroy("P", MOKEY) + e("gone", n("P", "MZONE"), 0), [F("P", MOKEY)])
S("B21", "pierces", lambda v, a: a.battle + e("1600 + v", lp("F"), 8000 - 1600 - v), [F("P", OX), F("F", MOKEY, DEFENSE)])
S("B21", "a stronger wall", lambda v, a: a.battle + e("no damage", lp("F"), 8000) + e("mine", lp("P"), 7700), [F("P", OX), F("F", ELF, DEFENSE)])
S("B21", "attack position", lambda v, a: a.battle + e("1400", lp("F"), 6600), [F("P", OX), F("F", MOKEY)])
S("B21", "the foe does not", lambda v, a: a.hit + e("none", lp("P"), 8000), [F("P", MOKEY, DEFENSE), F("F", OX)])
S("B22", "no battle damage", lambda v, a: a.hit + e("turn %d" % (3 if a.p else 2), lp("P"), 8000 if v >= (3 if a.p else 2) else 6100), [F("F", GEMINI)])
S("B22", "over after v turns", lambda v, a: a.foe + (PASS + PASS) * ((v + (0 if a.p else 1)) // 2 if a.p else v // 2) + BATTLE + e("hit", lp("P"), 6100), [F("F", GEMINI)])
S("B22", "against piercing and bonus damage", lambda v, a: a.foe + PASS + PASS + BATTLE + e("still none", lp("P"), 8000), [F("P", MOKEY, DEFENSE), F("F", GEMINI)], tiers=(3,), foes=[("B21", 500), ("F05", 100)])
S("B23", "rescue", lambda v, a: a.main * 0 + (PASS if a.p else PASS + PASS) + e("from the Deck", n("P", "HAND", OX), v) + e("Level 6 never", n("P", "HAND", SKULL), 0) + e("only monsters", n("P", "HAND", DIAN), 0),
  owners=(1,), decks=([OX] * 5 + [SKULL] * 5 + [DIAN] * 5 + [MOKEY], [MOKEY] * 20))
S("B24", "last card", lambda v, a: a.main + run("Duel.SendtoGrave(Duel.GetFieldGroup($P,LOCATION_HAND,0),REASON_RULE) for i=1,%d do T.hand($P,%d) end" % (v, OX)) + PASS + e("drew", n("P", "HAND"), v + 1))
S("B24", "one more in hand", lambda v, a: a.main + run("Duel.SendtoGrave(Duel.GetFieldGroup($P,LOCATION_HAND,0),REASON_RULE) for i=1,%d do T.hand($P,%d) end" % (v + 1, OX)) + PASS + e("none", n("P", "HAND"), v + 1))

# ---------------------------------------------------------------- B25-B33
S("B25", "monsters in the GY", lambda v, a: e("three", atk("P", OX), 1700 + 3 * v) + e("theirs", atk("F", OX), 1700), [F("P", OX), F("F", OX)] + [G("P", MOKEY)] * 3 + [G("P", DIAN)] + [G("F", MOKEY)] * 2)
S("B26", "monsters on the field", lambda v, a: e("three, one Set", atk("P", OX), 1700 + 3 * v) + e("theirs", atk("F", OX), 1700), [F("P", OX), F("P", ELF), F("P", STATUE, SET), F("F", OX)])
S("B27", "behind", lambda v, a: e("even", atk("P", OX), 1700) + setlp("P", 7999) + e("behind", atk("P", OX), 1700 + v) + setlp("F", 100) + e("ahead", atk("P", OX), 1700), [F("P", OX)])
S("B28", "more monsters", lambda v, a: e("2 to 1", atk("F", BEWD), 3000 - v) + e("mine", atk("P", OX), 1700) + destroy("P", ELF) + e("even", atk("F", BEWD), 3000), [F("P", OX), F("P", ELF), F("F", BEWD)])
S("B29", "mills", lambda v, a: a.foe + e("theirs", n("F", "GRAVE"), v) + e("not mine", n("P", "GRAVE"), 0) + PASS + PASS + e("every turn", n("F", "GRAVE"), 2 * v))
S("B29", "an empty Deck", lambda v, a: a.foe + run("Duel.SendtoGrave(Duel.GetFieldGroup($F,LOCATION_DECK,0),REASON_RULE) for i=1,2 do T.deck($F,%d) end" % OX) + PASS + PASS + e("the last card is drawn or milled", n("F", "DECK"), 0), tiers=(3,), v=1)
S("B30", "Spell tax", lambda v, a: a.foe + use(DIAN) + e("theirs", lp("F"), 9000 - v) + PASS + use(DIAN) + e("not mine", lp("P"), 9000), [H("P", DIAN), H("F", DIAN)], human_max=20000)
S("B31", "protects", lambda v, a: "".join(run("Duel.Destroy(Duel.GetFieldGroup($P,LOCATION_SZONE,0):GetFirst(),REASON_EFFECT)") + e("try %d" % (i + 1), n("P", "SZONE"), 2 if i < v else 1) for i in range(v + 1))
  + PASS + run("Duel.Destroy(Duel.GetFieldGroup($P,LOCATION_SZONE,0):GetFirst(),REASON_EFFECT)") + e("next turn again", n("P", "SZONE"), 1), [("P", DIAN, SZONE, SET), ("P", JAR, SZONE, SET)])
S("B31", "Heavy Storm", lambda v, a: a.foe + use(STORM) + e("all stay", n("P", "SZONE"), 2), [("P", DIAN, SZONE, SET), ("P", JAR, SZONE, SET), H("F", STORM)])
S("B32", "small ones", lambda v, a: e("Level 4", atk("P", OX), 1700 + v) + e("Level 6", atk("P", SKULL), 2500) + e("theirs", atk("F", OX), 1700), [F("P", OX), F("P", SKULL), F("F", OX)])
S("B33", "big ones", lambda v, a: e("Level 4", atk("P", OX), 1700) + e("Level 6", atk("P", SKULL), 2500 + v) + e("theirs", atk("F", SKULL), 2500), [F("P", OX), F("P", SKULL), F("F", SKULL)])
# ---------------------------------------------------------------- attributes
S("B34", "DARK absorbs", lambda v, a: a.battle + e("part of 1100", atk("P", GRAVEMAN), 1200 + pct(1100, v)) + PASS + PASS + e("stays", atk("P", GRAVEMAN), 1200 + pct(1100, v)), [F("P", GRAVEMAN), F("F", REFLECTION)])
S("B34", "as defender", lambda v, a: a.hit + e("part of 1100", atk("P", GRAVEMAN), 1200 + pct(1100, v)), [F("P", GRAVEMAN), F("F", REFLECTION)])
S("B34", "only DARK", lambda v, a: a.battle + e("none", atk("P", OX), 1700), [F("P", OX), F("F", REFLECTION)])
S("B35", "LIGHT drains", lambda v, a: a.battle + e("part of 1100", lp("P"), 4000 + pct(1100, v)), [F("P", REFLECTION)], lp=(4000, 8000))
S("B35", "only LIGHT", lambda v, a: a.battle + e("none", lp("P"), 4000), [F("P", OX)], lp=(4000, 8000))
S("B35", "a wall", lambda v, a: a.hit + e("ELF 2000 against 1700", lp("P"), 4000 + pct(300, v)), [F("P", ELF, DEFENSE), F("F", OX)], lp=(4000, 8000))
S("B36", "FIRE burns", lambda v, a: a.battle + e("share and hit", lp("F"), 8000 - 1700 - pct(1700, v)) + PASS + BATTLE + e("defending: nothing", lp("F"), 8000 - 1700 - pct(1700, v)), [F("P", SOLDIER)])
S("B36", "only FIRE", lambda v, a: a.battle + e("hit", lp("F"), 6300), [F("P", OX)])
S("B37", "WATER", lambda v, a: e("DEF counts", atk("P", HYOSUBE), 1500 + pct(900, v)) + e("others", atk("P", OX), 1700) + e("theirs", atk("F", HYOSUBE), 1500), [F("P", HYOSUBE), F("P", OX), F("F", HYOSUBE)])
S("B38", "EARTH stands", lambda v, a: a.hit + e("alive", n("P", "MZONE"), 1) + e("ATK", atk("P", OX), 1700 + v) + e("DEF", dfn("P", OX), 1000 + v) + PASS + e("stays", atk("P", OX), 1700 + v), [F("P", OX), F("F", GEMINI)])
S("B38", "a second attack", lambda v, a: a.hit + e("alive only when it now holds", n("P", "MZONE"), 1), [F("P", OX), F("F", BEWD), F("F", GEMINI)], tiers=(0,), v=500)
S("B38", "a second big attack", lambda v, a: a.hit + e("gone", n("P", "MZONE"), 0), [F("P", OX), F("F", BEWD), F("F", BEWD)], tiers=(0,), v=500)
S("B38", "only EARTH", lambda v, a: a.hit + e("gone", n("P", "MZONE"), 0), [F("P", GRAVEMAN), F("F", GEMINI)])
S("B38", "when it attacks", lambda v, a: a.battle + e("alive", n("P", "MZONE"), 1) + e("ATK", atk("P", OX), 1700 + v), [F("P", OX), F("F", GEMINI)])
S("B39", "WIND blows", lambda v, a: a.main + summon(KAMAKIRI) + e("back in the hand", n("F", "SZONE"), 1) + e("ATK", atk("P", KAMAKIRI), 1500 + v) + special("P", KAMAKIRI) + e("once a turn", n("F", "SZONE"), 1) + PASS + PASS + special("P", LUSTER)
  + e("next turn", n("F", "SZONE"), 0) + e("only the new one", atk("P", LUSTER), 1900 + v), [H("P", KAMAKIRI), ("F", JAR, SZONE, SET), ("F", JAR, SZONE, SET)])
S("B39", "no Spell/Trap", lambda v, a: a.main + summon(KAMAKIRI) + e("ATK", atk("P", KAMAKIRI), 1500 + v), [H("P", KAMAKIRI)])
S("B39", "not mine", lambda v, a: a.main + summon(KAMAKIRI) + e("my Trap stays", n("P", "SZONE"), 1), [H("P", KAMAKIRI), ("P", JAR, SZONE, SET)])
# ---------------------------------------------------------------- tribes
S("B40", "Warriors", lambda v, a: a.main + summon(KOJIKOCY) + e("first", atk("P", KOJIKOCY), 1500 + v) + special("P", 58932615) + e("both", atk("P", KOJIKOCY), 1500 + 2 * v) + e("the new one", atk("P", 58932615), 1200 + v) + e("others", atk("P", OX), 1700)
  + special("F", KOJIKOCY) + e("theirs do not count", atk("P", KOJIKOCY), 1500 + 2 * v), [H("P", KOJIKOCY), F("P", OX)])
S("B41", "a Spell comes back", lambda v, a: run("T.grave($P,%d) T.grave($P,%d) T.grave($P,%d)" % (DIAN, DIAN, JAR)) + (PASS if a.p else PASS + PASS) + e("one", n("P", "HAND", DIAN), 1) + PASS + PASS + e("v times a duel", n("P", "HAND", DIAN), min(v, 2)) + e("no Trap", n("P", "HAND", JAR), 0), [F("P", MEISEI)])
S("B41", "no Spellcaster", lambda v, a: run("T.grave($P,%d)" % DIAN) + (PASS if a.p else PASS + PASS) + e("none", n("P", "HAND", DIAN), 0), [F("P", MEISEI, SET), F("P", OX)])
S("B42", "Dragons are lighter", lambda v, a: a.main + summon(BEWD) + e("Tributes", n("P", "GRAVE"), 2 if v < 2 else 1 if v < 4 else 0) + e("on the field again", "T.mon($P,%d):GetLevel()" % BEWD, 8), [H("P", BEWD), F("P", MOKEY), F("P", MOKEY)])
S("B43", "Fiends", lambda v, a: a.main + e("ATK", atk("P", SKULL), 2500 + v) + e("others", atk("P", OX), 1700) + e("price", lp("P"), 8000 - 2 * 240), [F("P", SKULL), F("P", SOULS), F("P", OX)])
S("B43", "never the last LP", lambda v, a: a.main + setlp("P", 100) + PASS + PASS + e("1 left", lp("P"), 1), [F("P", SKULL)])
S("B44", "Machines", lambda v, a: a.battle + e("both", lp("F"), 8000 - 2 * (1600 + pct(1600, v))) + e("over", atk("P", OVERDRIVE), 1600), [F("P", OVERDRIVE), F("P", OVERDRIVE), F("P", STATUE, DEFENSE)])
S("B45", "Beasts go on", lambda v, a: a.battle + e("killed", n("F", "GRAVE", MOKEY), min(3, v + 1)) + (e("then a direct one", lp("F"), 8000 - 1700) if v >= 3 else ""), [F("P", OX)] + [F("F", MOKEY, DEFENSE)] * 3)
S("B45", "each turn anew", lambda v, a: a.battle + PASS + PASS + BATTLE + e("killed", n("F", "GRAVE", MOKEY), min(4, 2 * (v + 1))), [F("P", OX)] + [F("F", MOKEY, DEFENSE)] * 4, tiers=(0,))
S("B45", "others not", lambda v, a: a.battle + e("one", n("F", "GRAVE", MOKEY), 1), [F("P", GEMINI)] + [F("F", MOKEY, DEFENSE)] * 3)
S("B46", "a Zombie rises", lambda v, a: destroy("P", GRAVEMAN) + destroy("P", SERVANT) + PASS + e("one of the two", n("P", "MZONE"), 1) + PASS + e("not the other one a turn later", n("P", "MZONE"), 1), [F("P", GRAVEMAN), F("P", SERVANT)])
S("B46", "Level", lambda v, a: destroy("P", KYONSHEE) + PASS + e("Level 4", n("P", "MZONE"), 1 if v >= 4 else 0), [F("P", KYONSHEE)])
S("B46", "in battle at the foe turn", lambda v, a: a.hit + PASS + e("back", n("P", "MZONE"), 1), [F("P", SERVANT), F("F", GEMINI)])
S("B65", "Sea weakens", lambda v, a: a.main + summon(HYOSUBE) + e("one of theirs", atk("F", BEWD), 3000 - v) + special("P", SHARK) + e("each Summon", atk("F", BEWD), max(0, 3000 - 2 * v)) + PASS + e("stays", atk("F", BEWD), max(0, 3000 - 2 * v)), [H("P", HYOSUBE), F("F", BEWD), F("F", OX, SET)])
S("B66", "the swarm calls", lambda v, a: a.main + summon(KAMAKIRI) + e("one more", n("P", "MZONE"), 2 if v >= 4 else 1) + special("P", KAMAKIRI) + e("not a Special Summon", n("P", "MZONE"), 3 if v >= 4 else 2), [H("P", KAMAKIRI)], decks=([KAMAKIRI] * 20, [MOKEY] * 20))
S("B66", "Level and Type", lambda v, a: a.main + summon(KAMAKIRI) + e("only the small insect", n("P", "MZONE", 58192742), 1), [H("P", KAMAKIRI)], decks=([OX] * 9 + [58192742] * 5 + [48579379] * 5, [MOKEY] * 20))
S("B67", "Fairies", lambda v, a: a.main + use(DIAN) + e("ATK", atk("P", MOKEY), 300 + v) + e("others", atk("P", OX), 1700) + PASS + use(DIAN) + e("not theirs", atk("P", MOKEY), 300 + v), [F("P", MOKEY), F("P", OX), H("P", DIAN), H("F", DIAN)], lp=(4000, 8000))
S("B67", "nothing gained", lambda v, a: use(DIAN) + e("at the maximum", atk("P", MOKEY), 300), [F("P", MOKEY), H("P", DIAN)], owners=(0,))
S("B68", "Sky", lambda v, a: a.battle + e("the rest of the hit and the share", lp("F"), 8000 - 450 - pct(300, v)), [F("P", THUNDERBALL), F("F", MOKEY)])
S("B68", "others not", lambda v, a: a.battle + e("hit", lp("F"), 6600), [F("P", OX), F("F", MOKEY)])
S("B69", "eruption", lambda v, a: a.main + PASS + e("the strongest", lp("F"), 8000 - pct(1700, v)) + PASS + e("only at my End Phase", lp("F"), 8000 - pct(1700, v)), [F("P", STATUE), F("P", SOLDIER), F("P", SKULL)])
S("B70", "Dragons pierce", lambda v, a: a.battle + e("1800 + v", lp("F"), 8000 - 1800 - v), [F("P", LUSTER), F("F", MOKEY, DEFENSE)])
S("B70", "others not", lambda v, a: a.battle + e("none", lp("F"), 8000), [F("P", OX), F("F", MOKEY, DEFENSE)])
S("B71", "Warriors grow", lambda v, a: a.battle + e("ATK", atk("P", KOJIKOCY), 1500 + v) + PASS + BATTLE + e("as defender", atk("P", KOJIKOCY), 1500 + 2 * v), [F("P", KOJIKOCY), F("F", MOKEY)] + ([F("F", MOKEY)]), tiers=(0, 3))
S("B72", "Spellcasters", lambda v, a: a.main + use(DIAN) + use(DIAN) + e("twice", atk("P", MEISEI), 1100 + 2 * v) + e("others", atk("P", OX), 1700) + PASS + e("over", atk("P", MEISEI), 1100), [F("P", MEISEI), F("P", OX), H("P", DIAN), H("P", DIAN)])
S("B72", "their Spells", lambda v, a: a.foe + use(DIAN) + e("none", atk("P", MEISEI), 1100), [F("P", MEISEI), H("F", DIAN)])
S("B73", "Fiends burn", lambda v, a: run("Duel.Destroy(Duel.GetFieldGroup($P,LOCATION_MZONE,0),REASON_EFFECT)") + e("two of three", lp("F"), 8000 - 2 * v), [F("P", SOULS), F("P", SKULL, SET), F("P", OX)])
S("B74", "Machines", lambda v, a: a.main + PASS + PASS + e("two turns", atk("P", OVERDRIVE), 1600 + 2 * v) + e("others", atk("P", OX), 1700), [F("P", OVERDRIVE), F("P", OX)])
S("B75", "the pack", lambda v, a: e("two others", atk("P", OX), 1700 + 2 * v) + e("not a Beast", atk("P", ELF), 800) + e("theirs", atk("F", OX), 1700), [F("P", OX), F("P", 32452818), F("P", 14015067), F("P", 15734813, SET), F("P", ELF), F("F", OX)])
S("B76", "a Zombie comes back", lambda v, a: (PASS if a.p else PASS + PASS) + e("Level 4", n("P", "MZONE", KYONSHEE), 1) + PASS + PASS + e("not with a monster", n("P", "GRAVE", KYONSHEE), 1) + destroy("P", KYONSHEE) + PASS + PASS + e("and again", n("P", "MZONE"), 1), [G("P", KYONSHEE), G("P", KYONSHEE), G("P", OX)])
S("B77", "each attack", lambda v, a: a.battle + e("two hits and two burns", lp("F"), 8000 - 1600 - 1500 - 2 * v), [F("P", SHARK), F("P", HYOSUBE)])
S("B78", "venom", lambda v, a: a.battle + e("ATK", atk("F", ELF), max(0, 800 - v)) + e("DEF", dfn("F", ELF), 2000 - v) + PASS + e("stays", dfn("F", ELF), 2000 - v), [F("P", KAMAKIRI), F("F", ELF, DEFENSE)])
S("B78", "attacked", lambda v, a: a.hit + e("ATK", atk("F", GEMINI), 1900 - v), [F("P", KAMAKIRI), F("F", GEMINI)])
S("B79", "psalm", lambda v, a: a.main + setlp("P", 1000) + PASS + PASS + e("two Fairies", lp("P"), 1000 + 160 * v), [F("P", MOKEY), F("P", 35565537), F("P", OX), F("P", MOKEY, SET)])
S("B80", "direct", lambda v, a: a.battle + e("more", lp("F"), 8000 - 750 - v), [F("P", THUNDERBALL)])
S("B80", "not against a monster", lambda v, a: a.battle + e("the rest", lp("F"), 7550), [F("P", THUNDERBALL), F("F", MOKEY)])
S("B80", "others not", lambda v, a: a.battle + e("hit", lp("F"), 6300), [F("P", OX)])
S("B81", "magma", lambda v, a: a.foe + e("two", lp("F"), 8000 - 2 * v) + PASS + e("not at my turn", lp("F"), 8000 - 2 * v), [F("P", STATUE), F("P", SOLDIER), F("P", OX), F("P", STATUE, SET)])
# ---------------------------------------------------------------- burn, flip, monarch, chaos
S("B82", "stronger and stronger", lambda v, a: a.main + "".join(use(HINOTAMA) for _ in range(4)) + e("four", lp("F"), 8000 - sum(pct(500, 100 + v * k) for k in (1, 2, 3, 3))) + PASS + PASS + use(HINOTAMA) + e("a new turn", lp("F"), 8000 - sum(pct(500, 100 + v * k) for k in (1, 2, 3, 3, 1))), [H("P", HINOTAMA)] * 5, owners=(0,))
S("B82", "sigils count", lambda v, a: PASS + e("Embers", lp("F"), 8000 - pct(800, 100 + v)), more=[("B02", 10)], owners=(0,))
S("B82", "not their own", lambda v, a: PASS + use(OOKAZI) + e("mine is hit as usual", lp("P"), 7200) + run("Duel.Damage($F,500,REASON_EFFECT)") + e("their own damage", lp("F"), 7500), [H("F", OOKAZI)], owners=(0,))
S("B83", "scald", lambda v, a: a.foe + "".join(use(DIAN) for _ in range(4)) + e("three times", lp("F"), 8000 + 4000 - 3 * v) + PASS + PASS + use(DIAN) + e("next turn again", lp("F"), 8000 + 5000 - 4 * v), [H("F", DIAN)] * 5, owners=(0,))
S("B84", "ashes", lambda v, a: SAVE + run("Duel.Damage($F,%d,REASON_EFFECT)" % (v - 1)) + e("not yet", n("P", "HAND") + "-H", 0) + run("Duel.Damage($F,1,REASON_EFFECT)") + e("one card", n("P", "HAND") + "-H", 1) + run("Duel.Damage($F,%d,REASON_EFFECT)" % v) + e("once", n("P", "HAND") + "-H", 1)
  + PASS + run("Duel.Damage($F,%d,REASON_EFFECT)" % v) + e("each turn", n("P", "HAND") + "-H", 2), owners=(0,))
S("B85", "ambush", lambda v, a: "T.flip(%d)\n" % OX + e("one gone", n("F", "MZONE"), 2) + "T.flip(%d)\n" % ELF + e("once a turn", n("F", "MZONE"), 2), [F("P", OX, SET), F("P", ELF, SET), F("F", GEMINI), F("F", GEMINI), F("F", STATUE, SET)], owners=(0,))
S("B85", "the limit", lambda v, a: "T.flip(%d)\n" % OX + e("3000 ATK", n("F", "MZONE"), 1 if v < 3000 else 0), [F("P", OX, SET), F("F", BEWD)], owners=(0,))
S("B86", "hides again", lambda v, a: PASS + e("Set", "Duel.GetFieldGroup($P,LOCATION_MZONE,0):FilterCount(Card.IsFacedown,nil)", min(v, 3)) + e("not the others", "T.mon($P,%d):IsFaceup()" % OX, "true"), [F("P", MAN_EATER)] * 3 + [F("P", OX)], owners=(0,))
S("B87", "secret letter", lambda v, a: run("Duel.SendtoGrave(Duel.GetFieldGroup($P,LOCATION_HAND,0),REASON_RULE) for i=1,%d do T.hand($P,%d) end" % (v, OX)) + "T.flip(%d)\n" % OX + e("drew", n("P", "HAND"), v + 1) + run("Duel.SendtoGrave(Duel.GetFieldGroup($P,LOCATION_HAND,0),REASON_RULE)") + "T.flip(%d)\n" % ELF + e("once a turn", n("P", "HAND"), 0),
  [F("P", OX, SET), F("P", ELF, SET)], owners=(0,))
S("B87", "too many cards", lambda v, a: run("Duel.SendtoGrave(Duel.GetFieldGroup($P,LOCATION_HAND,0),REASON_RULE) for i=1,%d do T.hand($P,%d) end" % (v + 1, OX)) + "T.flip(%d)\n" % OX + e("none", n("P", "HAND"), v + 1), [F("P", OX, SET)], owners=(0,))
S("B88", "decree", lambda v, a: summon(SKULL) + e("one Trap gone", n("F", "SZONE"), 1) + e("burn", lp("F"), 8000 - v), [H("P", SKULL), F("P", OX), ("F", JAR, SZONE, SET), ("F", JAR, SZONE, SET)], owners=(0,))
S("B88", "no Tribute", lambda v, a: summon(OX) + e("nothing", lp("F"), 8000), [H("P", OX)], owners=(0,))
S("B89", "throne", lambda v, a: SAVE + summon(SKULL) + e("ATK", atk("P", SKULL), 2500 + v) + e("drew", n("P", "HAND") + "-H", 0), [H("P", SKULL), F("P", OX)], owners=(0,))
S("B90", "Tribute Summon", lambda v, a: summon(BEWD) + e("two", lp("P"), 1000 + 160 * v), [H("P", BEWD), F("P", OX), F("P", ELF)], lp=(1000, 8000), owners=(0,))
S("B90", "Tribute Set", lambda v, a: "T.mset(%d)\n" % SKULL + e("one", lp("P"), 1000 + 80 * v), [H("P", SKULL), F("P", OX)], lp=(1000, 8000), owners=(0,))
S("B90", "Tributed for a cost", lambda v, a: run("Duel.Release(T.mon($P,%d),REASON_COST)" % OX) + e("one", lp("P"), 1000 + 80 * v), [F("P", OX)], lp=(1000, 8000), owners=(0,))
S("B91", "duality", lambda v, a: e("only LIGHT", atk("P", OX), 1700) + run("T.grave($P,%d)" % SOULS) + e("both", atk("P", OX), 1700 + v), [F("P", OX), G("P", MOKEY)], owners=(0,))
S("B92", "void", lambda v, a: run("Duel.Remove(Duel.GetFieldGroup($P,LOCATION_GRAVE,0),POS_FACEUP,REASON_EFFECT)") + e("two", lp("F"), 8000 - 2 * v) + run("Duel.Remove(Duel.GetFieldGroup($P,LOCATION_HAND,0),POS_FACEUP,REASON_EFFECT)") + e("three a turn", lp("F"), 8000 - 3 * v)
  + PASS + run("Duel.Remove(T.mon($P,%d),POS_FACEUP,REASON_EFFECT) Duel.Remove(T.mon($F,%d),POS_FACEUP,REASON_EFFECT)" % (OX, OX)) + e("a new turn, not theirs", lp("F"), 8000 - 4 * v), [G("P", OX), G("P", DIAN), H("P", OX), H("P", OX), F("P", OX), F("F", OX)], owners=(0,))
S("B93", "samsara", lambda v, a: run("for i=1,7 do Duel.Remove(T.grave($P,%d),POS_FACEUP,REASON_EFFECT) end Duel.Remove(T.grave($P,%d),POS_FACEUP,REASON_EFFECT)" % (OX, DIAN)) + PASS + e("not yet", n("P", "GRAVE", OX), 0) + PASS + e("back", n("P", "GRAVE", OX), v) + e("no Spell", n("P", "GRAVE", DIAN), 0), owners=(0,))

# ---------------------------------------------------------------- what once went wrong
#The winner of a duel that ends before the steps do: read from the LP after the last change.
WATCH = run("for _,code in ipairs({EVENT_DAMAGE,EVENT_RECOVER}) do local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) e:SetCode(code) "
            "e:SetOperation(function() Debug.Message('LP '..T.lp(0)..' '..T.lp(1)) end) Duel.RegisterEffect(e,0) end")


def W(id, name, winner, lua, cards=(), **kw):
    """The duel must end, and `winner` ('P' or 'F') must have won it."""
    before = len(CASES)
    S(id, name, lambda v, a: WATCH + lua(v, a), cards, **kw)
    for c in CASES[before:]:
        c.winner = (1 if c.name.endswith("enemy") else 0) ^ (winner == "F")


def settle(results):
    """Turns "the duel is over" into a check for the cases of W."""
    out = []
    for case, lines in results:
        want = getattr(case, "winner", None)
        if want is not None:
            last = [ln for ln in lines if ln.startswith("MSG LP ")][-1:]
            left = [int(x) for x in last[0].split()[2:]] if last else [0, 0]
            won = 0 if left[0] > 0 >= left[1] else 1 if left[1] > 0 >= left[0] else "nobody"
            over = any(ln.startswith("END win") for ln in lines)
            lines = [ln for ln in lines if not ln.startswith("END ")] + [f"MSG {'PASS' if over and won == want else 'FAIL'} winner: got {won if over else 'no end'} {left} want {want}", "END done"]
        out.append((case, lines))
    return out


W("B81", "burnt to 0: their Wellspring comes too late", "P", lambda v, a: setlp("F", 200) + PASS * 3, [F("P", STATUE)], tiers=(3,), owners=(0,), foes=[("B01", 10)])
W("B16", "a last hit is not thrown back", "F", lambda v, a: setlp("P", 500) + setlp("F", 300) + a.hit, [F("F", GEMINI)], tiers=(3,))
W("B17", "a last burn is not thrown back", "F", lambda v, a: a.foe + setlp("P", 100) + setlp("F", 100) + use(HINOTAMA), [H("F", HINOTAMA)], tiers=(3,))
W("B35", "a last hit of both sides", "P", lambda v, a: setlp("F", 100) + a.battle, [F("P", REFLECTION)], tiers=(3,), foes=[("B16", 80), ("B01", 10)])
S("B85", "without a limit, whatever the ATK", lambda v, a: "T.flip(%d)\n" % OX + e("gone", n("F", "MZONE"), 0), [F("P", OX, SET), F("F", BEWD)], owners=(0,), tiers=(3,), foes=[("X24", 250000)])
S("B31", "two of them last twice as long", lambda v, a: "".join(run("Duel.Destroy(Duel.GetFieldGroup($P,LOCATION_SZONE,0):GetFirst(),REASON_EFFECT)") for i in range(v + 2)) + e("still there", n("P", "SZONE"), 1)
  + run("Duel.Destroy(Duel.GetFieldGroup($P,LOCATION_SZONE,0):GetFirst(),REASON_EFFECT)") + e("used up", n("P", "SZONE"), 0), [("P", DIAN, SZONE, SET)], more=[("B31", 2)])
S("B20", "two of them hold two attacks", lambda v, a: a.hit + e("alive", n("P", "MZONE"), 1), [F("P", MOKEY), F("F", GEMINI), F("F", GEMINI)], more=[("B20", 4)])
S("B20", "with Bedrock", lambda v, a: a.hit + e("alive", n("P", "MZONE"), 1) + e("grew once", atk("P", OX), 1750), [F("P", OX), F("F", BEWD), F("F", BEWD)], more=[("B38", 50)], tiers=(3,))
S("B66", "a call that finds nothing is not used up", lambda v, a: a.main + summon(KAMAKIRI) + e("alone", n("P", "MZONE"), 1) + run("T.deck($P,%d)" % 58192742) + summon(KAMAKIRI) + e("now it comes", n("P", "MZONE"), 3), [H("P", KAMAKIRI)] * 2, more=[("B13", 99)], decks=([OX] * 20, [MOKEY] * 20))
MODS = [(OX, [("unyielding", 1)])]
for p in (0, 1):
    for name, sigils, hits, alive in (("one hit too many", [("B20", 4)], 3, 0), ("two hits", [("B20", 4)], 2, 1), ("three hits", [("B20", 4), ("B38", 50)], 3, 1)):
        CASES.append(Case(f"B20 {name} with Unyielding {'enemy' if p else 'player'}", put(At(p).hit + e("alive", n("P", "MZONE"), alive), p),
                          cards=on_side([F("P", "v1")] + [F("F", BEWD)] * hits, p), variants=MODS, rules0=[] if p else sigils, rules1=sigils if p else [], lp=(30000, 30000)))
SUMMONS = summon(OX) + summon(ELF) + summon(GEMINI)
NO_MORE = e("no more", "T.find($P,LOCATION_HAND,%d):IsSummonable(false,nil)" % MOKEY, "false")
FOUR = [H("P", OX), H("P", ELF), H("P", GEMINI), H("P", MOKEY)]
S("B13", "with the Law of the Sky", lambda v, a: a.main + SUMMONS + e("three", n("P", "MZONE"), 3) + NO_MORE + e("the second one", atk("P", ELF), 800 + 300), FOUR, tiers=(3,), foes=[("L04", 300)])
S("B13", "with Vanguard", lambda v, a: a.main + "T.use(V[1])\n" + SUMMONS + e("three", n("P", "MZONE"), 3) + NO_MORE, FOUR + [H("P", "v1")], tiers=(3,), variants=[(DIAN, [("vanguard", 1)])])
S("B150", "with all the others", lambda v, a: a.main + SUMMONS + summon(MOKEY) + e("four", n("P", "MZONE"), 4), FOUR, tiers=(3,), owners=(0,), more=[("B13", 99)], foes=[("L04", 300)])
S("L04", "both sides, every turn", lambda v, a: a.main + summon(OX) + summon(ELF) + NO_MORE + PASS + PASS + summon(GEMINI) + summon(MOKEY) + e("four", n("P", "MZONE"), 4) + e("the second one", atk("P", MOKEY), 300 + v), FOUR)

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or any(w in c.name for w in wanted)]
    sys.exit(1 if report(settle(run_cases(cases))) else 0)
