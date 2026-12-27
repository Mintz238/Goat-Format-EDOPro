--Goat Pro Journey: card modifier library.
--A Journey variant is a copy of an original card (same name through the cdb alias)
--with modifiers. Each generated variant script is:
--	local s,id=GetID()
--	Duel.LoadScript("journey_mods.lua")
--	Journey.Variant(s,<original code>,{{"insight",1},{"power",500}},<original alias or 0>)
--Stat modifiers (ATK/DEF/Level) are written straight into run.cdb, so Lua ignores them.
--The list of modifiers and their texts is data/journey/modifiers.json.
--Rules (docs/journey/DESIGN.md §4.4): beneficial effects are mandatory triggers, so
--neither the player nor WindBot gets a new yes/no question; "you" is the controller.
--A modifier never asks anyone to choose a card: an effect on one card picks it at random.
if Journey then return end
Journey={}
local J=Journey

--LP of each player when the duel began: burn "over time" deals a share of it, so it keeps up with
--the enemy LP of later floors. The scripts load while the cards are created, before any LP moves.
JOURNEY_START_LP=JOURNEY_START_LP or {[0]=Duel.GetLP(0),[1]=Duel.GetLP(1)}
--the same rule as the sigils (journey_env.lua): in the endless chapters a share of the LP left
local function burn_share(p,pct)
	if JOURNEY_BURN_SHARE then return JOURNEY_BURN_SHARE(p,pct) end
	return math.floor(JOURNEY_START_LP[p]*pct/100)
end
--Max LP (heals are shares of it) and who the human player is: the MAXLP rule of journey_env.lua sets both.
JOURNEY_MAX_LP=JOURNEY_MAX_LP or {[0]=JOURNEY_START_LP[0],[1]=JOURNEY_START_LP[1]}
JOURNEY_HUMAN=JOURNEY_HUMAN or 0
local function max_share(p,pct) return math.floor(JOURNEY_MAX_LP[p]*pct/100) end
local function heal_pct(p,pct) return Duel.Recover(p,max_share(p,pct),REASON_EFFECT) end
--A price: never the last LP.
local function lose_pct(p,pct)
	local lp=Duel.GetLP(p)
	Duel.SetLP(p,math.max(math.min(lp,1),lp-max_share(p,pct)))
end

--Applied through run.cdb; nothing to do here.
J.STAT={veteran_path=true,power=true,armor=true,lighten=true,veteran=true,weak=true,frail=true,heavy=true}

--Draws up to v cards; a bonus never makes a player draw from an empty Deck.
local function draw(tp,v)
	local n=math.min(v,Duel.GetFieldGroupCount(tp,LOCATION_DECK,0))
	if n>0 and Duel.IsPlayerCanDraw(tp,n) then
		Duel.Draw(tp,n,REASON_EFFECT)
	end
end

--A random card of g (nil if g is empty), shown to both players. Never a choice.
local function random_one(tp,g)
	if #g==0 then return nil end
	local tc=g:RandomSelect(tp,1):GetFirst()
	Duel.HintSelection(Group.FromCards(tc))
	return tc
end
--ATK change on tc until the end of this turn (src = card that gives it).
local function atk_until_eot(src,tc,v)
	local e1=Effect.CreateEffect(src)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetCode(EFFECT_UPDATE_ATTACK)
	e1:SetValue(v)
	e1:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END)
	tc:RegisterEffect(e1)
end
--Can c be added to the hand? Fusion Monsters would go back to the Extra Deck.
local function to_hand(c) return c:IsAbleToHand() and not c:IsType(TYPE_EXTRA) end
local function opp_faceup_monsters(tp)
	return Duel.GetMatchingGroup(Card.IsFaceup,tp,0,LOCATION_MZONE,nil)
end

--Bonuses that run after this card's own activation resolves: fn(e,tp,v).
--They never run if the activation or its effect is negated, because the
--wrapped operation is not called then. "You" is the activating player (tp).
J.AFTER={}
--What an AFTER modifier has to watch from the start of the duel: fn(c,v).
J.INIT={}
J.AFTER.insight=function(e,tp,v)
	draw(tp,v)
end
J.AFTER.blessing=function(e,tp,v)
	heal_pct(tp,v)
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
J.AFTER.enfeeble=function(e,tp,v)
	local tc=random_one(tp,opp_faceup_monsters(tp))
	if tc then atk_until_eot(e:GetHandler(),tc,-v) end
end
J.AFTER.morale=function(e,tp,v)
	for tc in Duel.GetMatchingGroup(Card.IsFaceup,tp,LOCATION_MZONE,0,nil):Iter() do
		atk_until_eot(e:GetHandler(),tc,v)
	end
end
J.AFTER.trapbreaker=function(e,tp,v)
	local tc=random_one(tp,Duel.GetMatchingGroup(Card.IsSpellTrap,tp,0,LOCATION_ONFIELD,nil))
	if tc then Duel.Destroy(tc,REASON_EFFECT) end
end
J.AFTER.purge=function(e,tp,v)
	local tc=random_one(tp,Duel.GetFieldGroup(tp,0,LOCATION_MZONE))
	if tc then Duel.Destroy(tc,REASON_EFFECT) end
end
J.AFTER.sweep=function(e,tp,v)
	local tc=random_one(tp,Duel.GetMatchingGroup(Card.IsAbleToHand,tp,0,LOCATION_MZONE,nil))
	if tc then Duel.SendtoHand(tc,nil,REASON_EFFECT) end
end
J.AFTER.exile=function(e,tp,v)
	local g=Duel.GetMatchingGroup(Card.IsAbleToRemove,tp,0,LOCATION_GRAVE,nil)
	if #g==0 then return end
	Duel.Remove(g:RandomSelect(tp,math.min(v,#g)),POS_FACEUP,REASON_EFFECT)
end
J.AFTER.salvage=function(e,tp,v)
	local tc=random_one(tp,Duel.GetMatchingGroup(function(c) return c:IsMonster() and to_hand(c) end,tp,LOCATION_GRAVE,0,nil))
	if tc then
		Duel.SendtoHand(tc,nil,REASON_EFFECT)
		Duel.ConfirmCards(1-tp,tc)
	end
end
J.AFTER.erosion=function(e,tp,v)
	Duel.DiscardDeck(1-tp,v,REASON_EFFECT)
end
--Chain bonuses: while a chain resolves, Duel.GetCurrentChain() is the number of the link
--that is resolving (links are removed only after they resolve).
--...or anything the player does during the other player's turn (v1.22: the chain alone was too rare)
local function chain2(e) return Duel.GetCurrentChain()>=2 or Duel.GetTurnPlayer()~=e:GetHandlerPlayer() end
J.AFTER.chain_insight=function(e,tp,v)
	if chain2(e) then draw(tp,v) end
end
J.AFTER.chain_renewal=function(e,tp,v)
	if chain2(e) then heal_pct(tp,v) end
end
J.AFTER.chain_burn=function(e,tp,v)
	if chain2(e) then Duel.Damage(1-tp,v,REASON_EFFECT) end
end
J.AFTER.chain_break=function(e,tp,v)
	if not chain2(e) then return end
	local tc=random_one(tp,Duel.GetFieldGroup(tp,0,LOCATION_ONFIELD))
	if tc then Duel.Destroy(tc,REASON_EFFECT) end
end
J.AFTER.chain_harass=function(e,tp,v)
	if chain2(e) then J.AFTER.harass(e,tp,v) end
end

--Debuffs (only on enemy cards and on cursed event cards).
J.AFTER.backlash=function(e,tp,v)
	Duel.Damage(tp,v,REASON_EFFECT)
end
J.AFTER.mercy=function(e,tp,v)
	Duel.Recover(1-tp,v,REASON_EFFECT)
end
J.AFTER.leak=function(e,tp,v)
	draw(1-tp,v)
end
J.AFTER.tremor=function(e,tp,v)
	local tc=random_one(tp,Duel.GetMatchingGroup(Card.IsFaceup,tp,LOCATION_MZONE,0,nil))
	if tc then atk_until_eot(e:GetHandler(),tc,-v) end
end
J.AFTER.attrition=function(e,tp,v)
	Duel.DiscardDeck(tp,v,REASON_EFFECT)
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

local SUMMONS={EVENT_SUMMON_SUCCESS,EVENT_FLIP_SUMMON_SUCCESS,EVENT_SPSUMMON_SUCCESS}

--Mandatory trigger in one of the controller's own phases while the card is face-up on the field.
local function my_phase(c,desc,phase,range,cat,op,con)
	local e=Effect.CreateEffect(c)
	if desc then e:SetDescription(desc) end
	e:SetCategory(cat)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e:SetCode(EVENT_PHASE+phase)
	e:SetRange(range)
	e:SetCountLimit(1)
	e:SetCondition(function(e,tp,...)
		return Duel.GetTurnPlayer()==tp and e:GetHandler():IsFaceup() and (not con or con(e,tp,...))
	end)
	e:SetOperation(op)
	c:RegisterEffect(e)
end

--Stat change for every monster in (self, opp) monster zones that passes target(e,mc),
--while this card is face-up in `range`.
local function aura(c,range,code,v,self,opp,target)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetCode(code)
	e:SetRange(range)
	e:SetTargetRange(self and LOCATION_MZONE or 0,opp and LOCATION_MZONE or 0)
	if target then e:SetTarget(target) end
	e:SetCondition(function(e) return e:GetHandler():IsFaceup() end)
	e:SetValue(v)
	c:RegisterEffect(e)
end
--A Continuous Trap that became a monster (Embodiment of Apophis) keeps its modifiers in the Monster Zone.
local ST_RANGE=LOCATION_SZONE+LOCATION_FZONE+LOCATION_MZONE

local function single(c,code,value,range,con)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	if range then
		e:SetProperty(EFFECT_FLAG_SINGLE_RANGE)
		e:SetRange(range)
	end
	e:SetCode(code)
	if value~=nil then e:SetValue(value) end
	if con then e:SetCondition(con) end
	c:RegisterEffect(e)
	return e
end

--Monsters
J.CARD.heal_on_summon=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SUMMON_SUCCESS,EVENT_FLIP_SUMMON_SUCCESS,EVENT_SPSUMMON_SUCCESS},CATEGORY_RECOVER,
		function(e,tp) heal_pct(tp,v) end)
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
--Not destroyed (by battle: reason REASON_BATTLE, by effects: REASON_EFFECT) n times per turn: card c while it is face-up in
--`range`, or without a range the monster c is equipped to. For each card the engine asks the conditions of all such effects, then
--their values, and spends every one that says yes: JOURNEY_SPARED lets only the first of them answer, so that two of them hold twice.
JOURNEY_SPARED=false
local function guard(c,n,reason,range)
	local e=Effect.CreateEffect(c)
	if range then
		e:SetType(EFFECT_TYPE_SINGLE)
		e:SetProperty(EFFECT_FLAG_SINGLE_RANGE)
		e:SetRange(range)
	else
		e:SetType(EFFECT_TYPE_EQUIP)
	end
	e:SetCode(EFFECT_INDESTRUCTABLE_COUNT)
	e:SetCountLimit(n)
	e:SetCondition(function() JOURNEY_SPARED=false return true end)
	e:SetValue(function(e,re,r,rp)
		if JOURNEY_SPARED or (r&reason)==0 then return false end
		JOURNEY_SPARED=true
		return true
	end)
	c:RegisterEffect(e)
end
J.CARD.unyielding=function(c,v) guard(c,v,REASON_BATTLE,LOCATION_MZONE) end
J.CARD.legacy=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_TO_GRAVE},CATEGORY_DRAW,function(e,tp) draw(tp,v) end)
end
J.CARD.impact=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SUMMON_SUCCESS,EVENT_FLIP},CATEGORY_DAMAGE,
		function(e,tp) Duel.Damage(1-tp,v,REASON_EFFECT) end)
end
--Direct attack that is only possible because of a mod (the foe controls monsters): damage is v% of the attacker's ATK (DEF for Shield Bash).
--The best share counts, and all of the damage when the monster could attack directly without these mods.
J.direct={}
local function direct_reduced(c,v,equip)
	local function atker(e)
		local h=e:GetHandler()
		return equip and h:GetEquipTarget() or h
	end
	local e1=Effect.CreateEffect(c)
	e1:SetType(equip and EFFECT_TYPE_EQUIP or EFFECT_TYPE_SINGLE)
	e1:SetCode(EFFECT_DIRECT_ATTACK)
	c:RegisterEffect(e1)
	J.direct[e1]=v
	local e2=Effect.CreateEffect(c)
	e2:SetType(equip and EFFECT_TYPE_EQUIP or EFFECT_TYPE_SINGLE)
	e2:SetCode(EFFECT_CHANGE_BATTLE_DAMAGE)
	e2:SetValue(function(e,damp)
		local ac=atker(e)
		if ac and Duel.GetAttacker()==ac and Duel.GetAttackTarget()==nil
			and damp==1-ac:GetControler()
			and Duel.GetFieldGroupCount(damp,LOCATION_MZONE,0)>0 then
			local best=v
			for _,te in ipairs({ac:GetCardEffect(EFFECT_DIRECT_ATTACK)}) do best=math.max(best,J.direct[te] or 100) end
			if best>=100 then return -1 end
			--half and double damage cancel out in the engine; a number would replace the doubling
			if best==50 then return HALF_DAMAGE end
			--a monster that attacks in Defense Position (Shield Bash) hits with its DEF
			local hits=ac:IsDefensePos() and ac:GetDefense() or ac:GetAttack()
			return math.floor(math.max(hits,0)*best/100)
		end
		return -1
	end)
	c:RegisterEffect(e2)
end
J.CARD.ambush=function(c,v) direct_reduced(c,v,false) end

J.CARD.vampire=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BATTLE_DAMAGE},CATEGORY_RECOVER,function(e,tp) Duel.Recover(tp,v,REASON_EFFECT) end,
		function(e,tp,eg,ep) return ep~=tp end)
end
J.CARD.bounty=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BATTLE_DESTROYING},CATEGORY_DAMAGE,function(e,tp) Duel.Damage(1-tp,v,REASON_EFFECT) end,aux.bdocon)
end
J.CARD.spoils=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BATTLE_DESTROYING},CATEGORY_RECOVER,function(e,tp) Duel.Recover(tp,v,REASON_EFFECT) end,aux.bdocon)
end
J.CARD.double_attack=function(c,v)
	single(c,EFFECT_EXTRA_ATTACK,v)
end
J.CARD.rampage=function(c,v)
	single(c,EFFECT_UPDATE_ATTACK,v,LOCATION_MZONE,function(e)
		local ph=Duel.GetCurrentPhase()
		return Duel.GetAttacker()==e:GetHandler() and (ph==PHASE_DAMAGE or ph==PHASE_DAMAGE_CAL)
	end)
end
J.CARD.bulwark=function(c,v)
	single(c,EFFECT_UPDATE_DEFENSE,v,LOCATION_MZONE,function(e) return e:GetHandler():IsDefensePos() end)
end
J.CARD.intimidate=function(c,v,acts,desc)
	trigger(c,desc,SUMMONS,0,function(e,tp)
		local tc=random_one(tp,opp_faceup_monsters(tp))
		if tc then atk_until_eot(e:GetHandler(),tc,-v) end
	end)
end
J.CARD.shatter=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SUMMON_SUCCESS},CATEGORY_DESTROY,function(e,tp)
		local tc=random_one(tp,Duel.GetMatchingGroup(Card.IsSpellTrap,tp,0,LOCATION_ONFIELD,nil))
		if tc then Duel.Destroy(tc,REASON_EFFECT) end
	end)
end
J.CARD.scavenger=function(c,v,acts,desc)
	trigger(c,desc,SUMMONS,CATEGORY_TOHAND,function(e,tp)
		local tc=random_one(tp,Duel.GetMatchingGroup(function(x) return x:IsSpell() and x:IsAbleToHand() end,tp,LOCATION_GRAVE,0,nil))
		if tc then
			Duel.SendtoHand(tc,nil,REASON_EFFECT)
			Duel.ConfirmCards(1-tp,tc)
		end
	end)
end
J.CARD.thorns=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BE_BATTLE_TARGET},CATEGORY_DAMAGE,function(e,tp) Duel.Damage(1-tp,v,REASON_EFFECT) end)
end
J.CARD.revenge=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BATTLE_DESTROYED},CATEGORY_DESTROY,
		function(e,tp)
			local bc=e:GetLabelObject()
			--whoever controls it: this card may have changed sides before the battle
			if bc and bc:IsLocation(LOCATION_MZONE) then Duel.Destroy(bc,REASON_EFFECT) end
		end,
		function(e)
			local bc=e:GetHandler():GetBattleTarget()
			e:SetLabelObject(bc)
			return bc~=nil
		end)
end
J.CARD.stalwart=function(c,v) guard(c,1,REASON_EFFECT,LOCATION_MZONE) end
J.CARD.shield_bearer=function(c,v)
	single(c,EFFECT_AVOID_BATTLE_DAMAGE,1)
end
J.CARD.lifeline=function(c,v,acts,desc)
	my_phase(c,desc,PHASE_STANDBY,LOCATION_MZONE,CATEGORY_RECOVER,function(e,tp) heal_pct(tp,v) end)
end
J.CARD.offering=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_RELEASE},CATEGORY_DRAW,function(e,tp) draw(tp,1) end)
end
J.CARD.exile_gift=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_REMOVE},CATEGORY_DRAW,function(e,tp) draw(tp,1) end)
end
local function from_field(e) return e:GetHandler():IsPreviousLocation(LOCATION_ONFIELD) end
J.CARD.homecoming=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_TO_HAND},CATEGORY_RECOVER,function(e,tp) Duel.Recover(tp,v,REASON_EFFECT) end,from_field)
end
J.CARD.farewell=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_TO_HAND},CATEGORY_DRAW,function(e,tp) draw(tp,1) end,from_field)
end
J.CARD.dusk=function(c,v,acts,desc)
	my_phase(c,desc,PHASE_END,LOCATION_MZONE,CATEGORY_DAMAGE,function(e,tp) Duel.Damage(1-tp,burn_share(1-tp,v),REASON_EFFECT) end)
end
J.CARD.testament=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BE_MATERIAL},CATEGORY_DRAW,function(e,tp) draw(tp,1) end,
		function(e,tp,eg,ep,ev,re,r) return (r&(REASON_FUSION|REASON_RITUAL))~=0 end)
end
J.CARD.banner=function(c,v)
	aura(c,LOCATION_MZONE,EFFECT_UPDATE_ATTACK,v,true,false,function(e,mc)
		local h=e:GetHandler()
		return mc~=h and mc:IsAttribute(h:GetAttribute())
	end)
end
J.CARD.kinship=function(c,v)
	aura(c,LOCATION_MZONE,EFFECT_UPDATE_ATTACK,v,true,false,function(e,mc)
		local h=e:GetHandler()
		return mc~=h and mc:IsRace(h:GetRace())
	end)
end
J.CARD.command=function(c,v)
	aura(c,LOCATION_MZONE,EFFECT_UPDATE_ATTACK,v,true,false)
end
J.CARD.drain=function(c,v)
	aura(c,LOCATION_MZONE,EFFECT_UPDATE_ATTACK,-v,false,true)
end
J.CARD.stoic=function(c,v)
	single(c,EFFECT_INDESTRUCTABLE_BATTLE,function(e,bc) return bc:IsType(TYPE_EFFECT) end)
end
J.CARD.comrades=function(c,v)
	aura(c,LOCATION_MZONE,EFFECT_UPDATE_ATTACK,v,true,false,function(e,mc)
		return mc~=e:GetHandler() and mc:IsType(TYPE_NORMAL)
	end)
end
J.CARD.flip_draw=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_FLIP},CATEGORY_DRAW,function(e,tp) draw(tp,v) end)
end
J.CARD.flip_heal=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_FLIP},CATEGORY_RECOVER,function(e,tp) heal_pct(tp,v) end)
end
J.CARD.flip_destroy=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_FLIP},CATEGORY_DESTROY,function(e,tp)
		local tc=random_one(tp,Duel.GetFieldGroup(tp,0,LOCATION_MZONE))
		if tc then Duel.Destroy(tc,REASON_EFFECT) end
	end)
end
local function summoned_as(st) return function(e) return e:GetHandler():IsSummonType(st) end end
J.CARD.revelation=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SPSUMMON_SUCCESS},CATEGORY_DRAW,function(e,tp) draw(tp,v) end,summoned_as(SUMMON_TYPE_RITUAL))
end
J.CARD.holy_ward=function(c,v)
	single(c,EFFECT_IMMUNE_EFFECT,function(e,te)
		return te:IsActiveType(TYPE_TRAP) and te:GetOwnerPlayer()~=e:GetHandlerPlayer()
	end,LOCATION_MZONE)
end
J.CARD.fusion_burst=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SPSUMMON_SUCCESS},CATEGORY_DAMAGE,function(e,tp) Duel.Damage(1-tp,v,REASON_EFFECT) end,summoned_as(SUMMON_TYPE_FUSION))
end
J.CARD.fusion_insight=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SPSUMMON_SUCCESS},CATEGORY_DRAW,function(e,tp) draw(tp,v) end,summoned_as(SUMMON_TYPE_FUSION))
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

J.CARD.cowardly=function(c,v)
	single(c,EFFECT_CANNOT_SELECT_BATTLE_TARGET,function(e,bc)
		return bc:IsFaceup() and bc:GetAttack()>=e:GetHandler():GetAttack()
	end)
end
J.CARD.reckless=function(c,v)
	single(c,EFFECT_CHANGE_BATTLE_DAMAGE,aux.ChangeBattleDamage(0,DOUBLE_DAMAGE))
end
J.CARD.toll=function(c,v,acts,desc)
	trigger(c,desc,SUMMONS,CATEGORY_DAMAGE,function(e,tp) Duel.Damage(tp,v,REASON_EFFECT) end)
end
J.CARD.turncoat=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BATTLE_DESTROYED},CATEGORY_DRAW,function(e,tp) draw(1-tp,1) end)
end
J.CARD.decay=function(c,v,acts,desc)
	my_phase(c,desc,PHASE_STANDBY,LOCATION_MZONE,0,function(e)
		local h=e:GetHandler()
		local e1=Effect.CreateEffect(h)
		e1:SetType(EFFECT_TYPE_SINGLE)
		e1:SetCode(EFFECT_UPDATE_ATTACK)
		e1:SetValue(-v)
		e1:SetReset(RESET_EVENT+RESETS_STANDARD)
		h:RegisterEffect(e1)
	end)
end
J.CARD.frozen=function(c,v)
	single(c,EFFECT_CANNOT_CHANGE_POSITION)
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
J.CARD.windfall=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_DESTROYED},CATEGORY_DRAW,function(e,tp) draw(1-tp,1) end,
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
J.CARD.sturdy=function(c,v) guard(c,1,REASON_EFFECT,LOCATION_ONFIELD) end
J.CARD.upkeep=function(c,v,acts,desc)
	my_phase(c,desc,PHASE_STANDBY,ST_RANGE,CATEGORY_RECOVER,function(e,tp) heal_pct(tp,v) end)
end
J.CARD.forge=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_EQUIP)
	e:SetCode(EFFECT_UPDATE_ATTACK)
	e:SetValue(v)
	c:RegisterEffect(e)
end

--Continuous / Field Spells and Traps
J.CARD.aura=function(c,v)
	aura(c,ST_RANGE,EFFECT_UPDATE_ATTACK,v,true,false)
end
J.CARD.aegis=function(c,v)
	aura(c,ST_RANGE,EFFECT_UPDATE_DEFENSE,v,true,false)
end
J.CARD.sentinel=function(c,v)
	aura(c,ST_RANGE,EFFECT_UPDATE_ATTACK,-v,false,true)
end
J.CARD.homeland=function(c,v)
	aura(c,ST_RANGE,EFFECT_UPDATE_ATTACK,v,true,false)
	aura(c,ST_RANGE,EFFECT_UPDATE_DEFENSE,v,true,false)
end
J.CARD.tithe=function(c,v,acts,desc)
	my_phase(c,desc,PHASE_STANDBY,ST_RANGE,CATEGORY_DAMAGE,function(e,tp) Duel.Damage(1-tp,burn_share(1-tp,v),REASON_EFFECT) end)
end
J.CARD.library=function(c,v,acts,desc)
	my_phase(c,desc,PHASE_END,ST_RANGE,CATEGORY_DRAW,function(e,tp) draw(tp,1) end,
		function(e,tp) return Duel.GetFieldGroupCount(tp,LOCATION_HAND,0)<=2 end)
end
J.CARD.unstable=function(c,v,acts,desc)
	my_phase(c,desc,PHASE_STANDBY,ST_RANGE,CATEGORY_DAMAGE,function(e,tp) Duel.Damage(tp,v,REASON_EFFECT) end)
end
--Equip Spells
local function equip(c,code,value)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_EQUIP)
	e:SetCode(code)
	if value~=nil then e:SetValue(value) end
	c:RegisterEffect(e)
end
J.CARD.keen_edge=function(c,v)
	equip(c,EFFECT_PIERCE)
end
J.CARD.guard_plate=function(c,v)
	equip(c,EFFECT_UPDATE_DEFENSE,v)
end
J.CARD.twin_blades=function(c,v)
	equip(c,EFFECT_EXTRA_ATTACK,1)
end
J.CARD.blood_blade=function(c,v,acts,desc)
	local e=Effect.CreateEffect(c)
	if desc then e:SetDescription(desc) end
	e:SetCategory(CATEGORY_RECOVER)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e:SetCode(EVENT_BATTLE_DAMAGE)
	e:SetRange(LOCATION_SZONE)
	e:SetCondition(function(e,tp,eg,ep)
		local ec=e:GetHandler():GetEquipTarget()
		return ec and ep~=tp and (Duel.GetAttacker()==ec or Duel.GetAttackTarget()==ec)
	end)
	e:SetOperation(function(e,tp) Duel.Recover(tp,v,REASON_EFFECT) end)
	c:RegisterEffect(e)
end

---------------------------------------------------------------- third wave
--After-resolve bonuses
local function lose_atk(src,tc,v) --permanent while tc stays face-up
	local e1=Effect.CreateEffect(src)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetCode(EFFECT_UPDATE_ATTACK)
	e1:SetValue(v)
	e1:SetReset(RESET_EVENT+RESETS_STANDARD)
	tc:RegisterEffect(e1)
end
local function my_faceup_monsters(tp)
	return Duel.GetMatchingGroup(Card.IsFaceup,tp,LOCATION_MZONE,0,nil)
end
local function count(p,loc) return Duel.GetFieldGroupCount(p,loc,0) end
--Adds up to v random cards of loc that pass filter to tp's hand.
local function random_to_hand(tp,loc,v,filter,except)
	local g=Duel.GetMatchingGroup(function(c) return filter(c) and to_hand(c) end,tp,loc,0,except)
	if #g==0 then return end
	local sg=g:RandomSelect(tp,math.min(v,#g))
	Duel.SendtoHand(sg,nil,REASON_EFFECT)
	Duel.ConfirmCards(1-tp,sg)
end
local function low_monster(c) return c:IsMonster() and c:IsLevelBelow(4) end

J.AFTER.host_heal=function(e,tp,v)
	local n=count(tp,LOCATION_MZONE)
	if n>0 then heal_pct(tp,v*n) end
end
J.AFTER.host_burn=function(e,tp,v)
	local n=count(1-tp,LOCATION_MZONE)
	if n>0 then Duel.Damage(1-tp,v*n,REASON_EFFECT) end
end
J.AFTER.hand_burn=function(e,tp,v)
	local n=count(1-tp,LOCATION_HAND)
	if n>0 then Duel.Damage(1-tp,v*n,REASON_EFFECT) end
end
J.AFTER.fortify=function(e,tp,v)
	for tc in my_faceup_monsters(tp):Iter() do
		local e1=Effect.CreateEffect(e:GetHandler())
		e1:SetType(EFFECT_TYPE_SINGLE)
		e1:SetCode(EFFECT_UPDATE_DEFENSE)
		e1:SetValue(v)
		e1:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END)
		tc:RegisterEffect(e1)
	end
end
J.AFTER.blade_gift=function(e,tp,v)
	local tc=random_one(tp,my_faceup_monsters(tp))
	if tc then lose_atk(e:GetHandler(),tc,v) end
end
J.AFTER.hex=function(e,tp,v)
	local tc=random_one(tp,opp_faceup_monsters(tp))
	if tc then lose_atk(e:GetHandler(),tc,-v) end
end
J.AFTER.dread=function(e,tp,v)
	for tc in opp_faceup_monsters(tp):Iter() do atk_until_eot(e:GetHandler(),tc,-v) end
end
J.AFTER.stagger=function(e,tp,v)
	local tc=random_one(tp,Duel.GetMatchingGroup(function(c) return c:IsPosition(POS_FACEUP_ATTACK) end,tp,0,LOCATION_MZONE,nil))
	if tc then Duel.ChangePosition(tc,POS_FACEUP_DEFENSE) end
end
J.AFTER.recollect=function(e,tp,v)
	random_to_hand(tp,LOCATION_GRAVE,1,Card.IsSpellTrap,e:GetHandler())
end
J.AFTER.summons_call=function(e,tp,v)
	random_to_hand(tp,LOCATION_DECK,1,low_monster)
end
--More Normal Summons in a turn. EFFECT_EXTRA_SUMMON_COUNT works once per turn, however many cards give it, and asks which Normal
--Summon is meant: the limit itself goes up instead, by all that the modifiers and sigils of player p give (fn(): how many now).
local more={}
function J.MoreSummons(c,p,fn)
	if more[p] then table.insert(more[p],fn) return end
	more[p]={fn}
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e:SetCode(EFFECT_SET_SUMMON_COUNT_LIMIT)
	e:SetTargetRange(1,0)
	e:SetValue(function()
		local n=1
		for _,f in ipairs(more[p]) do n=n+f() end
		return n
	end)
	Duel.RegisterEffect(e,p)
end
local extra={}
J.AFTER.vanguard=function(e,tp,v)
	local x=extra[tp]
	if not x then
		x={turn=-1,n=0}
		extra[tp]=x
		J.MoreSummons(e:GetHandler(),tp,function() return x.turn==Duel.GetTurnCount() and x.n or 0 end)
	end
	if x.turn~=Duel.GetTurnCount() then x.turn,x.n=Duel.GetTurnCount(),0 end
	x.n=x.n+1
end
J.AFTER.necro=function(e,tp,v)
	if Duel.GetLocationCount(tp,LOCATION_MZONE)<=0 then return end
	local g=Duel.GetMatchingGroup(function(c)
		return low_monster(c) and c:IsCanBeSpecialSummoned(e,0,tp,false,false,POS_FACEUP_DEFENSE)
	end,tp,LOCATION_GRAVE,0,nil)
	if #g==0 then return end
	Duel.SpecialSummon(g:RandomSelect(tp,1),0,tp,tp,false,false,POS_FACEUP_DEFENSE)
end
J.AFTER.siphon=function(e,tp,v)
	Duel.Damage(1-tp,v,REASON_EFFECT)
	Duel.Recover(tp,v,REASON_EFFECT)
end
J.AFTER.fortune=function(e,tp,v)
	if Duel.TossCoin(tp,1)==COIN_HEADS then draw(tp,v) end
end
J.AFTER.dice_burn=function(e,tp,v)
	local d=Duel.TossDice(tp,1)
	Duel.Damage(1-tp,v*d,REASON_EFFECT)
end
J.AFTER.disrupt=function(e,tp,v)
	local g=Duel.GetFieldGroup(tp,0,LOCATION_HAND)
	if #g==0 then return end
	Duel.SendtoDeck(g:RandomSelect(tp,1),nil,SEQ_DECKTOP,REASON_EFFECT)
end
J.AFTER.void=function(e,tp,v)
	local g=Duel.GetDecktopGroup(1-tp,math.min(v,count(1-tp,LOCATION_DECK)))
	if #g==0 then return end
	Duel.DisableShuffleCheck()
	Duel.Remove(g,POS_FACEUP,REASON_EFFECT)
end
J.AFTER.reclaim=function(e,tp,v)
	local g=Duel.GetMatchingGroup(Card.IsAbleToDeck,tp,LOCATION_GRAVE,0,e:GetHandler())
	if #g==0 then return end
	Duel.SendtoDeck(g:RandomSelect(tp,math.min(v,#g)),nil,SEQ_DECKSHUFFLE,REASON_EFFECT)
end
J.AFTER.comeback=function(e,tp,v)
	if Duel.GetLP(tp)<Duel.GetLP(1-tp) then draw(tp,v) end
end
J.AFTER.clamp=function(e,tp,v)
	if count(1-tp,LOCATION_MZONE)>count(tp,LOCATION_MZONE) then J.AFTER.purge(e,tp,v) end
end
J.AFTER.empty_hand=function(e,tp,v)
	if count(tp,LOCATION_HAND)<=1 then draw(tp,v) end
end
J.AFTER.chain_enfeeble=function(e,tp,v)
	if chain2(e) then J.AFTER.dread(e,tp,v) end
end
J.AFTER.chain_salvage=function(e,tp,v)
	if chain2(e) then random_to_hand(tp,LOCATION_GRAVE,1,Card.IsMonster) end
end
J.AFTER.sap=function(e,tp,v)
	for tc in my_faceup_monsters(tp):Iter() do atk_until_eot(e:GetHandler(),tc,-v) end
end
J.AFTER.tribute_foe=function(e,tp,v)
	local tc=random_one(tp,opp_faceup_monsters(tp))
	if tc then atk_until_eot(e:GetHandler(),tc,v) end
end
J.AFTER.fade=function(e,tp,v)
	local c=e:GetHandler()
	if c:IsRelateToEffect(e) then
		c:CancelToGrave()
		if Duel.Remove(c,POS_FACEUP,REASON_EFFECT)==0 then c:CancelToGrave(false) end
	end
end
AFTER_LAST.fade=true

--Monsters: attack that depends on the board
local function damage_step()
	local ph=Duel.GetCurrentPhase()
	return (ph==PHASE_DAMAGE or ph==PHASE_DAMAGE_CAL) and Duel.GetAttacker()~=nil
end
--v(c) more ATK while the card is face-up and con(c) holds
local function atk_while(c,v,con)
	single(c,EFFECT_UPDATE_ATTACK,v,LOCATION_MZONE,con and function(e) return con(e:GetHandler()) end or nil)
end
J.CARD.lone_wolf=function(c,v)
	atk_while(c,v,function(h) return count(h:GetControler(),LOCATION_MZONE)==1 end)
end
J.CARD.pack=function(c,v)
	atk_while(c,function(e,h) return v*math.max(0,count(h:GetControler(),LOCATION_MZONE)-1) end)
end
--Golden Card: v is already the total for the gold held when the duel started (run.ts duelModValue)
J.CARD.gold_atk=function(c,v)
	if v>0 then atk_while(c,v) end
end
--Robber: the gold is told to the app through this message (Game::MessageHandler adds it to the
--duel result as gold_earned and does not show it); only while its owner controls it
J.CARD.robber=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(EVENT_BATTLE_DESTROYING)
	e:SetCondition(function(e,...) local h=e:GetHandler() return h:IsControler(h:GetOwner()) and aux.bdocon(e,...) end)
	e:SetOperation(function(e)
		Debug.Message("JOURNEY_GOLD "..v)
	end)
	c:RegisterEffect(e)
end
J.CARD.grave_power=function(c,v)
	atk_while(c,function(e,h) return v*Duel.GetMatchingGroupCount(Card.IsMonster,h:GetControler(),LOCATION_GRAVE,0,nil) end)
end
J.CARD.hand_power=function(c,v)
	atk_while(c,function(e,h) return v*count(h:GetControler(),LOCATION_HAND) end)
end
J.CARD.desperate=function(c,v)
	atk_while(c,v,function(h) local p=h:GetControler() return Duel.GetLP(p)<Duel.GetLP(1-p) end)
end
J.CARD.dominance=function(c,v)
	atk_while(c,v,function(h) local p=h:GetControler() return Duel.GetLP(p)>Duel.GetLP(1-p) end)
end
J.CARD.giant_slayer=function(c,v)
	atk_while(c,v,function(h)
		local bc=h:GetBattleTarget()
		--the base ATK on purpose: asking for the current one would recurse
		return damage_step() and bc~=nil and bc:IsFaceup() and bc:GetAttack()>h:GetBaseAttack()
	end)
end
J.CARD.hunter=function(c,v)
	atk_while(c,v,function(h)
		local d=Duel.GetAttackTarget()
		return damage_step() and Duel.GetAttacker()==h and d~=nil and d:IsDefensePos()
	end)
end
J.CARD.counter_stance=function(c,v)
	atk_while(c,v,function(h) return damage_step() and Duel.GetAttackTarget()==h end)
end
J.CARD.purity=function(c,v)
	atk_while(c,v,function(h)
		return not Duel.IsExistingMatchingCard(function(x) return x:IsFaceup() and x:IsType(TYPE_EFFECT) end,
			h:GetControler(),LOCATION_MZONE,0,1,nil)
	end)
end
J.CARD.lonely=function(c,v)
	atk_while(c,-v,function(h) return count(h:GetControler(),LOCATION_MZONE)==1 end)
end
J.CARD.hesitant=function(c,v)
	atk_while(c,-v,function(h) return damage_step() and Duel.GetAttacker()==h end)
end

--Monsters: battle
J.CARD.frost=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetCode(EFFECT_UPDATE_ATTACK)
	e:SetRange(LOCATION_MZONE)
	e:SetTargetRange(LOCATION_MZONE,LOCATION_MZONE)
	e:SetTarget(function(e,tc) return tc==e:GetHandler():GetBattleTarget() end)
	e:SetCondition(function() return damage_step() end)
	e:SetValue(-v)
	c:RegisterEffect(e)
end
--Runs op(c) after a battle this card is part of (no chain).
local function after_battle(c,op)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(EVENT_BATTLED)
	e:SetOperation(function(e) op(e:GetHandler()) end)
	c:RegisterEffect(e)
end
local function survived(c) return not c:IsStatus(STATUS_BATTLE_DESTROYED) end
J.CARD.venom=function(c,v)
	after_battle(c,function(h)
		local bc=h:GetBattleTarget()
		if bc and bc:IsFaceup() and bc:IsRelateToBattle() and survived(bc) then lose_atk(h,bc,-v) end
	end)
end
J.CARD.tempered=function(c,v)
	after_battle(c,function(h)
		if h:IsFaceup() and survived(h) then
			local e1=Effect.CreateEffect(h)
			e1:SetType(EFFECT_TYPE_SINGLE)
			e1:SetCode(EFFECT_UPDATE_DEFENSE)
			e1:SetValue(v)
			e1:SetReset(RESET_EVENT+RESETS_STANDARD)
			h:RegisterEffect(e1)
		end
	end)
end
J.CARD.glass=function(c,v,acts,desc)
	local e=Effect.CreateEffect(c)
	if desc then e:SetDescription(desc) end
	e:SetCategory(CATEGORY_DESTROY)
	e:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_F)
	e:SetCode(EVENT_DAMAGE_STEP_END)
	e:SetCondition(function(e) return e:GetHandler():IsRelateToBattle() end)
	e:SetOperation(function(e)
		local h=e:GetHandler()
		if h:IsRelateToEffect(e) then Duel.Destroy(h,REASON_EFFECT) end
	end)
	c:RegisterEffect(e)
end
local function gain_atk(c,v)
	if c:IsFaceup() then lose_atk(c,c,v) end
end
J.CARD.battle_hardened=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BATTLE_DESTROYING},0,function(e)
		local h=e:GetHandler()
		if h:IsRelateToEffect(e) then gain_atk(h,v) end
	end,aux.bdocon)
end
J.CARD.growth=function(c,v,acts,desc)
	my_phase(c,desc,PHASE_STANDBY,LOCATION_MZONE,0,function(e) gain_atk(e:GetHandler(),v) end)
end
J.CARD.flame_charge=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_ATTACK_ANNOUNCE},CATEGORY_DAMAGE,function(e,tp) Duel.Damage(1-tp,v,REASON_EFFECT) end)
end
J.CARD.zeal=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_ATTACK_ANNOUNCE},CATEGORY_RECOVER,function(e,tp) Duel.Recover(tp,v,REASON_EFFECT) end)
end
local function dealt(e,tp,eg,ep) return ep~=tp end
local function on_hit(c,desc,cat,op)
	trigger(c,desc,{EVENT_BATTLE_DAMAGE},cat,op,dealt)
end
J.CARD.gnaw=function(c,v,acts,desc)
	on_hit(c,desc,CATEGORY_DECKDES,function(e,tp) Duel.DiscardDeck(1-tp,v,REASON_EFFECT) end)
end
J.CARD.pickpocket=function(c,v,acts,desc)
	on_hit(c,desc,CATEGORY_HANDES,function(e,tp) J.AFTER.harass(e,tp,1) end)
end
J.CARD.plunder=function(c,v,acts,desc)
	on_hit(c,desc,CATEGORY_DRAW,function(e,tp) draw(tp,1) end)
end
J.CARD.sunder=function(c,v,acts,desc)
	on_hit(c,desc,CATEGORY_DESTROY,function(e,tp) J.AFTER.trapbreaker(e,tp,1) end)
end
J.CARD.flank=function(c,v)
	single(c,EFFECT_DIRECT_ATTACK,nil,nil,function(e) return count(1-e:GetHandlerPlayer(),LOCATION_MZONE)>=2 end)
end
J.CARD.overrun=function(c,v)
	single(c,EFFECT_ATTACK_ALL,1)
end

--Monsters: protection
J.CARD.bodyguard=function(c,v)
	single(c,EFFECT_CANNOT_BE_BATTLE_TARGET,aux.imval1,LOCATION_MZONE,function(e)
		return count(e:GetHandlerPlayer(),LOCATION_MZONE)>1
	end)
end
J.CARD.veil=function(c,v)
	single(c,EFFECT_CANNOT_BE_EFFECT_TARGET,aux.tgoval,LOCATION_MZONE)
end
J.CARD.spell_ward=function(c,v)
	single(c,EFFECT_IMMUNE_EFFECT,function(e,te)
		return te:IsActiveType(TYPE_SPELL) and te:GetOwnerPlayer()~=e:GetHandlerPlayer()
	end,LOCATION_MZONE)
end

--Monsters: leaving the field. "You" is the last controller.
local function was_on_field(e) return e:GetHandler():IsPreviousLocation(LOCATION_ONFIELD) end
local function owner_of(e) return e:GetHandler():GetPreviousControler() end
local function on_destroyed(c,desc,cat,op)
	trigger(c,desc,{EVENT_DESTROYED},cat,function(e) op(e,owner_of(e)) end,was_on_field)
end
J.CARD.last_gasp=function(c,v,acts,desc)
	on_destroyed(c,desc,CATEGORY_DAMAGE,function(e,p) Duel.Damage(1-p,v,REASON_EFFECT) end)
end
J.CARD.last_prayer=function(c,v,acts,desc)
	on_destroyed(c,desc,CATEGORY_RECOVER,function(e,p) heal_pct(p,v) end)
end
J.CARD.avenger=function(c,v,acts,desc)
	on_destroyed(c,desc,CATEGORY_DESTROY,function(e,p)
		local tc=random_one(p,Duel.GetFieldGroup(p,0,LOCATION_MZONE))
		if tc then Duel.Destroy(tc,REASON_EFFECT) end
	end)
end
J.CARD.torch=function(c,v,acts,desc)
	on_destroyed(c,desc,CATEGORY_ATKCHANGE,function(e,p)
		local tc=random_one(p,my_faceup_monsters(p))
		if tc then lose_atk(e:GetHandler(),tc,v) end
	end)
end
J.CARD.burden=function(c,v,acts,desc)
	on_destroyed(c,desc,CATEGORY_HANDES,function(e,p) J.AFTER.fumble(e,p,1) end)
end
J.CARD.returner=function(c,v,acts,desc)
	local e=Effect.CreateEffect(c)
	if desc then e:SetDescription(desc) end
	e:SetCategory(CATEGORY_TOHAND)
	e:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_F)
	e:SetCode(EVENT_BATTLE_DESTROYED)
	--once per turn: a count limit would start again as soon as the card leaves the field
	local last=0
	e:SetCondition(function(e) return e:GetHandler():IsLocation(LOCATION_GRAVE) and last~=Duel.GetTurnCount() end)
	e:SetOperation(function(e)
		local h=e:GetHandler()
		if h:IsRelateToEffect(e) and Duel.SendtoHand(h,nil,REASON_EFFECT)>0 then last=Duel.GetTurnCount() end
	end)
	c:RegisterEffect(e)
end
J.CARD.rally_cry=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_BATTLE_DESTROYED},CATEGORY_TOHAND,function(e)
		random_to_hand(owner_of(e),LOCATION_DECK,1,low_monster)
	end)
end

--Monsters: summons and flips
J.CARD.scout=function(c,v,acts,desc)
	trigger(c,desc,SUMMONS,CATEGORY_DRAW,function(e,tp) draw(tp,1) end)
end
J.CARD.herald=function(c,v,acts,desc)
	trigger(c,desc,SUMMONS,CATEGORY_RECOVER,function(e,tp) Duel.Recover(1-tp,v,REASON_EFFECT) end)
end
J.CARD.recruit=function(c,v,acts,desc)
	trigger(c,desc,SUMMONS,CATEGORY_TOHAND,function(e,tp)
		random_to_hand(tp,LOCATION_DECK,1,function(x) return x:IsType(TYPE_NORMAL) and low_monster(x) end)
	end)
end
local function tributed(e) return e:GetHandler():IsSummonType(SUMMON_TYPE_TRIBUTE) end
local function on_tribute_summon(c,desc,cat,op)
	trigger(c,desc,{EVENT_SUMMON_SUCCESS},cat,op,tributed)
end
J.CARD.regal=function(c,v,acts,desc)
	on_tribute_summon(c,desc,CATEGORY_DAMAGE,function(e,tp) Duel.Damage(1-tp,v,REASON_EFFECT) end)
end
J.CARD.descent=function(c,v,acts,desc)
	on_tribute_summon(c,desc,CATEGORY_DESTROY,function(e,tp)
		local tc=random_one(tp,Duel.GetFieldGroup(tp,0,LOCATION_ONFIELD))
		if tc then Duel.Destroy(tc,REASON_EFFECT) end
	end)
end
J.CARD.enthrone=function(c,v,acts,desc)
	on_tribute_summon(c,desc,CATEGORY_DRAW,function(e,tp) draw(tp,v) end)
end
local function on_flip(c,desc,cat,op)
	trigger(c,desc,{EVENT_FLIP},cat,op)
end
J.CARD.flip_burn=function(c,v,acts,desc)
	on_flip(c,desc,CATEGORY_DAMAGE,function(e,tp) Duel.Damage(1-tp,v,REASON_EFFECT) end)
end
J.CARD.flip_bounce=function(c,v,acts,desc)
	on_flip(c,desc,CATEGORY_TOHAND,function(e,tp) J.AFTER.sweep(e,tp,1) end)
end
J.CARD.flip_salvage=function(c,v,acts,desc)
	on_flip(c,desc,CATEGORY_TOHAND,function(e,tp) random_to_hand(tp,LOCATION_GRAVE,1,Card.IsSpell) end)
end
J.CARD.fusion_heal=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SPSUMMON_SUCCESS},CATEGORY_RECOVER,function(e,tp) heal_pct(tp,v) end,summoned_as(SUMMON_TYPE_FUSION))
end
J.CARD.fusion_ruin=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SPSUMMON_SUCCESS},CATEGORY_DESTROY,function(e,tp)
		local tc=random_one(tp,Duel.GetFieldGroup(tp,0,LOCATION_ONFIELD))
		if tc then Duel.Destroy(tc,REASON_EFFECT) end
	end,summoned_as(SUMMON_TYPE_FUSION))
end
J.CARD.ritual_burst=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SPSUMMON_SUCCESS},CATEGORY_DAMAGE,function(e,tp) Duel.Damage(1-tp,v,REASON_EFFECT) end,summoned_as(SUMMON_TYPE_RITUAL))
end
J.CARD.ritual_ruin=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_SPSUMMON_SUCCESS},CATEGORY_DESTROY,function(e,tp) J.AFTER.purge(e,tp,1) end,summoned_as(SUMMON_TYPE_RITUAL))
end
J.CARD.spirit_flame=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_TO_HAND},CATEGORY_DAMAGE,function(e,tp) Duel.Damage(1-tp,v,REASON_EFFECT) end,from_field)
end
J.CARD.bleeder=function(c,v,acts,desc)
	my_phase(c,desc,PHASE_STANDBY,LOCATION_MZONE,CATEGORY_DAMAGE,function(e,tp) Duel.Damage(tp,v,REASON_EFFECT) end)
end

--Cards that stay on the field: their effects only count while they are face-up and active
local function face_up(e) return e:GetHandler():IsFaceup() end
--Applies at once (no chain) whenever the event happens.
local function watch(c,code,op,con)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(code)
	e:SetRange(ST_RANGE)
	e:SetCondition(function(e,tp,eg,ep,ev,re,r,rp)
		return face_up(e) and (not con or con(e,tp,eg,ep,ev,re,r,rp))
	end)
	e:SetOperation(op)
	c:RegisterEffect(e)
end
local function opp_summoned(e,tp,eg) return eg:IsExists(Card.IsSummonPlayer,1,nil,1-e:GetHandlerPlayer()) end
local function burn_opp(v)
	return function(e) Duel.Damage(1-e:GetHandlerPlayer(),v,REASON_EFFECT) end
end
J.CARD.watchtower=function(c,v)
	watch(c,EVENT_SUMMON_SUCCESS,burn_opp(v),opp_summoned)
	watch(c,EVENT_FLIP_SUMMON_SUCCESS,burn_opp(v),opp_summoned)
end
J.CARD.toll_gate=function(c,v)
	watch(c,EVENT_SPSUMMON_SUCCESS,burn_opp(v),opp_summoned)
end
J.CARD.thorn_field=function(c,v)
	watch(c,EVENT_ATTACK_ANNOUNCE,burn_opp(v),function(e) return Duel.GetAttacker():IsControler(1-e:GetHandlerPlayer()) end)
end
J.CARD.grave_tax=function(c,v)
	watch(c,EVENT_TO_GRAVE,function(e,tp,eg)
		local p=1-e:GetHandlerPlayer()
		local n=eg:FilterCount(function(x) return x:IsMonster() and x:GetOwner()==p end,nil)
		if n>0 then Duel.Damage(p,v*n,REASON_EFFECT) end
	end)
end
J.CARD.mana_well=function(c,v)
	watch(c,EVENT_CHAIN_SOLVED,function(e) heal_pct(e:GetHandlerPlayer(),v) end,
		function(e,tp,eg,ep,ev,re,r,rp)
			return rp==e:GetHandlerPlayer() and re:IsHasType(EFFECT_TYPE_ACTIVATE) and re:IsActiveType(TYPE_SPELL)
				and re:GetHandler()~=e:GetHandler()
		end)
end
J.CARD.fertile_land=function(c,v)
	watch(c,EVENT_SUMMON_SUCCESS,function(e) heal_pct(e:GetHandlerPlayer(),v) end,
		function(e,tp,eg) return eg:IsExists(Card.IsSummonPlayer,1,nil,e:GetHandlerPlayer()) end)
end
J.CARD.war_drum=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetCode(EFFECT_UPDATE_ATTACK)
	e:SetRange(ST_RANGE)
	e:SetTargetRange(LOCATION_MZONE,0)
	e:SetTarget(function(e,tc) return tc==Duel.GetAttacker() end)
	e:SetCondition(function(e) return face_up(e) and damage_step() end)
	e:SetValue(v)
	c:RegisterEffect(e)
end
J.CARD.rust=function(c,v)
	aura(c,ST_RANGE,EFFECT_UPDATE_ATTACK,-v,true,false)
end
J.CARD.wasteland=function(c,v)
	aura(c,ST_RANGE,EFFECT_UPDATE_ATTACK,-v,false,true)
	aura(c,ST_RANGE,EFFECT_UPDATE_DEFENSE,-v,false,true)
end
J.CARD.veiled=function(c,v)
	single(c,EFFECT_CANNOT_BE_EFFECT_TARGET,aux.tgoval,LOCATION_ONFIELD)
end
J.CARD.parting_gift=function(c,v,acts,desc)
	trigger(c,desc,{EVENT_LEAVE_FIELD},CATEGORY_DRAW,function(e) draw(owner_of(e),1) end,
		function(e) return e:GetHandler():IsPreviousPosition(POS_FACEUP) end)
end

--Equip Spells
J.CARD.wind_wings=function(c,v) direct_reduced(c,v,true) end
J.CARD.charm=function(c,v) guard(c,1,REASON_BATTLE) end
J.CARD.war_trophy=function(c,v)
	watch(c,EVENT_BATTLE_DESTROYING,burn_opp(v),function(e,tp,eg)
		local ec=e:GetHandler():GetEquipTarget()
		return ec~=nil and eg:IsContains(ec)
	end)
end
J.CARD.harvest=function(c,v,acts,desc)
	local e=Effect.CreateEffect(c)
	if desc then e:SetDescription(desc) end
	e:SetCategory(CATEGORY_DRAW)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e:SetCode(EVENT_BATTLE_DAMAGE)
	e:SetRange(LOCATION_SZONE)
	e:SetCondition(function(e,tp,eg,ep)
		local ec=e:GetHandler():GetEquipTarget()
		return ec~=nil and ep~=tp and (Duel.GetAttacker()==ec or Duel.GetAttackTarget()==ec)
	end)
	e:SetOperation(function(e,tp) draw(tp,1) end)
	c:RegisterEffect(e)
end

---------------------------------------------------------------- defense and Spells/Traps (2026-12-13)
J.CARD.riposte=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(EVENT_PRE_DAMAGE_CALCULATE)
	e:SetRange(LOCATION_MZONE)
	e:SetCondition(function(e) return Duel.GetAttackTarget()==e:GetHandler() end)
	e:SetOperation(function(e)
		local h,a=e:GetHandler(),Duel.GetAttacker()
		if a and a:IsFaceup() and a:IsRelateToBattle() and a:IsControler(1-h:GetControler()) then
			Duel.HintSelection(Group.FromCards(a))
			lose_atk(h,a,-v)
		end
	end)
	c:RegisterEffect(e)
end
--Face-up Defense Position: may attack, and the engine uses its DEF then.
J.CARD.shield_bash=function(c,v)
	single(c,EFFECT_DEFENSE_ATTACK,1)
end
J.CARD.bastion=function(c,v)
	atk_while(c,function(e,h) return math.floor(h:GetDefense()*v/100) end)
end
J.CARD.stand_firm=function(c,v)
	single(c,EFFECT_INDESTRUCTABLE_BATTLE,1,LOCATION_MZONE,function(e) return e:GetHandler():IsDefensePos() end)
end
--Runs last: once per duel the card goes back to the hand instead of the Graveyard.
J.reused={}
J.AFTER.reuse=function(e,tp,v)
	local c=e:GetHandler()
	if J.reused[c:GetCardID()] or not c:IsRelateToEffect(e) then return end
	J.reused[c:GetCardID()]=true
	c:CancelToGrave()
	if Duel.SendtoHand(c,nil,REASON_EFFECT)==0 then
		c:CancelToGrave(false)
	else
		Duel.ConfirmCards(1-tp,c)
	end
end
AFTER_LAST.reuse=true
--Once the duel is under way: Set from the Deck if the card is still there.
J.CARD.preset=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(EVENT_STARTUP)
	e:SetOperation(function(e)
		e:Reset()
		local a=Effect.CreateEffect(c)
		a:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
		a:SetCode(EVENT_ADJUST)
		local begun=false
		a:SetOperation(function(a)
			--the core may run it a second time while another card is being Set (see at_start in journey_env.lua)
			if begun then return end
			begun=true
			a:Reset()
			local p=c:GetOwner()
			--the owner picks the zone, as for any Set (no Lua call places a Spell/Trap without asking)
			if c:IsLocation(LOCATION_DECK) and c:IsSSetable(false,p) and Duel.GetLocationCount(p,LOCATION_SZONE)>0 then
				Duel.SSet(p,c,p,false)
				Duel.ShuffleDeck(p)
			end
		end)
		Duel.RegisterEffect(a,0)
	end)
	Duel.RegisterEffect(e,0)
end
J.AFTER.plated=function(e,tp,v)
	for tc in my_faceup_monsters(tp):Iter() do
		local e1=Effect.CreateEffect(e:GetHandler())
		e1:SetType(EFFECT_TYPE_SINGLE)
		e1:SetCode(EFFECT_UPDATE_DEFENSE)
		e1:SetValue(v)
		e1:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END,2)
		tc:RegisterEffect(e1)
	end
end
--SET_AVAILABLE: an effect of a face-down card counts only with it (and without a range).
J.CARD.stealth=function(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetProperty(EFFECT_FLAG_SET_AVAILABLE)
	e:SetCode(EFFECT_INDESTRUCTABLE_EFFECT)
	e:SetCondition(function(e) local h=e:GetHandler() return h:IsFacedown() and h:IsOnField() end)
	e:SetValue(1)
	c:RegisterEffect(e)
end
--Only the activating player may chain to the activation (set while it is activated).
J.CARD.unanswerable=function(c,v,acts)
	for _,e in ipairs(acts) do
		local tg=e:GetTarget()
		e:SetTarget(function(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
			if chkc then return tg~=nil and tg(e,tp,eg,ep,ev,re,r,rp,chk,chkc) end
			if chk==0 then return not tg or tg(e,tp,eg,ep,ev,re,r,rp,0) end
			if tg then tg(e,tp,eg,ep,ev,re,r,rp,chk) end
			Duel.SetChainLimit(function(_,lp,p) return lp==p end)
		end)
	end
end

---------------------------------------------------------------- v1.22 (2026-12-23)
--Growth for the whole run. A growing modifier gets a `slot`: slot.n = everything collected so far (earlier duels
--and this one), slot.gain = this duel only, slot.add(x) collects x more. ATK/DEF collected before the duel are
--already in the card's numbers (run.cdb). The app learns about growth from the message (Game::MessageHandler),
--sent for the human player's own cards only: "JOURNEY_GROW <code> <card> <slot> <atk> <def>", slot 0 = the card.
--Not for a card made during the duel (Twin Call, copies of sigils): it is no card of the deck, and the app would book
--its growth on a deck card with the same code.
J.born={}
if not J.create then
	J.create=Duel.CreateToken
	Duel.CreateToken=function(...)
		local tc=J.create(...)
		if tc then J.born[tc:GetCardID()]=true end
		return tc
	end
end
--ATK, DEF and LP are 32-bit numbers in the engine: what a card collects stays far below that (cards.ts MOST_GROWN).
local MOST=500000000
local function tell_growth(c,slot,atk,def)
	if c:GetOwner()==JOURNEY_HUMAN and not J.born[c:GetCardID()] then
		Debug.Message(string.format("JOURNEY_GROW %d %d %d %d %d",c:GetOriginalCode(),c:GetCardID(),slot,atk,def))
	end
end
function J.Slot(c,i,start,cap)
	local slot={n=math.min(start or 0,MOST),gain=0,cap=cap or MOST} --cap: the most that counts at once
	function slot.add(x)
		x=math.min(math.floor(x),MOST-slot.n)
		if x<=0 then return end
		slot.n=slot.n+x
		slot.gain=slot.gain+x
		tell_growth(c,i,x,0)
	end
	return slot
end
local function lasting(c,code,value)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetProperty(EFFECT_FLAG_SINGLE_RANGE+EFFECT_FLAG_CANNOT_DISABLE+EFFECT_FLAG_UNCOPYABLE)
	e:SetRange(LOCATION_MZONE)
	e:SetCode(code)
	e:SetValue(value)
	c:RegisterEffect(e)
end
local function grown_atk(c,slot,def_too)
	lasting(c,EFFECT_UPDATE_ATTACK,function() return slot.gain end)
	if def_too then lasting(c,EFFECT_UPDATE_DEFENSE,function() return slot.gain end) end
end
--ATK/DEF another card gives tc for good.
J.given={}
J.granted={}
function J.Give(tc,atk,def)
	atk,def=math.floor(atk),math.floor(def or 0)
	local id=tc:GetCardID()
	local g=J.given[id]
	if not g then
		g={atk=0,def=0}
		J.given[id]=g
		lasting(tc,EFFECT_UPDATE_ATTACK,function() return g.atk end)
		lasting(tc,EFFECT_UPDATE_DEFENSE,function() return g.def end)
	end
	atk,def=math.min(atk,MOST-g.atk),math.min(def,MOST-g.def)
	g.atk,g.def=g.atk+atk,g.def+def
	if not tc:IsType(TYPE_TOKEN) then tell_growth(tc,0,atk,def) end
end
--Monsters of g that can keep it for later duels: cards of p's own deck whose ATK is a number of the card. Their own
--effect sets the ATK of Chaos Necromancer, Goblin King, Great Maju Garzett, Relinquished and Thousand-Eyes Restrict.
local SETS_ATK={[1434352]=true,[18590133]=true,[47942531]=true,[64631466]=true,[63519819]=true}
local function keepers(g,p)
	local own=g:Filter(function(tc)
		return tc:GetOwner()==p and not J.born[tc:GetCardID()] and not tc:IsType(TYPE_TOKEN) and tc:GetTextAttack()>=0
			and not SETS_ATK[tc:GetOriginalCodeRule()]
	end,nil)
	return #own>0 and own or g
end
--An event of the card itself, answered at once (no chain).
local function at_once(c,codes,op,con)
	for _,code in ipairs(codes) do
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_CONTINUOUS)
		e:SetCode(code)
		if con then e:SetCondition(con) end
		e:SetOperation(op)
		c:RegisterEffect(e)
	end
end
--At the start of a phase of its controller's turn, while the card is face-up in `range`.
local function my_phase_at_once(c,phase,range,op,con)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(EVENT_PHASE_START+phase)
	e:SetRange(range)
	e:SetCountLimit(1)
	e:SetCondition(function(e,...)
		local h=e:GetHandler()
		return Duel.GetTurnPlayer()==h:GetControler() and h:IsFaceup() and (not con or con(e,...))
	end)
	e:SetOperation(op)
	c:RegisterEffect(e)
end
local function killed_atk(h)
	local bc=h:GetBattleTarget()
	if not bc then return 0 end
	return math.max(0,bc:IsLocation(LOCATION_MZONE) and bc:GetAttack() or bc:GetPreviousAttackOnField())
end
--Modifiers on a card: its own and the ones it got during the duel.
local function mod_count(tc)
	local mt=tc:GetMetatable()
	local n=#(mt and mt.journey_mods or {})
	for _,k in pairs(J.granted[tc:GetCardID()] or {}) do n=n+k end
	return n
end

--It destroyed a monster of the opponent by battle, even if it was destroyed in the same battle (aux.bdocon: only while it lives).
local function killed(e) return e:GetHandler():IsStatus(STATUS_OPPO_BATTLE) end
J.CARD.devour=function(c,v,acts,desc,slot)
	grown_atk(c,slot)
	at_once(c,{EVENT_BATTLE_DESTROYING},function() slot.add(v) end,killed)
end
J.CARD.soul_eater=function(c,v,acts,desc,slot)
	grown_atk(c,slot)
	at_once(c,{EVENT_BATTLE_DESTROYING},function(e) slot.add(killed_atk(e:GetHandler())*v/100) end,killed)
end
J.CARD.ascend=function(c,v,acts,desc,slot)
	grown_atk(c,slot)
	at_once(c,SUMMONS,function() slot.add(v) end)
end
J.CARD.blood_memory=function(c,v,acts,desc,slot)
	grown_atk(c,slot)
	at_once(c,{EVENT_DESTROYED},function() slot.add(v) end,was_on_field)
end
J.CARD.bloodlust=function(c,v,acts,desc,slot)
	grown_atk(c,slot)
	at_once(c,{EVENT_BATTLE_DAMAGE},function(e,tp,eg,ep,ev) slot.add(math.min(ev,slot.cap)*v/100) end,
		function(e,tp,eg,ep,ev) return ep~=e:GetHandlerPlayer() and ev*v>=100 end)
end
J.CARD.endure=function(c,v,acts,desc,slot)
	grown_atk(c,slot,true)
	my_phase_at_once(c,PHASE_END,LOCATION_MZONE,function() slot.add(v) end)
end
J.CARD.attuned=function(c,v,acts,desc,slot)
	grown_atk(c,slot)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(EVENT_CHAIN_SOLVED)
	e:SetRange(LOCATION_MZONE)
	e:SetCondition(function(e,tp,eg,ep,ev,re,r,rp)
		return e:GetHandler():IsFaceup() and rp==e:GetHandlerPlayer() and re:IsHasType(EFFECT_TYPE_ACTIVATE) and re:IsActiveType(TYPE_SPELL)
	end)
	e:SetOperation(function() slot.add(v) end)
	c:RegisterEffect(e)
end
J.CARD.flip_growth=function(c,v,acts,desc,slot)
	grown_atk(c,slot,true)
	at_once(c,{EVENT_FLIP},function() slot.add(v) end)
end
J.CARD.tribute_pride=function(c,v,acts,desc,slot)
	grown_atk(c,slot)
	at_once(c,{EVENT_SUMMON_SUCCESS},function() slot.add(v) end,tributed)
end
J.AFTER.ember=function(e,tp,v,slot)
	Duel.Damage(1-tp,v+(slot and slot.n or 0),REASON_EFFECT)
	if slot then slot.add(v) end
end
J.AFTER.spring=function(e,tp,v,slot)
	Duel.Recover(tp,v+(slot and slot.n or 0),REASON_EFFECT)
	if slot then slot.add(v) end
end
J.AFTER.master_smith=function(e,tp,v)
	local tc=random_one(tp,keepers(my_faceup_monsters(tp),tp))
	if tc then J.Give(tc,v) end
end
J.CARD.heirloom=function(c,v,acts,desc)
	at_once(c,{EVENT_DESTROYED},function(e)
		local h=e:GetHandler()
		local p=h:GetPreviousControler()
		local x=math.floor(math.max(0,h:GetPreviousAttackOnField())*v/100)
		local g=Duel.GetMatchingGroup(function(tc) return tc:IsMonster() and tc~=h end,p,LOCATION_DECK+LOCATION_HAND,0,nil)
		if x>0 and #g>0 then J.Give(keepers(g,p):RandomSelect(p,1):GetFirst(),x) end
	end,was_on_field)
end
J.CARD.quenched=function(c,v,acts,desc,slot)
	equip(c,EFFECT_UPDATE_ATTACK,function() return slot.n end)
	watch(c,EVENT_BATTLE_DESTROYING,function() slot.add(v) end,function(e,tp,eg)
		local ec=e:GetHandler():GetEquipTarget()
		return ec~=nil and eg:IsContains(ec)
	end)
end
J.CARD.foundation=function(c,v,acts,desc,slot)
	aura(c,ST_RANGE,EFFECT_UPDATE_ATTACK,function() return slot.n end,true,false)
	my_phase_at_once(c,PHASE_STANDBY,ST_RANGE,function() slot.add(v) end)
end

J.CARD.blood_pact=function(c,v)
	atk_while(c,v)
	my_phase_at_once(c,PHASE_STANDBY,LOCATION_MZONE,function(e) lose_pct(e:GetHandlerPlayer(),4) end)
end
J.CARD.glass_blade=function(c,v)
	atk_while(c,function(e,h) return math.floor(math.max(0,h:GetBaseAttack())*v/100) end)
	my_phase_at_once(c,PHASE_END,LOCATION_MZONE,function(e) Duel.Destroy(e:GetHandler(),REASON_EFFECT) end,
		function(e) return e:GetHandler():GetAttackedCount()>0 end)
end
J.AFTER.soul_price=function(e,tp,v)
	draw(tp,v)
	lose_pct(tp,5*v)
end
J.CARD.gambler=function(c,v)
	local tosses=0 --only the last toss counts: after a negated attack or a replay the one before it would still be there
	at_once(c,{EVENT_ATTACK_ANNOUNCE},function(e,tp)
		local h=e:GetHandler()
		tosses=tosses+1
		local k=tosses
		local x=Duel.TossCoin(h:GetControler(),1)==COIN_HEADS and math.floor(math.max(0,h:GetBaseAttack())*v/100) or -math.floor(h:GetAttack()/2)
		local e1=Effect.CreateEffect(h)
		e1:SetType(EFFECT_TYPE_SINGLE)
		e1:SetCode(EFFECT_UPDATE_ATTACK)
		e1:SetValue(function() return k==tosses and x or 0 end)
		e1:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_DAMAGE)
		h:RegisterEffect(e1)
	end)
end

J.AFTER.overload=function(e,tp,v)
	Duel.Damage(1-tp,v*math.max(1,mod_count(e:GetHandler())),REASON_EFFECT)
end
J.CARD.soul_link=function(c,v)
	atk_while(c,function(e,h)
		local n=0
		for tc in aux.Next(Duel.GetMatchingGroup(Card.IsFaceup,h:GetControler(),LOCATION_ONFIELD,0,nil)) do n=n+mod_count(tc) end
		return v*n
	end)
end
J.AFTER.snatch=function(e,tp,v)
	local g=Duel.GetFieldGroup(tp,0,LOCATION_HAND)
	if #g==0 then return end
	local sg=g:RandomSelect(tp,v)
	Duel.SendtoHand(sg,tp,REASON_EFFECT)
	Duel.ConfirmCards(1-tp,sg)
	Duel.ShuffleHand(tp)
end
J.AFTER.time_skip=function(e,tp,v)
	local e1=Effect.CreateEffect(e:GetHandler())
	e1:SetType(EFFECT_TYPE_FIELD)
	e1:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e1:SetCode(EFFECT_SKIP_DP)
	e1:SetTargetRange(0,1)
	--"next": not the Draw Phase they are in right now
	e1:SetReset(RESET_PHASE+PHASE_DRAW+RESET_OPPO_TURN,(Duel.GetTurnPlayer()==1-tp and Duel.GetCurrentPhase()==PHASE_DRAW) and 2 or 1)
	Duel.RegisterEffect(e1,tp)
end
--The original ATK of tc is `pct` percent of the printed one (with its modifiers) while it stays on the field.
local function base_atk_pct(src,tc,pct)
	if pct==100 then return end
	local e1=Effect.CreateEffect(src)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetCode(EFFECT_SET_BASE_ATTACK)
	e1:SetValue(math.floor(math.max(0,tc:GetTextAttack())*pct/100))
	e1:SetReset(RESET_EVENT+0xff0000)
	tc:RegisterEffect(e1)
end
J.CARD.twin_call=function(c,v,acts,desc)
	local base=c:GetMetatable().journey_base or c:GetOriginalCode()
	trigger(c,desc,{EVENT_SUMMON_SUCCESS},CATEGORY_SPECIAL_SUMMON,function(e,tp)
		if Duel.GetLocationCount(tp,LOCATION_MZONE)<=0 then return end
		local tc=Duel.CreateToken(tp,base)
		if Duel.SpecialSummonStep(tc,0,tp,tp,true,true,POS_FACEUP_ATTACK) then base_atk_pct(tc,tc,v) end
		Duel.SpecialSummonComplete()
	end)
end
J.CARD.effortless=function(c,v,acts,desc)
	local e=Effect.CreateEffect(c)
	if desc then e:SetDescription(desc) end
	e:SetProperty(EFFECT_FLAG_CANNOT_DISABLE+EFFECT_FLAG_UNCOPYABLE)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_SUMMON_PROC)
	e:SetCondition(function(e,tc,minc)
		if tc==nil then return true end
		return minc==0 and tc:GetLevel()>4 and Duel.GetLocationCount(tc:GetControler(),LOCATION_MZONE)>0
	end)
	e:SetOperation(function(e,tp,eg,ep,ev,re,r,rp,tc) base_atk_pct(tc,tc,v) end)
	c:RegisterEffect(e)
end
J.CARD.phoenix=function(c,v)
	local due,used=nil,false
	at_once(c,{EVENT_DESTROYED},function() due=Duel.GetTurnCount() end,function(e) return not used and was_on_field(e) end)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(EVENT_PHASE_START+PHASE_STANDBY)
	e:SetRange(LOCATION_GRAVE)
	e:SetCondition(function(e)
		local h=e:GetHandler()
		local p=h:GetOwner()
		--only the first turn of p after it was destroyed (it may have been brought back and gone again since)
		return due~=nil and not used and Duel.GetTurnCount()>due and Duel.GetTurnCount()<=due+2 and Duel.GetTurnPlayer()==p
			and Duel.GetLocationCount(p,LOCATION_MZONE)>0 and h:IsCanBeSpecialSummoned(e,0,p,false,false)
	end)
	e:SetOperation(function(e)
		local h=e:GetHandler()
		used=true
		if Duel.SpecialSummon(h,0,h:GetOwner(),h:GetOwner(),false,false,POS_FACEUP_ATTACK)>0 then lose_atk(h,h,v) end
	end)
	c:RegisterEffect(e)
end
J.CARD.chain_lightning=function(c,v)
	at_once(c,{EVENT_BATTLE_DESTROYING},function(e)
		local h=e:GetHandler()
		local p=h:GetControler()
		local tc=random_one(p,opp_faceup_monsters(p):Filter(function(x) return x~=h:GetBattleTarget() end,nil))
		if not tc then return end
		lose_atk(h,tc,-math.floor(math.max(0,h:GetAttack())*v/100))
		if tc:GetAttack()<=0 then Duel.Destroy(tc,REASON_EFFECT) end
	end,function(e,...)
		return aux.bdocon(e,...) and #opp_faceup_monsters(e:GetHandlerPlayer())>0
	end)
end


--Effect amplifiers (data "amp" mods): they only exist on cards whose own effect already does the thing
--(draws, burns, destroys ...). While the card's effect resolves, the Duel functions below report what it
--really did into J.rec; afterwards each amplifier adds its bonus to that. A negated effect never
--runs its operation, so it gets no bonus. Costs are not measured: only the operation.
J.rec=nil
local function each_card(t,fn)
	if t==nil then return end
	if t.GetCode then
		fn(t)
	else
		for tc in aux.Next(t) do fn(tc) end
	end
end
local function new_rec(tp)
	local r={tp=tp,draw={[0]=0,[1]=0},dmg={[0]=0,[1]=0},heal={[0]=0,[1]=0},disc={[0]=0,[1]=0},
		destroyed_opp=0,destroyed_atk=0,banished_opp=0,search={},salvage={},bounce={},revived={},
		ss=0,pos_opp={},negated=false,atk0={},def0={}}
	for tc in aux.Next(Duel.GetFieldGroup(0,LOCATION_MZONE,LOCATION_MZONE)) do
		if tc:IsFaceup() then
			r.atk0[tc:GetCardID()]=tc:GetAttack()
			r.def0[tc:GetCardID()]=tc:GetDefense()
		end
	end
	return r
end
local function hook(name,after)
	local orig=Duel[name]
	if not orig then return end
	Duel[name]=function(...)
		local r=J.rec
		if not r then return orig(...) end
		local args=table.pack(...)
		local pre=after.pre and after.pre(r,args)
		local out=table.pack(orig(...))
		after.post(r,args,out,pre)
		return table.unpack(out,1,out.n)
	end
end
if not J.hooked then
	J.hooked=true
	hook("Draw",{post=function(r,a,o) r.draw[a[1]]=r.draw[a[1]]+(o[1] or 0) end})
	hook("Damage",{post=function(r,a,o) r.dmg[a[1]]=r.dmg[a[1]]+(o[1] or 0) end})
	hook("Recover",{post=function(r,a,o) r.heal[a[1]]=r.heal[a[1]]+(o[1] or 0) end})
	hook("DiscardHand",{post=function(r,a,o) r.disc[a[1]]=r.disc[a[1]]+(o[1] or 0) end})
	hook("SendtoGrave",{pre=function(r,a)
		local n={[0]=0,[1]=0}
		if a[2] and (a[2]&REASON_DISCARD)~=0 then each_card(a[1],function(tc) n[tc:GetControler()]=n[tc:GetControler()]+1 end) end
		return n
	end,post=function(r,a,o,n)
		if o[1] and o[1]>0 then for p=0,1 do r.disc[p]=r.disc[p]+n[p] end end
	end})
	hook("Destroy",{post=function(r,a,o)
		if not o[1] or o[1]==0 then return end
		each_card(Duel.GetOperatedGroup(),function(tc)
			if tc:GetPreviousControler()==1-r.tp then
				r.destroyed_opp=r.destroyed_opp+1
				--destroyed and banished at once (Nobleman of Crossout)
				if a[3]==LOCATION_REMOVED and tc:IsLocation(LOCATION_REMOVED) then r.banished_opp=r.banished_opp+1 end
				--a monster whose Summon was negated was never on the field: its previous location is 0
				if tc:IsPreviousLocation(LOCATION_MZONE) or (tc:GetPreviousLocation()==0 and tc:IsMonster()) then r.destroyed_atk=r.destroyed_atk+math.max(tc:GetPreviousAttackOnField(),0) end
			end
		end)
	end})
	hook("Remove",{post=function(r,a,o)
		if not o[1] or o[1]==0 then return end
		each_card(Duel.GetOperatedGroup(),function(tc)
			if tc:GetPreviousControler()==1-r.tp then r.banished_opp=r.banished_opp+1 end
		end)
	end})
	hook("SendtoHand",{post=function(r,a,o)
		if not o[1] or o[1]==0 then return end
		each_card(Duel.GetOperatedGroup(),function(tc)
			if tc:IsPreviousLocation(LOCATION_DECK) and tc:GetPreviousControler()==r.tp then
				r.search[#r.search+1]=tc:GetType()
			elseif tc:IsPreviousLocation(LOCATION_GRAVE) and tc:GetPreviousControler()==r.tp then
				r.salvage[#r.salvage+1]=tc:GetType()
			elseif tc:IsPreviousLocation(LOCATION_ONFIELD) and tc:GetPreviousControler()==1-r.tp then
				r.bounce[#r.bounce+1]=tc
			end
		end)
	end})
	hook("SpecialSummon",{post=function(r,a,o)
		if not o[1] or o[1]==0 then return end
		each_card(Duel.GetOperatedGroup(),function(tc)
			r.ss=r.ss+1
			if tc:IsPreviousLocation(LOCATION_GRAVE) then r.revived[#r.revived+1]=tc end
		end)
	end})
	hook("SpecialSummonStep",{post=function(r,a,o)
		if o[1] then
			r.ss=r.ss+1
			if a[1]:IsPreviousLocation(LOCATION_GRAVE) then r.revived[#r.revived+1]=a[1] end
		end
	end})
	hook("ChangePosition",{post=function(r,a,o)
		if not o[1] or o[1]==0 then return end
		each_card(Duel.GetOperatedGroup(),function(tc)
			if tc:GetControler()==1-r.tp then r.pos_opp[tc:GetCardID()]=true end
		end)
	end})
	for _,n in ipairs({"NegateActivation","NegateEffect"}) do
		hook(n,{post=function(r,a,o) if o[1] then r.negated=true end end})
	end
	--returns nothing
	hook("NegateSummon",{post=function(r,a)
		each_card(a[1],function(tc) if tc:IsStatus(STATUS_SUMMON_DISABLED) then r.negated=true end end)
	end})
end

--Bonus of one amplifier: AMP.id={cond=function(r,tp,v) -> bool, run=function(e,tp,r,v)}
J.AMP={}
local function opp_field_random(tp,v)
	local g=Duel.GetFieldGroup(tp,0,LOCATION_ONFIELD)
	if #g==0 then return nil end
	return g:RandomSelect(tp,math.min(v,#g))
end
local function same_kind(t)
	return function(c)
		if t&TYPE_MONSTER~=0 then return c:IsMonster() end
		if t&TYPE_SPELL~=0 then return c:IsSpell() end
		return c:IsTrap()
	end
end
J.AMP.fx_draw={
	cond=function(r,tp) return r.draw[tp]>0 end,
	run=function(e,tp,r,v) draw(tp,v) end}
J.AMP.fx_select={
	cond=function(r,tp) return r.draw[tp]>0 end,
	--the card is only given up for one that was drawn: a buff never costs a card
	run=function(e,tp,r,v)
		if not Duel.IsPlayerCanDraw(tp,1) or Duel.Draw(tp,1,REASON_EFFECT)==0 then return end
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TODECK)
		local g=Duel.SelectMatchingCard(tp,aux.TRUE,tp,LOCATION_HAND,0,1,1,nil)
		if #g>0 then Duel.SendtoDeck(g,nil,SEQ_DECKBOTTOM,REASON_EFFECT) end
	end}
J.AMP.fx_discard={
	cond=function(r,tp) return r.disc[1-tp]>0 end,
	run=function(e,tp,r,v) J.AFTER.harass(e,tp,v) end}
J.AMP.fx_search={
	cond=function(r,tp) return #r.search>0 end,
	run=function(e,tp,r,v) random_to_hand(tp,LOCATION_DECK,v,same_kind(r.search[1])) end}
J.AMP.fx_salvage={
	cond=function(r,tp) return #r.salvage>0 end,
	run=function(e,tp,r,v) random_to_hand(tp,LOCATION_GRAVE,v,same_kind(r.salvage[1])) end}
J.AMP.fx_burn={
	cond=function(r,tp,v) return math.floor(r.dmg[1-tp]*v/100)>0 end,
	run=function(e,tp,r,v) Duel.Damage(1-tp,math.floor(r.dmg[1-tp]*v/100),REASON_EFFECT) end}
J.AMP.fx_heal={
	cond=function(r,tp,v) return math.floor(r.heal[tp]*v/100)>0 end,
	run=function(e,tp,r,v) Duel.Recover(tp,math.floor(r.heal[tp]*v/100),REASON_EFFECT) end}
J.AMP.fx_leech={
	cond=function(r,tp,v) return math.floor(r.dmg[1-tp]*v/100)>0 end,
	run=function(e,tp,r,v) Duel.Recover(tp,math.floor(r.dmg[1-tp]*v/100),REASON_EFFECT) end}
J.AMP.fx_sweep={
	cond=function(r,tp) return r.destroyed_opp>0 and count(1-tp,LOCATION_ONFIELD)>0 end,
	run=function(e,tp,r,v)
		local sg=opp_field_random(tp,v)
		if sg then Duel.Destroy(sg,REASON_EFFECT) end
	end}
J.AMP.fx_ashes={
	cond=function(r,tp,v) return math.floor(r.destroyed_atk*v/100)>0 end,
	run=function(e,tp,r,v) Duel.Damage(1-tp,math.floor(r.destroyed_atk*v/100),REASON_EFFECT) end}
J.AMP.fx_void={
	cond=function(r,tp) return r.banished_opp>0 and count(1-tp,LOCATION_ONFIELD)>0 end,
	run=function(e,tp,r,v)
		local sg=opp_field_random(tp,v)
		if sg then Duel.Remove(sg,POS_FACEUP,REASON_EFFECT) end
	end}
J.AMP.fx_homeward={
	cond=function(r,tp) return #r.bounce>0 and count(1-tp,LOCATION_ONFIELD)>0 end,
	run=function(e,tp,r,v)
		local g=Duel.GetMatchingGroup(Card.IsAbleToHand,tp,0,LOCATION_ONFIELD,nil)
		if #g==0 then return end
		Duel.SendtoHand(g:RandomSelect(tp,math.min(v,#g)),nil,REASON_EFFECT)
	end}
J.AMP.fx_lockdown={
	cond=function(r,tp) return #r.bounce>0 end,
	run=function(e,tp,r,v)
		--in their own turn: not only the rest of it, their next turn too
		local turns=Duel.GetTurnPlayer()==1-tp and 2 or 1
		for _,tc in ipairs(r.bounce) do
			--a card of mine that they had taken comes back to me: it is free
			if tc:IsLocation(LOCATION_HAND) and tc:IsControler(1-tp) then
				local id=tc:GetCardID()
				for _,code in ipairs({EFFECT_CANNOT_SUMMON,EFFECT_CANNOT_MSET,EFFECT_CANNOT_SSET,EFFECT_CANNOT_SPECIAL_SUMMON}) do
					local e1=Effect.CreateEffect(e:GetHandler())
					e1:SetType(EFFECT_TYPE_FIELD)
					e1:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
					e1:SetCode(code)
					e1:SetTargetRange(1,1)
					e1:SetTarget(function(e,c) return c:GetCardID()==id and c:IsLocation(LOCATION_HAND) end)
					e1:SetReset(RESET_PHASE+PHASE_END+RESET_OPPO_TURN,turns)
					Duel.RegisterEffect(e1,tp)
				end
			end
		end
	end}
J.AMP.fx_revive_power={
	cond=function(r) return #r.revived>0 end,
	run=function(e,tp,r,v)
		for _,tc in ipairs(r.revived) do
			if tc:IsFaceup() and tc:IsLocation(LOCATION_MZONE) then lose_atk(tc,tc,v) end
		end
	end}
J.AMP.fx_double_summon={
	cond=function(r,tp) return r.ss>0 and (Duel.GetLocationCount(tp,LOCATION_MZONE))>0 end,
	run=function(e,tp,r,v)
		local g=Duel.GetMatchingGroup(function(c) return low_monster(c) and c:IsCanBeSpecialSummoned(e,0,tp,false,false) end,tp,LOCATION_DECK,0,nil)
		if #g==0 then return end
		Duel.SpecialSummon(g:RandomSelect(tp,1),0,tp,tp,false,false,POS_FACEUP)
	end}
local function stat_diffs(r,tp,mine,sign)
	local out={}
	for tc in aux.Next(Duel.GetFieldGroup(tp,LOCATION_MZONE,LOCATION_MZONE)) do
		if tc:IsFaceup() and ((tc:GetControler()==tp)==mine) then
			local id=tc:GetCardID()
			local da=r.atk0[id] and (tc:GetAttack()-r.atk0[id]) or 0
			local dd=r.def0[id] and (tc:GetDefense()-r.def0[id]) or 0
			if sign*da>0 or sign*dd>0 then out[#out+1]={tc,sign*da>0 and da or 0,sign*dd>0 and dd or 0} end
		end
	end
	return out
end
local function stat_until_eot(src,tc,code,val)
	if val==0 then return end
	local e1=Effect.CreateEffect(src)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetCode(code)
	e1:SetValue(val)
	e1:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END)
	tc:RegisterEffect(e1)
end
J.AMP.fx_boost={
	cond=function(r,tp) return #stat_diffs(r,tp,true,1)>0 end,
	run=function(e,tp,r,v)
		for _,d in ipairs(stat_diffs(r,tp,true,1)) do
			stat_until_eot(e:GetHandler(),d[1],EFFECT_UPDATE_ATTACK,math.floor(d[2]*v/100))
			stat_until_eot(e:GetHandler(),d[1],EFFECT_UPDATE_DEFENSE,math.floor(d[3]*v/100))
		end
	end}
J.AMP.fx_weaken={
	cond=function(r,tp) return #stat_diffs(r,tp,false,-1)>0 end,
	run=function(e,tp,r,v)
		for _,d in ipairs(stat_diffs(r,tp,false,-1)) do
			stat_until_eot(e:GetHandler(),d[1],EFFECT_UPDATE_ATTACK,math.floor(d[2]*v/100))
			stat_until_eot(e:GetHandler(),d[1],EFFECT_UPDATE_DEFENSE,math.floor(d[3]*v/100))
		end
	end}
J.AMP.fx_flip_def={
	cond=function(r,tp)
		for _ in pairs(r.pos_opp) do return true end
		return false
	end,
	run=function(e,tp,r,v)
		local g=Duel.GetMatchingGroup(function(c) return c:IsFaceup() and c:IsAttackPos() and not r.pos_opp[c:GetCardID()] end,tp,0,LOCATION_MZONE,nil)
		if #g>0 then Duel.ChangePosition(g:RandomSelect(tp,1),POS_FACEUP_DEFENSE) end
	end}
J.AMP.fx_counter_draw={
	cond=function(r) return r.negated end,
	run=function(e,tp,r,v) draw(tp,v) end}
J.AMP.fx_retort={
	cond=function(r) return r.negated or r.destroyed_opp>0 end,
	run=function(e,tp,r,v) Duel.Damage(1-tp,v,REASON_EFFECT) end}

--Summon/Set procedures (Tributes, banishing from the GY ...) are how the card is paid for, not an effect of it:
--never amplified. The engine also calls them with more arguments (the card, zones ...).
local PROC={}
for _,code in ipairs({EFFECT_SUMMON_PROC,EFFECT_LIMIT_SUMMON_PROC,EFFECT_SET_PROC,EFFECT_LIMIT_SET_PROC,
	EFFECT_SPSUMMON_PROC,EFFECT_SPSUMMON_PROC_G}) do PROC[code]=true end

--Wraps the operation of effect e so that the amplifiers `amps` {{def,v,desc},..} see what it did.
local function wrap_amp(e,amps)
	local op=e:GetOperation()
	if not op then return end
	e:SetOperation(function(e,tp,...)
		local prev=J.rec
		local rec=new_rec(tp)
		J.rec=rec
		op(e,tp,...)
		J.rec=prev
		local broke=false
		for _,a in ipairs(amps) do
			if not J.lost() and a[1].cond(rec,tp,a[2]) then
				if not broke then Duel.BreakEffect() broke=true end
				J.show(tp,a[3])
				a[1].run(e,tp,rec,a[2])
			end
		end
	end)
end

--Runs base.initial_effect(c) and returns the Activate effects it registered on c.
local function run_base(c,base)
	local acts,all={},{}
	if not base.initial_effect then return acts,all end --Normal Monsters have no script
	local reg=Card.RegisterEffect
	Card.RegisterEffect=function(rc,e,...)
		if rc==c then
			all[#all+1]=e
			if e:IsHasType(EFFECT_TYPE_ACTIVATE) then acts[#acts+1]=e end
		end
		return reg(rc,e,...)
	end
	local ok,err=pcall(base.initial_effect,c)
	Card.RegisterEffect=reg
	if not ok then error(err,0) end
	return acts,all
end

--Tells the client which modifier fires: its card (name) and text (line `desc`) go up on the screen, once
--per turn big and then small (HINT_JOURNEY, ocgcore-journey-hint.patch). desc = aux.Stringid(variant,i).
HINT_JOURNEY=HINT_JOURNEY or 204
JOURNEY_ACTS=JOURNEY_ACTS or {[0]=0,[1]=0}
function J.show(tp,desc)
	if not desc then return end
	JOURNEY_ACTS[tp]=JOURNEY_ACTS[tp]+1
	Duel.Hint(HINT_JOURNEY,tp,desc)
end
--Registers the effects `fn` puts on card c so that each shows modifier `desc` when it runs. Only effects with an
--operation and an event of their own: not Activate effects (wrap_after shows those) nor EVENT_ADJUST ones.
local function with_show(c,desc,fn)
	if not desc then return fn() end
	local reg=Card.RegisterEffect
	Card.RegisterEffect=function(rc,e,...)
		if rc==c and not J.noshow and not e:IsHasType(EFFECT_TYPE_ACTIVATE) and e:GetCode()~=EVENT_ADJUST then
			local op=e:GetOperation()
			if op then
				e:SetOperation(function(e,tp,...)
					J.show(e:GetHandlerPlayer(),desc)
					return op(e,tp,...)
				end)
			end
		end
		return reg(rc,e,...)
	end
	local ok,err=pcall(fn)
	Card.RegisterEffect=reg
	if not ok then error(err,0) end
end

--What fn registers acts without telling anyone (a Set card, a card in the hand).
local function quietly(fn)
	J.noshow=true
	fn()
	J.noshow=nil
end

--The engine runs the operation of an Equip Spell even when its effect is negated (Imperial Order): it only equips then.
local function negated(e)
	return e:IsHasProperty(EFFECT_FLAG_CONTINUOUS_TARGET)
		and (e:GetHandler():IsDisabled() or Duel.GetChainInfo(0,CHAININFO_DISABLE_REASON)~=nil)
end
--Has a player lost already (0 LP)? The engine looks only when the whole card is done; a bonus must not bring anyone back.
local function lost()
	for p=0,1 do
		if Duel.GetLP(p)<=0 and not Duel.IsPlayerAffectedByEffect(p,EFFECT_CANNOT_LOSE_LP) then return true end
	end
	return false
end
J.lost=lost
local function wrap_after(e,bonuses)
	local op=e:GetOperation()
	e:SetOperation(function(e,tp,eg,ep,ev,re,r,rp)
		if op then
			op(e,tp,eg,ep,ev,re,r,rp)
			if negated(e) then return end
			Duel.BreakEffect()
		end
		for _,b in ipairs(bonuses) do
			if lost() then return end
			J.show(tp,b[3])
			b[1](e,tp,b[2],b[4])
		end
	end)
end
--Double Cast: the operation runs a second time.
local function wrap_twice(e,desc)
	local op=e:GetOperation()
	if not op then return end
	e:SetOperation(function(e,tp,...)
		op(e,tp,...)
		if lost() then return end
		Duel.BreakEffect()
		J.show(tp,desc)
		op(e,tp,...)
	end)
end

function J.Apply(c,base,mods)
	local acts,all=run_base(c,base)
	local after,last,amps={},{},{}
	local echo=nil --{desc} of Echo
	local code=c:GetOriginalCode() --the variant's own code
	for i,m in ipairs(mods) do
		local id,v=m[1],m[2]
		--str16 is no text of a modifier (duelLaunch.ts: the bot's list)
		local desc=(code>=1900000000 and i<=15) and aux.Stringid(code,i-1) or nil
		local slot=J.Slot(c,i,m[3],m[4])
		if J.INIT[id] then J.INIT[id](c,v) end
		if id=="echo" then
			echo={desc}
		elseif id=="double_cast" then
			for _,e in ipairs(acts) do wrap_twice(e,desc) end
		elseif J.AFTER[id] then
			local list=AFTER_LAST[id] and last or after
			list[#list+1]={J.AFTER[id],v,desc,slot}
		elseif J.AMP[id] then
			amps[#amps+1]={J.AMP[id],v,desc}
		elseif J.CARD[id] then
			with_show(c,desc,function() J.CARD[id](c,v,acts,desc,slot) end)
		elseif not J.STAT[id] then
			Debug.Message("Journey: unknown modifier "..tostring(id))
		end
	end
	if #amps>0 then
		for _,e in ipairs(all) do
			if e:GetCode()~=EVENT_ADJUST and not PROC[e:GetCode()] then wrap_amp(e,amps) end
		end
	end
	if echo then
		for k=1,#after do after[#after+1]={after[k][1],after[k][2],k==1 and echo[1] or nil,after[k][4]} end
	end
	for _,b in ipairs(last) do after[#after+1]=b end
	if #after>0 then
		for _,e in ipairs(acts) do
			wrap_after(e,after)
		end
	end
end

--Modifiers handed out during a duel (sigils Legacy B50 and Blessing B51, journey_env.lua).
--`holder` is a hidden variant row of run.cdb: its script names one modifier {id,value} and its
--str1 is that modifier's text. The page rolled it so that it fits the card (docs/journey/DESIGN.md).
--The modifier lasts for the rest of the duel, wherever the card goes. Stat modifiers become
--ordinary ATK/DEF/Level changes (ATK and DEF count once the monster is on the field).
local GRANT_STAT={
	power={{EFFECT_UPDATE_ATTACK,1}},
	armor={{EFFECT_UPDATE_DEFENSE,1}},
	veteran={{EFFECT_UPDATE_ATTACK,1},{EFFECT_UPDATE_DEFENSE,1}},
	lighten={{EFFECT_UPDATE_LEVEL,-1}},
}
--A second one of these on a card would do nothing (build_journey_data.py ONCE).
J.ONCE={}
for id in ("lighten pierce ambush ambush_trap steadfast double_attack revenge shield_bearer stoic holy_ward keen_edge twin_blades flank overrun bodyguard veil spell_ward returner vanguard veiled wind_wings shield_bash stand_firm reuse preset stealth unanswerable heavy sluggish timid cowardly reckless frozen glass glass_blade gambler time_skip twin_call effortless phoenix"):gmatch("%S+") do J.ONCE[id]=true end
local function has_mod(tc,id)
	local mt=tc:GetMetatable()
	for _,m in ipairs(mt and mt.journey_mods or {}) do
		if m[1]==id then return true end
	end
	local got=J.granted[tc:GetCardID()]
	return got~=nil and got[id]~=nil
end
--Gives tc the modifier of `holder`; false when tc has it already or it cannot be given.
function J.Grant(tc,holder)
	local mt=Duel.LoadCardScript(holder)
	local m=mt and mt.journey_mods and mt.journey_mods[1]
	if not m then return false end
	local id,v=m[1],m[2]
	if J.ONCE[id] and has_mod(tc,id) then return false end
	local desc=aux.Stringid(holder,0)
	if J.INIT[id] then J.INIT[id](tc,v) end
	if GRANT_STAT[id] then
		for _,s in ipairs(GRANT_STAT[id]) do single(tc,s[1],s[2]*v) end
	elseif J.AFTER[id] then
		for _,e in ipairs({tc:GetActivateEffect()}) do wrap_after(e,{{J.AFTER[id],v,desc}}) end
	elseif J.AMP[id] then
		return false --measures the card's own effect: only built into the variant, never granted in a duel
	elseif J.CARD[id] then
		with_show(tc,desc,function() J.CARD[id](tc,v,{tc:GetActivateEffect()},desc) end)
	else
		return false
	end
	local got=J.granted[tc:GetCardID()] or {}
	got[id]=(got[id] or 0)+1
	J.granted[tc:GetCardID()]=got
	--shown with the card's other hints while it is on the field
	tc:RegisterFlagEffect(holder,0,EFFECT_FLAG_CLIENT_HINT,1,0,desc)
	return true
end

--A card with an alias of its own (A Legendary Ocean = "Umi") must keep that name:
--the variant's alias in run.cdb is the original card instead.
--No range on purpose: the engine ignores ranged effects in the Deck, hand and while face-down.
local function keep_name(c,alias)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetProperty(EFFECT_FLAG_CANNOT_DISABLE+EFFECT_FLAG_UNCOPYABLE)
	e:SetCode(EFFECT_CHANGE_CODE)
	e:SetValue(alias)
	c:RegisterEffect(e)
end

--Sets up the script table s of a variant of card `code`.
function J.Variant(s,code,mods,alias)
	local base=Duel.LoadCardScript(code)
	--Static fields of the original (listed_names, material, ...) must be visible
	--on the variant's metatable as well.
	for k,v in pairs(base) do
		if rawget(s,k)==nil then s[k]=v end
	end
	s.journey_base=code
	s.journey_mods=mods
	s.initial_effect=function(c)
		if alias and alias~=0 then keep_name(c,alias) end
		J.Apply(c,base,mods)
	end
end

--journey_mods2.lua holds the modifiers of v2.8.0; it uses these helpers.
J.lib={
	draw=draw,random_one=random_one,atk_until_eot=atk_until_eot,to_hand=to_hand,opp_faceup_monsters=opp_faceup_monsters,
	my_faceup_monsters=my_faceup_monsters,lose_atk=lose_atk,count=count,random_to_hand=random_to_hand,low_monster=low_monster,
	trigger=trigger,single=single,equip=equip,watch=watch,at_once=at_once,my_phase_at_once=my_phase_at_once,atk_while=atk_while,
	damage_step=damage_step,after_battle=after_battle,survived=survived,lasting=lasting,grown_atk=grown_atk,summoned_as=summoned_as,
	was_on_field=was_on_field,from_field=from_field,tributed=tributed,mod_count=mod_count,burn_share=burn_share,dealt=dealt,killed=killed,
	base_atk_pct=base_atk_pct,keepers=keepers,quietly=quietly,SUMMONS=SUMMONS,ST_RANGE=ST_RANGE,
}
Duel.LoadScript("journey_mods2.lua")
