#!/usr/bin/env python3
"""MCP server (stdio) for the Goat Pro debug bridge (debug APK only).

Exposes tools/goat_debug.py as MCP tools so an agent can drive the game on the
device directly: read the board, act, cheat, drive the lobby, take screenshots.
Every action tool waits until the game settles (your next prompt, or the
timeout) and returns what happened since the last report: new duel log lines,
the current status and, when a choice is open, the choice itself.

No third-party packages: the MCP stdio transport is newline-delimited
JSON-RPC 2.0, implemented below.

Register it in Claude Code (repo root .mcp.json already does this):
  {"mcpServers": {"goat-debug": {"command": "python", "args": ["tools/goat_debug_mcp.py"]}}}
Environment: GOAT_ADB, GOAT_SERIAL (default emulator-5554), GOAT_PKG.
"""
import base64
import contextlib
import io
import json
import os
import subprocess
import sys
import time
import traceback
from argparse import Namespace

_OUT = sys.stdout.buffer  # the protocol channel; tool output is captured, never printed here
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import goat_debug as g  # noqa: E402

SERVER = {"name": "goat-debug", "version": "1.0.0"}
TOOLS = {}
LAST_SEQ = [None]  # last duel-log sequence number already reported


class ToolError(Exception):
    pass


def tool(name, description, props=None, required=()):
    def deco(fn):
        TOOLS[name] = {
            "fn": fn,
            "spec": {"name": name, "description": description,
                     "inputSchema": {"type": "object", "properties": props or {}, "required": list(required)}},
        }
        return fn
    return deco


# ---------------------------------------------------------------- schema shorthands

def S(desc, enum=None, default=None):
    d = {"type": "string", "description": desc}
    if enum:
        d["enum"] = enum
    if default is not None:
        d["default"] = default
    return d


def I(desc, default=None):
    d = {"type": "integer", "description": desc}
    if default is not None:
        d["default"] = default
    return d


def B(desc, default=False):
    return {"type": "boolean", "description": desc, "default": default}


CARD = S("Card: name substring, code, or zone:index such as hand:2 / mzone:0 / szone:1")
WAIT = I("Seconds to wait for the game to settle afterwards (0 = return at once)", 10)
WHO = S("Whose card", ["you", "opp"], "you")


# ---------------------------------------------------------------- reporting

def cli(fn, **kw):
    """Runs a goat_debug cmd_* function and returns what it printed."""
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        fn(Namespace(**kw))
    return buf.getvalue().rstrip()


def status_line(st):
    if not st.get("in_duel"):
        return "status: not in a duel"
    who = ">> YOUR INPUT <<" if st.get("awaiting") else "(waiting for the game)"
    lp = st.get("lp", ["?", "?"])
    return (f"status: turn {st.get('turn')} {st.get('phase')}  msg {st.get('msg')}  {who}  "
            f"LP you {lp[0]} / opp {lp[1]}  dialogs {st.get('dialogs')}")


def prompt_text(u):
    """The open choice in compact form (what print_ui shows, minus the full element list)."""
    out = []
    if u.get("hint"):
        out.append(f"hint: {u['hint']}")
    if u.get("select_cards") is not None:
        out.append(f"card dialog: {u.get('select_title', '')} ({u['select_total']} cards, "
                   f"min {u['select_min']} max {u['select_max']})")
        out += ["   " + g.fmt_card(c, c["index"]) for c in u["select_cards"]]
    if u.get("field_selectable"):
        out.append("selectable on field/hand:")
        out += ["   " + g.fmt_card(c) for c in u["field_selectable"]]
    if u.get("zones"):
        out.append("zones: " + ", ".join(f"{z['who']} {z['zone']} {z['seq']}" for z in u["zones"]))
    if u.get("options"):
        out.append("options: " + " | ".join(f"[{i}] {o}" for i, o in enumerate(u["options"])))
    buttons = [e.get("name") or e.get("text") for e in u.get("elements", [])
               if e["type"] == "button" and not e.get("disabled") and (e.get("name") or e.get("text"))]
    if buttons:
        out.append("buttons: " + ", ".join(buttons))
    return "\n".join(out)


def new_log(limit=120):
    """Duel log lines not reported yet."""
    try:
        r = g.duel("log 1", ok=False)
    except SystemExit:
        return []
    seq = r.get("seq", 0)
    last = LAST_SEQ[0]
    if last is None or seq < last:  # first report, or a new duel restarted the counter
        last = max(0, seq - 20)
    n = min(seq - last, limit)
    LAST_SEQ[0] = seq
    if n <= 0:
        return []
    lines = g.duel(f"log {n}", ok=False).get("lines", [])
    skipped = seq - last - n
    return ([f"... ({skipped} earlier lines skipped)"] if skipped > 0 else []) + lines[-n:]


def snapshot():
    """What the screen is asking right now plus the log position; an action should change it."""
    try:
        st = g.duel("ping", ok=False)
        seq = g.duel("log 1", ok=False).get("seq")
    except SystemExit:
        return None
    return (st.get("msg"), tuple(st.get("dialogs") or ()), st.get("turn"), st.get("phase"),
            tuple(st.get("lp") or ()), seq)


def settle_until_prompt(timeout, launching=False, before=None):
    """Polls until the player must act (and queued input is played), the duel ends, or timeout.
    launching: the duel is still being set up, so "not in a duel" is not an end yet.
    before: snapshot() taken before an action; a prompt only counts once something changed
    (for up to 4 s: some actions legitimately change nothing visible)."""
    start = time.time()
    end = start + timeout
    st = None
    while True:
        try:
            st = g.duel("ping", ok=False)
            fresh = before is None or time.time() - start > 4 or snapshot() != before
            if fresh and st.get("awaiting") and st.get("input_queue", 0) == 0:
                return st, True
            if fresh and (st.get("msg") == "WIN" or not st.get("in_duel") and not launching):
                return st, True
        except SystemExit:
            pass
        if time.time() >= end:
            return st, False
        time.sleep(0.4)


def report(wait_s=10, head="", launching=False, before=None):
    parts = [head] if head else []
    st, ready = settle_until_prompt(wait_s, launching, before) if wait_s > 0 else (None, False)
    if st is None:
        try:
            st = g.duel("ping", ok=False)
        except SystemExit as e:
            parts.append(f"duel bridge unreachable: {e}")
            return "\n".join(parts)
    # Chain windows the client passes on its own are noise here (duel_log still shows them).
    lines = [ln for ln in new_log() if ln != "? waiting for you: SELECT_CHAIN"]
    if lines:
        parts.append("log:\n" + "\n".join("  " + ln for ln in lines))
    parts.append(status_line(st) + ("" if ready or wait_s <= 0 else f"  (still busy after {wait_s}s)"))
    if st.get("awaiting") and st.get("msg") not in ("SELECT_IDLECMD", "SELECT_BATTLECMD"):
        try:
            p = prompt_text(g.ui())
            if p:
                parts.append(p)
        except SystemExit:
            pass
    return "\n".join(parts)


def act(wait_seconds, fn, **kw):
    before = snapshot() if wait_seconds > 0 else None
    return report(wait_seconds, cli(fn, **kw), before=before)


# ---------------------------------------------------------------- device / app

@tool("device_install", "Install the built debug APK (android/build/outputs/apk/debug) and forward the bridge ports.",
      {"apk": S("APK path (default: the debug build output)")})
def t_install(apk=None):
    return cli(g.cmd_install, apk=apk)


@tool("app_start", "Open the Goat Pro DEBUG lobby and wait for its bridge. After a reinstall wait a few seconds "
      "more before launching a duel: goat_data.zip is still being extracted.")
def t_start():
    return cli(g.cmd_start)


@tool("app_stop", "Force-stop the debug app.")
def t_stop():
    LAST_SEQ[0] = None
    return cli(g.cmd_stop)


# ---------------------------------------------------------------- launching duels

@tool("duel_test", "Start a test duel through the lobby's launchDuel with the debug bridge on. "
      "Then answer rock-paper-scissors (duel_rps) and first/second (duel_go).",
      {"main": S("Main deck codes, e.g. '46986414x3,55144522'"),
       "extra": S("Extra deck codes", default=""),
       "bot_deck": S("Bot deck path inside GoatPro/", default="bot_decks/anzu_strict.ydk"),
       "bot_ai": S("WindBot AI", default="GoatControl"),
       "lp": I("Your starting LP"), "bot_lp": I("Bot starting LP"), "lp_cap": I("Your LP cap"),
       "extra_cdb": S("Extra card database on the device"), "extra_script_dir": S("Extra script dir on the device"),
       "lang": S("Card language", default="en")},
      ["main"])
def t_testduel(main, extra="", bot_deck="bot_decks/anzu_strict.ydk", bot_ai="GoatControl", lp=None, bot_lp=None,
               lp_cap=None, extra_cdb=None, extra_script_dir=None, lang="en"):
    LAST_SEQ[0] = None
    return report(30, launching=True, head=cli(g.cmd_testduel, main=main, extra=extra, bot_deck=bot_deck, bot_name="Debug Bot",
                          bot_ai=bot_ai, lp=lp, bot_lp=bot_lp, lp_cap=lp_cap, no_check=True,
                          extra_cdb=extra_cdb, extra_script_dir=extra_script_dir, lang=lang))


@tool("duel_journey", "Start a Journey duel: the app builds run.cdb, variant scripts and the bot deck from the "
      "launchDuel payload (format: docs/journey/DESIGN.md section 6). Give the payload inline or as a file.",
      {"payload": {"type": "object", "description": "launchDuel payload: mainIds, extraIds, variants "
                   "[{code, base, mods:[[id,v]], lines}], botDeckIds {main,extra}, playerLp, botLp, playerLpCap"},
       "payload_file": S("Path to a JSON payload file instead"),
       "lang": S("Card language", default="en")})
def t_journey(payload=None, payload_file=None, lang="en"):
    if payload is None:
        if not payload_file:
            raise ToolError("give payload or payload_file")
        with open(payload_file, encoding="utf-8") as f:
            payload = json.load(f)
    payload = dict(payload)
    payload.setdefault("playerName", "Debug")
    payload.setdefault("botName", "Debug Bot")
    payload.setdefault("botAi", "GoatControl")
    payload.setdefault("language", lang)
    payload["mode"] = "journey"
    LAST_SEQ[0] = None
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        g.launch_and_wait(payload)
    return report(30, buf.getvalue().rstrip(), launching=True)


# ---------------------------------------------------------------- reading

@tool("duel_status", "Short status plus duel log lines not reported yet and any open choice. Does not wait.")
def t_status():
    return report(0)


@tool("duel_wait", "Wait until you must act (e.g. during the bot's turn or a chain), then report what happened.",
      {"timeout": I("Seconds", 60)})
def t_wait(timeout=60):
    return report(timeout)


@tool("duel_state", "Whole board: LP, turn, phase, every visible card (current/base ATK/DEF, level, position, "
      "available commands, Journey variants), graveyards, chain, attack.",
      {"json": B("Raw JSON instead of text")})
def t_state(json=False):
    return cli(g.cmd_state, json=json)


@tool("duel_ui", "Visible GUI: open window, hint, card selection dialog, selectable cards/zones, effect options and "
      "every element with its GUI name (for duel_press).",
      {"all": B("Include unnamed static texts"), "json": B("Raw JSON")})
def t_ui(all=False, json=False):
    return cli(g.cmd_ui, all=all, json=json)


@tool("duel_log", "Last N duel log lines (draws, moves, summons, activations, chains, damage, LP, Lua errors).",
      {"n": I("Line count", 60)})
def t_log(n=60):
    return cli(g.cmd_log, n=n, follow=False)


@tool("card_info", "Card data and text by code (variant codes show their MODIFY: lines).",
      {"code": I("Card code")}, ["code"])
def t_card(code):
    return cli(g.cmd_card, code=str(code))


@tool("duel_peek", "Hidden information printed from inside the engine: the bot's hand, both decks in order.",
      {"locs": {"type": "array", "items": {"type": "string"}, "description": "e.g. ['hand','deck']; empty = default"}})
def t_peek(locs=None):
    return cli(g.cmd_peek, locs=locs or [])


# ---------------------------------------------------------------- acting

@tool("duel_card_command", "Tap a card and use a command-menu action on it. If the engine then asks for a zone, "
      "picks `zone` or the first free one.",
      {"action": S("Command", ["summon", "mset", "sset", "activate", "spsummon", "repos"]),
       "card": CARD, "zone": I("Zone sequence if asked"), "wait_seconds": WAIT},
      ["action", "card"])
def t_command(action, card, zone=None, wait_seconds=10):
    fn = {"summon": g.cmd_summon, "mset": g.cmd_mset, "sset": g.cmd_sset, "activate": g.cmd_activate,
          "spsummon": g.cmd_spsummon, "repos": g.cmd_repos}[action]
    return act(wait_seconds, fn, card=card, zone=zone)


@tool("duel_attack", "Declare an attack. Omit target for a direct attack or to choose later.",
      {"attacker": CARD, "target": S("Target: name, code or selection index"), "wait_seconds": WAIT}, ["attacker"])
def t_attack(attacker, target=None, wait_seconds=10):
    return act(wait_seconds, g.cmd_attack, attacker=attacker, target=target)


@tool("duel_pick", "Choose cards in the open selection (card dialog or selectable cards on the field/hand).",
      {"cards": {"type": "array", "items": {"type": "string"}, "description": "Names, codes or selection indexes"},
       "ok": B("Press OK afterwards"), "wait_seconds": WAIT}, ["cards"])
def t_pick(cards, ok=False, wait_seconds=10):
    return act(wait_seconds, g.cmd_pick, cards=cards, ok=ok)


@tool("duel_zone", "Choose an offered zone.",
      {"who": S("Side", ["you", "opp"]), "zone": S("Zone", ["mzone", "szone"]), "seq": I("Sequence 0-4"),
       "wait_seconds": WAIT}, ["who", "zone", "seq"])
def t_zone(who, zone, seq, wait_seconds=10):
    return act(wait_seconds, g.cmd_zone, who=who, zone=zone, seq=seq)


@tool("duel_phase", "Move to Battle Phase, Main Phase 2 or End Phase.",
      {"phase": S("Phase", ["bp", "m2", "ep"]), "wait_seconds": WAIT}, ["phase"])
def t_phase(phase, wait_seconds=10):
    return act(wait_seconds, g.cmd_phase, phase=phase)


@tool("duel_answer", "Answer a yes/no prompt (e.g. chain a card, use an effect, attack directly).",
      {"answer": S("Answer", ["yes", "no"]), "wait_seconds": WAIT}, ["answer"])
def t_answer(answer, wait_seconds=10):
    return act(wait_seconds, g.cmd_yes if answer == "yes" else g.cmd_no)


@tool("duel_option", "Choose an effect option / trigger to resolve first, by index or by text.",
      {"choice": S("Index or text substring"), "wait_seconds": WAIT}, ["choice"])
def t_option(choice, wait_seconds=10):
    return act(wait_seconds, g.cmd_option, choice=str(choice))


@tool("duel_press", "Press a visible element by GUI name (CMD_SUMMON, BUTTON_CARD_SEL_OK...) or by its text.",
      {"name": S("GUI name or text"), "wait_seconds": WAIT}, ["name"])
def t_press(name, wait_seconds=10):
    return act(wait_seconds, g.cmd_press, name=name)


@tool("duel_click", "Tap a card (opens its command menu or selects it).",
      {"card": CARD, "who": WHO, "wait_seconds": I("Seconds to wait afterwards", 0)}, ["card"])
def t_click(card, who="you", wait_seconds=0):
    return act(wait_seconds, g.cmd_click, card=card, who=who)


@tool("duel_pile", "Tap a pile (opens the list of cards in it).",
      {"pile": S("Pile", ["deck", "grave", "banished", "extra"]), "who": WHO}, ["pile"])
def t_pile(pile, who="you"):
    return act(0, g.cmd_pile, pile=pile, who=who) + "\n" + prompt_text(g.ui())


@tool("duel_tap", "Touch at window coordinates (fallback when nothing else fits).",
      {"x": I("x"), "y": I("y"), "native": B("Inject inside the client instead of adb input"), "wait_seconds": I("Wait", 0)},
      ["x", "y"])
def t_tap(x, y, native=False, wait_seconds=0):
    return act(wait_seconds, g.cmd_tap, x=x, y=y, native=native)


@tool("duel_rps", "Rock-paper-scissors at the start of a duel.",
      {"hand": S("Hand", ["rock", "paper", "scissors"]), "wait_seconds": WAIT}, ["hand"])
def t_rps(hand, wait_seconds=10):
    return act(wait_seconds, g.cmd_rps, hand=hand)


@tool("duel_go", "Choose to go first or second (after winning rock-paper-scissors).",
      {"order": S("Order", ["first", "second"]), "wait_seconds": WAIT}, ["order"])
def t_go(order, wait_seconds=10):
    return act(wait_seconds, g.cmd_go, order=order)


@tool("duel_respond", "Send a raw integer response to the engine (when stuck).",
      {"value": I("Response"), "wait_seconds": WAIT}, ["value"])
def t_respond(value, wait_seconds=10):
    return act(wait_seconds, g.cmd_respond, value=value)


# ---------------------------------------------------------------- cheats (Lua in the engine)

CHEAT_NOTE = (" Runs now in your Main Phase; otherwise at the engine's next adjust (after your next action). "
              "Cards added during your Main Phase need one refresh action (set/summon/phase) before they can be used.")


@tool("duel_lua", "Run Lua in the duel engine. Helpers in engine/debug/goat_debug.lua (GoatDebug.place/hand/"
      "summon/setatk/card/dump...); ME is you, OPP the bot. Debug.Message output shows in the returned log."
      + CHEAT_NOTE, {"code": S("Lua code"), "wait_seconds": I("Wait", 2)}, ["code"])
def t_lua(code, wait_seconds=2):
    head = json.dumps(g.duel("lua " + " ".join(code.splitlines())))
    time.sleep(1.0)
    return report(wait_seconds, head)


@tool("duel_give", "Create a card for you or the bot." + CHEAT_NOTE,
      {"code": I("Card code (variant codes work)"),
       "to": S("Where", ["hand", "grave", "banished", "deck", "field", "summon", "set", "faceup"], "hand"),
       "opp": B("Give it to the bot"), "n": I("Copies", 1), "wait_seconds": I("Wait", 2)}, ["code"])
def t_give(code, to="hand", opp=False, n=1, wait_seconds=2):
    head = cli(g.cmd_give, code=code, to=to, opp=opp, n=n)
    time.sleep(1.0)
    return report(wait_seconds, head)


@tool("duel_set_lp", "Set a player's LP." + CHEAT_NOTE,
      {"who": S("Player", ["you", "opp"]), "value": I("LP")}, ["who", "value"])
def t_lp(who, value):
    head = cli(g.cmd_lp, who=who, value=value)
    time.sleep(1.0)
    return report(2, head)


@tool("duel_end", "End the duel now with a result." + CHEAT_NOTE,
      {"result": S("Result", ["win", "lose"])}, ["result"])
def t_end(result):
    return act(5, g.cmd_win if result == "win" else g.cmd_lose)


# ---------------------------------------------------------------- lobby (React WebView)

@tool("lobby_view", "Clickable lobby elements (text, tap point) and optionally the page text.",
      {"text": B("Include page text")})
def t_lobby(text=False):
    return cli(g.cmd_lobby, text=text)


@tool("lobby_click", "Click a lobby element by its text.", {"text": S("Text (exact match preferred)")}, ["text"])
def t_lclick(text):
    return cli(g.cmd_lclick, text=text)


@tool("lobby_js", "Evaluate a JavaScript expression in the lobby page; returns its JSON value.",
      {"code": S("JavaScript expression")}, ["code"])
def t_js(code):
    return json.dumps(g.js(code), ensure_ascii=False, indent=1)


# ---------------------------------------------------------------- fallbacks

@tool("screenshot", "Screenshot of the device screen (use when the text tools are not enough).",
      {"save_to": S("Also save the PNG to this path")})
def t_shot(save_to=None):
    png = subprocess.run([g.ADB, "-s", g.SERIAL, "exec-out", "screencap", "-p"], capture_output=True).stdout
    if not png.startswith(b"\x89PNG"):
        raise ToolError("screencap failed: " + png[:200].decode("utf-8", "replace"))
    out = [{"type": "image", "data": base64.b64encode(png).decode("ascii"), "mimeType": "image/png"}]
    if save_to:
        with open(save_to, "wb") as f:
            f.write(png)
        out.append({"type": "text", "text": f"saved {save_to}"})
    return out


@tool("logcat", "Recent game logcat lines (GoatDebug, GoatLobby, Edopro, WindBot).",
      {"lines": I("Line count", 80)})
def t_logcat(lines=80):
    r = subprocess.run([g.ADB, "-s", g.SERIAL, "logcat", "-d", "-t", str(lines), "-s",
                        "GoatDebug:*", "GoatLobby:*", "Edopro:*", "WindBot:*", "GoatWindBot:*"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    return (r.stdout + r.stderr).strip() or "(no lines)"


@tool("bridge_raw", "Send a raw command line to a bridge (duel: ping/state/ui/log/card/tap/button/lua/respond...; "
      "lobby: ping/js/launch).",
      {"cmd": S("Command line"), "target": S("Bridge", ["duel", "lobby"], "duel")}, ["cmd"])
def t_raw(cmd, target="duel"):
    r = g.send(g.DUEL_PORT if target == "duel" else g.LOBBY_PORT, cmd)
    return json.dumps(r, ensure_ascii=False, indent=1)


# ---------------------------------------------------------------- JSON-RPC over stdio

def call_tool(name, args):
    t = TOOLS.get(name)
    if not t:
        return {"content": [{"type": "text", "text": f"unknown tool {name}"}], "isError": True}
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf):
            res = t["fn"](**(args or {}))
    except (SystemExit, ToolError) as e:
        msg = (buf.getvalue() + "\n" + str(e)).strip()
        return {"content": [{"type": "text", "text": msg}], "isError": True}
    except TypeError as e:
        return {"content": [{"type": "text", "text": f"bad arguments: {e}"}], "isError": True}
    except Exception:
        return {"content": [{"type": "text", "text": traceback.format_exc()}], "isError": True}
    if isinstance(res, list):
        return {"content": res}
    text = (buf.getvalue() + (res or "")).strip() or "ok"
    return {"content": [{"type": "text", "text": text}]}


def handle(req):
    method, params = req.get("method"), req.get("params") or {}
    if method == "initialize":
        return {"protocolVersion": params.get("protocolVersion", "2025-06-18"),
                "capabilities": {"tools": {}}, "serverInfo": SERVER,
                "instructions": "Drives the Goat Pro debug APK on an Android device/emulator over adb. "
                                "Typical flow: app_start, duel_test or duel_journey, duel_rps, duel_go, then "
                                "act with duel_card_command / duel_attack / duel_phase and read with "
                                "duel_state. Action tools return new log lines and the next open choice."}
    if method == "tools/list":
        return {"tools": [t["spec"] for t in TOOLS.values()]}
    if method == "tools/call":
        return call_tool(params.get("name"), params.get("arguments"))
    if method == "ping":
        return {}
    raise LookupError(method)


def write(msg):
    _OUT.write(json.dumps(msg, ensure_ascii=False).encode("utf-8") + b"\n")
    _OUT.flush()


def main():
    for raw in sys.stdin.buffer:
        raw = raw.strip()
        if not raw:
            continue
        try:
            req = json.loads(raw)
        except ValueError:
            write({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "parse error"}})
            continue
        if "id" not in req:  # notification
            continue
        try:
            write({"jsonrpc": "2.0", "id": req["id"], "result": handle(req)})
        except LookupError as e:
            write({"jsonrpc": "2.0", "id": req["id"], "error": {"code": -32601, "message": f"method not found: {e}"}})
        except Exception as e:
            write({"jsonrpc": "2.0", "id": req["id"], "error": {"code": -32603, "message": str(e)}})


if __name__ == "__main__":
    main()
