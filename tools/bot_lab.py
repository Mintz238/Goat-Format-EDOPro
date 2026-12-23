#!/usr/bin/env python3
"""Every bot of the game has one deck and one plan of its own (engine/windbot/Game/AI/Decks/Bots*.cs). This lab lets
each of them duel, to see whether its plan works and to compare two builds.

  python tools/bot_lab.py run --tag t1 --games 24 [--bots Anzu,Marik] [--mode mirror|field] [--difficulty 10]
        [--bot <folder of the tested build>] [--vs <folder of the other build>] [--vs-names names.json] [--parallel 24]
  python tools/bot_lab.py report t1 [t2 ...]

mirror: the tested build plays the deck against the other build with the same deck (who plays it better?).
field:  both builds play the deck against the same four opponents with the same seeds (does it win more duels?).
--vs-names: {"Anzu": "GoatFairy", ...} when the other build knows the bot under another name.
"""
import argparse
import collections
import concurrent.futures
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import windbot_arena as arena  # noqa: E402

ROOT = arena.ROOT
FIELD = ["GoatControl", "EarthAggro", "Kaiba", "Bonz"]


def bots():
    """name -> deck file of every bot"""
    load = lambda p: json.load(open(os.path.join(ROOT, "data", *p.split("/")), encoding="utf-8"))
    decks = os.path.join(ROOT, "data", "bot_decks")
    out = {}
    for c in load("bot_deck_specs.json"):
        out[c["bot_ai"]] = os.path.join(decks, c["id"] + "_strict.ydk")
    for d in load("phantom_decks.json"):
        out[d["bot_ai"]] = os.path.join(decks, "phantom_" + d["id"] + "_strict.ydk")
    os.makedirs(os.path.join(arena.DATA, "decks"), exist_ok=True)
    for e in load("journey/enemies.json")["enemies"]:
        if e["bot_ai"] not in out:  # only the Journey has these
            path = os.path.join(arena.DATA, "decks", e["id"] + ".ydk")
            with open(path, "w", encoding="utf-8") as f:
                f.write("#main\n" + "\n".join(map(str, e["decks"]["full"])) + "\n#extra\n" + "\n".join(map(str, e.get("extra") or [])) + "\n!side\n")
            out[e["bot_ai"]] = path
    return out


def run(a):
    decks = bots()
    names = a.bots.split(",") if a.bots else list(decks)
    old = json.load(open(a.vs_names, encoding="utf-8")) if a.vs_names else {}
    other = lambda n: old.get(n, n)
    folder = lambda p: os.path.abspath(p) if p else None
    jobs = []
    for i in range(a.games):  # game by game, so a stopped run still has every bot
        for n in names:
            if a.mode == "mirror":
                jobs.append((n, "new", decks[n], decks[n], n, other(n), a.bot, a.vs, a.seed + i))
            else:
                foe = FIELD[i % len(FIELD)]
                for who, exe in (("new", a.bot), ("old", a.vs)):
                    jobs.append((n, who, decks[n], decks[foe], n if who == "new" else other(n), other(foe), exe, a.vs, a.seed + i))
    arena.write_tsv()
    out = os.path.join(arena.DATA, f"lab_{a.tag}.jsonl")
    t0, done = time.time(), 0

    def one(j):
        n, who, da, db, ea, eb, exe, vs, seed = j
        r = arena.play(da, db, seed, a.difficulty, ea, eb, timeout=200, bot_a=folder(exe), bot_b=folder(vs), difficulty_a=a.difficulty_a)
        r.update(bot=n, who=who, mode=a.mode)
        return r
    with open(out, "w", encoding="utf-8") as f, concurrent.futures.ThreadPoolExecutor(a.parallel) as pool:
        for fut in concurrent.futures.as_completed([pool.submit(one, j) for j in jobs]):
            f.write(json.dumps(fut.result(), ensure_ascii=False) + "\n")
            f.flush()
            done += 1
            if done % 100 == 0:
                print(f"  {done}/{len(jobs)}  {time.time() - t0:.0f}s", flush=True)
    report([a.tag])


def report(tags):
    for tag in tags:
        rows = [json.loads(line) for line in open(os.path.join(arena.DATA, f"lab_{tag}.jsonl"), encoding="utf-8")]
        by = collections.defaultdict(list)
        for r in rows:
            by[r["bot"], r["who"]].append(r)
        share = lambda rs: 100 * sum(r["winner"] == 0 for r in rs) / max(1, sum(r["winner"] in (0, 1) for r in rs))
        odd = [r for r in rows if r["reason"] not in ("win", "turn-limit") or r["crashes"] or r["lua_errors"]]
        print(f"== {tag}: {len(rows)} duels, strange endings {len(odd)}, turn limit {sum(r['reason'] == 'turn-limit' for r in rows)}")
        line = []
        for n in sorted({b for b, _ in by}, key=lambda n: share(by[n, "new"]) - (share(by[n, "old"]) if by[n, "old"] else 50)):
            new, old = by[n, "new"], by[n, "old"]
            turns = sum(r.get("turns", 0) for r in new) / max(1, len(new))
            line.append(f"{n:17}{share(new):4.0f}%" + (f" (old {share(old):3.0f}%)" if old else "") + f" t{turns:4.1f}")
        for i in range(0, len(line), 3):
            print("  " + "   ".join(line[i:i + 3]))
        mine, theirs = [r for r in rows if r["who"] == "new"], [r for r in rows if r["who"] == "old"]
        print(f"  all: {share(mine):.1f}%" + (f" against {share(theirs):.1f}%" if theirs else ""))
        for r in odd[:12]:
            print("  !", r["bot"], r["who"], r["seed"], r["reason"], (r["crashes"] or r["lua_errors"] or [""])[0][:200], r.get("logs", ""))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    s = p.add_subparsers(dest="cmd", required=True)
    r = s.add_parser("run")
    r.add_argument("--tag", required=True)
    r.add_argument("--games", type=int, default=24)
    r.add_argument("--bots")
    r.add_argument("--mode", choices=("mirror", "field"), default="mirror")
    r.add_argument("--difficulty", type=int, default=10)
    r.add_argument("--difficulty-a", type=int, default=None, help="another difficulty for the tested bot")
    r.add_argument("--bot")
    r.add_argument("--vs")
    r.add_argument("--vs-names")
    r.add_argument("--seed", type=int, default=1)
    r.add_argument("--parallel", type=int, default=24)
    q = s.add_parser("report")
    q.add_argument("tags", nargs="+")
    a = p.parse_args()
    run(a) if a.cmd == "run" else report(a.tags)


if __name__ == "__main__":
    main()
