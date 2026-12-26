#!/usr/bin/env python3
"""Builds Classic Goat Pro for Windows from the SAME sources as the APK.

    python tools/build_windows.py                 # everything -> release_stage/ClassicGoatPro-Windows-v<ver>/ + .zip
    python tools/build_windows.py --debug         # debug build (dev tools, duel debug bridge, own data folder)
    python tools/build_windows.py --skip-engine --skip-windbot   # reuse the last engine / bot build

One code base, two packages:
  lobby    app/                     -> app/dist           (APK: assets/lobby)
  data     tools/prepare_android_assets.pack_goat_data_zip -> goat_data.zip (the very file the APK ships)
  engine   android/deps/edopro      -> GoatDuel.exe       (APK: libEDOProClient.so, same C++ tree)
  bot      engine/windbot/net8/WindBotAndroid.csproj -> win-x64 (APK: linux-bionic, same project)
  host     desktop/GoatPro.cpp      -> ClassicGoatPro.exe (APK: GoatLobbyActivity.java)

Toolchain (already on the build PC, see docs/WINDOWS_BUILD.md): Visual Studio 18 (MSVC 14.51),
Windows SDK headers/libs unpacked by xwin in data/raw/winsdk, vcpkg x86-windows-static in data/raw/vcpkg,
tools/bin/premake5.exe, Zig (pip install ziglang) for the .rc files, the .NET SDK, Node.
"""
import argparse
import glob
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
EDOPRO = os.path.join(ROOT, "android", "deps", "edopro")
DESKTOP = os.path.join(ROOT, "desktop")
STAGE = os.path.join(ROOT, "android_stage")
WIN_BUILD = os.path.join(STAGE, "win_build")
WINSDK = os.path.join(ROOT, "data", "raw", "winsdk", "Windows Kits", "10")
SDK_VER = "10.0.26100"
VCPKG = os.path.join(ROOT, "data", "raw", "vcpkg")
VCPKG_X86 = os.path.join(VCPKG, "installed", "x86-windows-static")
WEBVIEW2_VER = "1.0.3240.44"
WEBVIEW2 = os.path.join(ROOT, "tools", "bin", "webview2", "pkg", "build", "native")
VS_ROOT = r"C:\Program Files\Microsoft Visual Studio\18\Community"


def run(cmd, cwd=None, env=None):
    print(">", " ".join(f'"{c}"' if " " in str(c) else str(c) for c in cmd), flush=True)
    r = subprocess.run(cmd, cwd=cwd, env=env)
    if r.returncode != 0:
        sys.exit(f"command failed ({r.returncode}): {cmd[0]}")


def version_meta():
    with open(os.path.join(ROOT, "version.json"), encoding="utf-8") as f:
        return json.load(f)


def msvc_dir():
    found = sorted(glob.glob(os.path.join(VS_ROOT, "VC", "Tools", "MSVC", "*")))
    if not found:
        sys.exit("MSVC not found under " + VS_ROOT)
    return found[-1]


def msvc_env():
    msvc = msvc_dir()
    env = dict(os.environ)
    env["INCLUDE"] = ";".join([os.path.join(msvc, "include")] + [os.path.join(WINSDK, "Include", SDK_VER, d) for d in ("ucrt", "um", "shared", "winrt")])
    env["LIB"] = ";".join([os.path.join(msvc, "lib", "x86"), os.path.join(WINSDK, "Lib", SDK_VER, "ucrt", "x86"), os.path.join(WINSDK, "Lib", SDK_VER, "um", "x86")])
    env["PATH"] = os.path.join(msvc, "bin", "Hostx64", "x86") + os.pathsep + env.get("PATH", "")
    return env


def zig_rc(rc_path, res_path):
    run([sys.executable, "-m", "ziglang", "rc", "/fo", res_path, "--", rc_path], cwd=os.path.dirname(rc_path))


def write_rc(name, description, manifest, out_dir):
    v = version_meta()["versionName"]
    parts = (v.split(".") + ["0", "0", "0"])[:3]
    with open(os.path.join(DESKTOP, "resources.rc.in"), encoding="utf-8") as f:
        rc = f.read()
    for k, val in {"@V1@": parts[0], "@V2@": parts[1], "@V3@": parts[2], "@VERSION@": v, "@NAME@": name,
                   "@DESCRIPTION@": description, "@MANIFEST@": manifest.replace("\\", "/")}.items():
        rc = rc.replace(k, val)
    os.makedirs(out_dir, exist_ok=True)
    shutil.copy2(os.path.join(DESKTOP, "goatpro.ico"), os.path.join(out_dir, "goatpro.ico"))
    rc_path = os.path.join(out_dir, name + ".rc")
    with open(rc_path, "w", encoding="utf-8") as f:
        f.write(rc)
    res_path = os.path.join(out_dir, name + ".res")
    zig_rc(rc_path, res_path)
    return res_path


# ------------------------------------------------------------------ lobby + data (shared with the APK)

def build_lobby():
    npm = shutil.which("npm") or shutil.which("npm.cmd")
    run([npm, "run", "build"], cwd=os.path.join(ROOT, "app"))


def build_data():
    """The exact goat_data.zip the APK ships (same function, same output file)."""
    import prepare_android_assets as paa
    paa.prepare_mobile_pics()
    paa.pack_goat_data_zip()
    return os.path.join(paa.ANDROID_ASSETS, "goat_data.zip")


# ------------------------------------------------------------------ duel engine (android/deps/edopro)

def build_engine():
    build_dir = os.path.join(EDOPRO, "build")
    # premake writes the font as C++ every time: the same text keeps its old time, or the Android libraries would look out of date
    font = os.path.join(EDOPRO, "gframe", "CGUITTFont", "bundled_font.cpp")
    old = (open(font, "rb").read(), os.stat(font)) if os.path.exists(font) else None
    run([os.path.join(ROOT, "tools", "bin", "premake5.exe"), "vs2022", "--sound=sfml,miniaudio",
         "--vcpkg-root=" + os.path.relpath(VCPKG, EDOPRO), "--bundled-font=segoeui.ttf", "--no-irrlicht-vendored-deps"], cwd=EDOPRO)
    if old and open(font, "rb").read() == old[0]:
        os.utime(font, ns=(old[1].st_atime_ns, old[1].st_mtime_ns))
    res = write_rc("GoatDuel", "Classic Goat Pro duel", os.path.join(EDOPRO, "gframe", "ygopro.exe.manifest"), os.path.join(WIN_BUILD, "engine_res"))
    msvc = msvc_dir()
    props = f"""<Project>
  <PropertyGroup>
    <XWinSdkRoot>{WINSDK}</XWinSdkRoot>
    <GenerateManifest>false</GenerateManifest>
    <EmbedManifest>false</EmbedManifest>
  </PropertyGroup>
  <Import Project="{os.path.join(VCPKG, 'scripts', 'buildsystems', 'msbuild', 'vcpkg.props')}" />
</Project>
"""
    targets = f"""<Project>
  <PropertyGroup>
    <IncludePath>{msvc}\\include;$(XWinSdkRoot)\\Include\\{SDK_VER}\\ucrt;$(XWinSdkRoot)\\Include\\{SDK_VER}\\um;$(XWinSdkRoot)\\Include\\{SDK_VER}\\shared;$(XWinSdkRoot)\\Include\\{SDK_VER}\\winrt;$(IncludePath)</IncludePath>
    <LibraryPath>{msvc}\\lib\\x86;$(XWinSdkRoot)\\Lib\\{SDK_VER}\\ucrt\\x86;$(XWinSdkRoot)\\Lib\\{SDK_VER}\\um\\x86;$(LibraryPath)</LibraryPath>
  </PropertyGroup>
  <ItemDefinitionGroup>
    <!-- the sources are UTF-8 (Vietnamese text): clang on android reads them as UTF-8 too -->
    <ClCompile><AdditionalOptions>/utf-8 %(AdditionalOptions)</AdditionalOptions></ClCompile>
  </ItemDefinitionGroup>
  <ItemDefinitionGroup Condition="'$(ProjectName)'=='ygopro'">
    <!-- the .map next to ygopro.exe turns a crash dump address (crashdumps/*.mdmp) into a function name -->
    <Link><AdditionalDependencies>{res};%(AdditionalDependencies)</AdditionalDependencies><GenerateMapFile>true</GenerateMapFile></Link>
  </ItemDefinitionGroup>
  <ItemGroup>
    <!-- rc.exe is not part of the unpacked SDK: the icon/manifest come from {os.path.basename(res)} (zig rc) -->
    <ResourceCompile Remove="@(ResourceCompile)" />
  </ItemGroup>
  <Import Project="{os.path.join(VCPKG, 'scripts', 'buildsystems', 'msbuild', 'vcpkg.targets')}" />
</Project>
"""
    with open(os.path.join(build_dir, "Directory.Build.props"), "w", encoding="utf-8") as f:
        f.write(props)
    with open(os.path.join(build_dir, "Directory.Build.targets"), "w", encoding="utf-8") as f:
        f.write(targets)
    toolsets = os.listdir(os.path.join(VS_ROOT, "MSBuild", "Microsoft", "VC", "v180", "Platforms", "Win32", "PlatformToolsets"))
    run([os.path.join(VS_ROOT, "MSBuild", "Current", "Bin", "MSBuild.exe"), "ygo.sln", "/t:ygopro", "/p:Configuration=Release",
         "/p:Platform=Win32", "/m", "/nologo", "/v:m", f"/p:PlatformToolset={sorted(toolsets)[-1]}",
         "/p:WindowsSDKInstalled=true", "/p:WindowsSDK_Desktop_Support=true", "/p:WindowsSDK_UAP_Support=true"], cwd=build_dir)
    exe = os.path.join(EDOPRO, "bin", "release", "ygopro.exe")
    if not os.path.exists(exe):
        sys.exit("engine build produced no " + exe)
    return exe


# ------------------------------------------------------------------ WindBot (engine/windbot, same project as the APK)

def build_windbot():
    """win-x64, trimmed like the APK's runtime, then the same refcheck gate as prepare_android_assets."""
    out = os.path.join(STAGE, "wb_pub_win-x64")
    shutil.rmtree(out, ignore_errors=True)
    run(["dotnet", "publish", "WindBotAndroid.csproj", "-c", "Release", "-r", "win-x64", "--self-contained",
         "-p:PublishSingleFile=false", "-p:PublishTrimmed=true",
         "-p:BaseIntermediateOutputPath=" + os.path.join(STAGE, "obj_win-x64") + os.sep, "-o", out, "-nologo", "-v", "q"],
        cwd=os.path.join(ROOT, "engine", "windbot", "net8"))
    run(["dotnet", "run", "-v", "q", "--project", os.path.join(ROOT, "tools", "windbot_refcheck"), "--", out])
    return out


# ------------------------------------------------------------------ host (desktop/GoatPro.cpp)

def ensure_webview2_sdk():
    if os.path.exists(os.path.join(WEBVIEW2, "include", "WebView2.h")):
        return
    pkg_dir = os.path.dirname(os.path.dirname(WEBVIEW2))
    os.makedirs(pkg_dir, exist_ok=True)
    nupkg = os.path.join(os.path.dirname(pkg_dir), "wv2.nupkg")
    print("downloading WebView2 SDK", WEBVIEW2_VER)
    urllib.request.urlretrieve(f"https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/{WEBVIEW2_VER}", nupkg)
    with zipfile.ZipFile(nupkg) as z:
        z.extractall(pkg_dir)


def build_host():
    ensure_webview2_sdk()
    v = version_meta()
    out_dir = os.path.join(WIN_BUILD, "host")
    os.makedirs(out_dir, exist_ok=True)
    res = write_rc("ClassicGoatPro", "Classic Goat Pro", os.path.join(DESKTOP, "app.manifest"), out_dir)
    exe = os.path.join(out_dir, "ClassicGoatPro.exe")
    defines = [f'/DGOAT_VERSION_NAME="{v["versionName"]}"', f'/DGOAT_VERSION_CODE={int(v["appVersionCode"])}',
               f'/DGOAT_CONTENT_VERSION={int(v["contentVersion"])}', f'/DGOAT_REPO="{v["repoOwner"]}/{v["repoName"]}"',
               f'/DGOAT_CHANNEL="{v.get("channel", "main")}"',
               "/DUNICODE", "/D_UNICODE"]
    run([os.path.join(msvc_dir(), "bin", "Hostx64", "x86", "cl.exe"), "/nologo", "/std:c++17", "/EHsc", "/utf-8", "/MT", "/O2", "/W3", "/Zi",
         *defines,
         "/I" + os.path.join(WEBVIEW2, "include"), "/I" + os.path.join(VCPKG_X86, "include"),
         "/I" + os.path.join(ROOT, "android", "deps", "nlohmann-json", "include"),
         os.path.join(DESKTOP, "GoatPro.cpp"), "/Fo" + os.path.join(out_dir, "GoatPro.obj"), "/Fd" + os.path.join(out_dir, "GoatPro.pdb"),
         "/link", "/SUBSYSTEM:WINDOWS", "/MANIFEST:NO", "/DEBUG", "/OPT:REF", "/OUT:" + exe, res,
         os.path.join(WEBVIEW2, "x86", "WebView2LoaderStatic.lib"), os.path.join(VCPKG_X86, "lib", "sqlite3.lib"),
         "user32.lib", "gdi32.lib", "shell32.lib", "shlwapi.lib", "ole32.lib", "oleaut32.lib", "advapi32.lib", "version.lib",
         "winhttp.lib", "bcrypt.lib", "ws2_32.lib", "uuid.lib"], cwd=out_dir, env=msvc_env())
    return exe


# ------------------------------------------------------------------ package

def package(debug, engine_exe, windbot_dir, host_exe, data_zip, make_zip):
    v = version_meta()["versionName"]
    channel = version_meta().get("channel", "main")
    name = "ClassicGoatPro-Windows-" + ("" if channel == "main" else channel + "-") + f"v{v}" + ("-debug" if debug else "")
    root = os.path.join(ROOT, "release_stage", name)
    shutil.rmtree(root, ignore_errors=True)
    app = os.path.join(root, "app")
    os.makedirs(app)
    shutil.copy2(host_exe, os.path.join(root, "ClassicGoatPro.exe"))
    shutil.copy2(engine_exe, os.path.join(app, "GoatDuel.exe"))
    shutil.copytree(windbot_dir, os.path.join(app, "windbot"), ignore=shutil.ignore_patterns("*.pdb"))
    shutil.copytree(os.path.join(ROOT, "app", "dist"), os.path.join(app, "lobby"))
    shutil.copy2(data_zip, os.path.join(app, "goat_data.zip"))
    build_id = str(version_meta()["appVersionCode"]) + "-" + time.strftime("%Y%m%d%H%M%S")
    with open(os.path.join(app, "build_id.txt"), "w", encoding="utf-8") as f:
        f.write(build_id + "\n")
    if debug:
        with open(os.path.join(app, "debug.txt"), "w", encoding="utf-8") as f:
            f.write("debug build: dev tools, duel debug bridge on 127.0.0.1:17990, data in %LOCALAPPDATA%\\ClassicGoatProDebug\n")
    for lic in ("COPYING", "LICENSE"):
        src = os.path.join(ROOT, "android", lic)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(root, lic + ".txt"))
    print("package folder:", root)
    if make_zip:
        zpath = root + ".zip"
        if os.path.exists(zpath):
            os.remove(zpath)
        with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
            for d, _, files in os.walk(root):
                for fn in files:
                    full = os.path.join(d, fn)
                    z.write(full, os.path.join(name, os.path.relpath(full, root)))
        print(f"zip: {zpath} ({os.path.getsize(zpath) / 1048576:.1f} MB)")
        return zpath
    return root


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--debug", action="store_true",
                    help="like the debug APK: dev tools, debug bridges (17990 duel / 17991 lobby), own data folder; "
                         "the binaries are the same optimized ones (the switch is app/debug.txt)")
    ap.add_argument("--skip-lobby", action="store_true", help="reuse app/dist")
    ap.add_argument("--skip-data", action="store_true", help="reuse android/src/main/assets/goat_data.zip")
    ap.add_argument("--skip-engine", action="store_true", help="reuse the last GoatDuel build")
    ap.add_argument("--skip-windbot", action="store_true", help="reuse android_stage/wb_pub_win-x64")
    ap.add_argument("--no-zip", action="store_true")
    a = ap.parse_args()

    sys.path.insert(0, HERE)
    import prepare_android_assets as paa
    if not a.skip_lobby:
        build_lobby()
    elif paa.lobby_older_than():
        print("WARNING: --skip-lobby, but the lobby was built before the last change of", paa.lobby_older_than())
    zipped = os.path.join(paa.ANDROID_ASSETS, "goat_data.zip")
    if a.skip_data and os.path.getmtime(zipped) < paa.newest(*(src for src, _ in paa.data_files()))[0]:
        print("WARNING: --skip-data, but goat_data.zip is older than", paa.newest(*(src for src, _ in paa.data_files()))[1])
    data_zip = zipped if a.skip_data else build_data()
    engine_exe = os.path.join(EDOPRO, "bin", "release", "ygopro.exe") if a.skip_engine else build_engine()
    windbot_dir = os.path.join(STAGE, "wb_pub_win-x64") if a.skip_windbot else build_windbot()
    host_exe = build_host()
    package(a.debug, engine_exe, windbot_dir, host_exe, data_zip, not a.no_zip)


if __name__ == "__main__":
    main()
