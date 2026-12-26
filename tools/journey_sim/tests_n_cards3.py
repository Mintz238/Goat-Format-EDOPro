"""Cards 38988538-79109599 of the pool (index 542-1083 of the scripted cards): behaviour against the card text.

  GOAT_SIM_LOCAL=1 python tools/journey_sim/tests_n_cards3.py [case name part ...]

Every case once failed or was a doubt while text and script were compared; the fixes are in tools/patch_scripts.py.
"""
import sys

from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, REMOVED, EXTRA, ATTACK, DEFENSE, SET
from tests_n_cards2 import (MOKEY, OX, GEMINI, BEWD, SKULL, MEDICINE, UNDERDOG, DUST, MST, RAIGEKI, SWORD, PASS, BATTLE,
                            YES, WIN, MAX, FORCED, EMPTY_HAND, e, run, use, chained, only_in, n, full)

CASES = []


def case(name, lua, cards=(), **more):
    CASES.append(Case(name, lua, cards, **more))


def offered(p, loc, code, want, name="offered"):
    """Whether the player may activate this card now."""
    return run("local c=T.find(%d,LOCATION_%s,%d) T.check('%s',c:GetActivateEffect():IsActivatable(%d,false,false),%s)" % (p, loc, code, name, p, "true" if want else "false"))


# --- Narrow Pass: "up to 2 additional monsters" counts from each activation, for both players
PASSAGE, T_SUMMON = 40172183, "T.summon(%d)\n" % MOKEY
case("Narrow Pass twice", use(PASSAGE) + T_SUMMON + (PASS + T_SUMMON) * 3 + e("two each", n(0, "MZONE") + "+" + n(1, "MZONE"), 4)
     + PASS + run("Duel.SendtoHand(T.find(0,LOCATION_SZONE,%d),nil,REASON_EFFECT)" % PASSAGE) + "T.sset(%d)\n" % PASSAGE
     + PASS + PASS + use(PASSAGE) + PASS + T_SUMMON + e("a third one after the new activation", n(1, "MZONE"), 3), [(0, PASSAGE, SZONE, SET)])

# --- The Puppet Magic of Dark Ruler: only face-up monsters are banished
PUPPET = 40703393
for name, pos, want in (("face-up", ATTACK, True), ("face-down", SET, False)):
    case("Puppet Magic with %s monsters" % name, offered(0, "HAND", PUPPET, want), [(0, PUPPET, HAND, 1), (0, SKULL, GRAVE, 1), (0, OX, MZONE, pos), (0, MOKEY, MZONE, pos), (0, MOKEY, MZONE, pos)])

# --- Mirage of Nightmare: discards as many as were really drawn
MIRAGE = 41482598
case("Mirage of Nightmare", use(MIRAGE) + PASS + e("four cards", n(0, "HAND"), 4) + PASS + e("one drawn, two discarded", n(0, "HAND"), 3), [(0, MIRAGE, HAND, 1)], hand=(1, 0))
case("Mirage of Nightmare when no card can be drawn", use(MIRAGE)
     + run("NODRAW=Effect.GlobalEffect() NODRAW:SetType(EFFECT_TYPE_FIELD) NODRAW:SetCode(EFFECT_CANNOT_DRAW) NODRAW:SetProperty(EFFECT_FLAG_PLAYER_TARGET) NODRAW:SetTargetRange(1,0) Duel.RegisterEffect(NODRAW,0)")
     + PASS + e("nothing drawn", n(0, "HAND"), 2) + run("NODRAW:Reset()") + PASS + e("nothing discarded", n(0, "HAND"), 3), [(0, MIRAGE, HAND, 1)], hand=(1, 0))

# --- Bark of Dark Ruler against a monster with much ATK
BARK = 41925941
case("Bark of Dark Ruler", "ASKED={} Duel.AnnounceNumber=function(p,...) ASKED={...} return ASKED[#ASKED] end\n"
     + run("local r=Effect.CreateEffect(T.mon(1,%d)) r:SetType(EFFECT_TYPE_SINGLE) r:SetCode(EFFECT_UPDATE_ATTACK) r:SetValue(27050) T.mon(1,%d):RegisterEffect(r)" % (BEWD, BEWD))
     + PASS + chained(BATTLE, BARK) + e("the last choice", "ASKED[#ASKED]", 30000) + e("at most 250 choices", "#ASKED<=250", "true") + e("theirs fell", n(1, "GRAVE", BEWD), 1),
     [(0, BARK, SZONE, SET), (0, SKULL, MZONE, ATTACK), (1, BEWD, MZONE, ATTACK)], lp=(200000, 8000))

# --- Gora Turtle of Illusion: negates, does not destroy
TURTLE, WHEEL, AXE = 42868711, 54704216, 40619825
case("Gora Turtle and Nightmare Wheel", PASS + use(WHEEL) + e("the Wheel stays, without effect", n(1, "SZONE", WHEEL), 1) + e("not held", "T.mon(0,%d):IsHasEffect(EFFECT_CANNOT_ATTACK)==nil" % TURTLE, "true"),
     [(0, TURTLE, MZONE, ATTACK), (1, WHEEL, SZONE, SET)])
case("Gora Turtle and an Equip Spell", PASS + use(AXE) + e("not equipped", "T.atk(0,%d)" % TURTLE, 1200) + e("equipped to it, without effect", "T.find(1,LOCATION_SZONE,%d):GetEquipTarget()==T.mon(0,%d)" % (AXE, TURTLE), "true"), [(0, TURTLE, MZONE, ATTACK), (1, AXE, HAND, 1)])

# --- Twin-Headed Behemoth: once per Duel is not wasted while the field is full
TWIN = 43586926
case("Twin-Headed Behemoth", FORCED + run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % TWIN) + PASS + e("back with 1000", "T.atk(0,%d)" % TWIN, 1000)
     + run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % TWIN) + PASS + e("only once", n(0, "MZONE", TWIN), 0), [(0, TWIN, MZONE, ATTACK)])
case("Twin-Headed Behemoth with a full field", FORCED + run("Duel.Destroy(T.mon(0,%d),REASON_EFFECT) T.field(0,%d)" % (TWIN, MOKEY)) + PASS + e("no room", n(0, "GRAVE", TWIN), 1)
     + run("Duel.Destroy(Duel.GetFieldGroup(0,LOCATION_MZONE,0),REASON_EFFECT) Duel.SpecialSummon(T.find(0,LOCATION_GRAVE,%d),0,0,0,false,false,POS_FACEUP) Duel.Destroy(T.mon(0,%d),REASON_EFFECT)" % (TWIN, TWIN)) + PASS + e("the effect was not used up", n(0, "MZONE", TWIN), 1),
     [(0, TWIN, MZONE, ATTACK)] + full(0, 4))

# --- Tailor of the Fickle to the other side; Fulfillment of the Contract
TAILOR, CONTRACT, RITUAL = 43641473, 48206762, 49064413
case("Tailor of the Fickle", run("Duel.Equip(0,T.st(0,%d,POS_FACEUP),T.mon(0,%d))" % (SWORD, SKULL)) + use(TAILOR) + e("moved", "T.atk(1,%d)" % SKULL, 2900) + e("still mine", n(0, "SZONE", SWORD), 1) + e("old one", "T.atk(0,%d)" % SKULL, 2500),
     [(0, TAILOR, HAND, 1), (0, SKULL, MZONE, ATTACK), (1, SKULL, MZONE, ATTACK)])
case("Fulfillment of the Contract", run("local c=T.grave(0,%d) c:CompleteProcedure()" % RITUAL) + use(CONTRACT) + e("LP", "T.lp(0)", 7200) + e("summoned", n(0, "MZONE", RITUAL), 1) + run("Duel.Destroy(T.find(0,LOCATION_SZONE,%d),REASON_EFFECT)" % CONTRACT) + e("banished", n(0, "REMOVED", RITUAL), 1),
     [(0, CONTRACT, HAND, 1)])

# --- Fusilier Dragon with a modified ATK: "halved"
FUSILIER = 51632798
case("Fusilier Dragon", "T.summon(%d)\n" % FUSILIER + e("half", "T.atk(0,%d)*10000+T.def(0,%d)" % (FUSILIER, FUSILIER), 14001000), [(0, FUSILIER, HAND, 1)])
case("Fusilier Dragon with more ATK", "T.summon(V[1])\n" + e("half", "T.atk(0,V[1])*10000+T.def(0,V[1])", 18001300), [(0, "v1", HAND, 1)], variants=[(FUSILIER, [("power", 800), ("armor", 600)])])

# --- The Dark - Hex-Sealed Fusion: the chosen copy comes
DARK_HEX, GHOST, SERVANT = 52101615, 58528964, 32274490
for name, pick in (("the modified one", "V[1]"), ("the plain one", str(GHOST))):
    case("Hex-Sealed Fusion, " + name, "local all=Duel.SelectMatchingCard Duel.SelectMatchingCard=function(p,f,sp,a,...) if a==LOCATION_EXTRA then return Group.FromCards(T.find(0,LOCATION_EXTRA,%s)) end return all(p,f,sp,a,...) end\n" % pick
         + use(DARK_HEX) + e("chosen", "T.n(0,LOCATION_MZONE,%s)" % pick, 1) + e("materials", n(0, "GRAVE"), 2), [(0, DARK_HEX, MZONE, ATTACK), (0, SERVANT, MZONE, ATTACK), (0, GHOST, EXTRA, 1), (0, "v1", EXTRA, 1)], variants=[(GHOST, [("power", 500)])])

# --- Mind Wipe with an empty hand
WIPE = 52817046
case("Mind Wipe as my last card", offered(0, "HAND", WIPE, True) + use(WIPE) + e("they drew again", n(1, "HAND"), 3), [(0, WIPE, HAND, 1)], hand=(0, 3))

# --- Harpie Lady 3: the opponent's next 2 turns
HARPIE3 = 54415063
CAN = "T.mon(1,%d):IsHasEffect(EFFECT_CANNOT_ATTACK_ANNOUNCE)~=nil" % BEWD
case("Harpie Lady 3 attacked", PASS + BATTLE + PASS + PASS + e("1st turn", CAN, "true") + PASS + PASS + e("2nd turn", CAN, "true") + PASS + PASS + e("3rd turn", CAN, "false"),
     [(0, HARPIE3, MZONE, ATTACK), (1, BEWD, MZONE, ATTACK)], lp=(80000, 8000))
case("Harpie Lady 3 attacks", PASS + PASS + run("Duel.CalculateDamage(T.mon(0,%d),T.mon(1,%d))" % (HARPIE3, BEWD)) + PASS + e("1st turn", CAN, "true") + PASS + PASS + e("2nd turn", CAN, "true") + PASS + PASS + e("3rd turn", CAN, "false"),
     [(0, HARPIE3, MZONE, ATTACK), (1, BEWD, MZONE, DEFENSE)], lp=(80000, 8000))

# --- Shadow of Eyes: 1 of the monsters that were Set, and only the opponent's
EYES = 58621589
case("Shadow of Eyes", PASS + chained("T.mset(%d)\n" % MOKEY, EYES) + e("attack position", "T.mon(1,%d):IsPosition(POS_FACEUP_ATTACK)" % MOKEY, "true"), [(0, EYES, SZONE, SET), (1, MOKEY, HAND, 1)])
case("Shadow of Eyes and several monsters", run("T.find(0,LOCATION_SZONE,%d):GetActivateEffect():SetLabel(0)" % EYES)
     + run("local g=Duel.GetMatchingGroup(Card.IsFaceup,0,LOCATION_MZONE,LOCATION_MZONE,nil) Duel.ChangePosition(g,POS_FACEDOWN_DEFENSE)") + "T.steps[#T.steps].chain=%d\n" % EYES
     + e("one is face-up", "Duel.GetMatchingGroupCount(Card.IsFaceup,0,LOCATION_MZONE,LOCATION_MZONE,nil)", 1) + e("theirs", "Duel.GetMatchingGroupCount(Card.IsFaceup,0,0,LOCATION_MZONE,nil)", 1),
     [(0, EYES, SZONE, SET), (0, OX, MZONE, ATTACK), (1, MOKEY, MZONE, ATTACK), (1, GEMINI, MZONE, ATTACK)])

# --- Cold Wave: no Spell/Trap is played or Set; the effects of cards that lie face-up go on
WAVE, DRIVER = 60682203, 34906152
case("Cold Wave and a face-up card", use(WAVE) + offered(0, "HAND", MEDICINE, False) + use(DRIVER) + e("Mass Driver works", "T.lp(1)", 7600),
     [(0, WAVE, HAND, 1), (0, MEDICINE, HAND, 1), (0, DRIVER, SZONE, ATTACK), (0, MOKEY, MZONE, ATTACK)])

# --- Sword of Dragon's Soul: the Dragon falls at the end of the Battle Phase, not in the Damage Step
SOUL_SWORD, EXILED = 61405855, 74131780
case("Sword of Dragon's Soul", "PH=0 local des=Duel.Destroy Duel.Destroy=function(g,...) PH=Duel.GetCurrentPhase() return des(g,...) end\n"
     + PASS + use(SOUL_SWORD) + BATTLE + PASS + e("fell", n(0, "GRAVE", BEWD), 1) + e("at the end of the Battle Phase", "PH==PHASE_BATTLE", "true"),
     [(0, BEWD, MZONE, DEFENSE), (1, SOUL_SWORD, HAND, 1), (1, EXILED, MZONE, ATTACK)])

# --- Nobleman-Eater Bug: a target that went back to the hand is not destroyed
BUG, CED = 65878864, 94192409
case("Nobleman-Eater Bug", "Duel.SelectTarget=function(p,f,tp,a,b,min,...) local g=min==2 and Duel.GetFieldGroup(1,LOCATION_MZONE,0) or Group.FromCards(T.mon(1,%d)) Duel.SetTargetCard(g) return g end\n" % GEMINI
     + chained("T.flip(%d)\n" % BUG, CED) + e("in the hand", n(1, "HAND", GEMINI), 1) + e("the other one fell", n(1, "GRAVE", OX), 1), [(0, BUG, MZONE, SET), (1, OX, MZONE, ATTACK), (1, GEMINI, MZONE, ATTACK), (1, CED, SZONE, SET)])

# --- Fiend Skull Dragon: negates a Trap that targets it and destroys that card
FIEND = 66235877
case("Fiend Skull Dragon", PASS + use(WHEEL) + e("the Trap is gone", n(1, "GRAVE", WHEEL), 1) + e("not held", "T.mon(0,%d):IsHasEffect(EFFECT_CANNOT_ATTACK)==nil" % FIEND, "true"), [(0, FIEND, MZONE, ATTACK), (1, WHEEL, SZONE, SET)])

# --- Attack and Receive after damage from the own attack
RECEIVE = 63689843
case("Attack and Receive", PASS + chained(BATTLE, RECEIVE) + e("they lost", "T.lp(0)", 7300) + e("I lost", "T.lp(1)", 6700), [(0, BEWD, MZONE, ATTACK), (1, OX, MZONE, ATTACK), (1, RECEIVE, SZONE, SET)])

# --- The Law of the Normal: five monsters are the only condition
LAW = 66926224
case("Law of the Normal without other cards in the hands", offered(0, "HAND", LAW, True) + use(LAW) + e("theirs fell", n(1, "MZONE"), 0) + e("mine stay", n(0, "MZONE"), 5), full(0, 5) + [(0, LAW, HAND, 1), (1, BEWD, MZONE, ATTACK)])

# --- Mucus Yolk: +1000 for each time it inflicted Battle Damage
YOLK = 70307656
case("Mucus Yolk", PASS + run("local c=T.mon(1,V[1]) local r=Effect.CreateEffect(c) r:SetType(EFFECT_TYPE_SINGLE) r:SetCode(EFFECT_EXTRA_ATTACK) r:SetValue(1) c:RegisterEffect(r)") + BATTLE + e("hits", "T.lp(0)", 7000)
     + PASS + PASS + e("two raises", "T.atk(1,V[1])", 2500) + PASS + PASS + e("only once", "T.atk(1,V[1])", 2500), [(1, "v1", MZONE, ATTACK)], variants=[(YOLK, [("power", 500)])])

# --- Serpentine Princess goes to the Deck from the opponent's field while mine is full
PRINCESS = 71829750
case("Serpentine Princess with a full field", run("local c=T.mon(0,%d) Duel.GetControl(c,1) T.field(0,%d) Duel.SendtoDeck(c,nil,2,REASON_EFFECT)" % (PRINCESS, MOKEY)) + e("nothing fell into the GY", n(0, "GRAVE"), 0), [(0, PRINCESS, MZONE, ATTACK)] + full(0, 4))

# --- doubts of 839-1083 that were none
DESPAIR = 71200730
case("Despair from the Dark with a full field", "SENT=0 local ge=Effect.GlobalEffect() ge:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) ge:SetCode(EVENT_TO_GRAVE) ge:SetOperation(function() SENT=SENT+1 end) Duel.RegisterEffect(ge,0)\n"
     + run("Duel.SendtoGrave(T.find(1,LOCATION_HAND,%d),REASON_EFFECT|REASON_DISCARD)" % DESPAIR) + e("stays there", n(1, "GRAVE", DESPAIR), 1) + e("sent once", "SENT", 1), full(1, 5) + [(1, DESPAIR, HAND, 1)])
POLE = 73578229
case("Pole Position and an Equip Spell", PASS + run("Duel.Equip(0,T.st(0,%d,POS_FACEUP),T.mon(0,%d))" % (AXE, OX)) + e("ATK", "T.atk(0,%d)" % OX, 2700) + use(POLE) + e("no endless change", n(1, "GRAVE", POLE), 1),
     [(0, OX, MZONE, ATTACK), (0, GEMINI, MZONE, ATTACK), (1, POLE, SZONE, SET)])
SAKUZY = 75109441
case("Cobraman Sakuzy attacked", "SEEN=0 local con=Duel.ConfirmCards Duel.ConfirmCards=function(p,g) SEEN=SEEN+1 return con(p,g) end\n" + PASS + BATTLE + e("looked", "SEEN", 1), [(0, SAKUZY, MZONE, SET), (1, MOKEY, MZONE, ATTACK), (1, DUST, SZONE, SET)])
EKIBYO = 69954399
case("Ekibyo Drakmord", "Duel.SelectTarget=function(p) local g=Group.FromCards(T.mon(1,%d)) Duel.SetTargetCard(g) return g end\n" % BEWD + use(EKIBYO) + PASS + PASS + e("1st turn", n(1, "MZONE", BEWD), 1) + PASS + PASS + e("2nd turn", n(1, "MZONE", BEWD), 0) + e("back in the hand", n(0, "HAND", EKIBYO), 1),
     [(0, EKIBYO, HAND, 1), (1, BEWD, MZONE, ATTACK)])
PREMATURE = 70828912
case("Premature Burial destroyed", use(PREMATURE) + e("back", n(0, "MZONE", OX), 1) + run("Duel.Destroy(T.find(0,LOCATION_SZONE,%d),REASON_EFFECT)" % PREMATURE) + e("fell", n(0, "GRAVE", OX), 1), [(0, PREMATURE, HAND, 1), (0, OX, GRAVE, 1)])
REQUISITION = 74923978
case("Forced Requisition and a small hand", run("T.st(1,%d,POS_FACEUP)" % REQUISITION) + run("Duel.SendtoGrave(Duel.GetFieldGroup(1,LOCATION_HAND,0),REASON_EFFECT|REASON_DISCARD)") + e("all they have", n(0, "HAND"), 0), [(0, OX, HAND, 1), (1, MOKEY, HAND, 1), (1, MOKEY, HAND, 1), (1, MOKEY, HAND, 1)])
SMOKE = 63789924
case("Smoke Grenade of the Thief", run("Duel.Equip(0,T.st(0,%d,POS_FACEUP),T.mon(0,%d))" % (SMOKE, OX)) + run("Duel.Destroy(T.find(0,LOCATION_SZONE,%d),REASON_EFFECT)" % SMOKE) + e("discarded", n(1, "HAND"), 0), [(0, OX, MZONE, ATTACK), (1, OX, HAND, 1)])

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or any(w in c.name for w in wanted)]
    sys.exit(1 if report(run_cases(cases)) else 0)
