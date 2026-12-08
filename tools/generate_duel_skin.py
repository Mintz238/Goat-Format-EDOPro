import math
import os
import random
from PIL import Image, ImageDraw, ImageFont, ImageEnhance

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
RT_TEX = os.path.join(ROOT, "engine", "runtime", "textures")
SKIN_DIR = os.path.join(ROOT, "assets", "skin", "GoatPharaoh")
SKIN_TEX = os.path.join(SKIN_DIR, "textures")
os.makedirs(SKIN_TEX, exist_ok=True)

def load_font(size, bold=False):
    for p in (
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\georgiab.ttf" if bold else r"C:\Windows\Fonts\georgia.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
    ):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()

def vgrad_box(w, h, top_rgba, bot_rgba, border_outer=None, border_inner=None, border_w=2):
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()
    for y in range(h):
        t = y / max(1, h - 1)
        r = int(top_rgba[0] * (1 - t) + bot_rgba[0] * t)
        g = int(top_rgba[1] * (1 - t) + bot_rgba[1] * t)
        b = int(top_rgba[2] * (1 - t) + bot_rgba[2] * t)
        a = int(top_rgba[3] * (1 - t) + bot_rgba[3] * t)
        for x in range(w):
            px[x, y] = (r, g, b, a)
    d = ImageDraw.Draw(im)
    if border_outer:
        d.rectangle([0, 0, w - 1, h - 1], outline=border_outer, width=border_w)
    if border_inner and w > 6 and h > 6:
        d.rectangle([border_w, border_w, w - 1 - border_w, h - 1 - border_w], outline=border_inner, width=1)
    return im

def make_9slice_assets():
    gold_hi = (242, 202, 102, 255)
    gold_mid = (182, 138, 52, 255)
    gold_dark = (104, 74, 24, 255)

    # Buttons (SrcBorder=3)
    vgrad_box(64, 32, (46, 36, 24, 245), (22, 17, 12, 245), gold_mid, (255, 224, 138, 110), 2).save(os.path.join(SKIN_DIR, "button.png"))
    vgrad_box(64, 32, (168, 122, 36, 255), (105, 72, 18, 255), gold_hi, (255, 242, 185, 160), 2).save(os.path.join(SKIN_DIR, "ButtonPressed.png"))
    vgrad_box(64, 32, (28, 24, 20, 195), (18, 15, 12, 195), (82, 68, 46, 200), None, 1).save(os.path.join(SKIN_DIR, "ButtonDisabled.png"))

    # Windows & Sunken Panes
    win = vgrad_box(128, 128, (26, 21, 16, 236), (13, 10, 8, 244), gold_mid, (244, 207, 106, 85), 2)
    wd = ImageDraw.Draw(win)
    # Top titlebar gold header band
    wd.rectangle([2, 2, 125, 24], fill=(64, 46, 20, 230))
    wd.line([(2, 24), (125, 24)], fill=gold_mid, width=1)
    win.save(os.path.join(SKIN_DIR, "windowbg.png"))

    vgrad_box(64, 64, (14, 11, 9, 238), (9, 7, 6, 242), gold_dark, (182, 138, 52, 65), 2).save(os.path.join(SKIN_DIR, "sunkenpane.png"))

    # Tabs
    vgrad_box(64, 64, (22, 18, 14, 235), (14, 11, 9, 242), gold_mid, (242, 202, 102, 70), 2).save(os.path.join(SKIN_DIR, "TabControl.png"))
    vgrad_box(64, 28, (34, 27, 19, 235), (20, 16, 12, 240), gold_dark, (165, 125, 45, 70), 1).save(os.path.join(SKIN_DIR, "TabButton.png"))
    vgrad_box(64, 28, (152, 110, 32, 255), (88, 62, 16, 255), gold_hi, (255, 235, 165, 140), 2).save(os.path.join(SKIN_DIR, "TabButtonPressed.png"))

    # Menu
    vgrad_box(64, 28, (28, 22, 16, 245), (16, 12, 9, 245), gold_mid, None, 1).save(os.path.join(SKIN_DIR, "MenuBar.png"))
    vgrad_box(64, 64, (22, 17, 13, 245), (12, 9, 7, 250), gold_mid, None, 2).save(os.path.join(SKIN_DIR, "MenuPane.png"))
    vgrad_box(64, 28, (145, 105, 32, 245), (92, 64, 18, 245), gold_hi, None, 1).save(os.path.join(SKIN_DIR, "MenuPressed.png"))

    # Checkboxes & Gauge
    vgrad_box(24, 24, (20, 16, 12, 255), (10, 8, 6, 255), gold_mid, None, 2).save(os.path.join(SKIN_DIR, "CheckBox.png"))
    vgrad_box(24, 24, (22, 20, 18, 160), (14, 12, 10, 160), (88, 72, 48, 180), None, 1).save(os.path.join(SKIN_DIR, "CheckBoxDisabled.png"))
    vgrad_box(64, 64, (16, 13, 10, 240), (10, 8, 6, 245), gold_dark, None, 2).save(os.path.join(SKIN_DIR, "gauge1.png"))
    vgrad_box(64, 64, (242, 198, 84, 255), (176, 126, 30, 255), gold_hi, None, 1).save(os.path.join(SKIN_DIR, "gauge2.png"))

def draw_millennium_eye(draw, cx, cy, r, color, width=3):
    pts = [(cx, cy - r), (cx - int(r * 0.92), cy + int(r * 0.72)), (cx + int(r * 0.92), cy + int(r * 0.72))]
    draw.polygon(pts, outline=color, width=width)
    draw.arc([cx - int(r * 0.45), cy - int(r * 0.18), cx + int(r * 0.45), cy + int(r * 0.42)], 190, 350, fill=color, width=width)
    draw.arc([cx - int(r * 0.45), cy - int(r * 0.02), cx + int(r * 0.45), cy + int(r * 0.58)], 10, 170, fill=color, width=width)
    draw.ellipse([cx - int(r * 0.12), cy + int(r * 0.10), cx + int(r * 0.12), cy + int(r * 0.34)], outline=color, width=width)

def make_arena_backgrounds():
    W, H = 1280, 720
    im = Image.new("RGB", (W, H), (14, 11, 9))
    px = im.load()
    rng = random.Random(42)
    for y in range(H):
        vy = abs(y - H * 0.48) / (H * 0.52)
        for x in range(W):
            vx = abs(x - W * 0.5) / (W * 0.5)
            d = min(1.0, math.hypot(vx * 0.85, vy * 0.85))
            n = rng.randint(-5, 5)
            r = int(max(0, min(255, 16 + 34 * (1 - d) + n)))
            g = int(max(0, min(255, 12 + 24 * (1 - d) + n)))
            b = int(max(0, min(255, 10 + 12 * (1 - d) + n)))
            px[x, y] = (r, g, b)
    draw = ImageDraw.Draw(im, "RGBA")
    cx, cy = W // 2, H // 2 - 20
    for rad, al in [(210, 75), (175, 115), (140, 60)]:
        draw.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], outline=(224, 178, 76, al), width=2)
    draw_millennium_eye(draw, cx, cy - 8, 125, (244, 207, 106, 210), width=4)

    f_title = load_font(34, bold=True)
    f_sub = load_font(16, bold=False)
    draw.text((W // 2, cy + 160), "CLASSIC GOAT PRO", font=f_title, fill=(244, 207, 106, 245), anchor="mm")
    draw.text((W // 2, cy + 196), "DUEL MONSTERS  •  2005 FORMAT", font=f_sub, fill=(195, 178, 142, 210), anchor="mm")

    draw.rectangle([16, 16, W - 16, H - 16], outline=(145, 106, 38, 180), width=2)
    for name in ("bg.png", "bg_menu.png", "bg_deck.png"):
        im.save(os.path.join(SKIN_TEX, name), "PNG")
        im.save(os.path.join(RT_TEX, name), "PNG")

def make_field_and_rps_textures():
    # Refine translucent field overlays so our Power of Chaos mat shows cleanly
    for fname in ("field.png", "field2.png", "field3.png", "field4.png",
                  "field-transparent.png", "field-transparent2.png", "field-transparent3.png", "field-transparent4.png"):
        src_trans = os.path.join(RT_TEX, fname if "transparent" in fname else fname.replace("field", "field-transparent"))
        if not os.path.exists(src_trans):
            src_trans = os.path.join(RT_TEX, "field-transparent2.png")
        with Image.open(src_trans).convert("RGBA") as src:
            out = Image.new("RGBA", src.size, (0, 0, 0, 0))
            spx = src.load()
            opx = out.load()
            w, h = src.size
            for y in range(h):
                for x in range(w):
                    r, g, b, a = spx[x, y]
                    if a < 10:
                        continue
                    # Rebalance heavy black fills to sleek translucent obsidian + warm gold rims
                    lum = (r + g + b) / 3.0
                    if lum < 45:
                        opx[x, y] = (14, 11, 9, min(115, int(a * 0.52)))
                    else:
                        # Bright zone borders tinted toward warm antique gold / sapphire
                        nr = min(255, int(r * 1.15 + 32))
                        ng = min(255, int(g * 1.05 + 20))
                        nb = min(255, int(b * 0.85 + 6))
                        opx[x, y] = (nr, ng, nb, min(230, int(a * 0.9)))
            out.save(os.path.join(SKIN_TEX, fname), "PNG")

    # LP Frame (200x20 RGBA)
    lpf = vgrad_box(200, 20, (36, 28, 16, 240), (16, 12, 8, 245), (235, 192, 86, 255), (120, 88, 28, 200), 2)
    lpf.save(os.path.join(SKIN_TEX, "lpf.png"), "PNG")

    # RPS cards f1/f2/f3 (89x128 RGB) with vector emblems (never missing-glyph boxes)
    labels = [("f1.jpg", "KÉO / SCISSORS", "scissors", (82, 165, 240)),
              ("f2.jpg", "BÚA / ROCK", "rock", (235, 125, 65)),
              ("f3.jpg", "BAO / PAPER", "paper", (110, 215, 130))]
    f_lbl = load_font(9, bold=True)
    for fn, title, kind, acc in labels:
        card = vgrad_box(89, 128, (30, 24, 18, 255), (14, 11, 9, 255), (218, 174, 78, 255), acc + (170,), 3).convert("RGB")
        d = ImageDraw.Draw(card)
        d.ellipse([16, 26, 73, 83], fill=(22, 18, 14), outline=acc, width=2)
        cx, cy = 44, 54
        if kind == "scissors":
            # Crossed blades + circular handles
            d.line([(cx - 11, cy - 13), (cx + 10, cy + 9)], fill=(220, 236, 255), width=4)
            d.line([(cx + 11, cy - 13), (cx - 10, cy + 9)], fill=(180, 214, 248), width=4)
            d.ellipse([cx - 15, cy + 6, cx - 5, cy + 16], fill=(22, 18, 14), outline=(244, 207, 106), width=3)
            d.ellipse([cx + 5, cy + 6, cx + 15, cy + 16], fill=(22, 18, 14), outline=(244, 207, 106), width=3)
            d.ellipse([cx - 2, cy - 3, cx + 2, cy + 1], fill=(244, 207, 106))
        elif kind == "rock":
            # Faceted boulder / fist stone emblem
            poly = [(cx - 14, cy + 4), (cx - 11, cy - 10), (cx, cy - 15), (cx + 13, cy - 9), (cx + 15, cy + 5), (cx + 6, cy + 14), (cx - 8, cy + 14)]
            d.polygon(poly, fill=(195, 120, 72), outline=(252, 224, 170), width=2)
            d.line([(cx - 6, cy - 12), (cx - 1, cy), (cx + 10, cy - 5)], fill=(252, 224, 170), width=2)
            d.line([(cx - 1, cy), (cx - 4, cy + 12)], fill=(115, 62, 30), width=2)
        else:
            # Classic golden parchment scroll / fanned paper
            d.rounded_rectangle([cx - 12, cy - 14, cx + 12, cy + 14], radius=3, fill=(238, 226, 192), outline=(140, 235, 155), width=2)
            d.line([(cx - 7, cy - 7), (cx + 7, cy - 7)], fill=(86, 68, 36), width=2)
            d.line([(cx - 7, cy), (cx + 7, cy)], fill=(86, 68, 36), width=2)
            d.line([(cx - 7, cy + 7), (cx + 5, cy + 7)], fill=(86, 68, 36), width=2)
        d.text((44, 108), title, font=f_lbl, fill=(244, 207, 106), anchor="mm")
        card.save(os.path.join(SKIN_TEX, fn), "JPEG", quality=92)
        card.save(os.path.join(RT_TEX, fn), "JPEG", quality=92)

def make_duel_icons():
    icons_dir = os.path.join(SKIN_TEX, "icons")
    os.makedirs(icons_dir, exist_ok=True)
    f_let = load_font(18, bold=True)

    attrs = [
        ("attr_earth.png", (152, 98, 44), (242, 196, 128), "E"),
        ("attr_water.png", (28, 124, 204), (170, 236, 255), "W"),
        ("attr_fire.png", (196, 52, 34), (255, 208, 130), "F"),
        ("attr_wind.png", (38, 152, 92), (186, 255, 206), "A"),
        ("attr_light.png", (212, 168, 44), (255, 250, 210), "L"),
        ("attr_dark.png", (118, 46, 158), (234, 186, 255), "D"),
        ("attr_divine.png", (232, 178, 38), (255, 255, 230), "★"),
        ("type_spell.png", (22, 148, 126), (178, 255, 238), "M"),
        ("type_trap.png", (176, 44, 118), (255, 196, 232), "T"),
    ]
    for fn, fill_rgb, border_rgb, ch in attrs:
        im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.ellipse([2, 2, 29, 29], fill=fill_rgb + (255,), outline=border_rgb + (255,), width=2)
        d.text((16, 16), ch, font=f_let, fill=(255, 252, 240, 255), anchor="mm")
        im.save(os.path.join(icons_dir, fn), "PNG")

    # Golden 5-pointed star icon (32x32)
    star = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    sd = ImageDraw.Draw(star)
    sd.ellipse([2, 2, 29, 29], fill=(168, 46, 20, 255), outline=(248, 206, 94, 255), width=2)
    pts = []
    for k in range(10):
        ang = -math.pi / 2 + k * math.pi / 5
        rad = 11.0 if k % 2 == 0 else 4.6
        pts.append((15.5 + rad * math.cos(ang), 16.0 + rad * math.sin(ang)))
    sd.polygon(pts, fill=(255, 224, 86, 255), outline=(255, 248, 195, 255))
    star.save(os.path.join(icons_dir, "star.png"), "PNG")

def write_skin_xml():
    xml = """<?xml version="1.0"?>
<Skin>
    <Properties>
        <Name data="GoatPharaoh" />
        <Author data="GoatPro" />
        <Version data="1.0" />
        <Desc data="Egyptian Obsidian &amp; Gold skin for Classic Goat Pro" />
        <Fallback skin="EGST_WINDOWS_CLASSIC" />
    </Properties>

    <Global guialpha="235">
        <EGDC_3D_DARK_SHADOW a="255" r="24" g="18" b="12" />
        <EGDC_3D_SHADOW a="255" r="142" g="106" b="42" />
        <EGDC_3D_FACE a="255" r="28" g="22" b="16" />
        <EGDC_3D_HIGH_LIGHT a="255" r="244" g="207" b="106" />
        <EGDC_3D_LIGHT a="255" r="184" g="142" b="58" />
        <EGDC_ACTIVE_BORDER a="255" r="214" g="173" b="84" />
        <EGDC_ACTIVE_CAPTION a="255" r="248" g="218" b="126" />
        <EGDC_APP_WORKSPACE a="255" r="12" g="10" b="8" />
        <EGDC_BUTTON_TEXT a="255" r="247" g="238" b="216" />
        <EGDC_GRAY_TEXT a="255" r="158" g="145" b="120" />
        <EGDC_HIGH_LIGHT a="255" r="168" g="122" b="36" />
        <EGDC_HIGH_LIGHT_TEXT a="255" r="255" g="245" b="215" />
        <EGDC_INACTIVE_BORDER a="255" r="102" g="74" b="28" />
        <EGDC_INACTIVE_CAPTION a="255" r="205" g="188" b="150" />
        <EGDC_TOOLTIP a="255" r="248" g="238" b="212" />
        <EGDC_TOOLTIP_BACKGROUND a="235" r="18" g="14" b="10" />
        <EGDC_SCROLLBAR a="255" r="46" g="35" b="20" />
        <EGDC_WINDOW a="255" r="22" g="17" b="13" />
        <EGDC_WINDOW_SYMBOL a="255" r="244" g="207" b="106" />
        <EGDC_ICON a="255" r="244" g="207" b="106" />
        <EGDC_ICON_HIGH_LIGHT a="255" r="255" g="238" b="168" />
        <Caption tbardistancex="4" tbardistancey="6" />
        <WindowButton width="22" />
        <CheckBoxColor a="255" r="244" g="207" b="106" />
    </Global>

    <Custom>
        <CARDINFO_TYPES_COLOR a="255" r="110" g="215" b="255" />
        <CARDINFO_STATS_COLOR a="255" r="255" g="222" b="108" />
        <CARDINFO_ARCHETYPE_TEXT_COLOR a="255" r="255" g="156" b="92" />
        <CARDINFO_PASSCODE_SCOPE_TEXT_COLOR a="255" r="218" g="194" b="130" />
        <CARDINFO_IMAGE_BACKGROUND a="240" r="18" g="14" b="10" />

        <LPBAR_1_BOTTOM_LEFT a="255" r="22" g="68" b="128" />
        <LPBAR_1_BOTTOM_RIGHT a="255" r="38" g="128" b="212" />
        <LPBAR_1_TOP_LEFT a="255" r="32" g="96" b="178" />
        <LPBAR_1_TOP_RIGHT a="255" r="64" g="168" b="248" />

        <LPBAR_2_BOTTOM_LEFT a="255" r="136" g="24" b="30" />
        <LPBAR_2_BOTTOM_RIGHT a="255" r="204" g="48" b="48" />
        <LPBAR_2_TOP_LEFT a="255" r="168" g="34" b="38" />
        <LPBAR_2_TOP_RIGHT a="255" r="236" g="78" b="68" />

        <DUELFIELD_LP_1 a="255" r="255" g="232" b="128" />
        <DUELFIELD_LP_2 a="255" r="255" g="232" b="128" />
        <DUELFIELD_TURN_COUNT a="210" r="244" g="207" b="106" />
        <DUELFIELD_TURNPLAYER_COLOR a="160" r="24" g="18" b="12" />
        <DUELFIELD_TURNPLAYER_OUTLINE_COLOR a="255" r="244" g="207" b="106" />

        <DUELFIELD_HOVERED a="95" r="244" g="207" b="106" />
        <DUELFIELD_SELECTABLE_CARD_OUTLINE a="255" r="255" g="218" b="84" />
        <DUELFIELD_SELECTABLE_FIELD_OUTLINE a="255" r="244" g="207" b="106" />
        <DUELFIELD_HIGHLIGHTING_CARD_OUTLINE a="255" r="88" g="222" b="255" />
        <DUELFIELD_DISABLED_FIELD_COLOR a="180" r="120" g="96" b="68" />

        <DUELFIELD_TOOLTIP_TEXT_COLOR a="255" r="248" g="238" b="212" />
        <DUELFIELD_TOOLTIP_TEXT_BACKGROUND_COLOR a="235" r="18" g="14" b="10" />

        <DUELFIELD_CARD_SELF_WINDOW_BACKGROUND a="235" r="30" g="76" b="136" />
        <DUELFIELD_CARD_OPPONENT_WINDOW_BACKGROUND a="235" r="128" g="28" b="36" />
        <DUELFIELD_CARD_SELECTED_WINDOW_BACKGROUND a="242" r="194" g="142" b="34" />
        <DUELFIELD_CARD_SELECT_WINDOW_OVERLAY_TEXT a="255" r="255" g="226" b="120" />
        <DUELFIELD_CARD_SELECT_WINDOW_SET_TEXT a="255" r="120" g="220" b="255" />
        <DUELFIELD_ANNOUNCE_TEXT_BACKGROUND_COLOR a="235" r="20" g="16" b="12" />
        <DUELFIELD_ANNOUNCE_TEXT_COLOR a="255" r="248" g="238" b="212" />
    </Custom>

    <Button texture="button.png">
        <SrcBorder tlx="3" tly="3" brx="3" bry="3" />
        <DstBorder tlx="3" tly="3" brx="3" bry="3" />
        <Pressed texture="ButtonPressed.png">
            <SrcBorder tlx="3" tly="3" brx="3" bry="3" />
            <DstBorder tlx="3" tly="3" brx="3" bry="3" />
            <Color r="255" g="255" b="255" a="255" />
        </Pressed>
        <ButtonDisabled texture="ButtonDisabled.png">
            <SrcBorder tlx="3" tly="3" brx="3" bry="3" />
            <DstBorder tlx="3" tly="3" brx="3" bry="3" />
            <Color r="255" g="255" b="255" a="255" />
        </ButtonDisabled>
    </Button>

    <MenuBar texture="MenuBar.png">
        <SrcBorder tlx="3" tly="3" brx="3" bry="3" />
        <DstBorder tlx="3" tly="3" brx="3" bry="3" />
        <MenuPane texture="MenuPane.png">
            <SrcBorder tlx="3" tly="3" brx="3" bry="3" />
            <DstBorder tlx="3" tly="3" brx="3" bry="3" />
            <Color r="255" g="255" b="255" a="255" />
        </MenuPane>
        <MenuPressed texture="MenuPressed.png">
            <SrcBorder tlx="3" tly="3" brx="3" bry="3" />
            <DstBorder tlx="3" tly="3" brx="3" bry="3" />
            <Color r="255" g="255" b="255" a="255" />
        </MenuPressed>
    </MenuBar>

    <CheckBox texture="CheckBox.png">
        <SrcBorder tlx="2" tly="2" brx="2" bry="2" />
        <DstBorder tlx="2" tly="2" brx="2" bry="2" />
        <CheckBoxDisabled texture="CheckBoxDisabled.png">
            <SrcBorder tlx="2" tly="2" brx="2" bry="2" />
            <DstBorder tlx="2" tly="2" brx="2" bry="2" />
        </CheckBoxDisabled>
    </CheckBox>

    <ComboBox texture="sunkenpane.png">
        <SrcBorder tlx="3" tly="3" brx="3" bry="3" />
        <DstBorder tlx="3" tly="3" brx="3" bry="3" />
        <ComboBoxDisabled texture="ButtonDisabled.png">
            <SrcBorder tlx="3" tly="3" brx="3" bry="3" />
            <DstBorder tlx="3" tly="3" brx="3" bry="3" />
        </ComboBoxDisabled>
    </ComboBox>

    <SunkenPane texture="sunkenpane.png">
        <SrcBorder tlx="6" tly="6" brx="6" bry="6" />
        <DstBorder tlx="6" tly="6" brx="6" bry="6" />
        <Color a="235" r="255" g="255" b="255" />
    </SunkenPane>

    <TabControl texture="TabControl.png">
        <SrcBorder tlx="6" tly="6" brx="6" bry="6" />
        <DstBorder tlx="6" tly="6" brx="6" bry="6" />
        <TabButton texture="TabButton.png">
            <SrcBorder tlx="3" tly="3" brx="3" bry="3" />
            <DstBorder tlx="3" tly="3" brx="3" bry="3" />
        </TabButton>
        <TabButtonPressed texture="TabButtonPressed.png">
            <SrcBorder tlx="3" tly="3" brx="3" bry="3" />
            <DstBorder tlx="3" tly="3" brx="3" bry="3" />
        </TabButtonPressed>
    </TabControl>

    <Window texture="windowbg.png">
        <Color a="245" r="255" g="255" b="255" />
        <SrcBorder tlx="8" tly="26" brx="8" bry="8" />
        <DstBorder tlx="8" tly="26" brx="8" bry="8" />
    </Window>

    <ProgressBar texture="gauge1.png">
        <SrcBorder tlx="8" tly="8" brx="8" bry="8" />
        <DstBorder tlx="8" tly="8" brx="8" bry="8" />
        <Color a="255" r="255" g="255" b="255" />
        <Filled texture="gauge2.png">
            <SrcBorder tlx="8" tly="8" brx="8" bry="8" />
            <DstBorder tlx="8" tly="8" brx="8" bry="8" />
            <Color a="255" r="255" g="255" b="255" />
        </Filled>
    </ProgressBar>
</Skin>
"""
    with open(os.path.join(SKIN_DIR, "skin.xml"), "w", encoding="utf-8") as f:
        f.write(xml)

def main():
    make_9slice_assets()
    make_arena_backgrounds()
    make_field_and_rps_textures()
    make_duel_icons()
    write_skin_xml()
    print("Generated GoatPharaoh skin and custom arena textures in:", SKIN_DIR)

if __name__ == "__main__":
    main()
