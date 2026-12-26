import glob
import json
import os
import shutil
import subprocess
import zipfile
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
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
        if os.path.exists(dst) and os.path.getsize(dst) > 500 and os.path.getmtime(dst) >= os.path.getmtime(src):
            continue
        with Image.open(src) as im:
            im = im.convert("RGB")
            im_small = im.resize((340, 496), Image.Resampling.LANCZOS)
            im_small.save(dst, "JPEG", quality=82, optimize=True)
        built += 1
    print(f"Mobile pics ready: {len(files)} total ({built} resized this run)")

def data_files():
    """Every file of goat_data.zip that is copied from the disk: (source, name in the zip). An empty folder stops the build."""
    out = [(os.path.join(RUNTIME, f), f) for f in
           ["cards_en.cdb", "cards_vi.cdb", "strings_en.conf", "strings_vi.conf", "rarity_tiers.txt", "config/strings.conf",
            "fonts/font.ttf", "fonts/text_vi.ttf", "fonts/num_mono.ttf", "WindBot/bots.json"]]
    skins = sorted(os.listdir(os.path.join(ASSETS, "skin")))
    for folder, arc in [
        (os.path.join(RUNTIME, "lflists"), "lflists"),
        (os.path.join(RUNTIME, "script"), "script"),
        (os.path.join(RUNTIME, "textures"), "textures"),
        (os.path.join(RUNTIME, "sound"), "sound"),
        (MOBILE_PICS, "pics"),
        # GoatPharaoh is the classic interface; the others: tools/make_duel_skins.py, tools/make_duel_fonts.py
        *[(os.path.join(ASSETS, "skin", d), f"skin/{d}") for d in skins if d == "GoatPharaoh" or d.startswith("Goat_")],
        (os.path.join(ASSETS, "fonts", "duel"), "fonts/duel"),
        (os.path.join(ASSETS, "fx"), "textures/fx"),
        (os.path.join(ASSETS, "characters"), "assets/characters"),
        (os.path.join(ASSETS, "mats"), "assets/mats"),
        (os.path.join(ASSETS, "packs"), "assets/packs"),
        (os.path.join(ASSETS, "audio"), "assets/audio"),
        (os.path.join(DATA, "bot_decks"), "data/bot_decks"),
        (os.path.join(DATA, "bot_decks"), "WindBot/Decks"),
        (os.path.join(DATA, "starters"), "data/starters"),
        (os.path.join(RUNTIME, "WindBot", "Dialogs"), "WindBot/Dialogs"),
    ]:
        found = [os.path.join(r, fn) for r, _, files in os.walk(folder) for fn in files]
        if not found:
            raise SystemExit(f"nothing to pack in {folder}")
        out += [(f, f"{arc}/{os.path.relpath(f, folder)}".replace(os.sep, "/")) for f in found]
    # Goat Pro Journey modifier library (tracked outside the gitignored runtime/).
    out += [(f, "script/" + os.path.basename(f)) for f in sorted(glob.glob(os.path.join(ROOT, "engine", "journey", "journey_*.lua")))]
    # Debug bridge script; only loaded when duel_launch.json enables the bridge (debug APK).
    out.append((os.path.join(ROOT, "engine", "debug", "goat_debug.lua"), "script/goat_debug.lua"))
    out += [(os.path.join(DATA, f), f"data/{f}") for f in ["catalog.json", "packs.json", "campaign.json"]]
    return out


def pack_goat_data_zip():
    vmeta = load_version_meta()
    zip_path = os.path.join(ANDROID_ASSETS, "goat_data.zip")
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        zf.writestr("version.txt", "goat_pro_v11\n")
        zf.writestr("content_version.txt", f"{int(vmeta.get('contentVersion', 1))}\n")
        zf.writestr("content_version_name.txt", f"{vmeta.get('versionName', '1.0.0')}\n")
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
        for src, arc in data_files():
            zf.write(src, arc)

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
            elif not os.path.exists(os.path.join(abi_lib_dir, lib_name)):
                raise SystemExit(f"{lib_name} is neither in {src_dir} nor in {abi_lib_dir}: the bot could not start")

        zip_path = os.path.join(ANDROID_ASSETS, f"windbot_{abi}.zip")
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
            for fn in sorted(os.listdir(src_dir)):
                if fn == "WindBotAndroid" or fn.endswith((".so", ".a", ".pdb")):
                    continue
                zf.write(os.path.join(src_dir, fn), fn)
        mb = os.path.getsize(zip_path) / (1024 * 1024)
        print(f"Synced {len(WINDBOT_NATIVE_LIBS)} native libs to android/libs/{abi} and packed windbot_{abi}.zip: {mb:.2f} MB")

def newest(*paths):
    """(time, file) of the file changed last in these files and folders."""
    files = [p for p in paths if os.path.isfile(p)]
    files += [os.path.join(r, fn) for p in paths if os.path.isdir(p) for r, _, names in os.walk(p) for fn in names]
    return max((os.path.getmtime(f), f) for f in files)


def lobby_older_than():
    """The source that was changed after the lobby was built last, or None."""
    app = os.path.join(ROOT, "app")
    built = os.path.join(app, "dist", "index.html")
    changed, name = newest(os.path.join(app, "src"), os.path.join(app, "public"), os.path.join(app, "index.html"), os.path.join(app, "vite.config.ts"),
                           os.path.join(DATA, "journey"), os.path.join(DATA, "draft"),
                           os.path.join(ROOT, "version.json"), os.path.join(ROOT, "channels.json"))
    return name if not os.path.exists(built) or os.path.getmtime(built) < changed else None


def copy_lobby():
    changed = lobby_older_than()
    if changed:
        print(f"{changed} is newer than the built lobby: building it again", flush=True)
        if subprocess.run([shutil.which("npm"), "run", "build"], cwd=os.path.join(ROOT, "app")).returncode != 0:
            raise SystemExit("the lobby cannot be built")
    src = os.path.join(ROOT, "app", "dist")
    dst = os.path.join(ANDROID_ASSETS, "lobby")
    if os.path.exists(dst):
        shutil.rmtree(dst)
    shutil.copytree(src, dst)
    print(f"Copied Lobby WebView build to {dst}")


def check_native_libs():
    """gradle packs whatever lies in android/libs: neither a missing library nor one from before the last C++ change may go out."""
    edopro = os.path.join(ROOT, "android", "deps", "edopro")
    changed, name = newest(os.path.join(edopro, "gframe"), os.path.join(edopro, "subprojects", "ocgcore"), os.path.join(ROOT, "android", "jni"))
    for abi in ("arm64-v8a", "x86_64"):
        libs = os.path.join(ROOT, "android", "libs", abi)
        for lib in ["libEDOProClient.so", "libocgcore.so", "libassetcopier.so", *WINDBOT_NATIVE_LIBS]:
            if not os.path.exists(os.path.join(libs, lib)):
                raise SystemExit(f"{lib} is missing in {libs}: run tools/build_debug_apk.py without --no-native")
        if os.path.getmtime(os.path.join(libs, "libEDOProClient.so")) < changed:
            raise SystemExit(f"{name} was changed after the {abi} duel client was built: run tools/build_debug_apk.py without --no-native")
    print("Native libraries: complete, newer than the C++ sources")


def main():
    check_native_libs()
    prepare_mobile_pics()
    pack_goat_data_zip()
    pack_windbot_zips()
    copy_lobby()

if __name__ == "__main__":
    main()
