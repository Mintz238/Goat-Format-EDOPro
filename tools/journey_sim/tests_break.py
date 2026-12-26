"""The rule BREAK of the duel core (processor.cpp, loop_hit): a combo that repeats 10 times without the player choosing
anything is cut; what only happens often is left alone.

  python tools/journey_sim/tests_break.py
"""
import sys

from journey_sim import Case, run_cases, report, SZONE, ATTACK
from tests_mods import e, field, NEXT_TURN, MOKEY, OX

LIB = """
N={}
local function hit(i) N[i]=(N[i] or 0)+1 end
function total() local t=0 for _,v in pairs(N) do t=t+v end return t end
--an effect of the game itself, applied without a chain
function CONT(i,code,con,op)
	local e=Effect.GlobalEffect()
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) e:SetCode(code)
	e:SetCondition(function(...) return not con or con(...) end)
	e:SetOperation(function(...) hit(i) op(...) end)
	Duel.RegisterEffect(e,0)
	return e
end
--a trigger effect of a monster on the field (kind: EFFECT_TYPE_TRIGGER_F or _O)
function TRIG(i,p,kind,code,con,op,limit)
	local c=T.field(p,%d)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD+kind) e:SetCode(code) e:SetRange(LOCATION_MZONE)
	if limit then e:SetCountLimit(limit) end
	e:SetProperty(EFFECT_FLAG_DELAY)
	e:SetCondition(function(...) return not con or con(...) end)
	e:SetOperation(function(...) hit(i) op(...) end)
	c:RegisterEffect(e)
	return c
end
function FOR(p) return function(e,tp,eg,ep) return ep==p end end
""" % OX

CASES = []


def case(name, lua, breaks, **kw):
    CASES.append(Case(name, LIB + lua, breaks=breaks, lp=(100000, 100000), **kw))


START = "T.run(function() Duel.Damage(1,100,REASON_EFFECT) end)\n"
STILL = "T.run(function() Duel.Damage(0,5,REASON_RULE) end)\n" + e("the duel goes on", "T.lp(0)", 99995)

# two effects without a chain: damage heals, healing hurts
case("ring of 2, no chain", "CONT(1,EVENT_DAMAGE,FOR(1),function() Duel.Recover(1,100,REASON_EFFECT) end)\n"
     "CONT(2,EVENT_RECOVER,FOR(1),function() Duel.Damage(1,100,REASON_EFFECT) end)\n"
     + START + e("first effect", "N[1]", 10) + e("second effect", "N[2]", 10) + STILL, 1)
# an effect that lets monsters battle while it resolves (the phase changes under it), then sets off one trigger 15 times
case("a battle inside an effect", "T.run(function()\nT.field(1,%d)\nTRIG(1,0,EFFECT_TYPE_TRIGGER_F,EVENT_DAMAGE,FOR(1),function()\n"
     "Duel.CalculateDamage(Duel.GetFieldGroup(0,LOCATION_MZONE,0):GetFirst(),Duel.GetFieldGroup(1,LOCATION_MZONE,0):GetFirst())\n"
     "for i=1,15 do Duel.Recover(0,100,REASON_EFFECT) end end,1)\nend)\n"
     "CONT(2,EVENT_RECOVER,FOR(0),function() Duel.Damage(0,1,REASON_EFFECT) end)\n" % OX
     + START + e("the effect", "N[1]", 1) + e("the trigger", "N[2]", 15), 0)
# the same with chains
PAIR = """T.run(function()
TRIG(1,0,EFFECT_TYPE_TRIGGER_%s,EVENT_DAMAGE,FOR(1),function() Duel.Recover(1,100,REASON_EFFECT) end)
TRIG(2,1,EFFECT_TYPE_TRIGGER_%s,EVENT_RECOVER,FOR(1),function() Duel.Damage(1,100,REASON_EFFECT) end)
end)
"""
case("ring of 2, chains", PAIR % ("F", "F") + START + e("first effect", "N[1]", 10) + e("second effect", "N[2]", 10) + STILL, 1)
case("optional, taken by a program", PAIR % ("O", "O") + START + e("first effect", "N[1]", 10) + STILL, 1, answer=(1, 0))
# a person says yes every time: that is a choice, nothing is cut (the effect itself stops after 25)
case("optional, taken by hand", (PAIR % ("O", "O")).replace("EVENT_DAMAGE,FOR(1)", "EVENT_DAMAGE,function() return (N[1] or 0)<25 end")
     + START + e("first effect", "N[1]", 25) + STILL, 0, answer=(1, 1))
case("by hand, but only forced effects", PAIR % ("F", "F") + START + e("first effect", "N[1]", 10) + STILL, 1, answer=(1, 1))
# ten cards that set each other off in a circle
RING = """for i=1,%d do CONT(i,EVENT_CUSTOM+i,nil,function(e) Duel.RaiseEvent(e:GetHandler(),EVENT_CUSTOM+i%%%d+1,e,0,0,0,0) end) end
T.run(function() Duel.RaiseEvent(Duel.CreateToken(0,%d),EVENT_CUSTOM+1,nil,0,0,0,0) end)
"""
for n in (1, 3, 10, 25):
    case("ring of %d" % n, RING % (n, n, MOKEY) + e("first", "N[1]", 10) + e("last", "N[%d]" % n, 10) + STILL, 1)
case("ring of 10 with chains", """T.run(function() for i=1,10 do
TRIG(i,(i-1)//5,EFFECT_TYPE_TRIGGER_F,EVENT_CUSTOM+i,nil,function(e) Duel.RaiseEvent(e:GetHandler(),EVENT_CUSTOM+i%%10+1,e,0,0,0,0) end) end end)
T.run(function() Duel.RaiseEvent(Duel.CreateToken(0,%d),EVENT_CUSTOM+1,nil,0,0,0,0) end)
""" % MOKEY + e("all", "total()", 100) + STILL, 1)
# often, but no loop
case("12 hits of one effect", "CONT(1,EVENT_DAMAGE,FOR(1),function() Duel.Recover(0,1,REASON_EFFECT) end)\n"
     "T.run(function() for i=1,12 do Duel.Damage(1,100,REASON_EFFECT) end end)\n" + e("all 12", "N[1]", 12), 0)
case("12 hits, chains", "T.run(function() TRIG(1,0,EFFECT_TYPE_TRIGGER_F,EVENT_DAMAGE,FOR(1),function() Duel.Recover(0,1,REASON_EFFECT) end) end)\n"
     "T.run(function() for i=1,12 do Duel.Damage(1,100,REASON_EFFECT) end end)\n" + e("all 12", "N[1]", 12), 0)
case("30 separate actions", "T.run(function() TRIG(1,0,EFFECT_TYPE_TRIGGER_F,EVENT_DAMAGE,FOR(1),function() Duel.Recover(0,1,REASON_EFFECT) end) end)\n"
     + START * 30 + e("all 30", "N[1]", 30), 0)
case("a line of 30 different effects", "for i=1,30 do CONT(i,EVENT_CUSTOM+i,nil,function(e) Duel.RaiseEvent(e:GetHandler(),EVENT_CUSTOM+i+1,e,0,0,0,0) end) end\n"
     "T.run(function() Duel.RaiseEvent(Duel.CreateToken(0,%d),EVENT_CUSTOM+1,nil,0,0,0,0) end)\n" % MOKEY + e("all 30", "total()", 30), 0)
case("9 rounds that end by themselves", "CONT(1,EVENT_DAMAGE,FOR(1),function() Duel.Recover(1,100,REASON_EFFECT) end)\n"
     "CONT(2,EVENT_RECOVER,function(e,tp,eg,ep) return ep==1 and N[1]<9 end,function() Duel.Damage(1,100,REASON_EFFECT) end)\n"
     + START + e("first effect", "N[1]", 9), 0)
# one effect that sets off two: the lines multiply, the total stays small
case("loop that doubles", "CONT(1,EVENT_CUSTOM+1,nil,function(e) for i=1,2 do Duel.RaiseEvent(e:GetHandler(),EVENT_CUSTOM+1,e,0,0,0,0) end end)\n"
     "T.run(function() Duel.RaiseEvent(Duel.CreateToken(0,%d),EVENT_CUSTOM+1,nil,0,0,0,0) end)\n" % MOKEY
     + e("cut early", "N[1]<=80", "true") + STILL, 1)
# a phase effect without a limit would be offered for ever
case("Standby Phase effect without a limit", "T.run(function() TRIG(1,1,EFFECT_TYPE_TRIGGER_F,EVENT_PHASE+PHASE_STANDBY,nil,function() Duel.Recover(1,1,REASON_EFFECT) end) end)\n"
     + NEXT_TURN + e("cut in both turns", "N[1]", 20) + STILL, 2)
case("End Phase effect without a limit, no chain", "CONT(1,EVENT_PHASE+PHASE_END,nil,function() Duel.Recover(1,1,REASON_EFFECT) end)\n"
     + NEXT_TURN + e("cut in both End Phases", "N[1]", 20) + STILL, 2)
case("Standby Phase effect with a limit", "T.run(function() TRIG(1,1,EFFECT_TYPE_TRIGGER_F,EVENT_PHASE+PHASE_STANDBY,nil,function() Duel.Recover(1,1,REASON_EFFECT) end,1) end)\n"
     + NEXT_TURN + e("once a turn", "N[1]", 2), 0)
# through the adjustment of the field (state checks), where the engine knows no cause
case("ring through EVENT_ADJUST", "local flag=false\nT.run(function() TRIG(1,0,EFFECT_TYPE_TRIGGER_F,EVENT_DAMAGE,FOR(1),function() flag=true end) end)\n"
     "CONT(2,EVENT_ADJUST,function() return flag end,function() flag=false Duel.Damage(1,1,REASON_EFFECT) end)\n"
     + START + e("cut", "N[1]", 10) + STILL, 1)
# effects registered anew in every round
case("ring of new effects", """local function again()
	local e=CONT(1,EVENT_CUSTOM+1,nil,function(e) e:Reset() again2() Duel.RaiseEvent(e:GetHandler(),EVENT_CUSTOM+1,e,0,0,0,0) end)
end
again2=again again()
T.run(function() Duel.RaiseEvent(Duel.CreateToken(0,%d),EVENT_CUSTOM+1,nil,0,0,0,0) end)
""" % MOKEY + e("cut", "N[1]<=60 and N[1]>=10", "true") + STILL, 1)
# the next action may start it again, and it is cut again
case("cut twice", PAIR % ("F", "F") + START + START + e("first effect", "N[1]", 20) + STILL, 2)
# real cards: Appropriate on both sides, each one draws 2 cards when the other player draws
case("Appropriate against Appropriate", "T.run(function() Duel.Draw(0,1,REASON_EFFECT) end)\n" + e("cards left in both Decks", "T.count(0,LOCATION_DECK)>0 and T.count(1,LOCATION_DECK)>0", "true") + STILL, 1,
     cards=[(p, 48539234, SZONE, ATTACK) for p in (0, 1)], deck=60)
# the rest of the game keeps working while the ring is silent
case("other effects still work", PAIR % ("F", "F") + "CONT(3,EVENT_DAMAGE,FOR(0),function() Duel.Recover(1,7,REASON_RULE) end)\n"
     + START + STILL + e("third effect", "N[3]", 1), None)

if __name__ == "__main__":
    want = sys.argv[1:]
    picked = [c for c in CASES if not want or any(w in c.name for w in want)]
    sys.exit(1 if report(run_cases(picked), verbose=True) else 0)
