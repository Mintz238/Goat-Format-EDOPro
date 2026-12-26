"""Do the card scripts do what the card text says? Cards 0-270 and 1084-1355 of the pool, and every card that searches, summons or counts
copies by name: a Journey deck may hold more than three copies, and a copy with a modifier is another card for the engine.

  python tools/journey_sim/tests_n_cards1.py [part of a case name ...]
"""
import sys

from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, ATTACK, DEFENSE, SET

EXTRA, REMOVED = 64, 32
OX, ELF, SKULL, MOKEY, GEMINI = 5053103, 15025844, 70781052, 27288416, 69140098
HINOTAMA, OOKAZI, BUG, INSECT = 46130346, 19523799, 54652250, 89091579
CASES = []

# every question is answered with yes, "up to N" takes as many as it may, optional triggers are used
YES = """
Duel.SelectYesNo=function(p,d) ASKED=(ASKED or 0)+1 return true end
Duel.SelectEffectYesNo=function() return true end
"""
MOST = """
do
	local sm,gs,st=Duel.SelectMatchingCard,Group.Select,Duel.SelectTarget
	Duel.SelectMatchingCard=function(p,f,sp,a,b,mn,mx,...) return sm(p,f,sp,a,b,mx,mx,...) end
	Duel.SelectTarget=function(p,f,sp,a,b,mn,mx,...) return st(p,f,sp,a,b,mx,mx,...) end
	Group.Select=function(g,p,mn,mx,...) return gs(g,p,mx,mx,...) end
end
"""
FORCED = """
do
	local old=Effect.SetType
	Effect.SetType=function(e,t) if t&EFFECT_TYPE_TRIGGER_O~=0 then t=(t&~EFFECT_TYPE_TRIGGER_O)|EFFECT_TYPE_TRIGGER_F end return old(e,t) end
end
"""
# N: copies whatever their modifier. IGN: the effects used from the field by hand. CAN: a Spell/Trap of player 0 could be used now
COPIES = """
function N(p,loc,code) return Duel.GetFieldGroup(p,loc,0):FilterCount(Card.IsCode,nil,code) end
function CAN(loc,code) return T.find(0,loc,code):CheckActivateEffect(false,false,false)~=nil end
function FIELD(p,code) Duel.MoveToField(Duel.CreateToken(p,code),p,p,LOCATION_FZONE,POS_FACEUP,true) end
"""


def case(name, lua, cards=(), variants=(), ask=True, **kw):
    CASES.append(Case(name, COPIES + (YES + MOST + FORCED if ask else "") + lua, cards=list(cards), variants=list(variants), **kw))


def field(p, code, pos=ATTACK):
    return (p, code, MZONE, pos)


def st(p, code, pos=ATTACK):
    return (p, code, SZONE, pos)


def hand(p, code):
    return (p, code, HAND, SET)


def deck(p, code):
    return (p, code, DECK, SET)


def grave(p, code):
    return (p, code, GRAVE, ATTACK)


def e(name, expr, want):
    return f"T.expect('{name}',function() return {expr} end,{want})\n"


def n(p, loc, code):
    return f"N({p},LOCATION_{loc},{code})"


LP0, LP1 = "T.lp(0)", "T.lp(1)"
H0, H1 = "T.count(0,LOCATION_HAND)", "T.count(1,LOCATION_HAND)"
M0, M1 = "T.count(0,LOCATION_MZONE)", "T.count(1,LOCATION_MZONE)"
ENEMY_ATTACKS = "T.pass()\nT.battle()\n"
MY_NEXT_TURN = "T.pass()\nT.pass()\n"


def field_spell(p, code):
    return f"T.run(function() FIELD({p},{code}) end)\n"


def chained(code):  # the step before this one is answered with that card
    return f"T.steps[#T.steps].chain={code}\n"


def destroy(p, loc, code):
    return f"T.run(function() Duel.Destroy(T.find({p},LOCATION_{loc},{code}),REASON_EFFECT) end)\n"


def rule_summon(code):  # the Special Summon a card does by its own text
    return f"T.run(function() Duel.SpecialSummonRule(0,T.find(0,LOCATION_HAND,{code})) end)\n"


# ================ copies by name: never more than the text says, modified copies are copies too
GERM, MOMONGA, HYENA, THUNDER, DUPLI, BOKO = 95178994, 22567609, 22873798, 31786629, 63995093, 8715625
case("Giant Germ: up to 2 of 6", ENEMY_ATTACKS + e("500 damage", LP1, 7500) + e("2 copies", n(0, "MZONE", GERM), 2) + e("4 left", n(0, "DECK", GERM) + "+" + n(0, "HAND", GERM), 4),
     [field(0, GERM), field(1, OX)] + [deck(0, GERM)] * 6, deck=5)
case("Giant Germ: modified copies come too", ENEMY_ATTACKS + e("2 copies", n(0, "MZONE", GERM), 2),
     [field(0, "v1"), field(1, OX)] + [deck(0, "v1")] * 4, [(GERM, [("power", 300)])])
NO_BURN = "T.run(function() local x=Effect.GlobalEffect() x:SetType(EFFECT_TYPE_FIELD) x:SetCode(EFFECT_CHANGE_DAMAGE) x:SetProperty(EFFECT_FLAG_PLAYER_TARGET) x:SetTargetRange(1,1) x:SetValue(0) Duel.RegisterEffect(x,0) end)\n"
case("Giant Germ: summons without the damage", NO_BURN + ENEMY_ATTACKS + e("no damage", LP1, 8000) + e("2 copies", n(0, "MZONE", GERM), 2),
     [field(0, GERM), field(1, OX)] + [deck(0, GERM)] * 3)
case("Nimble Momonga: up to 2 of 6", ENEMY_ATTACKS + e("1000 LP", LP0, 9000) + e("2 copies", n(0, "MZONE", MOMONGA), 2),
     [field(0, MOMONGA, DEFENSE), field(1, OX)] + [deck(0, MOMONGA)] * 6)
case("Nimble Momonga: summons at full LP", ENEMY_ATTACKS + e("LP stay", LP0, 8000) + e("2 copies", n(0, "MZONE", MOMONGA), 2),
     [field(0, MOMONGA, DEFENSE), field(1, OX)] + [deck(0, MOMONGA)] * 6, cap=(8000, 0))
case("Hyena: any number", ENEMY_ATTACKS + e("5 copies", n(0, "MZONE", HYENA), 5), [field(0, HYENA, DEFENSE), field(1, OX)] + [deck(0, HYENA)] * 6)
case("Thunder Dragon: up to 2 of 5", f"T.run(function() B={n(0, 'DECK', THUNDER)} end)\nT.use({THUNDER})\n" + e("2 copies less in the Deck", "B-" + n(0, "DECK", THUNDER), 2),
     [hand(0, THUNDER)] + [deck(0, "v1")] * 2 + [deck(0, THUNDER)] * 3, [(THUNDER, [("power", 300)])])
case("Machine Duplication: up to 2 of 6", f"T.use({DUPLI})\n" + e("1 + 2", n(0, "MZONE", BOKO), 3), [hand(0, DUPLI), field(0, BOKO), deck(0, "v1")] + [deck(0, BOKO)] * 5, [(BOKO, [("power", 300)])])
DELTA = 39719977
DIRECT = "Duel.GetMatchingGroupCount(Card.IsHasEffect,0,LOCATION_MZONE,0,nil,EFFECT_DIRECT_ATTACK)"
case("Delta Attacker: 3 of 5 attack directly", f"T.use({DELTA})\n" + e("direct attackers", DIRECT, 3), [hand(0, DELTA)] + [field(0, MOKEY)] * 5)
case("Delta Attacker: 3 modified ones", MY_NEXT_TURN + f"T.use({DELTA})\n" + e("direct attackers", DIRECT, 3) + "T.battle()\n" + e("300 + 2 x 350", LP1, 7000),
     [hand(0, DELTA), field(1, ELF, DEFENSE), field(0, MOKEY), field(0, "v1"), field(0, "v1")], [(MOKEY, [("power", 50)])])
SEVEN, LACOODA = 67048711, 86988864
case("7: the third one draws 3", f"T.use({SEVEN})\n" + e("no 7 left", n(0, "SZONE", SEVEN), 0) + e("1 + 3 cards", H0, 4) + e("3 x 700", LP0, 10100),
     [hand(0, SEVEN), st(0, SEVEN), st(0, SEVEN)])
case("7: a fourth one draws too", f"T.use({SEVEN})\n" + e("no 7 left", n(0, "SZONE", SEVEN), 0) + e("1 + 3 cards", H0, 4) + e("4 x 700", LP0, 10800),
     [hand(0, SEVEN), st(0, SEVEN), st(0, SEVEN), st(0, SEVEN)])
case("7: a second one does nothing yet", f"T.use({SEVEN})\n" + e("2 are there", n(0, "SZONE", SEVEN), 2) + e("1 card", H0, 1), [hand(0, SEVEN), st(0, SEVEN)])
case("3-Hump Lacooda: 2 of 5 go", f"T.use({LACOODA})\n" + e("3 stay", n(0, "MZONE", LACOODA), 3) + e("1 + 3 cards", H0, 4), [field(0, LACOODA)] * 5)
KING, SERVANT = 36021814, 32274490
case("King of the Skull Servants counts every copy", e("6 x 1000", f"T.atk(0,{KING})", 6000),
     [field(0, KING), grave(0, "v1")] + [grave(0, SERVANT)] * 4 + [grave(0, KING)], [(SERVANT, [("power", 300)])])
MKING = 13803864
case("Mokey Mokey King: as many as there is room", destroy(0, "MZONE", MKING) + e("4 places", n(0, "MZONE", MOKEY), 4),
     [field(0, MKING), field(0, ELF), grave(0, "v1")] + [grave(0, MOKEY)] * 6, [(MOKEY, [("power", 50)])])
case("Mokey Mokey King: only 1 in the Graveyard", destroy(0, "MZONE", MKING) + e("1 comes", n(0, "MZONE", MOKEY), 1), [field(0, MKING), grave(0, MOKEY)])
HOUSE = 9744376
case("Good Goblin Housekeeping: draws copies + 1", f"T.sset({HOUSE})\nT.pass()\nT.use({OOKAZI},{HOUSE})\n" + e("1 drawn + 4 + 1 - 1", H0, 5),
     [hand(0, HOUSE), hand(1, OOKAZI), grave(0, "v1")] + [grave(0, HOUSE)] * 3, [(HOUSE, [("fx_heal", 1)])])
case("Good Goblin Housekeeping: not with a deck that is too small", e("cannot be activated", f"CAN(LOCATION_HAND,{HOUSE})", "false")
     + f"T.run(function() T.deck(0,{ELF}) T.deck(0,{ELF}) end)\n" + e("enough cards", f"CAN(LOCATION_HAND,{HOUSE})", "true"),
     [hand(0, HOUSE), deck(0, ELF), deck(0, ELF), deck(0, ELF)] + [grave(0, HOUSE)] * 3, deck=0)
CRUSH = 15800838
case("Mind Crush: every copy, modified ones too", f"Duel.AnnounceCard=function() return {MOKEY} end\nT.sset({CRUSH})\nT.pass()\nT.pass()\nT.use({CRUSH})\n" + e("ELF stays", H1, 1) + e("4 and the one drawn", n(1, "GRAVE", MOKEY), 5),
     [hand(0, CRUSH), hand(0, OX), hand(1, "v1"), hand(1, ELF)] + [hand(1, MOKEY)] * 3, [(MOKEY, [("power", 50)])])
CROSSOUT = 71044499
case("Nobleman of Crossout: every copy in both decks", f"T.use({CROSSOUT})\n" + e("mine", n(0, "DECK", BUG), 0) + e("theirs", n(1, "DECK", BUG), 0)
     + e("banished", "+".join([n(0, "REMOVED", BUG), n(1, "REMOVED", BUG), n(0, "HAND", BUG)]), 7),
     [hand(0, CROSSOUT), field(1, "v1", SET), deck(1, "v1")] + [deck(0, BUG)] * 3 + [deck(1, BUG)] * 2, [(BUG, [("power", 50)])])
LEVELUP, HORUS4, HORUS6 = 25290459, 75830094, 11224103
case("Level Up!: with modified copies", f"T.use({LEVELUP})\n" + e("LV6 is there", n(0, "MZONE", HORUS6), 1), [hand(0, LEVELUP), field(0, "v1"), hand(0, "v2")],
     [(HORUS4, [("power", 50)]), (HORUS6, [("power", 50)])])
TROOP = 55013285
case("Troop Dragon: 1 of 5", ENEMY_ATTACKS + e("1 copy", n(0, "MZONE", TROOP), 1), [field(0, TROOP), field(1, OX), deck(0, "v1")] + [deck(0, TROOP)] * 4, [(TROOP, [("power", 50)])])
MOTH, COCOON, GREAT = 58192742, 40240595, 14141448
case("Great Moth: on the 4th of my turns with the Cocoon", f"T.use({COCOON})\n" + e("DEF 2000", f"T.def(0,{MOTH})", 2000) + MY_NEXT_TURN * 3
     + e("too early", f"T.find(0,LOCATION_HAND,{GREAT}):IsSpecialSummonable()", "false") + MY_NEXT_TURN + e("now", f"T.find(0,LOCATION_HAND,{GREAT}):IsSpecialSummonable()", "true"),
     [hand(0, COCOON), hand(0, GREAT), field(0, MOTH)], deck=30)

# ================ "up to", "once per turn", "any number"
GAIA, KYCOO, DJAR, PYRO = 51355346, 88240808, 73414375, 13179332
IGNITIONS = """
do
	local old=Card.RegisterEffect
	Card.RegisterEffect=function(c,x,...) if x:IsHasType(EFFECT_TYPE_IGNITION) then IGN=IGN or {} IGN[c:GetOriginalCode()]=x end return old(c,x,...) end
end
"""
case("Gaia Soul: once per turn", IGNITIONS + f"T.use({GAIA})\n" + e("+1000", f"T.atk(0,{GAIA})", 3000) + e("not again", f"IGN[{GAIA}]:IsActivatable(0)", "false"),
     [field(0, GAIA)] + [field(0, PYRO)] * 4)
case("Dimension Jar: my Kycoo does not stop me", f"T.flip({DJAR})\n" + e("3 of theirs banished", "T.count(1,LOCATION_REMOVED)", 3) + e("mine are safe", "T.count(0,LOCATION_REMOVED)-1", 0),
     [field(0, DJAR, SET), field(0, KYCOO)] + [grave(1, OX)] * 5 + [grave(0, OX)] * 5)
case("Dimension Jar: up to 3 each", f"T.flip({DJAR})\n" + e("3 of theirs", "T.count(1,LOCATION_REMOVED)", 3) + e("3 of mine", "T.count(0,LOCATION_REMOVED)-1", 3),
     [field(0, DJAR, SET)] + [grave(1, OX)] * 5 + [grave(0, OX)] * 5)
BIGEYE, TELESCOPE = 16768387, 17092736
case("Big Eye: as many cards as announced", "Duel.AnnounceNumberRange=function() return 2 end\nDuel.SortDecktop=function(a,b,c) SORTED=c end\n"
     f"T.flip({BIGEYE})\n" + e("sorted", "SORTED", 2), [field(0, BIGEYE, SET)])
case("Ancient Telescope: the top 5, no question", "Duel.AnnounceLevel=function() ASKLV=true return 1 end\nDuel.ConfirmCards=function(p,g) SEEN=#g end\n"
     f"T.use({TELESCOPE})\n" + e("cards", "SEEN", 5) + e("asked", "ASKLV", "nil"), [hand(0, TELESCOPE)])
case("Ancient Telescope: 2 cards left", "Duel.ConfirmCards=function(p,g) SEEN=#g end\n" + f"T.use({TELESCOPE})\n" + e("cards", "SEEN", 2), [hand(0, TELESCOPE), deck(1, OX), deck(1, OX), deck(0, OX), deck(0, OX)], deck=0)
WALL = 17078030
for lp, last, offers in ((8000, 8000, 8), (40000, 40000, 40), (255000, 250000, 115), (1000000, 1000000, 190), (87654321, 60000000, 250)):
    case(f"Wall of Revealing Light: {lp} LP", "Duel.AnnounceNumber=function(p,...) OFFERED={...} return OFFERED[2] end\n"
         f"T.sset({WALL})\n" + MY_NEXT_TURN + f"T.use({WALL})\n" + e("fits in the message", f"#OFFERED<={offers}", "true") + e("first", "OFFERED[1]", 1000) + e("last", "OFFERED[#OFFERED]", last) + e("paid", LP0, lp - 2000),
         [hand(0, WALL)], lp=(lp, 8000))

# ================ cards 0-270
ERASER = 3055837
case("Trap of Board Eraser: not for damage to the opponent", f"T.sset({ERASER})\n" + MY_NEXT_TURN + f"T.use({HINOTAMA},{ERASER})\n" + e("still set", n(0, "SZONE", ERASER), 1) + e("500 damage", LP1, 7500) + e("no discard", n(1, "GRAVE", ELF), 0),
     [hand(0, ERASER), hand(0, HINOTAMA), hand(1, ELF)])
case("Trap of Board Eraser: against damage to me", f"T.sset({ERASER})\nT.pass()\nT.use({HINOTAMA},{ERASER})\n" + e("no damage", LP0, 8000) + e("discard", n(1, "GRAVE", ELF), 1),
     [hand(0, ERASER), hand(1, HINOTAMA), hand(1, ELF)])
YATA = 3078576
case("Yata-Garasu: skips the next draw", MY_NEXT_TURN + f"T.summon({YATA})\nT.battle()\nT.pass()\n" + e("no draw", "T.count(1,LOCATION_DECK)", 19) + MY_NEXT_TURN + e("draws again", "T.count(1,LOCATION_DECK)", 18), [hand(0, YATA)])
case("Yata-Garasu: damage in the opponent's own turn", ENEMY_ATTACKS + e("damage", LP1, 7900) + MY_NEXT_TURN + e("one draw only", "T.count(1,LOCATION_DECK)", 19) + MY_NEXT_TURN + e("draws again", "T.count(1,LOCATION_DECK)", 18),
     [field(0, "v1"), field(1, MOKEY)], [(YATA, [("power", 200)])])
ENERGY = 5703682
case("Thousand Energy: only until the End Phase", f"T.use({ENERGY})\n" + e("+1000", "T.atk(0,V[1])", 1500) + "T.pass()\n" + e("alive", "T.mon(0,V[1])~=nil", "true") + e("back to normal", "T.atk(0,V[1])", 500),
     [hand(0, ENERGY), field(0, "v1")], [(INSECT, [("stalwart", 1)])])
case("Thousand Energy: destroys them", f"T.use({ENERGY})\nT.pass()\n" + e("gone", M0, 0), [hand(0, ENERGY), field(0, INSECT)])
MAZERA, ZERA, PANDE = 6133894, 66073051, 94585852
for mine in (True, False):
    case(f"Mazera DeVille: Pandemonium on {'my' if mine else 'the other'} side", field_spell(0 if mine else 1, PANDE) + rule_summon(MAZERA)
         + e("summoned", n(0, "MZONE", MAZERA), 1) + e("cards of the opponent", H1, 0 if mine else 3), [hand(0, MAZERA), field(0, ZERA)] + [hand(1, ELF)] * 3)
case("Mazera DeVille: not without Pandemonium", e("cannot come", f"T.find(0,LOCATION_HAND,{MAZERA}):IsSpecialSummonable()", "false"), [hand(0, MAZERA), field(0, ZERA)])
RIOT, HANE = 9074847, 7089711
THEIRS = "do local st=Duel.SelectTarget Duel.SelectTarget=function(p,f,sp,a,b,...) return st(p,f,sp,0,b,...) end end\n"  # targets are cards of the other side
case("Major Riot: any Level", THEIRS + f"T.sset({RIOT})\nT.pass()\nT.flip({HANE})\n" + chained(RIOT) + e("1 of mine, the other was already in the hand", "Duel.GetMatchingGroupCount(Card.IsFacedown,0,LOCATION_MZONE,0,nil)", 1)
     + e("theirs too", "Duel.GetMatchingGroupCount(Card.IsFacedown,1,LOCATION_MZONE,0,nil)", 2),
     [hand(0, RIOT), field(1, HANE, SET), field(0, SKULL), field(0, SKULL), field(1, SKULL)])
FIEND = 12470447
case("Curse of Fiend: from the hand in my Standby Phase", f"T.pass()\nT.pass()\n" + chained(FIEND) + e("used", n(0, "GRAVE", FIEND), 1) + e("OX lies", f"T.mon(0,{OX}):IsDefensePos()", "true"), [hand(0, FIEND), field(0, OX)])
AMP, JINZO = 303660, 77585513
case("Amplifier: takes Jinzo along", f"T.use({AMP})\n" + destroy(0, "SZONE", AMP) + e("Jinzo is gone", M0, 0), [hand(0, AMP), field(0, "v1")], [(JINZO, [("power", 50)])])
FAN = 4149689
case("Goblin Fan: no flip effect", f"T.flip({BUG})\n" + e("destroyed", n(0, "GRAVE", BUG), 1) + e("OX is safe", M1, 1), [st(1, FAN), field(0, BUG, SET), field(1, OX)])
TIGER = 10979723
case("Amazoness Tiger: only 1, modified or not", e("one", n(0, "MZONE", TIGER), 1), [field(0, TIGER), field(0, "v1")], [(TIGER, [("power", 50)])])
FISHER, ALO, SNARE, DECREE = 3643300, 295517, 3682106, 51452091
case("Legendary Fisherman: a modified A Legendary Ocean is Umi", field_spell(0, "V[1]") + ENEMY_ATTACKS + e("cannot be attacked, direct damage", LP0, 6300) + e("alive", n(0, "MZONE", FISHER), 1),
     [field(0, FISHER), field(1, OX)], [(ALO, [("fertile_land", 100)])])
case("Double Snare: Jinzo", f"T.use({SNARE})\n" + e("Jinzo", M1, 0), [hand(0, SNARE), field(1, "v1")], [(JINZO, [("power", 50)])])
case("Double Snare: Royal Decree", f"T.use({SNARE})\n" + e("Decree", n(1, "SZONE", DECREE), 0), [hand(0, SNARE), st(1, DECREE)])
WORLD, TSKULL, TMASK = 15259703, 91842653, 16392422
case("Toon monsters: fall with a modified Toon World", destroy(0, "SZONE", "V[1]") + e("gone", M0, 0), [st(0, "v1"), field(0, TMASK)], [(WORLD, [("sentinel", 100)])])
case("Toon Summoned Skull: Level 5 asks for a Tribute", rule_summon(TSKULL) + e("summoned", n(0, "MZONE", TSKULL), 1) + e("the Tribute", n(0, "GRAVE", OX), 1),
     [st(0, WORLD), hand(0, TSKULL), field(0, OX)])
ZERATO, SKY, ZERATON = 18378582, 56433456, 66073051
case("Archlord Zerato: needs the Sanctuary", e("not without it", f"T.find(0,LOCATION_HAND,{ZERATO}):IsSpecialSummonable()", "false") + f"T.use({SKY})\n" + e("with it", f"T.find(0,LOCATION_HAND,{ZERATO}):IsSpecialSummonable()", "true"),
     [hand(0, ZERATO), hand(0, SKY), field(0, ZERA)])
CRIO = 18654201
case("Criosphinx: the owner sends 1 card", f"T.run(function() Duel.SendtoHand(T.mon(1,{OX}),nil,REASON_EFFECT) end)\n" + e("1 of 3 left the hand", H1, 2), [field(0, CRIO), field(1, OX), hand(1, ELF), hand(1, ELF)])
ANDRO = 15013468
case("Andro Sphinx: half of an odd ATK", MY_NEXT_TURN + "T.battle()\n" + e("half of 825", LP1, 7587), [field(0, ANDRO), field(1, "v1", DEFENSE)], [(ELF, [("power", 25)])])
HAT = 15150365
case("White Magical Hat: 1 random card", MY_NEXT_TURN + "T.battle()\n" + e("1 of 3 discarded", H1, 2), [field(0, HAT), hand(1, ELF), hand(1, ELF)])
HATS = 81210420
case("Magical Hats: a deck with 1 Spell", f"T.sset({HATS})\nT.pass()\nT.battle()\n" + chained(HATS) + e("used", n(0, "GRAVE", HATS), 1) + e("alive", M0, 1),
     [hand(0, HATS), field(0, ELF, DEFENSE), field(1, OX), deck(0, HINOTAMA)], deck=5)
case("Magical Hats: 2 Spells", f"T.sset({HATS})\nT.pass()\nT.battle()\n" + chained(HATS) + e("used", n(0, "GRAVE", HATS), 1) + e("the hats are gone after the battle", M0 + "<2", "true"),
     [hand(0, HATS), field(0, ELF, DEFENSE), field(1, MOKEY), deck(0, HINOTAMA), deck(0, "v1")], [(HINOTAMA, [("fx_burn", 100)])], deck=5)

# ================ cards 1084-1355
SHOWN = "do local old=Duel.ConfirmCards Duel.ConfirmCards=function(p,g,...) SHOW=SHOW or {} SHOW[p]=(SHOW[p] or 0)+(type(g)=='Card' and 1 or #g) return old(p,g,...) end end\n"
MYSTIC = 87557188
case("The Stern Mystic: all Set cards of both players", SHOWN + f"T.flip({MYSTIC})\n" + e("theirs to me", "SHOW[0]", 2) + e("mine to them", "SHOW[1]", 1),
     [field(0, MYSTIC, SET), st(0, HINOTAMA, SET), st(1, HINOTAMA, SET), field(1, OX, SET)])
case("The Stern Mystic: only mine are Set", SHOWN + f"T.flip({MYSTIC})\n" + e("mine to them", "SHOW[1]", 1), [field(0, MYSTIC, SET), st(0, HINOTAMA, SET)])
WAVE, MAGICIAN = 87880531, 46986414
case("Diffusion Wave-Motion: only against a monster", MY_NEXT_TURN + e("nobody there", f"CAN(LOCATION_HAND,{WAVE})", "false") + f"T.run(function() T.field(1,{ELF}) end)\n"
     + e("a monster is there", f"CAN(LOCATION_HAND,{WAVE})", "true"), [hand(0, WAVE), field(0, MAGICIAN)])
case("Diffusion Wave-Motion: attacks each monster once", MY_NEXT_TURN + f"T.use({WAVE})\nT.battle()\n" + e("both destroyed", M1, 0) + e("cost", LP0, 7000) + e("no direct attack, OX stays home", LP1, 6400),
     [hand(0, WAVE), field(0, MAGICIAN), field(0, OX), field(1, OX), field(1, OX)])
DRILL, PARASITE = 88733579, 27911549
case("Drill Bug: you can", MY_NEXT_TURN + "T.run(function() Duel.ShuffleDeck=function() SHUFFLED=true end end)\nT.battle()\n" + e("damage", LP1, 6900) + e("nothing done to the Deck", "SHUFFLED", "nil"),
     [field(0, DRILL)] + [deck(0, OX)] * 3 + [deck(0, PARASITE)] + [deck(0, OX)] * 4, ask=False)
case("Drill Bug: puts it on top", MY_NEXT_TURN + "T.battle()\n" + e("on top", f"Duel.GetDecktopGroup(0,1):GetFirst():GetCode()", PARASITE), [field(0, DRILL)] + [deck(0, OX)] * 3 + [deck(0, "v1")] + [deck(0, OX)] * 4, [(PARASITE, [("power", 50)])])
RECOVERY = 93108433
case("Monster Recovery: not alone in the hand", "T.run(function() Duel.SendtoDeck(T.find(0,LOCATION_HAND,%d),nil,0,REASON_EFFECT) end)\n" % MOKEY + e("no other card", f"T.find(0,LOCATION_HAND,{RECOVERY}):GetActivateEffect():IsActivatable(0)", "false")
     + f"T.run(function() T.hand(0,{ELF}) end)\n" + e("another card", f"T.find(0,LOCATION_HAND,{RECOVERY}):GetActivateEffect():IsActivatable(0)", "true"), [hand(0, RECOVERY), field(0, OX)])
case("Monster Recovery: draws as many", f"T.use({RECOVERY})\n" + e("OX is back", n(0, "MZONE", OX), 0) + e("3 cards again", H0, 3), [hand(0, RECOVERY), hand(0, ELF), hand(0, ELF), field(0, OX)])
MORALE, BLAST, NUZZLER, SHIELDCRUSH = 93671934, 98239899, 99597615, 30683373
case("Morale Boost: an Equip Spell", f"T.use({NUZZLER})\n" + e("+1000", LP0, 9000) + destroy(0, "SZONE", NUZZLER) + e("-1000", LP0 + "+500*" + n(0, "DECK", NUZZLER), 8000), [st(0, MORALE), hand(0, NUZZLER), field(0, OX)])
case("Morale Boost: an equipped Trap is no Equip Spell", f"T.sset({BLAST})\nT.pass()\nT.use({OOKAZI},{BLAST})\n" + e("equipped", f"T.find(0,LOCATION_SZONE,{BLAST}):GetEquipTarget()~=nil", "true")
     + e("only Ookazi", LP0, 7200) + destroy(0, "SZONE", BLAST) + e("no 1000 damage", LP0, 7200), [st(0, MORALE), hand(0, BLAST), hand(1, OOKAZI), field(0, OX), field(1, ELF)])
SCARRED, ARCHFIEND = 94463200, 49881766
case("Battle-Scarred: goes when the monster leaves", f"T.sset({SCARRED})\nT.pass()\nT.use({OOKAZI},{SCARRED})\n" + e("there", n(0, "SZONE", SCARRED), 1)
     + f"T.run(function() Duel.SendtoHand(T.mon(0,{ARCHFIEND}),nil,REASON_EFFECT) end)\n" + e("destroyed", n(0, "GRAVE", SCARRED), 1), [hand(0, SCARRED), hand(1, OOKAZI), field(0, ARCHFIEND)])
case("Battle-Scarred: takes the monster along", f"T.sset({SCARRED})\nT.pass()\nT.use({OOKAZI},{SCARRED})\n" + destroy(0, "SZONE", SCARRED) + e("destroyed", n(0, "GRAVE", ARCHFIEND), 1),
     [hand(0, SCARRED), hand(1, OOKAZI), field(0, "v1")], [(ARCHFIEND, [("power", 50)])])
SECRET, ROBBIN = 99351431, 88279736
DISCARDED = "Duel.GetMatchingGroupCount(Card.IsReason,1,LOCATION_GRAVE,0,nil,REASON_DISCARD)"
case("The Secret of the Bandit: a discard", MY_NEXT_TURN + f"T.use({SECRET})\nT.battle()\n" + e("1 card discarded", DISCARDED, 1), [hand(0, SECRET), field(0, OX), hand(1, ELF), hand(1, ELF)])
case("Robbin' Goblin: a discard, and an empty hand", MY_NEXT_TURN + "T.battle()\n" + e("the only card", DISCARDED, 1) + e("damage", LP1, 8000 - 1700 - 2500), [st(0, ROBBIN), field(0, OX), field(0, SKULL)])
DESIGNATOR = 89801755
case("Abyssal Designator: nothing there", SHOWN + "Duel.AnnounceAttribute=function() return ATTRIBUTE_FIRE end\nDuel.AnnounceRace=function() return RACE_PYRO end\n" + f"T.use({DESIGNATOR})\n"
     + e("I see their hand only", "SHOW[0]", 2) + e("cost", LP0, 7000), [hand(0, DESIGNATOR), hand(0, ELF), hand(1, ELF), hand(1, OX)])
case("Abyssal Designator: modified copy", "Duel.AnnounceAttribute=function() return ATTRIBUTE_EARTH end\nDuel.AnnounceRace=function() return RACE_BEASTWARRIOR|RACE_WARRIOR end\n" + f"T.use({DESIGNATOR})\n"
     + e("sent", n(1, "GRAVE", OX), 1), [hand(0, DESIGNATOR), deck(1, "v1")], [(OX, [("power", 50)])])
KIRYU, BLADE = 84814897, 11321183
case("Kiryu: Dark Blade attacks directly", IGNITIONS + MY_NEXT_TURN + f"T.use({KIRYU})\n" + e("+900", f"T.atk(0,V[1])", 2700) + f"T.use({KIRYU})\n" + e("tributed", n(0, "GRAVE", KIRYU), 1)
     + e("may attack directly", f"T.mon(0,V[1]):IsHasEffect(EFFECT_DIRECT_ATTACK)~=nil", "true"), [field(0, KIRYU), field(0, "v1"), field(1, SKULL)], [(BLADE, [("armor", 50)])])
ROOM = 85562745
case("Dark Room of Nightmare: 300 more, once", f"T.use({HINOTAMA})\n" + e("500 + 300", LP1, 7200), [st(0, ROOM), hand(0, HINOTAMA)])
case("Dark Room of Nightmare: two of them do not feed each other", f"T.use({HINOTAMA})\n" + e("500 + 2 x 300", LP1, 6900), [st(0, ROOM), st(0, "v1"), hand(0, HINOTAMA)], [(ROOM, [("sentinel", 100)])])
FIREFLY = 87340664
case("Atomic Firefly: who destroyed it", ENEMY_ATTACKS + e("1000 to the attacker", LP1, 7000), [field(0, FIREFLY), field(1, OX)])
TURTLE = 95727991
case("Catapult Turtle: half of an odd ATK", f"T.use({TURTLE})\n" + e("damage", LP1 + ">=8000-862 and " + LP1 + "<8000", "true"), [field(0, TURTLE), field(0, "v1")], [(OX, [("power", 25)])])
ECTO = 97342942
case("Ectoplasmer: half of the ATK in the text", f"T.pass()\n" + e("850 or 500", LP1 + "<8000", "true"), [st(0, ECTO), field(0, OX)])
IMMORTAL = 84926738
case("The Immortal of Thunder: lose 5000 after the flip", f"T.flip({IMMORTAL})\n" + e("+3000", LP0, 11000) + destroy(0, "MZONE", IMMORTAL) + e("-5000", LP0, 6000), [field(0, IMMORTAL, SET)])

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or any(w.lower() in c.name.lower() for w in wanted)]
    sys.exit(1 if report(run_cases(cases)) else 0)
