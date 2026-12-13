"""Gold sigil and mods (2026-12-13) in the real engine: Golden Might (B53), Golden Card (gold_atk), Robber.

  python tools/journey_sim/tests_gold.py [case name ...]

The page sends Golden Might and Golden Card with their total for the gold held, so these tests give totals.
Robber reports its gold as a "JOURNEY_GOLD <n>" message; the tests count those messages in GOLD.
"""
import sys

from journey_sim import Case, run_cases, report, MZONE, ATTACK
from tests_mods import e, field, OX, SKULL, MOKEY, ELF, ATTACK_ON_MY_TURN

COUNT_GOLD = (
    "GOLD=0\n"
    "local _msg=Debug.Message\n"
    "Debug.Message=function(s) local n=tostring(s):match('^JOURNEY_GOLD (%d+)$') if n then GOLD=GOLD+tonumber(n) else _msg(s) end end\n"
)
MINE = (0, "v1", MZONE, ATTACK)
CASES = []


def mod(name, mod_id, v, lua, cards=(), base=OX):
    CASES.append(Case(name, lua, cards=[MINE, *cards], variants=[(base, [(mod_id, v)])]))


mod("gold_atk total", "gold_atk", 300, e("atk", "T.atk(0,V[1])", 2000))
mod("gold_atk zero", "gold_atk", 0, e("atk", "T.atk(0,V[1])", 1700))
mod("robber destroys", "robber", 25, COUNT_GOLD + ATTACK_ON_MY_TURN + e("mokey gone", "T.count(1,LOCATION_MZONE)", 0) + e("gold", "GOLD", 25),
    [field(1, MOKEY)])
mod("robber dies", "robber", 25, COUNT_GOLD + ATTACK_ON_MY_TURN + e("no gold", "GOLD", 0), [field(1, SKULL)])
mod("robber twice", "robber", 40,
    COUNT_GOLD + ATTACK_ON_MY_TURN + "T.run(function() T.field(1,%d) end)\n" % MOKEY + ATTACK_ON_MY_TURN + e("gold", "GOLD", 80),
    [field(1, MOKEY)])
CASES.append(Case("B53 aura", e("mine", "T.atk(0,%d)" % OX, 1900) + e("foe", "T.atk(1,%d)" % ELF, 800),
                  cards=[field(0, OX), field(1, ELF)], rules0=[("B53", 200)]))
CASES.append(Case("B53 zero", e("mine", "T.atk(0,%d)" % OX, 1700), cards=[field(0, OX)], rules0=[("B53", 0)]))

if __name__ == "__main__":
    wanted = sys.argv[1:]
    cases = [c for c in CASES if not wanted or c.name in wanted]
    sys.exit(1 if report(run_cases(cases)) else 0)
