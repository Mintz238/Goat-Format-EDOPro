#!/usr/bin/env python3
"""Duel pace lab: how many turns real Journey duels take, and why.

  python tools/journey_sim/pace.py run [--runs 12] [--seed 1] [--parallel 8] [--tag base] [--player-ai GoatControl]
  python tools/journey_sim/pace.py report [tag ...]

`run` plays whole runs on autopilot (gen_runs.ts: real decks, mods, sigils, LP and max LP of both sides) and
plays every duel met on the way WindBot vs WindBot on the PC (windbot_arena / wbhost.exe). The player's side is
played by a WindBot too (difficulty of the enemy), so absolute numbers are a bot's, not a person's.
Results: tools/journey_sim/pace_data/<tag>.jsonl. `report` prints turns, damage per turn and how duels end,
by stage of the run.
"""
import argparse
import collections
import concurrent.futures
import json
import os
import shutil
import sqlite3
import statistics
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import windbot_arena as wa  # noqa: E402

OUT = os.path.join(HERE, "pace_data")
STAGES = ((1, 5, "tầng 1-5"), (6, 12, "tầng 6-12"), (13, 19, "tầng 13-19"), (20, 24, "tầng 20-24"))


def gen(runs, seed, tree=ROOT, chapter=None, pack=None):
    raw = subprocess.run(["node", os.path.join("tools", "journey_sim", "gen_runs.ts"), str(runs), str(seed), chapter or "-", *([pack] if pack else [])], cwd=tree,
                         capture_output=True, text=True, encoding="utf-8", check=True).stdout
    return json.loads(raw[raw.index("["):])


_tsv = {}


def tsv_rows():
    if not _tsv:
        if not os.path.exists(wa.TSV):
            wa.write_tsv()
        for line in open(wa.TSV):
            v = [int(x) for x in line.split()]
            _tsv[v[0]] = v
    return _tsv


def build(duel, tmp):
    """cdb + ydks + scenario lines of one payload, the way the app builds the duel."""
    rows = tsv_rows()
    src = sqlite3.connect(wa.CDB)
    cols = [c[1] for c in src.execute("pragma table_info(datas)")]
    path = os.path.join(tmp, "run.cdb")
    run = sqlite3.connect(path)
    for (sql,) in src.execute("select sql from sqlite_master where type='table' and name in ('datas','texts')"):
        run.execute(sql)
    scen = []
    for v in duel["variants"]:
        base = v["base"]
        row = src.execute("select * from datas where id=?", (base,)).fetchone()
        text = src.execute("select * from texts where id=?", (base,)).fetchone()
        if not row or not text:
            continue
        d = dict(zip(cols, row))
        st = v.get("stats") or {}
        d["id"], d["alias"] = v["code"], base
        if d["atk"] >= 0:
            d["atk"] = max(0, d["atk"] + st.get("atk", 0))
        if d["def"] >= 0:
            d["def"] = max(0, d["def"] + st.get("def", 0))
        if st.get("level"):
            d["level"] = (d["level"] & ~255) | max(1, min(12, (d["level"] & 255) + st["level"]))
        run.execute(f"insert into datas values ({','.join('?' * len(cols))})", [d[c] for c in cols])
        t = list(text)
        t[0] = v["code"]
        run.execute(f"insert into texts values ({','.join('?' * len(t))})", t)
        scen.append("row " + " ".join(str(int(d[c])) for c in ("id", "alias", "setcode", "type", "atk", "def", "level", "race", "attribute")))
        mods = [(m[0], ":".join(str(x) for x in m[1:])) for m in v["mods"]]
        run.execute("update texts set str16=? where id=?", ("@mods " + " ".join(f"{m[0]}={m[1]}" for m in v["mods"]), v["code"]))  # as duelLaunch.ts
        scen.append(f"variant {v['code']} {base} 0 {len(mods)} " + " ".join(f"{m} {val}" for m, val in mods))
    n = 0
    for client, rules in ((0, duel["rules0"]), (1, duel["rules1"])):
        for env, value, data, *more in rules:
            grown = more[0] if more else 0
            n += 1
            code = 1950000000 + n
            run.execute(f"insert into datas values ({','.join('?' * len(cols))})", [code if c == "id" else (2 if c == "type" else 0) for c in cols])
            t = list(src.execute("select * from texts limit 1").fetchone())
            t[0] = code
            t[18] = f"@env {env}={value} side{client}"
            run.execute(f"insert into texts values ({','.join('?' * len(t))})", t)
            scen += [f"row {code} 0 0 2 0 0 0 0 0", f"rulecard {code} {env} {value} {grown} " + " ".join(str(x) for x in data or []), f"rule {client} {code}"]
    run.commit()
    run.close()
    src.close()
    for i in (0, 1):  # each bot reads its own copy: its sigils are "bot", the other side's "player"
        own = os.path.join(tmp, f"run{i}.cdb")
        shutil.copyfile(path, own)
        db = sqlite3.connect(own)
        for side in (0, 1):
            db.execute("update texts set str16=replace(str16, ?, ?) where str16 like '@env%'", (f"side{side}", "bot" if side == i else "player"))
        db.commit()
        db.close()
    scen.append(f"lpc 0 {duel['playerLp']} {duel['playerCap']} {duel['hand0']}")
    scen.append(f"lpc 1 {duel['botLp']} 0 {duel['hand1']}")
    decks = []
    for i in (0, 1):
        p = os.path.join(tmp, f"deck{i}.ydk")
        with open(p, "w", newline="\n") as f:
            f.write("#main\n" + "".join(f"{c}\n" for c in duel[f"main{i}"]) + "#extra\n" + "".join(f"{c}\n" for c in duel[f"extra{i}"]) + "!side\n")
        decks.append(p)
    return decks, (os.path.join(tmp, "run{}.cdb"),), scen


def play_one(duel, idx, player_ai, maxturns, player_difficulty=None, player_bot=None):
    tmp = tempfile.mkdtemp(prefix="pace_")
    decks, cdbs, scen = build(duel, tmp)
    r = wa.play(decks[0], decks[1], seed=idx + 1, difficulty=duel["difficulty"], executor=player_ai, executor_b=duel["botAi"],
                timeout=400, maxturns=maxturns, extra_cdbs=cdbs, scenario_extra=scen, think=20, difficulty_a=player_difficulty, bot_a=player_bot)
    shutil.rmtree(tmp, ignore_errors=True)
    keep = {k: duel.get(k) for k in ("run", "pack", "floor", "kind", "special", "enemy", "playerLp", "playerCap", "botLp", "final", "chapter", "soul", "depth")}
    keep["env0"] = [e["id"] for e in duel["env0"]]
    keep["env1"] = [e["id"] for e in duel["env1"]]
    keep.update({k: r.get(k) for k in ("winner", "reason", "turns", "lp0", "lp1", "first", "retry", "lua_errors", "stats", "secs")})
    return keep


def cmd_run(a):
    if a.bot:
        wa.BOT = os.path.join(os.path.abspath(a.bot), "WindBotAndroid.exe")
    if a.tree:
        wa.JOURNEY = os.path.join(os.path.abspath(a.tree), "engine", "journey")
    duels = []
    for chapter in (a.chapters.split(",") if a.chapters else [None]):
        duels += gen(a.runs, a.seed, a.tree or ROOT, chapter)
    duels = [d for d in duels if d["floor"] >= a.from_floor and (not a.kind or d["kind"] in a.kind.split(","))]
    if a.max_duels:
        duels = duels[: a.max_duels]
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, a.tag + ".jsonl")
    print(f"{len(duels)} duels from {a.runs} runs -> {path}", flush=True)
    done = 0
    with open(path, "a", encoding="utf8") as f, concurrent.futures.ThreadPoolExecutor(a.parallel) as pool:
        futs = [pool.submit(play_one, d, i, a.player_ai, a.maxturns) for i, d in enumerate(duels)]
        for fu in concurrent.futures.as_completed(futs):
            r = fu.result()
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
            f.flush()
            done += 1
            if done % 10 == 0 or done == len(duels):
                print(f"  {done}/{len(duels)}", flush=True)


def load(tags):
    rows = []
    for t in tags:
        for line in open(os.path.join(OUT, t + ".jsonl"), encoding="utf8"):
            rows.append(json.loads(line))
    return rows


def pct(xs, q):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(q * len(xs)))] if xs else 0


def cmd_report(a):
    rows = [r for r in load(a.tags) if r.get("stats")]
    print(f"{len(rows)} duels")
    hdr = f"{'':12} {'n':>4} {'thắng':>6} {'lượt TB':>7} {'trung vị':>8} {'p80':>4} {'>20':>5} {'chạm 60':>7} | {'ST/lượt':>7} {'chiến đấu':>9} {'hiệu ứng':>8} {'địch hồi':>8} | {'LP địch':>7} {'lượt cần':>8}"
    print(hdr)
    groups = collections.OrderedDict()
    for lo, hi, name in STAGES:
        for kind in ("fight", "elite", "boss"):
            g = [r for r in rows if lo <= r["floor"] <= hi and r["kind"] == kind]
            if g:
                groups[f"{name} {kind}"] = g
    groups["tất cả"] = rows
    for name, g in groups.items():
        turns = [r["turns"] for r in g]
        won = sum(1 for r in g if r["winner"] == 0) / len(g)
        # damage the enemy took per player turn (a player turn = half of the turns)
        dmg = [(r["stats"]["c1"]["bdmg"] + r["stats"]["c1"]["edmg"]) / max(1, r["turns"] / 2) for r in g]
        bd = sum(r["stats"]["c1"]["bdmg"] for r in g)
        ed = sum(r["stats"]["c1"]["edmg"] for r in g)
        heal = statistics.mean(r["stats"]["c1"]["heal"] for r in g)
        lp = statistics.mean(r["botLp"] for r in g)
        need = lp / max(1, statistics.mean(dmg))
        print(f"{name:12} {len(g):4} {won:6.0%} {statistics.mean(turns):7.1f} {statistics.median(turns):8.0f} {pct(turns, .8):4} "
              f"{sum(t > 20 for t in turns) / len(g):5.0%} {sum(r['reason'] == 'turn-limit' for r in g):7} | {statistics.mean(dmg):7.0f} "
              f"{bd / max(1, bd + ed):9.0%} {ed / max(1, bd + ed):8.0%} {heal:8.0f} | {lp:7.0f} {need:8.1f}")
    fu = sum(r["stats"]["c1"]["flipup"] for r in rows)
    fs = sum(r["stats"]["c1"]["flipset"] for r in rows)
    print(f"\nQuái Lật của địch: triệu hồi ngửa {fu}, úp {fs}")
    # sigils that come with long duels: mean turns of the duels with it against the stage's mean (by side)
    if a.sigils:
        stage_mean = {}
        for lo, hi, _ in STAGES:
            g = [r["turns"] for r in rows if lo <= r["floor"] <= hi]
            for f in range(lo, hi + 1):
                stage_mean[f] = statistics.mean(g) if g else 0
        for side in ("env0", "env1"):
            by = collections.defaultdict(list)
            for r in rows:
                for e in set(r[side]):
                    by[e].append(r["turns"] - stage_mean[r["floor"]])
            ranked = sorted(((statistics.mean(v), len(v), k) for k, v in by.items() if len(v) >= 8), reverse=True)
            print(f"\nẤn ký {'người chơi' if side == 'env0' else 'địch'} đi kèm trận dài (lượt hơn mức TB của chặng, n≥8):")
            for m, n, k in ranked[:8]:
                print(f"  {k}: {m:+.1f} lượt (n={n})")
    errs = collections.Counter(e[:120] for r in rows for e in (r.get("lua_errors") or []))
    bad = collections.Counter(r["reason"] for r in rows if r["reason"] not in ("win", "turn-limit"))
    if bad:
        print("kết thúc lạ:", dict(bad))
    for e, c in errs.most_common(5):
        print(f"  lỗi Lua x{c}: {e}")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--runs", type=int, default=12)
    r.add_argument("--seed", type=int, default=1)
    r.add_argument("--parallel", type=int, default=8)
    r.add_argument("--tag", default="base")
    r.add_argument("--player-ai", default="GoatControl")
    r.add_argument("--maxturns", type=int, default=60)
    r.add_argument("--max-duels", type=int, default=0)
    r.add_argument("--from-floor", type=int, default=1, help="play only the duels from this floor on")
    r.add_argument("--kind", help="play only these kinds, e.g. elite,boss")
    r.add_argument("--chapters", help="runs of the lands: chapter[:darkness],... (app/src/journey/world.ts); none = the classic journey")
    r.add_argument("--bot", help="folder of another WindBotAndroid.exe build (both sides use it)")
    r.add_argument("--tree", help="another checkout of the project (git archive <tag>) whose runs, data and rules are played, to compare versions")
    p = sub.add_parser("report")
    p.add_argument("tags", nargs="*", default=["base"])
    p.add_argument("--sigils", action="store_true", help="also list the sigils that come with long duels")
    a = ap.parse_args()
    cmd_run(a) if a.cmd == "run" else cmd_report(a)


if __name__ == "__main__":
    main()
