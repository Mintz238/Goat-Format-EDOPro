--Goat Pro debug bridge (debug APK only), loaded into the duel by gframe/goat_debug.cpp.
--The bridge appends Lua chunks to GOAT_DEBUG_CHEAT_FILE; this script runs them inside
--the engine whenever it adjusts, so every change is a normal duel action and the
--client and WindBot stay in sync. Each chunk sets the globals ME (you) and OPP (the bot).
--Text printed with G.say / Debug.Message shows in the bridge log; {code} becomes
--"Card Name [code]".
if GoatDebug then return end
GoatDebug={}
local G=GoatDebug
G.file=GOAT_DEBUG_CHEAT_FILE

function G.say(...)
	local t={}
	for i=1,select("#",...) do t[#t+1]=tostring(select(i,...)) end
	Debug.Message("[lua] "..table.concat(t," "))
end

local LOC={hand=LOCATION_HAND,deck=LOCATION_DECK,grave=LOCATION_GRAVE,banished=LOCATION_REMOVED,
	extra=LOCATION_EXTRA,mzone=LOCATION_MZONE,szone=LOCATION_SZONE,field=LOCATION_ONFIELD,fzone=LOCATION_FZONE}
G.LOC=LOC
local function loc(l) return type(l)=="string" and assert(LOC[l],"unknown location "..l) or l end
local function who(p) return p==ME and "you" or "opp" end

--New copy of a card (any code from the loaded databases, Journey variants included).
function G.new(p,code) return Duel.CreateToken(p,code) end

--Add n copies of code to p's hand / grave / banished / deck top.
function G.hand(p,code,n) for _=1,n or 1 do Duel.SendtoHand(G.new(p,code),p,REASON_RULE) end end
function G.grave(p,code,n) for _=1,n or 1 do Duel.SendtoGrave(G.new(p,code),REASON_RULE) end end
function G.banish(p,code,n) for _=1,n or 1 do Duel.Remove(G.new(p,code),POS_FACEUP,REASON_RULE) end end
function G.decktop(p,code,n) for _=1,n or 1 do Duel.SendtoDeck(G.new(p,code),p,SEQ_DECKTOP,REASON_RULE) end end
--Put a monster on p's field without summoning it (no summon triggers). pos: POS_* (default face-up ATK).
function G.place(p,code,pos)
	local c=G.new(p,code)
	Duel.MoveToField(c,p,p,LOCATION_MZONE,pos or POS_FACEUP_ATTACK,true)
	return c
end
--Special Summon a monster, ignoring its conditions (summon triggers DO happen).
function G.summon(p,code,pos)
	local c=G.new(p,code)
	Duel.SpecialSummon(c,0,p,p,true,true,pos or POS_FACEUP_ATTACK)
	return c
end
--Set a Spell/Trap on p's field (face-down; can be activated from next turn unless modded).
function G.setst(p,code)
	local c=G.new(p,code)
	Duel.MoveToField(c,p,p,LOCATION_SZONE,POS_FACEDOWN,true)
	return c
end
--Face-up Spell/Trap (Continuous/Field/Equip-less) on p's field.
function G.faceup(p,code)
	local c=G.new(p,code)
	Duel.MoveToField(c,p,p,(c:IsType(TYPE_FIELD) and LOCATION_FZONE or LOCATION_SZONE),POS_FACEUP,true)
	return c
end

function G.lp(p,v) Duel.SetLP(p,v) end
--End the duel now: p wins.
function G.win(p) Duel.Win(p,WIN_REASON_GOAT_DEBUG or 0x60) end
function G.draw(p,n) return Duel.Draw(p,n or 1,REASON_RULE) end
function G.damage(p,v) Duel.Damage(p,v,REASON_RULE) end
function G.recover(p,v) Duel.Recover(p,v,REASON_RULE) end

--Card at p's location/sequence (mzone 0-6, szone 0-7, hand/grave index from 0).
function G.card(p,l,seq)
	l=loc(l)
	if l==LOCATION_MZONE or l==LOCATION_SZONE or l==LOCATION_FZONE then
		return Duel.GetFieldCard(p,l,seq)
	end
	local g=Duel.GetFieldGroup(p,l,0)
	local i=0
	for c in g:Iter() do
		if i==seq then return c end
		i=i+1
	end
end
function G.destroy(p,l,seq) local c=G.card(p,l,seq) if c then Duel.Destroy(c,REASON_RULE) end end
function G.tograve(p,l,seq) local c=G.card(p,l,seq) if c then Duel.SendtoGrave(c,REASON_RULE) end end
function G.tohand(p,l,seq) local c=G.card(p,l,seq) if c then Duel.SendtoHand(c,nil,REASON_RULE) end end
function G.clear(p,l) Duel.SendtoGrave(Duel.GetFieldGroup(p,loc(l),0),REASON_RULE) end
--Move every card of a location to the bottom of the owner's deck (quiet reset of a zone).
function G.todeck(p,l) Duel.SendtoDeck(Duel.GetFieldGroup(p,loc(l),0),nil,SEQ_DECKBOTTOM,REASON_RULE) end

--Permanent ATK/DEF on a face-up monster.
function G.setatk(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_SET_ATTACK_FINAL)
	e:SetValue(v)
	e:SetReset(RESET_EVENT+RESETS_STANDARD)
	c:RegisterEffect(e)
end
function G.setdef(c,v)
	local e=Effect.CreateEffect(c)
	e:SetType(EFFECT_TYPE_SINGLE)
	e:SetCode(EFFECT_SET_DEFENSE_FINAL)
	e:SetValue(v)
	e:SetReset(RESET_EVENT+RESETS_STANDARD)
	c:RegisterEffect(e)
end

local function describe(c)
	local s="{"..c:GetCode().."}"
	if c:IsType(TYPE_MONSTER) and c:IsLocation(LOCATION_MZONE) then
		s=s..string.format(" %d/%d", c:GetAttack(), c:GetDefense())
	end
	if c:IsOnField() and c:IsFacedown() then s=s.." (set)" end
	return s
end
--Print every card of both players, hidden ones included (bot hand, deck order top first).
function G.dump(...)
	local locs={...}
	if #locs==0 then locs={"hand","mzone","szone","grave","banished","extra","deck"} end
	for _,p in ipairs({ME,OPP}) do
		G.say(string.format("== %s: LP %d",who(p),Duel.GetLP(p)))
		for _,name in ipairs(locs) do
			local g=Duel.GetFieldGroup(p,loc(name),0)
			local t={}
			if name=="deck" then
				local n=g:GetCount()
				for i=n-1,0,-1 do t[#t+1]=describe(Duel.GetFieldCard(p,LOCATION_DECK,i) or g:GetFirst()) end
			else
				for c in g:Iter() do t[#t+1]=describe(c) end
			end
			G.say(string.format("%s %s (%d): %s",who(p),name,#t,table.concat(t,", ")))
		end
	end
end
--Journey info on a card: original code and modifiers of a variant.
function G.mods(c)
	local s=_G["c"..c:GetOriginalCode()]
	if s and s.journey_mods then
		local t={}
		for _,m in ipairs(s.journey_mods) do t[#t+1]=m[1].."="..tostring(m[2]) end
		G.say("{"..c:GetCode().."} variant of {"..s.journey_base.."}: "..table.concat(t," "))
	else
		G.say("{"..c:GetCode().."} has no Journey modifiers")
	end
end

--Runs the queued chunks. Called on EVENT_ADJUST (and on the debug idle refresh).
function G.run()
	if not G.file then return end
	local f=io.open(G.file,"rb")
	if not f then return end
	local src=f:read("a")
	f:close()
	if not src or src=="" then return end
	local w=io.open(G.file,"wb")
	if w then w:close() end
	local fn,err=load(src,"=cheat","t")
	if not fn then
		G.say("syntax error: "..tostring(err))
		return
	end
	local ok,err2=pcall(fn)
	if not ok then G.say("error: "..tostring(err2)) end
end

local e=Effect.GlobalEffect()
e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
e:SetCode(EVENT_ADJUST)
e:SetOperation(function() G.run() end)
Duel.RegisterEffect(e,0)
G.say("goat_debug.lua ready")
