#!/usr/bin/env python3
"""Random duels with real Journey decks (mods, debuffs, sigils on both sides): looks for Lua errors and crashes.

  python tools/journey_sim/fuzz.py [count] [runtime]

A duel is random play until the prompt limit; it fails on any ERR line or a crash.
"""
import json
import os
import subprocess
import sys

from journey_sim import Case, run_cases, ROOT

count = int(sys.argv[1]) if len(sys.argv) > 1 else 24
# "runtime": the player always has Legacy and Blessing (mods handed out during the duel)
extra = sys.argv[2:3]
raw = subprocess.run(["node", os.path.join("tools", "journey_sim", "gen_payloads.ts"), str(count), *extra], cwd=ROOT,
                     capture_output=True, text=True, encoding="utf-8", check=True).stdout
payloads = json.loads(raw[raw.index("["):])
cases = []
for p in payloads:
    variants = [(v["base"], [(m, val) for m, val in v["mods"]]) for v in p["variants"]]
    assert [v["code"] for v in p["variants"]] == [1_900_000_000 + i for i in range(1, len(variants) + 1)]
    cases.append(Case(f"fuzz {p['seed']} {p['enemy']}", "", variants=variants, rules0=p["rules0"], rules1=p["rules1"],
                      decks=[p["deck0"], p["deck1"]], seed=p["seed"] + 1, mode="random", prompts=1500, lp=(4000, 6000)))
bad = 0
for case, lines in run_cases(cases):
    errs = [ln for ln in lines if ln.startswith("ERR ")]
    end = next((ln for ln in lines if ln.startswith("END ")), "END crashed")
    if errs or not end.startswith("END"):
        bad += 1
        print("FAIL", case.name, end)
        for ln in sorted(set(errs))[:6]:
            print("    ", ln[:300])
    else:
        print("ok  ", case.name, end)
print(f"{len(cases) - bad}/{len(cases)} duels without errors")
sys.exit(1 if bad else 0)
