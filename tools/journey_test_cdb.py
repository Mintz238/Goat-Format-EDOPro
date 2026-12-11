#!/usr/bin/env python3
"""Builds a hand-made Journey run database for device tests and pushes it to the debug APK.

Step 5 (Java) generates run.cdb for real runs; this tool does the same by hand so the
modifier library (step 3) and WindBot (step 4) can be tested before that exists.

  python tools/journey_test_cdb.py 5053103:power=500 55144522:insight=1 \\
      --bot-deck "1900000001x20,1900000002x3" [--lang en] [--no-push]

Each positional argument is one variant: <original code>:<mod>=<value>,... ; variants get
codes 1900000001, 1900000002, ... in the order given. Stat mods change the row
(power: +ATK, armor: +DEF, lighten: -Level); every mod adds a modifier line (shown as tier C) to the text.

On the device (com.goatpro.classic.debug) it writes
  files/GoatPro/journey/run.cdb, files/GoatPro/journey/script/c<code>.lua
and with --bot-deck also files/GoatPro/data/bot_decks/journey_test.ydk. Then:

  python tools/goat_debug.py testduel --main 1900000001x20 --bot-deck bot_decks/journey_test.ydk \\
      --extra-cdb <printed path> --extra-script-dir <printed path>

(From Git Bash, prefix that command with MSYS_NO_PATHCONV=1 or the /data/... paths get rewritten.)
"""
import argparse
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VARIANT_BASE = 1_900_000_000
PKG = os.environ.get("GOAT_PKG", "com.goatpro.classic.debug")
SERIAL = os.environ.get("GOAT_SERIAL", "emulator-5554")
ADB = os.environ.get("GOAT_ADB", "adb")
DEVICE_GOAT = f"/data/data/{PKG}/files/GoatPro"
STAT = {"power": ("atk", 1), "armor": ("def", 1), "lighten": ("level", -1)}


def parse_variant(arg):
    code, _, mods = arg.partition(":")
    out = []
    for m in filter(None, mods.split(",")):
        name, _, v = m.partition("=")
        out.append((name.strip(), int(v or 1)))
    return int(code), out


def modify_line(name, v):
    if name in STAT:
        sign = "+" if STAT[name][1] * v >= 0 else "-"
        label = {"power": "ATK", "armor": "DEF", "lighten": "Level"}[name]
        return f"\ue000{label} {sign}{abs(v)}"
    return f"\ue000{name} {v}"


def build(variants, lang, out_dir):
    src = sqlite3.connect(os.path.join(ROOT, "data", f"cards_{lang}.cdb"))
    os.makedirs(os.path.join(out_dir, "script"), exist_ok=True)
    db_path = os.path.join(out_dir, "run.cdb")
    dst = sqlite3.connect(db_path)
    for (sql,) in src.execute("select sql from sqlite_master where type='table' and name in ('datas','texts')"):
        dst.execute(sql)
    codes = []
    for i, (base, mods) in enumerate(variants, start=1):
        code = VARIANT_BASE + i
        row = src.execute("select * from datas where id=?", (base,)).fetchone()
        text = src.execute("select * from texts where id=?", (base,)).fetchone()
        if not row or not text:
            sys.exit(f"card {base} not in cards_{lang}.cdb")
        cols = [c[1] for c in src.execute("pragma table_info(datas)")]
        d = dict(zip(cols, row))
        d["id"], d["alias"] = code, base
        for name, v in mods:
            if name in STAT:
                col, sign = STAT[name]
                if col == "level":  # low byte only; higher bytes hold Pendulum scales
                    d[col] = (d[col] & ~0xff) | max(1, (d[col] & 0xff) - v)
                elif d[col] >= 0:  # '?' ATK/DEF stays
                    d[col] = max(0, d[col] + sign * v)
        dst.execute(f"insert into datas values ({','.join('?' * len(cols))})", [d[c] for c in cols])
        t = list(text)
        t[0] = code
        lines = [modify_line(n, v) for n, v in mods]
        t[2] = t[2].rstrip() + "\n" + "\n".join(lines)
        for k, line in enumerate(lines[:16]):  # str<k+1>: description of the mod's own effects
            t[3 + k] = line
        dst.execute(f"insert into texts values ({','.join('?' * len(t))})", t)
        lua_mods = ",".join(f'{{"{n}",{v}}}' for n, v in mods)
        with open(os.path.join(out_dir, "script", f"c{code}.lua"), "w", encoding="utf-8", newline="\n") as f:
            f.write("-- Journey variant (test)\nlocal s,id=GetID()\nDuel.LoadScript(\"journey_mods.lua\")\n"
                    f"Journey.Variant(s,{base},{{{lua_mods}}})\n")
        codes.append(code)
        print(f"{code} = {text[1]} ({base}) {mods}  ATK {d['atk']} DEF {d['def']} Lv {d['level'] & 0xff}")
    dst.commit()
    dst.close()
    return codes


def parse_ids(spec):
    out = []
    for part in filter(None, spec.split(",")):
        code, _, n = part.partition("x")
        out += [code] * int(n or 1)
    return out


def adb(*args):
    r = subprocess.run([ADB, "-s", SERIAL, *args], capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit(f"adb {' '.join(args)} failed: {r.stderr or r.stdout}")
    return r.stdout


def push(local, device_path):
    tmp = "/data/local/tmp/" + os.path.basename(local)
    adb("push", local, tmp)
    adb("shell", f"run-as {PKG} sh -c 'mkdir -p \"$(dirname {device_path})\" && cat {tmp} > {device_path}'")
    adb("shell", "rm", "-f", tmp)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("variants", nargs="+", help="<code>:<mod>=<v>,...")
    ap.add_argument("--lang", default="en", choices=["en", "vi"])
    ap.add_argument("--bot-deck", help="main deck codes for data/bot_decks/journey_test.ydk, e.g. 1900000001x20,83764718")
    ap.add_argument("--bot-extra", default="")
    ap.add_argument("--out", help="local output dir (default: temp)")
    ap.add_argument("--no-push", action="store_true")
    a = ap.parse_args()

    out = a.out or tempfile.mkdtemp(prefix="journey_test_")
    build([parse_variant(v) for v in a.variants], a.lang, out)
    if a.bot_deck:
        with open(os.path.join(out, "journey_test.ydk"), "w", encoding="utf-8", newline="\n") as f:
            f.write("#created by journey_test_cdb.py\n#main\n" + "\n".join(parse_ids(a.bot_deck))
                    + "\n#extra\n" + "\n".join(parse_ids(a.bot_extra)) + "\n!side\n")
    if a.no_push:
        print(f"written to {out}")
        return
    adb("shell", f"run-as {PKG} rm -rf {DEVICE_GOAT}/journey")
    push(os.path.join(out, "run.cdb"), f"{DEVICE_GOAT}/journey/run.cdb")
    for fn in sorted(os.listdir(os.path.join(out, "script"))):
        push(os.path.join(out, "script", fn), f"{DEVICE_GOAT}/journey/script/{fn}")
    if a.bot_deck:
        push(os.path.join(out, "journey_test.ydk"), f"{DEVICE_GOAT}/data/bot_decks/journey_test.ydk")
    if not a.out:
        shutil.rmtree(out, ignore_errors=True)
    print(f"--extra-cdb {DEVICE_GOAT}/journey/run.cdb --extra-script-dir {DEVICE_GOAT}/journey/script/")


if __name__ == "__main__":
    main()
