#!/usr/bin/env python3
"""Builds journey_sim.exe (ocgcore + Lua + sim.cpp) for Windows with Zig's clang, to run duels on the PC itself.

Needs Zig: `pip install ziglang` (or set GOAT_ZIG to zig.exe). Output: tools/journey_sim/build_win/journey_sim.exe
Nothing here touches the Android app or the emulator.
"""
import concurrent.futures
import glob
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CORE = os.path.join(ROOT, "android", "deps", "edopro", "subprojects", "ocgcore")
LUA = os.path.join(CORE, "lua")
BUILD = os.path.join(HERE, os.environ.get("GOAT_SIM_BUILD", "build_win"))  # another folder: try a changed core while tests use the old one
LUA_FILES = ("lapi lauxlib lbaselib lcode lctype ldebug ldo ldump lfunc lgc llex lmathlib lmem lobject lopcodes "
             "lparser lstate lstring lstrlib ltable ltablib ltm lundump lvm lzio liolib").split()


def zig():
    for cand in (os.environ.get("GOAT_ZIG"), shutil.which("zig")):
        if cand and os.path.exists(cand):
            return [cand]
    r = subprocess.run([sys.executable, "-m", "ziglang", "version"], capture_output=True, text=True)
    if r.returncode == 0:
        return [sys.executable, "-m", "ziglang"]
    sys.exit("Zig not found: pip install ziglang (or set GOAT_ZIG)")


def main():
    os.makedirs(BUILD, exist_ok=True)
    base = zig() + ["c++", "-target", "x86_64-windows-gnu", "-std=c++17", "-O2", "-w", "-fexceptions", "-DNDEBUG"]
    jobs = [(os.path.join(LUA, "src", f + ".c"),
             ["-x", "c++", "-include", os.path.join(LUA, "luaconf-customize.h"), "-I" + os.path.join(LUA, "src")])
            for f in LUA_FILES]
    jobs += [(f, ["-fno-rtti", "-I" + os.path.join(LUA, "src"), "-I" + CORE])
             for f in glob.glob(os.path.join(CORE, "*.cpp")) + [os.path.join(HERE, "sim.cpp")]]

    def build(job):
        src, flags = job
        obj = os.path.join(BUILD, os.path.basename(src) + ".o")
        r = subprocess.run(base + flags + ["-c", src, "-o", obj], capture_output=True, text=True)
        return obj, r.returncode, r.stderr

    with concurrent.futures.ThreadPoolExecutor(os.cpu_count() or 4) as pool:
        done = list(pool.map(build, jobs))
    failed = [err for _, code, err in done if code]
    if failed:
        sys.exit("\n".join(failed)[:6000])
    out = os.path.join(BUILD, "journey_sim.exe")
    r = subprocess.run(base[:len(zig()) + 3] + ["-o", out] + [o for o, _, _ in done], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr[:6000])
    print("built", out)


if __name__ == "__main__":
    main()
