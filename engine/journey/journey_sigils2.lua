--Goat Pro Journey: the sigils of v2.8.0 (B158-B182). Loaded by journey_env.lua, which hands over its helpers in
--JourneyEnv.lib. Same rules of the house: the owner of a rule is p, numbers are data/journey/environments.json, "N per
--duel" is counted only when something really happened.
local E=JourneyEnv
local RULES,L=E.RULES,E.lib
local damage,percent,on,each_turn,at_start,aura,stats=L.damage,L.percent,L.on,L.each_turn,L.at_start,L.aura,L.stats
local on_damage,atk_on,on_kill,summoned=L.on_damage,L.atk_on,L.on_kill,L.summoned
local monsters,hand,draw,faceup,enter,quota,show,activation=L.monsters,L.hand,L.draw,L.faceup,L.enter,L.quota,L.show,L.activation
local player_effect,protect,before_damage=L.player_effect,L.protect,L.before_damage
local START_TURN,END_TURN=PHASE_STANDBY,PHASE_END

local function point_at(tc) Duel.HintSelection(Group.FromCards(tc)) end
local function original(tc) return math.max(0,tc:GetBaseAttack()) end
--op() at the start of own turn number n, 2n, 3n...; the turn before it the sigil shows how far it is.
local function every(c,p,n,op)
	each_turn(c,p,START_TURN,p,function()
		local k=Duel.GetTurnCount(p)%n
		if k==0 then op()
		elseif k==n-1 then E.clock(k,n) end
	end)
end
--op() once, from own turn number n on, as soon as it returns true.
local function from_turn(c,p,n,op)
	local done=false
	each_turn(c,p,START_TURN,p,function()
		local t=Duel.GetTurnCount(p)
		if done then return end
		if t>=n then done=op()
		elseif t==n-1 then E.clock(t,n) end
	end)
end

--B158 The 25th Hour: every v own turns the opponent's next turn does not take place.
RULES.B158=function(c,p,v)
	every(c,p,v,function()
		show()
		local e=Effect.CreateEffect(c)
		e:SetType(EFFECT_TYPE_FIELD)
		e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
		e:SetCode(EFFECT_SKIP_TURN)
		e:SetTargetRange(0,1)
		e:SetReset(RESET_PHASE+PHASE_END+RESET_OPPO_TURN)
		Duel.RegisterEffect(e,p)
	end)
end

--B159 Choir of Colours: +v ATK for each Attribute among the owner's face-up monsters.
RULES.B159=function(c,p,v)
	local function colours()
		local seen,k=0,0
		for tc in aux.Next(faceup(p)) do seen=seen|tc:GetAttribute() end
		while seen>0 do
			k=k+(seen&1)
			seen=seen>>1
		end
		return k
	end
	stats(c,p,function() return v*colours() end,true,false)
end

--B160 Loan Shark: v more cards at the start, no Draw Phase in the owner's first 2 turns.
RULES.B160=function(c,p,v)
	at_start(c,p,function() draw(p,v) end)
	player_effect(c,p,EFFECT_SKIP_DP,nil,function() return Duel.GetTurnCount(p)<=2 end)
end

--B161 Empty Hands: with no card in the hand, +v% of the original ATK.
RULES.B161=function(c,p,v)
	stats(c,p,function(e,tc) return percent(original(tc),v) end,true,false,nil,function() return hand(p)==0 end)
end

--B162 Finale: from the owner's v-th turn on the opponent takes double damage.
RULES.B162=function(c,p,v)
	on_damage(c,p,false,true,function(val)
		if Duel.GetTurnCount(p)>=v then return val*2 end
		return val
	end)
	from_turn(c,p,v,function() show() return true end)
end

--B163 Puppeteer: at the start of the owner's turn the weakest monster of the opponent changes sides until the End Phase.
RULES.B163=function(c,p,v)
	local used=0
	each_turn(c,p,START_TURN,p,function()
		if used>=v then return end
		local g=Duel.GetMatchingGroup(function(tc) return tc:IsFaceup() and tc:IsControlerCanBeChanged() end,p,0,LOCATION_MZONE,nil)
		if #g==0 then return end
		local tc=g:GetMinGroup(Card.GetAttack):GetFirst()
		point_at(tc)
		show()
		if Duel.GetControl(tc,p,PHASE_END,1) then used=used+1 end
	end)
end

--B164 Tinker: Spells/Traps of the owner that the opponent destroyed come back to the hand at the end of the turn.
RULES.B164=function(c,p,v)
	local used,broken=0,{}
	local function mine(tc)
		return tc:IsPreviousLocation(LOCATION_SZONE+LOCATION_FZONE) and tc:GetPreviousControler()==p and tc:GetOwner()==p
			and tc:IsSpellTrap() and tc:GetReasonPlayer()==1-p
	end
	on(c,p,EVENT_DESTROYED,function(e,tp,eg)
		for tc in aux.Next(eg:Filter(mine,nil)) do broken[#broken+1]=tc end
	end,function(e,tp,eg) return used<v and eg:IsExists(mine,1,nil) end)
	local function mend()
		local g=Group.CreateGroup()
		for _,tc in ipairs(broken) do
			if used<v and tc:IsLocation(LOCATION_GRAVE) and tc:IsAbleToHand() and not g:IsContains(tc) then
				g:AddCard(tc)
				used=used+1
			end
		end
		broken={}
		if #g==0 then return end
		show()
		Duel.SendtoHand(g,p,REASON_EFFECT)
		Duel.ConfirmCards(1-p,g)
	end
	each_turn(c,p,END_TURN,p,mend)
	each_turn(c,p,END_TURN,1-p,mend)
end

--B165 All-Out Attack: the owner's 2nd attack in a turn: draws 1 card, +v ATK until the end of the turn.
RULES.B165=function(c,p,v)
	local turn,n=-1,0
	on(c,p,EVENT_ATTACK_ANNOUNCE,function()
		if turn~=Duel.GetTurnCount() then turn,n=Duel.GetTurnCount(),0 end
		n=n+1
		if n~=2 then return end
		show()
		aura(c,p,EFFECT_UPDATE_ATTACK,v,true,false,nil,nil,nil,PHASE_END)
		draw(p,1)
	end,function() return Duel.GetAttacker():IsControler(p) end)
end

--B166 Paper Ash: each card the owner discards burns v, 5 cards a turn at most.
RULES.B166=function(c,p,v)
	local q=quota(5)
	local function mine(tc) return tc:GetPreviousControler()==p end
	on(c,p,EVENT_DISCARD,function(e,tp,eg) damage(1-p,v*q.take(eg:FilterCount(mine,nil))) end,
		function(e,tp,eg) return q.left()>0 and eg:IsExists(mine,1,nil) end)
end

--B167 Grand Revival: once, at the start of the owner's turn with v or more monsters in the GY, the strongest one returns.
RULES.B167=function(c,p,v)
	local done=false
	each_turn(c,p,START_TURN,p,function()
		if done then return end
		local g=Duel.GetMatchingGroup(Card.IsMonster,p,LOCATION_GRAVE,0,nil)
		if #g<v then return end
		done=enter(g:GetMaxGroup(original):GetFirst(),p)
	end)
end

--B168 Opening Seal: the opponent's first Spell/Trap of a turn has no effect, in v turns of a duel.
RULES.B168=function(c,p,v)
	Duel.LoadScript("journey_mods.lua")
	local used,turn,mark=0,-1,nil
	on(c,p,EVENT_CHAINING,function(e,tp,eg,ep,ev)
		turn=Duel.GetTurnCount()
		mark=ev
	end,function(e,tp,eg,ep,ev,re,r,rp)
		return used<v and turn~=Duel.GetTurnCount() and rp==1-p and activation(re,TYPE_SPELL+TYPE_TRAP)
	end)
	on(c,p,EVENT_CHAIN_SOLVING,function(e,tp,eg,ep,ev,re)
		mark=nil
		if Journey.cancel(ev,re) then
			used=used+1
			show()
		end
	end,function(e,tp,eg,ep,ev,re,r,rp)
		return mark==ev and turn==Duel.GetTurnCount() and rp==1-p and activation(re,TYPE_SPELL+TYPE_TRAP)
	end)
	on(c,p,EVENT_CHAIN_END,function() mark=nil end,function() return mark~=nil end)
end

--B169 Poker Hand: the Levels of the owner's monsters when their Battle Phase starts: a pair +v, a straight of 3 twice that, three
--of a kind three times, four of a kind five times.
local function poker(levels)
	local count,best={},0
	for _,lv in ipairs(levels) do count[lv]=(count[lv] or 0)+1 end
	for lv,k in pairs(count) do
		best=math.max(best,k>=4 and 5 or k==3 and 3 or (count[lv+1] and count[lv+2]) and 2 or k==2 and 1 or 0)
	end
	return best
end
RULES.B169=function(c,p,v)
	each_turn(c,p,PHASE_BATTLE_START,p,function()
		local levels={}
		for tc in aux.Next(faceup(p)) do levels[#levels+1]=tc:GetLevel() end
		local times=poker(levels)
		if times==0 then return end
		show()
		aura(c,p,EFFECT_UPDATE_ATTACK,v*times,true,false,nil,nil,nil,PHASE_END)
	end)
end

--B170 Blitz (grows): run.ts raises n after each quick victory.
RULES.B170=function(c,p,v,data,n) if n and n>0 then aura(c,p,EFFECT_UPDATE_ATTACK,n,true,false) end end

--B171 Smoldering Wrath: the LP lost since the owner's last turn began come back as ATK, v% of them, for this turn.
RULES.B171=function(c,p,v)
	local last=JOURNEY_START_LP[p]
	each_turn(c,p,START_TURN,p,function()
		local lost=last-Duel.GetLP(p)
		last=Duel.GetLP(p)
		if percent(lost,v)<=0 then return end
		show()
		aura(c,p,EFFECT_UPDATE_ATTACK,percent(lost,v),true,false,nil,nil,nil,PHASE_END)
	end)
end

--B172 Rewind the Clock: once, when the LP fall below half of what they were when the owner's last turn began, v% of the loss
--comes back and nothing more hurts this turn. A deadly blow leaves 1 LP for that. It is no LP gain, but the Oath of No Retreat (B148) holds here too.
RULES.B172=function(c,p,v)
	local saved,safe,done=JOURNEY_START_LP[p],-1,false
	each_turn(c,p,START_TURN,p,function() saved=Duel.GetLP(p) end)
	on_damage(c,p,true,false,function(val)
		if safe==Duel.GetTurnCount() then return 0 end
		if not done and saved>2 and L.can_heal(p) and val>=Duel.GetLP(p) then return Duel.GetLP(p)-1 end
		return val
	end)
	on(c,p,EVENT_ADJUST,function()
		done=true
		safe=Duel.GetTurnCount()
		show()
		Duel.SetLP(p,Duel.GetLP(p)+percent(saved-Duel.GetLP(p),v))
	end,function() return not done and L.can_heal(p) and Duel.GetLP(p)>0 and Duel.GetLP(p)*2<saved end)
end

--B173 Bottomless Chest: every v own turns a card nobody expects. data: the cards, picked by the page (run.ts runtimeModData).
RULES.B173=function(c,p,v,data)
	local next_card=0
	every(c,p,v,function()
		next_card=next_card+1
		local code=data and data[next_card]
		if not code then return end
		show()
		local tc=Duel.CreateToken(p,code)
		Duel.SendtoHand(tc,p,REASON_EFFECT)
		Duel.ConfirmCards(1-p,tc)
	end)
end

--B174 Lone Champion: the owner's only monster gains v% of its original ATK and once a turn is not destroyed by battle.
RULES.B174=function(c,p,v)
	local function alone() return monsters(p)==1 end
	stats(c,p,function(e,tc) return percent(original(tc),v) end,true,false,nil,alone)
	protect(c,p,LOCATION_MZONE,1,alone,REASON_BATTLE)
end

--B175 Two-Faced Coin: each bad coin or die of the owner's cards turns good with a chance of v%.
RULES.B175=function(c,p,v) L.lucky(c,p,v) end

--B176 Blood Rite: v% of the LP the owner's own cards cost them become ATK for the rest of the duel.
RULES.B176=function(c,p,v)
	local spilt=0
	stats(c,p,function() return percent(spilt,v) end,true,false)
	local function bleed(e,tp,eg,ep,ev)
		spilt=spilt+ev
		show()
	end
	on(c,p,EVENT_PAY_LPCOST,bleed,function(e,tp,eg,ep,ev) return ep==p and ev>0 end)
	on(c,p,EVENT_DAMAGE,bleed,function(e,tp,eg,ep,ev,re,r,rp)
		return ep==p and rp==p and ev>0 and L.by_effect(r) and not L.from_rule(re)
	end)
end

--B177 Fog of War: the opponent's monsters lose v ATK for each Set card of the owner.
RULES.B177=function(c,p,v)
	stats(c,p,function() return -v*Duel.GetMatchingGroupCount(Card.IsFacedown,p,LOCATION_ONFIELD,0,nil) end,false,true)
end

--B178 Common Folk: Normal Monsters of the owner gain v ATK/DEF and the opponent's Traps do nothing to them.
RULES.B178=function(c,p,v)
	local function common(e,tc) return tc:IsType(TYPE_NORMAL) and not tc:IsType(TYPE_TOKEN) end
	stats(c,p,v,true,false,common,nil,true)
	aura(c,p,EFFECT_IMMUNE_EFFECT,function(e,re) return re:GetOwnerPlayer()==1-p and re:IsActiveType(TYPE_TRAP) end,true,false,common)
end

--B179 Fusion Residue: when the owner Fusion Summons, one random material returns from the GY to the hand, v times a duel.
RULES.B179=function(c,p,v)
	local used=0
	local function fused(tc) return tc:IsSummonType(SUMMON_TYPE_FUSION) end
	on(c,p,EVENT_SPSUMMON_SUCCESS,function(e,tp,eg)
		for tc in aux.Next(eg:Filter(fused,nil)) do
			local g=tc:GetMaterial():Filter(function(m) return m:IsLocation(LOCATION_GRAVE) and m:GetOwner()==p and m:IsAbleToHand() end,nil)
			if used<v and #g>0 then
				used=used+1
				local sg=g:RandomSelect(p,1)
				show()
				Duel.SendtoHand(sg,p,REASON_EFFECT)
				Duel.ConfirmCards(1-p,sg)
			end
		end
	end,function(e,tp,eg) return used<v and summoned(eg,p,fused) end)
end

--B180 Overflowing Cup: a turn that ends with 60% of the max LP or more: until the owner's next turn all damage to them is v% less.
RULES.B180=function(c,p,v)
	local full=false
	on_damage(c,p,true,false,function(val)
		if full then return percent(val,100-v) end
		return val
	end)
	each_turn(c,p,END_TURN,p,function()
		full=Duel.GetLP(p)*5>=JOURNEY_MAX_LP[p]*3
		if full then show() end
	end)
	each_turn(c,p,START_TURN,p,function() full=false end)
end

--B181 Elemental Clash: a monster of the owner that battles its opposite Attribute gains v ATK for the battle; once a turn a win
--draws a card.
local OPPOSITE={
	[ATTRIBUTE_FIRE]=ATTRIBUTE_WATER,[ATTRIBUTE_WATER]=ATTRIBUTE_FIRE,
	[ATTRIBUTE_WIND]=ATTRIBUTE_EARTH,[ATTRIBUTE_EARTH]=ATTRIBUTE_WIND,
	[ATTRIBUTE_LIGHT]=ATTRIBUTE_DARK,[ATTRIBUTE_DARK]=ATTRIBUTE_LIGHT,
}
local function opposite(a,b)
	for attribute,other in pairs(OPPOSITE) do
		if a:IsAttribute(attribute) and b:IsAttribute(other) then return true end
	end
	return false
end
RULES.B181=function(c,p,v)
	local fighter,q=nil,quota(1)
	before_damage(c,p,function(a,d)
		fighter=nil
		local mine,theirs=a,d
		if a:IsControler(1-p) then mine,theirs=d,a end
		if mine:IsControler(p) and mine:IsFaceup() and theirs:IsFaceup() and opposite(mine,theirs) then
			fighter=mine
			atk_on(c,mine,v,PHASE_DAMAGE)
		end
	end)
	on_kill(c,p,function(tc) return tc==fighter end,function()
		if q.take(1)==0 then return end
		show()
		draw(p,1)
	end)
end

--B182 The Comet: once, at the start of the owner's v-th turn, it destroys every card of the opponent.
RULES.B182=function(c,p,v)
	from_turn(c,p,v,function()
		local g=Duel.GetFieldGroup(p,0,LOCATION_ONFIELD)
		if #g==0 then return false end
		show()
		Duel.Destroy(g,REASON_EFFECT)
		return true
	end)
end
