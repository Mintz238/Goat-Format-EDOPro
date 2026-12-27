"""Cards 19159413-38699854 of the pool (index 271-541 of the scripted cards): behaviour against the card text.

  GOAT_SIM_LOCAL=1 python tools/journey_sim/tests_n_cards2.py [case name part ...]

Every case once failed or was a doubt while text and script were compared; the fixes are in tools/patch_scripts.py.
"""
import sys

from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, REMOVED, EXTRA, ATTACK, DEFENSE, SET

MOKEY = 27288416  # 300/100 1 Fairy LIGHT, Normal
OX = 5053103  # 1700/1000 4 Beast-Warrior EARTH, Normal
GEMINI = 69140098  # 1900/900 4 Spellcaster EARTH, Normal
BEWD = 89631139  # 3000/2500 8 Dragon LIGHT, Normal
SKULL = 70781052  # 2500/1200 6 Fiend DARK, Normal
MEDICINE = 38199696  # Red Medicine: +500 LP
UNDERDOG = 35762283  # Heart of the Underdog: a Continuous Spell that does nothing here
DUST, MST, RAIGEKI = 60082869, 5318639, 12580477
PASS, BATTLE = "T.pass()\n", "T.battle()\n"
# answers yes to every question of a script, takes as many cards as it may
YES = "Duel.SelectYesNo=function() return true end Duel.SelectEffectYesNo=function() return true end\n"
# notes the winner instead of ending the duel (W: -1 = nobody yet)
WIN = "W=-1 Duel.Win=function(p) W=p end\n"
MAX = "local sel=Group.Select Group.Select=function(g,p,a,b,x,...) local m=math.min(b,#g) return sel(g,p,m,m,x,...) end\n"
CASES = []


def e(name, expr, want):
    return "T.expect('%s',function() return %s end,%s)\n" % (name, expr, want)


def run(lua):
    return "T.run(function() %s end)\n" % lua


def use(code, chain=0):
    return "T.use(%d%s)\n" % (code, ",%d" % chain if chain else "")


def chained(step, code):
    """A step after which the first chance to chain this card is taken."""
    return step + "T.steps[#T.steps].chain=%d\n" % code


def only_in(phase, p, code):
    """This Set card may be activated in that phase only (so that it is chained to the effect meant)."""
    return run("T.find(%d,LOCATION_SZONE,%d):GetActivateEffect():SetCondition(function() return Duel.IsPhase(PHASE_%s) and Duel.GetCurrentChain()>0 end)" % (p, code, phase))


def n(p, loc, code=0):
    return "T.n(%d,LOCATION_%s,%d)" % (p, loc, code) if code else "T.count(%d,LOCATION_%s)" % (p, loc)


def case(name, lua, cards=(), **more):
    CASES.append(Case(name, lua, cards, **more))


def full(p, count, code=MOKEY):
    return [(p, code, MZONE, ATTACK)] * count


# --- Nimble Momonga: "up to 2", and the LP cap of a journey must not stop the Special Summon
MOMONGA = 22567609
for name, more in (("up to 2 of many", {}), ("at the LP cap", dict(cap=(8000, 0)))):
    case("Momonga " + name, YES + MAX + PASS + BATTLE + e("copies", n(0, "MZONE", MOMONGA), 2) + e("LP", "T.lp(0)", 8000 if more else 9000),
         [(0, MOMONGA, MZONE, DEFENSE), (1, GEMINI, MZONE, ATTACK)], decks=[[MOMONGA] * 5 + [MOKEY] * 15, [MOKEY] * 20], **more)
case("Momonga one free zone", YES + MAX + PASS + BATTLE + e("copies", n(0, "MZONE", MOMONGA), 1),
     [(0, MOMONGA, MZONE, DEFENSE), (1, GEMINI, MZONE, ATTACK)] + full(0, 4, BEWD), decks=[[MOMONGA] * 5 + [MOKEY] * 15, [MOKEY] * 20])

# --- Mask of Dispel: the Mask or its Spell leaves in the chain of its own effect
MASK = 20765952
base = [(0, MASK, SZONE, SET), (1, UNDERDOG, SZONE, ATTACK)]
case("Mask of Dispel", use(MASK) + PASS + PASS + e("500", "T.lp(1)", 7500) + PASS + e("not in its turn", "T.lp(1)", 7500), base)
case("Mask of Dispel destroyed in the chain", use(MASK) + only_in("STANDBY", 1, DUST) + PASS + chained(PASS, DUST) + e("no damage", "T.lp(1)", 8000) + e("gone", n(0, "SZONE"), 0) + e("Dust used", n(1, "GRAVE", DUST), 1),
     base + [(1, DUST, SZONE, SET)])
case("Mask of Dispel loses its Spell in the chain", use(MASK) + only_in("STANDBY", 0, DUST) + PASS + chained(PASS, DUST) + e("no damage", "T.lp(1)", 8000) + e("both gone", n(0, "SZONE") + "+" + n(1, "SZONE"), 0),
     base + [(0, DUST, SZONE, SET)])

# --- Ultimate Obedient Fiend
FIEND = 32240937
EMPTY_HAND = run("Duel.SendtoGrave(Duel.GetFieldGroup(0,LOCATION_HAND,0),REASON_RULE)")
case("Obedient Fiend attacks directly", PASS + PASS + EMPTY_HAND + BATTLE + e("hit", "T.lp(1)", 4500), [(0, FIEND, MZONE, ATTACK)])

# --- The First Sarcophagus
FIRST, SECOND, THIRD, SPIRIT = 31076103, 4081094, 78697395, 25343280
set3 = [(0, FIRST, SZONE, ATTACK), (0, SECOND, SZONE, ATTACK)]
case("Sarcophagus whole way", PASS + PASS + e("second", n(0, "SZONE", SECOND), 1) + PASS + PASS + e("spirit", n(0, "MZONE", SPIRIT), 1) + e("used up", n(0, "GRAVE"), 3),
     [(0, FIRST, SZONE, ATTACK)], decks=[[SECOND, THIRD, SPIRIT] + [MOKEY] * 17, [MOKEY] * 20])
case("Sarcophagus First to the hand", run("Duel.SendtoHand(T.find(0,LOCATION_SZONE,%d),nil,REASON_EFFECT)" % FIRST) + e("in hand", n(0, "HAND", FIRST), 1) + e("Second sent", n(0, "GRAVE", SECOND), 1), set3)
case("Sarcophagus First banished", run("Duel.Remove(T.find(0,LOCATION_SZONE,%d),POS_FACEUP,REASON_EFFECT)" % FIRST) + e("stays banished", n(0, "REMOVED", FIRST), 1) + e("Second sent", n(0, "GRAVE", SECOND), 1), set3)
for how, lua in (("destroyed", "Duel.Destroy(%s,REASON_EFFECT)"), ("to the hand", "Duel.SendtoHand(%s,nil,REASON_EFFECT)"), ("banished", "Duel.Remove(%s,POS_FACEUP,REASON_EFFECT)"), ("to the Deck", "Duel.SendtoDeck(%s,nil,2,REASON_EFFECT)")):
    case("Sarcophagus Second " + how, run(lua % ("T.find(0,LOCATION_SZONE,%d)" % SECOND)) + e("First sent", n(0, "GRAVE", FIRST), 1), set3)
case("Sarcophagus of the opponent", run("Duel.Destroy(T.find(1,LOCATION_SZONE,%d),REASON_EFFECT)" % SECOND) + e("mine stay", n(0, "SZONE"), 2), set3 + [(1, SECOND, SZONE, ATTACK)])

# --- Crimson Sentry: a monster that has already been destroyed counts too
SENTRY = 28358902
case("Crimson Sentry after the battle", YES + PASS + PASS + BATTLE + use(SENTRY) + e("back", n(0, "GRAVE", OX), 0) + e("at the bottom", "Duel.GetFieldGroup(0,LOCATION_DECK,0):GetMinGroup(Card.GetSequence):GetFirst():GetOriginalCode()", OX),
     [(0, SENTRY, MZONE, DEFENSE), (0, OX, MZONE, ATTACK), (1, GEMINI, MZONE, ATTACK)])
case("Crimson Sentry before the battle", YES + PASS + PASS + use(SENTRY) + BATTLE + e("back", n(0, "GRAVE", OX), 0) + e("in the Deck", n(0, "DECK", OX), 1),
     [(0, SENTRY, MZONE, DEFENSE), (0, OX, MZONE, ATTACK), (1, GEMINI, MZONE, ATTACK)])
case("Crimson Sentry not an older one", YES + run("Duel.Destroy(T.mon(0,%d),REASON_BATTLE)" % OX) + PASS + PASS + use(SENTRY) + e("stays", n(0, "GRAVE", OX), 1),
     [(0, SENTRY, MZONE, DEFENSE), (0, OX, MZONE, ATTACK)])

# --- Pumpking / Castle of Dark Illusions: "until your 4th turn"
PUMPKING, CASTLE = 29155212, 62121
case("Pumpking", "".join((PASS + PASS + e("turn %d" % i, "T.atk(0,%d)" % PUMPKING, 1800 + 100 + 100 * min(i + 1, 4))) for i in range(1, 7)),  # the first one in turn 1
    
     [(0, PUMPKING, MZONE, ATTACK), (0, CASTLE, MZONE, DEFENSE)])

# --- Last Turn
LAST = 28566710
case("Last Turn", WIN + PASS + use(MEDICINE, LAST) + e("their monster lost", n(1, "MZONE"), 0) + e("no battle damage", "T.lp(1)", 8500) + PASS + e("winner", "W", 0),
     [(0, BEWD, MZONE, ATTACK), (0, LAST, SZONE, SET), (1, MEDICINE, HAND, 1)], lp=(1000, 8000), decks=[[MOKEY] * 20, [GEMINI] * 20])

case("Last Turn when I may not Special Summon", WIN + PASS + run("local r=Effect.GlobalEffect() r:SetType(EFFECT_TYPE_FIELD) r:SetCode(EFFECT_CANNOT_SPECIAL_SUMMON) r:SetProperty(EFFECT_FLAG_PLAYER_TARGET) r:SetTargetRange(1,0) Duel.RegisterEffect(r,0)")
     + use(MEDICINE, LAST) + e("they summon", n(1, "GRAVE", GEMINI), 2), [(0, BEWD, MZONE, ATTACK), (0, LAST, SZONE, SET), (1, MEDICINE, HAND, 1)], lp=(1000, 8000), decks=[[MOKEY] * 20, [GEMINI] * 20])

# --- Disarmament: a Set card is not an Equip Card yet
DISARM, SWORD = 20727787, 37120512
case("Disarmament and a Set card", run("Duel.Equip(1,T.st(1,%d,POS_FACEUP),T.mon(1,%d))" % (SWORD, SKULL)) + use(DISARM) + e("the Set one stays", n(1, "SZONE"), 1),
     [(0, DISARM, SZONE, SET), (1, SKULL, MZONE, ATTACK), (1, SWORD, SZONE, SET)])

# --- Triangle Power: +2000 only until the End Phase
TRIANGLE = 32298781
case("Triangle Power", use(TRIANGLE) + e("2300", "T.atk(0,%d)" % MOKEY, 2300) + e("Level 4 not", "T.atk(0,%d)" % OX, 1700) + PASS + e("destroyed", n(0, "MZONE", MOKEY), 0) + e("the other stays", n(0, "MZONE"), 1),
     [(0, TRIANGLE, HAND, 1), (0, MOKEY, MZONE, ATTACK), (0, OX, MZONE, ATTACK)])
case("Triangle Power on a stolen monster", use(TRIANGLE) + run("Duel.GetControl(T.mon(0,%d),1)" % MOKEY) + PASS + e("300 again", "T.atk(1,%d)" % MOKEY, 300),
     [(0, TRIANGLE, HAND, 1), (0, MOKEY, MZONE, ATTACK)])

# --- Nutrient Z: only in the opponent's Damage Step
NUTRIENT = 29389368
case("Nutrient Z in my turn", YES + PASS + PASS + BATTLE + e("no heal", "T.lp(0)", 5300), [(0, NUTRIENT, SZONE, SET), (0, MOKEY, MZONE, ATTACK), (1, BEWD, MZONE, ATTACK)])
case("Nutrient Z in the opponent's turn", YES + PASS + BATTLE + e("healed first", "T.lp(0)", 9300), [(0, NUTRIENT, SZONE, SET), (0, MOKEY, MZONE, ATTACK), (1, BEWD, MZONE, ATTACK)])

# --- Ring of Magnetism in the GY while another card looks for Equip Cards
RING, KICKMAN = 20436034, 90407382
case("Ring of Magnetism in the GY", run("local c=T.find(0,LOCATION_GRAVE,%d) for i=0,1 do T.check('fits '..i,c:CheckEquipTarget(T.mon(i,%d)),i==0) end" % (RING, OX)),
     [(0, RING, GRAVE, 1), (0, OX, MZONE, ATTACK), (1, OX, MZONE, ATTACK)])

# --- Riryoku with an odd ATK
RIRYOKU = 34016756
case("Riryoku odd ATK", use(RIRYOKU) + e("about 887", "math.abs(T.atk(0,V[1])-887)<=1", "true") + e("and the other half", "math.abs(T.atk(1,%d)-2787)<=1" % GEMINI, "true"),
     [(0, RIRYOKU, HAND, 1), (0, "v1", MZONE, ATTACK), (1, GEMINI, MZONE, ATTACK)], variants=[(OX, [("power", 75)])])
for name, code in (("Megamorph", 22046459),):
    case(name + " odd ATK", use(code) + e("a whole number", "math.type(T.atk(0,V[1]))", "'integer'"),
         [(0, code, HAND, 1), (0, "v1", MZONE, ATTACK)], variants=[(OX, [("power", 75)])], lp=(9000, 8000))

# --- Dimensionhole
HOLE = 22959079
case("Dimensionhole with a full field", use(HOLE) + e("away", n(0, "MZONE"), 4) + e("the zone is closed", "Duel.GetLocationCount(0,LOCATION_MZONE)", 0) + PASS + PASS + e("back", n(0, "MZONE"), 5),
     [(0, HOLE, HAND, 1)] + full(0, 5))

case("Dimensionhole, but another card took the monster", use(HOLE) + run("Duel.SendtoHand(T.find(0,LOCATION_REMOVED,%d),nil,REASON_EFFECT)" % MOKEY) + PASS + PASS + e("does not come back", n(0, "MZONE"), 0),
     [(0, HOLE, HAND, 1)] + full(0, 1))
case("Dimensionhole", use(HOLE) + PASS + PASS + e("in its own zone", "Duel.GetFieldCard(0,LOCATION_MZONE,0)~=nil", "true"), [(0, HOLE, HAND, 1)] + full(0, 1))

# --- Double Spell
DOUBLE = 24096228
case("Double Spell normal", use(DOUBLE) + e("LP", "T.lp(0)", 8500) + e("goes to its owner", n(1, "GRAVE", MEDICINE), 1), [(0, DOUBLE, HAND, 1), (0, MST, HAND, 1), (1, MEDICINE, GRAVE, 1)])
case("Double Spell and Double Spells in their GY", use(DOUBLE) + e("LP", "T.lp(0)", 8500), [(0, DOUBLE, HAND, 1), (0, MST, HAND, 1), (1, MEDICINE, GRAVE, 1)] + [(1, DOUBLE, GRAVE, 1)] * 4)
case("Double Spell with nothing but Double Spells", run("local c=T.find(0,LOCATION_HAND,%d) T.check('offered',c:GetActivateEffect():IsActivatable(0,false,false),false)" % DOUBLE), [(0, DOUBLE, HAND, 1), (0, MST, HAND, 1)] + [(p, DOUBLE, GRAVE, 1) for p in (0, 1)] * 3)
case("Double Spell equip", use(DOUBLE) + e("equipped", "T.atk(0,%d)" % PUMPKING, 2200) + e("mine", n(0, "SZONE", SWORD), 1), [(0, DOUBLE, HAND, 1), (0, MST, HAND, 1), (0, PUMPKING, MZONE, ATTACK), (1, SWORD, GRAVE, 1)])
case("Double Spell continuous", use(DOUBLE) + e("mine", n(0, "SZONE", UNDERDOG), 1), [(0, DOUBLE, HAND, 1), (0, MST, HAND, 1), (1, UNDERDOG, GRAVE, 1)])
UMI = 22702055
case("Double Spell field", use(DOUBLE) + e("mine", n(0, "FZONE", UMI), 1), [(0, DOUBLE, HAND, 1), (0, MST, HAND, 1), (1, UMI, GRAVE, 1)])

# --- Parasite Paracide
PARASITE = 27911549
case("Parasite Paracide", run("Duel.Recover(0,1,REASON_RULE)") + "T.flip(%d)\n" % PARASITE + e("in their Deck", n(1, "DECK", PARASITE), 1) + PASS + e("drawn and summoned", n(1, "MZONE", PARASITE), 1)
     + e("1000", "T.lp(1)", 7000) + e("insects", "T.mon(1,%d):IsRace(RACE_INSECT)" % BEWD, "true"),
     [(0, PARASITE, MZONE, SET), (1, BEWD, MZONE, ATTACK)], decks=[[MOKEY] * 20, []])
case("Parasite Paracide full field", "T.flip(%d)\n" % PARASITE + PASS + e("no room: sent to the GY", n(0, "GRAVE", PARASITE), 1) + e("no damage", "T.lp(1)", 8000),
     [(0, PARASITE, MZONE, SET)] + full(1, 5), decks=[[MOKEY] * 20, []])

# --- Exodia, also with modified parts, in the opening hand
ARMS = [8124921, 44519536, 70903634, 7902349]
case("Exodia", WIN + e("winner", "W", 0), [(0, c, HAND, 1) for c in ARMS + [33396948]])
case("Exodia variants", WIN + e("winner", "W", 0), [(0, "v1", HAND, 1), (0, "v2", HAND, 1)] + [(0, c, HAND, 1) for c in ARMS[1:]], variants=[(33396948, [("power", 500)]), (ARMS[0], [("power", 500)])])

# --- Gamble / Reckless Greed / Time Seal
GREED, SEAL, GAMBLE = 37576645, 35316708, 37313786
case("Reckless Greed", use(GREED) + e("1 + 2", n(0, "HAND"), 3) + (PASS + PASS) * 2 + e("two Draw Phases skipped", n(0, "HAND"), 3) + PASS + PASS + e("draws again", n(0, "HAND"), 4), [(0, GREED, SZONE, SET)])
case("Time Seal", use(SEAL) + PASS + e("no draw", n(1, "HAND"), 0) + PASS + PASS + e("draws again", n(1, "HAND"), 1), [(0, SEAL, SZONE, SET)])
case("Gamble wrong", "Duel.CallCoin=function() return false end\n" + use(GAMBLE) + PASS + e("their turn", "Duel.GetTurnPlayer()", 1) + PASS + e("their turn again", "Duel.GetTurnPlayer()", 1) + PASS + e("mine", "Duel.GetTurnPlayer()", 0), [(0, GAMBLE, SZONE, SET)], hand=(0, 6))
case("Gamble with a hand that grew in the chain", "Duel.CallCoin=function() for i=1,7 do T.hand(0,%d) end return true end\n" % MOKEY + use(GAMBLE) + e("no draw", n(0, "HAND"), 8), [(0, GAMBLE, SZONE, SET)], hand=(0, 6))

# --- Michizure when the monster falls in battle
MICHIZURE = 37580756
case("Michizure after a battle", PASS + chained(BATTLE, MICHIZURE) + e("taken along", n(1, "MZONE"), 0), [(0, MICHIZURE, SZONE, SET), (0, MOKEY, MZONE, ATTACK), (1, OX, MZONE, ATTACK)])
case("Michizure after an effect", PASS + use(RAIGEKI, MICHIZURE) + e("taken along", n(1, "MZONE"), 0), [(0, MICHIZURE, SZONE, SET), (0, MOKEY, MZONE, ATTACK), (1, OX, MZONE, ATTACK), (1, RAIGEKI, HAND, 1)])

# --- Toon monsters whose Level a modifier lowered
TOON_WORLD, RYURAN, TOON_MERMAID = 15259703, 38369349, 65458948
SPECIAL = "T.steps[#T.steps+1]={a=6,code=V[1]}\n"
for name, code, down, field, left in (("Level 5", RYURAN, 2, 1, 1), ("Level 5 with a full field", RYURAN, 2, 5, 5), ("Level 4", RYURAN, 3, 1, 2)):
    case("Manga Ryu-Ran " + name, YES + SPECIAL + e("summoned", "T.n(0,LOCATION_MZONE,V[1])", 1) + e("Tributes", n(0, "MZONE"), left),
         [(0, "v1", HAND, 1), (0, TOON_WORLD, SZONE, ATTACK)] + full(0, field), variants=[(code, [("lighten", down)])])

# --- Toon World: 1000 LP once and nothing in the Standby Phases (the official card, as in the GOAT list)
case("Toon World costs 1000 once", use(TOON_WORLD) + e("paid", "T.lp(0)", 7000) + PASS * 6 + e("nothing more", "T.lp(0)", 7000) + e("still there", n(0, "SZONE", TOON_WORLD), 1),
     [(0, TOON_WORLD, HAND, 1)])
case("Toon World gives no LP back", use(TOON_WORLD) + PASS * 2 + run("Duel.Destroy(T.find(0,LOCATION_SZONE,%d),REASON_EFFECT)" % TOON_WORLD) + e("LP", "T.lp(0)", 7000), [(0, TOON_WORLD, HAND, 1)])
# --- the four that come through Toon World: Tributes by Level, never without it, no attack in that turn, 500 LP for each attack
CAN = "(T.find(0,LOCATION_HAND,%d):IsSpecialSummonable() and 1 or 0)"
ADD = "T.steps[#T.steps+1]={a=6,code=%d}\n"
WORLD_UP = (0, TOON_WORLD, SZONE, ATTACK)
for name, code, tributes, atk in (("Blue-Eyes Toon Dragon", 53183600, 2, 3000), ("Manga Ryu-Ran", RYURAN, 2, 2200), ("Toon Summoned Skull", 91842653, 1, 2500), ("Toon Mermaid", TOON_MERMAID, 0, 1400)):
    fodder = full(0, tributes)
    case(name + " without Toon World", e("not offered", CAN % code, 0), [(0, code, HAND, 1)] + fodder)
    if tributes:
        case(name + " without Tributes", e("not offered", CAN % code, 0), [(0, code, HAND, 1), WORLD_UP] + full(0, tributes - 1))
    case(name + " through Toon World", YES + ADD % code + e("summoned", n(0, "MZONE", code), 1) + e("Tributes", n(0, "GRAVE", MOKEY), tributes)
         + PASS + PASS + BATTLE + e("500 paid", "T.lp(0)", 7500) + e("attacked directly", "T.lp(1)", 8000 - atk),
         [(0, code, HAND, 1), WORLD_UP, (1, MOKEY, MZONE, DEFENSE)] + fodder)
    case(name + " falls with Toon World", run("Duel.Destroy(T.find(0,LOCATION_SZONE,%d),REASON_EFFECT)" % TOON_WORLD) + e("gone", n(0, "MZONE"), 0), [(0, code, MZONE, ATTACK), WORLD_UP])
# --- the four that are Normal Summoned: also without Toon World, attacks cost nothing, direct only with it
for name, code, atk in (("Toon Cannon Soldier", 79875176, 1400), ("Toon Gemini Elf", 42386471, 1900), ("Toon Goblin Attack Force", 15270885, 2300), ("Toon Masked Sorcerer", 16392422, 900)):
    case(name + " Normal Summon", "T.summon(%d)\n" % code + e("summoned", n(0, "MZONE", code), 1) + e("cannot attack yet", "(T.mon(0,%d):IsHasEffect(EFFECT_CANNOT_ATTACK) and 1 or 0)" % code, 1), [(0, code, HAND, 1)])
    case(name + " direct with Toon World", PASS + PASS + BATTLE + e("free", "T.lp(0)", 8000) + e("direct", "T.lp(1)", 8000 - atk), [(0, code, MZONE, ATTACK), WORLD_UP, (1, MOKEY, MZONE, DEFENSE)])
    case(name + " falls with Toon World", run("Duel.Destroy(T.find(0,LOCATION_SZONE,%d),REASON_EFFECT)" % TOON_WORLD) + e("gone", n(0, "MZONE"), 0), [(0, code, MZONE, ATTACK), WORLD_UP])
# --- official cards that used to come as an older print
CRUSH2, SETTLE, SPIRIT = 15800838, 99173029, 3078576  # Yata-Garasu
case("Mind Crush, wrong name", "SEEN=0 local cc=Duel.ConfirmCards Duel.ConfirmCards=function(...) SEEN=SEEN+1 return cc(...) end\nDuel.AnnounceCard=function() return %d end\n" % BEWD + PASS + PASS + use(CRUSH2)
     + e("my card is gone", n(0, "GRAVE", GEMINI), 1) + e("their hand stays hidden", "SEEN", 0), [(0, CRUSH2, SZONE, SET), (0, GEMINI, HAND, 1), (1, OX, HAND, 1)], decks=[[GEMINI] * 20, [MOKEY] * 20])
case("Settle Machine leaves: Spirits go back", run("Duel.Destroy(T.find(0,LOCATION_SZONE,%d),REASON_EFFECT)" % SETTLE) + e("back", n(0, "MZONE"), 0) + e("theirs too", n(1, "MZONE"), 0),
     [(0, SETTLE, SZONE, ATTACK), (0, SPIRIT, MZONE, ATTACK), (1, SPIRIT, MZONE, ATTACK)])
case("Dragon Seeker, Normal Summon", "T.summon(28563545)\n" + e("dragon gone", n(1, "MZONE", BEWD), 0), [(0, 28563545, HAND, 1), (0, MOKEY, MZONE, ATTACK), (1, BEWD, MZONE, ATTACK)])

# --- control effects with a full field: the monster stays where it is
AUSSA, FALLING, ARCHFIEND = 37970940, 32919136, 35798491
case("Aussa", "T.flip(%d)\n" % AUSSA + e("mine", n(0, "MZONE", GEMINI), 1) + run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % AUSSA) + e("goes back", n(1, "MZONE", GEMINI), 1), [(0, AUSSA, MZONE, SET), (1, GEMINI, MZONE, ATTACK)])
case("Aussa with a full field", "T.flip(%d)\n" % AUSSA + e("still there", n(1, "MZONE", GEMINI), 1), [(0, AUSSA, MZONE, SET), (1, GEMINI, MZONE, ATTACK)] + full(0, 4))
case("Falling Down", use(FALLING) + e("mine", n(0, "MZONE", GEMINI), 1) + PASS + e("800 (and 500 for the Archfiend)", "T.lp(0)", 6700), [(0, FALLING, HAND, 1), (0, ARCHFIEND, MZONE, ATTACK), (1, GEMINI, MZONE, ATTACK)])
case("Falling Down with a full field", run("local c=T.find(0,LOCATION_HAND,%d) T.check('offered',c:GetActivateEffect():IsActivatable(0,false,false),false)" % FALLING) + e("still there", n(1, "MZONE", GEMINI), 1),
     [(0, FALLING, HAND, 1), (0, ARCHFIEND, MZONE, ATTACK), (1, GEMINI, MZONE, ATTACK)] + full(0, 4))

# --- Dragon Seeker, Yado Karu
SEEKER, YADO = 28563545, 29380133
FORCED = "do local old=Effect.SetType Effect.SetType=function(c,t) if t&EFFECT_TYPE_TRIGGER_O~=0 then t=(t&~EFFECT_TYPE_TRIGGER_O)|EFFECT_TYPE_TRIGGER_F end return old(c,t) end end\n"
case("Yado Karu asks for the order", FORCED + "ALL=Duel.SelectMatchingCard Duel.SelectMatchingCard=function(p,f,sp,a,b,x,y,...) return ALL(p,f,sp,a,b,x==1 and y==99 and 3 or x,y,...) end\nSORTED=0 local sort=Duel.SortDeckbottom Duel.SortDeckbottom=function(a,b,c) SORTED=c return sort(a,b,c) end\n"
     + "T.flip(%d)\n" % YADO + e("3 cards sorted", "SORTED", 3) + e("hand", n(0, "HAND"), 1), [(0, YADO, MZONE, ATTACK)], hand=(3, 0))
case("Dragon Seeker, Flip Summon", "T.flip(%d)\n" % SEEKER + e("dragon gone", n(1, "MZONE", BEWD), 0), [(0, SEEKER, MZONE, SET), (1, BEWD, MZONE, ATTACK)])

# --- Cyber Jar: what is Set gets shuffled on both sides
JAR = 34124316
case("Cyber Jar shuffles both sides", "SHUFFLED=0 local sh=Duel.ShuffleSetCard Duel.ShuffleSetCard=function(g) if g:GetClassCount(Card.GetControler)==1 and #g>1 then SHUFFLED=SHUFFLED+1 end return sh(g) end\nDuel.SpecialSummonStep=function(c,t,p,q,a,b,pos) return OLDSTEP(c,t,p,q,a,b,POS_FACEDOWN_DEFENSE) end\n".replace("Duel.SpecialSummonStep=", "OLDSTEP=Duel.SpecialSummonStep Duel.SpecialSummonStep=", 1)
     + "T.flip(%d)\n" % JAR + e("monsters", n(0, "MZONE") + "+" + n(1, "MZONE"), 10) + e("both shuffled", "SHUFFLED", 2), [(0, JAR, MZONE, SET)])

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or any(w in c.name for w in wanted)]
    sys.exit(1 if report(run_cases(cases)) else 0)
