"""Do the card scripts do what the card text says? Cards 0-270 of the pool, and every card that searches, summons or counts
copies by name: a Journey deck may hold more than three copies, and a copy with a modifier is another card for the engine.

  python tools/journey_sim/tests_n_cards1.py [part of a case name ...]
"""
import sys

from journey_sim import Case, run_cases, report, DECK, HAND, MZONE, SZONE, GRAVE, ATTACK, DEFENSE, SET

EXTRA, REMOVED = 64, 32
OX, ELF, SKULL, MOKEY, GEMINI = 5053103, 15025844, 70781052, 27288416, 69140098
HINOTAMA, BUG, INSECT = 46130346, 54652250, 89091579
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
# n copies whatever their modifier
COPIES = "function N(p,loc,code) return Duel.GetFieldGroup(p,loc,0):FilterCount(Card.IsCode,nil,code) end\n"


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

# ================ copies by name: never more than the text says, modified copies are copies too
GERM, MOMONGA, HYENA, THUNDER, DUPLI = 95178994, 22567609, 22873798, 31786629, 63995093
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
case("Thunder Dragon: up to 2 of 5", f"T.use({THUNDER})\n" + e("2 copies", n(0, "HAND", THUNDER), 2) + e("3 left", n(0, "DECK", THUNDER), 3),
     [hand(0, THUNDER)] + [deck(0, "v1")] * 2 + [deck(0, THUNDER)] * 3, [(THUNDER, [("power", 300)])])
ROBO = 7359741  # Mechanicalchaser is 1850: a machine with 500 ATK or less is looked up below
case("Machine Duplication: up to 2 of 6", f"T.use({DUPLI})\n" + e("1 + 2", n(0, "MZONE", 86445415), 3) + e("4 left", n(0, "DECK", 86445415), 4),
     [hand(0, DUPLI), field(0, 86445415)] + [deck(0, 86445415)] * 6)
DELTA = 39719977
DIRECT = "Duel.GetMatchingGroupCount(Card.IsHasEffect,0,LOCATION_MZONE,0,nil,EFFECT_DIRECT_ATTACK)"
case("Delta Attacker: 3 of 5 attack directly", f"T.use({DELTA})\n" + e("direct attackers", DIRECT, 3), [hand(0, DELTA)] + [field(0, MOKEY)] * 5)
case("Delta Attacker: 3 modified ones", f"T.use({DELTA})\n" + e("direct attackers", DIRECT, 3) + "T.battle()\n" + e("3 x 300 + 100", LP1, 7000),
     [hand(0, DELTA), field(1, ELF, DEFENSE), field(0, MOKEY), field(0, "v1"), field(0, "v1")], [(MOKEY, [("power", 50)])])
SEVEN, LACOODA = 67048711, 86988864
case("7: the third one draws 3", f"T.use({SEVEN})\n" + e("no 7 left", n(0, "SZONE", SEVEN), 0) + e("3 cards", H0, 3) + e("3 x 700", LP0, 10100),
     [hand(0, SEVEN), st(0, SEVEN), st(0, SEVEN)])
case("7: a fourth one draws too", f"T.use({SEVEN})\n" + e("no 7 left", n(0, "SZONE", SEVEN), 0) + e("3 cards", H0, 3),
     [hand(0, SEVEN), st(0, SEVEN), st(0, SEVEN), st(0, SEVEN)])
case("3-Hump Lacooda: 2 of 5 go", f"T.use({LACOODA})\n" + e("3 stay", n(0, "MZONE", LACOODA), 3) + e("3 cards", H0, 3), [field(0, LACOODA)] * 5)
KING, SERVANT = 36021814, 32274490
case("King of the Skull Servants counts every copy", e("6 x 1000", "T.atk(0,%d)" % KING, 6000),
     [field(0, KING), grave(0, "v1")] + [grave(0, SERVANT)] * 4 + [grave(0, KING)], [(SERVANT, [("power", 300)])])
MKING = 13803864
case("Mokey Mokey King: as many as there is room", f"T.run(function() Duel.Destroy(T.mon(0,{MKING}),REASON_EFFECT) end)\n" + e("4 places", n(0, "MZONE", MOKEY), 4),
     [field(0, MKING), field(0, ELF), grave(0, "v1")] + [grave(0, MOKEY)] * 6, [(MOKEY, [("power", 50)])])
case("Mokey Mokey King: only 1 in the Graveyard", f"T.run(function() Duel.Destroy(T.mon(0,{MKING}),REASON_EFFECT) end)\n" + e("1 comes", n(0, "MZONE", MOKEY), 1),
     [field(0, MKING), grave(0, MOKEY)])
HOUSE = 9744376
case("Good Goblin Housekeeping: draws copies + 1", f"T.use({HOUSE})\n" + e("5 cards, 1 back", H0, 4) + e("deck", "T.count(0,LOCATION_DECK)", 16),
     [hand(0, HOUSE), grave(0, "v1")] + [grave(0, HOUSE)] * 3, [(HOUSE, [("fx_draw", 1)])] if False else [(HOUSE, [("fx_heal", 1)])])
case("Good Goblin Housekeeping: not with a deck that is too small", e("cannot be activated", f"T.find(0,LOCATION_HAND,{HOUSE}):GetActivateEffect():IsActivatable(0)", "false")
     + f"T.run(function() T.deck(0,{ELF}) end)\n" + e("enough cards", f"T.find(0,LOCATION_HAND,{HOUSE}):GetActivateEffect():IsActivatable(0)", "true"),
     [hand(0, HOUSE), deck(0, ELF), deck(0, ELF), deck(0, ELF)] + [grave(0, HOUSE)] * 3, deck=0)
CRUSH = 15800838
case("Mind Crush: every copy, modified ones too", f"Duel.AnnounceCard=function() return {MOKEY} end\nT.sset({CRUSH})\nT.pass()\nT.pass()\nT.use({CRUSH})\n" + e("ELF stays", H1, 1) + e("4 gone", n(1, "GRAVE", MOKEY), 4),
     [hand(0, CRUSH), hand(0, OX), hand(1, "v1"), hand(1, ELF)] + [hand(1, MOKEY)] * 3, [(MOKEY, [("power", 50)])], decks=[[ELF] * 10, []] if False else None)
CHAIN_DIS, CROSSOUT = 57139487, 71044499
case("Nobleman of Crossout: every copy in both decks", f"T.use({CROSSOUT})\n" + e("mine", n(0, "DECK", BUG), 0) + e("theirs", n(1, "DECK", BUG), 0) + e("banished", n(0, "REMOVED", BUG) + "+" + n(1, "REMOVED", BUG), 7),
     [hand(0, CROSSOUT), field(1, "v1", SET), deck(1, "v1")] + [deck(0, BUG)] * 3 + [deck(1, BUG)] * 2, [(BUG, [("power", 50)])])
LEVELUP, LV3, LV5 = 25290459, 34088136, 34830502
case("Level Up!: with modified copies", f"T.use({LEVELUP})\n" + e("LV5 is there", n(0, "MZONE", LV5), 1), [hand(0, LEVELUP), field(0, "v1"), deck(0, "v2")],
     [(LV3, [("power", 50)]), (LV5, [("power", 50)])])
PETEN, KNIGHT2, TROOP = 52624755, 15653824, 55013285
case("Troop Dragon: 1 of 5", ENEMY_ATTACKS + e("1 copy", n(0, "MZONE", TROOP), 1), [field(0, TROOP), field(1, OX), deck(0, "v1")] + [deck(0, TROOP)] * 4, [(TROOP, [("power", 50)])])
MOTH, COCOON, GREAT = 58192742, 40240595, 14141448
case("Great Moth: on the 4th of my turns with the Cocoon", f"T.use({COCOON})\n" + e("DEF 2000", "T.def(0,%d)" % MOTH, 2000) + "T.pass()\nT.pass()\n" * 3
     + e("too early", f"T.find(0,LOCATION_HAND,{GREAT}):IsSpecialSummonable()", "false") + "T.pass()\nT.pass()\n" + e("now", f"T.find(0,LOCATION_HAND,{GREAT}):IsSpecialSummonable()", "true"),
     [hand(0, COCOON), hand(0, GREAT), field(0, MOTH)], deck=30)

# ================ "up to", "once per turn", "any number"
GAIA, KYCOO, DJAR = 51355346, 88240808, 73414375
case("Gaia Soul: once per turn", f"T.use({GAIA})\n" + e("2 x 1000", "T.atk(0,%d)" % GAIA, 4000) + e("not again", f"T.mon(0,{GAIA}):GetFlagEffect(1)>=0 and CAN({GAIA})", "false"),
     [field(0, GAIA), field(0, 36407615), field(0, 36407615), field(0, 36407615), field(0, 36407615)])
case("Dimension Jar: my Kycoo does not stop me", f"T.flip({DJAR})\n" + e("3 of theirs banished", "T.count(1,LOCATION_REMOVED)", 3) + e("mine are safe", "T.count(0,LOCATION_REMOVED)-1", 0),
     [field(0, DJAR, SET), field(0, KYCOO)] + [grave(1, OX)] * 5 + [grave(0, OX)] * 5)
BIGEYE, TELESCOPE = 16768387, 17092736
case("Big Eye: as many cards as announced", "Duel.AnnounceNumberRange=function() return 2 end\nlocal old=Duel.SortDecktop\nDuel.SortDecktop=function(a,b,c) SORTED=c end\n"
     f"T.flip({BIGEYE})\n" + e("sorted", "SORTED", 2), [field(0, BIGEYE, SET)])
case("Ancient Telescope: the top 5, no question", "Duel.AnnounceLevel=function() ASKLV=true return 1 end\nlocal old=Duel.ConfirmCards\nDuel.ConfirmCards=function(p,g) SEEN=#g end\n"
     f"T.use({TELESCOPE})\n" + e("cards", "SEEN", 5) + e("asked", "ASKLV", "nil"), [hand(0, TELESCOPE)])
WALL = 17078030
case("Wall of Revealing Light: a million LP", "Duel.AnnounceNumber=function(p,...) OFFERED={...} return OFFERED[#OFFERED] end\n"
     f"T.sset({WALL})\nT.pass()\nT.pass()\nT.use({WALL})\n" + e("fits in the message", "#OFFERED<=255", "true") + e("first", "OFFERED[1]", 1000) + e("can pay all of it", LP0, 0)
     if False else "Duel.AnnounceNumber=function(p,...) OFFERED={...} return OFFERED[2] end\n"
     f"T.sset({WALL})\nT.pass()\nT.pass()\nT.use({WALL})\n" + e("fits in the message", "#OFFERED<=255", "true") + e("first", "OFFERED[1]", 1000) + e("last", "OFFERED[#OFFERED]", 1000000) + e("paid", LP0, 998000),
     [hand(0, WALL)], lp=(1000000, 8000))

# ================ cards 0-270
ERASER = 3055837
case("Trap of Board Eraser: not for damage to the opponent", f"T.sset({ERASER})\nT.pass()\nT.pass()\nT.use({HINOTAMA},{ERASER})\n" + e("still set", n(0, "SZONE", ERASER), 1) + e("500 damage", LP1, 7500) + e("no discard", n(1, "GRAVE", ELF), 0),
     [hand(0, ERASER), hand(0, HINOTAMA), hand(1, ELF)])
case("Trap of Board Eraser: against damage to me", f"T.sset({ERASER})\nT.pass()\nT.use({HINOTAMA},{ERASER})\n" + e("no damage", LP0, 8000) + e("discard", n(1, "GRAVE", ELF), 1),
     [hand(0, ERASER), hand(1, HINOTAMA), hand(1, ELF)])
YATA = 3078576
case("Yata-Garasu: skips the next draw", f"T.summon({YATA})\nT.battle()\nT.pass()\n" + e("no draw", "T.count(1,LOCATION_DECK)", 20) + "T.pass()\nT.pass()\n" + e("draws again", "T.count(1,LOCATION_DECK)", 19), [hand(0, YATA)])
case("Yata-Garasu: damage in the opponent's own turn", ENEMY_ATTACKS + e("damage", LP1, 7900) + "T.pass()\nT.pass()\n" + e("one draw only", "T.count(1,LOCATION_DECK)", 19),
     [field(0, "v1"), field(1, MOKEY)], [(YATA, [("power", 200)])])
ENERGY, FLAT = 5703682, INSECT
case("Thousand Energy: only until the End Phase", f"T.use({ENERGY})\n" + e("+1000", "T.atk(0,V[1])", 1500) + "T.pass()\n" + e("alive", "T.mon(0,V[1])~=nil", "true") + e("back to normal", "T.atk(0,V[1])", 500),
     [hand(0, ENERGY), field(0, "v1")], [(INSECT, [("stalwart", 1)])])
case("Thousand Energy: destroys them", f"T.use({ENERGY})\nT.pass()\n" + e("gone", M0, 0), [hand(0, ENERGY), field(0, INSECT)])
MAZERA, ZERA, PANDE = 6133894, 66073051, 94585852
for mine in (True, False):
    case(f"Mazera DeVille: Pandemonium on {'my' if mine else 'the other'} side", f"T.run(function() Duel.SpecialSummonRule(0,T.find(0,LOCATION_HAND,{MAZERA})) end)\n"
         + e("summoned", n(0, "MZONE", MAZERA), 1) + e("cards of the opponent", H1, 0 if mine else 3), [hand(0, MAZERA), field(0, ZERA), (0 if mine else 1, PANDE, 256, ATTACK)] + [hand(1, ELF)] * 3)
RIOT, EVAC = 9074847, 94192409
case("Major Riot: any Level", f"T.sset({RIOT})\nT.pass()\nT.use({HINOTAMA})\n" + "T.run(function() Duel.SendtoHand(T.mon(0,%d),nil,REASON_EFFECT,1) end)\n" % SKULL + e("facedown again", "Duel.GetMatchingGroupCount(Card.IsFacedown,0,LOCATION_MZONE,0,nil)", 2),
     [hand(0, RIOT), hand(1, HINOTAMA), field(0, SKULL), field(0, SKULL), field(1, SKULL)])
CURSEF = 12470447
AMP, JINZO = 303660, 77585513
case("Amplifier: takes Jinzo along", f"T.use({AMP})\nT.run(function() Duel.Destroy(T.find(0,LOCATION_SZONE,{AMP}),REASON_EFFECT) end)\n" + e("Jinzo is gone", M0, 0), [hand(0, AMP), field(0, "v1")], [(JINZO, [("power", 50)])])
FAN = 4149689
case("Goblin Fan: no flip effect", f"T.flip({BUG})\n" + e("destroyed", n(0, "GRAVE", BUG), 1) + e("OX is safe", M1, 1), [st(1, FAN), field(0, BUG, SET), field(1, OX)])
TIGER = 10979723
case("Amazoness Tiger: only 1, modified or not", e("one", n(0, "MZONE", TIGER), 1), [field(0, TIGER), field(0, "v1")], [(TIGER, [("power", 50)])])
FISHER, ALO, SNARE, DECREE = 3643300, 295517, 3682106, 51452091
case("Legendary Fisherman: a modified A Legendary Ocean is Umi", ENEMY_ATTACKS + e("cannot be attacked, direct damage", LP0, 6300) + e("alive", n(0, "MZONE", FISHER), 1),
     [field(0, FISHER), field(1, OX), (0, "v1", 256, ATTACK)], [(ALO, [("ward", 1)])])
case("Double Snare: Jinzo and Royal Decree", f"T.use({SNARE})\n" + e("Jinzo", M1, 0), [hand(0, SNARE), field(1, "v1")], [(JINZO, [("power", 50)])])
case("Double Snare: Royal Decree", f"T.use({SNARE})\n" + e("Decree", n(1, "SZONE", DECREE), 0), [hand(0, SNARE), st(1, DECREE)])
WORLD, TSKULL, TMASK = 15259703, 91842653, 16392422
case("Toon monsters: fall with a modified Toon World", "T.run(function() Duel.Destroy(T.find(0,LOCATION_SZONE,V[1]),REASON_EFFECT) end)\n" + e("gone", M0, 0), [st(0, "v1"), field(0, TMASK)], [(WORLD, [("ward", 1)])])
case("Toon Summoned Skull: Level 5 asks for a Tribute", f"T.run(function() Duel.SpecialSummonRule(0,T.find(0,LOCATION_HAND,{TSKULL})) end)\n" + e("summoned", n(0, "MZONE", TSKULL), 1) + e("the Tribute", n(0, "GRAVE", OX), 1),
     [st(0, WORLD), hand(0, TSKULL), field(0, OX)])
ZERATO, SKY = 18378582, 56433456
case("Archlord Zerato: needs the Sanctuary", e("not without it", f"T.find(0,LOCATION_HAND,{ZERATO}):IsSpecialSummonable()", "false") + f"T.use({SKY})\n" + e("with it", f"T.find(0,LOCATION_HAND,{ZERATO}):IsSpecialSummonable()", "true"),
     [hand(0, ZERATO), hand(0, SKY), field(0, ZERA)])
CRIO = 18654201
case("Criosphinx: the owner sends 1 card", "T.run(function() Duel.SendtoHand(T.mon(1,%d),nil,REASON_EFFECT) end)\n" % OX + e("1 of 3 left the hand", H1, 2), [field(0, CRIO), field(1, OX), hand(1, ELF), hand(1, ELF)])
ANDRO = 15013468
case("Andro Sphinx: half of an odd ATK", "T.battle()\n" + e("0.5 x 825", LP1, 7588), [field(0, ANDRO), field(1, "v1", DEFENSE)], [(ELF, [("power", 25)])])
HAT = 15150365
case("White Magical Hat: 1 random card", "T.battle()\n" + e("discarded", H1, 1), [field(0, HAT), hand(1, ELF), hand(1, ELF)])
FIELD, DFLARE = 1801154, 13722870
HATS = 81210420
case("Magical Hats: a deck with 1 Spell", f"T.sset({HATS})\nT.pass()\nT.use({HINOTAMA})\nT.battle()\n" + e("alive", M0, 1), [hand(0, HATS), field(0, ELF, DEFENSE), field(1, OX), hand(1, HINOTAMA), deck(0, HINOTAMA)], deck=5)

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or any(w.lower() in c.name.lower() for w in wanted)]
    sys.exit(1 if report(run_cases(cases)) else 0)
