#!/usr/bin/env python3
"""Random duels with cards of the whole pool, each with up to ten modifiers: looks for Lua errors, crashes, hangs and endless loops.

  python tools/journey_sim/fuzz_mods.py [count] [seed] [modifier ids, comma separated, or ""] [sigils per side]
"""
import json
import os
import subprocess
import sys

from journey_sim import Case, run_cases, ROOT

count = sys.argv[1] if len(sys.argv) > 1 else "24"
seed = int(sys.argv[2]) if len(sys.argv) > 2 else 1
raw = subprocess.run(["node", "--no-warnings", os.path.join("tools", "journey_sim", "gen_modfuzz.ts"), count, str(seed), *sys.argv[3:5]], cwd=ROOT,
                     capture_output=True, text=True, encoding="utf-8", check=True).stdout
duels = json.loads(raw[raw.index("["):])
NAMES = {c["id"]: c["name_en"] for c in json.load(open(os.path.join(ROOT, "data", "catalog.json"), encoding="utf-8"))["cards"]}
cases = [Case(f"duel {d['n']}", "", variants=[(v["base"], [tuple(m) for m in v["mods"]]) for v in d["variants"]], decks=[d["deck0"], d["deck1"]], rules0=d["rules0"], rules1=d["rules1"],
              hand=(5, 5), seed=seed * 1000 + d["n"], mode="random", prompts=2500, lp=(40000, 40000)) for d in duels]


def names(case, text):
    for i, (base, mods) in enumerate(case.variants, start=1):
        text = text.replace(str(1_900_000_000 + i), f"{NAMES[base]}{mods}")
    for i, rule in enumerate([*case.rules[0], *case.rules[1]], start=1):
        text = text.replace(str(1_950_000_000 + i), f"sigil {rule[0]} {rule[1]}")
    return text


bad = breaks = 0
ends = {}
for case, lines in run_cases(cases):
    errs = sorted({ln for ln in lines if ln.startswith("ERR ") or "Journey: unknown" in ln})
    cut = sorted({ln for ln in lines if ln.startswith("BREAK ")})
    end = next((ln for ln in lines if ln.startswith("END ")), "END crashed")
    ends[end.split()[1]] = ends.get(end.split()[1], 0) + 1
    for ln in cut:
        breaks += 1
        print(case.name, names(case, ln)[:400])
    if errs or end.startswith(("END crashed", "END hang")):
        bad += 1
        print("FAIL", case.name, end)
        for ln in errs[:6]:
            print("    ", names(case, ln)[:600])
print(f"{len(cases) - bad}/{len(cases)} duels without errors, {breaks} loops cut, {ends}")
sys.exit(1 if bad else 0)
