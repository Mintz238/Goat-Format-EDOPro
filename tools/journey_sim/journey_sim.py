#!/usr/bin/env python3
"""Runs Journey duel test cases with the real engine and card scripts (no UI), on an x86_64 emulator.

  python tools/journey_sim/build.py          # once, and after engine changes
  from journey_sim import Case, run_cases    # see tests_mods.py / tests_env.py

A case lists the cards of both players and a Lua body that queues steps (prelude.lua). Card
variants (mods) and environment rules are generated the way the app's Java code does it.
Nothing of the Goat Pro app on the device is touched: everything lives in /data/local/tmp.
"""
import hashlib
import io
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
ADB = os.environ.get("GOAT_ADB") or os.path.join(os.environ.get("LOCALAPPDATA", ""), "Android", "Sdk", "platform-tools", "adb.exe")
SERIAL = os.environ.get("GOAT_SERIAL", "emulator-5554")
DEVICE = "/data/local/tmp/journey_sim"
CDB = os.path.join(ROOT, "engine", "runtime", "cards_en.cdb")
SCRIPTS = os.path.join(ROOT, "engine", "runtime", "script")
JOURNEY = os.path.join(ROOT, "engine", "journey")
LUA_FILES = sorted(f for f in os.listdir(JOURNEY) if f.startswith("journey_") and f.endswith(".lua"))
DRIVER = 999999999
VARIANT_BASE = 1_900_000_000
RULE_BASE = 1_950_000_000
FILLER = 27288416  # Mokey Mokey: a Normal Monster that does nothing

DECK, HAND, MZONE, SZONE, GRAVE, REMOVED, EXTRA = 0x1, 0x2, 0x4, 0x8, 0x10, 0x20, 0x40
ATTACK, DEFENSE, SET = 0x1, 0x4, 0x8
STAT = {"power": ("atk", 1), "armor": ("def", 1), "weak": ("atk", -1), "frail": ("def", -1),
        "lighten": ("level", -1), "heavy": ("level", 1), "veteran": ("both", 1)}


class Case:
    """cards: [(player, code or "v1", location, position)], variants: [(base, [(mod, value[, grown])])],
    rules: (id, value[, data[, grown]])"""

    def __init__(self, name, lua, cards=(), variants=(), rules0=(), rules1=(), lp=(8000, 8000), deck=20,
                 hand=(0, 0), seed=1, mode="drive", prompts=600, decks=None, shown=None, cap=(0, 0), answer=None, breaks=None):
        self.name, self.lua, self.cards, self.variants = name, lua, list(cards), list(variants)
        self.rules = [list(rules0), list(rules1)]
        self.lp, self.deck, self.hand, self.seed, self.mode, self.prompts = lp, deck, hand, seed, mode, prompts
        self.decks = decks  # optional: [main codes of player 0, of player 1] instead of filler
        # optional: the sigils/modifiers the client is told about (HINT_JOURNEY), in order: (owner, card code, line)
        self.shown = shown
        self.answer = answer  # optional: (yes to optional effects 0/1, by a person's hand 0/1)
        self.breaks = breaks  # optional: how often the rule BREAK must cut a loop
        self.cap = cap  # the LP a recovery cannot go above, 0 = none (the duel gives the human player their max LP)


def adb(*args, check=True):
    r = subprocess.run([ADB, "-s", SERIAL, *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if check and r.returncode != 0:
        sys.exit(f"adb {' '.join(args)} failed: {r.stderr or r.stdout}")
    return r.stdout


def base_rows():
    db = sqlite3.connect(CDB)
    rows = {r[0]: r for r in db.execute("select id,alias,setcode,type,atk,def,level,race,attribute from datas")}
    db.close()
    return rows


ROWS = None


def tsv_line(row):
    return " ".join(str(int(x)) for x in row)


def variant_row(code, base, mods):
    """The run.cdb row Java writes: alias = original card, stat mods applied."""
    row = list(ROWS[base])
    row[0], row[1] = code, base
    atk, deff, level = row[4], row[5], row[6]
    for name, v, *_ in mods:
        if name not in STAT:
            continue
        stat, sign = STAT[name]
        if stat in ("atk", "both") and atk >= 0:
            atk = max(0, atk + sign * v)
        if stat in ("def", "both") and deff >= 0:
            deff = max(0, deff + sign * v)
        if stat == "level":
            level = (level & ~255) | max(1, min(12, (level & 255) + sign * v))
    row[4], row[5], row[6] = atk, deff, level
    return row


def write(path, text):
    with io.open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def prepare(case, folder, device_folder):
    os.makedirs(os.path.join(folder, "script"))
    rows = []
    variant_codes = []
    for i, (base, mods) in enumerate(case.variants, start=1):
        code = VARIANT_BASE + i
        variant_codes.append(code)
        rows.append(variant_row(code, base, mods))
        lua_mods = ",".join(f'{{"{m[0]}",' + ",".join(str(x) for x in m[1:]) + "}" for m in mods)
        write(os.path.join(folder, "script", f"c{code}.lua"),
              f'local s,id=GetID()\nDuel.LoadScript("journey_mods.lua")\nJourney.Variant(s,{base},{{{lua_mods}}},{ROWS[base][1]})\n')
    rule_lines = []
    n = 0
    for player in (0, 1):
        for rule in case.rules[player]:
            env, value = rule[0], rule[1]
            # optional third item: the rule's data (integers), as Java passes it
            data = ("," + "{" + ",".join(str(int(x)) for x in rule[2]) + "}") if len(rule) > 2 and rule[2] is not None else ""
            if len(rule) > 3:  # fourth item: what a growing sigil has collected so far
                data = (data or ",nil") + f",{int(rule[3])}"
            n += 1
            code = RULE_BASE + n
            rows.append((code, 0, 0, 2, 0, 0, 0, 0, 0))
            write(os.path.join(folder, "script", f"c{code}.lua"),
                  f'local s,id=GetID()\nDuel.LoadScript("journey_env.lua")\nJourneyEnv.Rule(s,"{env}",{value}{data})\n')
            rule_lines.append(f"rule {player} {code}")
    rows.append((DRIVER, 0, 0, 0x20002, 0, 0, 0, 0, 0))
    write(os.path.join(folder, "script", f"c{DRIVER}.lua"), "local s,id=GetID()\ns.initial_effect=T.driver.initial_effect\n")
    write(os.path.join(folder, "extra.tsv"), "".join(tsv_line(r) + "\n" for r in rows))

    def real(code):
        return variant_codes[int(code[1:]) - 1] if isinstance(code, str) else code

    lines = [f"cards {DEVICE}/cards.tsv", f"cards {device_folder}/extra.tsv",
             f"scripts {device_folder}/script", f"scripts {DEVICE}/journey", f"scripts {DEVICE}/script",
             f"seed {case.seed}",
             f"mode {case.mode}" + (f" {case.prompts}" if case.mode == "random" else "")]
    if case.answer:
        lines.append(f"answer {case.answer[0]} {case.answer[1]}")
    for p in (0, 1):
        lines.append(f"lp {p} {case.lp[p]} {case.hand[p]} {case.cap[p]}")
    lines += rule_lines
    lines.append(f"card 0 {DRIVER} {REMOVED} {ATTACK}")
    for p in (0, 1):
        deck = case.decks[p] if case.decks else [FILLER] * case.deck
        for code in deck:
            lines.append(f"card {p} {real(code)} {EXTRA if ROWS_is_extra(real(code), case) else DECK} {SET}")
    for player, code, loc, pos in case.cards:
        lines.append(f"card {player} {real(code)} {loc} {pos}")
    codes = ",".join(str(c) for c in variant_codes)
    write(os.path.join(folder, "case.lua"), f"V={{{codes}}}\n" + case.lua)
    lines += [f"lua {DEVICE}/prelude.lua", f"lua {device_folder}/case.lua"]
    write(os.path.join(folder, "scenario.txt"), "\n".join(lines) + "\n")


def ROWS_is_extra(code, case):
    base = code
    if VARIANT_BASE < code < RULE_BASE:
        base = case.variants[code - VARIANT_BASE - 1][0]
    return bool(ROWS[base][3] & 0x4802040)


def digest(paths):
    h = hashlib.md5()
    for path in paths:
        h.update(os.path.relpath(path, ROOT).encode())
        with open(path, "rb") as f:
            h.update(f.read())
    return h.hexdigest()


def push_tree(local_dir, device_dir):
    """Pushes a folder as one tar file (thousands of small files are slow one by one)."""
    with tempfile.NamedTemporaryFile(suffix=".tar", delete=False) as tmp:
        name = tmp.name
    with tarfile.open(name, "w") as tar:
        tar.add(local_dir, arcname=".")
    adb("push", name, "/data/local/tmp/journey_sim.tar")
    adb("shell", f"mkdir -p {device_dir} && tar -xf /data/local/tmp/journey_sim.tar -C {device_dir} && rm /data/local/tmp/journey_sim.tar")
    os.unlink(name)


def setup_device():
    exe = os.path.join(HERE, "build", "journey_sim")
    if not os.path.exists(exe):
        sys.exit("build first: python tools/journey_sim/build.py")
    scripts = sorted(os.path.join(SCRIPTS, f) for f in os.listdir(SCRIPTS) if f.endswith(".lua"))
    stamp = digest(scripts + [CDB])
    if adb("shell", f"cat {DEVICE}/stamp 2>/dev/null", check=False).strip() != stamp:
        adb("shell", f"rm -rf {DEVICE}")
        push_tree(SCRIPTS, f"{DEVICE}/script")
        with tempfile.TemporaryDirectory() as tmp:
            write(os.path.join(tmp, "cards.tsv"), "".join(tsv_line(r) + "\n" for r in ROWS.values()))
            write(os.path.join(tmp, "stamp"), stamp)
            adb("push", os.path.join(tmp, "cards.tsv"), f"{DEVICE}/cards.tsv")
            adb("push", os.path.join(tmp, "stamp"), f"{DEVICE}/stamp")
    adb("shell", f"mkdir -p {DEVICE}/journey")
    for fn in LUA_FILES:
        adb("push", os.path.join(JOURNEY, fn), f"{DEVICE}/journey/{fn}")
    adb("push", os.path.join(HERE, "prelude.lua"), f"{DEVICE}/prelude.lua")
    adb("push", exe, f"{DEVICE}/journey_sim")
    adb("shell", f"chmod 755 {DEVICE}/journey_sim")


def run_cases_local(cases):
    """GOAT_SIM_LOCAL=1: runs the cases with journey_sim.exe on this PC (python tools/journey_sim/build_win.py)."""
    import batch
    global ROWS
    batch.prepare()  # loads ROWS, copies scripts and cards next to the exe, sets DEVICE to that folder
    shutil.copy(os.path.join(HERE, "prelude.lua"), os.path.join(batch.LOCAL_DIR, "prelude.lua"))
    work = tempfile.mkdtemp(prefix="journey_sim_")
    out = []
    try:
        def run(item):
            i, case = item
            folder = os.path.join(work, str(i))
            prepare(case, folder, folder.replace("\\", "/"))
            try:
                r = subprocess.run([batch.LOCAL_EXE, os.path.join(folder, "scenario.txt").replace("\\", "/")],
                                   capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60)
            except subprocess.TimeoutExpired:
                return case, ["END hang"]
            return case, (r.stdout + r.stderr).strip().splitlines()

        with ThreadPoolExecutor(batch.SHARDS) as pool:
            out = list(pool.map(run, enumerate(cases)))
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return out


def run_cases(cases, verbose=False):
    """Returns [(case, output lines)]."""
    global ROWS
    if os.environ.get("GOAT_SIM_LOCAL", "") not in ("", "0"):
        return run_cases_local(cases)
    ROWS = base_rows()
    setup_device()
    work = tempfile.mkdtemp(prefix="journey_sim_")
    try:
        for i, case in enumerate(cases):
            prepare(case, os.path.join(work, str(i)), f"{DEVICE}/cases/{i}")
        write(os.path.join(work, "run.sh"),
              f"cd {DEVICE}/cases\n"
              f"for i in $(seq 0 {len(cases) - 1}); do echo \"=== $i\"; timeout 30 {DEVICE}/journey_sim $i/scenario.txt 2>&1; "
              f"echo \"EXIT $?\"; done\n")
        adb("shell", f"rm -rf {DEVICE}/cases")
        push_tree(work, f"{DEVICE}/cases")
        out = adb("shell", f"sh {DEVICE}/cases/run.sh")
    finally:
        shutil.rmtree(work, ignore_errors=True)
    blocks = re.split(r"^=== (\d+)\s*$", out, flags=re.M)
    results = {int(blocks[k]): blocks[k + 1].strip().splitlines() for k in range(1, len(blocks), 2)}
    return [(case, results.get(i, ["END no-output"])) for i, case in enumerate(cases)]


def report(results, verbose=False):
    """Prints the checks of driven cases and returns the number of failures."""
    passed = failed = 0
    for case, lines in results:
        checks = [ln for ln in lines if ln.startswith(("MSG PASS ", "MSG FAIL "))]
        bad = [ln for ln in lines if ln.startswith(("ERR ", "MSG FAIL "))]
        if getattr(case, "shown", None) is not None:
            got = [(int(ln.split()[1]), int(ln.split()[2]) >> 20, int(ln.split()[2]) & 0xFFFFF) for ln in lines if ln.startswith("HINT204 ")]
            checks.append("MSG PASS shown" if got == list(case.shown) else "MSG FAIL shown")
            if got != list(case.shown):
                bad.append(f"MSG FAIL shown: got {got} want {list(case.shown)}")
        if getattr(case, "breaks", None) is not None:
            got = sum(1 for ln in lines if ln.startswith("BREAK "))
            checks.append("MSG PASS breaks" if got == case.breaks else "MSG FAIL breaks")
            if got != case.breaks:
                bad.append(f"MSG FAIL breaks: got {got} want {case.breaks}")
        end = next((ln for ln in lines if ln.startswith("END ")), "END crashed")
        ok = not bad and end.startswith("END " + getattr(case, "ends", "done")) and bool(checks)  # case.ends = "win": the duel must end
        passed += sum(1 for ln in checks if ln.startswith("MSG PASS "))
        if not ok:
            failed += 1
            print(f"FAIL {case.name}")
            for ln in lines[-12:]:
                print("     " + ln)
        elif verbose:
            print(f"PASS {case.name}")
    print(f"{len(results) - failed}/{len(results)} cases passed ({passed} checks)")
    return failed
