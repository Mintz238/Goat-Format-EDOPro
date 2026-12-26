--Goat Pro Journey, "The Torn Book" (docs/journey/AI_MODIFY.md): laws of the lands (L..), powers of the bosses
--(X..), souls that guide the player (P..) and the signatures of the characters that came with them (S25..).
--Loaded by journey_env.lua, which hands over its helpers in JourneyEnv.lib. Same rules of the house:
--  * the owner of a rule is p; numbers are data/journey/environments.json;
--  * a law is sent with the enemy's sigils but treats both players alike, so its damage is credited to nobody;
--  * whatever a boss does comes with a clock or a limit the player can see and play around.
local E=JourneyEnv
local RULES,L=E.RULES,E.lib
local damage,heal,heal_share,start_share,burn_share,percent=L.damage,L.heal,L.heal_share,L.start_share,L.burn_share,L.percent
local on,each_turn,every_turn,at_start,aura,stats=L.on,L.each_turn,L.every_turn,L.at_start,L.aura,L.stats
local on_damage,battle,by_effect,atk_on,def_on,attack_bonus=L.on_damage,L.battle,L.by_effect,L.atk_on,L.def_on,L.attack_bonus
local on_summon,on_kill,summoned,tribute_summoned=L.on_summon,L.on_kill,L.summoned,L.tribute_summoned
local monsters,hand,draw,faceup,call_from,copy_of,enter=L.monsters,L.hand,L.draw,L.faceup,L.call_from,L.copy_of,L.enter
local per_turn,quota,show,activation,level_from,is_race=L.per_turn,L.quota,L.show,L.activation,L.level_from,L.is_race
local once,player_effect=L.once,L.player_effect

--Shows the sigil with a counter ("2/3") without counting it as an act: the client reads max<<8|n from the
--number of the string (duelclient.cpp HINT_JOURNEY).
local function clock(n,max)
	local cur=E.cur
	if not cur or cur.shown or E.quiet then return end
	cur.shown=true
	Duel.Hint(HINT_JOURNEY,cur.p,aux.Stringid(cur.c:GetOriginalCode(),(max<<8)|n))
end
E.clock=clock
--op() at every n-th Standby Phase of player `who`; the turn before it, the clock is shown.
local function every_nth(c,p,who,n,op)
	each_turn(c,p,PHASE_STANDBY,who,function()
		local k=Duel.GetTurnCount(who)%n
		if k==0 then op()
		elseif k==n-1 then clock(k,n) end
	end)
end
local function strongest(p)
	local g=faceup(p)
	if #g==0 then return nil end
	local tc=g:GetMaxGroup(Card.GetAttack):GetFirst()
	Duel.HintSelection(Group.FromCards(tc))
	return tc
end
local function weakest(p,want)
	local g=faceup(p,want)
	if #g==0 then return nil end
	return g:GetMinGroup(Card.GetAttack):GetFirst()
end
--The monsters of `who` that a battle just destroyed.
local function fallen(eg,who)
	return eg:Filter(function(tc) return tc:IsPreviousLocation(LOCATION_MZONE) and tc:GetPreviousControler()==who end,nil)
end
--Sets a battle damage to fn(val) once per attack while `left()` allows it: op() is called when one was held back.
local function guard(c,p,test,fn,op)
	local key,done=nil,true
	on_damage(c,p,true,false,function(val,r)
		if not battle(r) or not Duel.GetAttacker() then return val end
		local now=Duel.GetTurnCount()*1000+Duel.GetAttacker():GetCardID()%1000
		if key~=now then
			if not test(val) then return val end
			key,done=now,false
		end
		return fn(val)
	end)
	on(c,p,EVENT_ADJUST,function()
		done=true
		show()
		op()
	end,function()
		local ph=Duel.GetCurrentPhase()
		return not done and ph~=PHASE_DAMAGE_CAL and (ph~=PHASE_DAMAGE or Duel.GetLP(p)>0)
	end)
end

---------------------------------------------------------------- laws of the lands

--L01 Egg Forest: the first monster of each player destroyed by battle each turn leaves an egg, which grows.
local EGG=91512836
local function is_egg(tc) return tc:GetOriginalCode()==EGG end
RULES.L01=function(c,p,v)
	local use={[0]=per_turn(1),[1]=per_turn(1)}
	local function lays(eg,who)
		return fallen(eg,who):IsExists(function(tc) return not is_egg(tc) end,1,nil) and Duel.GetLocationCount(who,LOCATION_MZONE)>0
	end
	on(c,p,EVENT_BATTLE_DESTROYED,function(e,tp,eg)
		for who=0,1 do
			if lays(eg,who) and use[who]() then enter(Duel.CreateToken(who,EGG),who,POS_FACEUP_DEFENSE) end
		end
	end,function(e,tp,eg) return lays(eg,0) or lays(eg,1) end)
	every_turn(c,p,function(who)
		for tc in aux.Next(faceup(who,is_egg)) do atk_on(c,tc,v) end
	end)
end
--L02 Tide: every v-th turn of the duel the weakest monster of each player is washed back to the hand.
RULES.L02=function(c,p,v)
	every_turn(c,p,function()
		local k=Duel.GetTurnCount()%v
		if k==v-1 then clock(k,v) return end
		if k~=0 then return end
		local g=Group.CreateGroup()
		for who=0,1 do
			local tc=weakest(who)
			if tc then g:AddCard(tc) end
		end
		if #g==0 then return end
		show()
		Duel.HintSelection(g)
		Duel.SendtoHand(g,nil,REASON_EFFECT)
	end)
end
--L03 Dinosaur Canyon: Level 5+ monsters are 1 Level lower in the hand and gain v ATK on the field.
RULES.L03=function(c,p,v)
	stats(c,p,v,true,true,level_from(5))
	aura(c,p,EFFECT_UPDATE_LEVEL,-1,true,true,function(e,tc) return tc:IsMonster() and tc:GetOriginalLevel()>=5 end,nil,LOCATION_HAND)
end
--L04 Sky: one more Normal Summon each turn; the second monster summoned that way in a turn gains v ATK.
RULES.L04=function(c,p,v)
	Duel.LoadScript("journey_mods.lua")
	for who=0,1 do Journey.MoreSummons(c,who,function() return 1 end) end
	local turn,n=-1,0
	on(c,p,EVENT_SUMMON_SUCCESS,function(e,tp,eg)
		if Duel.GetTurnCount()~=turn then turn,n=Duel.GetTurnCount(),0 end
		n=n+1
		if n==2 then
			for tc in aux.Next(eg:Filter(Card.IsFaceup,nil)) do atk_on(c,tc,v) end
		end
	end)
end
--L05 Graveyard: a player who starts their turn with no monsters gets a Level v or lower one back from their GY.
RULES.L05=function(c,p,v)
	local holder=Effect.CreateEffect(c)
	every_turn(c,p,function(who)
		if monsters(who)==0 then call_from(who,holder,LOCATION_GRAVE,function(tc) return tc:IsLevelBelow(v) end) end
	end)
end
--L06 Factory: at the end of a player's turn their Attack Position monsters gain v ATK.
RULES.L06=function(c,p,v)
	for who=0,1 do
		each_turn(c,p,PHASE_END,who,function()
			for tc in aux.Next(faceup(who,Card.IsAttackPos)) do atk_on(c,tc,v) end
		end)
	end
end
--L07 Toon World: a die at the start of every turn.
RULES.L07=function(c,p,v,_,more)
	every_turn(c,p,function(who)
		show()
		local d=Duel.TossDice(who,1)
		if d==1 then
			damage(0,burn_share(0,v),true)
			damage(1,burn_share(1,v),true)
		elseif d==2 then draw(who,1)
		elseif d==3 then
			for tc in aux.Next(Duel.GetMatchingGroup(function(tc) return tc:IsFaceup() and tc:GetDefense()>=0 end,p,LOCATION_MZONE,LOCATION_MZONE,nil)) do
				local a,d2=tc:GetAttack(),tc:GetDefense()
				for code,x in pairs({[EFFECT_SET_ATTACK_FINAL]=d2,[EFFECT_SET_DEFENSE_FINAL]=a}) do
					local e=Effect.CreateEffect(c)
					e:SetType(EFFECT_TYPE_SINGLE)
					e:SetCode(code)
					e:SetValue(x)
					e:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END)
					tc:RegisterEffect(e)
				end
			end
		elseif d==4 then aura(c,p,EFFECT_UPDATE_ATTACK,more or 500,who==p,who~=p,nil,nil,nil,PHASE_END)
		elseif d==5 then
			local g=Duel.GetMatchingGroup(function(tc) return tc:IsFaceup() and tc:IsAttackPos() end,p,LOCATION_MZONE,LOCATION_MZONE,nil)
			if #g>0 then Duel.ChangePosition(g:GetMaxGroup(Card.GetAttack):GetFirst(),POS_FACEUP_DEFENSE) end
		else heal_share(who,2*v) end
	end)
end
--L08 Tomb: Traps and Quick-Play Spells work the turn they are Set; a Trap heals its player by v% of max LP.
RULES.L08=function(c,p,v)
	for code,want in pairs({[EFFECT_TRAP_ACT_IN_SET_TURN]=Card.IsTrap,[EFFECT_QP_ACT_IN_SET_TURN]=function(tc) return tc:IsType(TYPE_QUICKPLAY) end}) do
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_FIELD)
		e:SetCode(code)
		e:SetProperty(EFFECT_FLAG_SET_AVAILABLE)
		e:SetTargetRange(LOCATION_SZONE,LOCATION_SZONE)
		e:SetTarget(function(e,tc) return want(tc) end)
		Duel.RegisterEffect(e,p)
	end
	on(c,p,EVENT_CHAIN_SOLVED,function(e,tp,eg,ep,ev,re,r,rp) heal_share(rp,v) end,
		function(e,tp,eg,ep,ev,re) return activation(re,TYPE_TRAP) end)
end
--L09 Maze: each player has v walls; a wall stops one direct attack and falls.
RULES.L09=function(c,p,v)
	local walls={[0]=v,[1]=v}
	on(c,p,EVENT_ATTACK_ANNOUNCE,function()
		local who=1-Duel.GetAttacker():GetControler()
		walls[who]=walls[who]-1
		if walls[who]>0 then clock(walls[who],v) else show() end
		Duel.NegateAttack()
	end,function()
		local a=Duel.GetAttacker()
		return a~=nil and Duel.GetAttackTarget()==nil and walls[1-a:GetControler()]>0
	end)
end
--L10 Casino: a coin at the start of every turn: 1 more card, or v% of the starting LP.
RULES.L10=function(c,p,v)
	every_turn(c,p,function(who)
		show()
		if Duel.TossCoin(who,1)==COIN_HEADS then draw(who,1) else damage(who,burn_share(who,v),true) end
	end)
end
--L11 Shadow Realm: a monster destroyed by battle costs its player v% of its ATK.
RULES.L11=function(c,p,v)
	on(c,p,EVENT_BATTLE_DESTROYED,function(e,tp,eg)
		for who=0,1 do
			local sum=0
			for tc in aux.Next(fallen(eg,who)) do sum=sum+math.max(0,tc:GetPreviousAttackOnField()) end
			damage(who,percent(sum,v),true)
		end
	end)
end
--L12 Tower of power: monsters with 2400+ original ATK are safe from card effects and gain v ATK when they attack.
RULES.L12=function(c,p,v)
	local function big(e,tc) return tc:IsFaceup() and tc:GetBaseAttack()>=2400 end
	aura(c,p,EFFECT_INDESTRUCTABLE_EFFECT,1,true,true,big)
	attack_bonus(c,p,v,true,true,function() return Duel.GetAttacker():GetBaseAttack()>=2400 end)
end
--L13 Duel Academy: a Polymerization in both opening hands, Fusion Monsters gain v ATK.
local POLYMERIZATION=24094653
local function is_fusion(e,tc) return tc:IsType(TYPE_FUSION) end
RULES.L13=function(c,p,v)
	at_start(c,p,function()
		for who=0,1 do Duel.SendtoHand(Duel.CreateToken(who,POLYMERIZATION),who,REASON_RULE) end
	end)
	stats(c,p,v,true,true,is_fusion)
end
--L14 Grand stage: the first v Spells of a player each turn draw 1 card.
RULES.L14=function(c,p,v)
	local q={[0]=quota(v),[1]=quota(v)}
	on(c,p,EVENT_CHAIN_SOLVED,function(e,tp,eg,ep,ev,re,r,rp)
		if q[rp].take(1)>0 then draw(rp,1) end
	end,function(e,tp,eg,ep,ev,re,r,rp) return activation(re,TYPE_SPELL) and q[rp].left()>0 end)
end
--L15 Pharaoh's court: the monsters of the player with less LP gain v ATK.
RULES.L15=function(c,p,v)
	stats(c,p,v,true,true,function(e,tc)
		local who=tc:GetControler()
		return Duel.GetLP(who)<Duel.GetLP(1-who)
	end)
end
--L16 Blank page: every v-th turn both players shuffle their hand into the Deck and draw as many.
RULES.L16=function(c,p,v)
	every_turn(c,p,function()
		local k=Duel.GetTurnCount()%v
		if k==v-1 then clock(k,v) return end
		if k~=0 then return end
		show()
		local n={[0]=hand(0),[1]=hand(1)}
		for who=0,1 do
			if n[who]>0 then
				Duel.SendtoDeck(Duel.GetFieldGroup(who,LOCATION_HAND,0),nil,SEQ_DECKSHUFFLE,REASON_EFFECT)
				Duel.ShuffleDeck(who)
				Duel.Draw(who,n[who],REASON_EFFECT)
			end
		end
	end)
end

---------------------------------------------------------------- powers of the bosses

--X01 Haga, the Cocoon: it hatches after v of his turns, the first into a Great Moth, later ones into the Perfect
--one. Breaking the cocoon costs him a turn before he lays the next.
local COCOON,MOTH,PERFECT=40240595,14141448,48579379
RULES.X01=function(c,p,v)
	local pod,age,wait,born=nil,0,0,0
	each_turn(c,p,PHASE_STANDBY,p,function()
		if pod and pod:IsLocation(LOCATION_MZONE) and pod:IsControler(p) and pod:IsFaceup() then
			age=age+1
			if age<v then
				pod:SetTurnCounter(age)
				clock(age,v)
				return
			end
			Duel.SendtoGrave(pod,REASON_RULE)
			pod=nil
			born=born+1
			wait=2
			enter(Duel.CreateToken(p,born==1 and MOTH or PERFECT),p)
			return
		end
		if wait>0 then
			wait=wait-1
			return
		end
		local tc=Duel.CreateToken(p,COCOON)
		if enter(tc,p,POS_FACEUP_DEFENSE) then
			pod,age,wait=tc,0,1
			for _,code in ipairs({EFFECT_UNRELEASABLE_SUM,EFFECT_UNRELEASABLE_NONSUM,EFFECT_CANNOT_CHANGE_POSITION}) do
				local e=Effect.CreateEffect(c)
				e:SetType(EFFECT_TYPE_SINGLE)
				e:SetCode(code)
				e:SetValue(1)
				e:SetReset(RESET_EVENT+RESETS_STANDARD)
				tc:RegisterEffect(e)
			end
		end
	end)
end
--X02 Kajiki, the Tsunami: every 3rd turn of his, up to 2 monsters with v or less ATK are washed back to the hand.
RULES.X02=function(c,p,v)
	every_nth(c,p,p,3,function()
		local g=faceup(1-p,function(tc) return tc:GetAttack()<=v and tc:IsAbleToHand() end)
		if #g==0 then return end
		show()
		Duel.SendtoHand(g:RandomSelect(p,math.min(2,#g)),nil,REASON_EFFECT)
	end)
end
--X03 Ryuzaki, the Meteor: every 3rd turn of his the strongest monster of the foe is hit (one of the Set ones if none is face-up);
--without one the foe is.
RULES.X03=function(c,p,v)
	every_nth(c,p,p,3,function()
		show()
		local tc=strongest(1-p) or Duel.GetFieldGroup(p,0,LOCATION_MZONE):RandomSelect(p,1):GetFirst()
		if tc then
			Duel.Destroy(tc,REASON_EFFECT)
			damage(1-p,burn_share(1-p,v))
		else damage(1-p,burn_share(1-p,2*v)) end
	end)
end
--X04 Mai, Mirages: v times in the duel, the first attack of a turn against her monsters hits only a mirage.
RULES.X04=function(c,p,v)
	local use,left=per_turn(1),v
	on(c,p,EVENT_ATTACK_ANNOUNCE,function()
		if left<=0 or not use() then return end
		left=left-1
		if left>0 then clock(left,v) else show() end
		Duel.NegateAttack()
	end,function()
		local a,d=Duel.GetAttacker(),Duel.GetAttackTarget()
		return left>0 and a~=nil and d~=nil and a:IsControler(1-p) and d:IsControler(p)
	end)
end
--X05 Bakura, the Spirit Board: a letter at each of his End Phases, one less for each of his monsters destroyed by
--battle; the fifth costs the foe v% of their starting LP.
RULES.X05=function(c,p,v)
	local letters=0
	each_turn(c,p,PHASE_END,p,function()
		letters=letters+1
		if letters<5 then clock(letters,5) return end
		letters=0
		damage(1-p,burn_share(1-p,v))
	end)
	on(c,p,EVENT_BATTLE_DESTROYED,function(e,tp,eg)
		letters=math.max(0,letters-#fallen(eg,p))
		clock(letters,5)
	end,function(e,tp,eg) return letters>0 and #fallen(eg,p)>0 end)
end
--X06 Keith, the Cannon: charges while he has a Machine, a Machine destroyed takes one charge away; the third fires.
RULES.X06=function(c,p,v)
	local charge=0
	each_turn(c,p,PHASE_STANDBY,p,function()
		if #faceup(p,is_race(RACE_MACHINE))==0 then return end
		charge=charge+1
		if charge<3 then clock(charge,3) return end
		charge=0
		damage(1-p,burn_share(1-p,v))
	end)
	on(c,p,EVENT_DESTROYED,function()
		charge=charge-1
		clock(charge,3)
	end,function(e,tp,eg)
		return charge>0 and fallen(eg,p):IsExists(function(tc) return (tc:GetPreviousRaceOnField()&RACE_MACHINE)~=0 end,1,nil)
	end)
end
--X07 Pegasus, the Soul Card: every 3rd turn of his the strongest monster of the foe becomes a card for v of the
--foe's turns, then it comes back.
RULES.X07=function(c,p,v)
	local soul,due=nil,0
	each_turn(c,p,PHASE_STANDBY,1-p,function()
		if not soul then return end
		if Duel.GetTurnCount(1-p)<due then return end
		if soul:IsLocation(LOCATION_REMOVED) and soul:IsReason(REASON_TEMPORARY) then
			show()
			if Duel.GetLocationCount(1-p,LOCATION_MZONE)>0 then Duel.ReturnToField(soul) else Duel.SendtoHand(soul,1-p,REASON_RULE) end
		end
		soul=nil
	end)
	every_nth(c,p,p,3,function()
		if soul then return end
		local tc=strongest(1-p)
		if not tc or not tc:IsAbleToRemove() then return end
		show()
		if Duel.Remove(tc,POS_FACEUP,REASON_EFFECT+REASON_TEMPORARY)>0 then
			soul,due=tc,Duel.GetTurnCount(1-p)+v
		end
	end)
end
--X08 Ishizu, the Tablet: each turn of the foe forbids one kind of card (Spells, Traps, monster effects, and again):
--using it costs v% of the starting LP.
RULES.X08=function(c,p,v)
	local kind=0
	each_turn(c,p,PHASE_STANDBY,1-p,function()
		kind=(Duel.GetTurnCount(1-p)-1)%3+1
		clock(kind,3)
	end)
	on(c,p,EVENT_CHAIN_SOLVED,function() damage(1-p,burn_share(1-p,v)) end,function(e,tp,eg,ep,ev,re,r,rp)
		if rp~=1-p or Duel.GetTurnPlayer()~=1-p then return false end
		if kind==1 then return activation(re,TYPE_SPELL) end
		if kind==2 then return activation(re,TYPE_TRAP) end
		return kind==3 and re:IsActiveType(TYPE_MONSTER)
	end)
end
--X09 Paradox, Two Doors: every other turn the foe calls a coin: right draws 1 card, wrong costs v%.
RULES.X09=function(c,p,v)
	every_nth(c,p,1-p,2,function()
		show()
		if Duel.CallCoin(1-p) then draw(1-p,1) else damage(1-p,burn_share(1-p,v)) end
	end)
end
--X10 Duke, Dungeon Dice: a die at each of his turns.
RULES.X10=function(c,p,v)
	local holder=Effect.CreateEffect(c)
	each_turn(c,p,PHASE_STANDBY,p,function()
		show()
		local d=Duel.TossDice(p,1)
		if d==1 then damage(p,burn_share(p,3))
		elseif d<=3 then aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false,nil,nil,nil,PHASE_END)
		elseif d<=5 then draw(p,1)
		else call_from(p,holder,LOCATION_DECK,function(tc) return tc:IsLevelBelow(4) end) end
	end)
end
--X11 Marik, the Phoenix: v times in the duel, a monster of his destroyed by battle rises at his next turn, `more` ATK stronger.
RULES.X11=function(c,p,v,_,more)
	local left,ash=v,nil
	on(c,p,EVENT_BATTLE_DESTROYED,function(e,tp,eg)
		ash=fallen(eg,p):Filter(function(tc) return tc:GetOwner()==p and tc:IsLocation(LOCATION_GRAVE) end,nil):GetFirst() or ash
	end,function(e,tp,eg) return left>0 and #fallen(eg,p)>0 end)
	each_turn(c,p,PHASE_STANDBY,p,function()
		local tc=ash
		ash=nil
		if not tc or left<=0 or not tc:IsLocation(LOCATION_GRAVE) then return end
		if enter(tc,p) then
			left=left-1
			atk_on(c,tc,more or 500)
		end
	end)
end
--X12 Kaiba: every 3rd turn of his a Blue-Eyes White Dragon answers, v times at most.
local BLUE_EYES=89631139
RULES.X12=function(c,p,v)
	local left=v
	each_turn(c,p,PHASE_STANDBY,p,function()
		if left<=0 then return end
		local k=Duel.GetTurnCount(p)%3
		if k==2 then clock(k,3)
		elseif k==0 and enter(Duel.CreateToken(p,BLUE_EYES),p) then left=left-1 end
	end)
end
--X13 Yugi, Kuriboh: v times in the duel, a hit of 1000 or more battle damage becomes 0.
RULES.X13=function(c,p,v)
	local left=v
	guard(c,p,function(val) return left>0 and val>=1000 end,function() return 0 end,function() left=left-1 end)
end
--X14 Chronos, Ancient Gears: no Trap answers an attack of his monsters, which gain v ATK as they attack.
RULES.X14=function(c,p,v)
	attack_bonus(c,p,v,true,false)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_FIELD)
	e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e:SetCode(EFFECT_CANNOT_ACTIVATE)
	e:SetTargetRange(0,1)
	e:SetCondition(function()
		local a=Duel.GetAttacker()
		return a~=nil and a:IsControler(p) and Duel.IsBattlePhase()
	end)
	e:SetValue(function(e,re) return re:IsHasType(EFFECT_TYPE_ACTIVATE) and re:IsActiveType(TYPE_TRAP) end)
	Duel.RegisterEffect(e,p)
end
--X15 Arkana, the Saws: at every End Phase the player with the smaller share of their LP left loses v%.
RULES.X15=function(c,p,v)
	local function cut()
		local mine,theirs=Duel.GetLP(p)*JOURNEY_START_LP[1-p],Duel.GetLP(1-p)*JOURNEY_START_LP[p]
		if mine==theirs then return end
		local who=mine<theirs and p or 1-p
		damage(who,burn_share(who,v),true)
	end
	each_turn(c,p,PHASE_END,p,cut)
	each_turn(c,p,PHASE_END,1-p,cut)
end
--X16 Judai: every 3rd turn of his a Fusion Hero joins the duel, with v more ATK.
local FUSION_HEROES={35809262,61204971}
RULES.X16=function(c,p,v)
	local n=0
	every_nth(c,p,p,3,function()
		local tc=Duel.CreateToken(p,FUSION_HEROES[n%#FUSION_HEROES+1])
		if enter(tc,p) then
			n=n+1
			atk_on(c,tc,v)
		end
	end)
end
--X17 Manjoume, the Ojamas: every other turn of his one of them sits down on the foe's field (v at a time); when it
--is destroyed the foe loses `cost` LP.
local OJAMAS={29843092,29843093,29843094}
local function is_ojama(tc) return tc:IsOriginalCode(table.unpack(OJAMAS)) end
RULES.X17=function(c,p,v,_,cost)
	local n=0
	every_nth(c,p,p,2,function()
		if #faceup(1-p,is_ojama)>=v or Duel.GetLocationCount(1-p,LOCATION_MZONE)<=1 then return end
		n=n+1
		local tc=Duel.CreateToken(1-p,OJAMAS[(n-1)%3+1])
		show()
		if Duel.SpecialSummon(tc,0,p,1-p,true,true,POS_FACEUP_DEFENSE)==0 then return end
		for _,code in ipairs({EFFECT_UNRELEASABLE_SUM,EFFECT_UNRELEASABLE_NONSUM}) do
			local e=Effect.CreateEffect(c)
			e:SetType(EFFECT_TYPE_SINGLE)
			e:SetCode(code)
			e:SetValue(1)
			e:SetReset(RESET_EVENT+RESETS_STANDARD)
			tc:RegisterEffect(e)
		end
	end)
	on(c,p,EVENT_DESTROYED,function(e,tp,eg) damage(1-p,(cost or 300)*fallen(eg,1-p):FilterCount(is_ojama,nil)) end,
		function(e,tp,eg) return fallen(eg,1-p):IsExists(is_ojama,1,nil) end)
end
--X18 Misawa, the Formula: the Attribute of the foe's monster that last destroyed one of his loses v ATK.
RULES.X18=function(c,p,v)
	local solved=0
	on(c,p,EVENT_BATTLE_DESTROYING,function(e,tp,eg)
		local tc=eg:Filter(Card.IsControler,nil,1-p):GetFirst()
		if tc and tc:GetAttribute()~=solved then
			solved=tc:GetAttribute()
			show()
		end
	end,function(e,tp,eg) return eg:IsExists(Card.IsControler,1,nil,1-p) end)
	stats(c,p,-v,false,true,function(e,tc) return solved~=0 and tc:IsAttribute(solved) end)
end
--X19 Lumis and Umbra, the Mask: every other turn of theirs the strongest monster of the foe wears it: v less ATK
--and no attack in the foe's next turn.
RULES.X19=function(c,p,v)
	every_nth(c,p,p,2,function()
		local tc=strongest(1-p)
		if not tc then return end
		atk_on(c,tc,-v)
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_SINGLE)
		e:SetCode(EFFECT_CANNOT_ATTACK)
		e:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END,2)
		tc:RegisterEffect(e)
		tc:RegisterFlagEffect(c:GetOriginalCode(),RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END,EFFECT_FLAG_CLIENT_HINT,2,0,aux.Stringid(c:GetOriginalCode(),0))
	end)
end
--X20 Shadi, the Scales: at the foe's End Phase each card they have on the field beyond his number costs v%.
RULES.X20=function(c,p,v)
	each_turn(c,p,PHASE_END,1-p,function()
		local d=Duel.GetFieldGroupCount(1-p,LOCATION_ONFIELD,0)-Duel.GetFieldGroupCount(p,LOCATION_ONFIELD,0)
		if d>0 then damage(1-p,burn_share(1-p,v*d)) end
	end)
end
--X21 the Keeper, the Copyist: once a turn, when the foe Tribute or Special Summons, a copy with v% of its ATK
--appears on his side.
RULES.X21=function(c,p,v)
	local use=per_turn(1)
	local function copy(eg,want)
		local tc=eg:Filter(function(x) return x:IsSummonPlayer(1-p) and x:IsFaceup() and not x:IsType(TYPE_TOKEN) and (not want or want(x)) end,nil):GetFirst()
		if not tc or Duel.GetLocationCount(p,LOCATION_MZONE)<=0 or not use() then return end
		local atk=percent(math.max(0,tc:GetBaseAttack()),v)
		local twin=copy_of(tc,p)
		if not enter(twin,p) then return end
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_SINGLE)
		e:SetCode(EFFECT_SET_BASE_ATTACK)
		e:SetValue(atk)
		e:SetReset(RESET_EVENT+RESETS_STANDARD)
		twin:RegisterEffect(e)
	end
	on(c,p,EVENT_SUMMON_SUCCESS,function(e,tp,eg) copy(eg,tribute_summoned) end,function(e,tp,eg) return summoned(eg,1-p,tribute_summoned) end)
	on(c,p,EVENT_SPSUMMON_SUCCESS,function(e,tp,eg) copy(eg) end,function(e,tp,eg) return summoned(eg,1-p) end)
end
--X22 the Shadow: whatever the foe gains it gains too: v% of their LP recovery, and a card for a card (once a turn).
RULES.X22=function(c,p,v)
	local use=per_turn(1)
	on(c,p,EVENT_RECOVER,function(e,tp,eg,ep,ev) heal(p,percent(ev,v)) end,function(e,tp,eg,ep,ev) return ep==1-p and ev>0 end)
	on(c,p,EVENT_DRAW,function() if use() then draw(p,1) end end,
		function(e,tp,eg,ep) return ep==1-p and Duel.GetTurnCount()>0 and Duel.GetCurrentPhase()~=PHASE_DRAW end)
end
--X23 Solomon, the Forbidden Seal: a piece at each of his Standby Phases, one is lost whenever he takes 1000 or more
--battle damage at once; with all five every monster of the foe is destroyed and the foe loses v%.
RULES.X23=function(c,p,v)
	local pieces=0
	each_turn(c,p,PHASE_STANDBY,p,function()
		pieces=pieces+1
		if pieces<5 then clock(pieces,5) return end
		pieces=0
		show()
		Duel.Destroy(Duel.GetFieldGroup(p,0,LOCATION_MZONE),REASON_EFFECT)
		damage(1-p,burn_share(1-p,v))
	end)
	on(c,p,EVENT_BATTLE_DAMAGE,function()
		pieces=pieces-1
		clock(pieces,5)
	end,function(e,tp,eg,ep,ev) return ep==p and ev>=1000 and pieces>0 end)
end
--X24 the endless road: all monsters of the owner gain n ATK and DEF; the lobby sets n by the depth (enemies.ts pressureAt).
RULES.X24=function(c,p,v,data,n)
	if (n or 0)>0 then stats(c,p,n,true,false,nil,nil,true) end
end

---------------------------------------------------------------- souls of the player

--P01 Yugi: once, when the LP are below half of the maximum: draw v cards.
RULES.P01=function(c,p,v)
	local used=false
	on(c,p,EVENT_ADJUST,function()
		used=true
		draw(p,v)
	end,function()
		local ph=Duel.GetCurrentPhase()
		return not used and Duel.GetTurnCount()>0 and Duel.GetLP(p)>0 and Duel.GetLP(p)*2<JOURNEY_MAX_LP[p] and ph~=PHASE_DAMAGE and ph~=PHASE_DAMAGE_CAL
	end)
end
--P02 Jonouchi: a coin at each turn: v ATK for the turn, or a third of it.
RULES.P02=function(c,p,v,_,tails)
	each_turn(c,p,PHASE_STANDBY,p,function()
		show()
		local x=Duel.TossCoin(p,1)==COIN_HEADS and v or tails or v//3
		aura(c,p,EFFECT_UPDATE_ATTACK,x,true,false,nil,nil,nil,PHASE_END)
	end)
end
--P03 Kaiba: Level 5+ monsters are 1 Level lower in the hand and gain v ATK.
RULES.P03=function(c,p,v)
	stats(c,p,v,true,false,level_from(5))
	aura(c,p,EFFECT_UPDATE_LEVEL,-1,true,false,function(e,tc) return tc:IsMonster() and tc:GetOriginalLevel()>=5 end,nil,LOCATION_HAND)
end
--P04 Mai: v times a turn, a Spell/Trap of the enemy destroyed: draw 1.
RULES.P04=function(c,p,v)
	local use=per_turn(v)
	on(c,p,EVENT_DESTROYED,function() if use() then draw(p,1) end end,function(e,tp,eg)
		return eg:IsExists(function(tc) return tc:IsPreviousLocation(LOCATION_SZONE) and tc:GetPreviousControler()==1-p end,1,nil)
	end)
end
--P05 Pegasus: the enemy's hand is open.
RULES.P05=function(c,p,v)
	aura(c,p,EFFECT_PUBLIC,nil,false,true,nil,nil,LOCATION_HAND)
end
--P06 Bakura: the first v monsters of the enemy destroyed by battle join the owner.
RULES.P06=function(c,p,v)
	local left=v
	local function free(tc) return tc:IsLocation(LOCATION_GRAVE) and not tc:IsType(TYPE_TOKEN) end
	on(c,p,EVENT_BATTLE_DESTROYED,function(e,tp,eg)
		local tc=fallen(eg,1-p):Filter(free,nil):GetFirst()
		if tc and enter(tc,p,POS_FACEUP_DEFENSE) then left=left-1 end
	end,function(e,tp,eg) return left>0 and fallen(eg,1-p):IsExists(free,1,nil) end)
end
--P07 Ishizu: every other turn: put the top v cards of the Deck in any order.
RULES.P07=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		if Duel.GetTurnCount(p)%2==0 or Duel.GetFieldGroupCount(p,LOCATION_DECK,0)<v then return end
		show()
		Duel.SortDecktop(p,p,v)
	end)
end
--P08 Marik: battle damage the owner takes hurts the enemy by v% of it.
RULES.P08=function(c,p,v)
	on(c,p,EVENT_BATTLE_DAMAGE,function(e,tp,eg,ep,ev) damage(1-p,percent(ev,v)) end,function(e,tp,eg,ep,ev) return ep==p and ev>0 end)
end
--P09 Anzu: 2 or more monsters at the start of the turn: v% of max LP.
RULES.P09=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function() if monsters(p)>=2 then heal_share(p,v) end end)
end
--P10 Judai: a Polymerization in the opening hand, Fusion Monsters gain v ATK.
RULES.P10=function(c,p,v)
	at_start(c,p,function() Duel.SendtoHand(Duel.CreateToken(p,POLYMERIZATION),p,REASON_RULE) end)
	stats(c,p,v,true,false,is_fusion)
end
--P11 the Keeper: once, a hit that would end the duel leaves 1 LP, and v cards are drawn. The LP are set after the hit (as E09
--does): a rule that comes later (more battle damage...) may still raise the damage.
RULES.P11=function(c,p,v)
	local used
	player_effect(c,p,EFFECT_CANNOT_LOSE_LP,nil,function() return not (used and used()) end)
	used=once(c,p,function()
		Duel.SetLP(p,1)
		draw(p,v)
	end,function() return Duel.GetLP(p)<=0 end)
end
--P12 Haga: the first monster the enemy summons each turn has v less ATK.
RULES.P12=function(c,p,v)
	local use=per_turn(1)
	on_summon(c,p,1-p,nil,function(g) if use() then atk_on(c,g:GetFirst(),-v) end end)
end
--P13 Kajiki: every v-th turn of the owner the weakest monster of the enemy goes back to the hand.
RULES.P13=function(c,p,v)
	every_nth(c,p,p,v,function()
		local tc=weakest(1-p,Card.IsAbleToHand)
		if not tc then return end
		show()
		Duel.HintSelection(Group.FromCards(tc))
		Duel.SendtoHand(tc,nil,REASON_EFFECT)
	end)
end
--P14 Rebecca: effect damage to the enemy is v% higher.
RULES.P14=function(c,p,v)
	on_damage(c,p,false,true,function(val,r) if by_effect(r) then return percent(val,100+v) end return val end)
end
--P15 Shadi: fewer cards on the field than the enemy at the start of the turn: draw v.
RULES.P15=function(c,p,v)
	each_turn(c,p,PHASE_STANDBY,p,function()
		if Duel.GetFieldGroupCount(p,LOCATION_ONFIELD,0)<Duel.GetFieldGroupCount(1-p,LOCATION_ONFIELD,0) then draw(p,v) end
	end)
end
--P16 Solomon: v more cards in the opening hand.
RULES.P16=function(c,p,v) at_start(c,p,function() draw(p,v) end) end

---------------------------------------------------------------- signatures of the new faces

--Chronos: his Tribute Summons hurt.
RULES.S25=function(c,p,v)
	on(c,p,EVENT_SUMMON_SUCCESS,function() damage(1-p,v) end,function(e,tp,eg) return summoned(eg,p,tribute_summoned) end)
end
--Judai: Warriors and Fusion Monsters.
RULES.S26=function(c,p,v)
	stats(c,p,v,true,false,function(e,tc) return tc:IsType(TYPE_FUSION) or tc:IsRace(RACE_WARRIOR) end)
end
--Manjoume: each Special Summon of his weakens one monster of the foe.
RULES.S27=function(c,p,v)
	on(c,p,EVENT_SPSUMMON_SUCCESS,function()
		local g=faceup(1-p)
		if #g>0 then atk_on(c,g:RandomSelect(p,1):GetFirst(),-v) end
	end,function(e,tp,eg) return summoned(eg,p) end)
end
--Misawa: v ATK for each Attribute on the field.
RULES.S28=function(c,p,v)
	stats(c,p,function()
		local mask,n=0,0
		for tc in aux.Next(Duel.GetMatchingGroup(Card.IsFaceup,p,LOCATION_MZONE,LOCATION_MZONE,nil)) do mask=mask|tc:GetAttribute() end
		while mask>0 do
			n=n+(mask&1)
			mask=mask>>1
		end
		return v*n
	end,true,false)
end
--Shadi: the foe's monsters lose v ATK while they are more than his.
RULES.S29=function(c,p,v) stats(c,p,-v,false,true,nil,function() return monsters(1-p)>monsters(p) end) end
--Solomon: heals each time he draws in his Draw Phase... a slow, stubborn old man.
RULES.S30=function(c,p,v) each_turn(c,p,PHASE_STANDBY,p,function() heal(p,v) end) end
--Lumis and Umbra: a monster the foe Special Summons wears a mask at once.
RULES.S31=function(c,p,v)
	on(c,p,EVENT_SPSUMMON_SUCCESS,function(e,tp,eg)
		for tc in aux.Next(eg:Filter(function(tc) return tc:IsSummonPlayer(1-p) and tc:IsFaceup() end,nil)) do atk_on(c,tc,-v) end
	end,function(e,tp,eg) return summoned(eg,1-p) end)
end
--The Keeper: each Spell of the foe is written down: v LP for him.
RULES.S32=function(c,p,v)
	on(c,p,EVENT_CHAIN_SOLVED,function() heal(p,v) end,function(e,tp,eg,ep,ev,re,r,rp) return rp==1-p and activation(re,TYPE_SPELL) end)
end
--The Shadow: its monsters gain v ATK for each monster the foe controls.
RULES.S33=function(c,p,v) stats(c,p,function() return v*monsters(1-p) end,true,false) end
--Kaiba the Master: attacking monsters of Level 7 and up.
RULES.S34=function(c,p,v) attack_bonus(c,p,v,true,false,function() return Duel.GetAttacker():IsLevelAbove(7) end) end
--Yugi the Master: Spellcasters.
RULES.S35=function(c,p,v) stats(c,p,v,true,false,function(e,tc) return tc:IsRace(RACE_SPELLCASTER) end) end

---------------------------------------------------------------- the puzzles

--PUZZLE: "win this turn". The board of data/journey/puzzles.json is laid out in front of p, who has this one
--turn; when it ends the duel is lost. data: {owner (0 = p), code, location, position} of every card, a deck from
--its top down. The opening hands and the decks the duel started with are put away first. Whoever won the toss,
--p's turn is the first one that is played, with a Battle Phase and without a draw.
RULES.PUZZLE=function(c,p,v,data)
	local mine=0 --the turn of the puzzle; 0 until it came
	local function player_effect(code,who,con)
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_FIELD)
		e:SetCode(code)
		e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
		e:SetTargetRange(1,0)
		if con then e:SetCondition(con) end
		Duel.RegisterEffect(e,who)
	end
	local function before() return mine==0 end
	player_effect(EFFECT_SKIP_TURN,1-p,before)
	player_effect(EFFECT_SKIP_DP,p,before)
	player_effect(EFFECT_BP_FIRST_TURN,p)
	local function lay()
		Duel.SendtoDeck(Duel.GetFieldGroup(p,LOCATION_HAND+LOCATION_DECK+LOCATION_EXTRA,LOCATION_HAND+LOCATION_DECK+LOCATION_EXTRA),nil,-2,REASON_RULE)
		local used={}
		for i=1,#data,4 do
			local who=data[i]==0 and p or 1-p
			local tc=Duel.CreateToken(who,data[i+1])
			local loc,pos=data[i+2],data[i+3]
			if loc==LOCATION_MZONE or loc==LOCATION_SZONE then
				--the middle zone first, then outwards; Field Spells have a zone of their own
				local key=who*256+loc
				used[key]=(used[key] or 0)+1
				local zone=({4,2,8,1,16})[used[key]]
				if loc==LOCATION_SZONE and tc:IsType(TYPE_FIELD) then
					zone=32
					used[key]=used[key]-1
				end
				Duel.MoveToField(tc,who,who,loc,pos,true,zone)
			elseif loc==LOCATION_HAND then
				Duel.SendtoHand(tc,who,REASON_RULE)
			elseif loc==LOCATION_GRAVE then
				Duel.SendtoGrave(tc,REASON_RULE)
			else
				Duel.SendtoDeck(tc,who,loc==LOCATION_DECK and SEQ_DECKBOTTOM or SEQ_DECKSHUFFLE,REASON_RULE)
			end
		end
	end
	each_turn(c,p,PHASE_STANDBY,p,function()
		if mine>0 then return end
		mine=Duel.GetTurnCount()
		E.quiet=true
		lay()
		E.quiet=false
	end)
	each_turn(c,p,PHASE_END,p,function()
		if Duel.GetTurnCount()==mine then Duel.SetLP(p,0) end
	end)
end
