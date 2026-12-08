import math
import os
import struct
import wave
import random

ROOT = r"c:\Users\Mintz\Downloads\New folder (5)\goat-pro"
AUDIO_DIR = os.path.join(ROOT, "assets", "audio")
BGM_DIR = os.path.join(AUDIO_DIR, "bgm")
os.makedirs(BGM_DIR, exist_ok=True)

SR = 44100

def write_wav(filename, samples):
    path = os.path.join(AUDIO_DIR, filename)
    with wave.open(path, "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s))
            frames.extend(struct.pack("<h", int(v * 32767)))
        w.writeframes(bytes(frames))

def tone(freq, dur, vol=0.4, wave_type="sine", decay=6.0):
    n = int(SR * dur)
    out = []
    for i in range(n):
        t = i / SR
        env = math.exp(-decay * t / max(dur, 0.01)) * min(1.0, i / 120.0)
        if wave_type == "sine":
            val = math.sin(2 * math.pi * freq * t)
        elif wave_type == "tri":
            val = 2.0 * abs(2.0 * ((t * freq) % 1.0) - 1.0) - 1.0
        elif wave_type == "square":
            val = 0.6 if math.sin(2 * math.pi * freq * t) >= 0 else -0.6
        else:
            val = math.sin(2 * math.pi * freq * t)
        out.append(val * env * vol)
    return out

def concat(*chunks):
    out = []
    for c in chunks:
        out.extend(c)
    return out

def mix(a, b):
    n = max(len(a), len(b))
    out = [0.0] * n
    for i in range(len(a)):
        out[i] += a[i]
    for i in range(len(b)):
        out[i] += b[i]
    return out

def main():
    # click.wav - crisp stone/stone-button click
    write_wav("click.wav", tone(880, 0.055, 0.35, "tri", 8.0))
    # hover.wav - subtle soft tick
    write_wav("hover.wav", tone(620, 0.03, 0.16, "sine", 10.0))
    # card_flip.wav - crisp paper snap + airy whoosh
    rng = random.Random(42)
    flip = []
    for i in range(int(SR * 0.14)):
        t = i / SR
        noise = (rng.random() * 2 - 1) * math.exp(-28 * t) * 0.35
        snap = math.sin(2 * math.pi * (380 + 900 * t) * t) * math.exp(-32 * t) * 0.3
        flip.append(noise + snap)
    write_wav("card_flip.wav", flip)

    # pack_rip.wav - foil tear noise + rising shimmer
    rip = []
    for i in range(int(SR * 0.48)):
        t = i / SR
        env = math.sin(math.pi * min(1.0, t / 0.45)) * math.exp(-1.5 * t)
        noise = (rng.random() * 2 - 1) * 0.32 * env
        shimmer = math.sin(2 * math.pi * (420 + 1100 * t) * t) * 0.22 * env
        rip.append(noise + shimmer)
    write_wav("pack_rip.wav", rip)

    # rare_chime.wav - golden chime chord
    c1 = tone(783.99, 0.45, 0.25, "sine", 3.5)
    c2 = tone(987.77, 0.45, 0.22, "sine", 3.5)
    c3 = tone(1174.66, 0.50, 0.25, "tri", 3.2)
    write_wav("rare_chime.wav", mix(c1, mix([0.0]*1800 + c2, [0.0]*3600 + c3)))

    # chase_fanfare.wav - triumphant alt-art / millennium rare arpeggio
    notes = [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98]
    fan = []
    for idx, f in enumerate(notes):
        dur = 0.12 if idx < len(notes) - 1 else 0.65
        fan.extend(tone(f, dur, 0.30, "tri", 2.5 if idx == len(notes) - 1 else 4.5))
    write_wav("chase_fanfare.wav", fan)

    # duel_start.wav - dramatic Egyptian horn/gong chord
    d1 = tone(146.83, 0.85, 0.45, "tri", 2.2)
    d2 = tone(220.00, 0.85, 0.30, "sine", 2.4)
    d3 = tone(293.66, 0.85, 0.25, "square", 3.5)
    write_wav("duel_start.wav", mix(d1, mix(d2, d3)))

    # victory.wav - uplifting heroic fanfare
    v = concat(
        tone(523.25, 0.13, 0.32, "tri", 3.0),
        tone(659.25, 0.13, 0.32, "tri", 3.0),
        tone(783.99, 0.16, 0.34, "tri", 3.0),
        tone(1046.50, 0.65, 0.38, "tri", 2.0),
    )
    write_wav("victory.wav", v)

    # defeat.wav - descending solemn cadence
    def_s = concat(
        tone(392.00, 0.22, 0.30, "sine", 3.0),
        tone(349.23, 0.22, 0.30, "sine", 3.0),
        tone(311.13, 0.24, 0.30, "sine", 3.0),
        tone(261.63, 0.60, 0.35, "tri", 2.2),
    )
    write_wav("defeat.wav", def_s)

    # rank_up.wav - ascending golden fanfare
    ru = concat(
        tone(440.00, 0.11, 0.28, "tri", 3.5),
        tone(554.37, 0.11, 0.28, "tri", 3.5),
        tone(659.25, 0.11, 0.28, "tri", 3.5),
        tone(880.00, 0.18, 0.32, "tri", 3.0),
        tone(1108.73, 0.55, 0.35, "sine", 2.0),
    )
    write_wav("rank_up.wav", ru)

    with open(os.path.join(AUDIO_DIR, "README.txt"), "w", encoding="utf-8") as f:
        f.write(
            "Goat Pro Audio Assets\n"
            "=====================\n"
            "- Sound effects (.wav) in this folder are played automatically by the Lobby.\n"
            "- To add your own classic Yu-Gi-Oh! anime / Power of Chaos background music:\n"
            "  Drop any .mp3, .ogg, or .wav files into: assets/audio/bgm/\n"
            "  The Lobby will automatically discover and loop them!\n"
        )
    print("Generated 10 SFX wav files and README.txt in assets/audio/")

if __name__ == "__main__":
    main()
