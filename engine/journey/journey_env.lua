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

--Buffs whose rule is shared with another id.
local SAME={S18="B03"}

local function damage(p,v)
	if v>0 then Duel.Damage(p,v,REASON_EFFECT) end
end
local function heal(p,v)
	if v>0 then Duel.Recover(p,v,REASON_EFFECT) end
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
	e:SetOperation(op)
	Duel.RegisterEffect(e,p)
	return e
end

--Once per turn at the Standby/End Phase of player `turn`. All such rules of a phase run from
--one shared effect: with one effect per rule the duel would ask the turn player to order them
--every turn. E.dealer tells who owns the rule that is resolving.
E.PHASE={}
local function each_turn(c,p,phase,turn,op)
	local list=E.PHASE[phase]
	if not list then
		list={}
		E.PHASE[phase]=list
		on(c,p,EVENT_PHASE+phase,function()
			for _,rule in ipairs(list) do
				if rule.turn==Duel.GetTurnPlayer() then
					E.dealer=rule.owner
					rule.op()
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
	list[#list+1]={owner=p,turn=turn,op=op}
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
	e:SetValue(function(e,re,val,r,rp,rc) return fn(val,r,re,rp) end)
	Duel.RegisterEffect(e,p)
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
RULES.B02=function(c,p,v) each_turn(c,p,PHASE_END,p,function() damage(1-p,v) end) end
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
	on(c,p,EVENT_DAMAGE,function(e,tp,eg,ep,ev,re,r)
		if ep==1-p and battle(r) then heal(p,percent(ev,v)) end
	end)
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
			if eg:IsExists(Card.IsSummonPlayer,1,nil,who) then damage(who,v) end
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
		if ep==p then Duel.SetLP(p,math.max(1,Duel.GetLP(p)-percent(ev,v))) end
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
		if n>0 then Duel.Draw(p,n,REASON_EFFECT) end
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
RULES.S24=function(c,p,v) each_turn(c,p,PHASE_STANDBY,1-p,function() damage(1-p,v) end) end

---------------------------------------------------------------- rule card

--Sets up the script table s of a rule card. The owner is only known once the duel starts.
function E.Rule(s,buff,v)
	s.initial_effect=function(c)
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
		e:SetCode(EVENT_STARTUP)
		e:SetOperation(function(e)
			e:Reset()
			local rule=RULES[SAME[buff] or buff]
			if rule then rule(c,c:GetOwner(),v) else Debug.Message("Journey: unknown environment "..buff) end
		end)
		Duel.RegisterEffect(e,0)
	end
end
