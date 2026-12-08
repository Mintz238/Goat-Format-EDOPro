import concurrent.futures
import os
import sqlite3
import time
import urllib.request

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
CDB_PATH = os.path.join(ROOT, "data", "cards_en.cdb")
PICS_DIR = os.path.join(ROOT, "engine", "runtime", "pics")
os.makedirs(PICS_DIR, exist_ok=True)

HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) GoatPro/1.0"}

def download_one(cid):
    out_path = os.path.join(PICS_DIR, f"{cid}.jpg")
    if os.path.exists(out_path) and os.path.getsize(out_path) > 1000:
        return (cid, True, "cached")
    urls = [
        f"https://images.ygoprodeck.com/images/cards/{cid}.jpg",
        f"https://raw.githubusercontent.com/ProjectIgnis/edopro-assets/master/pics/{cid}.jpg",
    ]
    for attempt in range(3):
        for url in urls:
            try:
                req = urllib.request.Request(url, headers=HEADERS)
                with urllib.request.urlopen(req, timeout=20) as resp:
                    data = resp.read()
                    if len(data) > 1000:
                        with open(out_path, "wb") as f:
                            f.write(data)
                        return (cid, True, "downloaded")
            except Exception:
                pass
        time.sleep(0.5 * (attempt + 1))
    return (cid, False, "failed")

def main():
    con = sqlite3.connect(CDB_PATH)
    ids = [r[0] for r in con.execute("SELECT id FROM datas ORDER BY id")]
    con.close()
    print(f"Downloading {len(ids)} card artworks to {PICS_DIR}...")
    ok = 0
    failed = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        for i, (cid, success, status) in enumerate(ex.map(download_one, ids), 1):
            if success:
                ok += 1
            else:
                failed.append(cid)
            if i % 200 == 0 or i == len(ids):
                print(f"  Progress: {i}/{len(ids)} (ok={ok}, failed={len(failed)})", flush=True)
    if failed:
        print("Failed IDs:", failed[:20])
        raise SystemExit(1)
    print("All card artworks verified offline!")

if __name__ == "__main__":
    main()
