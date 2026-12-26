"""Runs many bot-vs-bot duels in parallel on the emulator (journey_sim built with build.py).

  from batch import run_scenarios
  results = run_scenarios(texts)   # one scenario text per duel -> one dict per duel

A scenario is the text described at the top of sim.cpp. Duels are spread over several processes of
the emulator (it has 4 cores) and come back as dicts: winner (0/1/2), how, turns, lp0, lp1, prompts,
errors; or {"how": "hang"} / {"how": "missing"} when the duel gave no result.
"""
import os
import re
import shutil
import subprocess
import tempfile

import journey_sim as js

# GOAT_SIM_LOCAL=1: run journey_sim.exe (build_win.py) on this PC instead of the emulator; many more cores
LOCAL = os.environ.get("GOAT_SIM_LOCAL", "") not in ("", "0")
# GOAT_SIM_ID: a folder of its own for the scripts and cards, so that several test runs can work side by side
LOCAL_DIR = os.path.join(js.HERE, "build_win", "data" + os.environ.get("GOAT_SIM_ID", ""))
LOCAL_EXE = os.path.join(js.HERE, os.environ.get("GOAT_SIM_BUILD", "build_win"), "journey_sim.exe")
SHARDS = int(os.environ.get("GOAT_SIM_SHARDS", str(max(2, (os.cpu_count() or 4) - 2) if LOCAL else 4)))
BATCH = f"{js.DEVICE}_batch"
RESULT = re.compile(r"RESULT winner=(\d+) how=(\S+) turns=(\d+) lp0=(-?\d+) lp1=(-?\d+) prompts=(\d+) errors=(\d+)")

_ready = False


def prepare():
    """Loads the card database and pushes the program, scripts and card data to the emulator (once)."""
    global _ready
    if _ready:
        return
    js.ROWS = js.base_rows()
    if LOCAL:
        setup_local()
    else:
        js.setup_device()
    _ready = True


def setup_local():
    """Copies the scripts and card data next to journey_sim.exe (once per change); scenarios then use that folder."""
    if not os.path.exists(LOCAL_EXE):
        raise SystemExit("build first: python tools/journey_sim/build_win.py")
    js.DEVICE = LOCAL_DIR.replace("\\", "/")
    scripts = sorted(os.path.join(js.SCRIPTS, f) for f in os.listdir(js.SCRIPTS) if f.endswith(".lua"))
    stamp = js.digest(scripts + [js.CDB])
    stamp_file = os.path.join(LOCAL_DIR, "stamp")
    if not (os.path.exists(stamp_file) and open(stamp_file).read().strip() == stamp):
        shutil.rmtree(LOCAL_DIR, ignore_errors=True)
        os.makedirs(LOCAL_DIR)
        shutil.copytree(js.SCRIPTS, os.path.join(LOCAL_DIR, "script"))
        js.write(os.path.join(LOCAL_DIR, "cards.tsv"), "".join(js.tsv_line(r) + "\n" for r in js.ROWS.values()))
        js.write(stamp_file, stamp)
    os.makedirs(os.path.join(LOCAL_DIR, "journey"), exist_ok=True)
    for fn in ("journey_mods.lua", "journey_env.lua", "journey_realm.lua"):
        shutil.copy(os.path.join(js.JOURNEY, fn), os.path.join(LOCAL_DIR, "journey", fn))


def _run_local(work, shards):
    procs = []
    for k in shards:
        out = open(os.path.join(work, f"o{k}.txt"), "wb")
        procs.append((k, out, subprocess.Popen([LOCAL_EXE, f"s{k}.txt"], cwd=work, stdout=out, stderr=subprocess.STDOUT)))
    text = []
    for k, out, proc in procs:
        try:
            proc.wait(timeout=3000)
        except subprocess.TimeoutExpired:
            proc.kill()
        out.close()
        with open(os.path.join(work, f"o{k}.txt"), encoding="utf-8", errors="replace") as f:
            text.append(f"### {k}\n{f.read()}\n")
    return "".join(text)


def _run_once(texts):
    work = tempfile.mkdtemp(prefix="journey_batch_")
    try:
        shards = [k for k in range(SHARDS) if texts[k::SHARDS]]
        for k in shards:
            js.write(os.path.join(work, f"s{k}.txt"), "batch\n" + "\n---\n".join(texts[k::SHARDS]) + "\n")
        if LOCAL:
            out = _run_local(work, shards)
            return _parse(out, len(texts))
        js.write(os.path.join(work, "run.sh"),
                 f"cd {BATCH}\n"
                 + "".join(f"(timeout 3000 {js.DEVICE}/journey_sim s{k}.txt > o{k}.txt 2>&1; echo \"EXIT $?\" >> o{k}.txt) &\n"
                            for k in shards)
                 + "wait\n"
                 + "".join(f"echo \"### {k}\"; cat o{k}.txt\n" for k in shards))
        js.adb("shell", f"rm -rf {BATCH}")
        js.push_tree(work, BATCH)
        out = js.adb("shell", f"sh {BATCH}/run.sh")
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return _parse(out, len(texts))


def _parse(out, count):
    results = [None] * count
    parts = re.split(r"^### (\d+)\s*$", out, flags=re.M)
    for i in range(1, len(parts), 2):
        shard = int(parts[i])
        current = None
        last_started = None
        for line in parts[i + 1].splitlines():
            line = line.strip()
            m = re.match(r"=== (\d+)$", line)
            if m:
                current = int(m.group(1))
                last_started = current
                continue
            if current is None:
                continue
            idx = shard + current * SHARDS
            m = RESULT.match(line)
            if m:
                w, how, turns, lp0, lp1, prompts, errors = m.groups()
                results[idx] = dict(winner=int(w), how=how, turns=int(turns), lp0=int(lp0), lp1=int(lp1),
                                    prompts=int(prompts), errors=int(errors))
            elif line.startswith("END hang") and last_started is not None:
                results[shard + last_started * SHARDS] = dict(how="hang")
    return results


def run_scenarios(texts, rounds=6):
    """Runs the duels and returns a result dict for each. Duels after a hung one are run again."""
    prepare()
    results = [None] * len(texts)
    todo = list(range(len(texts)))
    for _ in range(rounds):
        if not todo:
            break
        got = _run_once([texts[i] for i in todo])
        again = []
        for i, r in zip(todo, got):
            if r is None:
                again.append(i)
            else:
                results[i] = r
        todo = again
    for i in todo:
        results[i] = dict(how="missing")
    return results
