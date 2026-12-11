#!/usr/bin/env python3
"""Builds journey_sim (ocgcore + Lua + sim.cpp) with the NDK compiler, for an x86_64 Android emulator.

The program runs on the emulator from /data/local/tmp (no app involved); journey_sim.py pushes it.
Output: tools/journey_sim/build/journey_sim
"""
import concurrent.futures
import glob
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CORE = os.path.join(ROOT, "android", "deps", "edopro", "subprojects", "ocgcore")
LUA = os.path.join(CORE, "lua")
BUILD = os.path.join(HERE, "build")
SDK = os.environ.get("ANDROID_HOME", os.path.join(os.environ.get("LOCALAPPDATA", ""), "Android", "Sdk"))
LUA_FILES = ("lapi lauxlib lbaselib lcode lctype ldebug ldo ldump lfunc lgc llex lmathlib lmem lobject lopcodes "
             "lparser lstate lstring lstrlib ltable ltablib ltm lundump lvm lzio liolib").split()


def compiler():
    found = sorted(glob.glob(os.path.join(SDK, "ndk", "*", "toolchains", "llvm", "prebuilt", "*", "bin", "clang++*")))
    exe = [f for f in found if os.path.basename(f) in ("clang++", "clang++.exe")]
    if not exe:
        sys.exit(f"no NDK clang++ under {SDK}")
    return exe[-1]


def main():
    os.makedirs(BUILD, exist_ok=True)
    base = [compiler(), "--target=x86_64-linux-android24", "-std=c++17", "-O1", "-w", "-fexceptions", "-DNDEBUG"]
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

    with concurrent.futures.ThreadPoolExecutor(max(2, (os.cpu_count() or 4) // 2)) as pool:
        done = list(pool.map(build, jobs))
    failed = [err for _, code, err in done if code]
    if failed:
        sys.exit("\n".join(failed)[:4000])
    out = os.path.join(BUILD, "journey_sim")
    r = subprocess.run(base[:2] + ["-static", "-static-libstdc++", "-o", out] + [o for o, _, _ in done],
                       capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr[:4000])
    print("built", out)


if __name__ == "__main__":
    main()
