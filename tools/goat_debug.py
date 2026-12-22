#!/usr/bin/env python3
"""Goat Pro debug bridge client (debug APK only).

Drives the game over adb without screenshots:
  * the duel (native client, port 17990, gframe/goat_debug.cpp)
  * the lobby (React WebView, port 17991, GoatDebugBridge.java)

Typical session:
  python tools/goat_debug.py install            # build output -> device, forwards ports
  python tools/goat_debug.py start              # open the lobby
  python tools/goat_debug.py testduel --main 46986414x3,55144522 --lp 8000 --bot-lp 3000
  python tools/goat_debug.py wait               # until it is your turn to act
  python tools/goat_debug.py state              # whole board, readable
  python tools/goat_debug.py summon "Battle Ox"
  python tools/goat_debug.py give 1900000001 --to hand
  python tools/goat_debug.py peek               # bot hand + both decks
  python tools/goat_debug.py log -n 40

Environment: GOAT_ADB (adb path), GOAT_SERIAL (default emulator-5554),
GOAT_PKG (default com.goatpro.classic.debug).
GOAT_TARGET=windows drives the Windows debug build instead (same bridges, local ports, no adb;
taps are injected in-process; start/stop run/kill GOAT_EXE, default: the newest
release_stage/ClassicGoatPro-Windows-*-debug/ClassicGoatPro.exe).
Run "python tools/goat_debug.py -h" for every command.
"""
import argparse
import json
import os
import shutil
import socket
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ADB = os.environ.get("GOAT_ADB") or shutil.which("adb") or "adb"
SERIAL = os.environ.get("GOAT_SERIAL", "emulator-5554")
PKG = os.environ.get("GOAT_PKG", "com.goatpro.classic.debug")
DUEL_PORT = 17990
LOBBY_PORT = 17991
APK = os.path.join(ROOT, "android", "build", "outputs", "apk", "debug", "EDOPro-debug.apk")
WINDOWS = os.environ.get("GOAT_TARGET", "").lower() == "windows"


def windows_exe():
    exe = os.environ.get("GOAT_EXE")
    if exe:
        return exe
    import glob
    found = sorted(glob.glob(os.path.join(ROOT, "release_stage", "ClassicGoatPro-Windows-*-debug", "ClassicGoatPro.exe")),
                   key=os.path.getmtime)
    if not found:
        raise SystemExit("no Windows debug build: python tools/build_windows.py --debug (or set GOAT_EXE)")
    return found[-1]

CMD_BITS = [(0x1, "activate"), (0x2, "summon"), (0x4, "spsummon"), (0x8, "mset"), (0x10, "sset"),
            (0x20, "repos"), (0x40, "attack"), (0x80, "list"), (0x100, "operation"), (0x200, "reset")]

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


# ---------------------------------------------------------------- transport

def adb(*args, check=True, capture=True):
    cmd = [ADB, "-s", SERIAL, *args]
    r = subprocess.run(cmd, capture_output=capture, text=True, encoding="utf-8", errors="replace")
    if check and r.returncode != 0:
        raise SystemExit(f"adb failed: {' '.join(args)}\n{r.stdout}{r.stderr}")
    return r.stdout if capture else ""


def forward():
    if WINDOWS:
        return  # the bridges listen on this PC's loopback already
    adb("forward", f"tcp:{DUEL_PORT}", f"tcp:{DUEL_PORT}")
    adb("forward", f"tcp:{LOBBY_PORT}", f"tcp:{LOBBY_PORT}")


def send(port, line, timeout=12.0, _retry=True):
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=timeout) as s:
            s.settimeout(timeout)
            s.sendall((line.replace("\n", " ") + "\n").encode("utf-8"))
            buf = b""
            while not buf.endswith(b"\n"):
                chunk = s.recv(65536)
                if not chunk:
                    break
                buf += chunk
    except ConnectionRefusedError:
        # Nothing was sent: the port is just not forwarded yet (new adb server, emulator restart).
        if _retry:
            forward()
            return send(port, line, timeout, _retry=False)
        raise SystemExit(f"cannot reach port {port}: connection refused (is the duel/lobby open?)")
    except OSError as e:
        raise SystemExit(f"cannot reach port {port}: {e} (run 'forward'; is the duel/lobby open?)")
    if not buf.strip():
        raise SystemExit(f"no reply on port {port} (bridge not running? debug APK? duel open?)")
    return json.loads(buf.decode("utf-8"))


def duel(cmd, ok=True):
    r = send(DUEL_PORT, cmd)
    if ok and isinstance(r, dict) and r.get("error"):
        raise SystemExit("duel bridge: " + r["error"])
    return r


def lobby(cmd):
    r = send(LOBBY_PORT, cmd)
    if r.get("error"):
        raise SystemExit("lobby bridge: " + r["error"])
    return r


def js(code):
    # The lobby bridge reads one line; keep the code on one line.
    return lobby("js " + " ".join(code.splitlines())).get("result")


# ---------------------------------------------------------------- formatting

def flags(cmd):
    return ",".join(n for b, n in CMD_BITS if cmd & b)


def fmt_card(c, idx=None):
    s = f"[{idx}] " if idx is not None else ""
    if c["code"] == 0:
        return s + f"(hidden) {c['pos']}"
    s += c["name"]
    if c.get("variant_of"):
        s += f" <variant {c['code']} of {c['variant_of']}>"
    else:
        s += f" <{c['code']}>"
    if "atk" in c and c["loc"] in ("mzone", "hand"):
        s += f" {c['atk']}/{c['def']}"
        if c["loc"] == "mzone" and (c["atk"] != c["base_atk"] or c["def"] != c["base_def"]):
            s += f" (base {c['base_atk']}/{c['base_def']})"
        s += f" L{c['level']}"
    if c["loc"] in ("mzone", "szone"):
        s += f" {c['pos']} @{c['seq']}"
    if c.get("cmd"):
        s += f" {{{flags(c['cmd'])}}}"
    if c.get("selectable"):
        s += " *selectable*"
    if c.get("selected"):
        s += " *selected*"
    if c.get("equipped_to"):
        s += f" equip->{c['equipped_to']}"
    if c.get("counters"):
        s += f" counters {c['counters']}"
    if c.get("materials"):
        s += f" mats {c['materials']}"
    return s


def print_state(st):
    print(f"turn {st['turn']}  phase {st['phase']}  msg {st['msg']}  "
          f"{'>> YOUR INPUT <<' if st['awaiting'] else '(waiting)'}  dialogs {st.get('dialogs')}")
    for p in st["players"]:
        extra = p["extra"] if isinstance(p["extra"], int) else len(p["extra"])
        print(f"{p['who'].upper()}  LP {p['lp']}  deck {p['deck']}  extra {extra}  "
              f"grave {len(p['grave'])}  banished {len(p['banished'])}")
        for zone in ("hand", "mzone", "szone"):
            cards = p[zone]
            if cards:
                print(f"  {zone}:")
                for i, c in enumerate(cards):
                    print("    " + fmt_card(c, i))
        for zone in ("grave", "banished"):
            if p[zone]:
                print(f"  {zone}: " + ", ".join(c["name"] for c in p[zone]))
    if st.get("chain"):
        print("chain: " + " -> ".join(f"{c['name']}({c['who']})" for c in st["chain"]))
    if st.get("attacker"):
        print(f"attack: {st['attacker']} -> {st.get('attack_target', 'direct')}")


def print_ui(ui, everything=False):
    print(f"msg {ui['msg']}  {'>> YOUR INPUT <<' if ui['awaiting'] else '(waiting)'}  dialogs {ui.get('dialogs')}  screen {ui['screen']}")
    if ui.get("hint"):
        print(f"hint: {ui['hint']}")
    if ui.get("select_cards") is not None:
        print(f"card dialog: {ui.get('select_title','')}  ({ui['select_total']} cards, "
              f"min {ui['select_min']} max {ui['select_max']})")
        for c in ui["select_cards"]:
            print("   " + fmt_card(c, c["index"]))
    if ui.get("field_selectable"):
        print("selectable on field/hand:")
        for c in ui["field_selectable"]:
            print("   " + fmt_card(c))
    if ui.get("zones"):
        print("zones: " + ", ".join(f"{z['who']} {z['zone']} {z['seq']}" for z in ui["zones"]))
    if ui.get("options"):
        print("options: " + " | ".join(f"[{i}] {o}" for i, o in enumerate(ui["options"])))
    print("elements:")
    for e in ui["elements"]:
        if not everything and e["type"] in ("staticText",) and not e.get("name"):
            continue
        name = e.get("name") or f"id {e['id']}"
        extra = ""
        if "checked" in e:
            extra += f" checked={e['checked']}"
        if "item_texts" in e:
            extra += f" items={e['item_texts'][:12]}"
        if e.get("disabled"):
            extra += " (disabled)"
        print(f"   {e['type']:<11} {name:<26} {e.get('text','')!r}{extra} @{e['tap']}")


# ---------------------------------------------------------------- helpers

def state():
    return duel("state")


def ui():
    return duel("ui")


def wait(timeout=60.0, quiet=False):
    """Until the client shows a prompt for you and simulated input has been played."""
    end = time.time() + timeout
    last = None
    while time.time() < end:
        try:
            st = duel("ping")
        except SystemExit:
            time.sleep(0.5)
            continue
        if st.get("awaiting") and st.get("input_queue", 0) == 0:
            if not quiet:
                print(f"ready: {st['msg']} dialogs {st.get('dialogs')} (turn {st['turn']}, {st['phase']}, LP {st['lp']})")
            return st
        if not st.get("in_duel") and last and last.get("in_duel"):
            print("duel ended")
            return st
        last = st
        time.sleep(0.4)
    raise SystemExit(f"timeout waiting for a prompt (last: {last})")


def settle(seconds=0.6):
    time.sleep(seconds)


def tap(x, y, native=False):
    """A held touch through adb (what the game reliably accepts); native=True injects in-process."""
    if native or WINDOWS:
        duel(f"tap {int(x)} {int(y)}")
    else:
        adb("shell", "input", "swipe", str(int(x)), str(int(y)), str(int(x)), str(int(y)), "180")
    settle(0.35)


def find_card(st, spec, who="you", zones=("hand", "mzone", "szone")):
    """spec: index in the zone list ("hand:2"), or a name/code substring."""
    pl = next(p for p in st["players"] if p["who"] == who)
    if ":" in spec:
        zone, idx = spec.split(":", 1)
        return pl[zone][int(idx)]
    for zone in zones:
        for c in pl[zone]:
            if spec.isdigit() and str(c["code"]) == spec:
                return c
            if spec.lower() in c["name"].lower():
                return c
    raise SystemExit(f"no card matching {spec!r} in {who} {zones}")


def click_card(c):
    if not c.get("tap"):
        raise SystemExit(f"card has no tap point: {c}")
    tap(*c["tap"])


def press(name_or_text, required=True):
    """Clicks a visible element by GUI name (BUTTON_CMD_SUMMON / CMD_SUMMON) or by text."""
    u = ui()
    key = name_or_text.upper()
    for e in u["elements"]:
        n = e.get("name") or ""
        if n == key or n == "BUTTON_" + key:
            duel(f"button {e['id']}")
            settle()
            return e
    for e in u["elements"]:
        if name_or_text.lower() in e.get("text", "").lower() and e["type"] in ("button", "checkBox", "staticText"):
            if e["type"] == "button" and e["id"] != -1:
                duel(f"button {e['id']}")
            else:
                tap(*e["tap"])
            settle()
            return e
    if required:
        raise SystemExit(f"no visible element {name_or_text!r}; visible: "
                         + ", ".join(e.get("name") or e.get("text", "?") for e in u["elements"] if e["type"] == "button"))
    return None


def command(card_spec, button, who="you", zone=None):
    """Taps a card, presses a command-menu button and, if the engine then asks
    for a zone, picks `zone` (sequence number) or the first one offered."""
    st = state()
    c = find_card(st, card_spec, who)
    click_card(c)
    settle(0.5)
    press(button)
    try:
        st = wait(8, quiet=True)
    except SystemExit:
        return
    if st["msg"] == "SELECT_PLACE":
        zones = ui().get("zones") or []
        if zones:
            z = next((z for z in zones if zone is not None and z["seq"] == zone), zones[0])
            tap(*z["tap"])
            print(f"zone {z['who']} {z['zone']} {z['seq']}")


# ---------------------------------------------------------------- commands

def cmd_install(a):
    if WINDOWS:
        raise SystemExit("Windows: no install step, build with python tools/build_windows.py --debug")
    apk = a.apk or APK
    print(adb("install", "-r", apk).strip())
    forward()
    print("ports forwarded")


def cmd_forward(a):
    forward()
    print(f"forwarded {DUEL_PORT} (duel) and {LOBBY_PORT} (lobby)")


def cmd_start(a):
    if WINDOWS:
        subprocess.Popen([windows_exe()], close_fds=True)
    else:
        adb("shell", "am", "start", "-n", f"{PKG}/io.github.edo9300.edopro.GoatLobbyActivity")
    forward()
    for _ in range(60):
        try:
            print(lobby("ping"))
            break
        except SystemExit:
            time.sleep(1)
    else:
        raise SystemExit("lobby bridge did not come up")
    # the bridge answers before the page has installed window.goatAPI; a launch sent then is lost
    for _ in range(60):
        if js("!!(window.goatAPI && window.goatAPI.launchDuel)") is True:
            return
        time.sleep(1)
    raise SystemExit("lobby page did not finish loading")


def cmd_stop(a):
    if WINDOWS:
        subprocess.run(["taskkill", "/F", "/T", "/IM", "ClassicGoatPro.exe"], capture_output=True)
        print("stopped")
        return
    adb("shell", "am", "force-stop", PKG)
    print("stopped")


def parse_ids(spec):
    out = []
    for part in filter(None, (spec or "").split(",")):
        part = part.strip()
        if "x" in part:
            code, n = part.split("x")
            out += [int(code)] * int(n)
        else:
            out.append(int(part))
    return out


def cmd_testduel(a):
    """Starts a duel through the lobby's own launchDuel (debug bridge enabled)."""
    payload = {
        "mainIds": parse_ids(a.main),
        "extraIds": parse_ids(a.extra),
        "botName": a.bot_name,
        "botAi": a.bot_ai,
        "botDeck": a.bot_deck,
        "playerName": "Debug",
        "autoSaveReplay": False,
        "language": a.lang,
        "autoStandby": getattr(a, "auto", False),
        "autoPlace": getattr(a, "auto_place", False),
    }
    if a.lp:
        payload["playerLp"] = a.lp
    if a.bot_lp:
        payload["botLp"] = a.bot_lp
    if a.lp_cap:
        payload["playerLpCap"] = a.lp_cap
    if a.no_check:
        payload["noCheckDeck"] = True
    if a.extra_cdb:
        payload["extraCdb"] = a.extra_cdb
    if a.extra_script_dir:
        payload["extraScriptDir"] = a.extra_script_dir
    set_ui(a, payload)
    launch_and_wait(payload)


def set_ui(a, payload):
    """--ui battle [--fx 0-2]: the duel opens with that interface (its own background unless --mat)."""
    if not a.ui:
        return
    payload["ui"] = {"theme": a.ui, "fxLevel": a.fx}
    if a.mat or a.ui != "classic":
        payload["duelMat"] = a.mat or ""


def cmd_journeyduel(a):
    """Starts a Journey duel: the lobby builds run.cdb, variant scripts and the bot deck itself."""
    with open(a.payload, encoding="utf-8") as f:
        payload = json.load(f)
    payload.setdefault("playerName", "Debug")
    payload.setdefault("botName", "Debug Bot")
    payload.setdefault("botAi", "GoatControl")
    payload.setdefault("language", a.lang)
    payload["mode"] = "journey"
    set_ui(a, payload)
    launch_and_wait(payload)


def launch_and_wait(payload):
    print(lobby("launch " + json.dumps(payload)))
    for _ in range(60):
        time.sleep(1)
        try:
            st = duel("ping")
            print(f"duel bridge up: {st}")
            return
        except SystemExit:
            pass
    raise SystemExit("duel bridge did not come up")


def cmd_ping(a):
    print(json.dumps(duel("ping", ok=False)))


def cmd_state(a):
    st = state()
    print(json.dumps(st, ensure_ascii=False, indent=1) if a.json else "", end="")
    if not a.json:
        print_state(st)


def cmd_ui(a):
    u = ui()
    if a.json:
        print(json.dumps(u, ensure_ascii=False, indent=1))
    else:
        print_ui(u, a.all)


def cmd_log(a):
    if a.follow:
        seen = None
        while True:
            r = duel(f"log {a.n}", ok=False)
            lines, seq = r.get("lines", []), r.get("seq", 0)
            new = lines if seen is None else lines[max(0, len(lines) - (seq - seen)):]
            for ln in new:
                print(ln, flush=True)
            seen = seq
            time.sleep(0.5)
    for ln in duel(f"log {a.n}")["lines"]:
        print(ln)


def cmd_card(a):
    r = duel(f"card {a.code}")
    print(f"{r['name']} [{r['code']}] alias {r['alias']} atk {r['atk']} def {r['def']} level {r['level']}")
    print(r["text"])


def cmd_raw(a):
    print(json.dumps(duel(" ".join(a.cmd), ok=False), ensure_ascii=False, indent=1))


def cmd_tap(a):
    tap(a.x, a.y, a.native)


def cmd_click(a):
    c = find_card(state(), a.card, a.who, ("hand", "mzone", "szone"))
    click_card(c)
    print("clicked " + fmt_card(c))


def cmd_pile(a):
    st = state()
    pl = next(p for p in st["players"] if p["who"] == a.who)
    tap(*pl["pile_tap"][a.pile])


def cmd_press(a):
    e = press(a.name)
    print(f"pressed {e.get('name') or e.get('text')}")


def cmd_summon(a):
    command(a.card, "CMD_SUMMON", zone=a.zone)


def cmd_mset(a):
    command(a.card, "CMD_MSET", zone=a.zone)


def cmd_sset(a):
    command(a.card, "CMD_SSET", zone=a.zone)


def cmd_activate(a):
    command(a.card, "CMD_ACTIVATE", zone=a.zone)


def cmd_spsummon(a):
    command(a.card, "CMD_SPSUMMON", zone=a.zone)


def cmd_repos(a):
    command(a.card, "CMD_REPOS", zone=a.zone)


def cmd_attack(a):
    command(a.attacker, "CMD_ATTACK")
    if a.target:
        settle(0.6)
        pick_target(a.target)


def pick_target(spec):
    u = ui()
    cands = (u.get("select_cards") or []) + (u.get("field_selectable") or [])
    for c in cands:
        if spec.isdigit() and int(spec) == c.get("index", -999):
            tap(*c["tap"])
            return c
        if spec.lower() in c["name"].lower() or spec == str(c["code"]):
            tap(*c["tap"])
            return c
    raise SystemExit(f"no selectable card {spec!r}; candidates: {[c['name'] for c in cands]}")


def cmd_pick(a):
    for spec in a.cards:
        c = pick_target(spec)
        print("picked " + fmt_card(c))
        settle(0.4)
    if a.ok:
        press("CARD_SEL_OK", required=False) or press("CARD_DISP_OK", required=False)


def cmd_zone(a):
    u = ui()
    for z in u.get("zones", []):
        if z["who"] == a.who and z["zone"] == a.zone and z["seq"] == a.seq:
            tap(*z["tap"])
            print(f"zone {a.who} {a.zone} {a.seq}")
            return
    raise SystemExit(f"zone not offered; offered: {u.get('zones')}")


def cmd_phase(a):
    press({"bp": "BP", "battle": "BP", "m2": "M2", "main2": "M2", "ep": "EP", "end": "EP"}[a.phase])


def cmd_rps(a):
    press({"scissors": "HAND1", "rock": "HAND2", "paper": "HAND3"}[a.hand])


def cmd_go(a):
    press("FIRST" if a.order == "first" else "SECOND")


def cmd_yes(a):
    press("YES")


def cmd_no(a):
    press("NO")


def cmd_option(a):
    u = ui()
    opts = u.get("options") or []
    if a.choice.isdigit():
        i = int(a.choice)
    else:
        i = next((k for k, o in enumerate(opts) if a.choice.lower() in o.lower()), None)
        if i is None:
            raise SystemExit(f"no option {a.choice!r}: {opts}")
    if press(f"OPTION_{i}", required=False) is None:
        # Single-option window: OPTION_NEXT cycles, OPTION_OK confirms.
        for _ in range(i):
            press("OPTION_NEXT")
        press("OPTION_OK")


def cmd_respond(a):
    print(duel(f"respond {a.value}"))


def cmd_lua(a):
    code = a.code if a.code != "-" else sys.stdin.read()
    print(duel("lua " + " ".join(code.splitlines())))
    if a.wait:
        settle(1.0)
        for ln in duel("log 30")["lines"][-15:]:
            if ln.startswith("[core]") or ln.startswith("lua>"):
                print(ln)


def cmd_give(a):
    p = "OPP" if a.opp else "ME"
    fn = {"hand": "hand", "grave": "grave", "banished": "banish", "deck": "decktop",
          "field": "place", "summon": "summon", "set": "setst", "faceup": "faceup"}[a.to]
    if fn in ("place", "summon", "setst", "faceup"):
        code = "; ".join(f"GoatDebug.{fn}({p},{a.code})" for _ in range(a.n))
    else:
        code = f"GoatDebug.{fn}({p},{a.code},{a.n})"
    print(duel("lua " + code))


def cmd_lp(a):
    print(duel(f"lua GoatDebug.lp({'OPP' if a.who == 'opp' else 'ME'},{a.value})"))


def cmd_win(a):
    print(duel("lua GoatDebug.win(ME)"))


def cmd_lose(a):
    print(duel("lua GoatDebug.win(OPP)"))


def cmd_peek(a):
    before = duel("log 1")["seq"]
    locs = ",".join(f'"{x}"' for x in a.locs)
    duel(f"lua GoatDebug.dump({locs})")
    time.sleep(1.2)
    r = duel("log 400")
    n_new = r["seq"] - before
    for ln in r["lines"][-n_new:] if n_new > 0 else []:
        if ln.startswith("[core] [lua]"):
            print(ln[len("[core] [lua] "):])
    if n_new <= 1:
        print("(nothing yet: the engine runs Lua at its next adjust; outside your Main Phase act once and retry)")


def cmd_wait(a):
    wait(a.timeout)


def cmd_js(a):
    print(json.dumps(js(a.code), ensure_ascii=False, indent=1))


LOBBY_LIST_JS = r"""(() => {
  const out = [];
  const dpr = window.devicePixelRatio || 1;
  document.querySelectorAll('button, a, [role=button], input, select, [onclick], .clickable').forEach((el, i) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const st = getComputedStyle(el);
    if (st.visibility === 'hidden' || st.display === 'none') return;
    const text = (el.innerText || el.value || el.getAttribute('aria-label') || el.title || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    out.push({i, tag: el.tagName.toLowerCase(), text, disabled: !!el.disabled,
              tap: [Math.round((r.left + r.width / 2) * dpr), Math.round((r.top + r.height / 2) * dpr)]});
  });
  return {title: document.title, url: location.hash || location.pathname, items: out};
})()"""


def cmd_lobby(a):
    r = js(LOBBY_LIST_JS)
    print(f"{r['title']}  {r['url']}")
    for it in r["items"]:
        print(f"  [{it['i']}] {it['tag']:<6} {it['text']!r}{' (disabled)' if it['disabled'] else ''} @{it['tap']}")
    if a.text:
        print("--- page text ---")
        print(js("document.body.innerText.slice(0, 4000)"))


def cmd_lclick(a):
    code = r"""(() => {
  const want = %s.toLowerCase();
  const els = [...document.querySelectorAll('button, a, [role=button], [onclick], .clickable, div, span')];
  const el = els.find(e => (e.innerText || '').trim().toLowerCase() === want)
          || els.find(e => (e.innerText || '').trim().toLowerCase().includes(want));
  if (!el) return null;
  el.scrollIntoView({block: 'center'});
  el.click();
  return (el.innerText || '').trim().slice(0, 60);
})()""" % json.dumps(a.text)
    r = js(code)
    print(f"clicked {r!r}" if r else f"nothing matches {a.text!r}")


def engine_shot(out, burst=1, step=1, scale=1.0):
    """Frames grabbed inside the duel engine; burst > 1: <name>_00.png, <name>_01.png, ... Needs Pillow."""
    from PIL import Image
    d = duel(f"shot {burst} {step}")["dir"]
    if WINDOWS:  # pictures are written when the burst is over: drop the last run's
        for name in os.listdir(d):
            if name.startswith("shot_"):
                os.remove(os.path.join(d, name))
    misses = 0
    while misses < 8:  # no answer: busy writing the pictures, or the duel is over
        time.sleep(0.1)
        try:
            if not duel("shot")["left"]:
                break
            misses = 0
        except SystemExit:
            misses += 1
    base, ext = os.path.splitext(out)
    for i in range(burst):
        name = f"shot_{i:02d}.png"
        if WINDOWS:
            im = Image.open(os.path.join(d, name))
        else:
            tmp = f"{base}_raw.png"
            adb("pull", f"{d}/{name}", tmp)
            im = Image.open(tmp)
        im = im.convert("RGB")
        if scale != 1.0:
            im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        im.save(out if burst == 1 else f"{base}_{i:02d}{ext or '.png'}")


def cmd_winsize(a):
    """Windows: client size of the lobby window; the next duel opens at that size."""
    import ctypes
    from ctypes import wintypes
    u = ctypes.windll.user32
    u.SetProcessDPIAware()
    u.FindWindowW.restype = ctypes.c_void_p
    hwnd, found = None, []

    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def each(h, _):
        t = ctypes.create_unicode_buffer(200)
        u.GetWindowTextW(ctypes.c_void_p(h), t, 200)
        if "Goat Pro" in t.value and u.IsWindowVisible(ctypes.c_void_p(h)):
            c = ctypes.create_unicode_buffer(200)
            u.GetClassNameW(ctypes.c_void_p(h), c, 200)
            found.append((h, c.value))
        return True

    u.EnumWindows(each, None)
    for h, cls in found:
        if cls not in ("CabinetWClass", "Chrome_WidgetWin_1"):
            hwnd = h
    if not hwnd:
        raise SystemExit(f"no lobby window {found}")
    H = ctypes.c_void_p(hwnd)
    u.ShowWindow(H, 9)
    w, c = wintypes.RECT(), wintypes.RECT()
    u.GetWindowRect(H, ctypes.byref(w))
    u.GetClientRect(H, ctypes.byref(c))
    u.SetWindowPos(H, None, 0, 0, a.w + (w.right - w.left - c.right), a.h + (w.bottom - w.top - c.bottom), 0x16)
    u.GetClientRect(H, ctypes.byref(c))
    print("client area now", c.right, c.bottom)


def cmd_shot(a):
    out = a.file or os.path.join(os.environ.get("TEMP", "."), "goat_shot.png")
    if WINDOWS or a.burst > 1:
        engine_shot(out, a.burst, a.step, a.scale)
        print(out)
        return
    with open(out, "wb") as f:
        f.write(subprocess.run([ADB, "-s", SERIAL, "exec-out", "screencap", "-p"], capture_output=True).stdout)
    print(out)


def cmd_logcat(a):
    subprocess.run([ADB, "-s", SERIAL, "logcat", "-d" if not a.follow else "-T", *([] if not a.follow else ["1"]),
                    "-s", "GoatDebug:*", "GoatLobby:*", "Edopro:*", "WindBot:*", "GoatWindBot:*"])


def ui_args(p):
    p.add_argument("--ui", choices=["classic", "pharaoh", "battle", "map", "table", "manga"], help="interface of the duel")
    p.add_argument("--fx", type=int, default=2, help="duel effects 0-2")
    p.add_argument("--mat", help="arena picture name (assets/mats)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    def add(name, fn, help_):
        p = sub.add_parser(name, help=help_)
        p.set_defaults(fn=fn)
        return p

    p = add("install", cmd_install, "install the debug APK and forward ports"); p.add_argument("apk", nargs="?")
    add("forward", cmd_forward, "adb forward both bridge ports")
    add("start", cmd_start, "open the lobby and wait for its bridge")
    add("stop", cmd_stop, "force-stop the debug app")
    p = add("testduel", cmd_testduel, "start a duel with a given deck via the lobby")
    p.add_argument("--main", required=True, help="codes, e.g. 46986414x3,55144522")
    p.add_argument("--extra", default="")
    p.add_argument("--bot-deck", default="bot_decks/anzu_strict.ydk")
    p.add_argument("--bot-name", default="Debug Bot")
    p.add_argument("--bot-ai", default="GoatControl")
    p.add_argument("--lp", type=int); p.add_argument("--bot-lp", type=int); p.add_argument("--lp-cap", type=int)
    p.add_argument("--no-check", action="store_true", default=True)
    p.add_argument("--extra-cdb"); p.add_argument("--extra-script-dir")
    p.add_argument("--auto", action="store_true", help="auto-activate mandatory effects")
    p.add_argument("--auto-place", action="store_true", help="first free zone from the left")
    p.add_argument("--lang", default="en")
    ui_args(p)
    p = add("journeyduel", cmd_journeyduel, "start a Journey duel from a launchDuel payload JSON file")
    p.add_argument("payload", help="JSON: mainIds, variants, botDeckIds, playerLp, botLp, playerLpCap...")
    p.add_argument("--lang", default="en")
    ui_args(p)
    add("ping", cmd_ping, "duel status")
    p = add("state", cmd_state, "whole board"); p.add_argument("--json", action="store_true")
    p = add("ui", cmd_ui, "visible GUI, dialogs, selectable cards/zones")
    p.add_argument("--json", action="store_true"); p.add_argument("--all", action="store_true")
    p = add("log", cmd_log, "duel event log"); p.add_argument("-n", type=int, default=60)
    p.add_argument("-f", "--follow", action="store_true")
    p = add("card", cmd_card, "card data/text by code"); p.add_argument("code")
    p = add("raw", cmd_raw, "send a raw bridge command"); p.add_argument("cmd", nargs="+")
    p = add("tap", cmd_tap, "touch at window coords"); p.add_argument("x", type=int); p.add_argument("y", type=int)
    p.add_argument("--native", action="store_true", help="inject inside the client instead of adb input")
    p = add("click", cmd_click, "tap a card (name, code or zone:index)"); p.add_argument("card")
    p.add_argument("--who", default="you", choices=["you", "opp"])
    p = add("pile", cmd_pile, "tap a pile"); p.add_argument("pile", choices=["deck", "grave", "banished", "extra"])
    p.add_argument("--who", default="you", choices=["you", "opp"])
    p = add("press", cmd_press, "press a button by GUI name or text"); p.add_argument("name")
    for name, fn in (("summon", cmd_summon), ("mset", cmd_mset), ("sset", cmd_sset), ("activate", cmd_activate),
                     ("spsummon", cmd_spsummon), ("repos", cmd_repos)):
        p = add(name, fn, f"{name} a card (name, code or zone:index)"); p.add_argument("card")
        p.add_argument("--zone", type=int, help="zone sequence if the engine asks (default: first free)")
    p = add("attack", cmd_attack, "attack with a monster"); p.add_argument("attacker"); p.add_argument("target", nargs="?")
    p = add("pick", cmd_pick, "choose cards in a selection (name, code or index)"); p.add_argument("cards", nargs="+")
    p.add_argument("--ok", action="store_true", help="press OK afterwards")
    p = add("zone", cmd_zone, "choose a zone"); p.add_argument("who", choices=["you", "opp"])
    p.add_argument("zone", choices=["mzone", "szone"]); p.add_argument("seq", type=int)
    p = add("phase", cmd_phase, "go to bp / m2 / ep"); p.add_argument("phase")
    add("yes", cmd_yes, "answer yes"); add("no", cmd_no, "answer no")
    p = add("rps", cmd_rps, "rock paper scissors"); p.add_argument("hand", choices=["rock", "paper", "scissors"])
    p = add("go", cmd_go, "go first or second"); p.add_argument("order", choices=["first", "second"])
    p = add("option", cmd_option, "choose an effect option (index or text)"); p.add_argument("choice")
    p = add("respond", cmd_respond, "raw integer response"); p.add_argument("value", type=int)
    p = add("lua", cmd_lua, "run Lua in the duel ('-' reads stdin)"); p.add_argument("code")
    p.add_argument("--wait", action="store_true")
    p = add("give", cmd_give, "create a card for you/opp"); p.add_argument("code", type=int)
    p.add_argument("--to", default="hand", choices=["hand", "grave", "banished", "deck", "field", "summon", "set", "faceup"])
    p.add_argument("--opp", action="store_true"); p.add_argument("-n", type=int, default=1)
    p = add("lp", cmd_lp, "set LP"); p.add_argument("who", choices=["you", "opp"]); p.add_argument("value", type=int)
    add("win", cmd_win, "end the duel: you win")
    add("lose", cmd_lose, "end the duel: you lose")
    p = add("peek", cmd_peek, "print hidden info (bot hand, decks)"); p.add_argument("locs", nargs="*")
    p = add("wait", cmd_wait, "wait until you must act"); p.add_argument("--timeout", type=float, default=60)
    p = add("js", cmd_js, "evaluate JavaScript in the lobby"); p.add_argument("code")
    p = add("lobby", cmd_lobby, "list clickable lobby elements"); p.add_argument("--text", action="store_true")
    p = add("lclick", cmd_lclick, "click a lobby element by text"); p.add_argument("text")
    p = add("shot", cmd_shot, "screenshot (fallback)"); p.add_argument("file", nargs="?")
    p.add_argument("--burst", type=int, default=1, help="that many frames in a row, grabbed inside the duel")
    p.add_argument("--step", type=int, default=2, help="grab every n-th frame"); p.add_argument("--scale", type=float, default=1.0)
    p = add("winsize", cmd_winsize, "Windows: size of the lobby window and of the next duel")
    p.add_argument("w", type=int); p.add_argument("h", type=int)
    p = add("logcat", cmd_logcat, "game logcat lines"); p.add_argument("-f", "--follow", action="store_true")

    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
