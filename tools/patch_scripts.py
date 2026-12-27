"""Fixes for card scripts taken from ProjectIgnis/CardScripts (engine/runtime is not in git, so they are kept here).

  python tools/patch_scripts.py [script folder ...]     # default: engine/runtime/script

tools/build_goat_pool.py applies them after copying the scripts. Applying them twice changes nothing.

A fix is written `fix(card id, (old text, new text), ...)`, with the reason in a comment above it; the first argument may also
be a list of cards that share the same lines. Every old text must stand exactly once in the script. More than one fix may
touch the same card (they are applied in the order of this file). In Journey a player can have more than three copies of a
card, decks are small and LP go from 1000 to a million, so "up to 2" and the like must be counted by the script itself.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT = os.path.join(HERE, "..", "engine", "runtime", "script")

# Toon monsters of Level 4 or lower: the summon was offered with five monsters on the field and then did nothing, so a
# bot took it again and again and the duel stood still. A Level 5 one asked for no Tribute.
TOON = [
    ("\treturn amt==0 or Duel.CheckReleaseGroup(",
     "\tif amt==0 then return Duel.GetLocationCount(tp,LOCATION_MZONE)>0 end\n\treturn Duel.CheckReleaseGroup("),
    ("(lv>6 and 2) or (lv>5 and 1) or 0", "(lv>6 and 2) or (lv>4 and 1) or 0"),
]
PATCHES = {}  # card id -> [(old text, new text), ...]


def fix(cards, *edits):
    for code in [cards] if isinstance(cards, int) else cards:
        PATCHES.setdefault(code, []).extend(edits)


fix([65458948, 53183600, 91842653], *TOON)

# ---------------- cards that search, summon or count copies by name (any id)

# Giant Germ, Nimble Momonga: "up to 2" was left to the limit of three copies per deck, which a Journey deck does not have
# (five Germs came at once). And the summon ("you can also") hung on the damage or the LP: none at full LP in Journey.
fix([95178994, 22567609], ("\t\tif ft<=0 then return end\n", "\t\tif ft<=0 then return end\n\t\tif ft>2 then ft=2 end\n"))
fix(95178994, ("\tif Duel.Damage(1-tp,500,REASON_EFFECT)>0 then\n", "\tDuel.Damage(1-tp,500,REASON_EFFECT)\n\tif Duel.GetLP(1-tp)>0 then\n"))
fix(22567609, ("\tif Duel.Recover(tp,1000,REASON_EFFECT)>0 then\n", "\tDuel.Recover(tp,1000,REASON_EFFECT)\n\tdo\n"))
# Delta Attacker: "the 3 Normal Monsters", but with 4 or 5 of one name all of them could attack directly.
fix(39719977, ("\tlocal tc=g:GetFirst()\n\tfor tc in aux.Next(g) do\n", """\tif #g>3 then
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_FACEUP)
		g=g:Select(tp,3,3,nil)
	end
	for tc in aux.Next(g) do
"""))
# "7": with a fourth one (after Imperial Order, or two at once) "exactly 3" was never true again and they stayed for good.
fix(67048711, ("\tif Duel.GetMatchingGroupCount(s.filter,tp,LOCATION_SZONE,0,nil)==3 then\n\t\tDuel.RaiseSingleEvent(",
               "\tif Duel.GetMatchingGroupCount(s.filter,tp,LOCATION_SZONE,0,nil)>=3 then\n\t\tDuel.RaiseSingleEvent("),
    ("\tif Duel.GetMatchingGroupCount(s.filter,tp,LOCATION_SZONE,0,nil)==3 then\n\t\tDuel.Draw(",
     "\tif Duel.GetMatchingGroupCount(s.filter,tp,LOCATION_SZONE,0,nil)>=3 then\n\t\tDuel.Draw("))
# Gaia Soul the Combustible Collective: "once per turn" was missing, it could take every Pyro monster two by two.
fix(51355346, ("\te1:SetRange(LOCATION_MZONE)\n\te1:SetCost(s.atkcost)", "\te1:SetRange(LOCATION_MZONE)\n\te1:SetCountLimit(1)\n\te1:SetCost(s.atkcost)"))
# Dimension Jar: whether the turn player can banish was asked for the other player (my own Kycoo stopped me).
fix(73414375, ("IsExistingTarget(s.rmfilter,p,0,LOCATION_MZONE|LOCATION_GRAVE,1,nil,1-p)", "IsExistingTarget(s.rmfilter,p,0,LOCATION_MZONE|LOCATION_GRAVE,1,nil,p)"))

# ---------------- cards 0-270 of the pool (303660 ... 19153634)

# Trap of Board Eraser: could also be used when only the opponent takes the damage (it then cost them a card for nothing).
fix(3055837, ("\tif ex then return true end\n", "\tif ex and (cp==tp or cp==PLAYER_ALL) then return true end\n"),
    ("""\tif not ex then return false end
	if cp~=PLAYER_ALL then return Duel.IsPlayerAffectedByEffect(cp,EFFECT_REVERSE_RECOVER)
	else return Duel.IsPlayerAffectedByEffect(0,EFFECT_REVERSE_RECOVER)
		or Duel.IsPlayerAffectedByEffect(1,EFFECT_REVERSE_RECOVER)
	end
""", "\treturn ex and (cp==tp or cp==PLAYER_ALL) and Duel.IsPlayerAffectedByEffect(tp,EFFECT_REVERSE_RECOVER)\n"))
# Yata-Garasu: damage dealt in the opponent's turn (they attacked into it) skipped nothing: the effect ended with that turn.
fix(3078576, ("\te1:SetReset(RESET_PHASE|PHASE_END|RESET_OPPO_TURN)\n", """\tlocal ct=1
	if Duel.IsTurnPlayer(1-tp) then
		local turn=Duel.GetTurnCount()
		e1:SetCondition(function() return Duel.GetTurnCount()~=turn end)
		ct=2
	end
	e1:SetReset(RESET_PHASE|PHASE_END|RESET_OPPO_TURN,ct)
"""))
# Thousand Energy: a monster that survives the End Phase kept +1000 for good; the text says until the End Phase.
fix(5703682, ("\t\te1:SetReset(RESET_EVENT|RESETS_STANDARD)", "\t\te1:SetReset(RESETS_STANDARD_PHASE_END)"),
    ("\t\te2:SetReset(RESET_EVENT|RESETS_STANDARD)", "\t\te2:SetReset(RESETS_STANDARD_PHASE_END)"))
# Mazera DeVille: the opponent discarded even when only the opponent has Pandemonium.
fix(6133894, ("\tif Duel.IsEnvironment(94585852) then\n", "\tif Duel.IsEnvironment(94585852,tp) then\n"))
# Major Riot: only monsters of Level 4 or lower came back; the text has no such limit.
fix(9074847, ("return c:GetLevel()<=4 and c:IsSummonableCard() and c:IsCanBeSpecialSummoned(e,0,tp,false,false)",
              "return c:IsCanBeSpecialSummoned(e,0,tp,false,false,POS_FACEDOWN_DEFENSE)"))
# Good Goblin Housekeeping: could be used with fewer cards in the Deck than it draws, which loses the duel.
fix(9744376, ("return Duel.IsPlayerCanDraw(tp,1) end", "return Duel.IsPlayerCanDraw(tp,1+Duel.GetMatchingGroupCount(Card.IsCode,tp,LOCATION_GRAVE,0,nil,id)) end"))
# Curse of Fiend: "during your Standby Phase", but it had to be Set a turn before.
fix(12470447, ("Duel.IsTurnPlayer(e:GetHandlerPlayer()) and e:GetHandler():IsLocation(LOCATION_SZONE) and", "Duel.IsTurnPlayer(e:GetHandlerPlayer()) and"))
# Big Eye: asked for a number and then sorted 5 cards all the same.
fix(16768387, ("Duel.SortDecktop(tp,tp,ct)", "Duel.SortDecktop(tp,tp,ac)"))
# Ancient Telescope: "see the top 5 cards", but it asked for a "Level" from 1 to 5.
fix(17092736, ("\tlocal ac=Duel.AnnounceLevel(p,1,ct)\n\tlocal g=Duel.GetDecktopGroup(1-p,ac)", "\tlocal g=Duel.GetDecktopGroup(1-p,ct)"))
# Wall of Revealing Light: one choice per 1000 LP. The engine counts the choices in one byte: with 256000 LP (endless tower) the
# window was empty and the duel stood still. Beyond 100000 the steps grow; there are never more than 250 choices.
fix(17078030, ("\tfor i=1,math.floor((lp)/1000) do t[i]=i*1000 end\n", """\tfor _,step in ipairs({{1000,100000},{10000,1000000},{1000000,60000000}}) do
		for v=(t[#t] or 0)//step[1]*step[1]+step[1],math.min(lp,step[2]),step[1] do t[#t+1]=v end
	end
"""))

# ---------------- cards 271-541

# Ultimate Obedient Fiend: a Lua error at every direct attack (there is no battle target).
fix(32240937, ("\tif bc:IsType(TYPE_EFFECT)", "\tif bc and bc:IsType(TYPE_EFFECT)"))
# The First Sarcophagus: the opponent's Second/Third leaving the field took mine along; mine going to the hand or the Deck did
# not count as leaving; and a First that went to the hand, the Deck or was banished was moved on to the GY.
fix(31076103, ("eg:IsExists(aux.FaceupFilter(Card.IsCode,4081094,78697395),1,nil)",
               "eg:IsExists(function(c) return c:IsCode(4081094,78697395) and c:IsPreviousPosition(POS_FACEUP) and c:IsPreviousControler(tp) end,1,nil)"),
    ("tp,LOCATION_ONFIELD,0,nil):Merge(e:GetHandler())\n",
     "tp,LOCATION_ONFIELD,0,nil)\n\tif e:GetHandler():IsOnField() then g:AddCard(e:GetHandler()) end\n"))
# Crimson Sentry: only waited for the next monster destroyed by battle; one that already was (Main Phase 2) counted for nothing.
fix(28358902, ("function s.operation(e,tp,eg,ep,ev,re,r,rp)\n", """function s.fallen(c,tp)
	return s.cfilter(c,tp) and c:GetTurnID()==Duel.GetTurnCount()
end
function s.operation(e,tp,eg,ep,ev,re,r,rp)
	if Duel.IsExistingMatchingCard(s.fallen,tp,LOCATION_GRAVE,0,1,nil,tp) then
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TODECK)
		Duel.SendtoDeck(Duel.SelectMatchingCard(tp,s.fallen,tp,LOCATION_GRAVE,0,1,1,nil,tp),nil,SEQ_DECKBOTTOM,REASON_EFFECT)
		return
	end
"""))
# Pumpking: "until your 4th turn", like Castle of Dark Illusions; it was raised a 5th time.
fix(29155212, ("GetFlagEffect(id)<=4", "GetFlagEffect(id)<4"))
# Last Turn: whether the monster can be Special Summoned was asked for the wrong player.
fix(28566710, ("Duel.SelectMatchingCard(1-tp,s.spfilter,1-tp,LOCATION_DECK,0,1,1,nil,e,tp)",
               "Duel.SelectMatchingCard(1-tp,s.spfilter,1-tp,LOCATION_DECK,0,1,1,nil,e,1-tp)"))
# Yado Karu: "in any order you desire", but no order was asked.
fix(29380133, ("\tDuel.SendtoDeck(g,nil,SEQ_DECKBOTTOM,REASON_EFFECT)\n", """\tDuel.SendtoDeck(g,nil,SEQ_DECKBOTTOM,REASON_EFFECT)
	local ct=Duel.GetOperatedGroup():FilterCount(function(c) return c:IsLocation(LOCATION_DECK) and c:IsControler(tp) end,nil)
	if ct>1 then Duel.SortDeckbottom(tp,tp,ct) end
"""))
# Disarmament: Set Equip Spells were destroyed too (and the card told that one of them is Set).
fix(20727787, ("return c:IsType(TYPE_EQUIP)", "return c:IsFaceup() and c:IsType(TYPE_EQUIP)"))
# Triangle Power: a monster that changed sides kept +2000 for good; the text says until the End Phase.
fix(32298781, ("e1:SetReset(RESET_EVENT|RESETS_STANDARD)", "e1:SetReset(RESETS_STANDARD_PHASE_END)"),
    ("e2:SetReset(RESET_EVENT|RESETS_STANDARD)", "e2:SetReset(RESETS_STANDARD_PHASE_END)"))
# Nutrient Z: "only during your opponent's Damage Step", but it could be used in the own turn.
fix(29389368, ("return Duel.GetBattleDamage(tp)>=2000", "return Duel.IsTurnPlayer(1-tp) and Duel.GetBattleDamage(tp)>=2000"))
# Ring of Magnetism: a Lua error when another card asked whether the Ring in the GY fits a monster.
fix(20436034, ("\t\t\tand not e:GetHandler():GetEquipTarget():IsImmuneToEffect(e)\n",
               "\t\t\tand not (e:GetHandler():GetEquipTarget() and e:GetHandler():GetEquipTarget():IsImmuneToEffect(e))\n"))
# Cyber Jar: the monsters it Sets were never shuffled when both players had one (the engine shuffles one side at a time).
fix(34124316, ("""\tlocal fg=Duel.GetMatchingGroup(Card.IsFacedown,tp,LOCATION_MZONE,LOCATION_MZONE,nil)
	Duel.ShuffleSetCard(fg)
""", """\tfor sp=0,1 do
		local fg=Duel.GetMatchingGroup(Card.IsFacedown,sp,LOCATION_MZONE,0,nil)
		if #fg>1 then Duel.ShuffleSetCard(fg) end
	end
"""))
# Dimensionhole: the closed zone was opened only after the monster was back, so with the other four zones full it went to the GY.
# The effect that closes the zone is gone when the monster is no longer banished (another card took it): nothing returns then.
fix(22959079, ("\t\tDuel.RegisterEffect(e2,tp)\n", "\t\tDuel.RegisterEffect(e2,tp)\n\t\te1:SetLabelObject(e2)\n"),
    ("\tDuel.ReturnToField(e:GetLabelObject())\n",
     "\tif e:GetLabelObject():IsDeleted() then return end\n\tlocal tc=e:GetLabelObject():GetLabelObject()\n\te:GetLabelObject():Reset()\n\tDuel.AdjustInstantly()\n\tDuel.ReturnToField(tc)\n"))
# Double Spell: with three or more Double Spells in the opponent's GY each one asked all the others whether it could be used, without
# end: the duel froze as soon as the hand was looked at. While one is being asked, no other one counts.
fix(24096228, ("function s.filter1(c,e,tp,eg,ep,ev,re,r,rp)\n\tlocal te=c:CheckActivateEffect(false,false,false)\n", """function s.usable(c)
	if not c:IsCode(id) then return c:CheckActivateEffect(false,false,false) end
	if s.asking then return nil end
	s.asking=true
	local te=c:CheckActivateEffect(false,false,false)
	s.asking=false
	return te
end
function s.filter1(c,e,tp,eg,ep,ev,re,r,rp)
	local te=s.usable(c)
"""), ("function s.filter2(c,e,tp,eg,ep,ev,re,r,rp)\n\tlocal te=c:CheckActivateEffect(false,false,false)\n", "function s.filter2(c,e,tp,eg,ep,ev,re,r,rp)\n\tlocal te=s.usable(c)\n"))
# Falling Down: could be used without a free zone for the monster, which then went to the GY together with the card.
fix(32919136, ("aux.AddEquipProcedure(c,1,Card.IsControlerCanBeChanged,", "aux.AddEquipProcedure(c,1,function(tc) return tc:IsControlerCanBeChanged() end,"))
# Gamble: with more than 5 cards in hand when it resolves, "draw until you have 5" was a negative number: the whole Deck.
fix(37313786, ("\t\tDuel.Draw(tp,5-gc,REASON_EFFECT)", "\t\tif gc<5 then Duel.Draw(tp,5-gc,REASON_EFFECT) end"))
# Michizure: could not be used when the monster fell in battle.
fix(37580756, ("e1:SetProperty(EFFECT_FLAG_CARD_TARGET)", "e1:SetProperty(EFFECT_FLAG_CARD_TARGET+EFFECT_FLAG_DAMAGE_STEP)"))
fix(38369349, *TOON)
# Manga Ryu-Ran: "cannot attack the turn it is Summoned" for every kind of Summon, as on the other Toon monsters.
fix(38369349, ("\te7:SetOperation(s.atklimit)\n\tc:RegisterEffect(e7)\n", """\te7:SetOperation(s.atklimit)
	c:RegisterEffect(e7)
	local e7a=e7:Clone()
	e7a:SetCode(EVENT_SUMMON_SUCCESS)
	c:RegisterEffect(e7a)
	local e7b=e7:Clone()
	e7b:SetCode(EVENT_FLIP_SUMMON_SUCCESS)
	c:RegisterEffect(e7b)
"""))

# ---------------- cards 542-812

# Narrow Pass: activated a second time, the opponent's Normal Summons of the first time still counted.
fix(40172183, ("\ts[e:GetHandler()][tp]=0\n", "\ts[e:GetHandler()][0]=0\n\ts[e:GetHandler()][1]=0\n"))
# The Puppet Magic of Dark Ruler: "face-up monsters you control", but Set ones could be banished too.
fix(40703393, ("\treturn c:GetLevel()>0 and c:IsAbleToRemove()\n", "\treturn c:IsFaceup() and c:GetLevel()>0 and c:IsAbleToRemove()\n"))
# Mirage of Nightmare: discarded the number it wanted to draw, also when nothing could be drawn.
fix(41482598, ("\t\tDuel.Draw(tp,4-ht,REASON_EFFECT)\n\t\te:GetLabelObject():SetLabel(4-ht)\n", "\t\te:GetLabelObject():SetLabel(Duel.Draw(tp,4-ht,REASON_EFFECT))\n"))
# Bark of Dark Ruler: never more than 5000 LP could be paid, which is nothing against the ATK of a late journey. The steps grow
# because the engine counts the choices in one byte.
fix(41925941, ("\tif maxc>5000 then maxc=5000 end\n", ""),
    ("\tfor i=1,maxc/100 do\n\t\tt[i]=i*100\n\tend\n", """\tfor _,step in ipairs({{100,10000},{1000,100000},{50000,5000000}}) do
		for v=(t[#t] or 0)//step[1]*step[1]+step[1],math.min(maxc,step[2]),step[1] do t[#t+1]=v end
	end
	if t[#t]<maxc then t[#t+1]=maxc end
"""))
# Gora Turtle of Illusion: "negate the effect", but the opponent's card was destroyed too.
fix(42868711, ("""\t--self destroy
	local e3=Effect.CreateEffect(c)
	e3:SetType(EFFECT_TYPE_FIELD)
	e3:SetCode(EFFECT_SELF_DESTROY)
	e3:SetRange(LOCATION_MZONE)
	e3:SetTargetRange(LOCATION_SZONE,LOCATION_SZONE)
	e3:SetTarget(s.distg)
	c:RegisterEffect(e3)
""", ""), ("\t\tif Duel.NegateEffect(ev) and re:GetHandler():IsRelateToEffect(re) then\n\t\t\tDuel.Destroy(re:GetHandler(),REASON_EFFECT)\n\t\tend\n", "\t\tDuel.NegateEffect(ev)\n"))
# Twin-Headed Behemoth: with a full field the effect was offered, did nothing and was used up for the whole duel.
fix(43586926, ("\tif chk==0 then return true end\n", "\tif chk==0 then return Duel.GetLocationCount(tp,LOCATION_MZONE)>0 end\n"))
# Fusilier Dragon: "halved", but it was always 1400/1000, also for a modified one.
fix(51632798, ("\te1:SetValue(1400)\n", "\te1:SetValue(c:GetTextAttack()//2)\n"), ("\te2:SetValue(1000)\n", "\te2:SetValue(c:GetTextDefense()//2)\n"))
# The Light/Dark/Earth - Hex-Sealed Fusion: with two Fusion Monsters of one name (one of them modified) not the chosen one came.
fix([15717011, 52101615, 88696724], ("\te:SetLabel(g:GetFirst():GetCode())\n", "\te:SetLabel(g:GetFirst():GetCode())\n\te:SetLabelObject(g:GetFirst())\n"),
    ("\tlocal tc=Duel.GetFirstMatchingCard(", """\tlocal sc=e:GetLabelObject()
	local tc=sc and sc:IsLocation(LOCATION_EXTRA) and sc:IsControler(tp) and s.filter2(sc,e,tp,code,rp) and sc or Duel.GetFirstMatchingCard("""))
# Mind Wipe: it looked at my own hand instead of the opponent's, so it could not be used as the last card in hand.
fix(52817046, ("Duel.IsExistingMatchingCard(Card.IsAbleToDeck,tp,LOCATION_HAND,0,1,e:GetHandler())", "Duel.IsExistingMatchingCard(Card.IsAbleToDeck,tp,0,LOCATION_HAND,1,nil)"),
    ("CATEGORY_TODECK,nil,1,tp,LOCATION_HAND", "CATEGORY_TODECK,nil,1,1-tp,LOCATION_HAND"), ("CATEGORY_DRAW,nil,0,tp,1", "CATEGORY_DRAW,nil,0,1-tp,1"))
# Harpie Lady 3: a monster that attacked it was stopped for one turn, not for two.
fix(54415063, ("\te1:SetReset(RESETS_STANDARD_PHASE_END|RESET_SELF_TURN,2)\n", """\tlocal turn=Duel.GetTurnCount()
	e1:SetCondition(function() return Duel.GetTurnCount()~=turn end)
	e1:SetReset(RESETS_STANDARD_PHASE_END|RESET_SELF_TURN,Duel.IsTurnPlayer(bc:GetControler()) and 3 or 2)
"""))
# Shadow of Eyes: "target 1 of those Set monsters", but all that were Set at once were turned, my own too.
fix(58621589, ("function s.target(e,", """function s.choose(g,tp)
	if #g>1 then
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_POSCHANGE)
		g=g:Select(tp,1,1,nil)
	end
	Duel.SetTargetCard(g)
	Duel.SetOperationInfo(0,CATEGORY_POSITION,g,1,0,0)
end
function s.target(e,"""),
    *[("eg:IsExists(s.filter%d,1,nil,tp) end\n\tDuel.SetTargetCard(eg)\n\tDuel.SetOperationInfo(0,CATEGORY_POSITION,eg,#eg,0,0)\n" % i,
       "eg:IsExists(s.filter%d,1,nil,tp) end\n\ts.choose(eg:Filter(s.filter%d,nil,tp),tp)\n" % (i, i)) for i in (1, 2)])

# ---------------- cards 813-1083

# Cold Wave: "cannot play or Set" - the effects of Spells/Traps that already lie face-up were stopped as well.
fix(60682203, ("return re:IsSpellTrapEffect()", "return re:IsSpellTrapEffect() and re:IsHasType(EFFECT_TYPE_ACTIVATE)"))
# Sword of Dragon's Soul: "at the end of that Battle Phase", not right after the battle (the Dragon can still be attacked or attack).
fix(61405855, ("\t\tDuel.Destroy(bc,REASON_EFFECT)\n", "\t\taux.DelayedOperation(bc,PHASE_BATTLE,id,e,tp,function(g) Duel.Destroy(g,REASON_EFFECT) end)\n"))
# Nobleman-Eater Bug: when one target had left, both were destroyed all the same (a card in the hand too).
fix(65878864, ("\tDuel.Destroy(g,REASON_EFFECT)", "\tDuel.Destroy(sg,REASON_EFFECT)"))
# Fiend Skull Dragon: "and if you do, destroy that Trap Card" was missing; a Continuous Trap stayed and even held the Dragon.
fix(66235877, ("""\t\t\tDuel.NegateEffect(ev)
\t\tend
""", """\t\t\tif Duel.NegateEffect(ev) and re:GetHandler():IsRelateToEffect(re) then Duel.Destroy(re:GetHandler(),REASON_EFFECT) end
\t\tend
"""))
# The Law of the Normal: both players had to hold a card besides it; the text only asks for the five monsters.
fix(66926224, ("""Duel.IsExistingMatchingCard(nil,tp,LOCATION_HAND,0,1,c)
\t\tand Duel.GetFieldGroupCount(tp,0,LOCATION_HAND)>0
\t\tand Duel.IsExistingMatchingCard(""", """Duel.IsExistingMatchingCard(nil,tp,LOCATION_HAND,LOCATION_HAND,1,c)
\t\tor Duel.IsExistingMatchingCard("""))
# Mucus Yolk: "each time" - two hits in one turn (modifiers allow it) raised it only once.
fix(70307656, ("\t\te1:SetValue(1000)\n", "\t\te1:SetValue(1000*c:GetFlagEffect(id))\n"))
# Serpentine Princess: returned from the opponent's field while mine is full, the chosen monster went to the GY.
fix(71829750, ("function s.spop(e,tp,eg,ep,ev,re,r,rp)\n", "function s.spop(e,tp,eg,ep,ev,re,r,rp)\n\tif Duel.GetLocationCount(tp,LOCATION_MZONE)<=0 then return end\n"))

# ---------------- cards 1084-1355

# Obelisk, Slifer: "no cards or effects when it is Normal Summoned" also stopped the modifiers on the card itself (Impact, Scout,
# Regal Entrance ...). Only its own effects are let through, as Ra does it.
fix([10000000, 10000020], ("Duel.SetChainLimitTillChainEnd(aux.FALSE)",
                           "local c=e:GetHandler()\n\tDuel.SetChainLimitTillChainEnd(function(re) return re:GetHandler()==c end)"))
# Firebird: a Winged Beast destroyed by battle was looked at without the player (Lua error, no +500 ATK).
fix(87473172, ("s.cfilter2(Duel.GetAttacker()) or s.cfilter2(Duel.GetAttackTarget())",
               "s.cfilter2(Duel.GetAttacker(),tp) or s.cfilter2(Duel.GetAttackTarget(),tp)"))
# The Stern Mystic: "all face-down cards on the field": mine were not shown to the opponent, and with only mine there it did nothing.
fix(87557188, ("Duel.IsExistingMatchingCard(Card.IsFacedown,tp,0,LOCATION_ONFIELD,1,nil)", "Duel.IsExistingMatchingCard(Card.IsFacedown,tp,LOCATION_ONFIELD,LOCATION_ONFIELD,1,nil)"),
    ("\tlocal g=Duel.GetMatchingGroup(Card.IsFacedown,tp,0,LOCATION_ONFIELD,nil)\n\tif #g>0 then\n\t\tDuel.ConfirmCards(tp,g)\n\tend",
     "\tfor p=0,1 do\n\t\tlocal g=Duel.GetMatchingGroup(Card.IsFacedown,p,0,LOCATION_ONFIELD,nil)\n\t\tif #g>0 then Duel.ConfirmCards(p,g) end\n\tend"))
# Diffusion Wave-Motion: "If your opponent controls a monster"; 1000 LP were paid for nothing on an empty field.
fix(87880531, ("return Duel.IsAbleToEnterBP()", "return Duel.IsAbleToEnterBP() and Duel.GetFieldGroupCount(tp,0,LOCATION_MZONE)>0"))
# Drill Bug: "you can".
fix(88733579, ("EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_F", "EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O"))
# Abyssal Designator: when the opponent has no such monster, the opponent shows hand and Deck, not the player who used the card.
fix(89801755, ("Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TOGRAVE)", "Duel.Hint(HINT_SELECTMSG,p,HINTMSG_TOGRAVE)"), ("Duel.GoatConfirm(tp,", "Duel.GoatConfirm(p,"))
# Monster Recovery as the only card in the hand could be used and then did nothing: the hand is counted without it.
fix(93108433, ("Duel.GetFieldGroupCount(tp,LOCATION_HAND,0)>0", "Duel.IsExistingMatchingCard(aux.TRUE,tp,LOCATION_HAND,0,1,e:GetHandler())"))
# Morale Boost: "Equip Spell Card"; an equipped Trap (Kunai with Chain, Metalmorph ...) counted too.
fix(93671934, ("\te:SetLabel(eg:GetFirst():GetControler())\n\treturn true", "\te:SetLabel(eg:GetFirst():GetControler())\n\treturn eg:GetFirst():IsSpell()"),
    ("return c:GetEquipTarget()~=nil or c:IsReason(REASON_LOST_TARGET)", "return (c:GetEquipTarget()~=nil or c:IsReason(REASON_LOST_TARGET)) and c:GetPreviousTypeOnField()&TYPE_SPELL~=0"))
# Battle-Scarred: "If that monster leaves the field, destroy this card", not only when it is destroyed.
fix(94463200, ("return tc and eg:IsContains(tc) and tc:IsReason(REASON_DESTROY)", "return tc and eg:IsContains(tc)"))
# The Secret of the Bandit: the card is discarded by an effect (it was no discard: cards that wait for one did nothing).
fix(99351431, ("REASON_EFFECT+REASON_COST", "REASON_EFFECT+REASON_DISCARD"), ("CATEGORY_HANDES,nil,0,tp,1", "CATEGORY_HANDES,nil,0,1-tp,1"))


def apply(text, old, new):
    """The text with this edit, unchanged if it is already there, None if the script is not the one the edit was made for."""
    done = new in text if old in new else old not in text
    if done:
        return text if new in text else None
    return text.replace(old, new) if text.count(old) == 1 else None


def patch(folder):
    changed = 0
    for code, edits in PATCHES.items():
        path = os.path.join(folder, f"c{code}.lua")
        if not os.path.exists(path):
            print("  not there:", path)
            continue
        with open(path, encoding="utf-8", newline="") as f:
            old = text = f.read()
        nl = "\r\n" if "\r\n" in text else "\n"
        text = text.replace("\r\n", "\n")
        for a, b in edits:
            edited = apply(text, a, b)
            if edited is None:
                raise SystemExit(f"{path}: the script changed, look at this patch again: {a!r}")
            text = edited
        text = text.replace("\n", nl)
        if text != old:
            with open(path, "w", encoding="utf-8", newline="") as f:
                f.write(text)
            changed += 1
    print(f"{changed} scripts patched in {folder}")


if __name__ == "__main__":
    for d in sys.argv[1:] or [DEFAULT]:
        patch(d)
