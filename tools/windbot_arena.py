#!/usr/bin/env python3
"""WindBot arena: two WindBots play each other on this PC (real ocgcore, real card scripts, the EDOPro network
protocol), to find bot bugs and to measure whether a change makes the bot play better.

  python tools/windbot_arena.py build                      # builds WindBotAndroid.exe + wbhost.exe (needs dotnet + Zig)
  python tools/windbot_arena.py run  --decks "data/bot_decks/*_t3_strict.ydk" --games 200 [--parallel 8]
        [--difficulty 4] [--executor GoatControl] [--seed 1] [--tag name] [--keep-logs]
  python tools/windbot_arena.py duel deckA.ydk deckB.ydk [--seed 1]    # one game, prints host + bot logs
  python tools/windbot_arena.py report results.json

What it reports per game: winner, how it ended (win / retry / turn-limit / bot silent / bot crash), turns, LP.
`retry` means a bot answered the engine with an illegal response: in the app that ends the duel as a draw, so
it is the number to drive to zero.  Results go to tools/windbot_arena_data/<tag>.jsonl.
"""
import argparse
import collections
import concurrent.futures
import glob
import itertools
import json
import os
import random
import re
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SIM = os.path.join(HERE, "journey_sim")
HOST = os.environ.get("GOAT_WBHOST") or os.path.join(SIM, "build_win", "wbhost.exe")
BOT_DIR = os.path.join(ROOT, "engine", "windbot", "net8", "bin", "Release", "net10.0", "win-x64")
BOT = os.path.join(BOT_DIR, "WindBotAndroid.exe")
RUNTIME = os.path.join(ROOT, "engine", "runtime")
CDB = os.path.join(RUNTIME, "cards_en.cdb")
SCRIPTS = os.path.join(RUNTIME, "script")
JOURNEY = os.path.join(ROOT, "engine", "journey")
DATA = os.path.join(HERE, "windbot_arena_data")
TSV = os.path.join(DATA, "cards.tsv")


def build():
    subprocess.check_call(["dotnet", "build", "WindBotAndroid.csproj", "-c", "Release", "-r", "win-x64", "--self-contained",
                           "-nologo", "-v", "q"], cwd=os.path.join(ROOT, "engine", "windbot", "net8"))
    if not os.path.exists(os.path.join(SIM, "build_win", "journey_sim.exe")):
        subprocess.check_call([sys.executable, os.path.join(SIM, "build_win.py")])
    subprocess.check_call([sys.executable, os.path.join(SIM, "build_wbhost.py")])


def write_tsv(extra_cdbs=()):
    os.makedirs(DATA, exist_ok=True)
    rows = {}
    for path in (CDB, *extra_cdbs):
        db = sqlite3.connect(path)
        for r in db.execute("select id, alias, setcode, type, atk, def, level, race, attribute from datas"):
            rows[r[0]] = r
        db.close()
    text = "".join(" ".join(str(int(x)) for x in r) + "\n" for r in rows.values())
    # several arenas may start together: never truncate a file that another one's host is reading
    if os.path.exists(TSV) and open(TSV, newline="").read() == text:
        return
    with open(TSV, "w", newline="\n") as f:
        f.write(text)


def read_ydk(path):
    main, extra = [], []
    cur = main
    for line in open(path, encoding="utf8", errors="ignore"):
        line = line.strip()
        if line == "#extra":
            cur = extra
        elif line == "!side":
            break
        elif line.isdigit():
            cur.append(int(line))
    return main, extra


_port_lock = threading.Lock()


def _claim_ports():
    """A block of 1000 ports of our own: several arenas may run side by side, and a bot that reaches
    another arena's host plays the wrong duel. The first port of the block stays bound as the claim."""
    for block in range(21000, 61000, 1000):
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
                s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            s.bind(("127.0.0.1", block))
            return s, block
        except OSError:
            s.close()
    raise RuntimeError("no free block of ports")


_port_claim, _first = _claim_ports()
_next_port = [_first]


def alloc_port():
    with _port_lock:
        _next_port[0] += 1
        return _next_port[0]


def play(deck_a, deck_b, seed=1, difficulty=4, executor="GoatControl", executor_b=None, keep=False, timeout=150,
         maxturns=60, extra_cdbs=(), scenario_extra=(), think=20, bot_b=None, journey=0, difficulty_a=None, bot_a=None):
    """One game. Returns a dict (see module doc). journey > 0: that share (percent) of each deck's distinct
    main-deck cards become Journey variants with random modifiers (see make_variants)."""
    port = alloc_port()
    tmp = tempfile.mkdtemp(prefix="wbarena_")
    orig_a, orig_b = deck_a, deck_b
    if journey:
        deck_a, deck_b, extra_cdbs, scenario_extra = make_variants(deck_a, deck_b, seed, journey, tmp)
    scenario = [f"cards {TSV}", f"scripts {SCRIPTS}", f"scripts {JOURNEY}", f"seed {seed}", f"port {port}",
                f"maxturns {maxturns}", f"timeout {think}", *scenario_extra]
    sc = os.path.join(tmp, "scenario.txt")
    open(sc, "w").write("\n".join(scenario) + "\n")
    host = subprocess.Popen([HOST, sc], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, cwd=tmp)
    lines = []
    ready = threading.Event()

    def pump():
        for ln in host.stdout:
            lines.append(ln.rstrip())
            if ln.startswith("LISTEN"):
                ready.set()
        ready.set()
    threading.Thread(target=pump, daemon=True).start()
    ready.wait(15)
    dbs = "|".join([CDB, *extra_cdbs])
    bots = []
    for i, (deck, ex) in enumerate(((deck_a, executor), (deck_b, executor_b or executor))):
        folder = bot_a if i == 0 else bot_b  # another build, None: the current one
        exe = os.path.join(folder, "WindBotAndroid.exe") if folder else BOT
        args = [exe, "HostInfo=", f"Deck={ex}", f"Port={port}", f"Version={40 | 1 << 8 | 10 << 16}", f"Name=Bot{i}", "Chat=false",
                "Hand=0", f"Difficulty={difficulty_a if i == 0 and difficulty_a else difficulty}", "Debug=false", f"DbPath={dbs.replace(chr(123) + chr(125), str(i))}", f"AssetPath={os.path.join(RUNTIME, 'WindBot')}",
                f"DeckFile={os.path.abspath(deck)}"]
        out = open(os.path.join(tmp, f"bot{i}.log"), "w", encoding="utf8", errors="replace")
        bots.append((subprocess.Popen(args, stdout=out, stderr=subprocess.STDOUT, cwd=tmp, env={"GOAT_BOT_HURRY": "1", **os.environ}), out))
        time.sleep(0.3)
    t0 = time.time()
    try:
        host.wait(timeout=timeout)
    except subprocess.TimeoutExpired:
        host.kill()
        lines.append("RESULT winner=-1 reason=timeout turns=0 lp0=0 lp1=0 retries=0 errors=0")
    time.sleep(0.2)
    crashes, peaks = [], []
    for i, (p, out) in enumerate(bots):
        try:
            p.wait(timeout=5)
        except subprocess.TimeoutExpired:
            p.kill()
        peaks.append(peak_mb(p))
        out.close()
        text = open(os.path.join(tmp, f"bot{i}.log"), encoding="utf8", errors="replace").read()
        for m in re.finditer(r"(Tick Error:.*|Run Error:.*|Unhandled exception.*)", text):
            crashes.append(f"bot{i}: {m.group(1)[:300]}")
    res = {"a": orig_a, "b": orig_b, "seed": seed, "secs": round(time.time() - t0, 1)}
    final = [ln for ln in lines if ln.startswith("RESULT")]
    if final:
        for kv in final[-1].split()[1:]:
            k, v = kv.split("=", 1)
            res[k] = int(v) if re.fullmatch(r"-?\d+", v) else v
    else:
        res.update(winner=-1, reason="no-result")
    for ln in lines:  # per-client statistics of the duel (see wbhost.cpp)
        if ln.startswith("STATS "):
            parts = ln.split()
            res.setdefault("stats", {})[parts[1]] = {k: int(v) for k, v in (kv.split("=", 1) for kv in parts[2:])}
    res["lua_errors"] = [ln[4:200] for ln in lines if ln.startswith("ERR ")][:5]
    res["retry"] = next((ln for ln in lines if ln.startswith("RETRY") or ln.startswith("SILENT")), None)
    res["crashes"] = crashes[:3]
    res["trouble"] = [ln[:300] for ln in lines if ln.startswith(("SLOW", "TIRING", "REPEAT", "CHAINS", "BREAK"))][:8]
    res["peak_mb"] = peaks
    bad = res["reason"] not in ("win",) or crashes
    if keep or bad:
        keep_dir = os.path.join(DATA, "logs", f"{os.path.basename(orig_a)}__{os.path.basename(orig_b)}__s{seed}")
        shutil.rmtree(keep_dir, ignore_errors=True)
        shutil.copytree(tmp, keep_dir)
        open(os.path.join(keep_dir, "host.log"), "w").write("\n".join(lines))
        res["logs"] = keep_dir
    shutil.rmtree(tmp, ignore_errors=True)
    return res


def peak_mb(process):
    """Most memory a finished process used (Windows; 0 elsewhere)."""
    if os.name != "nt":
        return 0
    import ctypes
    from ctypes import wintypes

    class Counters(ctypes.Structure):
        _fields_ = [("cb", wintypes.DWORD), ("faults", wintypes.DWORD)] + [(n, ctypes.c_size_t) for n in "peak ws pp p np n page peakpage".split()]
    c = Counters()
    c.cb = ctypes.sizeof(c)
    f = ctypes.windll.kernel32.K32GetProcessMemoryInfo
    f.argtypes = [wintypes.HANDLE, ctypes.c_void_p, wintypes.DWORD]
    return c.peak >> 20 if f(int(process._handle), ctypes.byref(c), c.cb) else 0


STAT_MODS = {"power": ("atk", 1), "armor": ("def", 1), "weak": ("atk", -1), "frail": ("def", -1),
             "lighten": ("level", -1), "heavy": ("level", 1), "veteran": ("both", 1)}
_mods_cache = []


def journey_mods():
    if not _mods_cache:
        data = json.load(open(os.path.join(ROOT, "data", "journey", "modifiers.json"), encoding="utf8"))
        _mods_cache.extend(m for m in data["modifiers"] if not m["exclude"] or m["exclude"] == ["atk_unknown"])
    return _mods_cache


ENV_COUNT = 0


def group_fits(group, d):
    """Approximation of app/src/journey/cards.ts modFits (type bits only; the 'persistent' tag group is skipped)."""
    t = d["type"]
    mon, st = bool(t & 1), bool(t & 6)
    return {"monster": mon, "spelltrap": st, "tribute_monster": mon and (d["level"] & 255) >= 5 and not t & 0x80,
            "equip": bool(t & 2) and bool(t & 0x40000), "continuous": st and bool(t & 0x20000),
            "field": bool(t & 2) and bool(t & 0x80000), "quick": bool(t & 4) or bool(t & 2 and t & 0x10000),
            "normal_monster": mon and bool(t & 0x10), "flip_monster": mon and bool(t & 0x200000),
            "ritual_monster": mon and bool(t & 0x80), "fusion_monster": mon and bool(t & 0x40),
            "spirit_monster": mon and bool(t & 0x200)}.get(group, False)


def make_variants(deck_a, deck_b, seed, percent, tmp):
    """Journey variants for one game, built like GoatLobbyActivity.prepareJourneyDuel: an extra cdb (id = 1900000001+,
    alias = original, stat mods applied), the `row`/`variant` scenario lines and two rewritten ydks.
    Only plain mods of the card's own group (monster / spelltrap) are rolled, so every variant is a legal Journey card."""
    rng = random.Random(seed * 7919 + 13)
    src = sqlite3.connect(CDB)
    cols = [c[1] for c in src.execute("pragma table_info(datas)")]
    run = sqlite3.connect(os.path.join(tmp, "run.cdb"))
    for (sql,) in src.execute("select sql from sqlite_master where type='table' and name in ('datas','texts')"):
        run.execute(sql)
    scenario, nextcode, out = [], 1900000001, []
    for name, deck in (("a", deck_a), ("b", deck_b)):
        main, extra = read_ydk(deck)
        chosen = {}
        for cid in sorted(set(main)):
            if rng.random() * 100 >= percent:
                continue
            row = src.execute("select * from datas where id=?", (cid,)).fetchone()
            text = src.execute("select * from texts where id=?", (cid,)).fetchone()
            if not row or not text:
                continue
            d = dict(zip(cols, row))
            group = "monster" if d["type"] & 1 else "spelltrap"
            if d["type"] & 0x800:  # field spells etc. keep it simple
                pass
            options = [m for m in journey_mods() if group_fits(m["group"], d) and not (m["exclude"] and (d["atk"] < 0 or not d["type"] & 1))]
            if not options:
                continue
            mods = []
            extras = [o for o in options if o["group"] not in ("monster", "spelltrap")]
            if extras and rng.random() < 0.7:  # the special groups are the rare ones: roll them more often
                options = extras
            for m in rng.sample(options, min(len(options), rng.choice((1, 1, 2, 3)))):
                if m["kind"] == "debuff" and rng.random() < 0.7:
                    continue
                mods.append((m["id"], rng.choice(m["levels"])["v"]))
            if not mods:
                continue
            code, nextcode = nextcode, nextcode + 1
            d["id"], d["alias"] = code, cid
            for mid, v in mods:
                if mid in STAT_MODS:
                    stat, sign = STAT_MODS[mid]
                    if stat in ("atk", "both") and d["atk"] >= 0:
                        d["atk"] = max(0, d["atk"] + sign * v)
                    if stat in ("def", "both") and d["def"] >= 0:
                        d["def"] = max(0, d["def"] + sign * v)
                    if stat == "level":
                        d["level"] = (d["level"] & ~255) | max(1, min(12, (d["level"] & 255) + sign * v))
            run.execute(f"insert into datas values ({','.join('?' * len(cols))})", [d[c] for c in cols])
            t = list(text)
            t[0] = code
            t[18] = "@mods " + " ".join(f"{mid}={v}" for mid, v in mods)  # as duelLaunch.ts writes it (str16)
            run.execute(f"insert into texts values ({','.join('?' * len(t))})", t)
            scenario.append("row " + " ".join(str(int(d[c])) for c in ("id", "alias", "setcode", "type", "atk", "def", "level", "race", "attribute")))
            flat = " ".join(f"{mid} {v}" for mid, v in mods)
            scenario.append(f"variant {code} {cid} 0 {len(mods)} {flat}")
            chosen[cid] = code
        # copies: every other copy of a chosen card stays original, so decks mix both
        seen, new_main = collections.Counter(), []
        for cid in main:
            seen[cid] += 1
            new_main.append(chosen[cid] if cid in chosen and (seen[cid] == 1 or rng.random() < 0.7) else cid)
        path = os.path.join(tmp, f"deck_{name}.ydk")
        with open(path, "w", newline="\n") as f:
            f.write("#main\n" + "".join(f"{c}\n" for c in new_main) + "#extra\n" + "".join(f"{c}\n" for c in extra) + "!side\n")
        out.append(path)
    if ENV_COUNT:  # environment rule cards, exactly as the app builds them (cdb row + generated script + `rule`)
        envs = [e for e in json.load(open(os.path.join(ROOT, "data", "journey", "environments.json"), encoding="utf8"))["defs"]
                if not e.get("retired")]
        n = 0
        for player in (0, 1):
            for e in rng.sample(envs, ENV_COUNT):
                n += 1
                code = 1950000000 + n
                value = rng.choice(e["values"]) if e.get("values") else 0
                run.execute(f"insert into datas values ({','.join('?' * len(cols))})",
                            [code if c == "id" else (2 if c == "type" else 0) for c in cols])
                t = list(src.execute("select * from texts limit 1").fetchone())
                t[0] = code
                t[18] = f"@env {e['id']}={value} side{player}"
                run.execute(f"insert into texts values ({','.join('?' * len(t))})", t)
                scenario.append(f"row {code} 0 0 2 0 0 0 0 0")
                scenario.append(f"rulecard {code} {e['id']} {value}")
                scenario.append(f"rule {player} {code}")
    run.commit()
    run.close()
    src.close()
    for i in (0, 1):  # each bot gets its own copy: its sigils are "bot", the other side's "player"
        path = os.path.join(tmp, f"run{i}.cdb")
        shutil.copyfile(os.path.join(tmp, "run.cdb"), path)
        db = sqlite3.connect(path)
        for side in (0, 1):
            db.execute("update texts set str16=replace(str16, ?, ?) where str16 like '@env%'", (f"side{side}", "bot" if side == i else "player"))
        db.commit()
        db.close()
    return out[0], out[1], (os.path.join(tmp, "run{}.cdb"),), scenario


def load_limits(name="goat_strict_2005"):
    limits = {}
    path = os.path.join(ROOT, "data", "lflists", name + ".lflist.conf")
    for line in open(path, encoding="utf8"):
        m = re.match(r"(\d+)\s+(\d)", line)
        if m:
            limits[int(m.group(1))] = int(m.group(2))
    return limits


def gen_decks(count, seed=1, out_dir=None, lflist="goat_strict_2005"):
    """Random but playable decks from the whole Goat card pool (a themed core of monsters + random spells/traps)."""
    rng = random.Random(seed)
    out_dir = out_dir or os.path.join(DATA, "random")
    os.makedirs(out_dir, exist_ok=True)
    limits = load_limits(lflist)
    db = sqlite3.connect(CDB)
    pool = {"mon": [], "spell": [], "trap": [], "fusion": []}
    for cid, alias, typ, lvl, race, attr in db.execute("select id, alias, type, level, race, attribute from datas where alias=0 and id<1900000000"):
        if limits.get(cid, 0) <= 0 or cid in (10000000, 10000010, 10000020):
            continue
        if typ & 0x40:
            pool["fusion"].append((cid, race, attr))
        elif typ & (0x2000 | 0x800000 | 0x4000000):
            continue
        elif typ & 0x1:
            pool["mon"].append((cid, race, attr, lvl & 0xff, typ))
        elif typ & 0x2:
            pool["spell"].append(cid)
        elif typ & 0x4:
            pool["trap"].append(cid)
    paths = []
    for n in range(count):
        theme = rng.choice(pool["mon"])
        by_race = [m for m in pool["mon"] if m[1] == theme[1]]
        by_attr = [m for m in pool["mon"] if m[2] == theme[2]]
        core = by_race if len(by_race) >= 8 and rng.random() < 0.6 else by_attr
        n_mon = rng.randint(14, 22)
        deck = []
        count_of = collections.Counter()

        def add(cid):
            if count_of[cid] < limits.get(cid, 3):
                count_of[cid] += 1
                deck.append(cid)
        tries = 0
        while len(deck) < n_mon and tries < 500:
            tries += 1
            pickfrom = core if rng.random() < 0.7 else pool["mon"]
            m = rng.choice(pickfrom)
            if m[3] >= 7 and rng.random() < 0.7:
                continue
            if m[3] >= 5 and sum(1 for c in deck if c in {x[0] for x in pool["mon"] if x[3] >= 5}) >= 5:
                continue
            add(m[0])
        n_spell = rng.randint(8, 14)
        tries = 0
        target = len(deck) + n_spell
        while len(deck) < target and tries < 500:
            tries += 1
            add(rng.choice(pool["spell"]))
        tries = 0
        while len(deck) < 40 and tries < 500:
            tries += 1
            add(rng.choice(pool["trap"]))
        extra = []
        if 24094653 in deck and pool["fusion"]:
            extra = [f[0] for f in rng.sample(pool["fusion"], min(4, len(pool["fusion"])))]
        path = os.path.join(out_dir, f"rnd{seed}_{n:03}.ydk")
        with open(path, "w") as f:
            f.write("#created by windbot_arena\n#main\n" + "\n".join(map(str, deck)) + "\n#extra\n" + "\n".join(map(str, extra)) + "\n!side\n")
        paths.append(path)
    return paths


def expand(patterns):
    out = []
    for pat in patterns.split(","):
        out += sorted(glob.glob(os.path.join(ROOT, pat) if not os.path.isabs(pat) else pat))
    return out


def summarize(results):
    n = len(results)
    reasons = collections.Counter(r.get("reason") for r in results)
    print(f"{n} games: " + ", ".join(f"{k}={v}" for k, v in reasons.most_common()))
    crashed = [r for r in results if r.get("crashes")]
    print(f"bot crashes: {len(crashed)}   lua errors: {sum(1 for r in results if r.get('lua_errors'))}")
    wins = collections.Counter()
    games = collections.Counter()
    for r in results:
        for side, key in (("a", 0), ("b", 1)):
            games[os.path.basename(r[side])] += 1
        if r.get("winner", -1) in (0, 1):
            wins[os.path.basename(r["a" if r["winner"] == 0 else "b"])] += 1
    rows = sorted(games, key=lambda d: -(wins[d] / games[d]))
    if len(rows) > 1:
        print("win rate by deck (top / bottom):")
        for d in rows[:6] + (["..."] if len(rows) > 12 else []) + rows[-6:]:
            if d == "...":
                print("   ...")
            else:
                print(f"   {wins[d]:3}/{games[d]:3}  {d}")
    for r in results:
        if r.get("reason") in ("retry",) or r.get("crashes") or r.get("reason", "").endswith("silent"):
            print("BAD", os.path.basename(r["a"]), "vs", os.path.basename(r["b"]), r.get("reason"), r.get("retry") or r.get("crashes"))


def head_to_head(results):
    a = sum(1 for r in results if r.get("winner") == 0)
    b = sum(1 for r in results if r.get("winner") == 1)
    d = len(results) - a - b
    n = a + b
    if n:
        p = a / n
        se = (p * (1 - p) / n) ** 0.5
        print(f"HEAD TO HEAD  new(A) {a} - {b} old(B)  draws/stalls {d}   A wins {100 * p:.1f}% +- {100 * 1.96 * se:.1f}%")


def cmd_run(a):
    write_tsv()
    decks = expand(a.decks)
    if len(decks) < 1:
        sys.exit("no decks")
    rng = random.Random(a.seed)
    jobs = []
    for g in range(a.games):
        da = decks[g % len(decks)] if a.mirror else rng.choice(decks)
        db = da if a.mirror else rng.choice(decks)
        jobs.append((da, db, a.seed * 1000 + g))
    os.makedirs(DATA, exist_ok=True)
    out_path = os.path.join(DATA, f"{a.tag}.jsonl")
    done = []
    t0 = time.time()
    with concurrent.futures.ThreadPoolExecutor(a.parallel) as pool, open(out_path, "w") as f:
        futs = [pool.submit(play, da, db, s, a.difficulty, a.executor, None, a.keep_logs, 200, a.maxturns, (), (), 20, a.vs, a.journey) for da, db, s in jobs]
        for i, fut in enumerate(concurrent.futures.as_completed(futs)):
            r = fut.result()
            done.append(r)
            f.write(json.dumps(r) + "\n")
            f.flush()
            if (i + 1) % 10 == 0:
                print(f"  {i + 1}/{len(jobs)} games, {time.time() - t0:.0f}s", flush=True)
    summarize(done)
    if a.vs:
        head_to_head(done)


def cmd_duel(a):
    write_tsv()
    r = play(a.a, a.b, a.seed, a.difficulty, a.executor, None, True, 200, a.maxturns)
    print(json.dumps(r, indent=1))
    if r.get("logs"):
        print("logs in", r["logs"])


def cmd_report(a):
    summarize([json.loads(ln) for ln in open(a.file)])


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("build")
    r = sub.add_parser("run")
    r.add_argument("--decks", required=True, help="comma separated globs, relative to the repo")
    r.add_argument("--games", type=int, default=50)
    r.add_argument("--parallel", type=int, default=6)
    r.add_argument("--difficulty", type=int, default=4)
    r.add_argument("--executor", default="GoatControl")
    r.add_argument("--seed", type=int, default=1)
    r.add_argument("--maxturns", type=int, default=60)
    r.add_argument("--tag", default="run")
    r.add_argument("--keep-logs", action="store_true")
    r.add_argument("--mirror", action="store_true", help="each deck plays itself")
    r.add_argument("--vs", help="folder with another WindBotAndroid.exe build: bot A is the current build, bot B this one")
    r.add_argument("--env", type=int, default=0, help="with --journey: random environment rule cards per side")
    r.add_argument("--journey", type=int, default=0, help="percent of each deck's distinct cards turned into Journey variants with random mods")
    d = sub.add_parser("duel")
    d.add_argument("a")
    d.add_argument("b")
    d.add_argument("--seed", type=int, default=1)
    d.add_argument("--difficulty", type=int, default=4)
    d.add_argument("--executor", default="GoatControl")
    d.add_argument("--maxturns", type=int, default=60)
    g = sub.add_parser("gen")
    g.add_argument("count", type=int)
    g.add_argument("--seed", type=int, default=1)
    rp = sub.add_parser("report")
    rp.add_argument("file")
    a = ap.parse_args()
    global ENV_COUNT
    ENV_COUNT = getattr(a, "env", 0)
    {"build": lambda _: build(), "run": cmd_run, "duel": cmd_duel, "report": cmd_report,
     "gen": lambda a: print(len(gen_decks(a.count, a.seed)), "decks in", os.path.join(DATA, "random"))}[a.cmd](a)


if __name__ == "__main__":
    main()
