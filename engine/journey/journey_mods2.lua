--Goat Pro Journey: the modifiers of v2.8.0 (docs/journey/AI_MODIFY.md). Loaded by journey_mods.lua, which hands over its helpers in
--Journey.lib. Same rules of the house: nothing asks the player for a choice, a random card is shown to both sides, "you" is the controller.
local J=Journey
local L=J.lib
local draw,random_one,atk_until_eot,to_hand=L.draw,L.random_one,L.atk_until_eot,L.to_hand
local foes,mine,lose_atk,count,random_to_hand,low_monster=L.opp_faceup_monsters,L.my_faceup_monsters,L.lose_atk,L.count,L.random_to_hand,L.low_monster
local trigger,single,equip,watch,at_once,my_phase_at_once=L.trigger,L.single,L.equip,L.watch,L.at_once,L.my_phase_at_once
local atk_while,damage_step,after_battle,survived,lasting,grown_atk=L.atk_while,L.damage_step,L.after_battle,L.survived,L.lasting,L.grown_atk
local summoned_as,was_on_field,from_field,tributed,mod_count,burn_share=L.summoned_as,L.was_on_field,L.from_field,L.tributed,L.mod_count,L.burn_share
local dealt,killed,keepers,quietly=L.dealt,L.killed,L.keepers,L.quietly
local SUMMONS,ST_RANGE=L.SUMMONS,L.ST_RANGE
local MOST=500000000 --ATK and damage are 32-bit numbers in the engine

local function pct(x,v) return math.min(MOST,math.floor(math.max(0,x)*v/100)) end
--A duel effect of its own: op(e,tp,eg,ep,ev,re,r,rp) whenever the event happens. Return true in op to end it.
local function listen(c,p,code,op,con)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(code)
	if con then e:SetCondition(con) end
	e:SetOperation(function(e,...) if op(e,...) then e:Reset() end end)
	Duel.RegisterEffect(e,p)
	return e
end
local function show(e) J.show(e:GetHandlerPlayer(),e:GetDescription()) end
--Special Summons tc to p's field (no procedure, so the usual restrictions of the card count).
local function can_enter(e,tc,p,pos) return tc:IsCanBeSpecialSummoned(e,0,p,false,false,pos or POS_FACEUP) end
local function enter(tc,p,pos) return Duel.SpecialSummon(tc,0,p,p,false,false,pos) end
local function free(p) return Duel.GetLocationCount(p,LOCATION_MZONE) end
--A random monster of loc of player p that passes want and can come to the field.
local function call(e,p,loc,want,pos)
	if free(p)<=0 then return nil end
	local g=Duel.GetMatchingGroup(function(tc) return tc:IsMonster() and want(tc) and can_enter(e,tc,p,pos) end,p,loc,0,nil)
	if #g==0 then return nil end
	local tc=g:RandomSelect(p,1):GetFirst()
	return enter(tc,p,pos)>0 and tc or nil
end
--ATK (and DEF) this card collects during the duel, wherever it goes. Returns the function that adds x.
local function collects(c,def_too)
	local got=0
	lasting(c,EFFECT_UPDATE_ATTACK,function() return got end)
	if def_too then lasting(c,EFFECT_UPDATE_DEFENSE,function() return got end) end
	return function(x) got=math.min(MOST,got+x) end
end
--ATK change until the end of the turn that is n turns from now (1 = this turn).
local function cannot_attack(src,tc,ends)
	local e=Effect.CreateEffect(src)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_CANNOT_ATTACK)
	e:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END,ends)
	tc:RegisterEffect(e)
end

---------------------------------------------------------------- monsters: ATK
--In a row: the own turns of its controller, while it stays on the field.
J.CARD.momentum=function(c,v)
	local row,last,stay=0,-1,-1
	local function now(h) return Duel.GetTurnCount(h:GetControler()) end
	atk_while(c,function(e,h) return (stay==h:GetFieldID() and now(h)-last<=1) and v*row or 0 end)
	at_once(c,{EVENT_ATTACK_ANNOUNCE},function(e)
		local h=e:GetHandler()
		local t=now(h)
		if stay~=h:GetFieldID() or t-last>1 then row=0 end
		if t~=last or stay~=h:GetFieldID() then row=row+1 end
		last,stay=t,h:GetFieldID()
	end)
end
J.CARD.rainbow=function(c,v)
	atk_while(c,function()
		local all=0
		for tc in Duel.GetMatchingGroup(Card.IsFaceup,0,LOCATION_MZONE,LOCATION_MZONE,nil):Iter() do all=all|tc:GetAttribute() end
		local n=0
		while all~=0 do n,all=n+(all&1),all>>1 end
		return v*n
	end)
end
--The copies in its owner's deck (any variant of the same card), counted once.
local copies={}
J.CARD.swarm=function(c,v)
	atk_while(c,function(e,h)
		local p,code=h:GetOwner(),h:GetOriginalCodeRule()
		local key=code*2+p
		local n=copies[key]
		if not n then
			n=Duel.GetMatchingGroupCount(function(tc) return tc:GetOwner()==p and tc:GetOriginalCodeRule()==code end,p,0x7f,0x7f,nil)
			copies[key]=n
		end
		return v*math.max(0,n-1)
	end)
end
J.CARD.legend=function(c,v)
	atk_while(c,function(e,h) return v*mod_count(h) end)
end
J.CARD.aging=function(c,v)
	local add=collects(c)
	quietly(function()
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
		e:SetCode(EVENT_PHASE_START+PHASE_STANDBY)
		e:SetRange(LOCATION_HAND)
		e:SetCountLimit(1)
		e:SetCondition(function(e) return Duel.GetTurnPlayer()==e:GetHandler():GetControler() end)
		e:SetOperation(function() add(v) end)
		c:RegisterEffect(e)
	end)
end
--Set: nobody is told that it grows.
J.CARD.hibernate=function(c,v)
	local add=collects(c,true)
	--an effect of the duel, not of the card: those of a Set card sleep
	listen(c,0,EVENT_PHASE_START+PHASE_END,function() add(v) end,function() return c:IsLocation(LOCATION_MZONE) and c:IsFacedown() end)
end
J.CARD.lucky_die=function(c,v)
	local rolls=0 --only the last roll counts (see gambler)
	at_once(c,{EVENT_ATTACK_ANNOUNCE},function(e)
		local h=e:GetHandler()
		rolls=rolls+1
		local k=rolls
		local x=v*Duel.TossDice(h:GetControler(),1)
		local e1=Effect.CreateEffect(h)
		e1:SetType(EFFECT_TYPE_SINGLE)
		e1:SetCode(EFFECT_UPDATE_ATTACK)
		e1:SetValue(function() return k==rolls and x or 0 end)
		e1:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_DAMAGE)
		h:RegisterEffect(e1)
	end)
end
--Three attacks; after each the rest of the turn with v% of the ATK.
J.CARD.overheat=function(c,v)
	single(c,EFFECT_EXTRA_ATTACK,2)
	after_battle(c,function(h)
		if Duel.GetAttacker()==h and h:IsFaceup() and survived(h) then atk_until_eot(h,h,-pct(h:GetAttack(),100-v)) end
	end)
end
J.CARD.evolve=function(c,v)
	local n,stay,done=0,-1,false
	my_phase_at_once(c,PHASE_STANDBY,LOCATION_MZONE,function(e)
		local h=e:GetHandler()
		if stay~=h:GetFieldID() then n,stay,done=0,h:GetFieldID(),false end
		n=n+1
		if n>=v and not done then
			done=true
			lose_atk(h,h,math.max(0,h:GetAttack()))
		end
	end)
end
--The ATK a monster had when it left the field; its printed one if it was never there.
local function last_atk(tc)
	return math.max(0,tc:IsPreviousLocation(LOCATION_MZONE) and tc:GetPreviousAttackOnField() or tc:GetTextAttack())
end
J.CARD.corpse_eater=function(c,v,acts,desc)
	trigger(c,desc,SUMMONS,CATEGORY_REMOVE,function(e,tp)
		local h=e:GetHandler()
		local g=Duel.GetMatchingGroup(function(tc) return tc:IsMonster() and last_atk(tc)>0 and tc:IsAbleToRemove() end,tp,LOCATION_GRAVE,LOCATION_GRAVE,nil)
		if #g==0 or not h:IsFaceup() or not h:IsRelateToEffect(e) then return end
		local tc=g:GetMaxGroup(last_atk):GetFirst()
		local x=pct(last_atk(tc),v)
		Duel.HintSelection(Group.FromCards(tc))
		if Duel.Remove(tc,POS_FACEUP,REASON_EFFECT)>0 then lose_atk(h,h,x) end
	end)
end
--A price: the weakest of your own, if it is weaker than this card.
J.CARD.cannibal=function(c,v)
	my_phase_at_once(c,PHASE_STANDBY,LOCATION_MZONE,function(e)
		local h=e:GetHandler()
		local p=h:GetControler()
		local function strength(x) return x:IsFaceup() and x:GetAttack() or math.max(0,x:GetBaseAttack()) end
		local g=Duel.GetMatchingGroup(function(x) return x~=h and strength(x)<h:GetAttack() end,p,LOCATION_MZONE,0,nil)
		if #g==0 or not h:IsLocation(LOCATION_MZONE) or not h:IsFaceup() then return end
		local tc=g:GetMinGroup(strength):GetFirst()
		local x=pct(strength(tc),v)
		if Duel.Destroy(tc,REASON_EFFECT)>0 and h:IsFaceup() and h:IsLocation(LOCATION_MZONE) then lose_atk(h,h,x) end
	end,function(e) return count(e:GetHandler():GetControler(),LOCATION_MZONE)>1 end)
end
J.CARD.fusion_legacy=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SPSUMMON_SUCCESS},CATEGORY_ATKCHANGE,function(e)
		local h=e:GetHandler()
		if not h:IsFaceup() or not h:IsRelateToEffect(e) then return end
		local x=0
		for tc in h:GetMaterial():Iter() do x=x+math.max(0,tc:GetTextAttack()) end
		lose_atk(h,h,pct(x,v))
	end,function(e) return e:GetHandler():IsSummonType(SUMMON_TYPE_FUSION) and #e:GetHandler():GetMaterial()>0 end)
end
J.CARD.survivor=function(c,v,acts,desc,slot)
	grown_atk(c,slot,true)
	at_once(c,{EVENT_BATTLED},function() slot.add(v) end,function(e)
		local h=e:GetHandler()
		return h:IsFaceup() and survived(h) and h:GetBattleTarget()~=nil
	end)
end
J.CARD.mentor=function(c,v)
	at_once(c,{EVENT_BATTLE_DESTROYING},function(e)
		local p=e:GetHandler():GetControler()
		local g=Duel.GetMatchingGroup(Card.IsMonster,p,LOCATION_DECK,0,nil)
		if #g>0 then J.Give(keepers(g,p):RandomSelect(p,1):GetFirst(),v) end
	end,killed)
end
--Spirits: back in the hand, another monster there learns.
J.CARD.spirit_gift=function(c,v)
	at_once(c,{EVENT_TO_HAND},function(e)
		local h=e:GetHandler()
		local p=h:GetControler()
		local g=Duel.GetMatchingGroup(function(tc) return tc:IsMonster() and tc~=h end,p,LOCATION_HAND,0,nil)
		if #g>0 then J.Give(keepers(g,p):RandomSelect(p,1):GetFirst(),v) end
	end,from_field)
end

---------------------------------------------------------------- monsters: battle
J.CARD.mirage=function(c,v)
	at_once(c,{EVENT_BE_BATTLE_TARGET},function(e)
		if Duel.TossCoin(e:GetHandler():GetControler(),1)==COIN_HEADS then Duel.NegateAttack() end
	end)
end
J.CARD.aftershock=function(c,v,acts,desc)
	at_once(c,{EVENT_BATTLE_DAMAGE},function(e,tp,eg,ep,ev)
		local p,x,turn=e:GetHandlerPlayer(),pct(ev,v),Duel.GetTurnCount()
		if x<=0 then return end
		listen(e:GetHandler(),p,EVENT_PHASE_START+PHASE_STANDBY,function()
			J.show(p,desc)
			Duel.Damage(1-p,x,REASON_EFFECT)
			return true
		end,function() return Duel.GetTurnPlayer()==p and Duel.GetTurnCount()>turn end)
	end,function(e,tp,eg,ep) return ep~=e:GetHandlerPlayer() end)
end
J.CARD.petrify=function(c,v)
	after_battle(c,function(h)
		local bc=h:GetBattleTarget()
		if bc and bc:IsFaceup() and bc:IsRelateToBattle() and survived(bc) then
			cannot_attack(h,bc,Duel.GetTurnPlayer()==bc:GetControler() and 3 or 2)
		end
	end)
end
J.CARD.curse_touch=function(c,v)
	at_once(c,{EVENT_BATTLED},function(e)
		local h=e:GetHandler()
		local bc=h:GetBattleTarget()
		lose_atk(h,bc,-pct(bc:GetAttack(),v))
	end,function(e)
		local h=e:GetHandler()
		local bc=h:GetBattleTarget()
		return h:IsStatus(STATUS_BATTLE_DESTROYED) and bc~=nil and bc:IsFaceup() and survived(bc) and bc:GetAttack()>0
	end)
end
J.CARD.flip_curse=function(c,v)
	at_once(c,{EVENT_FLIP},function(e)
		local a=Duel.GetAttacker()
		local e1=Effect.CreateEffect(e:GetHandler())
		e1:SetType(EFFECT_TYPE_SINGLE)
		e1:SetCode(EFFECT_SET_ATTACK_FINAL)
		e1:SetValue(0)
		e1:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END)
		a:RegisterEffect(e1)
	end,function(e)
		local a=Duel.GetAttacker()
		return a~=nil and Duel.GetAttackTarget()==e:GetHandler() and a:IsFaceup() and a:IsRelateToBattle()
	end)
end
--The foe may only attack monsters with this modifier (one that cannot be attacked itself calls nobody).
J.taunts={}
local function calls(tc)
	return J.taunts[tc] and tc:IsFaceup() and tc:IsLocation(LOCATION_MZONE) and not tc:IsDisabled() and not tc:IsHasEffect(EFFECT_CANNOT_BE_BATTLE_TARGET)
end
J.CARD.taunt=function(c,v)
	J.taunts[c]=true
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetCode(EFFECT_CANNOT_SELECT_BATTLE_TARGET)
	e:SetRange(LOCATION_MZONE)
	e:SetTargetRange(0,LOCATION_MZONE)
	e:SetCondition(function(e) return calls(e:GetHandler()) end)
	e:SetValue(function(e,tc) return not calls(tc) end)
	c:RegisterEffect(e)
end
J.CARD.silent_strike=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e:SetCode(EFFECT_CANNOT_ACTIVATE)
	e:SetRange(LOCATION_MZONE)
	e:SetTargetRange(0,1)
	e:SetCondition(function(e) return Duel.GetAttacker()==e:GetHandler() end)
	e:SetValue(function(e,re) return re:IsHasType(EFFECT_TYPE_ACTIVATE) end)
	c:RegisterEffect(e)
end
--Another monster of yours would be destroyed by battle: this one goes instead.
J.CARD.guardian=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(EFFECT_DESTROY_REPLACE)
	e:SetRange(LOCATION_MZONE)
	local function saved(tc,h)
		return tc~=h and tc:IsLocation(LOCATION_MZONE) and tc:IsControler(h:GetControler()) and tc:IsReason(REASON_BATTLE) and not tc:IsReason(REASON_REPLACE)
	end
	e:SetTarget(function(e,tp,eg,ep,ev,re,r,rp,chk)
		local h=e:GetHandler()
		return h:IsFaceup() and h:IsDestructable(e) and not h:IsStatus(STATUS_DESTROY_CONFIRMED+STATUS_BATTLE_DESTROYED)
			and eg:IsExists(saved,1,h,h)
	end)
	e:SetValue(function(e,tc) return saved(tc,e:GetHandler()) end)
	e:SetOperation(function(e) Duel.Destroy(e:GetHandler(),REASON_EFFECT+REASON_REPLACE) end)
	c:RegisterEffect(e)
end
J.CARD.possess=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BATTLE_DESTROYED},CATEGORY_CONTROL,function(e)
		local bc,p=e:GetLabelObject(),e:GetHandler():GetPreviousControler()
		if bc and bc:IsLocation(LOCATION_MZONE) and bc:IsControler(1-p) and free(p)>0 then
			Duel.GetControl(bc,p,PHASE_END,Duel.GetTurnPlayer()==p and 3 or 2)
		end
	end,function(e)
		local bc=e:GetHandler():GetBattleTarget()
		e:SetLabelObject(bc)
		return bc~=nil
	end)
end
J.CARD.kin_call=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BATTLE_DESTROYED},CATEGORY_SPECIAL_SUMMON,function(e)
		local h=e:GetHandler()
		local race,lv=h:GetOriginalRace(),h:GetOriginalLevel()
		call(e,h:GetPreviousControler(),LOCATION_DECK,function(tc) return tc:IsRace(race) and tc:GetLevel()<lv end,POS_FACEUP_DEFENSE)
	end)
end
J.CARD.reborn_deck=function(c,v)
	local add=collects(c)
	at_once(c,{EVENT_TO_GRAVE},function(e)
		local h=e:GetHandler()
		if Duel.SendtoDeck(h,nil,SEQ_DECKSHUFFLE,REASON_EFFECT)>0 then add(v) end
	end,function(e) return was_on_field(e) and e:GetHandler():IsLocation(LOCATION_GRAVE) end)
end

---------------------------------------------------------------- monsters: summons
J.CARD.double_tribute=function(c,v)
	single(c,EFFECT_DOUBLE_TRIBUTE,1)
end
--The strongest monster of the foe is marked; it pays when it leaves the field, wherever this card is by then.
J.CARD.wanted=function(c,v,acts,desc)
	trigger(c,desc,SUMMONS,0,function(e,tp)
		local g=foes(tp)
		if #g==0 then return end
		local tc=g:GetMaxGroup(Card.GetAttack):GetFirst()
		Duel.HintSelection(Group.FromCards(tc))
		local id=tc:GetFieldID()
		tc:RegisterFlagEffect(c:GetOriginalCode(),RESET_EVENT+RESETS_STANDARD,EFFECT_FLAG_CLIENT_HINT,1,0,desc)
		listen(e:GetHandler(),tp,EVENT_LEAVE_FIELD,function()
			J.show(tp,desc)
			draw(tp,v)
			return true
		end,function(e,p,eg) return eg:IsContains(tc) and tc:IsPreviousLocation(LOCATION_MZONE) end)
	end)
end
J.CARD.dread_lord=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SUMMON_SUCCESS},CATEGORY_ATKCHANGE,function(e,tp)
		for tc in foes(tp):Iter() do lose_atk(e:GetHandler(),tc,-v) end
	end,tributed)
end
J.CARD.flip_call=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_FLIP},CATEGORY_SPECIAL_SUMMON,function(e,tp)
		local tc=call(e,tp,LOCATION_DECK,function(x) return x:IsType(TYPE_FLIP) and x:IsLevelBelow(4) end,POS_FACEDOWN_DEFENSE)
		if tc then Duel.ConfirmCards(1-tp,tc) end
	end)
end
--Destroyed: up to v of the monsters it was fused from come back from the Graveyard.
J.CARD.unfuse=function(c,v,acts,desc)
	local parts={}
	quietly(function()
		at_once(c,{EVENT_SPSUMMON_SUCCESS},function(e)
			parts={}
			for tc in e:GetHandler():GetMaterial():Iter() do parts[#parts+1]=tc end
		end,summoned_as(SUMMON_TYPE_FUSION))
	end)
	trigger(c,desc,{EVENT_DESTROYED},CATEGORY_SPECIAL_SUMMON,function(e)
		local h=e:GetHandler()
		local p=h:GetPreviousControler()
		local g=Group.CreateGroup()
		for _,tc in ipairs(parts) do
			if tc:IsLocation(LOCATION_GRAVE) and tc:IsMonster() and tc:IsControler(p) and can_enter(e,tc,p) then g:AddCard(tc) end
		end
		local n=math.min(v,#g,free(p))
		if n>0 then Duel.SpecialSummon(g:RandomSelect(p,n),0,p,p,false,false,POS_FACEUP_ATTACK) end
	end,was_on_field)
end
J.CARD.ritual_echo=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SPSUMMON_SUCCESS},CATEGORY_TOHAND,function(e,tp)
		random_to_hand(tp,LOCATION_GRAVE,1,function(tc) return tc:IsSpell() and tc:IsType(TYPE_RITUAL) end)
	end,summoned_as(SUMMON_TYPE_RITUAL))
end
J.CARD.spirit_tide=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_TO_HAND},CATEGORY_TOHAND,function(e,tp) J.AFTER.sweep(e,tp,1) end,from_field)
end

---------------------------------------------------------------- Spells/Traps: after they resolve
--Spells and Traps activated this turn, by either player (this one counts).
local spells={turn=-1,n=0}
J.INIT.storm=function(c)
	if spells.on then return end
	spells.on=true
	listen(c,0,EVENT_CHAINING,function()
		if spells.turn~=Duel.GetTurnCount() then spells.turn,spells.n=Duel.GetTurnCount(),0 end
		spells.n=spells.n+1
	end,function(e,tp,eg,ep,ev,re) return re:IsHasType(EFFECT_TYPE_ACTIVATE) end)
end
J.AFTER.storm=function(e,tp,v)
	local n=spells.turn==Duel.GetTurnCount() and spells.n or 0
	Duel.Damage(1-tp,v*math.max(1,n),REASON_EFFECT)
end
J.AFTER.grave_theft=function(e,tp,v)
	local g=Duel.GetMatchingGroup(function(tc) return tc:IsSpell() and tc:IsAbleToHand() end,tp,0,LOCATION_GRAVE,nil)
	if #g==0 then return end
	local tc=g:RandomSelect(tp,1)
	Duel.SendtoHand(tc,tp,REASON_EFFECT)
	Duel.ConfirmCards(1-tp,tc)
end
J.AFTER.flock=function(e,tp,v)
	for i=1,math.min(v,free(tp)) do
		Duel.SpecialSummonStep(Duel.CreateToken(tp,73915051+i),0,tp,tp,false,false,POS_FACEUP_DEFENSE)
	end
	Duel.SpecialSummonComplete()
end
J.AFTER.drop_in=function(e,tp,v)
	call(e,tp,LOCATION_HAND,low_monster,POS_FACEUP_ATTACK)
end
--No battle damage for its player until the end of the next turn.
J.AFTER.sanctuary=function(e,tp,v)
	local e1=Effect.CreateEffect(e:GetHandler())
	e1:SetType(EFFECT_TYPE_FIELD)
	e1:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e1:SetCode(EFFECT_AVOID_BATTLE_DAMAGE)
	e1:SetTargetRange(1,0)
	e1:SetValue(1)
	e1:SetReset(RESET_PHASE+PHASE_END,2)
	Duel.RegisterEffect(e1,tp)
end
--Your weakest and their strongest monster trade their ATK until the end of the turn, if that helps you.
J.AFTER.swap_atk=function(e,tp,v)
	local a,b=mine(tp),foes(tp)
	if #a==0 or #b==0 then return end
	local x,y=a:GetMinGroup(Card.GetAttack):GetFirst(),b:GetMaxGroup(Card.GetAttack):GetFirst()
	local ax,ay=x:GetAttack(),y:GetAttack()
	if ay<=ax then return end
	Duel.HintSelection(Group.FromCards(x,y))
	for _,t in ipairs({{x,ay},{y,ax}}) do
		local e1=Effect.CreateEffect(e:GetHandler())
		e1:SetType(EFFECT_TYPE_SINGLE)
		e1:SetCode(EFFECT_SET_ATTACK_FINAL)
		e1:SetValue(t[2])
		e1:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END)
		t[1]:RegisterEffect(e1)
	end
end
local function desc_of(e,id)
	local mt=e:GetHandler():GetMetatable()
	for i,m in ipairs(mt and mt.journey_mods or {}) do
		if m[1]==id and i<=15 then return aux.Stringid(e:GetHandler():GetOriginalCode(),i-1) end
	end
end
--At the end of the 2nd turn of the foe from now (this turn counts if it is theirs).
J.AFTER.omen=function(e,tp,v)
	local left,desc=2,desc_of(e,"omen")
	listen(e:GetHandler(),tp,EVENT_PHASE_START+PHASE_END,function()
		left=left-1
		if left>0 then return end
		J.show(tp,desc)
		Duel.Damage(1-tp,burn_share(1-tp,v),REASON_EFFECT)
		return true
	end,function() return Duel.GetTurnPlayer()==1-tp end)
end
--The Spell/Trap whose activation is about to resolve does nothing; one that would stay on the field goes to the GY. True when it worked.
function J.cancel(ev,re)
	if not Duel.NegateEffect(ev) then return false end
	local rc=re:GetHandler()
	if rc:IsType(TYPE_CONTINUOUS+TYPE_FIELD+TYPE_EQUIP) and rc:IsRelateToEffect(re) then Duel.SendtoGrave(rc,REASON_EFFECT) end
	return true
end
--The next Spell/Trap card the foe activates does nothing. Several of them wait in line.
local wards={[0]=0,[1]=0}
local warding={}
J.AFTER.null_ward=function(e,tp,v)
	wards[tp]=wards[tp]+1
	if warding[tp] then return end
	warding[tp]=true
	local desc=desc_of(e,"null_ward")
	listen(e:GetHandler(),tp,EVENT_CHAIN_SOLVING,function(e,p,eg,ep,ev,re)
		if J.cancel(ev,re) then
			wards[tp]=wards[tp]-1
			J.show(tp,desc)
		end
	end,function(e,p,eg,ep,ev,re,r,rp)
		return wards[tp]>0 and rp==1-tp and re:IsHasType(EFFECT_TYPE_ACTIVATE) and re:IsActiveType(TYPE_SPELL+TYPE_TRAP)
	end)
end
J.AFTER.return_exile=function(e,tp,v)
	random_to_hand(tp,LOCATION_REMOVED,1,Card.IsFaceup)
end
--Gold after the duel, at most 3 times a duel for each card.
local brewed={}
J.AFTER.alchemy=function(e,tp,v)
	local h=e:GetHandler()
	local id=h:GetCardID()
	if tp~=JOURNEY_HUMAN or h:GetOwner()~=tp or (brewed[id] or 0)>=3 then return end
	brewed[id]=(brewed[id] or 0)+1
	Debug.Message("JOURNEY_GOLD "..v)
end
J.AFTER.mulligan=function(e,tp,v)
	local g=Duel.GetFieldGroup(tp,LOCATION_HAND,0)
	local n=#g
	if n>0 then Duel.SendtoDeck(g,nil,SEQ_DECKBOTTOM,REASON_EFFECT) end
	draw(tp,n+v)
end
--At the end of the turn a copy of it, without modifiers, lies Set on the field.
J.AFTER.propagate=function(e,tp)
	local mt,desc=e:GetHandler():GetMetatable(),desc_of(e,"propagate")
	local base=mt.journey_base or e:GetHandler():GetOriginalCode()
	listen(e:GetHandler(),tp,EVENT_PHASE_START+PHASE_END,function()
		if Duel.GetLocationCount(tp,LOCATION_SZONE)>0 then
			J.show(tp,desc)
			Duel.SSet(tp,Duel.CreateToken(tp,base),tp,false)
		end
		return true
	end)
end

---------------------------------------------------------------- Equip, Continuous and Field cards
J.CARD.soul_blade=function(c,v)
	equip(c,EFFECT_UPDATE_ATTACK,function(e)
		local g=foes(e:GetHandlerPlayer())
		if #g==0 then return 0 end
		return pct(g:GetMaxGroup(Card.GetAttack):GetFirst():GetAttack(),v)
	end)
end
J.CARD.reflect=function(c,v)
	equip(c,EFFECT_REFLECT_BATTLE_DAMAGE,1)
end
J.CARD.barricade=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetCode(EFFECT_CANNOT_ATTACK_ANNOUNCE)
	e:SetRange(ST_RANGE)
	e:SetTargetRange(0,LOCATION_MZONE)
	e:SetCondition(function(e) return e:GetHandler():IsFaceup() and Duel.GetActivityCount(1-e:GetHandlerPlayer(),ACTIVITY_ATTACK)>=v end)
	c:RegisterEffect(e)
end
J.CARD.relief=function(c,v)
	local used=-1
	watch(c,EVENT_DESTROYED,function(e)
		if call(e,e:GetHandlerPlayer(),LOCATION_HAND,low_monster,POS_FACEUP_ATTACK) then used=Duel.GetTurnCount() end
	end,function(e,tp,eg)
		local p=e:GetHandlerPlayer()
		return used~=Duel.GetTurnCount() and free(p)>0
			and eg:IsExists(function(tc) return tc:IsPreviousLocation(LOCATION_MZONE) and tc:GetPreviousControler()==p end,1,nil)
			and Duel.IsExistingMatchingCard(function(tc) return low_monster(tc) and can_enter(e,tc,p,POS_FACEUP_ATTACK) end,p,LOCATION_HAND,0,1,nil)
	end)
end
J.CARD.collapse=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_LEAVE_FIELD},CATEGORY_DESTROY,function(e)
		local tc=random_one(e:GetHandler():GetPreviousControler(),Duel.GetFieldGroup(e:GetHandler():GetPreviousControler(),0,LOCATION_ONFIELD))
		if tc then Duel.Destroy(tc,REASON_EFFECT) end
	end,function(e) return e:GetHandler():IsPreviousPosition(POS_FACEUP) end)
end

for id in ("mirage petrify double_tribute possess reborn_deck taunt silent_strike overheat evolve guardian flip_curse sanctuary swap_atk reflect barricade relief"):gmatch("%S+") do J.ONCE[id]=true end
