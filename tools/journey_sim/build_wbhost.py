#!/usr/bin/env python3
"""Builds build_win/wbhost.exe: the PC duel host for WindBot-vs-WindBot tests (see wbhost.cpp).

Run `python tools/journey_sim/build_win.py` once first: this reuses its ocgcore/Lua object files.
"""
import glob
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_win as bw  # noqa: E402


def main():
    objs = [o for o in glob.glob(os.path.join(bw.BUILD, "*.o")) if not o.endswith("sim.cpp.o") and not o.endswith("wbhost.cpp.o")]
    if not objs:
        sys.exit("run build_win.py first")
    base = bw.zig() + ["c++", "-target", "x86_64-windows-gnu", "-std=c++17", "-O2", "-w", "-fexceptions", "-DNDEBUG"]
    obj = os.path.join(bw.BUILD, "wbhost.cpp.o")
    r = subprocess.run(base + ["-fno-rtti", "-I" + bw.CORE, "-c", os.path.join(bw.HERE, "wbhost.cpp"), "-o", obj], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr[:8000])
    out = os.environ.get("GOAT_WBHOST") or os.path.join(bw.BUILD, "wbhost.exe")  # another name while others play with it
    r = subprocess.run(base[:len(bw.zig()) + 3] + ["-o", out, obj] + objs + ["-lws2_32"], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr[:8000])
    print("built", out)


if __name__ == "__main__":
    main()
