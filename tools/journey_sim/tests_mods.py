"""One duel per card modifier of the third wave: does it do what its text says?

  python tools/journey_sim/tests_mods.py [mod id ...]
"""
import sys

from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, ATTACK, DEFENSE, SET

OX, ELF, SKULL, MOKEY, GEMINI, ANGEL = 5053103, 15025844, 70781052, 27288416, 69140098, 95956346
DIAN, JAR, CALL, MOUNTAIN, PENDANT = 84257639, 83968380, 97077563, 50913601, 65169794
HANE = 7089711
POLY, SWORDSMAN, MANIPULATOR, MASAKI = 24094653, 45231177, 34460851, 44287299
RELINQUISHED, ILLUSION = 64631466, 41426869
MAGICIAN, ASURA = 31560081, 2134346

CASES = []


def case(mod, v, base, lua, cards=(), where=None, owner=0, **kw):
    """A duel with the variant `V[1]` = base + mod; `where` puts it somewhere from the start."""
    cards = list(cards)
    if where is not None:
        pos = ATTACK if where in (MZONE, SZONE) else SET
        cards.append((owner, "v1", where, pos))
    CASES.append(Case(mod, lua, cards=cards, variants=[(base, [(mod, v)])], **kw))


def field(p, code, pos=ATTACK):
    return (p, code, MZONE, pos)


def hand(p, code):
    return (p, code, HAND, SET)


def grave(p, code):
    return (p, code, GRAVE, ATTACK)


def e(name, expr, want):
    return f"T.expect('{name}',function() return {expr} end,{want})\n"


MY = "T.mon(0,V[1])"
ATK = "T.atk(0,V[1])"
LP0, LP1 = "T.lp(0)", "T.lp(1)"
N = "T.count({},LOCATION_{})".format
SAVE = "T.run(function() H=T.count(0,LOCATION_HAND) end)\n"
DELTA = "T.count(0,LOCATION_HAND)-H"
DESTROY_MINE = "T.run(function() Duel.Destroy(T.mon(0,V[1]),REASON_EFFECT) end)\n"
ATTACK_ON_MY_TURN = "T.pass()\nT.pass()\nT.battle()\n"
OPPONENT_ATTACKS = "T.pass()\nT.battle()\n"
NEXT_TURN = "T.pass()\nT.pass()\n"

# ---------------- attack that depends on the board
case("lone_wolf", 400, OX, e("alone", ATK, 2100) + "T.run(function() T.field(0,%d) end)\n" % ELF + e("not alone", ATK, 1700), where=MZONE)
case("pack", 100, OX, e("two others", ATK, 1900), [field(0, ELF), field(0, MOKEY)], where=MZONE)
case("grave_power", 50, OX, e("3 in GY", ATK, 1850), [grave(0, MOKEY)] * 3, where=MZONE)
case("hand_power", 100, OX, e("per card", ATK + "-100*" + N(0, "HAND"), 1700) + e("has cards", N(0, "HAND") + ">=2", "true"),
     [hand(0, MOKEY)] * 2, where=MZONE)
case("desperate", 500, OX, e("even", ATK, 1700) + "T.run(function() Duel.SetLP(0,4000) end)\n" + e("behind", ATK, 2200), where=MZONE)
case("dominance", 300, OX, e("even", ATK, 1700) + "T.run(function() Duel.SetLP(1,4000) end)\n" + e("ahead", ATK, 2000), where=MZONE)
case("purity", 400, OX, e("no effect monster", ATK, 2100) + "T.run(function() T.field(0,%d) end)\n" % ANGEL + e("with one", ATK, 1700), where=MZONE)
case("lonely", 400, OX, e("alone", ATK, 1300) + "T.run(function() T.field(0,%d) end)\n" % ELF + e("not alone", ATK, 1700), where=MZONE)
# ---------------- battle
case("giant_slayer", 1200, OX, ATTACK_ON_MY_TURN + e("skull destroyed", N(1, "MZONE"), 0) + e("damage", LP1, 7600),
     [field(1, SKULL)], where=MZONE)
case("hunter", 1000, OX, ATTACK_ON_MY_TURN + e("elf destroyed", N(1, "MZONE"), 0), [field(1, ELF, DEFENSE)], where=MZONE)
case("counter_stance", 800, OX, OPPONENT_ATTACKS + e("attacker destroyed", N(1, "MZONE"), 0) + e("damage", LP1, 7400),
     [field(1, GEMINI)], where=MZONE)
case("frost", 400, OX, ATTACK_ON_MY_TURN + e("gemini destroyed", N(1, "MZONE"), 0) + e("damage", LP1, 7800),
     [field(1, GEMINI)], where=MZONE)
case("venom", 500, OX, ATTACK_ON_MY_TURN + e("elf weakened", "T.atk(1,%d)" % ELF, 300), [field(1, ELF, DEFENSE)], where=MZONE)
case("tempered", 300, OX, ATTACK_ON_MY_TURN + e("def up", "T.def(0,V[1])", 1300), [field(1, ELF, DEFENSE)], where=MZONE)
case("battle_hardened", 300, OX, ATTACK_ON_MY_TURN + e("atk up", ATK, 2000), [field(1, MOKEY)], where=MZONE)
case("growth", 200, OX, "T.run(function() A=T.atk(0,V[1]) end)\n" + NEXT_TURN + e("grew", ATK + "-A", 200), where=MZONE)
case("flame_charge", 400, OX, ATTACK_ON_MY_TURN + e("burn and hit", LP1, 5900), where=MZONE)
case("zeal", 300, OX, ATTACK_ON_MY_TURN + e("healed", LP0, 8300), where=MZONE)
case("gnaw", 2, OX, "T.run(function() D=T.count(1,LOCATION_DECK) end)\n" + ATTACK_ON_MY_TURN + e("grave", N(1, "GRAVE"), 2), where=MZONE)
case("pickpocket", 1, OX, ATTACK_ON_MY_TURN + e("discarded", N(1, "GRAVE") + ">=1", "true"), where=MZONE, hand=(0, 3))
case("plunder", 1, OX, NEXT_TURN + SAVE + "T.battle()\n" + e("drew", DELTA, 1), where=MZONE)
case("sunder", 1, OX, ATTACK_ON_MY_TURN + e("set card gone", N(1, "SZONE"), 0), [(1, DIAN, SZONE, SET)], where=MZONE)
case("ambush", 75, OX, ATTACK_ON_MY_TURN + e("direct, 75% of 1700", LP1, 6725) + e("untouched", N(1, "MZONE"), 1),
     [field(1, MOKEY)], where=MZONE)
case("flank", 1, OX, ATTACK_ON_MY_TURN + e("direct", LP1, 6300) + e("untouched", N(1, "MZONE"), 2),
     [field(1, MOKEY), field(1, MOKEY)], where=MZONE)
case("overrun", 1, OX, ATTACK_ON_MY_TURN + e("both destroyed", N(1, "MZONE"), 0), [field(1, MOKEY), field(1, MOKEY)], where=MZONE)
case("hesitant", 300, OX, ATTACK_ON_MY_TURN + e("weaker attack", LP1, 6600), where=MZONE)
case("glass", 1, OX, ATTACK_ON_MY_TURN + e("shattered", N(0, "MZONE"), 0) + e("still hit", LP1, 6300), where=MZONE)
# ---------------- protection
case("bodyguard", 1, OX, OPPONENT_ATTACKS + e("guarded", "T.n(0,LOCATION_MZONE,V[1])", 1) + e("other taken", "T.n(0,LOCATION_MZONE,%d)" % MOKEY, 0),
     [field(0, MOKEY), field(1, GEMINI)], where=MZONE)
case("veil", 1, OX, e("not a target", "T.mon(1,V[1]):IsCanBeEffectTarget()", "false"), where=MZONE, owner=1)
case("spell_ward", 1, OX, "T.run(function() Duel.Destroy(T.mon(1,V[1]),REASON_EFFECT) end)\n" + e("immune", N(1, "MZONE"), 1), where=MZONE, owner=1)
# ---------------- leaving the field
case("returner", 1, MOKEY, OPPONENT_ATTACKS + e("back in hand", "T.n(0,LOCATION_HAND,V[1])", 1), [field(1, GEMINI)], where=MZONE)
case("last_gasp", 400, OX, DESTROY_MINE + e("burn", LP1, 7600), where=MZONE)
case("last_prayer", 600, OX, DESTROY_MINE + e("heal", LP0, 8600), where=MZONE)
case("avenger", 1, OX, DESTROY_MINE + e("took one", N(1, "MZONE"), 0), [field(1, GEMINI)], where=MZONE)
case("torch", 300, MOKEY, DESTROY_MINE + e("passed on", "T.atk(0,%d)" % OX, 2000), [field(0, OX)], where=MZONE)
case("burden", 1, OX, SAVE + DESTROY_MINE + e("lost a card", DELTA, -1), [hand(0, MOKEY)], where=MZONE)
case("rally_cry", 1, MOKEY, "T.pass()\n" + SAVE + "T.battle()\n" + e("searched", DELTA, 1), [field(1, GEMINI)], where=MZONE)
# ---------------- summons
case("scout", 1, OX, SAVE + "T.summon(V[1])\n" + e("replaced itself", DELTA, 0), where=HAND)
case("herald", 500, OX, "T.summon(V[1])\n" + e("opponent heals", LP1, 8500), where=HAND)
case("recruit", 1, OX, SAVE + "T.summon(V[1])\n" + e("searched", DELTA, 0), where=HAND)
case("regal", 600, SKULL, "T.summon(V[1])\n" + e("tribute burn", LP1, 7400), [field(0, MOKEY)], where=HAND)
case("descent", 1, SKULL, "T.summon(V[1])\n" + e("destroyed", N(1, "MZONE"), 0), [field(0, MOKEY), field(1, GEMINI)], where=HAND)
case("enthrone", 1, SKULL, SAVE + "T.summon(V[1])\n" + e("drew", DELTA, 0), [field(0, MOKEY)], where=HAND)
FLIP = "T.mset(V[1])\nT.pass()\nT.pass()\nT.flip(V[1])\n"
case("flip_burn", 800, MAGICIAN, FLIP + e("burn", LP1, 7200), where=HAND)
case("flip_bounce", 1, MAGICIAN, FLIP + e("bounced", N(1, "MZONE"), 0), [field(1, GEMINI)], where=HAND)
case("flip_salvage", 1, HANE, FLIP + e("spell back", "T.n(0,LOCATION_HAND,%d)" % DIAN, 1), [grave(0, DIAN)], where=HAND)
FUSION = [hand(0, POLY), hand(0, MANIPULATOR), hand(0, MASAKI)]
case("fusion_heal", 1000, SWORDSMAN, "T.use(%d)\n" % POLY + e("fused", N(0, "MZONE"), 1) + e("healed", LP0, 9000), FUSION, where=0x40)
case("fusion_ruin", 1, SWORDSMAN, "T.use(%d)\n" % POLY + e("destroyed", N(1, "MZONE"), 0), FUSION + [field(1, GEMINI)], where=0x40)
RITUAL = [hand(0, ILLUSION), hand(0, MOKEY)]
case("ritual_burst", 800, RELINQUISHED, "T.use(%d)\n" % ILLUSION + e("burn", LP1, 7200), RITUAL, where=HAND)
case("ritual_ruin", 1, RELINQUISHED, "T.use(%d)\n" % ILLUSION + e("destroyed", N(1, "MZONE"), 0), RITUAL + [field(1, GEMINI)], where=HAND)
case("spirit_flame", 500, ASURA, "T.summon(V[1])\nT.pass()\n" + e("returned", "T.n(0,LOCATION_HAND,V[1])", 1) + e("burn", LP1, 7500), where=HAND)
case("bleeder", 200, OX, e("bled at standby", LP0, 7800), where=MZONE)
case("dusk", 5, OX, "T.pass()\n" + e("dusk: 5% of the foe starting LP", LP1, 3800), where=MZONE, lp=(8000, 4000))

# ---------------- Spells/Traps (after Dian Keto: +1000 LP)
USE = "T.use(V[1])\n"


def spell(mod, v, check, cards=(), lua=None, **kw):
    case(mod, v, DIAN, (lua or USE) + check, cards, where=HAND, **kw)


spell("host_heal", 300, e("per monster", LP0, 9600), [field(0, MOKEY), field(0, MOKEY)])
spell("host_burn", 300, e("per foe", LP1, 7400), [field(1, MOKEY), field(1, MOKEY)])
spell("hand_burn", 100, e("per card", LP1, 7700), hand=(0, 3))
spell("fortify", 500, e("def", "T.def(0,%d)" % OX, 1500), [field(0, OX)])
spell("blade_gift", 300, NEXT_TURN + e("stays", "T.atk(0,%d)" % OX, 2000), [field(0, OX)])
spell("hex", 300, NEXT_TURN + e("stays", "T.atk(1,%d)" % GEMINI, 1600), [field(1, GEMINI)])
spell("dread", 300, e("down", "T.atk(1,%d)" % GEMINI, 1600) + "T.pass()\n" + e("back", "T.atk(1,%d)" % GEMINI, 1900), [field(1, GEMINI)])
spell("stagger", 1, e("defense", "T.mon(1,%d):IsDefensePos()" % GEMINI, "true"), [field(1, GEMINI)])
spell("recollect", 1, e("trap back", "T.n(0,LOCATION_HAND,%d)" % JAR, 1), [grave(0, JAR)])
spell("summons_call", 1, e("searched", DELTA, 0), lua=SAVE + USE)
spell("vanguard", 1, "T.summon(%d)\nT.summon(%d)\n" % (OX, OX) + e("two summons", N(0, "MZONE"), 2), [hand(0, OX), hand(0, OX)])
spell("necro", 1, e("revived", "T.mon(0,%d):IsDefensePos()" % OX, "true"), [grave(0, OX)])
spell("siphon", 300, e("damage", LP1, 7700) + e("gain", LP0, 9300))
spell("fortune", 1, e("coin", "(%s==-1) or (%s==0)" % (DELTA, DELTA), "true"), lua=SAVE + USE)
spell("dice_burn", 100, e("die", "(8000-T.lp(1))%100==0 and T.lp(1)>=7400 and T.lp(1)<=7900", "true"))
spell("disrupt", 1, e("one less", N(1, "HAND"), 2), hand=(0, 3))
spell("void", 2, e("banished", N(1, "REMOVED"), 2))
spell("reclaim", 2, e("grave", N(0, "GRAVE"), 2), [grave(0, MOKEY)] * 3)
spell("comeback", 1, e("drew", DELTA, 0), lua="T.run(function() Duel.SetLP(0,4000) end)\n" + SAVE + USE)
spell("clamp", 1, e("destroyed", N(1, "MZONE"), 0), [field(1, GEMINI)])
spell("empty_hand", 1, e("drew one", N(0, "HAND"), 1),
      lua="T.run(function() Duel.SendtoGrave(Duel.GetFieldGroup(0,LOCATION_HAND,0):Filter(function(c) return c:GetOriginalCode()~=V[1] end,nil),REASON_RULE) end)\n" + USE)
spell("sap", 300, e("down", "T.atk(0,%d)" % OX, 1400), [field(0, OX)])
spell("tribute_foe", 500, e("up", "T.atk(1,%d)" % GEMINI, 2400), [field(1, GEMINI)])
spell("fade", 1, e("banished", "T.n(0,LOCATION_REMOVED,V[1])", 1))
CHAIN = "T.sset(V[1])\nT.pass()\nT.pass()\nT.use(%d,V[1])\n" % DIAN
case("chain_enfeeble", 500, JAR, CHAIN + e("weakened", "T.atk(1,%d)" % GEMINI, 1400), [hand(0, DIAN), field(1, GEMINI)], where=HAND)
case("chain_salvage", 1, JAR, CHAIN + e("monster back", "T.n(0,LOCATION_HAND,%d)" % OX, 1), [hand(0, DIAN), grave(0, OX)], where=HAND)

# ---------------- cards that stay on the field
def stay(mod, v, lua, cards=(), base=CALL, owner=0, **kw):
    case(mod, v, base, lua, cards, where=SZONE, owner=owner, **kw)


# ---------------- defense and Spells/Traps (2026-12-13)
case("riposte", 500, OX, OPPONENT_ATTACKS + e("attacker destroyed", N(1, "MZONE"), 0) + e("damage", LP1, 7700),
     [field(1, GEMINI)], where=MZONE)
case("shield_bash", 1, ELF, ATTACK_ON_MY_TURN + e("attacked with DEF", LP1, 6000), [(0, "v1", MZONE, DEFENSE)])
case("bastion", 40, ELF, e("40% of DEF", ATK, 1600), where=MZONE)
case("stand_firm", 1, MOKEY, OPPONENT_ATTACKS + e("held", N(0, "MZONE"), 1), [(0, "v1", MZONE, DEFENSE), field(1, GEMINI)])
case("stand_firm", 1, MOKEY, OPPONENT_ATTACKS + e("attack position: destroyed", N(0, "MZONE"), 0), [field(1, GEMINI)], where=MZONE)
spell("reuse", 1, e("back in hand", "T.n(0,LOCATION_HAND,V[1])", 1) + USE + e("second time: to the GY", "T.n(0,LOCATION_GRAVE,V[1])", 1)
      + e("healed twice", LP0, 10000))
case("preset", 1, JAR, e("set from the deck", "T.n(0,LOCATION_SZONE,V[1])", 1), where=DECK)
spell("plated", 400, e("def", "T.def(0,%d)" % OX, 1400) + "T.pass()\n" + e("on their turn", "T.def(0,%d)" % OX, 1400)
      + "T.pass()\n" + e("gone", "T.def(0,%d)" % OX, 1000), [field(0, OX)])
case("stealth", 1, JAR, "T.run(function() Duel.Destroy(T.find(0,LOCATION_SZONE,V[1]),REASON_EFFECT) end)\n"
     + e("set: not destroyed", "T.n(0,LOCATION_SZONE,V[1])", 1), [(0, "v1", SZONE, SET)])
# CH counts the cards player 1 activates as Chain Link 2 or higher (Jar of Greed can also be used later)
NO_ANSWER = (NEXT_TURN + "T.run(function() CH=0 local g=Effect.GlobalEffect() g:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) "
             "g:SetCode(EVENT_CHAINING) g:SetOperation(function(_,_,_,_,ev,_,_,rp) if rp==1 and ev>=2 then CH=CH+1 end end) "
             "Duel.RegisterEffect(g,0) end)\n" + "T.use(V[1],%d)\n" % JAR)
case("unanswerable", 1, DIAN, NO_ANSWER + e("no answer", "CH", 0), [(1, JAR, SZONE, SET)], where=HAND)
case("scorch", 150, DIAN, NO_ANSWER + e("control: answered", "CH", 1), [(1, JAR, SZONE, SET)], where=HAND)

stay("watchtower", 300, "T.pass()\nT.summon(%d)\n" % OX + e("taxed", LP1, 7700), [hand(1, OX)])
stay("toll_gate", 500, "T.run(function() Duel.SpecialSummon(T.token(1,%d),0,1,1,false,false,POS_FACEUP_ATTACK) end)\n" % OX + e("taxed", LP1, 7500))
stay("thorn_field", 300, OPPONENT_ATTACKS + e("pricked", LP1, 7700) + e("hit anyway", LP0, 6100), [field(1, GEMINI)])
stay("war_drum", 400, ATTACK_ON_MY_TURN + e("harder", LP1, 5900), [field(0, OX)])
stay("grave_tax", 200, "T.run(function() Duel.Destroy(T.mon(1,%d),REASON_EFFECT) end)\n" % GEMINI + e("taxed", LP1, 7800), [field(1, GEMINI)])
stay("mana_well", 300, "T.use(%d)\n" % DIAN + e("healed more", LP0, 9300), [hand(0, DIAN)])
stay("veiled", 1, e("not a target", "T.find(1,LOCATION_SZONE,V[1]):IsCanBeEffectTarget()", "false"), owner=1)
stay("parting_gift", 1, SAVE + "T.run(function() Duel.Destroy(T.find(0,LOCATION_SZONE,V[1]),REASON_EFFECT) end)\n" + e("drew", DELTA, 1))
stay("tithe", 5, e("taxed: 5% of the foe starting LP", LP1, 3800), lp=(8000, 4000))
stay("rust", 200, e("rusted", "T.atk(0,%d)" % OX, 1500), [field(0, OX)])
case("wasteland", 200, MOUNTAIN, USE + e("atk", "T.atk(1,%d)" % GEMINI, 1700) + e("def", "T.def(1,%d)" % GEMINI, 700),
     [field(1, GEMINI)], where=HAND)
case("fertile_land", 300, MOUNTAIN, USE + "T.summon(%d)\n" % OX + e("healed", LP0, 8300), [hand(0, OX)], where=HAND)
# ---------------- Equip Spells (Black Pendant: +500 ATK)
case("wind_wings", 50, PENDANT, USE + ATTACK_ON_MY_TURN + e("direct, 50% of 2200", LP1, 6900), [field(0, OX), field(1, MOKEY)], where=HAND)
case("charm", 1, PENDANT, USE + OPPONENT_ATTACKS + e("survived", N(0, "MZONE"), 1), [field(0, MOKEY), field(1, GEMINI)], where=HAND)
case("war_trophy", 500, PENDANT, USE + ATTACK_ON_MY_TURN + e("battle and trophy", LP1, 5600), [field(0, OX), field(1, MOKEY)], where=HAND)
case("harvest", 1, PENDANT, USE + NEXT_TURN + SAVE + "T.battle()\n" + e("drew", DELTA, 1), [field(0, OX)], where=HAND)

# ---------------- effect amplifiers (2026-12-21): they add to what the card's own effect really did
POT, DUO, HINOTAMA, REINFORCE, RETURNING, SMASHING = 55144522, 44763025, 46130346, 32807846, 95281259, 97169186
SOUL_RELEASE, REBORN, RUSH, MASK, BOOK, JAMMER, MST = 5758500, 83764718, 70046172, 57882509, 14087893, 77414722, 5318639
CELTIC, BLADE = 91152256, 11321183


def deck(p, code):
    return (p, code, DECK, SET)


case("fx_draw", 2, POT, SAVE + USE + e("2 + 2 more, minus Pot", DELTA, 3), where=HAND)
case("fx_select", 1, POT, SAVE + USE + e("drew 2, bottomed 1, minus Pot", DELTA, 0), where=HAND)
case("fx_discard", 1, DUO, USE + e("random + chosen + 1 more", N(1, "HAND"), 2), [hand(1, MOKEY)] * 5, where=HAND)
case("fx_search", 1, REINFORCE, SAVE + USE + e("searched 1 + 1 more, minus spell", DELTA, 1),
     [deck(0, CELTIC)] * 2 + [deck(0, MOKEY)] * 2, where=HAND)
case("fx_salvage", 1, RETURNING, SAVE + USE + e("took 1 + 1 more, minus spell", DELTA, 1),
     [grave(0, CELTIC), grave(0, BLADE), grave(0, MOKEY)], where=HAND)
case("fx_burn", 50, HINOTAMA, USE + e("500 + 50%", LP1, 7250), where=HAND)
case("fx_heal", 100, DIAN, USE + e("1000 + 100%", LP0, 10000), where=HAND)
case("fx_leech", 50, HINOTAMA, USE + e("burn 500, gain 250", LP0, 8250) + e("burn", LP1, 7500), where=HAND)
case("fx_sweep", 1, SMASHING, USE + e("both destroyed", N(1, "MZONE"), 0), [field(1, GEMINI), field(1, MOKEY)], where=HAND)
case("fx_ashes", 50, SMASHING, USE + e("lost half of its ATK", LP1, 7050), [field(1, GEMINI)], where=HAND)
case("fx_revive_power", 400, REBORN, USE + e("revived stronger", "T.atk(0,%d)" % OX, 2100), [grave(0, OX)], where=HAND)
case("fx_double_summon", 1, REBORN, USE + e("two monsters", N(0, "MZONE"), 2), [grave(0, OX), deck(0, MOKEY)], where=HAND)
case("fx_boost", 100, RUSH, USE + e("700 + 700", "T.atk(0,%d)" % OX, 3100), [field(0, OX)], where=HAND)
CURSE = 41398771
case("fx_weaken", 100, CURSE, "T.sset(V[1])\nT.pass()\nT.pass()\n" + USE + e("lost more", "T.atk(1,%d)" % GEMINI, 900), [field(1, GEMINI), hand(0, MOKEY)], where=HAND)
case("fx_void", 1, SOUL_RELEASE, USE + e("field banished too", N(1, "MZONE"), 0), [grave(1, MOKEY), field(1, GEMINI)], where=HAND)
TRUNADE = 42703248
case("fx_homeward", 1, TRUNADE, USE + e("trap and monster bounced", N(1, "MZONE"), 0), [(1, JAR, SZONE, SET), field(1, GEMINI)], where=HAND)
case("fx_lockdown", 1, TRUNADE, USE + "T.pass()\n" + e("cannot be set again", "T.find(1,LOCATION_HAND,%d):IsSSetable()" % JAR, "false") + "T.pass()\nT.pass()\n" + e("free again", "T.find(1,LOCATION_HAND,%d):IsSSetable()" % JAR, "true"), [(1, JAR, SZONE, SET)], where=HAND)
case("fx_flip_def", 1, BOOK, USE + e("both in defense", "Duel.GetMatchingGroupCount(Card.IsDefensePos,0,0,LOCATION_MZONE,nil)", 2),
     [field(1, GEMINI), field(1, MOKEY)], where=HAND)
JAMMER_SET = "T.sset(V[1])\nT.pass()\nT.pass()\n" + SAVE + "T.use(%d,V[1])\n" % DIAN
case("fx_counter_draw", 1, JAMMER, JAMMER_SET + e("negated, discarded, drew", DELTA, -1) + e("not healed", LP0, 8000), [hand(0, DIAN), hand(0, MOKEY)], where=HAND)
case("fx_retort", 500, JAMMER, JAMMER_SET + e("opponent lost LP", LP1, 7500), [hand(0, DIAN), hand(0, MOKEY)], where=HAND)

# ---------------- amplifiers leave summon procedures alone: the Tributes are still paid
BEHEMOTH, OBELISK, RA = 22996376, 10000000, 10000010
GY0, MZ0 = N(0, "GRAVE"), N(0, "MZONE")
case("fx_homeward", 1, BEHEMOTH, "T.summon(V[1])\n" + e("1 Tribute", GY0, 1) + e("alone", MZ0, 1) + e("2000 ATK", ATK, 2000), [field(0, OX)], where=HAND)
case("fx_sweep", 1, OBELISK, "T.summon(V[1])\n" + e("3 Tributes", GY0, 3) + e("alone", MZ0, 1), [field(0, OX)] * 3, where=HAND)
case("fx_sweep", 1, RA, "T.summon(V[1])\n" + e("3 Tributes", GY0, 3) + e("alone", MZ0, 1), [field(0, OX)] * 3, where=HAND)

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or c.name in wanted]
    sys.exit(1 if report(run_cases(cases)) else 0)
