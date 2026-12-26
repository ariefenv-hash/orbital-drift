#!/usr/bin/env python3
"""
render-cc0-bgm.py — Re-arrange and render all 8 orbital-drift BGM tracks using
100% CC0 1.0 Public Domain real studio acoustic samples downloaded from GitHub:
  1. sparklecatta-lang/XSXB-Band-Samples (CC0 1.0): guzheng, xiao
  2. sgossner/VSCO-2-CE (CC0 1.0): Harp, Flute, Clarinet, Cello Section,
     Violin Section, F Horn, Upright Nr1 Piano
  3. sgossner/VCSL (CC0 1.0): Glockenspiel, Vibraphone (Soft Mallets),
     Hand Chimes, Woodblock

Compiles scripts/cc0_sampler.c -> /tmp/cc0_sampler (4-point Hermite resampling,
stereo Freeverb hall, two-pass seamless loop wrap), then applies two-pass
ffmpeg loudnorm (I=-16 LUFS, TP=-1.5 dBTP) and encodes Ogg Vorbis.
"""
import json
import math
import os
import random
import re
import subprocess
import sys
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "public", "audio")
CACHE_RAW = "/tmp/cc0_samples"
CACHE_PCM = "/tmp/cc0_pcm"
SAMPLER_BIN = "/tmp/cc0_sampler"
SAMPLER_SRC = os.path.join(ROOT, "scripts", "cc0_sampler.c")

NOTE_MAP = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4,
            "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9,
            "A#": 10, "Bb": 10, "B": 11}

def parse_note_midi(tok, oct_offset=0):
    m = re.match(r"^([A-G][#b]?)(-?\d)$", tok)
    if not m:
        return None
    n, o = m.group(1), int(m.group(2))
    return (o + 1 + oct_offset) * 12 + NOTE_MAP[n]

def gh_list(repo, path):
    url = f"https://api.github.com/repos/{repo}/contents/{urllib.parse.quote(path)}"
    req = urllib.request.Request(url, headers={"User-Agent": "orbital-drift-cc0-bgm"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())

def download_file(url, dst):
    if os.path.exists(dst) and os.path.getsize(dst) > 1000:
        return True
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "orbital-drift-cc0-bgm"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = r.read()
        with open(dst, "wb") as f:
            f.write(data)
        return len(data) > 1000
    except Exception as e:
        print(f"  WARN download failed {url}: {e}", file=sys.stderr)
        return False

from concurrent.futures import ThreadPoolExecutor

def to_pcm_f32(src, dst):
    if os.path.exists(dst) and os.path.getsize(dst) > 1000:
        return True
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
           "-i", src, "-t", "7", "-ac", "1", "-ar", "44100", "-f", "f32le", dst]
    res = subprocess.run(cmd)
    return res.returncode == 0 and os.path.exists(dst) and os.path.getsize(dst) > 1000

def _fetch_one(task):
    raw_url, raw_dst, pcm_dst, midi, gain_db = task
    if download_file(raw_url, raw_dst) and to_pcm_f32(raw_dst, pcm_dst):
        return {"midi": midi, "gain_db": gain_db, "pcm": pcm_dst}
    return None

def fetch_sfz_instrument(name, repo, branch, sfz_path, keep_group_substr=None, max_per_note=1):
    print(f"[fetch sfz] {name} from {repo}/{sfz_path}", flush=True)
    url = f"https://raw.githubusercontent.com/{repo}/{branch}/{urllib.parse.quote(sfz_path)}"
    req = urllib.request.Request(url, headers={"User-Agent": "orbital-drift-cc0-bgm"})
    txt = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", errors="ignore")
    tasks = []
    cur_group = ""
    seen_pitch = {}
    for line in txt.splitlines():
        ls = line.strip()
        if ls.startswith("<group>"):
            cur_group = ls
            continue
        if keep_group_substr and keep_group_substr not in cur_group:
            continue
        if "<region>" not in ls:
            continue
        ms = re.search(r"sample=([^\s]+)", ls)
        mp = re.search(r"pitch_keycenter=(\d+)", ls)
        if not ms or not mp:
            continue
        rel = ms.group(1)
        midi = int(mp.group(1))
        if seen_pitch.get(midi, 0) >= max_per_note:
            continue
        mt = re.search(r"tune=(-?\d+)", ls)
        mv = re.search(r"volume=(-?[\d.]+)", ls)
        tune_cents = int(mt.group(1)) if mt else 0
        vol_db = float(mv.group(1)) if mv else 0.0
        raw_url = f"https://raw.githubusercontent.com/{repo}/{branch}/{urllib.parse.quote(rel)}"
        raw_dst = os.path.join(CACHE_RAW, name, os.path.basename(rel))
        pcm_dst = os.path.join(CACHE_PCM, name, os.path.basename(rel) + ".f32")
        tasks.append((raw_url, raw_dst, pcm_dst, midi + tune_cents / 100.0, vol_db))
        seen_pitch[midi] = seen_pitch.get(midi, 0) + 1
    with ThreadPoolExecutor(max_workers=8) as ex:
        entries = [e for e in ex.map(_fetch_one, tasks) if e]
    entries.sort(key=lambda x: x["midi"])
    print(f"  -> {len(entries)} regions ready", flush=True)
    return entries

def fetch_dir_instrument(name, repo, branch, folder, regex, pick_filter=None, oct_offset=0, gain_db=0.0):
    print(f"[fetch dir] {name} from {repo}/{folder}", flush=True)
    items = gh_list(repo, folder)
    tasks = []
    seen = set()
    for it in items:
        if it["type"] != "file":
            continue
        fn = it["name"]
        if pick_filter and not pick_filter(fn):
            continue
        m = re.search(regex, fn)
        if not m:
            continue
        note_tok = m.group(1)
        midi = parse_note_midi(note_tok, oct_offset=oct_offset)
        if midi is None or midi in seen:
            continue
        raw_url = f"https://raw.githubusercontent.com/{repo}/{branch}/{urllib.parse.quote(folder + '/' + fn)}"
        raw_dst = os.path.join(CACHE_RAW, name, fn)
        pcm_dst = os.path.join(CACHE_PCM, name, fn + ".f32")
        tasks.append((raw_url, raw_dst, pcm_dst, float(midi), gain_db))
        seen.add(midi)
    with ThreadPoolExecutor(max_workers=8) as ex:
        entries = [e for e in ex.map(_fetch_one, tasks) if e]
    entries.sort(key=lambda x: x["midi"])
    print(f"  -> {len(entries)} regions ready", flush=True)
    return entries

def ensure_sampler_and_samples():
    os.makedirs(CACHE_RAW, exist_ok=True)
    os.makedirs(CACHE_PCM, exist_ok=True)
    os.makedirs(OUT_DIR, exist_ok=True)
    manifest_path = "/tmp/cc0_manifest.json"
    print("[compile] cc0_sampler.c")
    subprocess.check_call(["gcc", "-O2", "-Wall", SAMPLER_SRC, "-lm", "-o", SAMPLER_BIN])
    if os.path.exists(manifest_path):
        with open(manifest_path) as f:
            m = json.load(f)
        if all(e["pcm"] and os.path.exists(e["pcm"]) for k in m for e in m[k]) and len(m) >= 10:
            print("[cache] reusing verified CC0 sample manifest")
            return m

    insts = {}
    # 1. Chinese CC0 real recordings (XSXB-Band-Samples)
    insts["guzheng"] = fetch_sfz_instrument(
        "guzheng", "sparklecatta-lang/XSXB-Band-Samples", "main", "guzheng.sfz",
        keep_group_substr=None, max_per_note=1
    )
    insts["xiao"] = fetch_sfz_instrument(
        "xiao", "sparklecatta-lang/XSXB-Band-Samples", "main", "xiao.sfz",
        keep_group_substr="vibrato", max_per_note=1
    )
    # 2. Western CC0 chamber orchestra (VSCO-2-CE)
    insts["harp"] = fetch_dir_instrument(
        "harp", "sgossner/VSCO-2-CE", "master", "Strings/Harp",
        r"KSHarp_([A-G][#b]?\d)_", gain_db=2.0
    )
    insts["piano"] = fetch_dir_instrument(
        "piano", "sgossner/VSCO-2-CE", "master", "Keys/Upright Nr1",
        r"UR1_([A-G][#b]?\d)_mf_RR1", gain_db=1.5
    )
    insts["flute"] = fetch_dir_instrument(
        "flute", "sgossner/VSCO-2-CE", "master", "Woodwinds/Flute/susvib",
        r"LDFlute_susvib_([A-G][#b]?\d)_v1_1", oct_offset=1, gain_db=1.0
    )
    insts["clarinet"] = fetch_dir_instrument(
        "clarinet", "sgossner/VSCO-2-CE", "master", "Woodwinds/Clarinet/susLong",
        r"DCClar_susLong_([A-G][#b]?\d)_v2_rr1", oct_offset=1, gain_db=0.0
    )
    insts["cello"] = fetch_dir_instrument(
        "cello", "sgossner/VSCO-2-CE", "master", "Strings/Cello Section/susvib",
        r"susvib_([A-G][#b]?\d)_v1_1", oct_offset=1, gain_db=1.5
    )
    insts["cello_pizz"] = fetch_dir_instrument(
        "cello_pizz", "sgossner/VSCO-2-CE", "master", "Strings/Cello Section/pizzT",
        r"pizzT_([A-G][#b]?\d)_v2_RR1", oct_offset=1, gain_db=2.0
    )
    insts["violin"] = fetch_dir_instrument(
        "violin", "sgossner/VSCO-2-CE", "master", "Strings/Violin Section/susVib",
        r"VlnEns_susVib_([A-G][#b]?\d)_v1", oct_offset=1, gain_db=0.5
    )
    insts["violin_spic"] = fetch_dir_instrument(
        "violin_spic", "sgossner/VSCO-2-CE", "master", "Strings/Violin Section/Spic",
        r"VlnEns_Spic_([A-G][#b]?\d)_v2_rr1", oct_offset=1, gain_db=1.5
    )
    insts["horn"] = fetch_dir_instrument(
        "horn", "sgossner/VSCO-2-CE", "master", "Brass/F Horn/sus",
        r"MOHorn_sus_([A-G][#b]?\d)_v2_1", oct_offset=1, gain_db=-1.0
    )
    # 3. Real struck idiophones (VCSL)
    insts["glock"] = fetch_dir_instrument(
        "glock", "sgossner/VCSL", "master", "Idiophones/Struck Idiophones/Glockenspiel",
        r"glock_loud_([A-G][#b]?\d)_01", gain_db=-3.5
    )
    insts["vibe"] = fetch_dir_instrument(
        "vibe", "sgossner/VCSL", "master", "Idiophones/Struck Idiophones/Vibraphone/Soft Mallets",
        r"_([A-G][#b]?\d)_(?:mf|mp|p|vl1|r01|01|main)", gain_db=0.0
    )
    if len(insts["vibe"]) < 3:
        insts["vibe"] = fetch_dir_instrument(
            "vibe", "sgossner/VCSL", "master", "Idiophones/Struck Idiophones/Hand Chimes",
            r"sus_([A-G][#b]?\d)_r01", oct_offset=1, gain_db=-2.0
        )
    insts["chimes"] = fetch_dir_instrument(
        "chimes", "sgossner/VCSL", "master", "Idiophones/Struck Idiophones/Hand Chimes",
        r"sus_([A-G][#b]?\d)_r01", oct_offset=1, gain_db=-2.5
    )
    # Woodblock (single dry percussion)
    wb_items = gh_list("sgossner/VCSL", "Idiophones/Struck Idiophones/Woodblock")
    wb_entries = []
    for it in wb_items:
        if it["name"] in ("wood_click2_mp.wav", "wood_click3_vl1.wav"):
            raw_url = f"https://raw.githubusercontent.com/sgossner/VCSL/master/{urllib.parse.quote('Idiophones/Struck Idiophones/Woodblock/' + it['name'])}"
            raw_dst = os.path.join(CACHE_RAW, "woodblock", it["name"])
            pcm_dst = os.path.join(CACHE_PCM, "woodblock", it["name"] + ".f32")
            if download_file(raw_url, raw_dst) and to_pcm_f32(raw_dst, pcm_dst):
                wb_entries.append({"midi": 72.0 + len(wb_entries) * 5.0, "gain_db": -2.0, "pcm": pcm_dst})
    insts["woodblock"] = wb_entries

    with open(manifest_path, "w") as f:
        json.dump(insts, f, indent=2)
    return insts

# Pitch note helper
def M(name):
    return parse_note_midi(name)

class ScoreBuilder:
    def __init__(self, insts, bpm, bars, beats_per_bar=4, rev_wet=1.55, rev_room=0.80, rev_damp=0.38, master_gain=1.0, seed=42):
        self.insts = insts
        self.bpm = bpm
        self.bpb = beats_per_bar
        self.bars = bars
        self.beat_sec = 60.0 / bpm
        self.loop_sec = bars * beats_per_bar * self.beat_sec
        self.rev_wet = rev_wet
        self.rev_room = rev_room
        self.rev_damp = rev_damp
        self.master_gain = master_gain
        self.rng = random.Random(seed)
        self.samples = []
        self.sample_map = {}
        self.notes = []

    def _register_sample(self, entry):
        key = entry["pcm"]
        if key not in self.sample_map:
            idx = len(self.samples)
            self.sample_map[key] = idx
            self.samples.append(entry)
        return self.sample_map[key]

    def _pick(self, inst_name, target_midi):
        arr = self.insts.get(inst_name) or []
        if not arr:
            return None
        return min(arr, key=lambda e: abs(e["midi"] - target_midi))

    def note(self, inst, beat, dur_beats, pitch, vel=0.55, pan=0.0, rev=0.45,
             atk=0.015, rel=0.45, lpf=0.0, one_shot=0, human=0.008):
        midi = float(pitch) if isinstance(pitch, (int, float)) else float(M(pitch))
        ent = self._pick(inst, midi)
        if ent is None:
            return
        idx = self._register_sample(ent)
        jit = self.rng.uniform(-human, human) if human > 0 else 0.0
        st = max(0.0, beat * self.beat_sec + jit)
        dur = max(0.05, dur_beats * self.beat_sec)
        v = max(0.02, min(1.2, vel * self.rng.uniform(0.93, 1.07)))
        self.notes.append((idx, st, dur, atk, rel, midi, v, pan, rev, lpf, one_shot))

    def write(self, path):
        with open(path, "w") as f:
            f.write(f"LEN {self.loop_sec:.6f} {self.rev_wet:.3f} {self.rev_room:.3f} {self.rev_damp:.3f} {self.master_gain:.3f}\n")
            for i, e in enumerate(self.samples):
                f.write(f"SMP {i} {e['midi']:.3f} {e['gain_db']:.3f} {e['pcm']}\n")
            for nt in self.notes:
                f.write(f"N {nt[0]} {nt[1]:.5f} {nt[2]:.5f} {nt[3]:.4f} {nt[4]:.4f} {nt[5]:.3f} {nt[6]:.4f} {nt[7]:.3f} {nt[8]:.3f} {nt[9]:.1f} {nt[10]}\n")

# ---------------- 8 Re-arranged Original Compositions ----------------

def build_bgm_hub(insts):
    """《锚礁静候》 D major, 66 BPM, 12 bars (~43.6s): warm harp + upright piano + cello + flute + chimes."""
    s = ScoreBuilder(insts, bpm=66, bars=12, beats_per_bar=4, rev_wet=1.9, rev_room=0.83, rev_damp=0.40, seed=101)
    chords = [
        (["D3", "A3", "D4", "F#4", "A4"], "D2"),   # I
        (["B2", "F#3", "B3", "D4", "F#4"], "B1"),  # vi
        (["G2", "D3", "G3", "B3", "D4"], "G2"),    # IV
        (["A2", "E3", "A3", "C#4", "E4"], "A2"),   # V
        (["D3", "A3", "E4", "F#4", "A4"], "D2"),   # Iadd9
        (["F#2", "C#3", "F#3", "A3", "C#4"], "F#2"),# iii
        (["G2", "D3", "A3", "B3", "D4"], "G2"),    # IVadd9
        (["E2", "B2", "E3", "G3", "B3"], "E2"),    # ii
        (["G2", "D3", "G3", "B3", "D4"], "G2"),    # IV
        (["A2", "E3", "A3", "D4", "E4"], "A2"),    # Vsus4
        (["B2", "F#3", "D4", "E4", "F#4"], "B1"),  # vi11
        (["A2", "E3", "A3", "C#4", "E4"], "A2"),   # V
    ]
    for bar, (voic, bass) in enumerate(chords):
        b = bar * 4
        # Cello warm harmonic foundation
        s.note("cello", b, 3.8, bass, vel=0.34, pan=-0.22, atk=0.45, rel=0.95, rev=0.55, lpf=2200)
        s.note("cello", b, 3.7, voic[1], vel=0.22, pan=-0.10, atk=0.55, rel=1.0, rev=0.60, lpf=2000)
        # Piano soft rolled chords on beat 0 & 2
        for k, n in enumerate(voic[:4]):
            s.note("piano", b + k * 0.06, 3.4, n, vel=0.28, pan=-0.15 + k * 0.08, atk=0.012, rel=1.1, rev=0.45, lpf=3800)
        # Concert Harp shimmering broken arpeggio
        arp_idx = [0, 2, 1, 3, 4, 3, 2, 1]
        for step, ai in enumerate(arp_idx):
            if step in (5,) and bar % 2 == 1:
                continue  # gentle breathing
            s.note("harp", b + step * 0.5, 2.2, voic[ai], vel=0.26 + (0.06 if step == 0 else 0),
                   pan=0.28 - (step % 3) * 0.14, atk=0.008, rel=1.6, rev=0.62, one_shot=1)
        # High delicate chimes every 2 bars
        if bar % 2 == 0:
            s.note("chimes", b + 0.05, 4.0, voic[4], vel=0.14, pan=0.42, atk=0.01, rel=2.4, rev=0.78, one_shot=1)

    # Flute singing melody (bars 2..10, real air & space)
    mel = [
        (8, 2.0, "F#5"), (10, 1.0, "A5"), (11, 1.0, "G5"),
        (12, 2.5, "F#5"), (15, 1.0, "D5"),
        (16, 1.5, "E5"), (17.5, 1.5, "F#5"), (19, 1.0, "A5"),
        (20, 3.0, "B5"), (24, 2.0, "A5"), (26, 2.0, "F#5"),
        (28, 1.5, "E5"), (29.5, 0.5, "D5"), (30, 2.0, "E5"),
        (32, 2.0, "D5"), (34, 1.5, "F#5"), (36, 2.0, "E5"),
        (40, 2.5, "D5"), (43, 1.0, "C#5"), (44, 3.2, "A4"),
    ]
    for bt, dur, p in mel:
        s.note("flute", bt, dur, p, vel=0.38, pan=0.14, atk=0.14, rel=0.55, rev=0.68, lpf=5800)
    # Soft glockenspiel star echoes
    for bt, p in [(11.5, "A6"), (23.0, "B5"), (35.5, "F#6"), (46.0, "E6")]:
        s.note("glock", bt, 2.5, p, vel=0.11, pan=-0.35, atk=0.005, rel=2.0, rev=0.80, one_shot=1)
    return s

def build_bgm_assemble(insts):
    """《织律工坊》 A Dorian, 82 BPM, 16 bars (~46.8s): piano ostinato + guzheng pulses + clarinet + cello pizz + vibe."""
    s = ScoreBuilder(insts, bpm=82, bars=16, beats_per_bar=4, rev_wet=1.45, rev_room=0.72, rev_damp=0.42, seed=202)
    prog = [
        (["A3", "C4", "E4", "G4"], "A2"),
        (["D3", "F#3", "A3", "C4"], "D2"),
        (["G3", "B3", "D4", "F#4"], "G2"),
        (["E3", "G3", "B3", "D4"], "E2"),
    ]
    for bar in range(16):
        ch, bass = prog[(bar // 2) % 4]
        b = bar * 4
        # Cello pizzicato walking pulse
        s.note("cello_pizz", b + 0.0, 0.7, bass, vel=0.42, pan=-0.25, atk=0.005, rel=0.4, rev=0.32, one_shot=1)
        s.note("cello_pizz", b + 2.0, 0.7, M(bass) + 7, vel=0.32, pan=-0.22, atk=0.005, rel=0.38, rev=0.32, one_shot=1)
        if bar % 2 == 1:
            s.note("cello_pizz", b + 3.0, 0.5, M(bass) + 10, vel=0.28, pan=-0.20, atk=0.005, rel=0.35, rev=0.30, one_shot=1)
        # Upright piano geometric clockwork 8th pattern
        pat = [0, 2, 1, 3, 2, 0, 3, 1]
        for st, pi in enumerate(pat):
            if st in (3, 7) and bar % 4 == 0:
                continue
            s.note("piano", b + st * 0.5, 0.8, ch[pi], vel=0.26 + (0.08 if st in (0, 4) else 0),
                   pan=-0.12 + (st % 2) * 0.24, atk=0.008, rel=0.55, rev=0.36, lpf=4400)
        # Guzheng bright plucked accents (East-meets-craft astrolabe feel)
        if bar >= 2:
            s.note("guzheng", b + 0.5, 1.4, M(ch[2]) + 12, vel=0.26, pan=0.34, atk=0.005, rel=0.85, rev=0.48, one_shot=1)
            s.note("guzheng", b + 2.5, 1.4, M(ch[3]) + 12, vel=0.22, pan=0.38, atk=0.005, rel=0.85, rev=0.48, one_shot=1)
            if bar % 2 == 1:
                s.note("guzheng", b + 3.5, 1.0, M(ch[0]) + 24, vel=0.18, pan=0.42, atk=0.004, rel=0.75, rev=0.55, one_shot=1)
        # Soft woodblock loom tick
        s.note("woodblock", b + 1.0, 0.2, 72, vel=0.12, pan=-0.38, atk=0.002, rel=0.12, rev=0.25, one_shot=1)
        if bar % 2 == 1:
            s.note("woodblock", b + 3.5, 0.2, 77, vel=0.10, pan=-0.34, atk=0.002, rel=0.12, rev=0.25, one_shot=1)
        # Vibraphone shimmer
        if bar % 2 == 0:
            s.note("vibe", b + 0.0, 2.8, M(ch[1]) + 12, vel=0.20, pan=0.22, atk=0.008, rel=1.8, rev=0.62, one_shot=1)

    # Clarinet lyrical workshop theme (rich woody mid-register)
    mel = [
        (8, 1.5, "E4"), (9.5, 0.5, "G4"), (10, 2.0, "A4"),
        (12, 1.0, "B4"), (13, 1.0, "A4"), (14, 2.0, "G4"),
        (16, 1.5, "F#4"), (17.5, 0.5, "E4"), (18, 2.0, "D4"),
        (20, 3.0, "E4"),
        (24, 1.0, "G4"), (25, 1.0, "A4"), (26, 2.0, "B4"),
        (28, 1.5, "C5"), (29.5, 0.5, "B4"), (30, 2.0, "A4"),
        (32, 2.0, "G4"), (34, 2.0, "F#4"),
        (36, 3.2, "E4"),
        (44, 1.5, "A4"), (45.5, 0.5, "B4"), (46, 2.0, "C5"),
        (48, 2.0, "D5"), (50, 2.0, "B4"),
        (52, 2.5, "A4"), (55, 1.0, "G4"),
        (56, 3.5, "E4"),
    ]
    for bt, dur, p in mel:
        s.note("clarinet", bt, dur, p, vel=0.38, pan=-0.06, atk=0.06, rel=0.38, rev=0.48, lpf=4800)
    return s

def build_bgm_combat(insts):
    """《碎岩交锋》 E minor, 114 BPM, 24 bars (~50.5s): driving spiccato strings + cello + F horn + flute + piano."""
    s = ScoreBuilder(insts, bpm=114, bars=24, beats_per_bar=4, rev_wet=1.35, rev_room=0.76, rev_damp=0.36, seed=303)
    chords = [
        ("E2", ["E3", "G3", "B3"]),
        ("E2", ["E3", "G3", "B3"]),
        ("C2", ["C3", "E3", "G3"]),
        ("D2", ["D3", "F#3", "A3"]),
        ("E2", ["E3", "G3", "B3"]),
        ("G2", ["G3", "B3", "D4"]),
        ("A2", ["A3", "C4", "E4"]),
        ("B2", ["B3", "D#4", "F#4"]),
    ]
    for bar in range(24):
        bass, tri = chords[bar % 8]
        b = bar * 4
        # Driving violin spiccato ostinato (8th notes)
        for st in range(8):
            accent = 0.40 if st in (0, 3, 6) else 0.24
            note_p = M(tri[st % 3]) + 12
            s.note("violin_spic", b + st * 0.5, 0.28, note_p, vel=accent,
                   pan=0.25 if st % 2 == 0 else -0.25, atk=0.005, rel=0.14, rev=0.28, one_shot=1)
        # Cello pizz / low piano pulse
        for st in (0, 1.5, 2.0, 3.0):
            s.note("cello_pizz", b + st, 0.45, bass, vel=0.48 if st == 0 else 0.34, pan=-0.18, atk=0.005, rel=0.25, rev=0.28, one_shot=1)
        if bar % 2 == 0:
            s.note("cello", b, 3.6, bass, vel=0.40, pan=-0.28, atk=0.10, rel=0.45, rev=0.40, lpf=2400)
        # Piano percussive octave bass on downbeats
        s.note("piano", b, 1.2, bass, vel=0.38, pan=-0.05, atk=0.006, rel=0.5, rev=0.30, lpf=3200)
        s.note("piano", b + 2.0, 0.9, M(bass) + 12, vel=0.30, pan=0.05, atk=0.006, rel=0.4, rev=0.30, lpf=3600)
        # Crisp woodblock rhythmic drive
        s.note("woodblock", b + 1.0, 0.15, 72, vel=0.20, pan=0.32, atk=0.002, rel=0.10, rev=0.22, one_shot=1)
        s.note("woodblock", b + 3.0, 0.15, 77, vel=0.22, pan=0.32, atk=0.002, rel=0.10, rev=0.22, one_shot=1)

    # Heroic French horn motif (bars 4..20)
    horn_line = [
        (16, 2.0, "E4"), (18, 1.0, "B4"), (19, 1.0, "A4"),
        (20, 3.0, "G4"), (23, 1.0, "F#4"),
        (24, 2.0, "G4"), (26, 2.0, "A4"),
        (28, 3.2, "B4"),
        (32, 2.0, "E4"), (34, 1.0, "G4"), (35, 1.0, "A4"),
        (36, 2.0, "B4"), (38, 2.0, "D5"),
        (40, 2.5, "C5"), (42.5, 1.5, "B4"),
        (44, 3.5, "F#4"),
        # Climactic return
        (64, 1.5, "B4"), (65.5, 0.5, "A4"), (66, 2.0, "G4"),
        (68, 2.0, "A4"), (70, 2.0, "B4"),
        (72, 2.5, "E5"), (74.5, 1.5, "D5"),
        (76, 3.5, "B4"),
    ]
    for bt, dur, p in horn_line:
        s.note("horn", bt, dur, p, vel=0.46, pan=-0.16, atk=0.09, rel=0.42, rev=0.52, lpf=3800)

    # High soaring violin + flute doubling on peak bars (12..20)
    high_mel = [
        (48, 2.0, "E5"), (50, 1.0, "G5"), (51, 1.0, "A5"),
        (52, 2.0, "B5"), (54, 2.0, "D6"),
        (56, 2.0, "C6"), (58, 2.0, "B5"),
        (60, 3.5, "A5"),
        (64, 2.0, "B5"), (66, 2.0, "G5"),
        (68, 2.0, "A5"), (70, 2.0, "F#5"),
        (72, 3.5, "E5"),
    ]
    for bt, dur, p in high_mel:
        s.note("violin", bt, dur, p, vel=0.32, pan=0.22, atk=0.14, rel=0.45, rev=0.52, lpf=5600)
        s.note("flute", bt, dur, p, vel=0.24, pan=0.12, atk=0.10, rel=0.40, rev=0.55, lpf=6000)
    return s

def build_bgm_settle(insts):
    """《星碑勒铭》 F major, 58 BPM, 12 bars (~49.7s): solemn harp + cello + F horn + violin + hand chimes."""
    s = ScoreBuilder(insts, bpm=58, bars=12, beats_per_bar=4, rev_wet=2.15, rev_room=0.86, rev_damp=0.42, seed=404)
    prog = [
        ("F2", ["F3", "A3", "C4", "E4"]),
        ("D2", ["D3", "F3", "A3", "C4"]),
        ("Bb1", ["Bb2", "D3", "F3", "A3"]),
        ("C2", ["C3", "E3", "G3", "Bb3"]),
        ("A1", ["A2", "C3", "E3", "G3"]),
        ("D2", ["D3", "F3", "A3", "C4"]),
        ("G2", ["G3", "Bb3", "D4", "F4"]),
        ("C2", ["C3", "F3", "G3", "C4"]),
        ("F2", ["F3", "A3", "C4", "G4"]),
        ("Bb1", ["Bb2", "D3", "F3", "A3"]),
        ("G2", ["G3", "Bb3", "D4", "F4"]),
        ("C2", ["C3", "E3", "G3", "C4"]),
    ]
    for bar, (bass, ch) in enumerate(prog):
        b = bar * 4
        s.note("cello", b, 3.85, bass, vel=0.38, pan=-0.26, atk=0.55, rel=1.2, rev=0.65, lpf=2100)
        s.note("cello", b, 3.8, ch[1], vel=0.22, pan=-0.12, atk=0.65, rel=1.2, rev=0.68, lpf=2000)
        for k, n in enumerate(ch):
            s.note("harp", b + k * 0.22, 3.4, n, vel=0.26, pan=0.26 - k * 0.08, atk=0.01, rel=2.2, rev=0.75, one_shot=1)
        if bar in (0, 2, 4, 6, 8, 10):
            s.note("chimes", b + 0.05, 4.0, M(ch[3]) + 12, vel=0.16, pan=0.38, atk=0.01, rel=2.8, rev=0.85, one_shot=1)
        if bar in (0, 4, 8):
            s.note("horn", b + 0.4, 3.2, ch[2], vel=0.26, pan=-0.18, atk=0.45, rel=0.95, rev=0.72, lpf=2800)

    # Violin section warm elegiac melody
    mel = [
        (4, 2.5, "A4"), (6.5, 1.5, "C5"),
        (8, 3.0, "D5"), (11, 1.0, "C5"),
        (12, 2.5, "Bb4"), (14.5, 1.5, "A4"),
        (16, 3.5, "G4"),
        (20, 2.5, "F4"), (22.5, 1.5, "A4"),
        (24, 2.5, "C5"), (26.5, 1.5, "D5"),
        (28, 2.5, "F5"), (30.5, 1.5, "E5"),
        (32, 3.5, "C5"),
        (36, 2.5, "D5"), (38.5, 1.5, "C5"),
        (40, 2.0, "Bb4"), (42, 2.0, "A4"),
        (44, 3.6, "F4"),
    ]
    for bt, dur, p in mel:
        s.note("violin", bt, dur, p, vel=0.34, pan=0.14, atk=0.38, rel=0.95, rev=0.78, lpf=4800)
    return s

def build_bgm_vol2_astrolabe(insts):
    """《璇玑拾遗》 G major, 76 BPM, 16 bars (~50.5s): delicate harp/glockenspiel canon + flute + clarinet + strings."""
    s = ScoreBuilder(insts, bpm=76, bars=16, beats_per_bar=4, rev_wet=1.85, rev_room=0.80, rev_damp=0.36, seed=505)
    prog = [
        ("G2", ["G3", "B3", "D4", "F#4"]),
        ("E2", ["E3", "G3", "B3", "D4"]),
        ("C2", ["C3", "E3", "G3", "B3"]),
        ("D2", ["D3", "F#3", "A3", "C4"]),
    ]
    # Astrolabe canon subject (played by glockenspiel and answered 1 bar later by harp!)
    canon_subject = [
        (0, "G5"), (1, "B5"), (2, "D6"), (3, "C6"),
        (4, "B5"), (5, "G5"), (6, "A5"), (7, "F#5"),
    ]
    for bar in range(16):
        bass, ch = prog[bar % 4]
        b = bar * 4
        s.note("cello", b, 3.8, bass, vel=0.28, pan=-0.24, atk=0.45, rel=0.9, rev=0.58, lpf=2100)
        s.note("harp", b, 2.8, ch[0], vel=0.24, pan=-0.20, atk=0.008, rel=1.6, rev=0.60, one_shot=1)
        s.note("harp", b + 1.0, 2.4, ch[2], vel=0.20, pan=0.20, atk=0.008, rel=1.5, rev=0.60, one_shot=1)
        s.note("harp", b + 2.0, 2.4, ch[1], vel=0.22, pan=-0.10, atk=0.008, rel=1.5, rev=0.60, one_shot=1)
        s.note("harp", b + 3.0, 2.2, ch[3], vel=0.20, pan=0.28, atk=0.008, rel=1.5, rev=0.60, one_shot=1)
        if bar % 2 == 0:
            s.note("vibe", b + 0.5, 3.0, M(ch[2]) + 12, vel=0.16, pan=0.35, atk=0.01, rel=2.0, rev=0.72, one_shot=1)

    for rep in (0, 8):
        for off, p in canon_subject:
            s.note("glock", rep * 4 + off, 1.5, p, vel=0.13, pan=-0.30, atk=0.004, rel=1.8, rev=0.78, one_shot=1)
            s.note("harp", rep * 4 + off + 4.0, 1.8, M(p) - 12, vel=0.26, pan=0.32, atk=0.006, rel=1.6, rev=0.68, one_shot=1)

    # Flute & clarinet gentle duet
    fl_mel = [
        (16, 2.0, "D5"), (18, 1.0, "E5"), (19, 1.0, "F#5"),
        (20, 3.0, "G5"), (24, 2.0, "E5"), (26, 2.0, "D5"), (28, 3.2, "C5"),
        (40, 2.0, "B4"), (42, 2.0, "C5"), (44, 2.0, "D5"), (46, 2.0, "E5"),
        (48, 3.0, "F#5"), (52, 3.5, "G5"),
    ]
    cl_mel = [
        (20, 2.5, "B4"), (23, 1.0, "A4"), (24, 2.5, "G4"), (28, 3.0, "A4"),
        (44, 2.0, "G4"), (46, 2.0, "C5"), (48, 3.0, "A4"), (52, 3.5, "B4"),
    ]
    for bt, dur, p in fl_mel:
        s.note("flute", bt, dur, p, vel=0.34, pan=0.18, atk=0.16, rel=0.6, rev=0.72, lpf=5800)
    for bt, dur, p in cl_mel:
        s.note("clarinet", bt, dur, p, vel=0.28, pan=-0.18, atk=0.12, rel=0.55, rev=0.66, lpf=4400)
    return s

def build_bgm_vol2_quies(insts):
    """《止水重韵》 C pentatonic / F Lydian, 56 BPM, 12 bars (~51.4s): vast slow xiao + sparse guzheng + vibe + deep cello."""
    s = ScoreBuilder(insts, bpm=56, bars=12, beats_per_bar=4, rev_wet=2.3, rev_room=0.88, rev_damp=0.46, seed=606)
    drones = ["C2", "F2", "G2", "C2", "A1", "D2", "F2", "C2", "G2", "F2", "C2", "C2"]
    for bar, dn in enumerate(drones):
        b = bar * 4
        s.note("cello", b, 3.9, dn, vel=0.30, pan=-0.15, atk=0.8, rel=1.6, rev=0.72, lpf=1800)
        if bar % 2 == 0:
            s.note("vibe", b + 0.8, 3.6, M(dn) + 24, vel=0.16, pan=0.32, atk=0.02, rel=2.4, rev=0.82, one_shot=1)

    # Sparse guzheng water ripples
    gz_events = [
        (0.5, "G4"), (2.8, "E5"), (5.5, "A4"), (9.0, "D5"), (11.5, "G5"),
        (14.0, "C5"), (18.5, "E5"), (21.5, "A5"), (25.0, "G4"), (29.0, "D5"),
        (33.0, "C5"), (36.5, "E4"), (39.5, "G4"), (44.0, "C5"),
    ]
    for bt, p in gz_events:
        s.note("guzheng", bt, 2.5, p, vel=0.26, pan=0.28, atk=0.008, rel=1.8, rev=0.78, one_shot=1)

    # Breathing xiao long phrases
    xiao_events = [
        (4.0, 3.2, "G4"), (8.0, 3.6, "A4"),
        (15.0, 2.8, "E5"), (18.0, 3.8, "D5"),
        (24.0, 3.5, "C5"), (28.5, 3.0, "A4"),
        (34.0, 3.5, "G4"), (40.0, 3.6, "E4"),
    ]
    for bt, dur, p in xiao_events:
        s.note("xiao", bt, dur, p, vel=0.38, pan=-0.12, atk=0.35, rel=0.95, rev=0.82, lpf=4400)
    return s

def build_bgm_sinic_guqin(insts):
    """《太清松风》 E Yu pentatonic (E G A B D), 54 BPM, 11 bars (~48.9s):
    100% pure Chinese instrumentation: real Guzheng + real Xiao + faint Woodblock. Generous silence!"""
    s = ScoreBuilder(insts, bpm=54, bars=11, beats_per_bar=4, rev_wet=2.1, rev_room=0.84, rev_damp=0.45, seed=707)
    # Sparse low guzheng plucked strings (emulating guqin sanyin open strings + high fanyin harmonics)
    gz_notes = [
        (0.0, "E3", 0.42, -0.18), (1.8, "B3", 0.28, 0.10), (3.4, "E4", 0.24, 0.22),
        (5.5, "G3", 0.34, -0.12), (7.6, "D4", 0.24, 0.18),
        (9.8, "A3", 0.38, -0.14), (11.2, "E5", 0.18, 0.34),  # airy high harmonic touch
        (14.5, "B3", 0.32, 0.08), (16.4, "G4", 0.22, 0.26),
        (19.0, "E3", 0.40, -0.16), (20.8, "A4", 0.22, 0.22),
        (24.0, "D3", 0.36, -0.20), (26.2, "A3", 0.28, 0.12), (28.0, "D5", 0.18, 0.36),
        (31.5, "G3", 0.34, -0.10), (33.6, "B4", 0.20, 0.28),
        (36.8, "E3", 0.42, -0.18), (38.8, "E4", 0.24, 0.16), (41.2, "B4", 0.16, 0.32),
    ]
    for bt, p, v, pn in gz_notes:
        s.note("guzheng", bt, 2.8, p, vel=v, pan=pn, atk=0.006, rel=2.2, rev=0.72, one_shot=1)

    # Real Xiao lyrical phrases with long meditative rests between them
    xiao_notes = [
        (3.5, 3.0, "B4"), (6.8, 2.8, "A4"),
        (12.2, 3.4, "G4"), (15.8, 2.6, "E4"),
        (21.5, 3.2, "D5"), (25.0, 2.6, "B4"),
        (29.8, 3.6, "A4"), (34.5, 2.8, "G4"),
        (39.2, 3.2, "E4"),
    ]
    for bt, dur, p in xiao_notes:
        s.note("xiao", bt, dur, p, vel=0.38, pan=-0.16, atk=0.38, rel=1.05, rev=0.80, lpf=4200)

    # Faint wooden clapper / woodblock punctuation on major structural joints only
    for bt in (0.0, 19.0, 36.8):
        s.note("woodblock", bt, 0.2, 72, vel=0.14, pan=0.34, atk=0.002, rel=0.15, rev=0.60, one_shot=1)
    return s

def build_bgm_western_observatory(insts):
    """《子午星仪》 3/4 F Lydian waltz, 68 BPM, 16 bars (~42.4s):
    100% pure Western chamber ensemble: Harp + Upright Piano + F Horn + Clarinet + Cello + Violin."""
    s = ScoreBuilder(insts, bpm=68, bars=16, beats_per_bar=3, rev_wet=1.95, rev_room=0.83, rev_damp=0.40, seed=808)
    prog = [
        ("F2", ["F3", "A3", "C4", "E4"]),    # Fmaj7
        ("G2", ["G3", "B3", "D4", "F4"]),    # G (Lydian II)
        ("E2", ["E3", "G3", "B3", "D4"]),    # Em7
        ("A2", ["A3", "C4", "E4", "G4"]),    # Am7
        ("D2", ["D3", "F3", "A3", "C4"]),    # Dm7
        ("G2", ["G3", "B3", "D4", "A4"]),    # G9
        ("C2", ["C3", "E3", "G3", "B3"]),    # Cmaj7
        ("C2", ["C3", "E3", "G3", "Bb3"]),   # C7
    ]
    for bar in range(16):
        bass, ch = prog[bar % 8]
        b = bar * 3
        # Waltz bass on beat 1 (cello + soft piano)
        s.note("cello_pizz", b, 0.9, bass, vel=0.34, pan=-0.26, atk=0.006, rel=0.5, rev=0.45, one_shot=1)
        s.note("piano", b, 2.6, bass, vel=0.28, pan=-0.16, atk=0.012, rel=0.9, rev=0.48, lpf=3400)
        # Graceful harp waltz accompaniment on beats 2 & 3
        s.note("harp", b + 1.0, 1.8, ch[1], vel=0.22, pan=0.22, atk=0.008, rel=1.4, rev=0.62, one_shot=1)
        s.note("harp", b + 1.5, 1.8, ch[2], vel=0.18, pan=0.28, atk=0.008, rel=1.4, rev=0.62, one_shot=1)
        s.note("harp", b + 2.0, 1.8, ch[3], vel=0.24, pan=0.34, atk=0.008, rel=1.5, rev=0.62, one_shot=1)
        # Warm cello sustained pad every 2 bars
        if bar % 2 == 0:
            s.note("cello", b, 5.6, bass, vel=0.26, pan=-0.30, atk=0.55, rel=1.1, rev=0.64, lpf=2000)

    # Clarinet opening observatory melody (bars 0..8)
    cl = [
        (0, 2.0, "C5"), (2, 1.0, "B4"), (3, 2.0, "A4"), (5, 1.0, "G4"),
        (6, 2.5, "E4"), (9, 2.0, "G4"), (11, 1.0, "A4"),
        (12, 2.0, "B4"), (14, 1.0, "C5"), (15, 2.5, "D5"),
        (18, 2.0, "E5"), (20, 1.0, "D5"), (21, 2.5, "C5"),
    ]
    for bt, dur, p in cl:
        s.note("clarinet", bt, dur, p, vel=0.36, pan=-0.10, atk=0.10, rel=0.45, rev=0.62, lpf=4400)

    # French horn + high Violin soaring answer (bars 8..16)
    hn = [
        (24, 2.5, "A4"), (27, 2.5, "B4"), (30, 2.5, "G4"), (33, 2.5, "E4"),
        (36, 2.5, "F4"), (39, 2.5, "G4"), (42, 3.0, "E4"), (45, 2.5, "C4"),
    ]
    vn = [
        (24, 2.5, "C5"), (27, 2.0, "D5"), (29, 1.0, "E5"), (30, 2.5, "D5"),
        (33, 2.5, "C5"), (36, 2.0, "A4"), (38, 1.0, "B4"), (39, 2.5, "B4"),
        (42, 3.0, "G4"), (45, 2.5, "G4"),
    ]
    for bt, dur, p in hn:
        s.note("horn", bt, dur, p, vel=0.30, pan=-0.22, atk=0.30, rel=0.75, rev=0.70, lpf=3000)
    for bt, dur, p in vn:
        s.note("violin", bt, dur, p, vel=0.28, pan=0.20, atk=0.28, rel=0.75, rev=0.72, lpf=4800)
    return s

def encode_ogg_loudnorm(wav_path, ogg_path, quality="4"):
    # Pass 1: measure loudnorm
    p1 = subprocess.run([
        "ffmpeg", "-y", "-hide_banner", "-i", wav_path,
        "-af", "loudnorm=I=-16:TP=-2.2:LRA=11:print_format=json",
        "-f", "null", "-"
    ], capture_output=True, text=True)
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", p1.stderr, re.S)
    if m:
        st = json.loads(m.group(0))
        af = (f"loudnorm=I=-16:TP=-2.2:LRA=11:"
              f"measured_I={st['input_i']}:measured_TP={st['input_tp']}:"
              f"measured_LRA={st['input_lra']}:measured_thresh={st['input_thresh']}:"
              f"offset={st['target_offset']}:linear=true")
    else:
        af = "loudnorm=I=-16:TP=-2.2:LRA=11"
    # Pass 2: encode libvorbis
    subprocess.check_call([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", wav_path, "-af", af,
        "-ar", "44100", "-ac", "2", "-c:a", "libvorbis", "-q:a", quality,
        ogg_path
    ])
    # Measure final stats
    p3 = subprocess.run([
        "ffmpeg", "-y", "-hide_banner", "-i", ogg_path,
        "-af", "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json",
        "-f", "null", "-"
    ], capture_output=True, text=True)
    m3 = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", p3.stderr, re.S)
    stats = json.loads(m3.group(0)) if m3 else {}
    sz_kb = os.path.getsize(ogg_path) / 1024.0
    return sz_kb, stats

def main():
    only = set(sys.argv[1:])
    insts = ensure_sampler_and_samples()
    print("\n=== Instrument coverage ===")
    for k, v in insts.items():
        print(f"  {k:12s}: {len(v):2d} multisamples")

    builders = [
        ("bgm_hub.ogg",                 build_bgm_hub,                 "3.5"),
        ("bgm_assemble.ogg",            build_bgm_assemble,            "3.5"),
        ("bgm_combat.ogg",              build_bgm_combat,              "3.5"),
        ("bgm_settle.ogg",              build_bgm_settle,              "3.5"),
        ("bgm_vol2_astrolabe.ogg",      build_bgm_vol2_astrolabe,      "3.5"),
        ("bgm_vol2_quies.ogg",          build_bgm_vol2_quies,          "3.5"),
        ("bgm_sinic_guqin.ogg",         build_bgm_sinic_guqin,         "3.5"),
        ("bgm_western_observatory.ogg", build_bgm_western_observatory, "3.5"),
    ]
    print("\n=== Rendering 8 BGM tracks (CC0 real acoustic samples) ===")
    for fname, fn, q in builders:
        if only and fname not in only:
            continue
        score = fn(insts)
        sc_path = f"/tmp/score_{fname}.txt"
        wav_path = f"/tmp/raw_{fname}.wav"
        ogg_path = os.path.join(OUT_DIR, fname)
        score.write(sc_path)
        subprocess.check_call([SAMPLER_BIN, sc_path, wav_path])
        sz_kb, st = encode_ogg_loudnorm(wav_path, ogg_path, quality=q)
        # Ensure R20 tracks stay strictly <= 600 KB
        if fname in ("bgm_sinic_guqin.ogg", "bgm_western_observatory.ogg") and sz_kb > 590:
            sz_kb, st = encode_ogg_loudnorm(wav_path, ogg_path, quality="2.5")
        print(f"  {fname:28s} {sz_kb:6.1f} KB  {score.loop_sec:5.2f}s  I={st.get('input_i','?')}  TP={st.get('input_tp','?')}  notes={len(score.notes)}")

if __name__ == "__main__":
    main()
