import argparse
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION_JSON = os.path.join(ROOT, "version.json")
RELEASES_MD = os.path.join(ROOT, "RELEASES.md")
RELEASES_DOCS_DIR = os.path.join(ROOT, "docs", "releases")
STAGE_DIR = os.path.join(ROOT, "release_stage")
JDK_HOME = os.path.join(ROOT, "tools", "jdk21", "jdk-21.0.13.1+2")
MARKER_START = "<!-- RELEASES_START -->"

NATIVE_OR_ANDROID_PREFIXES = (
    "android/src/main/java/",
    "android/src/main/res/",
    "android/src/main/AndroidManifest.xml",
    "android/jni/",
    "android/build.gradle",
    "engine/edopro/",
    "engine/windbot/",
    "desktop/",  # the Windows host: a new app build for both platforms
)

FORBIDDEN_STAGE_RE = re.compile(r"(\.(jks|keystore|apk)$|(^|/)local\.properties$)", re.IGNORECASE)
MAX_TRACKED_FILE_BYTES = 50 * 1024 * 1024


def journey_run_version():
    """RUN_VERSION from app/src/journey/types.ts (saved Journey runs of another version are dropped on update)."""
    import re as _re
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app", "src", "journey", "types.ts")
    m = _re.search(r"RUN_VERSION\s*=\s*(\d+)", open(path, encoding="utf-8").read())
    return int(m.group(1)) if m else None


def channel_prefix(vmeta):
    """Tags and file names of an update branch: "" for main, "AI_modify-" for AI_modify."""
    channel = vmeta.get("channel", "main")
    return "" if channel == "main" else channel + "-"


def channel_manifest_url(repo, channel):
    """Same rule as GoatUpdater.manifestUrl and GoatPro.cpp FetchRemoteManifest."""
    where = "latest/download" if channel == "main" else f"download/channel-{channel}"
    return f"https://github.com/{repo}/releases/{where}/update_manifest.json"


def load_json(path, default=None):
    if not os.path.exists(path):
        return default if default is not None else {}
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def run_cmd(cmd, cwd=ROOT, env=None, capture=False):
    print(f">>> ({cwd}) {' '.join(cmd)}")
    use_shell = os.name == "nt" and cmd[0] in ("npm", "gradlew.bat")
    res = subprocess.run(
        cmd,
        cwd=cwd,
        env=env,
        shell=use_shell,
        text=True,
        encoding="utf-8",
        errors="replace",
        capture_output=capture,
    )
    if res.returncode != 0:
        if capture:
            if res.stdout:
                print(res.stdout)
            if res.stderr:
                print(res.stderr, file=sys.stderr)
        raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}")
    return res


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            chunk = f.read(1024 * 1024)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def format_mb(num_bytes):
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def bump_semver(current_ver, bump_kind):
    parts = [int(x) for x in current_ver.strip().split(".")]
    while len(parts) < 3:
        parts.append(0)
    maj, min_, pat = parts[0], parts[1], parts[2]
    if bump_kind == "major":
        return f"{maj + 1}.0.0"
    if bump_kind == "minor":
        return f"{maj}.{min_ + 1}.0"
    return f"{maj}.{min_}.{pat + 1}"


def get_changed_files():
    res = run_cmd(["git", "status", "--porcelain"], capture=True)
    files = []
    for line in res.stdout.splitlines():
        if not line.strip():
            continue
        entry = line[3:].strip()
        if " -> " in entry:
            entry = entry.split(" -> ", 1)[1].strip()
        entry = entry.strip('"').replace("\\", "/")
        if entry:
            files.append(entry)
    return sorted(set(files))


def detect_release_mode(requested_mode, changed_files):
    if requested_mode != "auto":
        return requested_mode
    for path in changed_files:
        if path.startswith(NATIVE_OR_ANDROID_PREFIXES):
            return "apk"
    return "hybrid"


def fetch_previous_manifest(repo, channel="main"):
    url = channel_manifest_url(repo, channel)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "ClassicGoatPro-ShipTool/1.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        print(f"Note: could not fetch previous manifest ({exc}).")
        return {}


def add_dir_to_zip(zf, src_dir, arc_prefix):
    if not os.path.exists(src_dir):
        return
    for r, _, files in os.walk(src_dir):
        for fn in sorted(files):
            full = os.path.join(r, fn)
            rel = os.path.relpath(full, src_dir).replace("\\", "/")
            zf.write(full, f"{arc_prefix}/{rel}" if arc_prefix else rel)


def build_lobby():
    app_dir = os.path.join(ROOT, "app")
    run_cmd(["npm", "run", "build"], cwd=app_dir)


def build_patch_zip(vmeta, changed_files, include_pics=None, include_scripts=None):
    os.makedirs(STAGE_DIR, exist_ok=True)
    ver_name = vmeta["versionName"]
    patch_name = f"goat_patch_v{ver_name}.zip"
    patch_path = os.path.join(STAGE_DIR, patch_name)

    data_dir = os.path.join(ROOT, "data")
    runtime_dir = os.path.join(ROOT, "engine", "runtime")
    dist_dir = os.path.join(ROOT, "app", "dist")

    extra_pics = set(include_pics or [])
    extra_scripts = set(include_scripts or [])
    for cf in changed_files:
        if cf.startswith("pics/") and cf.lower().endswith(".jpg"):
            extra_pics.add(os.path.basename(cf))
        elif cf.startswith("engine/runtime/script/") and cf.lower().endswith(".lua"):
            extra_scripts.add(os.path.basename(cf))

    with zipfile.ZipFile(patch_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        add_dir_to_zip(zf, dist_dir, "lobby")
        for df in ["catalog.json", "packs.json", "campaign.json"]:
            p = os.path.join(data_dir, df)
            if os.path.exists(p):
                zf.write(p, f"data/{df}")
        add_dir_to_zip(zf, os.path.join(data_dir, "bot_decks"), "data/bot_decks")
        add_dir_to_zip(zf, os.path.join(data_dir, "bot_decks"), "WindBot/Decks")
        add_dir_to_zip(zf, os.path.join(data_dir, "starters"), "data/starters")
        add_dir_to_zip(zf, os.path.join(data_dir, "journey"), "data/journey")
        add_dir_to_zip(zf, os.path.join(data_dir, "lflists"), "lflists")

        for f in ["cards_en.cdb", "cards_vi.cdb"]:
            p = os.path.join(data_dir, f)
            if os.path.exists(p):
                zf.write(p, f)

        for f in ["strings_en.conf", "strings_vi.conf", "rarity_tiers.txt"]:
            p = os.path.join(runtime_dir, f)
            if os.path.exists(p):
                zf.write(p, f)

        # Include changed custom assets if any (mats, characters, packs, audio)
        for cf in changed_files:
            if cf.startswith("assets/"):
                full = os.path.join(ROOT, cf)
                if os.path.isfile(full):
                    zf.write(full, cf)

        if extra_pics:
            pics_mobile = os.path.join(ROOT, "android_stage", "pics_mobile")
            pics_rt = os.path.join(runtime_dir, "pics")
            pics_root = os.path.join(ROOT, "pics")
            for pid in sorted(extra_pics):
                fn = pid if pid.endswith(".jpg") else f"{pid}.jpg"
                for base in (pics_mobile, pics_rt, pics_root):
                    p = os.path.join(base, fn)
                    if os.path.isfile(p):
                        zf.write(p, f"pics/{fn}")
                        break

        if extra_scripts:
            script_dir = os.path.join(runtime_dir, "script")
            for s in sorted(extra_scripts):
                fn = s if s.endswith(".lua") else f"{s}.lua"
                for sub in ("", "official", "goat", "pre-errata"):
                    p = os.path.join(script_dir, sub, fn) if sub else os.path.join(script_dir, fn)
                    if os.path.isfile(p):
                        arc = f"script/{sub}/{fn}" if sub else f"script/{fn}"
                        zf.write(p, arc)

    return patch_path, patch_name


def build_signed_apk(vmeta):
    os.makedirs(STAGE_DIR, exist_ok=True)
    run_cmd([sys.executable, os.path.join(ROOT, "tools", "prepare_android_assets.py")], cwd=ROOT)

    env = os.environ.copy()
    if os.path.isdir(JDK_HOME):
        env["JAVA_HOME"] = JDK_HOME
        env["PATH"] = os.path.join(JDK_HOME, "bin") + os.pathsep + env.get("PATH", "")

    android_dir = os.path.join(ROOT, "android")
    gradle_cmd = os.path.join(android_dir, "gradlew.bat") if os.name == "nt" else "./gradlew"
    run_cmd([gradle_cmd, "assembleRelease"], cwd=android_dir, env=env)

    out_dir = os.path.join(android_dir, "build", "outputs", "apk", "release")
    apks = [os.path.join(out_dir, fn) for fn in sorted(os.listdir(out_dir)) if fn.endswith(".apk")]
    if not apks:
        raise FileNotFoundError(f"No release APK found in {out_dir}")
    built_apk = apks[0]

    verify_apk_signature(built_apk)

    apk_name = f"ClassicGoatPro-{channel_prefix(vmeta)}v{vmeta['versionName']}.apk"
    staged_apk = os.path.join(STAGE_DIR, apk_name)
    shutil.copy2(built_apk, staged_apk)
    shutil.copy2(built_apk, os.path.join(ROOT, "ClassicGoatPro.apk"))
    return staged_apk, apk_name


def build_windows_zip(vmeta):
    """The Windows package from the same sources (tools/build_windows.py). Runs after build_signed_apk:
    goat_data.zip and app/dist are already the ones the APK just shipped."""
    run_cmd([sys.executable, os.path.join(ROOT, "tools", "build_windows.py"), "--skip-lobby", "--skip-data"], cwd=ROOT)
    name = f"ClassicGoatPro-Windows-{channel_prefix(vmeta)}v{vmeta['versionName']}.zip"
    path = os.path.join(STAGE_DIR, name)
    if not os.path.isfile(path):
        raise FileNotFoundError(f"Windows build produced no {path}")
    return path, name


def verify_apk_signature(apk_path):
    keytool = os.path.join(JDK_HOME, "bin", "keytool.exe" if os.name == "nt" else "keytool")
    if not os.path.exists(keytool):
        keytool = "keytool"
    res = run_cmd([keytool, "-printcert", "-jarfile", apk_path], capture=True)
    if "CN=Classic Goat Pro" not in res.stdout:
        raise RuntimeError(
            "Release APK is NOT signed by expected certificate (CN=Classic Goat Pro). "
            "Check android/local.properties and goat_release.jks."
        )
    print("Verified APK certificate: CN=Classic Goat Pro")


def audit_git_staged():
    res_names = run_cmd(["git", "diff", "--cached", "--name-only"], capture=True)
    staged_files = [l.strip() for l in res_names.stdout.splitlines() if l.strip()]
    for f in staged_files:
        if FORBIDDEN_STAGE_RE.search(f):
            raise RuntimeError(f"Refusing to commit forbidden/secret/binary file: {f}")
        full = os.path.join(ROOT, f)
        if os.path.isfile(full):
            sz = os.path.getsize(full)
            if sz > MAX_TRACKED_FILE_BYTES:
                raise RuntimeError(f"File exceeds 50 MB limit ({format_mb(sz)}): {f}")

    res_stage = run_cmd(["git", "ls-files", "--stage"], capture=True)
    for line in res_stage.stdout.splitlines():
        if line.startswith("160000 "):
            raise RuntimeError(f"Refusing nested gitlink (160000): {line}")
    print(f"Git staging audit passed ({len(staged_files)} changed files staged).")
    return staged_files


def render_release_markdown(
    vmeta,
    mode,
    timestamp_str,
    commit_sha,
    summary,
    notes_vi,
    notes_en,
    changed_files,
    apk_info,
    patch_info,
    release_url,
):
    tag = f"{channel_prefix(vmeta)}v{vmeta['versionName']}"
    lines = [
        f"## {tag} — {summary}",
        "",
        f"- **Date:** `{timestamp_str}`",
        f"- **Mode:** `{mode}`",
        f"- **App Build:** `{vmeta['appVersionCode']}` | **Content Patch:** `{vmeta['contentVersion']}`",
        f"- **Git Commit:** `{commit_sha}`",
        f"- **GitHub Release:** [{tag}]({release_url})",
        "",
        "### Tiếng Việt",
        notes_vi.strip(),
        "",
        "### English",
        notes_en.strip(),
        "",
        "### Artifacts",
        "| File | Type | Size | SHA-256 |",
        "| --- | --- | --- | --- |",
    ]
    if apk_info:
        lines.append(
            f"| `{apk_info['fileName']}` | Signed APK | {format_mb(apk_info['size'])} ({apk_info['size']:,} B) | `{apk_info['sha256']}` |"
        )
    if patch_info:
        lines.append(
            f"| `{patch_info['fileName']}` | Hot-Patch Zip | {format_mb(patch_info['size'])} ({patch_info['size']:,} B) | `{patch_info['sha256']}` |"
        )
    lines.append("")
    lines.append("### Changed Files")
    if changed_files:
        shown = changed_files[:40]
        for cf in shown:
            lines.append(f"- `{cf}`")
        if len(changed_files) > 40:
            lines.append(f"- ... and {len(changed_files) - 40} more files")
    else:
        lines.append("- _(No working tree file changes prior to version bump)_")
    lines.append("")
    return "\n".join(lines)


def update_releases_markdown(section_md, ver_name):
    os.makedirs(RELEASES_DOCS_DIR, exist_ok=True)
    per_release_path = os.path.join(RELEASES_DOCS_DIR, f"v{ver_name}.md")
    with open(per_release_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(section_md)
        if not section_md.endswith("\n"):
            f.write("\n")

    header = (
        "# Classic Goat Pro — Release History\n\n"
        "Automated release log generated by `tools/ship_release.py`.\n\n"
        f"{MARKER_START}\n\n"
    )
    if os.path.exists(RELEASES_MD):
        with open(RELEASES_MD, "r", encoding="utf-8") as f:
            existing = f.read()
    else:
        existing = header

    if MARKER_START in existing:
        before, after = existing.split(MARKER_START, 1)
        new_content = before + MARKER_START + "\n\n" + section_md.strip() + "\n\n---\n\n" + after.lstrip()
    else:
        new_content = header + section_md.strip() + "\n\n---\n\n" + existing

    with open(RELEASES_MD, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_content)
    return per_release_path


def publish_release(vmeta, summary, commit_sha):
    """GitHub Release of what the build left in release_stage/. A branch other than main is a pre-release, so players of
    the main game are never offered it, and its manifest goes to the branch's fixed tag as well."""
    repo = f"{vmeta['repoOwner']}/{vmeta['repoName']}"
    channel = vmeta.get("channel", "main")
    manifest_path = os.path.join(STAGE_DIR, "update_manifest.json")
    manifest = load_json(manifest_path)
    if manifest.get("versionName") != vmeta["versionName"] or manifest.get("channel", "main") != channel:
        raise RuntimeError("release_stage/update_manifest.json belongs to another build")
    tag = manifest["releaseUrl"].rsplit("/", 1)[1]
    assets = []
    for kind in ("apk", "windows", "patch"):
        info = manifest.get(kind)
        if info and f"/download/{tag}/" in info["url"]:
            path = os.path.join(STAGE_DIR, info["fileName"])
            if sha256_file(path) != info["sha256"]:
                raise RuntimeError(f"{info['fileName']} is not the file the manifest describes")
            assets.append(path)
    notes_path = os.path.join(STAGE_DIR, f"release_notes_{tag}.md")
    with open(notes_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(f"### Tiếng Việt\n{manifest['changelog']['vi']}\n\n### English\n{manifest['changelog']['en']}\n\n---\nCommit: `{commit_sha}`\n")
    branch = run_cmd(["git", "branch", "--show-current"], capture=True).stdout.strip()
    title = f"Classic Goat Pro {tag} — {summary}"
    run_cmd(["gh", "release", "create", tag, *assets, manifest_path, "--repo", repo, "--target", branch, "--title", title,
             "--notes-file", notes_path, *(["--prerelease"] if channel != "main" else [])])
    if channel != "main":
        fixed = f"channel-{channel}"
        if subprocess.run(["gh", "release", "view", fixed, "--repo", repo], cwd=ROOT, capture_output=True).returncode != 0:
            run_cmd(["gh", "release", "create", fixed, "--repo", repo, "--target", branch, "--prerelease", "--title", f"Update channel {channel}",
                     "--notes", f"Used by the game to find the newest {channel} build. Nothing to download here."])
        run_cmd(["gh", "release", "upload", fixed, manifest_path, "--repo", repo, "--clobber"])
    verify_live_manifest(repo, vmeta["versionName"], channel)
    if channel == "main":
        # branches that were merged into main: their players update to this very build and keep their profiles (joinSaves)
        for joined in load_json(os.path.join(ROOT, "channels.json")).get("joined", []):
            run_cmd(["gh", "release", "upload", f"channel-{joined}", manifest_path, "--repo", repo, "--clobber"])
            verify_live_manifest(repo, vmeta["versionName"], joined)


def verify_live_manifest(repo, expected_ver_name, channel="main"):
    url = channel_manifest_url(repo, channel)
    last_err = None
    for attempt in range(1, 4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "ClassicGoatPro-ShipTool/1.0"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"HTTP {resp.status}")
                data = json.loads(resp.read().decode("utf-8"))
                if data.get("versionName") == expected_ver_name:
                    print(f"Verified live manifest: {url} -> versionName={expected_ver_name}")
                    return
                last_err = f"Manifest versionName={data.get('versionName')} != {expected_ver_name}"
        except Exception as exc:
            last_err = str(exc)
        time.sleep(2 * attempt)
    raise RuntimeError(f"Live manifest verification failed ({url}): {last_err}")


def main():
    parser = argparse.ArgumentParser(
        description="All-in-one automation: build APK/patch, log to Markdown, push GitHub, and publish GitHub Release."
    )
    parser.add_argument(
        "--mode",
        choices=("auto", "apk", "hybrid", "patch-only"),
        default="auto",
        help="auto (detect native/Java vs content/UI), apk (full APK), hybrid (APK + Hot-Patch), patch-only (Hot-Patch only)",
    )
    parser.add_argument("--bump", choices=("patch", "minor", "major"), default="patch", help="Semver bump type (default: patch)")
    parser.add_argument("--version", help="Explicit versionName (e.g. 1.0.2) overriding --bump")
    parser.add_argument("--summary", default="Release update", help="Short summary for commit, Markdown log, and release title")
    parser.add_argument("--notes-vi", help="Vietnamese changelog")
    parser.add_argument("--notes-en", help="English changelog")
    parser.add_argument("--include-pics", nargs="*", help="Extra card IDs to include in patch pics/")
    parser.add_argument("--include-scripts", nargs="*", help="Extra Lua scripts to include in patch script/")
    parser.add_argument("--skip-git", action="store_true", help="Skip git add/commit/push")
    parser.add_argument("--skip-release", action="store_true", help="Skip creating GitHub Release")
    parser.add_argument("--publish-only", action="store_true", help="No build: publish what is in release_stage/ (after the commit was pushed)")
    parser.add_argument("--no-windows", action="store_true", help="Do not build/upload the Windows zip with an APK release")
    parser.add_argument("--dry-run", action="store_true", help="Preview version, mode, audit, and Markdown without modifying tracked files or pushing")
    args = parser.parse_args()

    vmeta = load_json(VERSION_JSON)
    if not vmeta:
        raise FileNotFoundError(f"Missing {VERSION_JSON}")
    repo = f"{vmeta['repoOwner']}/{vmeta['repoName']}"
    if args.publish_only:
        publish_release(vmeta, args.summary, run_cmd(["git", "rev-parse", "--short", "HEAD"], capture=True).stdout.strip())
        return

    changed_files = get_changed_files()
    mode = detect_release_mode(args.mode, changed_files)
    next_version = args.version.strip() if args.version else bump_semver(vmeta["versionName"], args.bump)
    next_app_code = int(vmeta.get("appVersionCode", 1)) + (1 if mode == "apk" else 0)
    next_content_ver = int(vmeta.get("contentVersion", 1)) + 1

    next_vmeta = dict(vmeta)
    next_vmeta["versionName"] = next_version
    next_vmeta["appVersionCode"] = next_app_code
    next_vmeta["contentVersion"] = next_content_ver

    tag = f"{channel_prefix(vmeta)}v{next_version}"
    release_url = f"https://github.com/{repo}/releases/tag/{tag}"
    timestamp_str = dt.datetime.now().astimezone().strftime("%Y-%m-%d %H:%M:%S %z")

    notes_vi = args.notes_vi or f"- {args.summary}"
    notes_en = args.notes_en or f"- {args.summary}"

    print("=== Ship Release Plan ===")
    print(f"Repo          : {repo}")
    print(f"Mode          : {mode} (requested: {args.mode})")
    print(f"Version       : {vmeta['versionName']} -> {next_version}")
    print(f"App Build     : {vmeta['appVersionCode']} -> {next_app_code}")
    print(f"Content Patch : {vmeta['contentVersion']} -> {next_content_ver}")
    print(f"Changed files : {len(changed_files)}")

    if args.dry_run:
        os.makedirs(STAGE_DIR, exist_ok=True)
        preview_md = render_release_markdown(
            next_vmeta,
            mode,
            timestamp_str,
            "(dry-run)",
            args.summary,
            notes_vi,
            notes_en,
            changed_files,
            None if mode == "patch-only" else {"fileName": f"ClassicGoatPro-{tag}.apk", "size": 0, "sha256": "(computed on build)"},
            None if mode == "apk" else {"fileName": f"goat_patch_{tag}.zip", "size": 0, "sha256": "(computed on build)"},
            release_url,
        )
        preview_path = os.path.join(STAGE_DIR, "RELEASE_PREVIEW.md")
        with open(preview_path, "w", encoding="utf-8", newline="\n") as f:
            f.write(preview_md)
        print(f"Dry-run preview written to: {preview_path}")
        print("Dry run complete. No files, git commits, or GitHub Releases were modified.")
        return

    save_json(VERSION_JSON, next_vmeta)
    build_lobby()

    apk_info = None
    patch_info = None

    if mode in ("hybrid", "patch-only"):
        patch_path, patch_name = build_patch_zip(next_vmeta, changed_files, args.include_pics, args.include_scripts)
        patch_info = {
            "url": f"https://github.com/{repo}/releases/download/{tag}/{patch_name}",
            "fileName": patch_name,
            "size": os.path.getsize(patch_path),
            "sha256": sha256_file(patch_path),
        }

    if mode in ("apk", "hybrid"):
        apk_path, apk_name = build_signed_apk(next_vmeta)
        apk_info = {
            "url": f"https://github.com/{repo}/releases/download/{tag}/{apk_name}",
            "fileName": apk_name,
            "size": os.path.getsize(apk_path),
            "sha256": sha256_file(apk_path),
        }
    elif mode == "patch-only":
        prev = fetch_previous_manifest(repo, vmeta.get("channel", "main"))
        if prev.get("apk"):
            apk_info = prev["apk"]

    # Windows: same app version as the APK. Patch releases need nothing extra, the Windows app applies the same
    # goat_patch zip; a new app build (apk/hybrid) ships a Windows zip next to the APK.
    windows_info = None
    if mode in ("apk", "hybrid") and not args.no_windows:
        win_path, win_name = build_windows_zip(next_vmeta)
        windows_info = {
            "url": f"https://github.com/{repo}/releases/download/{tag}/{win_name}",
            "fileName": win_name,
            "size": os.path.getsize(win_path),
            "sha256": sha256_file(win_path),
        }
    else:
        prev = fetch_previous_manifest(repo, vmeta.get("channel", "main")) if mode == "patch-only" else {}
        if prev.get("windows"):
            windows_info = prev["windows"]

    # Determine commit SHA (or update after git commit)
    commit_sha = "uncommitted"
    temp_md = render_release_markdown(
        next_vmeta, mode, timestamp_str, "(pending commit)", args.summary, notes_vi, notes_en, changed_files, apk_info, patch_info, release_url
    )
    per_release_path = update_releases_markdown(temp_md, next_version)

    if not args.skip_git:
        run_cmd(["git", "add", "-A"])
        audit_git_staged()
        # Only commit if there are staged changes
        diff_chk = subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=ROOT)
        if diff_chk.returncode != 0:
            run_cmd(["git", "commit", "-m", f"Release {tag}: {args.summary}"])
        commit_sha = run_cmd(["git", "rev-parse", "--short", "HEAD"], capture=True).stdout.strip()

        # Refresh Markdown with real commit SHA and amend if needed
        final_md = render_release_markdown(
            next_vmeta, mode, timestamp_str, commit_sha, args.summary, notes_vi, notes_en, changed_files, apk_info, patch_info, release_url
        )
        with open(RELEASES_MD, "r", encoding="utf-8") as f:
            cur_rel_md = f.read().replace("`(pending commit)`", f"`{commit_sha}`")
        with open(RELEASES_MD, "w", encoding="utf-8", newline="\n") as f:
            f.write(cur_rel_md)
        with open(per_release_path, "w", encoding="utf-8", newline="\n") as f:
            f.write(final_md)
        run_cmd(["git", "add", RELEASES_MD, per_release_path])
        if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=ROOT).returncode != 0:
            run_cmd(["git", "commit", "--amend", "--no-edit"])
            commit_sha = run_cmd(["git", "rev-parse", "--short", "HEAD"], capture=True).stdout.strip()

        run_cmd(["git", "push", "origin", "HEAD"])
    else:
        final_md = render_release_markdown(
            next_vmeta, mode, timestamp_str, commit_sha, args.summary, notes_vi, notes_en, changed_files, apk_info, patch_info, release_url
        )
        with open(per_release_path, "w", encoding="utf-8", newline="\n") as f:
            f.write(final_md)

    manifest = {
        "channel": vmeta.get("channel", "main"),
        "channels": load_json(os.path.join(ROOT, "channels.json")).get("channels", []),
        "versionName": next_version,
        "appVersionCode": next_app_code,
        "minAppVersionCode": next_vmeta.get("minAppVersionCode", 1),
        "journeyRunVersion": journey_run_version(),
        "contentVersion": next_content_ver,
        "releaseUrl": release_url,
        "changelog": {
            "vi": notes_vi,
            "en": notes_en,
        },
    }
    if apk_info:
        manifest["apk"] = apk_info
    if patch_info:
        manifest["patch"] = patch_info
    if windows_info:
        manifest["windows"] = windows_info

    os.makedirs(STAGE_DIR, exist_ok=True)
    save_json(os.path.join(STAGE_DIR, "update_manifest.json"), manifest)

    if not args.skip_release:
        publish_release(next_vmeta, args.summary, commit_sha)

    print("=== SHIP COMPLETE ===")
    print(f"Version       : {tag}")
    print(f"Markdown Log  : {RELEASES_MD}")
    print(f"Release Note  : {per_release_path}")
    if not args.skip_release:
        print(f"GitHub Release: {release_url}")


if __name__ == "__main__":
    main()
