--Goat Pro Journey: card modifier library.
--A Journey variant is a copy of an original card (same name through the cdb alias)
--with modifiers. Each generated variant script is:
--	local s,id=GetID()
--	Duel.LoadScript("journey_mods.lua")
--	Journey.Variant(s,<original code>,{{"insight",1},{"power",500}})
--Stat modifiers (ATK/DEF/Level) are written straight into run.cdb, so Lua ignores them.
if Journey then return end
Journey={}
local J=Journey

--Applied through run.cdb; nothing to do here.
J.STAT={power=true,armor=true,lighten=true}

--Bonuses that run after this card's own activation resolves: fn(e,tp,v).
--They never run if the activation or its effect is negated, because the
--wrapped operation is not called then. "You" is the activating player (tp).
J.AFTER={}
J.AFTER.insight=function(e,tp,v)
	if Duel.IsPlayerCanDraw(tp,v) then
		Duel.Draw(tp,v,REASON_EFFECT)
	end
end

--Modifiers that register their own effects on the card: fn(c,v).
J.CARD={}

--Runs base.initial_effect(c) and returns the Activate effects it registered on c.
local function run_base(c,base)
	local acts={}
	if not base.initial_effect then return acts end --Normal Monsters have no script
	local reg=Card.RegisterEffect
	Card.RegisterEffect=function(rc,e,...)
		if rc==c and e:IsHasType(EFFECT_TYPE_ACTIVATE) then
			acts[#acts+1]=e
		end
		return reg(rc,e,...)
	end
	local ok,err=pcall(base.initial_effect,c)
	Card.RegisterEffect=reg
	if not ok then error(err,0) end
	return acts
end

local function wrap_after(e,bonuses)
	local op=e:GetOperation()
	e:SetOperation(function(e,tp,eg,ep,ev,re,r,rp)
		if op then
			op(e,tp,eg,ep,ev,re,r,rp)
			Duel.BreakEffect()
		end
		for _,b in ipairs(bonuses) do
			b[1](e,tp,b[2])
		end
	end)
end

function J.Apply(c,base,mods)
	local acts=run_base(c,base)
	local after={}
	for _,m in ipairs(mods) do
		local id,v=m[1],m[2]
		if J.AFTER[id] then
			after[#after+1]={J.AFTER[id],v}
		elseif J.CARD[id] then
			J.CARD[id](c,v)
		elseif not J.STAT[id] then
			Debug.Message("Journey: unknown modifier "..tostring(id))
		end
	end
	if #after>0 then
		for _,e in ipairs(acts) do
			wrap_after(e,after)
		end
	end
end

--Sets up the script table s of a variant of card `code`.
function J.Variant(s,code,mods)
	local base=Duel.LoadCardScript(code)
	--Static fields of the original (listed_names, material, ...) must be visible
	--on the variant's metatable as well.
	for k,v in pairs(base) do
		if rawget(s,k)==nil then s[k]=v end
	end
	s.journey_base=code
	s.journey_mods=mods
	s.initial_effect=function(c)
		J.Apply(c,base,mods)
	end
end
