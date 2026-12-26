#!/usr/bin/env python3
"""Build the debug APK (installs next to the release app) and optionally install it.

  python tools/build_debug_apk.py              # native + assets + gradle + install
  python tools/build_debug_apk.py --no-native  # Java/assets only
  python tools/build_debug_apk.py --no-assets --no-install

Steps:
 1. ndk-build in android/ (android/deps/edopro is the native source).
 2. ndk-build deletes the WindBot .NET runtime .so files from android/libs;
    they are restored from ClassicGoatPro.apk (everything except the three
    libraries ndk-build produces).
 3. tools/prepare_android_assets.py (goat_data.zip, lobby, WindBot zips).
 4. gradlew assembleDebug with the bundled JDK 21.
 5. adb install -r and adb forward of the debug bridge ports.
"""
import argparse
import glob
import os
import subprocess
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANDROID = os.path.join(ROOT, "android")
NDK_BUILD = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Android", "Sdk", "ndk", "21.4.7075529", "ndk-build.cmd")
OWN_LIBS = {"libEDOProClient.so", "libocgcore.so", "libassetcopier.so"}


def run(cmd, cwd=None, env=None):
    print("$ " + " ".join(cmd), flush=True)
    r = subprocess.run(cmd, cwd=cwd, env=env)
    if r.returncode != 0:
        sys.exit(f"failed ({r.returncode}): {' '.join(cmd)}")


def restore_windbot_libs():
    apk = os.path.join(ROOT, "ClassicGoatPro.apk")
    n = 0
    with zipfile.ZipFile(apk) as z:
        for name in z.namelist():
            parts = name.split("/")
            if len(parts) == 3 and parts[0] == "lib" and parts[2].endswith(".so") and parts[2] not in OWN_LIBS:
                out_dir = os.path.join(ANDROID, "libs", parts[1])
                if os.path.isdir(out_dir):
                    with open(os.path.join(out_dir, parts[2]), "wb") as f:
                        f.write(z.read(name))
                    n += 1
    if n == 0:
        sys.exit(f"{apk} holds no WindBot runtime libraries")
    print(f"restored {n} WindBot runtime libraries")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-native", action="store_true")
    ap.add_argument("--no-assets", action="store_true")
    ap.add_argument("--no-install", action="store_true")
    a = ap.parse_args()

    if not a.no_native:
        run([NDK_BUILD, "-j8"], cwd=ANDROID)
        restore_windbot_libs()
    if not a.no_assets:
        run([sys.executable, os.path.join(ROOT, "tools", "prepare_android_assets.py")], cwd=ROOT)

    env = dict(os.environ)
    jdks = sorted(glob.glob(os.path.join(ROOT, "tools", "jdk21", "*")))
    if jdks:
        env["JAVA_HOME"] = jdks[0]
    apk = os.path.join(ANDROID, "build", "outputs", "apk", "debug", "EDOPro-debug.apk")
    if os.path.exists(apk):
        os.remove(apk)  # incremental packaging otherwise leaves the old bytes inside (APK keeps growing)
    run([os.path.join(ANDROID, "gradlew.bat"), "assembleDebug", "--console=plain", "-q"], cwd=ANDROID, env=env)
    print(f"built {apk} ({os.path.getsize(apk) // (1024 * 1024)} MB)")

    if not a.no_install:
        run([sys.executable, os.path.join(ROOT, "tools", "goat_debug.py"), "install", apk], cwd=ROOT)


if __name__ == "__main__":
    main()
