#!/usr/bin/env python3
"""Every buff modifier handed out during a duel (sigils Legacy B50 / Blessing B51 use Journey.Grant):
it must register on a live card without a Lua error, show its hint, and survive a few turns of play.

  python tools/journey_sim/tests_grant.py [mod id ...]

The cards come from gen_grants.ts (up to 3 fitting cards per modifier).
"""
import json
import os
import subprocess
import sys

from journey_sim import Case, run_cases, report, ROOT, HAND, MZONE, ATTACK, SET

V1 = 1_900_000_001
raw = subprocess.run(["node", os.path.join("tools", "journey_sim", "gen_grants.ts")], cwd=ROOT,
                     capture_output=True, text=True, encoding="utf-8", check=True).stdout
grants = json.loads(raw[raw.index("["):])
with open(os.path.join(ROOT, "data", "journey", "modifiers.json"), encoding="utf-8") as f:
    ONCE = {m["id"] for m in json.load(f)["modifiers"] if m.get("once")}
wanted = set(sys.argv[1:])
cases = []
for g in grants:
    if wanted and g["mod"] not in wanted:
        continue
    loc, place = ("LOCATION_MZONE", (0, g["base"], MZONE, ATTACK)) if g["where"] != "spell" else ("LOCATION_HAND", (0, g["base"], HAND, SET))
    lua = ("T.run(function() Duel.LoadScript('journey_mods.lua') end)\n"
           f"T.run(function() T.check('granted', Journey.Grant(T.find(0,{loc},{g['base']}),V[1]), true) end)\n"
           f"T.run(function() T.check('twice only when it stacks', Journey.Grant(T.find(0,{loc},{g['base']}),V[1]), {str(g['mod'] not in ONCE).lower()}) end)\n"
           f"T.expect('hint', function() return T.find(0,{loc},{g['base']}):GetFlagEffect(V[1]) end, {1 if g['mod'] in ONCE else 2})\n"
           "T.pass()\nT.pass()\nT.battle()\nT.pass()\nT.pass()\nT.pass()\n"
           "T.expect('still running', function() return true end, true)\n")
    cases.append(Case(f"{g['mod']} on {g['base']}", lua, cards=[place, (1, 27288416, MZONE, ATTACK)], lp=(90000, 90000),
                      variants=[(g["base"], [(g["mod"], g["value"])])]))
sys.exit(1 if report(run_cases(cases)) else 0)
