--Goat Pro Journey: card modifier library.
--A Journey variant is a copy of an original card (same name through the cdb alias)
--with modifiers. Each generated variant script is:
--	local s,id=GetID()
--	Duel.LoadScript("journey_mods.lua")
--	Journey.Variant(s,<original code>,{{"insight",1},{"power",500}})
--Stat modifiers (ATK/DEF/Level) are written straight into run.cdb, so Lua ignores them.
--The list of modifiers and their texts is data/journey/modifiers.json.
--Rules (docs/journey/DESIGN.md §4.4): beneficial effects are mandatory triggers, so
--neither the player nor WindBot gets a new yes/no question; "you" is the controller.
--A modifier never asks anyone to choose a card: an effect on one card picks it at random.
if Journey then return end
Journey={}
local J=Journey

--Applied through run.cdb; nothing to do here.
J.STAT={power=true,armor=true,lighten=true,weak=true,frail=true,heavy=true}

--Draws up to v cards; a bonus never makes a player draw from an empty Deck.
local function draw(tp,v)
	local n=math.min(v,Duel.GetFieldGroupCount(tp,LOCATION_DECK,0))
	if n>0 and Duel.IsPlayerCanDraw(tp,n) then
		Duel.Draw(tp,n,REASON_EFFECT)
	end
end

--Bonuses that run after this card's own activation resolves: fn(e,tp,v).
--They never run if the activation or its effect is negated, because the
--wrapped operation is not called then. "You" is the activating player (tp).
J.AFTER={}
J.AFTER.insight=function(e,tp,v)
	draw(tp,v)
end
J.AFTER.blessing=function(e,tp,v)
	Duel.Recover(tp,v,REASON_EFFECT)
end
J.AFTER.scorch=function(e,tp,v)
	Duel.Damage(1-tp,v,REASON_EFFECT)
end
J.AFTER.rally=function(e,tp,v)
	local g=Duel.GetMatchingGroup(Card.IsFaceup,tp,LOCATION_MZONE,0,nil)
	if #g==0 then return end
	local tc=g:RandomSelect(tp,1):GetFirst()
	Duel.HintSelection(Group.FromCards(tc))
	local e1=Effect.CreateEffect(e:GetHandler())
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetCode(EFFECT_UPDATE_ATTACK)
	e1:SetValue(v)
	e1:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END)
	tc:RegisterEffect(e1)
end
local function muster_filter(c)
	return c:IsType(TYPE_NORMAL) and c:IsType(TYPE_MONSTER) and c:IsLevelBelow(4) and c:IsAbleToHand()
end
J.AFTER.muster=function(e,tp,v)
	local g=Duel.GetMatchingGroup(muster_filter,tp,LOCATION_DECK,0,nil)
	if #g==0 then return end
	local sg=g:RandomSelect(tp,math.min(v,#g))
	Duel.SendtoHand(sg,nil,REASON_EFFECT)
	Duel.ConfirmCards(1-tp,sg)
end
J.AFTER.harass=function(e,tp,v)
	local g=Duel.GetFieldGroup(tp,0,LOCATION_HAND)
	if #g==0 then return end
	local sg=g:RandomSelect(tp,math.min(v,#g))
	Duel.SendtoGrave(sg,REASON_EFFECT+REASON_DISCARD)
end
--Debuffs (only on enemy cards and on cursed event cards).
J.AFTER.backlash=function(e,tp,v)
	Duel.Damage(tp,v,REASON_EFFECT)
end
J.AFTER.mercy=function(e,tp,v)
	Duel.Recover(1-tp,v,REASON_EFFECT)
end
J.AFTER.fumble=function(e,tp,v)
	local g=Duel.GetFieldGroup(tp,LOCATION_HAND,0)
	if #g==0 then return end
	Duel.SendtoGrave(g:RandomSelect(tp,math.min(v,#g)),REASON_EFFECT+REASON_DISCARD)
end
--Runs last: the card goes back to the Deck instead of the Graveyard.
J.AFTER.recycle=function(e,tp,v)
	local c=e:GetHandler()
	--IsAbleToDeck() is false while the card is still bound for the Graveyard.
	if c:IsRelateToEffect(e) then
		c:CancelToGrave()
		if Duel.SendtoDeck(c,nil,SEQ_DECKSHUFFLE,REASON_EFFECT)==0 then
			c:CancelToGrave(false)
		end
	end
end
local AFTER_LAST={recycle=true}

--Modifiers that register their own effects on the card: fn(c,v,acts,desc), where acts
--are the Activate effects of the original script and desc is the modifier's text
--(str<i> of the variant's run.cdb row, i = position in the mod list), shown when
--the player has to order simultaneous triggers.
J.CARD={}

--Mandatory single trigger on the card itself.
local function trigger(c,desc,codes,cat,op,con)
	for _,code in ipairs(codes) do
		local e=Effect.CreateEffect(c)
		if desc then e:SetDescription(desc) end
		e:SetCategory(cat)
		e:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_F)
		e:SetCode(code)
		if con then e:SetCondition(con) end
		e:SetOperation(op)
		c:RegisterEffect(e)
	end
end

--Monsters
J.CARD.heal_on_summon=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SUMMON_SUCCESS,EVENT_FLIP_SUMMON_SUCCESS,EVENT_SPSUMMON_SUCCESS},CATEGORY_RECOVER,
		function(e,tp) Duel.Recover(tp,v,REASON_EFFECT) end)
end
J.CARD.slayer=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BATTLE_DESTROYING},CATEGORY_DRAW,function(e,tp) draw(tp,v) end,aux.bdocon)
end
J.CARD.pierce=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_PIERCE)
	c:RegisterEffect(e)
end
J.CARD.unyielding=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetProperty(EFFECT_FLAG_SINGLE_RANGE)
	e:SetRange(LOCATION_MZONE)
	e:SetCode(EFFECT_INDESTRUCTABLE_COUNT)
	e:SetCountLimit(v)
	e:SetValue(function(e,re,r,rp) return (r&REASON_BATTLE)~=0 end)
	c:RegisterEffect(e)
end
J.CARD.legacy=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_TO_GRAVE},CATEGORY_DRAW,function(e,tp) draw(tp,v) end)
end
J.CARD.impact=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SUMMON_SUCCESS,EVENT_FLIP},CATEGORY_DAMAGE,
		function(e,tp) Duel.Damage(1-tp,v,REASON_EFFECT) end)
end
J.CARD.ambush=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_DIRECT_ATTACK)
	e:SetCondition(function(e) return e:GetHandler():IsAttackBelow(v) end)
	c:RegisterEffect(e)
end

--Monster debuffs
J.CARD.sluggish=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_CANNOT_ATTACK)
	--Normal, Special and Flip Summons each set their own "summoned this turn" status.
	e:SetCondition(function(e)
		local c=e:GetHandler()
		return c:IsStatus(STATUS_SUMMON_TURN) or c:IsStatus(STATUS_SPSUMMON_TURN) or c:IsStatus(STATUS_FLIP_SUMMON_TURN)
	end)
	c:RegisterEffect(e)
end
J.CARD.timid=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_CANNOT_DIRECT_ATTACK)
	c:RegisterEffect(e)
end
J.CARD.brittle=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_DESTROYED},CATEGORY_DAMAGE,
		function(e) Duel.Damage(e:GetHandler():GetPreviousControler(),v,REASON_EFFECT) end,
		function(e) return e:GetHandler():IsPreviousLocation(LOCATION_ONFIELD) end)
end

--Spells/Traps
J.CARD.ambush_trap=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_TRAP_ACT_IN_SET_TURN)
	e:SetProperty(EFFECT_FLAG_SET_AVAILABLE)
	c:RegisterEffect(e)
end
J.CARD.retaliate=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_DESTROYED},CATEGORY_DRAW,function(e,tp) draw(tp,v) end,
		function(e,tp,eg,ep,ev,re,r,rp)
			local h=e:GetHandler()
			return h:IsReason(REASON_EFFECT) and h:IsPreviousLocation(LOCATION_ONFIELD)
				and rp==1-h:GetPreviousControler()
		end)
end
J.CARD.steadfast=function(c,v,acts)
	for _,e in ipairs(acts) do
		--Negation attempts can still be activated (IsChainNegatable is always true in
		--this core) but Duel.NegateActivation fails on this effect.
		local p1,p2=e:GetProperty()
		e:SetProperty(p1|EFFECT_FLAG_CANNOT_INACTIVATE,p2)
	end
end

--Cards that stay on the field (Continuous, Equip, Field)
J.CARD.sturdy=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetProperty(EFFECT_FLAG_SINGLE_RANGE)
	e:SetRange(LOCATION_ONFIELD)
	e:SetCode(EFFECT_INDESTRUCTABLE_COUNT)
	e:SetCountLimit(1)
	e:SetValue(function(e,re,r,rp) return (r&REASON_EFFECT)~=0 end)
	c:RegisterEffect(e)
end
J.CARD.upkeep=function(c,v,acts,desc)
	local e=Effect.CreateEffect(c)
	if desc then e:SetDescription(desc) end
	e:SetCategory(CATEGORY_RECOVER)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e:SetCode(EVENT_PHASE+PHASE_STANDBY)
	e:SetRange(LOCATION_SZONE+LOCATION_FZONE)
	e:SetCountLimit(1)
	e:SetCondition(function(e,tp) return Duel.GetTurnPlayer()==tp and e:GetHandler():IsFaceup() end)
	e:SetOperation(function(e,tp) Duel.Recover(tp,v,REASON_EFFECT) end)
	c:RegisterEffect(e)
end
J.CARD.forge=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_EQUIP)
	e:SetCode(EFFECT_UPDATE_ATTACK)
	e:SetValue(v)
	c:RegisterEffect(e)
end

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
	local after,last={},{}
	local code=c:GetOriginalCode() --the variant's own code
	for i,m in ipairs(mods) do
		local id,v=m[1],m[2]
		if J.AFTER[id] then
			local list=AFTER_LAST[id] and last or after
			list[#list+1]={J.AFTER[id],v}
		elseif J.CARD[id] then
			J.CARD[id](c,v,acts,(code>=1900000000 and i<=16) and aux.Stringid(code,i-1) or nil)
		elseif not J.STAT[id] then
			Debug.Message("Journey: unknown modifier "..tostring(id))
		end
	end
	for _,b in ipairs(last) do after[#after+1]=b end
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
