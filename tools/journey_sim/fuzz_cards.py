#!/usr/bin/env python3
"""Random play around one card of the pool at a time (fuzz.py plays Journey decks): looks for Lua errors, freezes and crashes.

  GOAT_SIM_LOCAL=1 python tools/journey_sim/fuzz_cards.py [first index] [last index] [duels per card] [first seed]

The card lies in the hands, on the field, in the GY and in the Deck, with the cards its text names around it and random ones
besides. Index = place among the cards with a script, sorted by id (0-1355). 135 cards x 10 duels take a minute.
A "nil value (local 'tc')" in an operation is harmless: a Token that was the target is gone, nothing would happen either way.
"""
import collections
import json
import os
import random
import re
import sys

from journey_sim import Case, run_cases, ROOT, HAND, MZONE, SZONE, GRAVE, REMOVED, EXTRA, ATTACK, DEFENSE, SET

args = [int(x) for x in sys.argv[1:]]
with open(os.path.join(ROOT, "data", "catalog.json"), encoding="utf-8") as f:
    CARDS = json.load(f)["cards"]
POOL = sorted((c for c in CARDS if os.path.exists(os.path.join(ROOT, "engine", "runtime", "script", f"c{c['id']}.lua"))), key=lambda c: c["id"])
first, last, duels, seed0 = args + [0, len(POOL) - 1, 3, 0][len(args):]
NAMES = {c["name_en"]: c for c in CARDS}


def monster(c):
    return "Monster" in c["ygopro_type"]


def fusion(c):
    return "Fusion" in c["ygopro_type"]


MAIN = [c for c in CARDS if monster(c) and not fusion(c) and "Ritual" not in c["ygopro_type"]]
SPELLS = [c for c in POOL if not monster(c)]
FACEUP = [c for c in SPELLS if "quip" not in c["desc_en"]]  # an Equip Card without a monster cannot lie there
FUSIONS = [c for c in CARDS if fusion(c)]


def duel(index, seed):
    card, r = POOL[index], random.Random(index * 100 + seed)
    near = [NAMES[q] for q in re.findall(r'"([^"]+)"', card["desc_en"]) if q in NAMES and NAMES[q] is not card]
    near += [c for c in POOL if f'"{card["name_en"]}"' in c["desc_en"] and c is not card][:6]
    cards, decks = [], []
    for p in (0, 1):
        room = {MZONE: 4, SZONE: 4}

        def put(c, loc, pos=1):
            loc = EXTRA if fusion(c) and loc == HAND else loc
            if loc in room:
                room[loc] -= 1
                if room[loc] < 0:
                    return
            cards.append((p, c["id"], loc, pos))

        if p == 0 or r.random() < .5:
            put(card, HAND)
            put(card, HAND)
            put(card, *((MZONE, r.choice((ATTACK, ATTACK, SET, DEFENSE))) if monster(card) else (SZONE, SET)))
            if r.random() < .5:
                put(card, GRAVE)
        for c in near:
            put(c, r.choice((HAND, HAND, GRAVE)))
            if monster(c) and r.random() < .6:
                put(c, MZONE, ATTACK)
            if not monster(c) and r.random() < .4:
                put(c, SZONE, r.choice((SET, ATTACK)) if c in FACEUP else SET)
        deck = [c["id"] for c in [*near, card] if not fusion(c)] * 2 + [c["id"] for c in r.choices(MAIN, k=8) + r.choices(SPELLS, k=8)]
        r.shuffle(deck)
        decks.append(deck)
        for c in r.choices(MAIN, k=3):
            put(c, GRAVE)
        for c in r.choices(MAIN, k=2):
            put(c, MZONE, r.choice((ATTACK, SET, DEFENSE)))
        put(r.choice(SPELLS), SZONE, SET)
        if r.random() < .3:
            put(r.choice(FACEUP), SZONE, ATTACK)
        for c in r.choices(FUSIONS, k=2):
            put(c, EXTRA)
        put(r.choice(MAIN), REMOVED)
    lp = r.choice(((8000, 8000), (1000, 30000), (200000, 200000)))
    return Case(f"{index} {card['id']} {card['name_en']}, seed {seed}", "", cards, decks=decks, seed=index * 100 + seed + 1,
                mode="random", prompts=500, lp=lp, hand=(3, 3))


cases = [duel(i, seed0 + k) for i in range(first, last + 1) for k in range(duels)]
errors, where, bad = collections.Counter(), {}, 0
for i in range(0, len(cases), 600):
    for case, lines in run_cases(cases[i:i + 600]):
        found = [ln for ln in lines if ln.startswith("ERR ")]
        end = next((ln for ln in lines if ln.startswith("END ")), "END crashed")
        if end.split()[1] in ("crashed", "hang"):
            found.append(end)
        bad += bool(found)
        for ln in found:
            errors[ln] += 1
            where.setdefault(ln, case.name)
for ln, n in errors.most_common():
    print(f"{n} x {ln[:300]}   first in: {where[ln]}")
print(f"{len(cases) - bad}/{len(cases)} duels without errors")
sys.exit(1 if bad else 0)
