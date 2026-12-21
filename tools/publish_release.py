import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION_JSON = os.path.join(ROOT, "version.json")
STAGE_DIR = os.path.join(ROOT, "release_stage")
JDK_HOME = os.path.join(ROOT, "tools", "jdk21", "jdk-21.0.13.1+2")


def journey_run_version():
    """RUN_VERSION from app/src/journey/types.ts (saved Journey runs of another version are dropped on update)."""
    import re as _re
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app", "src", "journey", "types.ts")
    m = _re.search(r"RUN_VERSION\s*=\s*(\d+)", open(path, encoding="utf-8").read())
    return int(m.group(1)) if m else None


def load_version():
    with open(VERSION_JSON, "r", encoding="utf-8") as f:
        return json.load(f)


def save_version(vmeta):
    with open(VERSION_JSON, "w", encoding="utf-8") as f:
        json.dump(vmeta, f, indent=2, ensure_ascii=False)
        f.write("\n")


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            chunk = f.read(1024 * 1024)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def run(cmd, cwd, env=None):
    print(f">>> ({cwd}) {' '.join(cmd)}")
    res = subprocess.run(cmd, cwd=cwd, env=env, shell=(os.name == "nt" and cmd[0] in ("npm", "gradlew.bat")))
    if res.returncode != 0:
        raise RuntimeError(f"Command failed with exit code {res.returncode}: {' '.join(cmd)}")


def fetch_previous_manifest(repo):
    url = f"https://github.com/{repo}/releases/latest/download/update_manifest.json"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "ClassicGoatPro-Publisher/1.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        print(f"Note: could not fetch previous manifest ({exc}); starting fresh.")
        return {}


def build_lobby():
    app_dir = os.path.join(ROOT, "app")
    run(["npm", "run", "build"], app_dir)


def add_dir_to_zip(zf, src_dir, arc_prefix):
    if not os.path.exists(src_dir):
        return
    for r, _, files in os.walk(src_dir):
        for fn in files:
            full = os.path.join(r, fn)
            rel = os.path.relpath(full, src_dir).replace("\\", "/")
            zf.write(full, f"{arc_prefix}/{rel}" if arc_prefix else rel)


def build_patch_zip(vmeta, include_pics=None, include_scripts=None):
    os.makedirs(STAGE_DIR, exist_ok=True)
    ver_name = vmeta["versionName"]
    patch_name = f"goat_patch_v{ver_name}.zip"
    patch_path = os.path.join(STAGE_DIR, patch_name)

    data_dir = os.path.join(ROOT, "data")
    runtime_dir = os.path.join(ROOT, "engine", "runtime")
    dist_dir = os.path.join(ROOT, "app", "dist")

    with zipfile.ZipFile(patch_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        add_dir_to_zip(zf, dist_dir, "lobby")
        for df in ["catalog.json", "packs.json", "campaign.json"]:
            p = os.path.join(data_dir, df)
            if os.path.exists(p):
                zf.write(p, f"data/{df}")
        add_dir_to_zip(zf, os.path.join(data_dir, "bot_decks"), "data/bot_decks")
        add_dir_to_zip(zf, os.path.join(data_dir, "bot_decks"), "WindBot/Decks")
        add_dir_to_zip(zf, os.path.join(data_dir, "starters"), "data/starters")
        add_dir_to_zip(zf, os.path.join(data_dir, "lflists"), "lflists")

        for f in ["cards_en.cdb", "cards_vi.cdb"]:
            p = os.path.join(data_dir, f)
            if os.path.exists(p):
                zf.write(p, f)

        for f in ["strings_en.conf", "strings_vi.conf", "rarity_tiers.txt"]:
            p = os.path.join(runtime_dir, f)
            if os.path.exists(p):
                zf.write(p, f)

        if include_pics:
            pics_dir = os.path.join(ROOT, "android_stage", "pics_mobile")
            if not os.path.exists(pics_dir):
                pics_dir = os.path.join(runtime_dir, "pics")
            for pid in include_pics:
                fn = pid if pid.endswith(".jpg") else f"{pid}.jpg"
                p = os.path.join(pics_dir, fn)
                if os.path.exists(p):
                    zf.write(p, f"pics/{fn}")

        if include_scripts:
            script_dir = os.path.join(runtime_dir, "script")
            for s in include_scripts:
                fn = s if s.endswith(".lua") else f"{s}.lua"
                for sub in ["", "official", "goat", "pre-errata"]:
                    p = os.path.join(script_dir, sub, fn) if sub else os.path.join(script_dir, fn)
                    if os.path.exists(p):
                        arc = f"script/{sub}/{fn}" if sub else f"script/{fn}"
                        zf.write(p, arc)

    return patch_path, patch_name


def build_release_apk(vmeta):
    os.makedirs(STAGE_DIR, exist_ok=True)
    run([sys.executable, os.path.join(ROOT, "tools", "prepare_android_assets.py")], ROOT)

    env = os.environ.copy()
    if os.path.isdir(JDK_HOME):
        env["JAVA_HOME"] = JDK_HOME
        env["PATH"] = os.path.join(JDK_HOME, "bin") + os.pathsep + env.get("PATH", "")

    android_dir = os.path.join(ROOT, "android")
    gradle_cmd = "gradlew.bat" if os.name == "nt" else "./gradlew"
    run([gradle_cmd, "assembleRelease"], android_dir, env=env)

    built_apk = os.path.join(android_dir, "build", "outputs", "apk", "release", "android-release.apk")
    if not os.path.exists(built_apk):
        apks = []
        out_dir = os.path.join(android_dir, "build", "outputs", "apk", "release")
        for fn in os.listdir(out_dir):
            if fn.endswith(".apk"):
                apks.append(os.path.join(out_dir, fn))
        if not apks:
            raise FileNotFoundError(f"No release APK found in {out_dir}")
        built_apk = apks[0]

    apk_name = f"ClassicGoatPro-v{vmeta['versionName']}.apk"
    staged_apk = os.path.join(STAGE_DIR, apk_name)
    shutil.copy2(built_apk, staged_apk)
    shutil.copy2(built_apk, os.path.join(ROOT, "ClassicGoatPro.apk"))
    return staged_apk, apk_name


def main():
    parser = argparse.ArgumentParser(
        description="Build and publish Classic Goat Pro release or hot-patch to GitHub Releases. (For full Git push + APK + Release + Markdown log, use tools/ship_release.py.)"
    )
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--patch", action="store_true", help="Build and publish a lightweight hot-patch zip")
    mode.add_argument("--apk", action="store_true", help="Build and publish a full signed Release APK")
    parser.add_argument("--version", help="Override versionName (e.g. 1.0.1)")
    parser.add_argument("--changelog-vi", default="Cập nhật nội dung và sửa lỗi.", help="Vietnamese changelog")
    parser.add_argument("--changelog-en", default="Content update and bug fixes.", help="English changelog")
    parser.add_argument("--include-pics", nargs="*", help="Card IDs to include in patch pics/")
    parser.add_argument("--include-scripts", nargs="*", help="Lua script names to include in patch script/")
    parser.add_argument("--dry-run", action="store_true", help="Build artifacts and manifest locally without uploading to GitHub")
    args = parser.parse_args()

    vmeta = load_version()
    repo = f"{vmeta['repoOwner']}/{vmeta['repoName']}"

    if args.version:
        vmeta["versionName"] = args.version
    if args.patch:
        vmeta["contentVersion"] = int(vmeta.get("contentVersion", 1)) + 1
    else:
        vmeta["appVersionCode"] = int(vmeta.get("appVersionCode", 1)) + 1
        vmeta["contentVersion"] = int(vmeta.get("contentVersion", 1)) + 1
    save_version(vmeta)

    tag = f"v{vmeta['versionName']}"
    release_url = f"https://github.com/{repo}/releases/tag/{tag}"
    build_lobby()

    assets_to_upload = []
    manifest = {
        "versionName": vmeta["versionName"],
        "appVersionCode": vmeta["appVersionCode"],
        "minAppVersionCode": vmeta.get("minAppVersionCode", 1),
        "journeyRunVersion": journey_run_version(),
        "contentVersion": vmeta["contentVersion"],
        "releaseUrl": release_url,
        "changelog": {
            "vi": args.changelog_vi,
            "en": args.changelog_en,
        },
    }

    if args.patch:
        patch_path, patch_name = build_patch_zip(vmeta, args.include_pics, args.include_scripts)
        manifest["patch"] = {
            "url": f"https://github.com/{repo}/releases/download/{tag}/{patch_name}",
            "fileName": patch_name,
            "size": os.path.getsize(patch_path),
            "sha256": sha256_file(patch_path),
        }
        prev = fetch_previous_manifest(repo)
        if prev.get("apk"):
            manifest["apk"] = prev["apk"]
        assets_to_upload.append(patch_path)
    else:
        apk_path, apk_name = build_release_apk(vmeta)
        manifest["apk"] = {
            "url": f"https://github.com/{repo}/releases/download/{tag}/{apk_name}",
            "fileName": apk_name,
            "size": os.path.getsize(apk_path),
            "sha256": sha256_file(apk_path),
        }
        assets_to_upload.append(apk_path)

    manifest_path = os.path.join(STAGE_DIR, "update_manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write("\n")
    assets_to_upload.append(manifest_path)

    print("Prepared manifest:", json.dumps(manifest, indent=2, ensure_ascii=False))
    if args.dry_run:
        print("Dry run complete. Artifacts in:", STAGE_DIR)
        return

    notes = f"### Tiếng Việt\n{args.changelog_vi}\n\n### English\n{args.changelog_en}"
    cmd = ["gh", "release", "create", tag, *assets_to_upload, "--repo", repo, "--title", f"Classic Goat Pro {tag}", "--notes", notes]
    run(cmd, ROOT)
    print(f"Published release {tag} to {repo}")


if __name__ == "__main__":
    main()
