"""Plays the puzzles of app/src/journey/puzzles.ts with the real engine: can they be won, how, and how easily?

  GOAT_SIM_LOCAL=1 python tools/journey_sim/puzzles.py [Q01 ...]                 the solutions written there win
  GOAT_SIM_LOCAL=1 python tools/journey_sim/puzzles.py -n 6000 [-v] [Q01 ...]    what else wins

With -n player 0 plays at random, thousands of times. For each puzzle: how many play-outs won, and the shortest
ways to win (what was done, without the choices of zones): the place to see a solution nobody thought of.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import shutil
from concurrent.futures import ThreadPoolExecutor

import batch
import journey_sim as js

PROCESSES = 6


def main():
    args = sys.argv[1:]
    n = int(args[args.index("-n") + 1]) if "-n" in args else 0
    verbose = "-v" in args
    want = [a for a in args if re.fullmatch(r"Q\d+", a)]
    raw = subprocess.run(["node", "--no-warnings", os.path.join(js.HERE, "gen_puzzles.ts")], capture_output=True, text=True, encoding="utf-8")
    if raw.returncode:
        sys.exit(raw.stderr)
    puzzles = [p for p in json.loads(raw.stdout) if not want or p["id"] in want]
    batch.prepare()
    names = {}
    import sqlite3
    db = sqlite3.connect(js.CDB)
    for i, name in db.execute("select id,name from texts"):
        names[str(i)] = name
    db.close()
    shutil.copy(os.path.join(js.HERE, "prelude.lua"), os.path.join(batch.LOCAL_DIR, "prelude.lua"))
    work = tempfile.mkdtemp(prefix="puzzles_")
    jobs = []
    for p in puzzles:
        # the written solution is played by the one who moves first and by the one who would move second
        for k in range(PROCESSES if n else 2):
            side = 0 if n else k
            rule = [("PUZZLE", 0, p["board"])]
            case = js.Case(p["id"], "", rules0=[] if side else rule, rules1=rule if side else [], lp=p["lp"][::-1] if side else p["lp"],
                           deck=1, hand=(1, 1), seed=1 + k * 1000003, mode="puzzle")
            folder = os.path.join(work, f"{p['id']}_{k}")
            js.prepare(case, folder, folder.replace("\\", "/"))
            path = os.path.join(folder, "scenario.txt")
            text = open(path, encoding="utf-8").read().replace("mode puzzle\n", f"mode puzzle {max(1, n // PROCESSES)} {side}\n")
            if not n:
                text += "script " + p["line"] + "\n"
            text = "\n".join(l for l in text.splitlines() if str(js.DRIVER) not in l) + "\n"
            js.write(path, text)
            jobs.append((p["id"], path))

    def run(job):
        r = subprocess.run([batch.LOCAL_EXE, job[1].replace("\\", "/")], capture_output=True, text=True, encoding="utf-8", errors="replace")
        return job[0], r.stdout.splitlines()

    found = {}
    with ThreadPoolExecutor(batch.SHARDS) as pool:
        for pid, lines in pool.map(run, jobs):
            f = found.setdefault(pid, {"won": 0, "played": 0, "lines": {}, "err": []})
            for line in lines:
                if line.startswith("LINE"):
                    steps = [s for s in line[4:].split() if s not in ("yes", "no", "atk", "def", "facedown", "end")]
                    key = " ".join(steps)
                    f["lines"][key] = f["lines"].get(key, 0) + 1
                elif line.startswith("SOLVED"):
                    f["won"] += int(line.split()[1])
                    f["played"] += int(line.split()[2])
                elif line.startswith(("ERR", "MSG", "END")):
                    f["err"].append(line)
    shutil.rmtree(work, ignore_errors=True)
    bad = 0
    for p in puzzles:
        f = found[p["id"]]
        rate = 100 * f["won"] / max(1, f["played"])
        print(f"{p['id']} {'*' * p['stars']:3} {p['name']:28} won {f['won']:5} of {f['played']} ({rate:.2f} %)" + (f"  {len(f['err'])} errors" if f["err"] else ""))
        for line in sorted(set(f["err"]))[:3]:
            print("     ", line[:300])
        if f["won"] < (1 if n else f["played"]) or f["err"]:
            bad += 1
        if verbose:
            for key, count in sorted(f["lines"].items(), key=lambda kv: (len(kv[0].split()), -kv[1]))[:5]:
                print(f"   {count:4}x", re.sub(r"(\w+):(\d+)", lambda m: f"{m[1]}({names.get(m[2], m[2])})", key))
    print("every puzzle can be won" if not bad else f"{bad} puzzles need a look")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
