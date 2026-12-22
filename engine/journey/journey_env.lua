--Goat Pro Journey: environment buffs (docs/journey/ENVIRONMENT_PLAN.md).
--Every buff of a duel is a rule card kept outside the field. Its generated script is:
--	local s,id=GetID()
--	Duel.LoadScript("journey_env.lua")
--	JourneyEnv.Rule(s,<buff id>,<value>)
--The buff belongs to the owner of that card ("me" below). Its effects are registered on the
--duel itself, so nothing can destroy or negate them. Duplicates of one buff arrive already
--combined in <value>; different buffs apply one after another (percentages multiply).
--Ids and numbers are data/journey/environments.json. B12 and H04 (opening hand) are applied
--by the engine from duel_launch.json, so they register nothing here.
if JourneyEnv then return end
JourneyEnv={}
local E=JourneyEnv
local RULES={}
E.RULES=RULES

--LP of each player when the duel began: burn "over time" deals a share of it, so it keeps up with
--the enemy LP of later floors. The scripts load while the cards are created, before any LP moves.
JOURNEY_START_LP=JOURNEY_START_LP or {[0]=Duel.GetLP(0),[1]=Duel.GetLP(1)}
local function start_share(p,pct) return math.floor(JOURNEY_START_LP[p]*pct/100) end

--Buffs whose rule is shared with another id.
local SAME={S18="B03"}

--Shows the sigil that is acting: the client puts up its card (name and text; the first time per
--turn big, later small). `E.cur` is the sigil whose effect is running (set by on/each_turn), shown
--once per run, and not while the duel is being set up (E.quiet). The core already shows the cards
--of destruction protection by itself (ocgcore-journey-hint.patch), so those never call this.
HINT_JOURNEY=HINT_JOURNEY or 204
E.cur=nil
E.quiet=false
local function show()
	local cur=E.cur
	if not cur or cur.shown or E.quiet then return end
	cur.shown=true
	Duel.Hint(HINT_JOURNEY,cur.p,aux.Stringid(cur.c:GetOriginalCode(),0))
end
E.show=show
--Runs fn(...) as the effect of sigil c of player p.
local function acting(c,p,fn,...)
	local prev=E.cur
	E.cur={c=c,p=p,shown=false}
	fn(...)
	E.cur=prev
end

--`anon`: the damage is credited to nobody (rules that hit both sides), otherwise to the owner of the acting sigil
--unless it hurts its own owner. E.burner: see burn_source.
local function damage(p,v,anon)
	if v<=0 then return end
	show()
	local prev,cur=E.burner,E.cur
	E.burner=(not anon and cur and cur.p~=p) and cur.p or -1
	Duel.Damage(p,v,REASON_EFFECT)
	E.burner=prev
end
local function heal(p,v)
	if v>0 then show() Duel.Recover(p,v,REASON_EFFECT) end
end
local function percent(v,pct)
	return math.floor(v*pct/100)
end

--The engine files an effect's count limit and reset only while registering it, so both
--have to be set before Duel.RegisterEffect.

--Continuous duel effect owned by player p, at most `limit` times per turn if given.
local function on(c,p,code,op,con,limit)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(code)
	if con then e:SetCondition(con) end
	if limit then e:SetCountLimit(limit) end
	e:SetOperation(function(...) acting(c,p,op,...) end)
	Duel.RegisterEffect(e,p)
	return e
end

--Once per turn at the start of the Standby/End Phase of player `turn`. All such rules of a
--phase run from one shared effect. It listens to EVENT_PHASE_START, not EVENT_PHASE: an
--EVENT_PHASE effect is listed among the effects the player has to pick from (with any set
--Spell/Trap beside it), while this one simply happens. E.dealer tells who owns the rule
--that is resolving.
E.PHASE={}
local function each_turn(c,p,phase,turn,op)
	local list=E.PHASE[phase]
	if not list then
		list={}
		E.PHASE[phase]=list
		on(c,p,EVENT_PHASE_START+phase,function()
			for _,rule in ipairs(list) do
				if rule.turn==Duel.GetTurnPlayer() then
					E.dealer=rule.owner
					acting(rule.card,rule.owner,rule.op)
				end
			end
			E.dealer=nil
		end,function()
			for _,rule in ipairs(list) do
				if rule.turn==Duel.GetTurnPlayer() then return true end
			end
			return false
		end,1)
	end
	list[#list+1]={owner=p,turn=turn,op=op,card=c}
end

--Stat/level effect on cards of me (mine) and/or the opponent (theirs) in `loc`.
--With reset_phase it lasts until the end of that phase.
local function aura(c,p,code,value,mine,theirs,target,con,loc,reset_phase)
	loc=loc or LOCATION_MZONE
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetCode(code)
	e:SetTargetRange(mine and loc or 0,theirs and loc or 0)
	if target then e:SetTarget(target) end
	if con then e:SetCondition(con) end
	if value~=nil then e:SetValue(value) end
	if reset_phase then e:SetReset(RESET_PHASE+reset_phase) end
	Duel.RegisterEffect(e,p)
	return e
end

--Rewrites damage a player is about to take: fn(val,reason,reason_effect,reason_player).
local function on_damage(c,p,mine,theirs,fn)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e:SetCode(EFFECT_CHANGE_DAMAGE)
	e:SetTargetRange(mine and 1 or 0,theirs and 1 or 0)
	--the value function can run several times for one damage (and for guesses), so it only notes that it
	--changed something; the sigil is shown when damage is then really dealt (EVENT_DAMAGE)
	local noted=nil
	e:SetValue(function(e,re,val,r,rp,rc)
		local nv=fn(val,r,re,rp)
		if nv~=val and nv>0 then noted={turn=Duel.GetTurnCount(),phase=Duel.GetCurrentPhase()} end
		return nv
	end)
	Duel.RegisterEffect(e,p)
	on(c,p,EVENT_DAMAGE,function()
		noted=nil
		show()
	end,function(e,tp,eg,ep,ev)
		return noted~=nil and ev>0 and noted.turn==Duel.GetTurnCount() and noted.phase==Duel.GetCurrentPhase()
	end)
end
local function battle(r) return (r&REASON_BATTLE)~=0 end
local function by_effect(r) return (r&REASON_EFFECT)~=0 end

--ATK change on tc; it stays while tc stays face-up (until the end of `reset_phase` if given).
local function atk_on(c,tc,v,reset_phase)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_UPDATE_ATTACK)
	e:SetValue(v)
	e:SetReset(RESET_EVENT+RESETS_STANDARD+(reset_phase and (RESET_PHASE+reset_phase) or 0))
	tc:RegisterEffect(e)
	show()
end

local function in_damage_step()
	local ph=Duel.GetCurrentPhase()
	return (ph==PHASE_DAMAGE or ph==PHASE_DAMAGE_CAL) and Duel.GetAttacker()~=nil
end
--+v ATK for the attacking monster of me and/or the opponent, during its attack.
local function attack_bonus(c,p,v,mine,theirs,con)
	aura(c,p,EFFECT_UPDATE_ATTACK,v,mine,theirs,function(e,tc) return tc==Duel.GetAttacker() end,
		function(e) return in_damage_step() and (not con or con()) end)
end

--The monster that destroyed tc by battle was controlled by p.
local function destroyed_by(tc,p)
	local rc=tc:GetReasonCard()
	if not rc then return false end
	local con
	if rc:IsLocation(LOCATION_MZONE) then con=rc:GetControler() else con=rc:GetPreviousControler() end
	return con==p and tc:GetPreviousControler()~=p
end
--Monsters of p in eg that were destroyed while on the field.
local function monsters_destroyed(eg,p,race)
	return eg:FilterCount(function(tc)
		return tc:IsPreviousLocation(LOCATION_MZONE) and tc:GetPreviousControler()==p
			and (not race or (tc:GetPreviousRaceOnField()&race)~=0)
	end,nil)
end

local function activation(re,type)
	return re:IsHasType(EFFECT_TYPE_ACTIVATE) and re:IsActiveType(type)
end
--When `who` activates a card of `type`, player `victim` takes v damage.
local function on_activation(c,p,v,who,type,victim)
	on(c,p,EVENT_CHAIN_SOLVED,function(e,tp,eg,ep,ev,re,r,rp)
		if rp==who and activation(re,type) then damage(victim,v) end
	end)
end

local SUMMONS={EVENT_SUMMON_SUCCESS,EVENT_FLIP_SUMMON_SUCCESS,EVENT_SPSUMMON_SUCCESS}
--Face-up monsters just summoned by player `who` that pass filter.
local function on_summon(c,p,who,filter,op)
	for _,code in ipairs(SUMMONS) do
		on(c,p,code,function(e,tp,eg)
			local g=eg:Filter(function(tc)
				return tc:IsSummonPlayer(who) and tc:IsFaceup() and tc:IsLocation(LOCATION_MZONE) and (not filter or filter(tc))
			end,nil)
			if #g>0 then op(g) end
		end)
	end
end

---------------------------------------------------------------- shared pool

RULES.B01=function(c,p,v) each_turn(c,p,PHASE_STANDBY,p,function() heal(p,v) end) end
RULES.B02=function(c,p,v) each_turn(c,p,PHASE_END,p,function() damage(1-p,start_share(1-p,v)) end) end
RULES.B03=function(c,p,v)
	on_damage(c,p,true,false,function(val,r) if battle(r) then return percent(val,100-v) end return val end)
end
RULES.B04=function(c,p,v)
	on_damage(c,p,true,false,function(val,r,re)
		if by_effect(r) and re and re:IsActiveType(TYPE_SPELL) then return percent(val,100-v) end
		return val
	end)
end
RULES.B05=function(c,p,v) aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false) end
RULES.B06=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_DEFENSE,v,true,false,function(e,tc) return tc:IsDefensePos() end)
end
RULES.B07=function(c,p,v) attack_bonus(c,p,v,true,false) end
RULES.B08=function(c,p,v)
	on(c,p,EVENT_BATTLE_DESTROYED,function(e,tp,eg) heal(p,v*eg:FilterCount(destroyed_by,nil,p)) end)
end
RULES.B09=function(c,p,v)
	on(c,p,EVENT_BATTLE_DESTROYED,function(e,tp,eg) damage(1-p,v*eg:FilterCount(destroyed_by,nil,p)) end)
end
RULES.B10=function(c,p,v)
	on(c,p,EVENT_DESTROYED,function(e,tp,eg) damage(1-p,v*monsters_destroyed(eg,p)) end)
end
RULES.B11=function(c,p,v)
	--checked in the condition (as B16 does), not in the operation: running the operation for
	--every damage event made the engine report "recursive event trigger"
	on(c,p,EVENT_DAMAGE,function(e,tp,eg,ep,ev) heal(p,percent(ev,v)) end,
		function(e,tp,eg,ep,ev,re,r) return ep==1-p and battle(r) end)
end
RULES.B12=function() end --opening hand: set by the engine
RULES.B13=function(c,p,v)
	local e=aura(c,p,EFFECT_EXTRA_SUMMON_COUNT,nil,true,false,nil,
		function() return Duel.GetTurnPlayer()==p and Duel.GetTurnCount(p)<=v end,LOCATION_HAND+LOCATION_MZONE)
	--shown when the duel asks which Normal Summon to use
	e:SetDescription(aux.Stringid(c:GetOriginalCode(),0))
end

--Whole field
RULES.F01=function(c,p,v)
	on_damage(c,p,true,true,function(val,r) if by_effect(r) then return percent(val,100+v) end return val end)
end
RULES.F02=function(c,p,v) attack_bonus(c,p,v,true,true) end
RULES.F03=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_ATTACK,-v,true,true,function(e,tc) return tc:IsLevelAbove(5) end)
end
RULES.F04=function(c,p,v)
	on(c,p,EVENT_SPSUMMON_SUCCESS,function(e,tp,eg)
		for who=0,1 do
			if eg:IsExists(Card.IsSummonPlayer,1,nil,who) then damage(who,v,true) end
		end
	end)
end

---------------------------------------------------------------- harmful (I own them and they hurt me)

RULES.H01=function(c,p,v) each_turn(c,p,PHASE_STANDBY,p,function() damage(p,v) end) end
RULES.H02=function(c,p,v) aura(c,p,EFFECT_UPDATE_ATTACK,-v,true,false) end
RULES.H03=function(c,p,v)
	on_damage(c,p,true,false,function(val,r) if battle(r) then return percent(val,100+v) end return val end)
end
RULES.H04=function() end --opening hand: set by the engine
RULES.H05=function(c,p,v)
	on(c,p,EVENT_RECOVER,function(e,tp,eg,ep,ev)
		if ep==p and percent(ev,v)>0 then show() Duel.SetLP(p,math.max(1,Duel.GetLP(p)-percent(ev,v))) end
	end)
end
RULES.H06=function(c,p,v) on_activation(c,p,v,p,TYPE_SPELL+TYPE_TRAP,p) end
RULES.H07=function(c,p,v)
	on(c,p,EVENT_DESTROYED,function(e,tp,eg) damage(p,v*monsters_destroyed(eg,p)) end)
end

---------------------------------------------------------------- enemy signatures ("they" = 1-p)

--Anzu
RULES.S01=function(c,p,v)
	on(c,p,EVENT_BATTLE_DESTROYED,function(e,tp,eg) heal(p,v*monsters_destroyed(eg,p,RACE_FAIRY)) end)
end
--Ryuzaki
RULES.S02=function(c,p,v)
	local function dino(e,tc) return tc:IsRace(RACE_DINOSAUR) end
	aura(c,p,EFFECT_PIERCE,nil,true,false,dino)
	on_damage(c,p,false,true,function(val,r)
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		if battle(r) and a and d and a:IsControler(p) and a:IsRace(RACE_DINOSAUR) and d:IsDefensePos() then
			return val+v
		end
		return val
	end)
end
--Honda
RULES.S03=function(c,p,v)
	attack_bonus(c,p,v,true,false,function() return Duel.GetFieldGroupCount(p,LOCATION_MZONE,0)>=2 end)
end
--Mokuba
RULES.S04=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_DEFENSE,v,true,false,function(e,tc) return tc:IsRace(RACE_DRAGON) and tc:IsDefensePos() end)
end
--Haga
RULES.S05=function(c,p,v)
	on_summon(c,p,1-p,nil,function(g) for tc in g:Iter() do atk_on(c,tc,-v) end end)
end
--Kajiki
RULES.S06=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_ATTACK,-v,true,true,function(e,tc) return not tc:IsAttribute(ATTRIBUTE_WATER) end)
end
--Kotsuzuka
RULES.S07=function(c,p,v)
	on(c,p,EVENT_SPSUMMON_SUCCESS,function(e,tp,eg)
		if eg:IsExists(function(tc) return tc:IsSummonPlayer(p) and tc:IsSummonLocation(LOCATION_GRAVE) end,1,nil) then
			damage(1-p,v)
		end
	end)
end
--PaniK
RULES.S08=function(c,p,v)
	on(c,p,EVENT_BATTLE_START,function()
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		if a and d and a:IsControler(1-p) and d:IsControler(p) and d:IsFacedown() then
			atk_on(c,a,-v,PHASE_DAMAGE)
		end
	end)
end
--Mai
RULES.S09=function(c,p,v)
	on(c,p,EVENT_DESTROYED,function(e,tp,eg)
		local n=eg:FilterCount(function(tc)
			return tc:IsPreviousLocation(LOCATION_SZONE) and tc:GetPreviousControler()==1-p
		end,nil)
		damage(1-p,v*n)
	end)
end
--Keith
RULES.S10=function(c,p,v)
	on(c,p,EVENT_DESTROYED,function() damage(1-p,v) end,
		function(e,tp,eg) return monsters_destroyed(eg,p,RACE_MACHINE)>0 end,1)
end
--Rebecca
RULES.S11=function(c,p,v)
	on_damage(c,p,false,true,function(val,r,re,rp)
		if by_effect(r) and (E.dealer or rp)==p then return percent(val,100+v) end
		return val
	end)
end
--Otogi
RULES.S12=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,1-p,function()
		if Duel.TossDice(p,1)<=2 then damage(1-p,v) end
	end)
end
--Jonouchi
RULES.S13=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		if Duel.TossCoin(p,1)==COIN_HEADS then
			aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false,nil,nil,nil,PHASE_END)
		end
	end)
end
--Espa Roba
RULES.S14=function(c,p,v) on_activation(c,p,v,1-p,TYPE_TRAP,1-p) end
--Bakura
RULES.S15=function(c,p,v)
	on(c,p,EVENT_TO_GRAVE,function(e,tp,eg)
		local n=eg:FilterCount(function(tc) return tc:IsMonster() and tc:GetOwner()==1-p end,nil)
		damage(1-p,v*n)
	end)
end
--Strings
RULES.S16=function(c,p,v)
	on(c,p,EVENT_BATTLED,function()
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		for _,tc in ipairs({a,d}) do
			if tc and tc:IsControler(1-p) and tc:IsFaceup() and tc:IsRelateToBattle()
				and not tc:IsStatus(STATUS_BATTLE_DESTROYED) then
				atk_on(c,tc,-v)
			end
		end
	end)
end
--Rishid
RULES.S17=function(c,p,v) on_activation(c,p,v,p,TYPE_TRAP,1-p) end
--Pandora
RULES.S19=function(c,p,v) on_activation(c,p,v,p,TYPE_SPELL,1-p) end
--Paradox
RULES.S20=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_LEVEL,-v,true,false,function(e,tc) return tc:GetOriginalLevel()>=5 end,nil,LOCATION_HAND)
end
--Kaiba
RULES.S21=function(c,p,v)
	on_summon(c,p,p,function(tc) return tc:IsLevelAbove(5) end,function() damage(1-p,v) end)
end
--Yugi
RULES.S22=function(c,p,v)
	local half=Duel.GetLP(p)//2
	on(c,p,EVENT_ADJUST,function(e)
		if Duel.GetLP(p)>=half or Duel.GetLP(p)<=0 then return end
		e:Reset()
		local n=math.min(v,Duel.GetFieldGroupCount(p,LOCATION_DECK,0))
		if n>0 then show() Duel.Draw(p,n,REASON_EFFECT) end
	end)
end
--Pegasus
RULES.S23=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,1-p,function()
		local g=Duel.GetMatchingGroup(Card.IsFaceup,p,0,LOCATION_MZONE,nil)
		if #g==0 then return end
		local tc=g:RandomSelect(p,1):GetFirst()
		Duel.HintSelection(Group.FromCards(tc))
		atk_on(c,tc,-v,PHASE_END)
	end)
end
--Marik
RULES.S24=function(c,p,v) each_turn(c,p,PHASE_STANDBY,1-p,function() damage(1-p,start_share(1-p,v)) end) end

---------------------------------------------------------------- more of the pool

--Once, as soon as the duel is under way (the rule cards start before LP can move).
local function at_start(c,p,fn)
	on(c,p,EVENT_ADJUST,function(e)
		e:Reset()
		E.quiet=true --nothing is shown for what happens as the duel opens
		fn()
		E.quiet=false
	end)
end
--At the start of every turn (either player's); fn(turn player).
local function every_turn(c,p,fn)
	each_turn(c,p,PHASE_STANDBY,p,function() fn(p) end)
	each_turn(c,p,PHASE_STANDBY,1-p,function() fn(1-p) end)
end
local function monsters(p) return Duel.GetFieldGroupCount(p,LOCATION_MZONE,0) end
local function hand(p) return Duel.GetFieldGroupCount(p,LOCATION_HAND,0) end
local function draw(p,v)
	local n=math.min(v,Duel.GetFieldGroupCount(p,LOCATION_DECK,0))
	if n>0 and Duel.IsPlayerCanDraw(p,n) then show() Duel.Draw(p,n,REASON_EFFECT) end
end
local function mill(p,v)
	local n=math.min(v,Duel.GetFieldGroupCount(p,LOCATION_DECK,0))
	if n>0 then show() Duel.DiscardDeck(p,n,REASON_EFFECT) end
end
--Damage or recovery a rule caused is not passed on again by the reflecting rules.
local function from_rule(re)
	return re~=nil and re:GetHandler():GetOriginalCode()>=1950000000
end
--v(e,tc) for every monster of the given side(s) that passes target.
local function stats(c,p,v,mine,theirs,target,con,def_too)
	aura(c,p,EFFECT_UPDATE_ATTACK,v,mine,theirs,target,con)
	if def_too then aura(c,p,EFFECT_UPDATE_DEFENSE,v,mine,theirs,target,con) end
end
local function level_up_to(v) return function(e,tc) return tc:IsLevelBelow(v) end end
local function level_from(v) return function(e,tc) return tc:IsLevelAbove(v) end end
local function of_attribute(a) return function(e,tc) return tc:IsAttribute(a) end end
local function of_race(r) return function(e,tc) return tc:IsRace(r) end end
--Called whenever player `who` Normal or Flip Summons.
local function on_normal_summon(c,p,who,fn)
	for _,code in ipairs({EVENT_SUMMON_SUCCESS,EVENT_FLIP_SUMMON_SUCCESS}) do
		on(c,p,code,function(e,tp,eg)
			if eg:IsExists(Card.IsSummonPlayer,1,nil,who) then fn() end
		end)
	end
end
local function on_spell(c,p,who,fn)
	on(c,p,EVENT_CHAIN_SOLVED,function(e,tp,eg,ep,ev,re,r,rp)
		if rp==who and activation(re,TYPE_SPELL) then fn() end
	end)
end
--The first `limit` times each turn a card of p that passes target would be destroyed for
--`reason`, it is not.
local function protect(c,p,loc,limit,target,reason)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetCode(EFFECT_INDESTRUCTABLE_COUNT)
	e:SetProperty(EFFECT_FLAG_SET_AVAILABLE)
	e:SetTargetRange(loc,0)
	e:SetTarget(target)
	e:SetCountLimit(limit)
	e:SetValue(function(e,re,r,rp) return (r&reason)~=0 end)
	Duel.RegisterEffect(e,p)
	return e
end

RULES.B14=function(c,p,v) at_start(c,p,function() heal(p,v) end) end
RULES.B15=function(c,p,v) at_start(c,p,function() damage(1-p,v) end) end
--The reflected damage must not start the rule again: it is filtered out by the condition,
--the engine reports a rule that is run from inside itself.
RULES.B16=function(c,p,v)
	on(c,p,EVENT_DAMAGE,function(e,tp,eg,ep,ev) damage(1-p,percent(ev,v)) end,
		function(e,tp,eg,ep,ev,re,r) return ep==p and battle(r) end)
end
RULES.B17=function(c,p,v)
	on(c,p,EVENT_DAMAGE,function(e,tp,eg,ep,ev) damage(1-p,percent(ev,v)) end,
		function(e,tp,eg,ep,ev,re,r) return ep==p and by_effect(r) and not from_rule(re) end)
end
RULES.B18=function(c,p,v) on_spell(c,p,p,function() heal(p,v) end) end
RULES.B19=function(c,p,v) on_normal_summon(c,p,1-p,function() damage(1-p,v) end) end
RULES.B20=function(c,p,v) protect(c,p,LOCATION_MZONE,1,function(e,tc) return tc:IsLevelBelow(v) end,REASON_BATTLE) end
RULES.B21=function(c,p,v)
	aura(c,p,EFFECT_PIERCE,nil,true,false)
	on_damage(c,p,false,true,function(val,r)
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		if battle(r) and a and d and a:IsControler(p) and d:IsDefensePos() then return val+v end
		return val
	end)
end
RULES.B22=function(c,p,v)
	on_damage(c,p,true,false,function(val,r)
		if battle(r) and Duel.GetTurnCount()<=v then return 0 end
		return val
	end)
end
RULES.B23=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		if monsters(p)>0 then return end
		local g=Duel.GetMatchingGroup(function(x) return x:IsMonster() and x:IsLevelBelow(4) and x:IsAbleToHand() end,p,LOCATION_DECK,0,nil)
		if #g==0 then return end
		local sg=g:RandomSelect(p,math.min(v,#g))
		show()
		Duel.SendtoHand(sg,nil,REASON_EFFECT)
		Duel.ConfirmCards(1-p,sg)
	end)
end
RULES.B24=function(c,p,v) each_turn(c,p,PHASE_END,p,function() if hand(p)<=v then draw(p,1) end end) end
RULES.B25=function(c,p,v)
	stats(c,p,function() return v*Duel.GetMatchingGroupCount(Card.IsMonster,p,LOCATION_GRAVE,0,nil) end,true,false)
end
RULES.B26=function(c,p,v) stats(c,p,function() return v*monsters(p) end,true,false) end
RULES.B27=function(c,p,v) stats(c,p,v,true,false,nil,function() return Duel.GetLP(p)<Duel.GetLP(1-p) end) end
RULES.B28=function(c,p,v) stats(c,p,-v,false,true,nil,function() return monsters(p)>monsters(1-p) end) end
RULES.B29=function(c,p,v) each_turn(c,p,PHASE_STANDBY,1-p,function() mill(1-p,v) end) end
RULES.B30=function(c,p,v) on_spell(c,p,1-p,function() damage(1-p,v) end) end
RULES.B31=function(c,p,v)
	protect(c,p,LOCATION_ONFIELD,v,function(e,tc) return tc:IsSpellTrap() end,REASON_EFFECT)
end
RULES.B32=function(c,p,v) stats(c,p,v,true,false,level_up_to(4)) end
RULES.B33=function(c,p,v) stats(c,p,v,true,false,level_from(5)) end
--Narrow buffs (one Attribute or Type): ATK only, DEF only, or both (a smaller value).
local function narrow(target,atk,def)
	return function(c,p,v)
		if atk then aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false,target) end
		if def then aura(c,p,EFFECT_UPDATE_DEFENSE,v,true,false,target) end
	end
end
RULES.B34=narrow(of_attribute(ATTRIBUTE_DARK),true,true)
RULES.B35=narrow(of_attribute(ATTRIBUTE_LIGHT),true,true)
RULES.B36=narrow(of_attribute(ATTRIBUTE_FIRE),true,false)
RULES.B37=narrow(of_attribute(ATTRIBUTE_WATER),false,true)
RULES.B38=narrow(of_attribute(ATTRIBUTE_EARTH),false,true)
RULES.B39=narrow(of_attribute(ATTRIBUTE_WIND),true,false)
RULES.B40=narrow(of_race(RACE_WARRIOR),true,true)
RULES.B41=narrow(of_race(RACE_SPELLCASTER),false,true)
RULES.B42=narrow(of_race(RACE_DRAGON),true,false)
RULES.B43=narrow(of_race(RACE_FIEND),true,false)
RULES.B44=narrow(of_race(RACE_MACHINE),false,true)
RULES.B45=narrow(of_race(RACE_BEAST|RACE_BEASTWARRIOR),true,false)
RULES.B46=narrow(of_race(RACE_ZOMBIE),true,true)
RULES.B65=narrow(of_race(RACE_AQUA|RACE_FISH|RACE_SEASERPENT),true,false)
RULES.B66=narrow(of_race(RACE_INSECT|RACE_PLANT|RACE_REPTILE),true,false)
RULES.B67=narrow(of_race(RACE_FAIRY),true,true)
RULES.B68=narrow(of_race(RACE_WINGEDBEAST|RACE_THUNDER),true,false)
RULES.B69=narrow(of_race(RACE_ROCK|RACE_PYRO|RACE_DINOSAUR),true,false)
RULES.B47=function(c,p,v)
	on(c,p,EVENT_SPSUMMON_SUCCESS,function(e,tp,eg)
		if eg:IsExists(Card.IsSummonPlayer,1,nil,p) then heal(p,v) end
	end)
end
RULES.B48=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function() if Duel.GetTurnCount(p)<=v then draw(p,1) end end)
end

--B49 (a permanent mod at the start of each duel) and B52 (better "add a mod" offers) work
--outside the duel: the page applies them.
RULES.B49=function() end
RULES.B52=function() end
--Golden Might: the page sends the total for the gold held (run.ts ruleCards with gold)
RULES.B53=function(c,p,v) if v>0 then aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false) end end
--Interest, Bounty Hunter, Ransom and Golden Armor are settled by the page before or after the duel
RULES.B54=function() end
RULES.B55=function() end
RULES.B56=function() end
RULES.B57=function() end

---------------------------------------------------------------- defense and Spells/Traps (2026-12-13)

--B58: face-up Defense Position monsters of the owner can attack; the engine then uses their DEF.
RULES.B58=function(c,p,v) aura(c,p,EFFECT_DEFENSE_ATTACK,1,true,false) end
--Before damage calculation: fn(attacker, attack target) for each battle.
local function before_damage(c,p,fn)
	on(c,p,EVENT_PRE_DAMAGE_CALCULATE,function()
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		if a and d then fn(a,d) end
	end)
end
--B59: the opponent's monster that attacks the owner's Defense Position monster loses v ATK for good.
RULES.B59=function(c,p,v)
	before_damage(c,p,function(a,d)
		if a:IsControler(1-p) and a:IsFaceup() and a:IsRelateToBattle() and d:IsControler(p) and d:IsDefensePos() then
			Duel.HintSelection(Group.FromCards(a))
			atk_on(c,a,-v)
		end
	end)
end
--B60: +v DEF in Defense Position; a monster of the owner flipped face-up gains v ATK this turn.
RULES.B60=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_DEFENSE,v,true,false,function(e,tc) return tc:IsDefensePos() end)
	on(c,p,EVENT_FLIP,function(e,tp,eg)
		for tc in aux.Next(eg) do
			if tc:IsControler(p) and tc:IsFaceup() and tc:IsLocation(LOCATION_MZONE) then atk_on(c,tc,v,PHASE_END) end
		end
	end)
end
--Sets up to v random cards of p's Deck that pass filter in p's Spell & Trap Zones.
local function set_from_deck(p,v,filter)
	--GetLocationCount also returns the free zones as flags: keep only the count
	local n=math.min(v,(Duel.GetLocationCount(p,LOCATION_SZONE)))
	if n<=0 then return end
	local g=Duel.GetMatchingGroup(function(tc) return filter(tc) and tc:IsSSetable() end,p,LOCATION_DECK,0,nil)
	if #g==0 then return end
	--the owner picks the zones, as for any Set (no Lua call places a Spell/Trap without asking)
	show()
	Duel.SSet(p,g:RandomSelect(p,math.min(n,#g)),p,false)
	Duel.ShuffleDeck(p)
end
E.set_from_deck=set_from_deck
--B61: v random Traps of the owner's Deck are Set when the duel starts.
RULES.B61=function(c,p,v) at_start(c,p,function() set_from_deck(p,v,Card.IsTrap) end) end
--B62: the first v Spells of the owner that resolve each turn give a random face-up monster of
--the owner 500 ATK/DEF (counted by hand: a count limit does not hold back this kind of effect).
RULES.B62=function(c,p,v)
	local turn,used=-1,0
	on_spell(c,p,p,function()
		if Duel.GetTurnCount()~=turn then turn,used=Duel.GetTurnCount(),0 end
		if used>=v then return end
		local g=Duel.GetMatchingGroup(Card.IsFaceup,p,LOCATION_MZONE,0,nil)
		if #g==0 then return end
		used=used+1
		local tc=g:RandomSelect(p,1):GetFirst()
		Duel.HintSelection(Group.FromCards(tc))
		atk_on(c,tc,500)
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_SINGLE)
		e:SetCode(EFFECT_UPDATE_DEFENSE)
		e:SetValue(500)
		e:SetReset(RESET_EVENT+RESETS_STANDARD)
		tc:RegisterEffect(e)
	end)
end
--B63: each Trap of the owner that resolves burns v% of the opponent's starting LP.
RULES.B63=function(c,p,v)
	on(c,p,EVENT_CHAIN_SOLVED,function(e,tp,eg,ep,ev,re,r,rp)
		if rp==p and activation(re,TYPE_TRAP) then damage(1-p,start_share(1-p,v)) end
	end)
end
--B64: each Spell/Trap of the owner that resolves: the owner's monsters gain v DEF until the end
--of the next turn.
RULES.B64=function(c,p,v)
	on(c,p,EVENT_CHAIN_SOLVED,function(e,tp,eg,ep,ev,re,r,rp)
		if rp~=p or not activation(re,TYPE_SPELL+TYPE_TRAP) then return end
		local a=Effect.CreateEffect(c)
		a:SetType(EFFECT_TYPE_FIELD)
		a:SetCode(EFFECT_UPDATE_DEFENSE)
		a:SetTargetRange(LOCATION_MZONE,0)
		a:SetValue(v)
		a:SetReset(RESET_PHASE+PHASE_END,2)
		Duel.RegisterEffect(a,p)
	end)
end

---------------------------------------------------------------- tribe combo sigils (2026-12-18)
--Only pack combos of the starting draft give these (environments.json "combo"): one mechanic per tribe.

--B70: the owner's Dragons pierce Defense Position monsters, for v more.
RULES.B70=function(c,p,v)
	aura(c,p,EFFECT_PIERCE,nil,true,false,of_race(RACE_DRAGON))
	on_damage(c,p,false,true,function(val,r)
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		if battle(r) and a and d and a:IsControler(p) and a:IsRace(RACE_DRAGON) and d:IsDefensePos() then return val+v end
		return val
	end)
end
--B71: a Warrior of the owner that destroys a monster by battle gains v ATK for good.
RULES.B71=function(c,p,v)
	on(c,p,EVENT_BATTLE_DESTROYING,function(e,tp,eg)
		for tc in aux.Next(eg) do
			if tc:IsControler(p) and tc:IsFaceup() and tc:IsLocation(LOCATION_MZONE) and tc:IsRace(RACE_WARRIOR) then
				atk_on(c,tc,v)
			end
		end
	end)
end
--B72: each Spell of the owner gives their Spellcasters v ATK until the End Phase.
RULES.B72=function(c,p,v)
	on_spell(c,p,p,function()
		aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false,of_race(RACE_SPELLCASTER),nil,nil,PHASE_END)
	end)
end
--B73: each Fiend of the owner destroyed burns v.
RULES.B73=function(c,p,v)
	on(c,p,EVENT_DESTROYED,function(e,tp,eg) damage(1-p,v*monsters_destroyed(eg,p,RACE_FIEND)) end)
end
--B74: at the owner's Standby Phase their face-up Machines gain v ATK for good.
RULES.B74=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		local g=Duel.GetMatchingGroup(function(tc) return tc:IsFaceup() and tc:IsRace(RACE_MACHINE) end,p,LOCATION_MZONE,0,nil)
		for tc in aux.Next(g) do atk_on(c,tc,v) end
	end)
end
--B75: Beasts/Beast-Warriors of the owner gain v ATK per other one the owner controls.
local BEASTS=RACE_BEAST|RACE_BEASTWARRIOR
RULES.B75=function(c,p,v)
	stats(c,p,function(e,tc)
		return v*Duel.GetMatchingGroupCount(function(x) return x:IsFaceup() and x:IsRace(BEASTS) end,p,LOCATION_MZONE,0,tc)
	end,true,false,of_race(BEASTS))
end
--B76: at the owner's Standby Phase, with no monster, a random Level v or lower Zombie comes back from the GY.
RULES.B76=function(c,p,v)
	local holder=nil
	each_turn(c,p,PHASE_STANDBY,p,function()
		if monsters(p)>0 or (Duel.GetLocationCount(p,LOCATION_MZONE))<=0 then return end
		local g=Duel.GetMatchingGroup(function(tc)
			return tc:IsMonster() and tc:IsRace(RACE_ZOMBIE) and tc:IsLevelBelow(v)
				and tc:IsCanBeSpecialSummoned(holder,0,p,false,false)
		end,p,LOCATION_GRAVE,0,nil)
		if #g==0 then return end
		show()
		Duel.SpecialSummon(g:RandomSelect(p,1),0,p,p,false,false,POS_FACEUP_ATTACK)
	end)
	--IsCanBeSpecialSummoned needs an effect: the rule card's own
	holder=Effect.CreateEffect(c)
end
--B77: each attack of the owner's Aqua/Fish/Sea Serpent burns v.
local SEA=RACE_AQUA|RACE_FISH|RACE_SEASERPENT
RULES.B77=function(c,p,v)
	on(c,p,EVENT_ATTACK_ANNOUNCE,function()
		local a=Duel.GetAttacker()
		if a and a:IsControler(p) and a:IsRace(SEA) then damage(1-p,v) end
	end)
end
--B78: after a battle of the owner's Insect/Plant/Reptile, the opposing monster loses v ATK/DEF for good.
local SWARM=RACE_INSECT|RACE_PLANT|RACE_REPTILE
RULES.B78=function(c,p,v)
	on(c,p,EVENT_BATTLED,function()
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		if not (a and d) then return end
		local mine,foe=a,d
		if d:IsControler(p) then mine,foe=d,a end
		if not (mine:IsControler(p) and mine:IsRace(SWARM) and foe:IsControler(1-p)) then return end
		if not (foe:IsRelateToBattle() and foe:IsFaceup() and foe:IsLocation(LOCATION_MZONE)) then return end
		atk_on(c,foe,-v)
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_SINGLE)
		e:SetCode(EFFECT_UPDATE_DEFENSE)
		e:SetValue(-v)
		e:SetReset(RESET_EVENT+RESETS_STANDARD)
		foe:RegisterEffect(e)
	end)
end
--B79: at the owner's Standby Phase they gain v LP per face-up Fairy they control.
RULES.B79=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		heal(p,v*Duel.GetMatchingGroupCount(function(tc) return tc:IsFaceup() and tc:IsRace(RACE_FAIRY) end,p,LOCATION_MZONE,0,nil))
	end)
end
--B80: direct attacks of the owner's Winged Beasts/Thunders deal v more.
local SKY=RACE_WINGEDBEAST|RACE_THUNDER
RULES.B80=function(c,p,v)
	on_damage(c,p,false,true,function(val,r)
		local a=Duel.GetAttacker()
		if battle(r) and a and a:IsControler(p) and a:IsRace(SKY) and Duel.GetAttackTarget()==nil then return val+v end
		return val
	end)
end
--B81: at the opponent's Standby Phase they lose v per face-up Rock/Pyro/Dinosaur of the owner.
local EARTH=RACE_ROCK|RACE_PYRO|RACE_DINOSAUR
RULES.B81=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,1-p,function()
		damage(1-p,v*Duel.GetMatchingGroupCount(function(tc) return tc:IsFaceup() and tc:IsRace(EARTH) end,p,LOCATION_MZONE,0,nil))
	end)
end

---------------------------------------------------------------- own sigils of the packs (2026-12-18)
--B82-B135: three per starting pack (environments.json "combo", data/journey/packs.json "sigils"). Only pack
--combos give them, plus rare finds on a run. Every target is chosen at random (nobody is asked), and every
--reaction is capped so two of them can never keep each other going:
--  * extra burn is added to the number of the damage that is being dealt (EFFECT_CHANGE_DAMAGE), never as
--    one more Damage, so it raises no event of its own (B82);
--  * LP gain may cause damage (B83, B130), damage never causes LP gain;
--  * "N per turn" is counted by hand (a count limit does not hold back continuous effects, see B62).

--Counts `n` uses per turn: q.left() is what is left, q.take(k) uses up to k and returns how many.
local function quota(n)
	local turn,used=-1,0
	local q={}
	local function sync()
		local t=Duel.GetTurnCount()
		if t~=turn then turn,used=t,0 end
	end
	function q.left() sync() return n-used end
	function q.take(want)
		sync()
		local k=math.min(want,n-used)
		if k<=0 then return 0 end
		used=used+k
		return k
	end
	return q
end
--per_turn(limit)() is true while a use is left this turn, and uses it up. Call it only once the effect
--really has something to do, so that a turn's use is not spent for nothing.
local function per_turn(limit)
	local q=quota(limit)
	return function() return q.take(1)>0 end
end
E.quota=quota
E.per_turn=per_turn

--Who a damage is credited to: the owner of the sigil that deals it (damage() sets E.burner), else the
--player of the effect (cards and modifiers); -1 = nobody (rules that hurt their own owner, field rules).
local function burn_source(rp)
	if E.burner~=nil then return E.burner end
	return rp
end
E.burn_source=burn_source

--A random face-up monster of the opponent of p with at most `maxatk` ATK (nil if none). `use` (per_turn) is
--spent only when there is one; with no use left nothing is pointed at.
local function foe_monster(p,maxatk,use)
	local g=Duel.GetMatchingGroup(function(tc) return tc:IsFaceup() and tc:GetAttack()<=maxatk end,p,0,LOCATION_MZONE,nil)
	if #g==0 or not use() then return nil end
	local tc=g:RandomSelect(p,1):GetFirst()
	Duel.HintSelection(Group.FromCards(tc))
	return tc
end
--A random Spell/Trap of the opponent of p, set or face-up.
local function foe_backrow(p)
	local g=Duel.GetMatchingGroup(function(tc) return tc:IsType(TYPE_SPELL+TYPE_TRAP) end,p,0,LOCATION_SZONE+LOCATION_FZONE,nil)
	if #g==0 then return nil end
	local tc=g:RandomSelect(p,1):GetFirst()
	Duel.HintSelection(Group.FromCards(tc))
	return tc
end
local function faceup_count(p,filter)
	return Duel.GetMatchingGroupCount(function(tc) return tc:IsFaceup() and filter(tc) end,p,LOCATION_MZONE,0,nil)
end
--A random card of p in `loc` (its Deck or GY) that passes filter goes to the hand.
local function search(p,loc,filter,n)
	local g=Duel.GetMatchingGroup(function(tc) return filter(tc) and tc:IsAbleToHand() end,p,loc,0,nil)
	if #g==0 then return false end
	local sg=g:RandomSelect(p,math.min(n or 1,#g))
	show()
	Duel.SendtoHand(sg,nil,REASON_EFFECT)
	Duel.ConfirmCards(1-p,sg)
	return true
end
--Did player `who` just summon a face-up monster that passes filter?
local function summoned(eg,who,filter)
	return eg:IsExists(function(tc) return tc:IsSummonPlayer(who) and tc:IsFaceup() and (not filter or filter(tc)) end,1,nil)
end
local function tribute_summoned(tc) return tc:IsSummonType(SUMMON_TYPE_TRIBUTE) end
--The monster of p in the battle that is going on (the attacker or its target), nil if there is none.
local function battler(p)
	local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
	if a and a:IsControler(p) then return a end
	if d and d:IsControler(p) then return d end
	return nil
end
local function indestructible_in_battle(c,tc)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_INDESTRUCTABLE_BATTLE)
	e:SetValue(1)
	e:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_DAMAGE)
	tc:RegisterEffect(e)
end
--When the opponent of p attacks a monster of p that passes `want`: op(attacker,target).
local function on_attacked(c,p,want,op)
	on(c,p,EVENT_ATTACK_ANNOUNCE,function()
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		if a and d then op(a,d) end
	end,function()
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		return a~=nil and d~=nil and a:IsControler(1-p) and d:IsControler(p) and want(d)
	end)
end

---- burn
--B82: effect damage the opponent takes from the owner's cards or sigils is higher by v.
RULES.B82=function(c,p,v)
	on_damage(c,p,false,true,function(val,r,re,rp)
		if val>0 and by_effect(r) and burn_source(rp)==p then return val+v end
		return val
	end)
end
--B83: each time the opponent gains LP, they lose v (3 times a turn at most).
RULES.B83=function(c,p,v)
	local q=quota(3)
	on(c,p,EVENT_RECOVER,function() if q.take(1)>0 then damage(1-p,v) end end,
		function(e,tp,eg,ep,ev) return ep==1-p and ev>0 and q.left()>0 end)
end
--B84: once a turn, when the effect damage the opponent took this turn reaches v: the owner draws 1.
RULES.B84=function(c,p,v)
	local use=per_turn(1)
	local turn,total=-1,0
	on(c,p,EVENT_DAMAGE,function(e,tp,eg,ep,ev)
		if Duel.GetTurnCount()~=turn then turn,total=Duel.GetTurnCount(),0 end
		total=total+ev
		if total>=v and use() then draw(p,1) end
	end,function(e,tp,eg,ep,ev,re,r) return ep==1-p and by_effect(r) end)
end

---- flip
local function flipped_mine(p) return function(e,tp,eg) return eg:IsExists(Card.IsControler,1,nil,p) end end
--B85: once a turn, when a monster of the owner is flipped face-up: destroy a random monster of the opponent with at most v ATK.
RULES.B85=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_FLIP,function()
		local tc=foe_monster(p,v,use)
		if tc then show() Duel.Destroy(tc,REASON_EFFECT) end
	end,flipped_mine(p))
end
--B86: at the end of the owner's turn, up to v of their face-up Flip monsters are Set again.
RULES.B86=function(c,p,v)
	each_turn(c,p,PHASE_END,p,function()
		local g=Duel.GetMatchingGroup(function(tc) return tc:IsFaceup() and tc:IsType(TYPE_FLIP) and tc:IsCanTurnSet() end,p,LOCATION_MZONE,0,nil)
		if #g==0 then return end
		local sg=g:RandomSelect(p,math.min(v,#g))
		show()
		Duel.ChangePosition(sg,POS_FACEDOWN_DEFENSE)
	end)
end
--B87: once a turn, when a monster of the owner is flipped face-up and their hand has at most v cards: draw 1.
RULES.B87=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_FLIP,function() if use() then draw(p,1) end end,
		function(e,tp,eg) return hand(p)<=v and eg:IsExists(Card.IsControler,1,nil,p) end)
end

---- monarch
--B88: when the owner Tribute Summons: destroy a random Spell/Trap of the opponent, who loses v.
RULES.B88=function(c,p,v)
	on(c,p,EVENT_SUMMON_SUCCESS,function()
		local tc=foe_backrow(p)
		if tc then show() Duel.Destroy(tc,REASON_EFFECT) end
		damage(1-p,v)
	end,function(e,tp,eg) return summoned(eg,p,tribute_summoned) end)
end
--B89: once a turn, when the owner Tribute Summons: draw 1, and that monster gains v ATK.
RULES.B89=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_SUMMON_SUCCESS,function(e,tp,eg)
		if not use() then return end
		draw(p,1)
		for tc in aux.Next(eg:Filter(function(x) return x:IsSummonPlayer(p) and tribute_summoned(x) and x:IsFaceup() end,nil)) do
			atk_on(c,tc,v)
		end
	end,function(e,tp,eg) return summoned(eg,p,tribute_summoned) end)
end
--B90: each monster of the owner that is Tributed for a Summon heals them v.
RULES.B90=function(c,p,v)
	local function mine(tc) return tc:GetPreviousControler()==p and (tc:GetReason()&REASON_SUMMON)~=0 end
	on(c,p,EVENT_RELEASE,function(e,tp,eg) heal(p,v*eg:FilterCount(mine,nil)) end,
		function(e,tp,eg) return eg:IsExists(mine,1,nil) end)
end

---- chaos
--B91: while the owner's GY has both a LIGHT and a DARK monster, their monsters gain v ATK.
RULES.B91=function(c,p,v)
	local function has(att) return Duel.IsExistingMatchingCard(function(tc) return tc:IsMonster() and tc:IsAttribute(att) end,p,LOCATION_GRAVE,0,1,nil) end
	stats(c,p,v,true,false,nil,function() return has(ATTRIBUTE_LIGHT) and has(ATTRIBUTE_DARK) end)
end
--B92: each card of the owner that is banished costs the opponent v (3 cards a turn at most).
RULES.B92=function(c,p,v)
	local q=quota(3)
	local function mine(tc) return tc:GetPreviousControler()==p and not tc:IsType(TYPE_TOKEN) end
	on(c,p,EVENT_REMOVE,function(e,tp,eg)
		local k=q.take(eg:FilterCount(mine,nil))
		if k>0 then damage(1-p,v*k) end
	end,function(e,tp,eg) return q.left()>0 and eg:IsExists(mine,1,nil) end)
end
--B93: at the start of the owner's turn, up to v of their banished monsters go back to the GY.
RULES.B93=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		local g=Duel.GetMatchingGroup(function(tc) return tc:IsFaceup() and tc:IsMonster() end,p,LOCATION_REMOVED,0,nil)
		if #g==0 then return end
		show()
		Duel.SendtoGrave(g:RandomSelect(p,math.min(v,#g)),REASON_EFFECT+REASON_RETURN)
	end)
end

---- equip
--B94: monsters of the owner with an Equip Card attack twice per Battle Phase; the 2nd attack deals v% battle damage.
RULES.B94=function(c,p,v)
	aura(c,p,EFFECT_EXTRA_ATTACK,1,true,false,function(e,tc) return tc:GetEquipCount()>0 end)
	on_damage(c,p,false,true,function(val,r)
		local a=Duel.GetAttacker()
		if battle(r) and a and a:IsControler(p) and a:GetEquipCount()>0 and a:GetAttackAnnouncedCount()>=2 then return percent(val,v) end
		return val
	end)
end
--B95: once a turn (v times a duel), an Equip Card of the owner that goes from the field to the GY returns to their hand.
RULES.B95=function(c,p,v)
	local use=per_turn(1)
	local total=0
	local function mine(tc)
		return tc:IsPreviousLocation(LOCATION_SZONE) and tc:GetOwner()==p and (tc:GetPreviousTypeOnField()&TYPE_EQUIP)~=0
			and tc:IsLocation(LOCATION_GRAVE) and tc:IsAbleToHand()
	end
	on(c,p,EVENT_TO_GRAVE,function(e,tp,eg)
		if total>=v or not use() then return end
		local tc=eg:Filter(mine,nil):RandomSelect(p,1):GetFirst()
		total=total+1
		show()
		Duel.SendtoHand(tc,nil,REASON_EFFECT)
		Duel.ConfirmCards(1-p,tc)
	end,function(e,tp,eg) return total<v and eg:IsExists(mine,1,nil) end)
end
--B96: monsters of the owner with an Equip Card gain v DEF, and once a turn one of them is not destroyed.
RULES.B96=function(c,p,v)
	local function armed(e,tc) return tc:GetEquipCount()>0 end
	aura(c,p,EFFECT_UPDATE_DEFENSE,v,true,false,armed)
	protect(c,p,LOCATION_MZONE,1,armed,REASON_BATTLE+REASON_EFFECT)
end

---- zoo
--B97: once a turn, a monster of the owner that destroys a monster by battle attacks again and gains v ATK until the End Phase.
RULES.B97=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_BATTLE_DESTROYING,function(e,tp,eg)
		local a=Duel.GetAttacker()
		if a and a:IsControler(p) and a:IsFaceup() and use() then
			atk_on(c,a,v,PHASE_END)
			Duel.ChainAttack()
		end
	end,function(e,tp,eg)
		local a=Duel.GetAttacker()
		return a~=nil and a:IsControler(p) and eg:IsContains(a) and a:IsRelateToBattle()
	end)
end
--B98: while a monster of the owner with at least v ATK attacks, the opponent cannot activate Traps.
RULES.B98=function(c,p,v)
	local function strong()
		local a=Duel.GetAttacker()
		return a~=nil and a:IsControler(p) and a:GetAttack()>=v
	end
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e:SetCode(EFFECT_CANNOT_ACTIVATE)
	e:SetTargetRange(0,1)
	e:SetCondition(strong)
	e:SetValue(function(e,re) return re:IsHasType(EFFECT_TYPE_ACTIVATE) and re:IsActiveType(TYPE_TRAP) end)
	Duel.RegisterEffect(e,p)
	--shown when such an attack is declared against a foe who has Set Traps
	on(c,p,EVENT_ATTACK_ANNOUNCE,function() show() end,function()
		return strong() and Duel.IsExistingMatchingCard(function(tc) return tc:IsFacedown() and tc:IsType(TYPE_TRAP) end,p,0,LOCATION_SZONE,1,nil)
	end)
end
--B99: a monster of the owner that deals battle damage to the opponent gains v ATK for good.
RULES.B99=function(c,p,v)
	on(c,p,EVENT_BATTLE_DAMAGE,function()
		local tc=battler(p)
		if tc and tc:IsFaceup() then atk_on(c,tc,v) end
	end,function(e,tp,eg,ep,ev) return ep==1-p and ev>0 and battler(p)~=nil end)
end

---- ninja
--B100: once a turn, after a monster of the owner battles: banish the opposing monster if its original ATK is at most v.
RULES.B100=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_BATTLED,function()
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		if not (a and d) then return end
		local foe=a:IsControler(p) and d or a
		if foe:IsControler(1-p) and foe:IsFaceup() and foe:IsLocation(LOCATION_MZONE) and foe:GetBaseAttack()<=v and foe:IsAbleToRemove() and use() then
			show()
			Duel.Remove(foe,POS_FACEUP,REASON_EFFECT)
		end
	end,function()
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		return a~=nil and d~=nil and (a:IsControler(p) or d:IsControler(p))
	end)
end
--B101: each card that is banished, from either side, costs the opponent of the owner v (3 cards a turn at most).
RULES.B101=function(c,p,v)
	local q=quota(3)
	local function real(tc) return not tc:IsType(TYPE_TOKEN) end
	on(c,p,EVENT_REMOVE,function(e,tp,eg)
		local k=q.take(eg:FilterCount(real,nil))
		if k>0 then damage(1-p,v*k) end
	end,function(e,tp,eg) return q.left()>0 and eg:IsExists(real,1,nil) end)
end
--B102: once a turn, at the end of a turn, a monster of the owner of Level v or lower that was banished from the field that turn returns.
RULES.B102=function(c,p,v)
	local use=per_turn(1)
	local holder=Effect.CreateEffect(c)
	local turn,seen=-1,{}
	local function from_field(tc) return tc:IsPreviousLocation(LOCATION_MZONE) and tc:GetPreviousControler()==p and tc:GetOwner()==p end
	on(c,p,EVENT_REMOVE,function(e,tp,eg)
		if Duel.GetTurnCount()~=turn then turn,seen=Duel.GetTurnCount(),{} end
		for tc in aux.Next(eg:Filter(from_field,nil)) do seen[#seen+1]=tc end
	end,function(e,tp,eg) return eg:IsExists(from_field,1,nil) end)
	local function back()
		if turn~=Duel.GetTurnCount() then return end
		local list={}
		for _,tc in ipairs(seen) do
			if tc:IsLocation(LOCATION_REMOVED) and tc:IsFaceup() and tc:IsMonster() and tc:IsLevelBelow(v) and not tc:IsType(TYPE_TOKEN)
				and tc:IsCanBeSpecialSummoned(holder,0,p,false,false) then list[#list+1]=tc end
		end
		if #list==0 or Duel.GetLocationCount(p,LOCATION_MZONE)<=0 or not use() then return end
		show()
		Duel.SpecialSummon(list[math.random(#list)],0,p,p,false,false,POS_FACEUP)
	end
	each_turn(c,p,PHASE_END,p,back)
	each_turn(c,p,PHASE_END,1-p,back)
end

---- skill drain
--B103: each time the opponent activates a monster effect, they lose v.
RULES.B103=function(c,p,v)
	on(c,p,EVENT_CHAINING,function() damage(1-p,v) end,
		function(e,tp,eg,ep,ev,re,r,rp) return rp==1-p and re:IsActiveType(TYPE_MONSTER) end)
end
--B104: monsters of the owner with at least v original ATK are unaffected by the opponent's Trap effects.
RULES.B104=function(c,p,v)
	aura(c,p,EFFECT_IMMUNE_EFFECT,function(e,re) return re:GetOwnerPlayer()==1-p and re:IsActiveType(TYPE_TRAP) end,true,false,
		function(e,tc) return tc:GetBaseAttack()>=v end)
end
--B105: each time the opponent Special Summons, they lose v.
RULES.B105=function(c,p,v)
	on(c,p,EVENT_SPSUMMON_SUCCESS,function() damage(1-p,v) end,function(e,tp,eg) return eg:IsExists(Card.IsSummonPlayer,1,nil,1-p) end)
end

---- pacman
local function set_monster(tc) return tc:IsFacedown() end
--B106: once a turn, when a Set monster of the owner is attacked: it is not destroyed by that battle, and the attacker loses v ATK for good.
RULES.B106=function(c,p,v)
	local use=per_turn(1)
	on_attacked(c,p,set_monster,function(a,d)
		if not use() then return end
		--the engine shows the card for the protection itself
		indestructible_in_battle(c,d)
		if a:IsFaceup() then atk_on(c,a,-v) end
	end)
end
--B107: each time the opponent attacks a Set monster of the owner, they lose v.
RULES.B107=function(c,p,v)
	on_attacked(c,p,set_monster,function() damage(1-p,v) end)
end
--B108: each face-up monster of the owner that is turned face-down costs the opponent v (3 times a turn at most).
RULES.B108=function(c,p,v)
	local q=quota(3)
	local function down(tc) return tc:IsControler(p) and tc:IsPreviousPosition(POS_FACEUP) and tc:IsFacedown() end
	on(c,p,EVENT_CHANGE_POS,function(e,tp,eg)
		local k=q.take(eg:FilterCount(down,nil))
		if k>0 then damage(1-p,v*k) end
	end,function(e,tp,eg) return q.left()>0 and eg:IsExists(down,1,nil) end)
end

---- goat
local function is_token(e,tc) return tc:IsType(TYPE_TOKEN) end
--B109: when the duel starts, v Goat Tokens come to the owner's field in Defense Position.
RULES.B109=function(c,p,v)
	at_start(c,p,function()
		local n=math.min(v,Duel.GetLocationCount(p,LOCATION_MZONE))
		for i=1,n do
			Duel.SpecialSummonStep(Duel.CreateToken(p,73915051+i),0,p,p,false,false,POS_FACEUP_DEFENSE)
		end
		Duel.SpecialSummonComplete()
	end)
end
--B110: Tokens of the owner gain v ATK and DEF.
RULES.B110=function(c,p,v) stats(c,p,v,true,false,is_token,nil,true) end
--B111: when Tokens of the owner leave the field, they gain v LP each; the first time each turn they also draw 1.
RULES.B111=function(c,p,v)
	local use=per_turn(1)
	local function gone(tc) return tc:IsPreviousLocation(LOCATION_MZONE) and tc:GetPreviousControler()==p and (tc:GetPreviousTypeOnField()&TYPE_TOKEN)~=0 end
	on(c,p,EVENT_LEAVE_FIELD,function(e,tp,eg)
		heal(p,v*eg:FilterCount(gone,nil))
		if use() then draw(p,1) end
	end,function(e,tp,eg) return eg:IsExists(gone,1,nil) end)
end

---- tribes
--B112: once a turn, when the owner summons a Level 5+ Dragon: destroy a random monster of the opponent with at most v ATK.
RULES.B112=function(c,p,v)
	local use=per_turn(1)
	for _,code in ipairs(SUMMONS) do
		on(c,p,code,function()
			local tc=foe_monster(p,v,use)
			if tc then show() Duel.Destroy(tc,REASON_EFFECT) end
		end,function(e,tp,eg) return summoned(eg,p,function(tc) return tc:IsRace(RACE_DRAGON) and tc:IsLevelAbove(5) end) end)
	end
end
--B113: once a turn, when a Dragon of the owner is destroyed: they gain v LP and add a random Level 4 or lower Dragon from the Deck to the hand.
RULES.B113=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_DESTROYED,function()
		if not use() then return end
		heal(p,v)
		search(p,LOCATION_DECK,function(tc) return tc:IsMonster() and tc:IsRace(RACE_DRAGON) and tc:IsLevelBelow(4) end)
	end,function(e,tp,eg) return monsters_destroyed(eg,p,RACE_DRAGON)>0 end)
end
--B114: while the owner controls 2 or more face-up Warriors, their Warriors gain v ATK when they attack.
RULES.B114=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false,function(e,tc) return tc==Duel.GetAttacker() and tc:IsRace(RACE_WARRIOR) end,
		function() return in_damage_step() and faceup_count(p,function(tc) return tc:IsRace(RACE_WARRIOR) end)>=2 end)
end
--B115: once a turn, when a Warrior of the owner is destroyed by battle: add a random Warrior of Level v or lower from the Deck to the hand.
RULES.B115=function(c,p,v)
	local use=per_turn(1)
	local function warrior(tc) return tc:IsMonster() and tc:IsRace(RACE_WARRIOR) and tc:IsLevelBelow(v) end
	on(c,p,EVENT_BATTLE_DESTROYED,function()
		if Duel.IsExistingMatchingCard(function(tc) return warrior(tc) and tc:IsAbleToHand() end,p,LOCATION_DECK,0,1,nil) and use() then
			search(p,LOCATION_DECK,warrior)
		end
	end,function(e,tp,eg) return monsters_destroyed(eg,p,RACE_WARRIOR)>0 end)
end
--B116: once a turn, when a Spell of the owner resolves while they control a face-up Spellcaster and hold at most v cards: draw 1.
RULES.B116=function(c,p,v)
	local use=per_turn(1)
	on_spell(c,p,p,function()
		if faceup_count(p,function(tc) return tc:IsRace(RACE_SPELLCASTER) end)>0 and hand(p)<=v and use() then draw(p,1) end
	end)
end
--B117: when the opponent activates a Spell while the owner controls a face-up Spellcaster, they lose v.
RULES.B117=function(c,p,v)
	on_spell(c,p,1-p,function()
		if faceup_count(p,function(tc) return tc:IsRace(RACE_SPELLCASTER) end)>0 then damage(1-p,v) end
	end)
end
--B118: once a turn, when a Fiend of the owner deals battle damage: the opponent discards a random card, or loses v with no hand.
RULES.B118=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_BATTLE_DAMAGE,function()
		if not use() then return end
		local g=Duel.GetFieldGroup(1-p,LOCATION_HAND,0)
		if #g>0 then
			show()
			Duel.SendtoGrave(g:RandomSelect(p,1),REASON_EFFECT+REASON_DISCARD)
		else
			damage(1-p,v)
		end
	end,function(e,tp,eg,ep,ev)
		local tc=battler(p)
		return ep==1-p and ev>0 and tc~=nil and tc:IsFaceup() and tc:IsRace(RACE_FIEND)
	end)
end
--B119: Fiends of the owner gain v ATK for each Fiend in their GY (5 at most).
RULES.B119=function(c,p,v)
	stats(c,p,function()
		return v*math.min(5,Duel.GetMatchingGroupCount(function(tc) return tc:IsMonster() and tc:IsRace(RACE_FIEND) end,p,LOCATION_GRAVE,0,nil))
	end,true,false,of_race(RACE_FIEND))
end
--B120: once a turn, when a Machine of the owner is destroyed: destroy a random monster of the opponent with at most v ATK.
RULES.B120=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_DESTROYED,function()
		local tc=foe_monster(p,v,use)
		if tc then show() Duel.Destroy(tc,REASON_EFFECT) end
	end,function(e,tp,eg) return monsters_destroyed(eg,p,RACE_MACHINE)>0 end)
end
--B121: at the start of the owner's turn, with no Machine on their field: add a random Machine of Level v or lower from the GY to the hand.
RULES.B121=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		if Duel.GetMatchingGroupCount(function(tc) return tc:IsRace(RACE_MACHINE) end,p,LOCATION_MZONE,0,nil)>0 then return end
		search(p,LOCATION_GRAVE,function(tc) return tc:IsMonster() and tc:IsRace(RACE_MACHINE) and tc:IsLevelBelow(v) end)
	end)
end
--B122: Beasts/Beast-Warriors of the owner gain v ATK during the turn they were summoned.
RULES.B122=function(c,p,v)
	stats(c,p,v,true,false,function(e,tc) return tc:IsRace(BEASTS) and tc:GetTurnID()==Duel.GetTurnCount() end)
end
--B123: when a Beast/Beast-Warrior of the owner is destroyed: their other face-up ones gain v ATK for good.
RULES.B123=function(c,p,v)
	local function beast(tc) return tc:IsFaceup() and tc:IsRace(BEASTS) end
	on(c,p,EVENT_DESTROYED,function()
		for tc in aux.Next(Duel.GetMatchingGroup(beast,p,LOCATION_MZONE,0,nil)) do atk_on(c,tc,v) end
	end,function(e,tp,eg)
		return monsters_destroyed(eg,p,BEASTS)>0 and Duel.IsExistingMatchingCard(beast,p,LOCATION_MZONE,0,1,nil)
	end)
end
--B124: once a turn, when a Zombie of the owner destroys a monster of Level v or lower by battle: it comes to the owner's field at the Main Phase 2.
RULES.B124=function(c,p,v)
	local use=per_turn(1)
	local holder=Effect.CreateEffect(c)
	local pending={}
	on(c,p,EVENT_BATTLE_DESTROYING,function()
		local a=Duel.GetAttacker()
		local d=a and a:GetBattleTarget()
		if d and use() then
			show()
			pending[#pending+1]=d
		end
	end,function(e,tp,eg)
		local a=Duel.GetAttacker()
		local d=a and a:GetBattleTarget()
		return a~=nil and d~=nil and eg:IsContains(a) and a:IsControler(p) and a:IsRace(RACE_ZOMBIE) and d:IsControler(1-p) and d:IsLevelBelow(v)
	end)
	on(c,p,EVENT_PHASE_START+PHASE_MAIN2,function()
		local list=pending
		pending={}
		for _,tc in ipairs(list) do
			if tc:IsLocation(LOCATION_GRAVE) and Duel.GetLocationCount(p,LOCATION_MZONE)>0 and tc:IsCanBeSpecialSummoned(holder,0,p,false,false) then
				Duel.SpecialSummon(tc,0,p,p,false,false,POS_FACEUP_ATTACK)
			end
		end
	end,function() return #pending>0 end)
end
--B125: each time a Zombie of the owner is Special Summoned from the GY, the opponent loses v.
RULES.B125=function(c,p,v)
	on(c,p,EVENT_SPSUMMON_SUCCESS,function() damage(1-p,v) end,function(e,tp,eg)
		return eg:IsExists(function(tc) return tc:IsSummonPlayer(p) and tc:IsFaceup() and tc:IsRace(RACE_ZOMBIE) and tc:IsSummonLocation(LOCATION_GRAVE) end,1,nil)
	end)
end
--B126: at the start of the owner's turn, with 2 or more Aqua/Fish/Sea Serpents: a random monster of the opponent with at most v ATK returns to the hand.
RULES.B126=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		if faceup_count(p,function(tc) return tc:IsRace(SEA) end)<2 then return end
		local g=Duel.GetMatchingGroup(function(tc) return tc:IsFaceup() and tc:GetAttack()<=v and tc:IsAbleToHand() end,p,0,LOCATION_MZONE,nil)
		if #g==0 then return end
		local tc=g:RandomSelect(p,1):GetFirst()
		Duel.HintSelection(Group.FromCards(tc))
		show()
		Duel.SendtoHand(tc,nil,REASON_EFFECT)
	end)
end
--B127: monsters of the opponent lose v ATK for each face-up Aqua/Fish/Sea Serpent of the owner.
RULES.B127=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_ATTACK,function() return -v*faceup_count(p,function(tc) return tc:IsRace(SEA) end) end,false,true)
end
--B128: once a turn, when an Insect/Plant/Reptile of the owner is destroyed by battle: Set a Level v or lower one from the Deck.
RULES.B128=function(c,p,v)
	local use=per_turn(1)
	local holder=Effect.CreateEffect(c)
	on(c,p,EVENT_BATTLE_DESTROYED,function()
		if Duel.GetLocationCount(p,LOCATION_MZONE)<=0 then return end
		local g=Duel.GetMatchingGroup(function(tc)
			return tc:IsMonster() and tc:IsRace(SWARM) and tc:IsLevelBelow(v) and tc:IsCanBeSpecialSummoned(holder,0,p,false,false,POS_FACEDOWN_DEFENSE)
		end,p,LOCATION_DECK,0,nil)
		if #g==0 or not use() then return end
		local tc=g:RandomSelect(p,1):GetFirst()
		show()
		if Duel.SpecialSummon(tc,0,p,p,false,false,POS_FACEDOWN_DEFENSE)>0 then Duel.ConfirmCards(1-p,tc) end
	end,function(e,tp,eg) return monsters_destroyed(eg,p,SWARM)>0 end)
end
--B129: at the end of the owner's turn, the opponent loses v for each of their monsters with less ATK than its original ATK.
RULES.B129=function(c,p,v)
	each_turn(c,p,PHASE_END,p,function()
		local n=Duel.GetMatchingGroupCount(function(tc) return tc:IsFaceup() and tc:GetAttack()<tc:GetBaseAttack() end,p,0,LOCATION_MZONE,nil)
		damage(1-p,v*n)
	end)
end
--B130: each time the owner gains LP, the opponent loses v (3 times a turn at most).
RULES.B130=function(c,p,v)
	local q=quota(3)
	on(c,p,EVENT_RECOVER,function() if q.take(1)>0 then damage(1-p,v) end end,
		function(e,tp,eg,ep,ev) return ep==p and ev>0 and q.left()>0 end)
end
--B131: once a turn, a Fairy of the owner is not destroyed, and the owner gains v LP.
RULES.B131=function(c,p,v)
	local shield=protect(c,p,LOCATION_MZONE,1,function(e,tc) return tc:IsRace(RACE_FAIRY) end,REASON_BATTLE+REASON_EFFECT)
	local healed=-1
	--the engine counts the use of the shield, which is how the block is noticed
	on(c,p,EVENT_ADJUST,function()
		healed=Duel.GetTurnCount()
		heal(p,v)
	end,function() return healed~=Duel.GetTurnCount() and shield:GetCountLimit()==0 end)
end
--B132: Winged Beasts/Thunders of the owner can attack directly even when the opponent has monsters; that attack deals v% damage.
RULES.B132=function(c,p,v)
	aura(c,p,EFFECT_DIRECT_ATTACK,nil,true,false,function(e,tc) return tc:IsRace(SKY) end)
	on_damage(c,p,false,true,function(val,r)
		local a=Duel.GetAttacker()
		if battle(r) and a and a:IsControler(p) and a:IsRace(SKY) and Duel.GetAttackTarget()==nil and monsters(1-p)>0 then return percent(val,v) end
		return val
	end)
end
--B133: once a turn, when the owner summons a Winged Beast/Thunder: the opposing monster with the highest ATK loses v ATK for good.
RULES.B133=function(c,p,v)
	local use=per_turn(1)
	for _,code in ipairs(SUMMONS) do
		on(c,p,code,function()
			local g=Duel.GetMatchingGroup(Card.IsFaceup,p,0,LOCATION_MZONE,nil)
			if #g==0 or not use() then return end
			local tc=g:GetMaxGroup(Card.GetAttack):RandomSelect(p,1):GetFirst()
			Duel.HintSelection(Group.FromCards(tc))
			atk_on(c,tc,-v)
		end,function(e,tp,eg) return summoned(eg,p,function(tc) return tc:IsRace(SKY) end) end)
	end
end
--B134: once a turn, when the owner Tribute Summons or flips a Rock/Pyro/Dinosaur: destroy a random Spell/Trap of the opponent, who loses v.
RULES.B134=function(c,p,v)
	local use=per_turn(1)
	local function hit()
		if not use() then return end
		local tc=foe_backrow(p)
		if tc then show() Duel.Destroy(tc,REASON_EFFECT) end
		damage(1-p,v)
	end
	on(c,p,EVENT_SUMMON_SUCCESS,hit,function(e,tp,eg) return summoned(eg,p,function(tc) return tribute_summoned(tc) and tc:IsRace(EARTH) end) end)
	on(c,p,EVENT_FLIP,hit,function(e,tp,eg) return eg:IsExists(function(tc) return tc:IsControler(p) and tc:IsRace(EARTH) end,1,nil) end)
end
--B135: once a turn, when a Defense Position Rock/Pyro/Dinosaur of the owner is attacked: it is not destroyed by that battle, and the opponent loses v.
RULES.B135=function(c,p,v)
	local use=per_turn(1)
	on_attacked(c,p,function(d) return d:IsFaceup() and d:IsDefensePos() and d:IsRace(EARTH) end,function(a,d)
		if not use() then return end
		indestructible_in_battle(c,d)
		damage(1-p,v)
	end)
end

---- families of the starting packs (2026-12-22): 3 / 5 different packs of one family give its sigil
--B136 combat: a monster of the owner that destroys one by battle gains v ATK.
RULES.B136=function(c,p,v)
	on(c,p,EVENT_BATTLE_DESTROYING,function(e,tp,eg)
		for tc in aux.Next(eg) do
			if tc:IsControler(p) and tc:IsFaceup() and tc:IsLocation(LOCATION_MZONE) then atk_on(c,tc,v) end
		end
	end)
end
--B137 flip: a Set monster of the owner that is attacked gains v DEF (until it is Set again or leaves).
RULES.B137=function(c,p,v)
	on_attacked(c,p,Card.IsFacedown,function(a,d)
		show()
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_SINGLE)
		e:SetCode(EFFECT_UPDATE_DEFENSE)
		e:SetValue(v)
		e:SetReset(RESET_EVENT+RESETS_STANDARD)
		d:RegisterEffect(e)
	end)
end
--B138 spells: once a turn, a Spell of the owner heals them v.
RULES.B138=function(c,p,v)
	local use=per_turn(1)
	on_spell(c,p,p,function() if use() then heal(p,v) end end)
end
--B139 tribute: once a turn, v times a duel, one monster Tributed for a Tribute Summon goes back to the hand.
RULES.B139=function(c,p,v)
	local use=per_turn(1)
	local total=0
	local function back(eg)
		local g=Group.CreateGroup()
		for tc in aux.Next(eg) do
			if tc:IsSummonPlayer(p) and tribute_summoned(tc) then
				g:Merge(tc:GetMaterial():Filter(function(m)
					return m:IsLocation(LOCATION_GRAVE) and m:GetOwner()==p and m:IsMonster() and m:IsAbleToHand()
				end,nil))
			end
		end
		return g
	end
	on(c,p,EVENT_SUMMON_SUCCESS,function(e,tp,eg)
		local g=back(eg)
		if #g==0 or total>=v or not use() then return end
		total=total+1
		local sg=g:RandomSelect(p,1)
		show()
		Duel.SendtoHand(sg,nil,REASON_EFFECT)
		Duel.ConfirmCards(1-p,sg)
	end,function(e,tp,eg) return total<v and summoned(eg,p,tribute_summoned) end)
end
--B140 graveyard: once a turn, when a monster of the owner goes to the GY: the opponent loses v.
RULES.B140=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_TO_GRAVE,function() if use() then damage(1-p,v) end end,
		function(e,tp,eg) return eg:IsExists(function(tc) return tc:GetOwner()==p and tc:IsMonster() end,1,nil) end)
end
--B141 burn: as B82, both add up.
RULES.B141=function(c,p,v) RULES.B82(c,p,v) end

--Groups of the data of B50/B51 (run.ts runtimeModData): flat numbers, per group
--[member count, member codes..., mod count, hidden variant codes...]. Returns
--{members={[code]=true}, mods={codes in order}} for each group.
local function mod_groups(data)
	local groups,i={},1
	while data and i<=#data do
		local g={members={},mods={}}
		local n=data[i]
		for k=1,n do g.members[data[i+k]]=true end
		i=i+n+1
		local m=data[i]
		for k=1,m do g.mods[k]=data[i+k] end
		i=i+m+1
		groups[#groups+1]=g
	end
	return groups
end
local function group_of(groups,tc)
	local code=tc:GetOriginalCode()
	for _,g in ipairs(groups) do
		if g.members[code] then return g end
	end
	return nil
end
--Gives the next mod of group g to every card of cards that can take it; tells the owner.
local function hand_out(p,g,cards)
	if #g.mods==0 or #cards==0 then return end
	local holder=table.remove(g.mods,1)
	local any=false
	for _,tc in ipairs(cards) do
		if Journey.Grant(tc,holder) then any=true end
	end
	if any then Duel.Hint(HINT_OPSELECTED,p,aux.Stringid(holder,0)) end
end

--B50: a card of the owner goes to the GY: every other copy of its group the owner still has
--(Deck, Extra Deck, hand, field) gets the group's next mod.
RULES.B50=function(c,p,v,data)
	Duel.LoadScript("journey_mods.lua")
	local groups=mod_groups(data)
	if #groups==0 then return end
	on(c,p,EVENT_TO_GRAVE,function(e,tp,eg)
		for tc in aux.Next(eg) do
			local g=tc:GetOwner()==p and group_of(groups,tc)
			if g then
				local cards={}
				local left=Duel.GetMatchingGroup(function(x)
					return x:GetOwner()==p and g.members[x:GetOriginalCode()]
				end,p,LOCATION_DECK+LOCATION_EXTRA+LOCATION_HAND+LOCATION_ONFIELD,LOCATION_ONFIELD,nil)
				for x in aux.Next(left) do cards[#cards+1]=x end
				hand_out(p,g,cards)
			end
		end
	end)
end

--B51: the first card the owner draws each turn gets the next mod of its group.
RULES.B51=function(c,p,v,data)
	Duel.LoadScript("journey_mods.lua")
	local groups=mod_groups(data)
	if #groups==0 then return end
	--counted by hand: a count limit does not hold back this kind of effect.
	--Starts at turn 0 so the opening hand (drawn before turn 1) gets nothing.
	local last_turn=0
	on(c,p,EVENT_DRAW,function(e,tp,eg)
		last_turn=Duel.GetTurnCount()
		local tc=eg:GetFirst()
		local g=tc and group_of(groups,tc)
		if g then hand_out(p,g,{tc}) end
	end,function(e,tp,eg,ep) return ep==p and Duel.GetTurnCount()~=last_turn end)
end

RULES.F05=function(c,p,v)
	on_damage(c,p,true,true,function(val,r) if battle(r) then return percent(val,100+v) end return val end)
end
RULES.F06=function(c,p,v)
	on_damage(c,p,true,true,function(val,r) if battle(r) then return percent(val,100-v) end return val end)
end
RULES.F07=function(c,p,v) every_turn(c,p,function(who) heal(who,v) end) end
RULES.F08=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_DEFENSE,-v,true,true,function(e,tc) return tc:IsDefensePos() end)
end
RULES.F09=function(c,p,v) every_turn(c,p,function(who) damage(who,start_share(who,v),true) end) end
RULES.F10=function(c,p,v)
	local function hit()
		local g=Duel.GetMatchingGroup(Card.IsFaceup,p,LOCATION_MZONE,LOCATION_MZONE,nil)
		if #g==0 then return end
		local tc=g:RandomSelect(p,1):GetFirst()
		Duel.HintSelection(Group.FromCards(tc))
		atk_on(c,tc,-v)
	end
	each_turn(c,p,PHASE_END,p,hit)
	each_turn(c,p,PHASE_END,1-p,hit)
end
RULES.F11=function(c,p,v) stats(c,p,v,true,true,level_from(5)) end
RULES.F12=function(c,p,v) stats(c,p,v,true,true) end

---------------------------------------------------------------- more harm

RULES.H08=function(c,p,v) at_start(c,p,function() damage(p,v) end) end
RULES.H09=function(c,p,v)
	aura(c,p,EFFECT_CANNOT_ATTACK,nil,true,false,nil,function() return Duel.GetTurnCount()<=v end)
end
RULES.H10=function(c,p,v) on_normal_summon(c,p,p,function() damage(p,v) end) end
RULES.H11=function(c,p,v) aura(c,p,EFFECT_UPDATE_DEFENSE,-v,true,false) end
RULES.H12=function(c,p,v) attack_bonus(c,p,-v,true,false) end
RULES.H13=function(c,p,v) each_turn(c,p,PHASE_END,p,function() mill(p,v) end) end
RULES.H14=function(c,p,v) each_turn(c,p,PHASE_STANDBY,1-p,function() heal(1-p,v) end) end
RULES.H15=function(c,p,v) stats(c,p,-v,true,false,level_from(5)) end
RULES.H16=function(c,p,v)
	on_damage(c,p,true,false,function(val,r) if by_effect(r) then return percent(val,100+v) end return val end)
end
RULES.H17=function(c,p,v) stats(c,p,v,false,true) end
RULES.H18=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function() if monsters(p)==0 then damage(p,v) end end)
end

---------------------------------------------------------------- cores of the special enemies
--C01..C06 (environments.json kind "core"): only the enemies of the special map nodes have
--one, the player never rolls them.

--Card a coin or die is tossed for (variants of modded cards count as their base card).
local function tossed_for(re)
	local h=re and re:GetHandler()
	if not h then return 0 end
	return (h:GetOriginalCodeRule())
end

--C01: the best result of every coin and die tossed for the owner's cards.
--Duel.CallCoin is AnnounceCoin == TossCoin: the call is remembered and the coin follows it.
--Coins tossed without a call (Barrel Dragon, Sand Gambler...) land on heads.
E.called={}
local DICE_BEST={
	[74137509]=6,[126218]=6,		--Graceful Dice, Skull Dice
	[35798491]=6,[61370518]=6,		--Darkbishop Archfiend, Skull Archfiend of Lightning: 1, 3 or 6
	[72192100]=3,[9603356]=3,[73219648]=3,	--Desrook, Shadowknight, Vilepawn Archfiend: 3
	[8581705]=5,[35975813]=5,		--Infernalqueen, Terrorking Archfiend: 2 or 5
	[97642679]=1,					--Dark Master - Zorc: 1-2 destroys the opponent's monsters
	[84397023]=4,					--Level Conversion Lab: anything but 1
}
local NEEDLE_WALL,BLIND_DESTRUCTION,ROULETTE_BARREL,AGIDO,DICE_JAR=38299233,32015116,46303688,16135253,3549275
local function best_die(code,p)
	if DICE_BEST[code] then return DICE_BEST[code] end
	if code==NEEDLE_WALL then
		--destroys the opponent's monster in Main Monster Zone (result - 1)
		local best,atk=1,-1
		for d=1,5 do
			local tc=Duel.GetFieldCard(1-p,LOCATION_MZONE,d-1)
			if tc and tc:GetAttack()>atk then best,atk=d,tc:GetAttack() end
		end
		return best
	end
	if code==BLIND_DESTRUCTION or code==ROULETTE_BARREL then
		--monsters of that Level are destroyed: most of the opponent's, fewest of the owner's
		local best,score=6,-math.huge
		local g=Duel.GetMatchingGroup(Card.IsFaceup,p,LOCATION_MZONE,LOCATION_MZONE,nil)
		for d=1,6 do
			local s=0
			for tc in aux.Next(g) do
				if tc:IsLevel(d) then s=s+(tc:IsControler(p) and -1 or 1)*(1000+tc:GetAttack()) end
			end
			if s>score then best,score=d,s end
		end
		return best
	end
	if code==AGIDO then
		--Special Summons a Fairy of that Level from the GY: the strongest one
		local best,atk=6,-1
		local g=Duel.GetMatchingGroup(function(tc) return tc:IsRace(RACE_FAIRY) and tc:IsLevelBelow(6) end,p,LOCATION_GRAVE,0,nil)
		for tc in aux.Next(g) do
			if tc:GetAttack()>atk then best,atk=tc:GetLevel(),tc:GetAttack() end
		end
		return best
	end
	return 6
end
RULES.C01=function(c,p,v)
	if not E.coin_calls then
		E.coin_calls=true
		local announce=Duel.AnnounceCoin
		Duel.AnnounceCoin=function(who,...)
			local r=announce(who,...)
			E.called[who]=r
			return r
		end
	end
	on(c,p,EVENT_TOSS_COIN_NEGATE,function(e,tp,eg,ep,ev,re,r,rp)
		local call=E.called[p]
		E.called[p]=nil
		local res={Duel.GetCoinResult()}
		for i=1,#res do res[i]=call~=nil and call or COIN_HEADS end
		Duel.SetCoinResult(table.unpack(res))
	end,function(e,tp,eg,ep,ev,re,r,rp) return ep==p and rp==p end)
	on(c,p,EVENT_TOSS_DICE_NEGATE,function(e,tp,eg,ep,ev,re,r,rp)
		local code=tossed_for(re)
		local res={Duel.GetDiceResult()}
		if code==DICE_JAR then
			--both players roll (the first dice are ep's): the owner's die 6, the other 1
			local first=ev&0xffff
			for i=1,#res do res[i]=((i<=first)==(ep==p)) and 6 or 1 end
		else
			local d=best_die(code,p)
			for i=1,#res do res[i]=d end
		end
		Duel.SetDiceResult(table.unpack(res))
	end,function(e,tp,eg,ep,ev,re,r,rp) return rp==p or tossed_for(re)==DICE_JAR end)
end

--C02: every v-th Draw Phase of the owner, the deepest piece of Exodia in the owner's Deck moves
--to the top (every other card goes down one place), so that is the card drawn. The owner cannot
--Summon or Set the pieces (the bot would).
local EXODIA={33396948,7902349,70903634,44519536,8124921}
local function exodia_piece(tc) return tc:IsCode(table.unpack(EXODIA)) end
RULES.C02=function(c,p,v)
	for _,code in ipairs({EFFECT_CANNOT_SUMMON,EFFECT_CANNOT_MSET}) do
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_FIELD)
		e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
		e:SetCode(code)
		e:SetTargetRange(1,0)
		e:SetTarget(function(e,tc) return exodia_piece(tc) end)
		Duel.RegisterEffect(e,p)
	end
	local draws=0
	on(c,p,EVENT_PREDRAW,function()
		draws=draws+1
		if draws%v~=0 then return end
		--Deck sequence 0 is the bottom card
		local deepest=nil
		for tc in aux.Next(Duel.GetMatchingGroup(exodia_piece,p,LOCATION_DECK,0,nil)) do
			if not deepest or tc:GetSequence()<deepest:GetSequence() then deepest=tc end
		end
		if deepest then Duel.MoveSequence(deepest,SEQ_DECKTOP) end
	end,function() return Duel.GetTurnPlayer()==p end)
end

--C03: Level 5..v monsters in the owner's hand are Level 4, so they need no Tribute (and the
--bot, which counts Tributes by Level, Normal Summons them). On the field they are back to
--their own Level.
RULES.C03=function(c,p,v)
	aura(c,p,EFFECT_CHANGE_LEVEL,4,true,false,function(e,tc)
		local lv=tc:GetOriginalLevel()
		return tc:IsMonster() and lv>=5 and lv<=v
	end,nil,LOCATION_HAND)
end

--C04: the owner's Traps can be activated the turn they are Set; each Trap activated draws v.
RULES.C04=function(c,p,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetCode(EFFECT_TRAP_ACT_IN_SET_TURN)
	e:SetProperty(EFFECT_FLAG_SET_AVAILABLE)
	e:SetTargetRange(LOCATION_SZONE,0)
	e:SetTarget(function(e,tc) return tc:IsTrap() end)
	Duel.RegisterEffect(e,p)
	on(c,p,EVENT_CHAIN_SOLVED,function(e,tp,eg,ep,ev,re,r,rp)
		if rp==p and activation(re,TYPE_TRAP) then draw(p,v) end
	end)
end

--C05: the owner draws v cards in each Draw Phase.
RULES.C05=function(c,p,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e:SetCode(EFFECT_DRAW_COUNT)
	e:SetTargetRange(1,0)
	e:SetValue(v)
	Duel.RegisterEffect(e,p)
end

--C06: the first v times each turn a monster of the owner is destroyed, it goes back to the
--owner's hand (the strongest one when several go at once).
RULES.C06=function(c,p,v)
	local function comes_back(tc)
		return tc:IsMonster() and tc:IsReason(REASON_DESTROY) and tc:IsPreviousLocation(LOCATION_MZONE)
			and tc:GetPreviousControler()==p and tc:GetOwner()==p and tc:IsLocation(LOCATION_GRAVE) and tc:IsAbleToHand()
	end
	on(c,p,EVENT_TO_GRAVE,function(e,tp,eg)
		local best,atk=nil,-1
		for tc in aux.Next(eg:Filter(comes_back,nil)) do
			if tc:GetBaseAttack()>atk then best,atk=tc,tc:GetBaseAttack() end
		end
		if best then
			show()
			Duel.SendtoHand(best,nil,REASON_EFFECT)
			Duel.ConfirmCards(1-p,best)
		end
	end,function(e,tp,eg) return eg:IsExists(comes_back,1,nil) end,v)
end

---------------------------------------------------------------- system rules (not sigils: never listed or shown)

--FUSIONPOOL: the owner's Extra Deck always holds at least one copy of every Fusion Monster in data (codes), so
--a Fusion can be summoned again and again (Polymerization or Metamorphosis still decide whether it can).
--Rule cards are created before the decks, so the pool fills at the first Adjust and again whenever the Extra
--Deck size changes (a Fusion left it).
RULES.FUSIONPOOL=function(c,p,v,data)
	if not data or #data==0 then return end
	local size=-1
	on(c,p,EVENT_ADJUST,function()
		local have={}
		for tc in aux.Next(Duel.GetFieldGroup(p,LOCATION_EXTRA,0)) do have[tc:GetOriginalCode()]=true end
		for _,code in ipairs(data) do
			if not have[code] then
				Duel.SendtoDeck(Duel.CreateToken(p,code),p,SEQ_DECKSHUFFLE,REASON_RULE)
			end
		end
		size=Duel.GetFieldGroupCount(p,LOCATION_EXTRA,0)
	end,function() return Duel.GetFieldGroupCount(p,LOCATION_EXTRA,0)~=size end)
end

---------------------------------------------------------------- rule card

--Sets up the script table s of a rule card. The owner is only known once the duel starts.
--data: extra numbers some rules need (B50/B51), or nil.
function E.Rule(s,buff,v,data)
	s.initial_effect=function(c)
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
		e:SetCode(EVENT_STARTUP)
		e:SetOperation(function(e)
			e:Reset()
			local rule=RULES[SAME[buff] or buff]
			if rule then rule(c,c:GetOwner(),v,data) else Debug.Message("Journey: unknown environment "..buff) end
		end)
		Duel.RegisterEffect(e,0)
	end
end
