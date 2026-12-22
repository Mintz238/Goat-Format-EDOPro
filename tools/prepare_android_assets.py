import json
import os
import shutil
import subprocess
import zipfile
from PIL import Image

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
DATA = os.path.join(ROOT, "data")
RUNTIME = os.path.join(ROOT, "engine", "runtime")
ASSETS = os.path.join(ROOT, "assets")
ANDROID_ASSETS = os.path.join(ROOT, "android", "src", "main", "assets")
STAGE = os.path.join(ROOT, "android_stage")
MOBILE_PICS = os.path.join(STAGE, "pics_mobile")


def load_version_meta():
    vpath = os.path.join(ROOT, "version.json")
    if os.path.exists(vpath):
        with open(vpath, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"versionName": "1.0.0", "appVersionCode": 1, "contentVersion": 1}

os.makedirs(ANDROID_ASSETS, exist_ok=True)
os.makedirs(MOBILE_PICS, exist_ok=True)

def prepare_mobile_pics():
    src_dir = os.path.join(RUNTIME, "pics")
    files = [f for f in os.listdir(src_dir) if f.lower().endswith(".jpg")]
    built = 0
    for f in files:
        src = os.path.join(src_dir, f)
        dst = os.path.join(MOBILE_PICS, f)
        if os.path.exists(dst) and os.path.getsize(dst) > 500:
            continue
        with Image.open(src) as im:
            im = im.convert("RGB")
            im_small = im.resize((340, 496), Image.Resampling.LANCZOS)
            im_small.save(dst, "JPEG", quality=82, optimize=True)
        built += 1
    print(f"Mobile pics ready: {len(files)} total ({built} resized this run)")

def add_dir_to_zip(zf, src_dir, arc_prefix):
    for root, _, files in os.walk(src_dir):
        for fn in files:
            full = os.path.join(root, fn)
            rel = os.path.relpath(full, src_dir).replace("\\", "/")
            arc = f"{arc_prefix}/{rel}" if arc_prefix else rel
            zf.write(full, arc)

def pack_goat_data_zip():
    vmeta = load_version_meta()
    zip_path = os.path.join(ANDROID_ASSETS, "goat_data.zip")
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        zf.writestr("version.txt", "goat_pro_v11\n")
        zf.writestr("content_version.txt", f"{int(vmeta.get('contentVersion', 1))}\n")
        zf.writestr("content_version_name.txt", f"{vmeta.get('versionName', '1.0.0')}\n")
        for f in ["cards_en.cdb", "cards_vi.cdb", "strings_en.conf", "strings_vi.conf", "rarity_tiers.txt"]:
            zf.write(os.path.join(RUNTIME, f), f)
        zf.write(os.path.join(RUNTIME, "config", "strings.conf"), "config/strings.conf")
        sys_conf = (
            "# Classic Goat Pro Android config\n"
            "use_d3d = 0\n"
            "use_image_scale = 0\n"
            "pro_version = 1360\n"
            "enable_sound = 1\n"
            "sound_volume = 65\n"
            "enable_music = 0\n"
            "music_volume = 50\n"
            "textfont = fonts/text_vi.ttf 16\n"
            "numfont = fonts/num_mono.ttf\n"
            "language = English\n"
            "skin = GoatPharaoh\n"
            "dpi_scale = 1.300000\n"
            "showFPS = 0\n"
            "noClientUpdates = 1\n"
            "topdown_view = 1\n"
            "imageDownloadThreads = 0\n"
            "maxExtraDeckSize = 999\n"
            "auto_search_limit = 0\n"
        )
        zf.writestr("config/system.conf", sys_conf)
        zf.write(os.path.join(RUNTIME, "fonts", "font.ttf"), "fonts/font.ttf")
        zf.write(os.path.join(RUNTIME, "fonts", "text_vi.ttf"), "fonts/text_vi.ttf")
        zf.write(os.path.join(RUNTIME, "fonts", "num_mono.ttf"), "fonts/num_mono.ttf")

        for folder, arc in [
            (os.path.join(RUNTIME, "lflists"), "lflists"),
            (os.path.join(RUNTIME, "script"), "script"),
            (os.path.join(RUNTIME, "textures"), "textures"),
            (os.path.join(RUNTIME, "sound"), "sound"),
            (os.path.join(MOBILE_PICS, "."), "pics"),
            (os.path.join(ASSETS, "skin", "GoatPharaoh"), "skin/GoatPharaoh"),
            # interfaces other than the classic one (tools/make_duel_skins.py, tools/make_duel_fonts.py)
            *[(os.path.join(ASSETS, "skin", d), f"skin/{d}")
              for d in sorted(os.listdir(os.path.join(ASSETS, "skin"))) if d.startswith("Goat_")],
            (os.path.join(ASSETS, "fonts", "duel"), "fonts/duel"),
            (os.path.join(ASSETS, "fx"), "textures/fx"),
            (os.path.join(ASSETS, "characters"), "assets/characters"),
            (os.path.join(ASSETS, "mats"), "assets/mats"),
            (os.path.join(ASSETS, "packs"), "assets/packs"),
            (os.path.join(ASSETS, "audio"), "assets/audio"),
            (os.path.join(DATA, "bot_decks"), "data/bot_decks"),
            (os.path.join(DATA, "starters"), "data/starters"),
        ]:
            add_dir_to_zip(zf, folder, arc)

        # Goat Pro Journey modifier library (tracked outside the gitignored runtime/).
        zf.write(os.path.join(ROOT, "engine", "journey", "journey_mods.lua"), "script/journey_mods.lua")
        zf.write(os.path.join(ROOT, "engine", "journey", "journey_env.lua"), "script/journey_env.lua")
        zf.write(os.path.join(ROOT, "engine", "journey", "journey_realm.lua"), "script/journey_realm.lua")
        # Debug bridge script; only loaded when duel_launch.json enables the bridge (debug APK).
        zf.write(os.path.join(ROOT, "engine", "debug", "goat_debug.lua"), "script/goat_debug.lua")

        for df in ["catalog.json", "packs.json", "campaign.json"]:
            zf.write(os.path.join(DATA, df), f"data/{df}")

        wb_rt = os.path.join(RUNTIME, "WindBot")
        add_dir_to_zip(zf, os.path.join(wb_rt, "Dialogs"), "WindBot/Dialogs")
        add_dir_to_zip(zf, os.path.join(DATA, "bot_decks"), "WindBot/Decks")
        if os.path.exists(os.path.join(wb_rt, "bots.json")):
            zf.write(os.path.join(wb_rt, "bots.json"), "WindBot/bots.json")

    mb = os.path.getsize(zip_path) / (1024 * 1024)
    print(f"Packed goat_data.zip: {mb:.2f} MB")

WINDBOT_NATIVE_LIBS = [
    "libwindbot_goat.so",
    "libhostfxr.so",
    "libhostpolicy.so",
    "libcoreclr.so",
    "libe_sqlite3.so",
    "libSystem.Globalization.Native.so",
    "libSystem.IO.Compression.Native.so",
    "libSystem.Native.so",
    "libSystem.Security.Cryptography.Native.OpenSsl.so",
]


def build_windbot_dll():
    """Publishes WindBotAndroid for linux-bionic (x64 + arm64) with the .NET runtime TRIMMED against the
    CURRENT bot code, and replaces the managed files in android_stage/wb_trim_* with the result.

    Never reuse an old trimmed runtime with a newer dll: the trimmer keeps only what the dll used when it
    ran, so new C# calls crashed the bot on the phone (v1.7.1: TypeLoadException StringComparison,
    MissingMethodException Enumerable.Take) while the PC arena, which has the whole runtime, showed nothing.
    (An untrimmed framework is not an option: the bot then exits silently at startup.)
    Native .so files are not touched (libcoreclr etc. come from the same 10.0.14 runtime pack).
    """
    proj_dir = os.path.join(ROOT, "engine", "windbot", "net8")
    for rid, src_sub in (("linux-bionic-x64", "wb_trim_x64"), ("linux-bionic-arm64", "wb_trim_arm64")):
        out = os.path.join(STAGE, "wb_pub_" + rid)
        shutil.rmtree(out, ignore_errors=True)
        r = subprocess.run(["dotnet", "publish", "WindBotAndroid.csproj", "-c", "Release", "-r", rid,
                            "--self-contained", "-p:PublishSingleFile=false", "-p:PublishTrimmed=true",
                            "-p:BaseIntermediateOutputPath=" + os.path.join(STAGE, "obj_" + rid) + os.sep,
                            "-o", out, "-nologo", "-v", "q"], cwd=proj_dir)
        if r.returncode != 0:
            raise SystemExit("WindBotAndroid publish failed for " + rid)
        dest = os.path.join(STAGE, src_sub)
        for fn in os.listdir(dest):
            if fn.endswith((".dll", ".json")):
                os.remove(os.path.join(dest, fn))
        n = 0
        for fn in os.listdir(out):
            if fn.endswith((".dll", ".json")):
                shutil.copy2(os.path.join(out, fn), os.path.join(dest, fn))
                n += 1
        print(f"WindBot {rid}: {n} managed files (trimmed against the current bot) -> {src_sub}")
        # gate: every type/method the bot references must exist in the trimmed runtime that ships
        chk = subprocess.run(["dotnet", "run", "-v", "q", "--project", os.path.join(ROOT, "tools", "windbot_refcheck"),
                              "--", dest])
        if chk.returncode != 0:
            raise SystemExit("WindBot references something the shipped .NET runtime lacks (see MISSING above)")
    # the win-x64 build is what tools/windbot_arena.py runs
    r = subprocess.run(["dotnet", "build", "WindBotAndroid.csproj", "-c", "Release", "-r", "win-x64",
                        "--self-contained", "-nologo", "-v", "q"], cwd=proj_dir)
    if r.returncode != 0:
        raise SystemExit("WindBotAndroid build failed")


def pack_windbot_zips():
    build_windbot_dll()
    for abi, src_sub in [("x86_64", "wb_trim_x64"), ("arm64-v8a", "wb_trim_arm64")]:
        src_dir = os.path.join(STAGE, src_sub)
        abi_lib_dir = os.path.join(ROOT, "android", "libs", abi)
        os.makedirs(abi_lib_dir, exist_ok=True)
        for lib_name in WINDBOT_NATIVE_LIBS:
            src_lib = os.path.join(src_dir, lib_name)
            if os.path.exists(src_lib):
                shutil.copy2(src_lib, os.path.join(abi_lib_dir, lib_name))

        zip_path = os.path.join(ANDROID_ASSETS, f"windbot_{abi}.zip")
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
            for fn in sorted(os.listdir(src_dir)):
                if fn == "WindBotAndroid" or fn.endswith((".so", ".a", ".pdb")):
                    continue
                zf.write(os.path.join(src_dir, fn), fn)
        mb = os.path.getsize(zip_path) / (1024 * 1024)
        print(f"Synced {len(WINDBOT_NATIVE_LIBS)} native libs to android/libs/{abi} and packed windbot_{abi}.zip: {mb:.2f} MB")

def copy_lobby():
    src = os.path.join(ROOT, "app", "dist")
    dst = os.path.join(ANDROID_ASSETS, "lobby")
    if os.path.exists(dst):
        shutil.rmtree(dst)
    shutil.copytree(src, dst)
    print(f"Copied Lobby WebView build to {dst}")

def main():
    prepare_mobile_pics()
    pack_goat_data_zip()
    pack_windbot_zips()
    copy_lobby()

if __name__ == "__main__":
    main()
