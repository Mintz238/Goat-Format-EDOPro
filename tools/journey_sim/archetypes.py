#!/usr/bin/env python3
"""Which starting pack wins too much, which too little: whole Journey runs of every pack, bot against bot.

  python tools/journey_sim/archetypes.py run [--packs all|burn,flip] [--runs 6] [--chapter battle_city] [--tag base] [--parallel 14]
  python tools/journey_sim/archetypes.py report base [other ...]      # several tags: side by side

For each pack gen_runs.ts plays `--runs` runs whose player opens that pack six times and takes the cards and sigils that go
with it; every duel on the way is then fought WindBot vs WindBot like in pace.py. The bot plays every deck the same careful
way, so the numbers compare packs with each other; a person wins more, above all against bosses.
`--packs naive,advised`: decks mixed from any packs, by a player who takes anything and by one who follows the advice.
Results: pace_data/arch_<tag>.jsonl
"""
import argparse
import collections
import concurrent.futures
import json
import math
import os
import statistics
import sys

import pace

BANDS = ((1, 8, "tầng 1-8"), (9, 16, "9-16"), (17, 99, "17+"))


def packs():
    return [p["id"] for p in json.load(open(os.path.join(pace.ROOT, "data", "journey", "packs.json"), encoding="utf-8"))]


def path(tag):
    return os.path.join(pace.OUT, f"arch_{tag}.jsonl")


def cmd_run(a):
    ids = packs() if a.packs == "all" else a.packs.split(",")
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        lists = list(pool.map(lambda p: pace.gen(a.runs, a.seed, a.tree or pace.ROOT, a.chapter, p), ids))
    duels = [d for k in range(max(map(len, lists))) for ls in lists if k < len(ls) for d in [ls[k]]]
    if a.kind:
        duels = [d for d in duels if d["kind"] in a.kind.split(",")]
    duels = duels[: a.duels or None]
    if a.tree:
        pace.wa.JOURNEY = os.path.join(os.path.abspath(a.tree), "engine", "journey")
    if a.bot:
        pace.wa.BOT = os.path.join(os.path.abspath(a.bot), "WindBotAndroid.exe")
    player_bot = os.path.abspath(a.player_bot) if a.player_bot else None
    pace.tsv_rows()
    os.makedirs(pace.OUT, exist_ok=True)
    print(f"{len(duels)} duels of {len(ids)} packs -> {path(a.tag)}", flush=True)
    with open(path(a.tag), "a", encoding="utf8") as f, concurrent.futures.ThreadPoolExecutor(a.parallel) as pool:
        futs = [pool.submit(pace.play_one, d, a.seed * 1000 + i, a.player_ai, 60, a.player_difficulty, player_bot) for i, d in enumerate(duels)]
        for n, fu in enumerate(concurrent.futures.as_completed(futs), 1):
            f.write(json.dumps(fu.result(), ensure_ascii=False) + "\n")
            f.flush()
            if n % 100 == 0 or n == len(duels):
                print(f"  {n}/{len(duels)}", flush=True)


def load(tag):
    return [r for r in map(json.loads, open(path(tag), encoding="utf8")) if r.get("stats")]


def rate(g):
    return sum(r["winner"] == 0 for r in g) / len(g) if g else float("nan")


def cmd_report(a):
    tags = {t: load(t) for t in a.tags}
    for t, rows in tags.items():
        errs = collections.Counter(e[:110] for r in rows for e in (r.get("lua_errors") or []))
        odd = collections.Counter(r["reason"] for r in rows if r["reason"] != "win")
        print(f"\n== {t}: {len(rows)} trận, thắng {rate(rows):.0%}, kết thúc lạ {dict(odd)}, lỗi Lua {dict(errs.most_common(3))}")
        by = collections.defaultdict(list)
        for r in rows:
            by[r["pack"]].append(r)
        # every pack against the average of the same band and kind of duel, so that a pack with more bosses is not judged by it
        cell = collections.defaultdict(list)
        for r in rows:
            cell[band(r), r["kind"]].append(r["winner"] == 0)
        mean = {k: sum(v) / len(v) for k, v in cell.items()}
        print(f"{'':11} {'n':>4} {'thắng':>6} {'±':>4} {'so TB':>6} | " + " ".join(f"{b[2]:>9}" for b in BANDS) + f" | {'thường':>7} {'tinh anh':>8} {'trùm':>5} | {'ST/lượt':>7} {'hiệu ứng':>8} {'lượt':>5}")
        out = []
        for p, g in by.items():
            diff = statistics.mean((r["winner"] == 0) - mean[band(r), r["kind"]] for r in g)
            out.append((diff, p, g))
        for diff, p, g in sorted(out, key=lambda x: -x[0]):
            c = [r["stats"]["c1"] for r in g]
            per = statistics.mean((s["bdmg"] + s["edmg"]) / max(1, r["turns"] / 2) for s, r in zip(c, g))
            ed = sum(s["edmg"] for s in c) / max(1, sum(s["bdmg"] + s["edmg"] for s in c))
            w = rate(g)
            print(f"{p:11} {len(g):4} {w:6.0%} {math.sqrt(w * (1 - w) / len(g)):4.0%} {diff:+6.0%} | "
                  + " ".join(f"{rate([r for r in g if band(r) == b[2]]):9.0%}" for b in BANDS) + " | "
                  + " ".join(f"{rate([r for r in g if r['kind'] == k]):{n}.0%}" for k, n in (("fight", 7), ("elite", 8), ("boss", 5)))
                  + f" | {per:7.0f} {ed:8.0%} {statistics.mean(r['turns'] for r in g):5.1f}")
        for k in ("fight", "elite", "boss"):
            print(f"  {k:6}", " ".join(f"{b[2]} {rate([r for r in rows if band(r) == b[2] and r['kind'] == k]):.0%}" for b in BANDS))


def band(r):
    return next(n for lo, hi, n in BANDS if lo <= r["floor"] <= hi)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--packs", default="all")
    r.add_argument("--runs", type=int, default=6)
    r.add_argument("--seed", type=int, default=1)
    r.add_argument("--chapter", default="battle_city", help="chapter[:darkness] or - for the classic journey")
    r.add_argument("--duels", type=int, help="stop after so many (they are shared out evenly between the packs)")
    r.add_argument("--kind", help="only these duels, e.g. elite,boss")
    r.add_argument("--tag", default="base")
    r.add_argument("--parallel", type=int, default=14)
    r.add_argument("--player-difficulty", type=int, default=10)
    r.add_argument("--player-ai", default="Shadow", help="the bot in the player's seat; Shadow knows every kind of deck")
    r.add_argument("--bot", help="folder with another WindBotAndroid.exe build")
    r.add_argument("--player-bot", help="another build for the player's seat only, to keep the player the same while the enemies change")
    r.add_argument("--tree", help="another checkout whose data and rules are played")
    p = sub.add_parser("report")
    p.add_argument("tags", nargs="*", default=["base"])
    a = ap.parse_args()
    cmd_run(a) if a.cmd == "run" else cmd_report(a)


if __name__ == "__main__":
    main()
