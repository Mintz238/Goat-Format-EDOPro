--Test API of journey_sim (see sim.cpp). A case is a list of steps; the driver card's effect shows
--the next step in its description and the simulator carries it out. Steps run one at a time, after
--everything the previous one triggered has resolved. Players are 0 (moves first) and 1.
T={steps={},i=1}
local DRIVER=999999999
local RUN,PASS,BATTLE,USE,SUMMON,SPSUMMON,REPOS,MSET,SSET,CHAIN=1,2,3,4,5,6,7,8,9,10

local function step(a,code,fn,chain) T.steps[#T.steps+1]={a=a,code=code or 0,fn=fn,chain=chain} end
function T.run(fn) step(RUN,0,fn) end
function T.pass() step(PASS) end
function T.battle() step(BATTLE) end
function T.use(code,chain) step(USE,code,nil,chain) end
function T.summon(code) step(SUMMON,code) end
function T.mset(code) step(MSET,code) end
function T.sset(code) step(SSET,code) end
function T.flip(code) step(REPOS,code) end
function T.advance() T.i=T.i+1 end

function T.check(name,got,want)
	Debug.Message((got==want and "PASS " or "FAIL ")..name..": got "..tostring(got).." want "..tostring(want))
end
--check that runs as its own step, after everything before it has resolved
function T.expect(name,fn,want)
	T.run(function() T.check(name,fn(),want) end)
end

function T.lp(p) return Duel.GetLP(p) end
function T.count(p,loc) return Duel.GetFieldGroupCount(p,loc,0) end
function T.token(p,code) return Duel.CreateToken(p,code) end
--puts a card on the field without a summon (no summon triggers)
function T.field(p,code,pos)
	local c=Duel.CreateToken(p,code)
	Duel.MoveToField(c,p,p,LOCATION_MZONE,pos or POS_FACEUP_ATTACK,true)
	return c
end
function T.st(p,code,pos)
	local c=Duel.CreateToken(p,code)
	Duel.MoveToField(c,p,p,LOCATION_SZONE,pos or POS_FACEDOWN,true)
	return c
end
function T.hand(p,code) local c=Duel.CreateToken(p,code) Duel.SendtoHand(c,p,REASON_RULE) return c end
function T.deck(p,code) local c=Duel.CreateToken(p,code) Duel.SendtoDeck(c,p,SEQ_DECKTOP,REASON_RULE) return c end
function T.grave(p,code) local c=Duel.CreateToken(p,code) Duel.SendtoGrave(c,REASON_RULE) return c end
function T.find(p,loc,code)
	return Duel.GetFieldGroup(p,loc,0):Filter(function(c) return c:GetOriginalCode()==code end,nil):GetFirst()
end
function T.mon(p,code) return T.find(p,LOCATION_MZONE,code) end
function T.atk(p,code) local c=T.mon(p,code) return c and c:GetAttack() or -1 end
function T.def(p,code) local c=T.mon(p,code) return c and c:GetDefense() or -1 end
function T.n(p,loc,code)
	return Duel.GetFieldGroup(p,loc,0):FilterCount(function(c) return c:GetOriginalCode()==code end,nil)
end

--the driver card: banished face-up, its effects only say what to do next
T.driver={}
function T.driver.initial_effect(c)
	local function offer(kind,desc,op)
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_IGNITION)
		e:SetProperty(EFFECT_FLAG_BOTH_SIDE+EFFECT_FLAG_CANNOT_DISABLE+EFFECT_FLAG_UNCOPYABLE)
		e:SetRange(LOCATION_REMOVED)
		e:SetCondition(function(e)
			local d=desc()
			if not d then return false end
			e:SetDescription(d)
			return true
		end)
		e:SetOperation(op or function() end)
		c:RegisterEffect(e)
	end
	offer(RUN,function()
		local s=T.steps[T.i]
		if not s then return 0 end
		return s.a+s.code*16
	end,function()
		local s=T.steps[T.i]
		if s and s.a==RUN then
			T.i=T.i+1
			local ok,err=pcall(s.fn)
			if not ok then Debug.Message("FAIL step "..(T.i-1)..": "..tostring(err)) end
		end
	end)
	offer(CHAIN,function()
		local s=T.steps[T.i]
		if s and s.chain then return CHAIN+s.chain*16 end
	end)
end
