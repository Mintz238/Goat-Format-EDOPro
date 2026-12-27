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
--Damage in %: of the starting LP; in the endless chapters of the LP still left (MAXLP), so no pile of sigils ends a duel in one blow.
function JOURNEY_BURN_SHARE(p,pct)
	if not JOURNEY_LP_LEFT then return start_share(p,pct) end
	return math.max(1,math.floor(Duel.GetLP(p)*pct/100))
end
local burn_share=JOURNEY_BURN_SHARE
--Max LP (heals of the player are shares of it) and who the human player is: set by the MAXLP rule below.
JOURNEY_MAX_LP=JOURNEY_MAX_LP or {[0]=JOURNEY_START_LP[0],[1]=JOURNEY_START_LP[1]}
JOURNEY_HUMAN=JOURNEY_HUMAN or 0
--How many times the sigils and modifiers of each player have been shown (B152).
JOURNEY_ACTS=JOURNEY_ACTS or {[0]=0,[1]=0}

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
	JOURNEY_ACTS[cur.p]=JOURNEY_ACTS[cur.p]+1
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

--The duel is over the moment LP reach 0. The core only looks a little later, so a sigil that acts in between must neither bring
--that player back nor take the winner along (LP gained in the same phase, damage thrown back).
local function dead(p) return Duel.GetLP(p)<=0 and not Duel.IsPlayerAffectedByEffect(p,EFFECT_CANNOT_LOSE_LP) end
local function over() return dead(0) or dead(1) end
--LP, ATK and damage are 32 bit numbers in the core: more would turn into LP gained.
local MOST=2000000000
--`anon`: the damage is credited to nobody (rules that hit both sides), otherwise to the owner of the acting sigil
--unless it hurts its own owner. E.burner: see burn_source.
local function damage(p,v,anon)
	if v<=0 or over() then return end
	v=math.min(v,MOST)
	show()
	local prev,cur=E.burner,E.cur
	E.burner=(not anon and cur and cur.p~=p) and cur.p or -1
	Duel.Damage(p,v,REASON_EFFECT)
	E.burner=prev
end
--B148: this player cannot gain LP (what a card still gives is taken back, and is no gain for the other sigils).
local no_heal={}
local function gains(p,v) return v>0 and not no_heal[p] end
local function heal(p,v)
	if gains(p,v) and Duel.GetLP(p)>0 and not over() then show() Duel.Recover(p,math.min(v,MOST),REASON_EFFECT) end
end
local function heal_share(p,pct) heal(p,math.floor(JOURNEY_MAX_LP[p]*pct/100)) end
--A price in % of max LP: never the last LP, and no damage (nothing answers to it).
local function lose_share(p,pct)
	local lp=Duel.GetLP(p)
	local left=math.max(math.min(lp,1),lp-math.floor(JOURNEY_MAX_LP[p]*pct/100))
	if left<lp then show() Duel.SetLP(p,left) end
end
local function percent(v,pct)
	return math.floor(v*pct/100)
end

--The engine files an effect's count limit and reset only while registering it, so both
--have to be set before Duel.RegisterEffect.

--Continuous duel effect owned by player p, at most `limit` times per turn if given.
--While its operation is still running (it summoned, and something answered) it cannot start again:
--the core stops a duel effect that calls itself with an error.
--EVENT_ADJUST: the core lists all effects that may run, then runs them. When one of them changes the LP the event comes again
--in the middle, the others run there, and once more when the list goes on: so they have to look again before they act.
local function on(c,p,code,op,con,limit)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e:SetCode(code)
	local busy=-1
	e:SetCondition(function(...) return busy~=Duel.GetTurnCount() and (not con or con(...)) end)
	if limit then e:SetCountLimit(limit) end
	e:SetOperation(function(...)
		if code==EVENT_ADJUST and con and not con(...) then return end
		busy=Duel.GetTurnCount()
		acting(c,p,op,...)
		busy=-1
	end)
	Duel.RegisterEffect(e,p)
	return e
end
--Once per duel, as soon as con holds. Several of them may wait for the same moment: when the first one gains LP the others
--still happen (due). Returns a function that tells whether it is over.
local function once(c,p,op,con)
	local due,used=false,false
	on(c,p,EVENT_ADJUST,function()
		used=true
		show()
		op()
	end,function()
		due=not used and (due or con())
		return due
	end)
	return function() return used end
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
		local nv=math.min(fn(val,r,re,rp),MOST)
		if nv~=val then
			--damage that is gone raises no event: shown at once
			if nv>0 then noted={turn=Duel.GetTurnCount(),phase=Duel.GetCurrentPhase()} else acting(c,p,show) end
		end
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
--The effect of a sigil: its rule card is a Spell for the engine, but not one for the players.
local function from_rule(re)
	return re~=nil and re:GetHandler():GetOriginalCode()>=1950000000
end

--ATK change on tc; it stays while tc stays face-up (until the end of `reset_phase` if given).
local function atk_on(c,tc,v,reset_phase)
	v=math.min(v,MOST-tc:GetAttack())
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
		local function new(tc)
			return tc:IsSummonPlayer(who) and tc:IsFaceup() and tc:IsLocation(LOCATION_MZONE) and (not filter or filter(tc))
		end
		on(c,p,code,function(e,tp,eg)
			local g=eg:Filter(new,nil)
			if #g>0 then op(g) end
		end,function(e,tp,eg) return eg:IsExists(new,1,nil) end)
	end
end

---------------------------------------------------------------- shared pool

RULES.B01=function(c,p,v) each_turn(c,p,PHASE_STANDBY,p,function() heal_share(p,v) end) end
RULES.B02=function(c,p,v) each_turn(c,p,PHASE_END,p,function() damage(1-p,burn_share(1-p,v)) end) end
RULES.B03=function(c,p,v)
	on_damage(c,p,true,false,function(val,r) if battle(r) then return percent(val,100-v) end return val end)
end
RULES.B04=function(c,p,v)
	on_damage(c,p,true,false,function(val,r,re)
		if by_effect(r) and re and re:IsActiveType(TYPE_SPELL) and not from_rule(re) then return percent(val,100-v) end
		return val
	end)
end
RULES.B05=function(c,p,v) aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false) end
RULES.B06=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_DEFENSE,v,true,false,function(e,tc) return tc:IsDefensePos() end)
end
RULES.B07=function(c,p,v) attack_bonus(c,p,v,true,false) end
RULES.B08=function(c,p,v)
	on(c,p,EVENT_BATTLE_DESTROYED,function(e,tp,eg) heal_share(p,v*eg:FilterCount(destroyed_by,nil,p)) end)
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
	local function con() return Duel.GetTurnPlayer()==p and Duel.GetTurnCount(p)<=v end
	Duel.LoadScript("journey_mods.lua")
	Journey.MoreSummons(c,p,function() return con() and 1 or 0 end)
	--shown when the second one of a turn is made
	local turn,n=-1,0
	for _,code in ipairs({EVENT_SUMMON_SUCCESS,EVENT_MSET}) do
		on(c,p,code,function(e,tp,eg,ep,ev,re,r,rp)
			if rp~=p then return end
			if turn~=Duel.GetTurnCount() then turn,n=Duel.GetTurnCount(),0 end
			n=n+1
			if n==2 and con() then show() end
		end)
	end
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
		show()
		if Duel.TossDice(p,1)<=2 then damage(1-p,v) end
	end)
end
--Jonouchi
RULES.S13=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		show()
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
	once(c,p,function()
		local n=math.min(v,Duel.GetFieldGroupCount(p,LOCATION_DECK,0))
		if n>0 then Duel.Draw(p,n,REASON_EFFECT) end
	end,function() return Duel.GetLP(p)<half and Duel.GetLP(p)>0 end)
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
RULES.S24=function(c,p,v) each_turn(c,p,PHASE_STANDBY,1-p,function() damage(1-p,burn_share(1-p,v)) end) end

---------------------------------------------------------------- more of the pool

--Once, as soon as the duel is under way (the rule cards start before LP can move).
--e:Reset() alone is not enough: when an earlier one asks the player something (B61 Sets a Trap), the core runs the others
--in the middle and then once more from its own list. So each one remembers that it has begun.
local function at_start(c,p,fn)
	local begun=false
	on(c,p,EVENT_ADJUST,function(e)
		begun=true
		e:Reset()
		local quiet=E.quiet
		E.quiet=true --nothing is shown for what happens as the duel opens
		fn()
		E.quiet=quiet
	end,function() return not begun end)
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
--`reason`, it is not. For each card the core asks the targets of all such effects, then their values, and spends every one that
--says yes: JOURNEY_SPARED (shared with the modifiers) lets only the first of them answer, so that two hold twice and not both at once.
local function protect(c,p,loc,limit,target,reason)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetCode(EFFECT_INDESTRUCTABLE_COUNT)
	e:SetProperty(EFFECT_FLAG_SET_AVAILABLE)
	e:SetTargetRange(loc,0)
	e:SetTarget(function(...) JOURNEY_SPARED=false return target(...) end)
	e:SetCountLimit(limit)
	e:SetValue(function(e,re,r,rp)
		if JOURNEY_SPARED or (r&reason)==0 then return false end
		JOURNEY_SPARED=true
		return true
	end)
	Duel.RegisterEffect(e,p)
	return e
end

RULES.B14=function(c,p,v) at_start(c,p,function() heal_share(p,v) end) end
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
RULES.B18=function(c,p,v) on_spell(c,p,p,function() heal_share(p,v) end) end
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
--B29, H13: in the endless chapters, where duels are long, the last cards stay: no enemy is beaten by its Deck alone.
local function erode(p,v,stay) mill(p,JOURNEY_LP_LEFT and math.min(v,Duel.GetFieldGroupCount(p,LOCATION_DECK,0)-stay) or v) end
RULES.B29=function(c,p,v) each_turn(c,p,PHASE_STANDBY,1-p,function() erode(1-p,v,20) end) end
RULES.B30=function(c,p,v) on_spell(c,p,1-p,function() damage(1-p,v) end) end
RULES.B31=function(c,p,v)
	protect(c,p,LOCATION_ONFIELD,v,function(e,tc) return tc:IsSpellTrap() end,REASON_EFFECT)
end
RULES.B32=function(c,p,v) stats(c,p,v,true,false,level_up_to(4)) end
RULES.B33=function(c,p,v) stats(c,p,v,true,false,level_from(5)) end
RULES.B47=function(c,p,v)
	on(c,p,EVENT_SPSUMMON_SUCCESS,function(e,tp,eg)
		if eg:IsExists(Card.IsSummonPlayer,1,nil,p) then heal_share(p,v) end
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
--the owner `more` ATK/DEF (counted by hand: a count limit does not hold back this kind of effect).
RULES.B62=function(c,p,v,_,more)
	local turn,used=-1,0
	on_spell(c,p,p,function()
		if Duel.GetTurnCount()~=turn then turn,used=Duel.GetTurnCount(),0 end
		if used>=v then return end
		local g=Duel.GetMatchingGroup(Card.IsFaceup,p,LOCATION_MZONE,0,nil)
		if #g==0 then return end
		used=used+1
		local tc=g:RandomSelect(p,1):GetFirst()
		Duel.HintSelection(Group.FromCards(tc))
		atk_on(c,tc,more or 500)
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_SINGLE)
		e:SetCode(EFFECT_UPDATE_DEFENSE)
		e:SetValue(more or 500)
		e:SetReset(RESET_EVENT+RESETS_STANDARD)
		tc:RegisterEffect(e)
	end)
end
--B63: each Trap of the owner that resolves burns v% of the opponent's starting LP.
RULES.B63=function(c,p,v)
	on(c,p,EVENT_CHAIN_SOLVED,function(e,tp,eg,ep,ev,re,r,rp)
		if rp==p and activation(re,TYPE_TRAP) then damage(1-p,burn_share(1-p,v)) end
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
		heal_share(p,v*Duel.GetMatchingGroupCount(function(tc) return tc:IsFaceup() and tc:IsRace(RACE_FAIRY) end,p,LOCATION_MZONE,0,nil))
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

--A random face-up monster of the opponent of p with at most `maxatk` ATK (nil if none; 9999: whatever its ATK, as the text of
--that tier says). `use` (per_turn) is spent only when there is one; with no use left nothing is pointed at.
local ANY_ATK=9999
local function foe_monster(p,maxatk,use)
	local g=Duel.GetMatchingGroup(function(tc) return tc:IsFaceup() and (maxatk==ANY_ATK or tc:GetAttack()<=maxatk) end,p,0,LOCATION_MZONE,nil)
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
--B90: each monster of the owner that is Tributed (for a Summon, a cost, a Ritual) heals them v.
RULES.B90=function(c,p,v)
	local function mine(tc) return tc:GetPreviousControler()==p end
	on(c,p,EVENT_RELEASE,function(e,tp,eg) heal_share(p,v*eg:FilterCount(mine,nil)) end,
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
		if foe:IsControler(1-p) and foe:IsFaceup() and foe:IsLocation(LOCATION_MZONE) and (v==ANY_ATK or foe:GetBaseAttack()<=v) and foe:IsAbleToRemove() and use() then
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
		local g=Group.CreateGroup()
		for _,tc in ipairs(seen) do
			if tc:IsLocation(LOCATION_REMOVED) and tc:IsFaceup() and tc:IsMonster() and tc:IsLevelBelow(v) and not tc:IsType(TYPE_TOKEN)
				and tc:IsCanBeSpecialSummoned(holder,0,p,false,false) then g:AddCard(tc) end
		end
		if #g==0 or Duel.GetLocationCount(p,LOCATION_MZONE)<=0 or not use() then return end
		show()
		Duel.SpecialSummon(g:RandomSelect(p,1),0,p,p,false,false,POS_FACEUP)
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
--v Goat Tokens come to p's field in Defense Position. held: like those of Scapegoat, no Tributes for a Tribute Summon.
function E.goats(p,v,held)
	local n=math.min(v,Duel.GetLocationCount(p,LOCATION_MZONE))
	for i=1,n do
		local tc=Duel.CreateToken(p,73915051+i)
		if Duel.SpecialSummonStep(tc,0,p,p,false,false,POS_FACEUP_DEFENSE) and held then
			local e=Effect.CreateEffect(tc)
			e:SetType(EFFECT_TYPE_SINGLE)
			e:SetProperty(EFFECT_FLAG_CANNOT_DISABLE)
			e:SetCode(EFFECT_UNRELEASABLE_SUM)
			e:SetValue(1)
			e:SetReset(RESET_EVENT+RESETS_STANDARD)
			tc:RegisterEffect(e)
		end
	end
	Duel.SpecialSummonComplete()
end
--B109: when the duel starts, v Goat Tokens come to the owner's field.
RULES.B109=function(c,p,v) at_start(c,p,function() E.goats(p,v) end) end
--B110: Tokens of the owner gain v ATK and DEF.
RULES.B110=function(c,p,v) stats(c,p,v,true,false,is_token,nil,true) end
--B111: when Tokens of the owner leave the field, they gain v LP each; the first time each turn they also draw 1.
RULES.B111=function(c,p,v)
	local use=per_turn(1)
	local function gone(tc) return tc:IsPreviousLocation(LOCATION_MZONE) and tc:GetPreviousControler()==p and (tc:GetPreviousTypeOnField()&TYPE_TOKEN)~=0 end
	on(c,p,EVENT_LEAVE_FIELD,function(e,tp,eg)
		heal_share(p,v*eg:FilterCount(gone,nil))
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
		heal_share(p,v)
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
	--at the activation: the Spell may take the Spellcaster along
	on(c,p,EVENT_CHAINING,function() damage(1-p,v) end,function(e,tp,eg,ep,ev,re,r,rp)
		return rp==1-p and activation(re,TYPE_SPELL) and faceup_count(p,function(tc) return tc:IsRace(RACE_SPELLCASTER) end)>0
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
	stats(c,p,v,true,false,function(e,tc)
		return tc:IsRace(BEASTS) and (tc:IsStatus(STATUS_SUMMON_TURN) or tc:IsStatus(STATUS_FLIP_SUMMON_TURN) or tc:IsStatus(STATUS_SPSUMMON_TURN))
	end)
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
--B124: once a turn, when a Zombie of the owner destroys a monster of Level v or lower by battle: it comes to the owner's field after the Battle Phase.
RULES.B124=function(c,p,v)
	local use=per_turn(1)
	local holder=Effect.CreateEffect(c)
	local pending={}
	--what a Zombie of the owner (the attacker or its target) just destroyed
	local function prey(eg)
		local z=battler(p)
		local d=z and eg:IsContains(z) and z:IsRace(RACE_ZOMBIE) and z:GetBattleTarget()
		return d and d:GetPreviousControler()==1-p and d:IsLevelBelow(v) and not d:IsType(TYPE_TOKEN) and d or nil
	end
	on(c,p,EVENT_BATTLE_DESTROYING,function(e,tp,eg)
		if not use() then return end
		show()
		pending[#pending+1]=prey(eg)
	end,function(e,tp,eg) return prey(eg)~=nil end)
	local function rise()
		local list=pending
		pending={}
		for _,tc in ipairs(list) do
			if tc:IsLocation(LOCATION_GRAVE) and Duel.GetLocationCount(p,LOCATION_MZONE)>0 and tc:IsCanBeSpecialSummoned(holder,0,p,false,false) then
				Duel.SpecialSummon(tc,0,p,p,false,false,POS_FACEUP_ATTACK)
			end
		end
	end
	--a turn may go from the Battle Phase to the End Phase
	on(c,p,EVENT_PHASE_START+PHASE_MAIN2,rise,function() return #pending>0 end)
	on(c,p,EVENT_PHASE_START+PHASE_END,rise,function() return #pending>0 end)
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
		local g=Duel.GetMatchingGroup(function(tc) return tc:IsFaceup() and (v==ANY_ATK or tc:GetAttack()<=v) and tc:IsAbleToHand() end,p,0,LOCATION_MZONE,nil)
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
		function(e,tp,eg,ep,ev) return ep==p and gains(p,ev) and q.left()>0 end)
end
--B131: once a turn, a Fairy of the owner is not destroyed, and the owner gains v LP.
RULES.B131=function(c,p,v)
	local shield=protect(c,p,LOCATION_MZONE,1,function(e,tc) return tc:IsRace(RACE_FAIRY) end,REASON_BATTLE+REASON_EFFECT)
	local healed=-1
	--the engine counts the use of the shield, which is how the block is noticed
	on(c,p,EVENT_ADJUST,function()
		healed=Duel.GetTurnCount()
		heal_share(p,v)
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
	on_spell(c,p,p,function() if use() then heal_share(p,v) end end)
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
---------------------------------------------------------------- v1.22 (2026-12-23): attributes and tribes
--Each has a rule of its own (they only added ATK/DEF before).

local function name_of(tc) return tc:GetOriginalCode() end
--ATK of the monster tc destroyed (or met) in the battle that just ended.
local function beaten_atk(tc)
	local bc=tc:GetBattleTarget()
	if not bc then return 0 end
	return math.max(0,bc:IsLocation(LOCATION_MZONE) and bc:GetAttack() or bc:GetPreviousAttackOnField())
end
--A monster of p that passes `want` destroys one by battle: op(monster).
local function on_kill(c,p,want,op)
	local function mine(tc) return tc:IsControler(p) and tc:IsFaceup() and tc:IsLocation(LOCATION_MZONE) and want(tc) end
	on(c,p,EVENT_BATTLE_DESTROYING,function(e,tp,eg)
		for tc in aux.Next(eg:Filter(mine,nil)) do op(tc) end
	end,function(e,tp,eg) return eg:IsExists(mine,1,nil) end)
end
local function faceup(p,want)
	return Duel.GetMatchingGroup(function(tc) return tc:IsFaceup() and (not want or want(tc)) end,p,LOCATION_MZONE,0,nil)
end
local function def_on(c,tc,v)
	v=math.min(v,MOST-tc:GetDefense())
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_UPDATE_DEFENSE)
	e:SetValue(v)
	e:SetReset(RESET_EVENT+RESETS_STANDARD)
	tc:RegisterEffect(e)
end
--Special Summons up to one random card of p in `loc` that passes `want`; true when it worked.
local function call_from(p,holder,loc,want,pos)
	if (Duel.GetLocationCount(p,LOCATION_MZONE))<=0 then return false end
	pos=pos or POS_FACEUP_ATTACK
	local g=Duel.GetMatchingGroup(function(tc) return tc:IsMonster() and want(tc) and tc:IsCanBeSpecialSummoned(holder,0,p,false,false,pos) end,p,loc,0,nil)
	if #g==0 then return false end
	show()
	return Duel.SpecialSummon(g:RandomSelect(p,1),0,p,p,false,false,pos)>0
end
--A new card with the code (and so the modifiers) of tc for player p.
local function copy_of(tc,p) return Duel.CreateToken(p,name_of(tc)) end
--It enters p's field whatever its own conditions say; true when it worked.
local function enter(tc,p,pos)
	if (Duel.GetLocationCount(p,LOCATION_MZONE))<=0 then return false end
	show()
	return Duel.SpecialSummon(tc,0,p,p,true,true,pos or POS_FACEUP_ATTACK)>0
end
--What a growing sigil collects: kept by the app for the rest of the run (see tell_growth in journey_mods.lua).
local function collect(c,p,s,x)
	x=math.floor(x)
	if x==0 then return end
	s.n=s.n+x
	if p==JOURNEY_HUMAN then Debug.Message(string.format("JOURNEY_GROW %d 0 -1 %d 0",c:GetOriginalCode(),x)) end
end
local function is_attr(a) return function(tc) return tc:IsAttribute(a) end end
local function is_race(r) return function(tc) return tc:IsRace(r) end end

--B34: a DARK monster of the owner absorbs v% of the ATK of what it destroys.
RULES.B34=function(c,p,v)
	on_kill(c,p,is_attr(ATTRIBUTE_DARK),function(tc) atk_on(c,tc,percent(beaten_atk(tc),v)) end)
end
--B35: battle damage by a LIGHT monster heals the owner by v% of it.
RULES.B35=function(c,p,v)
	on(c,p,EVENT_BATTLE_DAMAGE,function(e,tp,eg,ep,ev) heal(p,percent(ev,v)) end,function(e,tp,eg,ep,ev)
		local tc=battler(p)
		return ep==1-p and ev>0 and tc~=nil and tc:IsFaceup() and tc:IsAttribute(ATTRIBUTE_LIGHT)
	end)
end
--B36: an attacking FIRE monster burns v% of its ATK.
RULES.B36=function(c,p,v)
	on(c,p,EVENT_ATTACK_ANNOUNCE,function() damage(1-p,percent(math.max(0,Duel.GetAttacker():GetAttack()),v)) end,function()
		local a=Duel.GetAttacker()
		return a~=nil and a:IsControler(p) and a:IsAttribute(ATTRIBUTE_FIRE)
	end)
end
--B37: WATER monsters turn v% of their DEF into ATK.
RULES.B37=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_ATTACK,function(e,tc) return percent(math.max(0,tc:GetDefense()),v) end,true,false,of_attribute(ATTRIBUTE_WATER))
end
--B38: the first EARTH monster that would be destroyed by battle each turn is not, and gains v ATK/DEF.
RULES.B38=function(c,p,v)
	local shield=protect(c,p,LOCATION_MZONE,1,function(e,tc) return tc:IsAttribute(ATTRIBUTE_EARTH) end,REASON_BATTLE)
	local grown=-1
	on(c,p,EVENT_BATTLED,function()
		grown=Duel.GetTurnCount()
		local tc=battler(p)
		atk_on(c,tc,v)
		def_on(c,tc,v)
	end,function()
		local tc=battler(p)
		return grown~=Duel.GetTurnCount() and shield:GetCountLimit()==0 and tc~=nil and tc:IsFaceup() and tc:IsAttribute(ATTRIBUTE_EARTH)
			and not tc:IsStatus(STATUS_BATTLE_DESTROYED)
	end)
end
--B39: once a turn, a WIND monster summoned blows a random Spell/Trap back to the hand and gains v ATK.
RULES.B39=function(c,p,v)
	local use=per_turn(1)
	on_summon(c,p,p,is_attr(ATTRIBUTE_WIND),function(g)
		if not use() then return end
		for tc in aux.Next(g) do atk_on(c,tc,v) end
		local tc=foe_backrow(p)
		if tc and tc:IsAbleToHand() then Duel.SendtoHand(tc,nil,REASON_EFFECT) end
	end)
end
--B40: each Warrior summoned: all Warriors gain v ATK for good.
RULES.B40=function(c,p,v)
	on_summon(c,p,p,is_race(RACE_WARRIOR),function()
		for tc in aux.Next(faceup(p,is_race(RACE_WARRIOR))) do atk_on(c,tc,v) end
	end)
end
--B41: at the owner's Standby Phase with a face-up Spellcaster: a random Spell comes back, v times a duel.
RULES.B41=function(c,p,v)
	local total=0
	each_turn(c,p,PHASE_STANDBY,p,function()
		if total<v and #faceup(p,is_race(RACE_SPELLCASTER))>0 and search(p,LOCATION_GRAVE,Card.IsSpell) then total=total+1 end
	end)
end
--B42: Dragons in the owner's hand are v Levels lower.
RULES.B42=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_LEVEL,-v,true,false,function(e,tc) return tc:IsRace(RACE_DRAGON) and tc:GetOriginalLevel()>v end,nil,LOCATION_HAND)
end
--B43: Fiends gain v ATK and cost their owner 3% of max LP each at the Standby Phase.
RULES.B43=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false,of_race(RACE_FIEND))
	each_turn(c,p,PHASE_STANDBY,p,function()
		local n=#faceup(p,is_race(RACE_FIEND))
		if n>0 then lose_share(p,3*n) end
	end)
end
--B44: an attacking Machine gains v% of the ATK of the owner's other Machines.
RULES.B44=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_ATTACK,function(e,tc)
		local sum=0
		for x in aux.Next(faceup(p,is_race(RACE_MACHINE))) do
			if x~=tc then sum=sum+math.max(0,x:GetAttack()) end
		end
		return percent(sum,v)
	end,true,false,function(e,tc) return tc==Duel.GetAttacker() and tc:IsRace(RACE_MACHINE) end,in_damage_step)
end
--B45: a Beast that destroys a monster by battle attacks again, v times a turn.
RULES.B45=function(c,p,v)
	local q=quota(v)
	on(c,p,EVENT_BATTLE_DESTROYING,function()
		if q.take(1)>0 then show() Duel.ChainAttack() end
	end,function(e,tp,eg)
		local a=Duel.GetAttacker()
		return a~=nil and a:IsControler(p) and a:IsRace(BEASTS) and eg:IsContains(a) and a:IsRelateToBattle() and q.left()>0
	end)
end
--B46: at the end of each turn one of the owner's Zombies destroyed that turn stands up again (Level v or lower).
RULES.B46=function(c,p,v)
	local holder=Effect.CreateEffect(c)
	local turn,dead=-1,{}
	local function mine(tc)
		return tc:IsPreviousLocation(LOCATION_MZONE) and tc:GetPreviousControler()==p and (tc:GetPreviousRaceOnField()&RACE_ZOMBIE)~=0
	end
	on(c,p,EVENT_DESTROYED,function(e,tp,eg)
		if turn~=Duel.GetTurnCount() then turn,dead=Duel.GetTurnCount(),{} end
		for tc in aux.Next(eg:Filter(mine,nil)) do dead[tc:GetCardID()]=true end
	end,function(e,tp,eg) return eg:IsExists(mine,1,nil) end)
	local function rise()
		if turn~=Duel.GetTurnCount() then return end
		call_from(p,holder,LOCATION_GRAVE,function(tc) return dead[tc:GetCardID()] and tc:IsLevelBelow(v) end)
	end
	each_turn(c,p,PHASE_END,p,rise)
	each_turn(c,p,PHASE_END,1-p,rise)
end
--B65: each Aqua/Fish/Sea Serpent summoned: a random monster of the opponent loses v ATK for good.
RULES.B65=function(c,p,v)
	on_summon(c,p,p,is_race(SEA),function()
		local g=faceup(1-p)
		if #g==0 then return end
		local tc=g:RandomSelect(p,1):GetFirst()
		Duel.HintSelection(Group.FromCards(tc))
		atk_on(c,tc,-v)
	end)
end
--B66: once a turn, an Insect/Plant/Reptile Normal Summoned calls another one (Level v or lower) from the Deck.
RULES.B66=function(c,p,v)
	local q=quota(1)
	local holder=Effect.CreateEffect(c)
	on(c,p,EVENT_SUMMON_SUCCESS,function()
		if call_from(p,holder,LOCATION_DECK,function(tc) return tc:IsRace(SWARM) and tc:IsLevelBelow(v) end) then q.take(1) end
	end,function(e,tp,eg) return q.left()>0 and summoned(eg,p,is_race(SWARM)) end)
end
--B67: each time the owner gains LP: Fairies gain v ATK for good.
RULES.B67=function(c,p,v)
	on(c,p,EVENT_RECOVER,function()
		for tc in aux.Next(faceup(p,is_race(RACE_FAIRY))) do atk_on(c,tc,v) end
	end,function(e,tp,eg,ep,ev) return ep==p and gains(p,ev) and #faceup(p,is_race(RACE_FAIRY))>0 end)
end
--B68: a Winged Beast/Thunder that destroys a monster by battle burns v% of that monster's ATK.
RULES.B68=function(c,p,v)
	on_kill(c,p,is_race(SKY),function(tc) damage(1-p,percent(beaten_atk(tc),v)) end)
end
--B69: at the end of the owner's turn the strongest Rock/Pyro/Dinosaur erupts for v% of its ATK.
RULES.B69=function(c,p,v)
	each_turn(c,p,PHASE_END,p,function()
		local g=faceup(p,is_race(EARTH))
		if #g>0 then damage(1-p,percent(math.max(0,g:GetMaxGroup(Card.GetAttack):GetFirst():GetAttack()),v)) end
	end)
end

--B82: the k-th effect damage the owner deals to the opponent within a turn is k*v% stronger (3*v% at most).
RULES.B82=function(c,p,v)
	local turn,n,due=-1,0,false
	local function sofar()
		if Duel.GetTurnCount()~=turn then turn,n=Duel.GetTurnCount(),0 end
		return n
	end
	on_damage(c,p,false,true,function(val,r,re,rp)
		if val>0 and by_effect(r) and burn_source(rp)==p then
			due=true
			return percent(val,100+v*math.min(3,sofar()+1))
		end
		return val
	end)
	on(c,p,EVENT_DAMAGE,function()
		due=false
		n=sofar()+1
	end,function(e,tp,eg,ep,ev,re,r) return due and ep==1-p and by_effect(r) end)
end
--B141: at the end of each turn the opponent takes v% of the effect damage the owner dealt to them in it.
RULES.B141=function(c,p,v)
	local turn,sum,due=-1,0,false
	on_damage(c,p,false,true,function(val,r,re,rp)
		if by_effect(r) then due=val>0 and burn_source(rp)==p end
		return val
	end)
	on(c,p,EVENT_DAMAGE,function(e,tp,eg,ep,ev)
		due=false
		if turn~=Duel.GetTurnCount() then turn,sum=Duel.GetTurnCount(),0 end
		sum=sum+ev
	end,function(e,tp,eg,ep,ev,re,r) return due and ep==1-p and by_effect(r) end)
	local function spread()
		if turn==Duel.GetTurnCount() then damage(1-p,percent(sum,v)) end
	end
	each_turn(c,p,PHASE_END,p,spread)
	each_turn(c,p,PHASE_END,1-p,spread)
end

---------------------------------------------------------------- v1.22: new sigils of the player
--B142 (grows): each monster destroyed by battle: +v ATK for all, for good.
RULES.B142=function(c,p,v,data,n)
	local s={n=n or 0}
	aura(c,p,EFFECT_UPDATE_ATTACK,function() return s.n end,true,false)
	on(c,p,EVENT_BATTLE_DESTROYED,function(e,tp,eg)
		show()
		collect(c,p,s,v*eg:FilterCount(destroyed_by,nil,p))
	end,function(e,tp,eg) return eg:IsExists(destroyed_by,1,nil,p) end)
end
--B143 (grows): the page raises the max LP after each won duel.
RULES.B143=function() end
--B144 (grows): each Spell of the owner burns what the sigil has collected, then it collects v more.
RULES.B144=function(c,p,v,data,n)
	local s={n=n or 0}
	on_spell(c,p,p,function()
		damage(1-p,s.n)
		collect(c,p,s,v)
	end)
end
--B145 (grows): every monster sent to a GY is a soul; every 10 souls: v% more battle damage.
RULES.B145=function(c,p,v,data,n)
	local s={n=n or 0}
	on_damage(c,p,false,true,function(val,r) if battle(r) then return percent(val,100+v*(s.n//10)) end return val end)
	on(c,p,EVENT_TO_GRAVE,function(e,tp,eg) collect(c,p,s,eg:FilterCount(Card.IsMonster,nil)) end,
		function(e,tp,eg) return eg:IsExists(Card.IsMonster,1,nil) end)
end
--B146: the owner's Traps can be activated the turn they are Set.
RULES.B146=function(c,p,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetCode(EFFECT_TRAP_ACT_IN_SET_TURN)
	e:SetProperty(EFFECT_FLAG_SET_AVAILABLE)
	e:SetTargetRange(LOCATION_SZONE,0)
	e:SetTarget(function(e,tc) return tc:IsTrap() end)
	Duel.RegisterEffect(e,p)
end
local function player_effect(c,p,code,value,con)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e:SetCode(code)
	e:SetTargetRange(1,0)
	if value~=nil then e:SetValue(value) end
	if con then e:SetCondition(con) end
	Duel.RegisterEffect(e,p)
	return e
end
--B147: 1 more card every Draw Phase, for v% of max LP every turn.
RULES.B147=function(c,p,v)
	player_effect(c,p,EFFECT_DRAW_COUNT,2)
	each_turn(c,p,PHASE_STANDBY,p,function() lose_share(p,v) end)
end
--B148: +v ATK, but the owner cannot gain LP (what was gained is taken back at once).
RULES.B148=function(c,p,v)
	no_heal[p]=true
	aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false)
	on(c,p,EVENT_RECOVER,function(e,tp,eg,ep,ev)
		show()
		Duel.SetLP(p,math.max(1,Duel.GetLP(p)-ev))
	end,function(e,tp,eg,ep,ev) return ep==p and ev>0 end)
end
--B149: v% more battle damage dealt, 50% more taken.
RULES.B149=function(c,p,v)
	on_damage(c,p,false,true,function(val,r) if battle(r) then return percent(val,100+v) end return val end)
	on_damage(c,p,true,false,function(val,r) if battle(r) then return percent(val,150) end return val end)
end
--B150: any number of Normal Summons; from the 2nd each turn on, each costs v% of max LP.
RULES.B150=function(c,p,v)
	player_effect(c,p,EFFECT_SET_SUMMON_COUNT_LIMIT,99)
	local turn,n=-1,0
	for _,code in ipairs({EVENT_SUMMON_SUCCESS,EVENT_MSET}) do
		on(c,p,code,function()
			if turn~=Duel.GetTurnCount() then turn,n=Duel.GetTurnCount(),0 end
			n=n+1
			if n>=2 then lose_share(p,v) end
		end,function(e,tp,eg,ep,ev,re,r,rp)
			if code==EVENT_MSET then return rp==p end
			return eg:IsExists(Card.IsSummonPlayer,1,nil,p)
		end)
	end
end
--B151: Level 5+ monsters in the owner's hand are v Levels lower.
RULES.B151=function(c,p,v)
	aura(c,p,EFFECT_UPDATE_LEVEL,-v,true,false,function(e,tc) return tc:IsMonster() and tc:GetOriginalLevel()>=5 end,nil,LOCATION_HAND)
end
--B152: every v times a sigil or modifier of the owner acts (JOURNEY_ACTS counts what is shown): draw 1.
RULES.B152=function(c,p,v)
	local from=0
	on(c,p,EVENT_ADJUST,function()
		from=from+v
		draw(p,1)
	end,function() return JOURNEY_ACTS[p]-from>=v end)
end
--B153: LP the owner gains burn the opponent for v% (10 times a turn at most, so nothing can loop).
RULES.B153=function(c,p,v)
	local q=quota(10)
	on(c,p,EVENT_RECOVER,function(e,tp,eg,ep,ev) if q.take(1)>0 then damage(1-p,percent(ev,v)) end end,
		function(e,tp,eg,ep,ev) return ep==p and gains(p,percent(ev,v)) and q.left()>0 end)
end
--B154: a destroyed monster of the owner leaves v% of its ATK to each of the others.
RULES.B154=function(c,p,v)
	local function mine(tc) return tc:IsPreviousLocation(LOCATION_MZONE) and tc:GetPreviousControler()==p end
	on(c,p,EVENT_DESTROYED,function(e,tp,eg)
		local sum=0
		for tc in aux.Next(eg:Filter(mine,nil)) do sum=sum+math.max(0,tc:GetPreviousAttackOnField()) end
		local x=percent(sum,v)
		if x>0 then for tc in aux.Next(faceup(p)) do atk_on(c,tc,x) end end
	end,function(e,tp,eg) return eg:IsExists(mine,1,nil) and #faceup(p)>0 end)
end
--A Spell/Trap that has just resolved and is about to go to the GY (IsAbleToHand is false until CancelToGrave).
local function spent(re)
	local rc=re:GetHandler()
	return rc:IsLocation(LOCATION_SZONE) and rc:IsStatus(STATUS_LEAVE_CONFIRMED)
end
local function take_spent(rc,p)
	show()
	rc:CancelToGrave()
	if Duel.SendtoHand(rc,p,REASON_EFFECT)==0 then rc:CancelToGrave(false) return false end
	Duel.ConfirmCards(1-p,rc)
	Duel.ShuffleHand(p)
	return true
end
--B155: the owner's first Spell each turn may come back to the hand (v%).
RULES.B155=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_CHAIN_SOLVED,function(e,tp,eg,ep,ev,re)
		if use() and Duel.GetRandomNumber(1,100)<=v and spent(re) then take_spent(re:GetHandler(),p) end
	end,function(e,tp,eg,ep,ev,re,r,rp) return rp==p and activation(re,TYPE_SPELL) end)
end
--B156: once a turn, v times a duel, a Level 4 or lower monster Normal Summoned by the owner gets a copy beside it.
RULES.B156=function(c,p,v)
	local use=per_turn(1)
	local total=0
	local function small(tc) return tc:GetOriginalLevel()<=4 end
	on(c,p,EVENT_SUMMON_SUCCESS,function(e,tp,eg)
		if (Duel.GetLocationCount(p,LOCATION_MZONE))<=0 or not use() then return end
		total=total+1
		enter(copy_of(eg:GetFirst(),p),p)
	end,function(e,tp,eg) return total<v and summoned(eg,p,small) end)
end
--B157: at 25% of max LP or less: +v% of the original ATK.
RULES.B157=function(c,p,v)
	stats(c,p,function(e,tc) return percent(math.max(0,tc:GetBaseAttack()),v) end,true,false,nil,
		function() return Duel.GetLP(p)*4<=JOURNEY_MAX_LP[p] end)
end

---------------------------------------------------------------- v1.22: sigils only enemies have
--"foe" = 1-p, the human player. The cards they take or copy keep their modifiers.

--E01: v times a turn, a Spell/Trap the foe has just used goes to the owner's hand instead of the GY.
RULES.E01=function(c,p,v)
	local q=quota(v)
	on(c,p,EVENT_CHAIN_SOLVED,function(e,tp,eg,ep,ev,re)
		if spent(re) and q.take(1)>0 then take_spent(re:GetHandler(),p) end
	end,function(e,tp,eg,ep,ev,re,r,rp) return rp==1-p and activation(re,TYPE_SPELL+TYPE_TRAP) and q.left()>0 end)
end
--E02: once a turn, the foe summons a monster with v or more ATK: a copy of it on the owner's side.
RULES.E02=function(c,p,v)
	local use=per_turn(1)
	on_summon(c,p,1-p,function(tc) return not tc:IsType(TYPE_TOKEN) and tc:GetAttack()>=v end,function(g)
		if (Duel.GetLocationCount(p,LOCATION_MZONE))<=0 or not use() then return end
		enter(copy_of(g:GetMaxGroup(Card.GetAttack):GetFirst(),p),p)
	end)
end
--E03: the first time each turn the foe gains LP: the owner gains v% of it.
RULES.E03=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_RECOVER,function(e,tp,eg,ep,ev) if use() then heal(p,percent(ev,v)) end end,
		function(e,tp,eg,ep,ev) return ep==1-p and percent(ev,v)>0 end)
end
--Card tc of player who can do nothing until the end of this turn.
local function lock_card(c,p,who,tc)
	local id=tc:GetCardID()
	local function it(e,x) return x:GetCardID()==id end
	for _,code in ipairs({EFFECT_CANNOT_SUMMON,EFFECT_CANNOT_MSET,EFFECT_CANNOT_SSET,EFFECT_CANNOT_SPECIAL_SUMMON}) do
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_FIELD)
		e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
		e:SetCode(code)
		e:SetTargetRange(who==p and 1 or 0,who==p and 0 or 1)
		e:SetTarget(it)
		e:SetReset(RESET_PHASE+PHASE_END)
		Duel.RegisterEffect(e,p)
	end
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e:SetCode(EFFECT_CANNOT_ACTIVATE)
	e:SetTargetRange(who==p and 1 or 0,who==p and 0 or 1)
	e:SetValue(function(e,re) return re:GetHandler():GetCardID()==id end)
	e:SetReset(RESET_PHASE+PHASE_END)
	Duel.RegisterEffect(e,p)
	tc:RegisterFlagEffect(c:GetOriginalCode(),RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END,EFFECT_FLAG_CLIENT_HINT,1,0,aux.Stringid(c:GetOriginalCode(),0))
end
--E04: at the foe's Standby Phase v random cards of their hand are locked for the turn (shown to them).
RULES.E04=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,1-p,function()
		local g=Duel.GetFieldGroup(1-p,LOCATION_HAND,0)
		if #g==0 then return end
		show()
		local sg=g:RandomSelect(p,math.min(v,#g))
		for tc in aux.Next(sg) do lock_card(c,p,1-p,tc) end
		Duel.HintSelection(sg)
	end)
end
--E05: once a turn, a foe's monster destroyed by battle rises on the owner's side after the Battle Phase.
RULES.E05=function(c,p,v)
	local use=per_turn(1)
	local holder=Effect.CreateEffect(c)
	local pending=nil
	local function prey(tc) return destroyed_by(tc,p) and not tc:IsType(TYPE_TOKEN) end
	on(c,p,EVENT_BATTLE_DESTROYED,function(e,tp,eg)
		if not use() then return end
		show()
		pending=eg:Filter(prey,nil):GetFirst()
	end,function(e,tp,eg) return eg:IsExists(prey,1,nil) end)
	local function rise()
		local tc=pending
		pending=nil
		if tc:IsLocation(LOCATION_GRAVE) and (Duel.GetLocationCount(p,LOCATION_MZONE))>0 and tc:IsCanBeSpecialSummoned(holder,0,p,false,false) then
			Duel.SpecialSummon(tc,0,p,p,false,false,POS_FACEUP_ATTACK)
		end
	end
	on(c,p,EVENT_PHASE_START+PHASE_MAIN2,rise,function() return pending~=nil end)
	on(c,p,EVENT_PHASE_START+PHASE_END,rise,function() return pending~=nil end)
end
--E06: at the foe's Standby Phase a bomb on a random monster of theirs; it goes off at the end of the turn unless it attacked.
RULES.E06=function(c,p,v)
	local bomb,field=nil,0
	each_turn(c,p,PHASE_STANDBY,1-p,function()
		bomb=nil
		local g=faceup(1-p)
		if #g==0 then return end
		bomb=g:RandomSelect(p,1):GetFirst()
		field=bomb:GetFieldID()
		show()
		Duel.HintSelection(Group.FromCards(bomb))
		bomb:RegisterFlagEffect(c:GetOriginalCode(),RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END,EFFECT_FLAG_CLIENT_HINT,1,0,aux.Stringid(c:GetOriginalCode(),0))
	end)
	each_turn(c,p,PHASE_END,1-p,function()
		local tc=bomb
		bomb=nil
		if not tc or not tc:IsLocation(LOCATION_MZONE) or tc:GetFieldID()~=field or tc:GetAttackedCount()>0 then return end
		local atk=math.max(0,tc:GetAttack())
		show()
		Duel.Destroy(tc,REASON_EFFECT)
		damage(1-p,percent(atk,v))
	end)
end
--E07: every v-th turn of the owner their weakest monster and the foe's strongest one change sides for the turn.
RULES.E07=function(c,p,v)
	local turns=0
	each_turn(c,p,PHASE_STANDBY,p,function()
		turns=turns+1
		if turns%v~=0 then return end
		local mine,theirs=faceup(p),faceup(1-p)
		if #mine==0 or #theirs==0 then return end
		local a=mine:GetMinGroup(Card.GetAttack):GetFirst()
		local b=theirs:GetMaxGroup(Card.GetAttack):GetFirst()
		if b:GetAttack()<=a:GetAttack() or not a:IsAbleToChangeControler() or not b:IsAbleToChangeControler() then return end
		show()
		Duel.HintSelection(Group.FromCards(a,b))
		Duel.SwapControl(a,b,PHASE_END,1)
	end)
end
--E08: +v ATK per card in the foe's hand.
RULES.E08=function(c,p,v) stats(c,p,function() return v*hand(1-p) end,true,false) end
--E09: the first time the owner's LP reach 0 they come back with v% of the starting LP.
RULES.E09=function(c,p,v)
	local over
	player_effect(c,p,EFFECT_CANNOT_LOSE_LP,nil,function() return not (over and over()) end)
	over=once(c,p,function() Duel.SetLP(p,math.max(1,start_share(p,v))) end,function() return Duel.GetLP(p)<=0 end)
end
--E10: v times a turn, a Spell the foe uses is copied into the owner's hand.
RULES.E10=function(c,p,v)
	local q=quota(v)
	on(c,p,EVENT_CHAIN_SOLVED,function(e,tp,eg,ep,ev,re)
		if q.take(1)<=0 then return end
		show()
		local tc=copy_of(re:GetHandler(),p)
		Duel.SendtoHand(tc,p,REASON_EFFECT)
		Duel.ConfirmCards(1-p,tc)
		Duel.ShuffleHand(p)
	end,function(e,tp,eg,ep,ev,re,r,rp) return rp==1-p and activation(re,TYPE_SPELL) and q.left()>0 end)
end
--E11: every v-th turn of the foe their strongest monster goes back to the hand.
RULES.E11=function(c,p,v)
	local turns=0
	each_turn(c,p,PHASE_STANDBY,1-p,function()
		turns=turns+1
		if turns%v~=0 then return end
		local g=faceup(1-p,Card.IsAbleToHand)
		if #g==0 then return end
		local tc=g:GetMaxGroup(Card.GetAttack):GetFirst()
		show()
		Duel.HintSelection(Group.FromCards(tc))
		Duel.SendtoHand(tc,nil,REASON_EFFECT)
	end)
end
--E12: the foe chooses every turn: v% of max LP, or a card for the owner (answers: str3 and str4 of the rule card).
RULES.E12=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,1-p,function()
		show()
		local code=c:GetOriginalCode()
		if Duel.SelectOption(1-p,aux.Stringid(code,2),aux.Stringid(code,3))==0 then lose_share(1-p,v) else draw(p,1) end
	end)
end
--E13: v mines in the foe's Deck: drawn, one costs 8% of max LP and they draw again.
local MINE=76321376 --Mine Golem
RULES.E13=function(c,p,v)
	local mines={}
	local function is_mine(tc) return mines[tc:GetCardID()]==true end
	at_start(c,p,function()
		for i=1,v do
			local tc=Duel.CreateToken(p,MINE)
			mines[tc:GetCardID()]=true
			Duel.SendtoDeck(tc,1-p,SEQ_DECKSHUFFLE,REASON_RULE)
		end
		Duel.ShuffleDeck(1-p)
	end)
	on(c,p,EVENT_ADJUST,function()
		local g=Duel.GetMatchingGroup(is_mine,1-p,LOCATION_HAND,0,nil)
		show()
		Duel.ConfirmCards(1-p,g)
		for tc in aux.Next(g) do mines[tc:GetCardID()]=nil end
		local n=#g
		Duel.SendtoGrave(g,REASON_EFFECT)
		lose_share(1-p,8*n)
		--a mine at the bottom of the Deck: nothing left to draw is no reason to lose
		n=math.min(n,Duel.GetFieldGroupCount(1-p,LOCATION_DECK,0))
		if n>0 then Duel.Draw(1-p,n,REASON_EFFECT) end
	end,function() return next(mines)~=nil and Duel.IsExistingMatchingCard(is_mine,1-p,LOCATION_HAND,0,1,nil) end)
end
--E14: the wheel at the owner's Standby Phase.
RULES.E14=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		show()
		local d=Duel.TossDice(p,1)
		if d<=2 then draw(p,1)
		elseif d<=4 then aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false,nil,nil,nil,PHASE_END)
		elseif d==5 then
			local g=Duel.GetFieldGroup(p,0,LOCATION_ONFIELD)
			if #g>0 then Duel.Destroy(g:RandomSelect(p,1),REASON_EFFECT) end
		else draw(1-p,1) end
	end)
end
--E15: from the owner's 5th turn on, their monsters gain v ATK for good every turn.
RULES.E15=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		if Duel.GetTurnCount(p)<5 then return end
		for tc in aux.Next(faceup(p)) do atk_on(c,tc,v) end
	end)
end
--E16: every v-th turn of the duel only the monster with the highest ATK stays.
RULES.E16=function(c,p,v)
	every_turn(c,p,function()
		if Duel.GetTurnCount()%v~=0 then return end
		local g=Duel.GetFieldGroup(p,LOCATION_MZONE,LOCATION_MZONE)
		if #g<=1 then return end
		local up=g:Filter(Card.IsFaceup,nil)
		local best=#up>0 and up:GetMaxGroup(Card.GetAttack):RandomSelect(p,1):GetFirst() or g:RandomSelect(p,1):GetFirst()
		g:RemoveCard(best)
		show()
		Duel.Destroy(g,REASON_EFFECT)
	end)
end
--E17: the foe's monsters cannot attack the turn they are summoned.
RULES.E17=function(c,p,v)
	aura(c,p,EFFECT_CANNOT_ATTACK,nil,false,true,function(e,tc)
		return tc:IsStatus(STATUS_SUMMON_TURN) or tc:IsStatus(STATUS_SPSUMMON_TURN) or tc:IsStatus(STATUS_FLIP_SUMMON_TURN)
	end)
end
--E18: once a turn, the foe Tribute or Special Summons: the owner calls a Level v or lower monster from the Deck.
RULES.E18=function(c,p,v)
	local use=per_turn(1)
	local holder=Effect.CreateEffect(c)
	local function answer()
		if use() then call_from(p,holder,LOCATION_DECK,function(tc) return tc:IsLevelBelow(v) end) end
	end
	on(c,p,EVENT_SUMMON_SUCCESS,answer,function(e,tp,eg) return summoned(eg,1-p,tribute_summoned) end)
	on(c,p,EVENT_SPSUMMON_SUCCESS,answer,function(e,tp,eg) return summoned(eg,1-p) end)
end
--E19: once a turn, a monster of the owner destroyed by battle is replaced from the Deck (Level v or lower, Defense).
RULES.E19=function(c,p,v)
	local use=per_turn(1)
	local holder=Effect.CreateEffect(c)
	on(c,p,EVENT_BATTLE_DESTROYED,function()
		if use() then call_from(p,holder,LOCATION_DECK,function(tc) return tc:IsLevelBelow(v) end,POS_FACEUP_DEFENSE) end
	end,function(e,tp,eg) return monsters_destroyed(eg,p)>0 end)
end
--E20: the foe's first attacker each turn cannot attack in their next turn.
RULES.E20=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_ATTACK_ANNOUNCE,function()
		if not use() then return end
		local a=Duel.GetAttacker()
		local now=Duel.GetTurnCount()
		show()
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_SINGLE)
		e:SetCode(EFFECT_CANNOT_ATTACK)
		e:SetCondition(function() return Duel.GetTurnCount()>now end)
		e:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END,3)
		a:RegisterEffect(e)
		a:RegisterFlagEffect(c:GetOriginalCode(),RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END,EFFECT_FLAG_CLIENT_HINT,3,0,aux.Stringid(c:GetOriginalCode(),0))
	end,function() return Duel.GetAttacker():IsControler(1-p) end)
end
--E21: once, when the owner's LP fall below v% of the start while the foe has more: both get the average.
RULES.E21=function(c,p,v)
	once(c,p,function()
		local half=(Duel.GetLP(0)+Duel.GetLP(1))//2
		Duel.SetLP(1-p,half)
		Duel.SetLP(p,half)
	end,function()
		local lp=Duel.GetLP(p)
		return lp>0 and lp<start_share(p,v) and Duel.GetLP(1-p)>lp
	end)
end
--E22: when the duel starts the owner copies v random cards of the foe's Deck into their hand.
RULES.E22=function(c,p,v)
	at_start(c,p,function()
		local g=Duel.GetFieldGroup(1-p,LOCATION_DECK,0)
		if #g==0 then return end
		local copies=Group.CreateGroup()
		for tc in aux.Next(g:RandomSelect(p,math.min(v,#g))) do copies:AddCard(copy_of(tc,p)) end
		Duel.SendtoHand(copies,p,REASON_RULE)
		Duel.ConfirmCards(1-p,copies)
		Duel.ShuffleHand(p)
	end)
end
--E23: at the foe's End Phase, holding v or more cards costs them a random one, which the owner takes.
RULES.E23=function(c,p,v)
	each_turn(c,p,PHASE_END,1-p,function()
		local g=Duel.GetFieldGroup(1-p,LOCATION_HAND,0)
		if #g<v then return end
		show()
		local tc=g:RandomSelect(p,1):GetFirst()
		Duel.SendtoHand(tc,p,REASON_EFFECT)
		Duel.ConfirmCards(1-p,tc)
		Duel.ShuffleHand(p)
	end)
end
--E24: the foe can declare v attacks a turn.
RULES.E24=function(c,p,v)
	local q=quota(v)
	on(c,p,EVENT_ATTACK_ANNOUNCE,function()
		q.take(1)
		if q.left()==0 then show() end
	end,function() return Duel.GetAttacker():IsControler(1-p) end)
	aura(c,p,EFFECT_CANNOT_ATTACK_ANNOUNCE,nil,false,true,nil,function() return Duel.GetTurnPlayer()==1-p and q.left()<=0 end)
end
--E25: the foe's strongest monster is sentenced at their Standby Phase and banished 2 of their turns later.
RULES.E25=function(c,p,v)
	local total,victim,field,due=0,nil,0,0
	each_turn(c,p,PHASE_STANDBY,1-p,function()
		local turn=Duel.GetTurnCount(1-p)
		local still=victim and victim:IsLocation(LOCATION_MZONE) and victim:GetFieldID()==field
		if victim and turn>=due then
			if still then
				show()
				Duel.HintSelection(Group.FromCards(victim))
				Duel.Remove(victim,POS_FACEUP,REASON_EFFECT)
			end
			victim=nil
			return
		end
		if still or total>=v then return end
		victim=nil
		local g=faceup(1-p)
		if #g==0 then return end
		total=total+1
		victim=g:GetMaxGroup(Card.GetAttack):GetFirst()
		field,due=victim:GetFieldID(),turn+2
		show()
		Duel.HintSelection(Group.FromCards(victim))
		victim:RegisterFlagEffect(c:GetOriginalCode(),RESET_EVENT+RESETS_STANDARD,EFFECT_FLAG_CLIENT_HINT,1,0,aux.Stringid(c:GetOriginalCode(),0))
	end)
end

--Rage: once, as soon as the owner's LP are below pct% of the start (outside the Damage Step).
local function below(c,p,pct,op)
	once(c,p,op,function()
		local ph=Duel.GetCurrentPhase()
		return Duel.GetLP(p)>0 and Duel.GetLP(p)<start_share(p,pct) and ph~=PHASE_DAMAGE and ph~=PHASE_DAMAGE_CAL
	end)
end
--The Egyptian Gods leave at the End Phase when they are Special Summoned: they simply appear, and stay.
local GODS={[10000000]=true,[10000010]=true,[10000020]=true}
local function god_enters(p,tc)
	if (Duel.GetLocationCount(p,LOCATION_MZONE))<=0 then
		--no room: the weakest monster gives way
		Duel.SendtoGrave(Duel.GetFieldGroup(p,LOCATION_MZONE,0):GetMinGroup(Card.GetAttack):GetFirst(),REASON_RULE)
	end
	if tc:GetOriginalCode()==10000010 then
		--Ra has no ATK of its own without its LP cost
		for _,code in ipairs({EFFECT_SET_BASE_ATTACK,EFFECT_SET_BASE_DEFENSE}) do
			local e=Effect.CreateEffect(tc)
			e:SetType(EFFECT_TYPE_SINGLE)
			e:SetProperty(EFFECT_FLAG_SINGLE_RANGE+EFFECT_FLAG_CANNOT_DISABLE)
			e:SetRange(LOCATION_MZONE)
			e:SetCode(code)
			e:SetValue(4000)
			tc:RegisterEffect(e)
		end
	end
	Duel.MoveToField(tc,p,p,LOCATION_MZONE,POS_FACEUP_ATTACK,true)
end
local function ace_enters(p,code)
	if not code then return end
	local tc=Duel.CreateToken(p,code)
	if GODS[code] then god_enters(p,tc) return end
	if not enter(tc,p) then Duel.SendtoHand(tc,p,REASON_EFFECT) end
end
local function smash_one(p)
	local g=Duel.GetFieldGroup(p,0,LOCATION_ONFIELD)
	if #g>0 then Duel.Destroy(g:RandomSelect(p,1),REASON_EFFECT) end
end
--R01 (elites): below 50%. R02 (bosses): below 50%, then below 25%. data: the cards they call.
RULES.R01=function(c,p,v,data)
	below(c,p,50,function()
		ace_enters(p,data and data[1])
		smash_one(p)
		aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false)
	end)
end
RULES.R02=function(c,p,v,data)
	below(c,p,50,function()
		ace_enters(p,data and data[1])
		smash_one(p)
	end)
	below(c,p,25,function()
		ace_enters(p,data and (data[2] or data[1]))
		draw(p,2)
		aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false)
		aura(c,p,EFFECT_INDESTRUCTABLE_EFFECT,1,true,false,nil,nil,nil,PHASE_END)
	end)
end

--R03-R06 (elites and bosses of easy roads): below 50% they Set v Spells/Traps from the Deck, gain v LP, draw v cards or call
--v Goat Tokens.
RULES.R03=function(c,p,v)
	below(c,p,50,function()
		set_from_deck(p,v,function(tc) return tc:IsType(TYPE_SPELL+TYPE_TRAP) and not tc:IsType(TYPE_FIELD) end)
	end)
end
RULES.R04=function(c,p,v) below(c,p,50,function() heal(p,v) end) end
RULES.R05=function(c,p,v) below(c,p,50,function() draw(p,v) end) end
RULES.R06=function(c,p,v) below(c,p,50,function() E.goats(p,v,true) end) end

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
RULES.F09=function(c,p,v) every_turn(c,p,function(who) damage(who,burn_share(who,v),true) end) end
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
RULES.H13=function(c,p,v) each_turn(c,p,PHASE_END,p,function() erode(p,v,10) end) end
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
--EFFECT_TOSS_..._CHOOSE: the core tosses with these results, so the screen shows them too (after a change in
--EVENT_TOSS_..._NEGATE it does not send the new ones).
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
--Tosses for p's cards: each bad result turns good with a chance of `chance`% (the core takes all results from here).
local function lucky(c,p,chance)
	if not E.coin_calls then
		E.coin_calls=true
		local announce=Duel.AnnounceCoin
		Duel.AnnounceCoin=function(who,...)
			local r=announce(who,...)
			E.called[who]=r
			return r
		end
	end
	local function turns() return chance>=100 or Duel.GetRandomNumber(1,100)<=chance end
	--n results: best(i) is the good one, low..high what a toss can show
	local function results(n,low,high,best)
		local res={}
		for i=1,n do
			res[i]=chance>=100 and best(i) or Duel.GetRandomNumber(low,high)
			if res[i]~=best(i) and turns() then
				show()
				res[i]=best(i)
			end
		end
		return res
	end
	on(c,p,EFFECT_TOSS_COIN_CHOOSE,function()
		local call=E.called[p]
		E.called[p]=nil
		local n=select("#",Duel.GetCoinResult())
		Duel.SetCoinResult(table.unpack(results(n,0,1,function() return call~=nil and call or COIN_HEADS end)))
	end,function(e,tp,eg,ep,ev,re,r,rp) return ep==p and rp==p end)
	on(c,p,EFFECT_TOSS_DICE_CHOOSE,function(e,tp,eg,ep,ev,re,r,rp)
		local code=tossed_for(re)
		local n=select("#",Duel.GetDiceResult())
		local best
		if code==DICE_JAR then
			--both players roll (the first dice are ep's): the owner's die 6, the other 1
			local first=ev&0xffff
			best=function(i) return ((i<=first)==(ep==p)) and 6 or 1 end
		else
			local d=best_die(code,p)
			best=function() return d end
		end
		Duel.SetDiceResult(table.unpack(results(n,1,6,best)))
	end,function(e,tp,eg,ep,ev,re,r,rp) return rp==p or tossed_for(re)==DICE_JAR end)
end
RULES.C01=function(c,p) lucky(c,p,100) end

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
--MAXLP: the owner is the human player and v their max LP; data {1}: damage in % counts from the LP left.
RULES.MAXLP=function(c,p,v,data)
	JOURNEY_LP_LEFT=data~=nil and data[1]==1
	JOURNEY_HUMAN=p
	JOURNEY_MAX_LP[p]=v
end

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

---------------------------------------------------------------- lands, bosses, souls

--journey_realm.lua and journey_sigils2.lua hold the rest of the rules; they use these helpers.
E.lib={
	damage=damage,heal=heal,heal_share=heal_share,start_share=start_share,burn_share=burn_share,percent=percent,
	on=on,each_turn=each_turn,every_turn=every_turn,at_start=at_start,aura=aura,stats=stats,
	on_damage=on_damage,battle=battle,by_effect=by_effect,atk_on=atk_on,def_on=def_on,attack_bonus=attack_bonus,
	on_summon=on_summon,on_kill=on_kill,summoned=summoned,tribute_summoned=tribute_summoned,
	monsters=monsters,hand=hand,draw=draw,faceup=faceup,call_from=call_from,copy_of=copy_of,enter=enter,
	per_turn=per_turn,quota=quota,show=show,activation=activation,level_from=level_from,is_race=is_race,
	once=once,player_effect=player_effect,protect=protect,before_damage=before_damage,lucky=lucky,from_rule=from_rule,
	can_heal=function(p) return not no_heal[p] end,
}
Duel.LoadScript("journey_realm.lua")
Duel.LoadScript("journey_sigils2.lua")

---------------------------------------------------------------- rule card

--Sets up the script table s of a rule card. The owner is only known once the duel starts.
--data: extra numbers some rules need (B50/B51), or nil.
--n: what a growing sigil has collected in earlier duels.
function E.Rule(s,buff,v,data,n)
	s.initial_effect=function(c)
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
		e:SetCode(EVENT_STARTUP)
		e:SetOperation(function(e)
			e:Reset()
			local rule=RULES[SAME[buff] or buff]
			if rule then rule(c,c:GetOwner(),v,data,n) else Debug.Message("Journey: unknown environment "..buff) end
		end)
		Duel.RegisterEffect(e,0)
	end
end
