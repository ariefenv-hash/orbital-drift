#!/usr/bin/env python3
"""
Offline renderer for Round 20 standalone aesthetic BGM tracks:
  - public/audio/bgm_sinic_guqin.ogg         (Pure Chinese: 60 BPM · E Yu pentatonic · guqin/koto + xiao/shakuhachi + sparse woodblock)
  - public/audio/bgm_western_observatory.ogg (Pure Western: 68 BPM 3/4 · F Lydian · felted piano + harp + French horn + clarinet + warm sub-bass)

Requirements:
  - Prebuilt FluidSynth (e.g. Debian Bookworm fluidsynth) + FluidR3Mono_GM.sf3 (MIT)
  - System ffmpeg (libvorbis + EBU R128 two-pass linear loudnorm)
  - Pure Python 3 standard library
"""

import argparse
import array
import json
import math
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

SR = 44100
PPQN = 480


def _vlq(val: int) -> bytes:
    out = [val & 0x7F]
    val >>= 7
    while val:
        out.append((val & 0x7F) | 0x80)
        val >>= 7
    return bytes(reversed(out))


def build_midi_bytes(bpm: float, total_ticks: int, tracks: list[dict], num: int = 4, den_pow: int = 2) -> bytes:
    mpqn = int(round(60_000_000 / bpm))
    smf_tracks: list[bytes] = []

    t0 = bytearray()
    t0 += _vlq(0) + bytes([0xFF, 0x58, 0x04, num, den_pow, 24, 8])
    t0 += _vlq(0) + b"\xFF\x51\x03" + mpqn.to_bytes(3, "big")
    t0 += _vlq(total_ticks) + b"\xFF\x2F\x00"
    smf_tracks.append(bytes(t0))

    for tr in tracks:
        ch = int(tr["channel"]) & 0x0F
        prog = int(tr["program"]) & 0x7F
        pan = max(0, min(127, int(tr.get("pan", 64))))
        vol = max(0, min(127, int(tr.get("cc_vol", 110))))
        reverb_send = max(0, min(127, int(tr.get("reverb", 48))))
        chorus_send = max(0, min(127, int(tr.get("chorus", 16))))

        events: list[tuple[int, int, bytes]] = [
            (0, 0, bytes([0xC0 | ch, prog])),
            (0, 1, bytes([0xB0 | ch, 10, pan])),
            (0, 2, bytes([0xB0 | ch, 7, vol])),
            (0, 3, bytes([0xB0 | ch, 91, reverb_send])),
            (0, 4, bytes([0xB0 | ch, 93, chorus_send])),
        ]
        for tick_on, dur, note, vel in tr["notes"]:
            t_on = max(0, int(tick_on))
            t_off = max(t_on + 1, int(tick_on + dur))
            n = max(12, min(120, int(note)))
            v = max(1, min(127, int(vel)))
            events.append((t_on, 10, bytes([0x90 | ch, n, v])))
            events.append((t_off, 5, bytes([0x80 | ch, n, 0])))

        events.sort(key=lambda x: (x[0], x[1]))
        body = bytearray()
        prev = 0
        for tick, _, msg in events:
            delta = max(0, tick - prev)
            prev = tick
            body += _vlq(delta) + msg
        end_delta = max(0, total_ticks - prev)
        body += _vlq(end_delta) + b"\xFF\x2F\x00"
        smf_tracks.append(bytes(body))

    header = b"MThd" + struct.pack(">IHHH", 6, 1, len(smf_tracks), PPQN)
    chunks = [header]
    for tb in smf_tracks:
        chunks.append(b"MTrk" + struct.pack(">I", len(tb)) + tb)
    return b"".join(chunks)


def repeat_notes_two_cycles(notes: list[tuple[int, int, int, int]], loop_ticks: int):
    out = []
    for cyc in (0, 1):
        off = cyc * loop_ticks
        for t, d, n, v in notes:
            out.append((t + off, d, n, v))
    return out


def compose_sinic_guqin() -> tuple[float, float, int, int, list[dict]]:
    """
    《松风止水 · Pure Chinese Guqin & Xiao》
    60 BPM, 10 bars in 4/4 (40.000 s loop), pure E Yu pentatonic (E, G, A, B, D).
    ZERO Western piano / strings / bass / brass.
    """
    bpm = 60.0
    bars = 10
    beats_per_bar = 4
    loop_beats = bars * beats_per_bar
    loop_ticks = loop_beats * PPQN
    loop_sec = loop_beats * (60.0 / bpm)

    # Pure pentatonic pitches: E3=52, G3=55, A3=57, B3=59, D4=62, E4=64, G4=67, A4=69, B4=71, D5=74, E5=76
    guqin_notes: list[tuple[int, int, int, int]] = []
    # Low silk-string drones and measured guqin phrases with generous silence (留白)
    phrases = [
        (0, [(0.0, 2.8, 52, 82), (2.0, 1.8, 59, 66)]),
        (1, [(0.5, 2.2, 64, 74), (2.5, 1.5, 62, 60)]),
        (2, [(0.0, 3.2, 55, 76), (3.0, 1.2, 57, 58)]),
        (3, [(1.0, 2.4, 59, 70)]),  # generous breath
        (4, [(0.0, 2.6, 57, 80), (1.75, 1.6, 64, 68), (3.25, 1.2, 67, 62)]),
        (5, [(0.5, 3.0, 62, 72)]),
        (6, [(0.0, 2.4, 52, 78), (2.0, 2.0, 55, 64)]),
        (7, [(0.25, 1.5, 67, 68), (1.75, 1.8, 64, 64), (3.25, 1.0, 59, 58)]),
        (8, [(0.0, 3.4, 59, 74)]),
        (9, [(1.5, 2.5, 52, 68)]),
    ]
    for bar, items in phrases:
        base = bar * beats_per_bar * PPQN
        for beat, dur, note, vel in items:
            guqin_notes.append((base + int(beat * PPQN), int(dur * PPQN), note, vel))

    # Guqin harmonics (high crystalline overtones, very sparse)
    harm_notes: list[tuple[int, int, int, int]] = []
    harm_items = [
        (0, 1.5, 76, 48),
        (2, 2.0, 74, 44),
        (4, 2.5, 79, 46),
        (6, 1.0, 76, 42),
        (8, 2.0, 71, 46),
        (9, 0.5, 74, 40),
    ]
    for bar, beat, note, vel in harm_items:
        harm_notes.append((bar * beats_per_bar * PPQN + int(beat * PPQN), int(2.6 * PPQN), note, vel))

    # Xiao / Shakuhachi breath flute (slow, contemplative, plenty of silence)
    xiao_notes: list[tuple[int, int, int, int]] = []
    xiao_items = [
        (1, 0.0, 3.2, 64, 60),
        (2, 2.0, 1.8, 62, 52),
        (3, 0.0, 2.4, 59, 56),
        (5, 0.0, 2.8, 69, 58),
        (5, 3.0, 1.4, 67, 50),
        (6, 1.0, 2.6, 64, 54),
        (8, 0.5, 3.0, 62, 54),
        (9, 2.0, 1.6, 59, 48),
    ]
    for bar, beat, dur, note, vel in xiao_items:
        xiao_notes.append((bar * beats_per_bar * PPQN + int(beat * PPQN), int(dur * PPQN), note, vel))

    # Sparse temple woodblock (single quiet tap every 2 bars)
    wood_notes: list[tuple[int, int, int, int]] = []
    for bar in (0, 2, 4, 6, 8):
        wood_notes.append((bar * beats_per_bar * PPQN, int(0.35 * PPQN), 64 if bar % 4 == 0 else 59, 46))

    stems = [
        {
            "name": "guqin_silk",
            "channel": 0,
            "program": 107,  # Koto (warm silk-string substitute shaped via EQ)
            "pan": 58,
            "cc_vol": 112,
            "reverb": 78,
            "chorus": 8,
            "gain": 1.05,
            "ffmpeg_af": "highpass=f=85,lowpass=f=2200,aecho=0.8:0.86:190|380:0.18|0.09",
            "notes": repeat_notes_two_cycles(guqin_notes, loop_ticks),
        },
        {
            "name": "guqin_harm",
            "channel": 1,
            "program": 107,
            "pan": 76,
            "cc_vol": 84,
            "reverb": 92,
            "chorus": 12,
            "gain": 0.58,
            "ffmpeg_af": "highpass=f=320,lowpass=f=3200,aecho=0.8:0.88:280|560:0.22|0.12",
            "notes": repeat_notes_two_cycles(harm_notes, loop_ticks),
        },
        {
            "name": "xiao_breath",
            "channel": 2,
            "program": 77,  # Shakuhachi / Xiao breath tone
            "pan": 50,
            "cc_vol": 96,
            "reverb": 90,
            "chorus": 10,
            "gain": 0.72,
            "ffmpeg_af": "highpass=f=180,lowpass=f=2400,aecho=0.8:0.88:240|520:0.24|0.12",
            "notes": repeat_notes_two_cycles(xiao_notes, loop_ticks),
        },
        {
            "name": "temple_wood",
            "channel": 3,
            "program": 115,  # Woodblock
            "pan": 70,
            "cc_vol": 68,
            "reverb": 72,
            "chorus": 0,
            "gain": 0.36,
            "ffmpeg_af": "bandpass=f=760:w=420,aecho=0.8:0.86:310:0.18",
            "notes": repeat_notes_two_cycles(wood_notes, loop_ticks),
        },
    ]
    return bpm, loop_sec, 4, 2, stems


def compose_western_observatory() -> tuple[float, float, int, int, list[dict]]:
    """
    《子夜天文台 · Western Observatory Nocturne》
    68 BPM, 16 bars in 3/4 waltz pulse (~42.353 s loop), F Lydian (F, G, A, B, C, D, E).
    ZERO guzheng / koto / shakuhachi / Eastern chime.
    """
    bpm = 68.0
    bars = 16
    beats_per_bar = 3
    loop_beats = bars * beats_per_bar
    loop_ticks = loop_beats * PPQN
    loop_sec = loop_beats * (60.0 / bpm)

    # F Lydian waltz progression (Fmaj7 - G/F - Em7 - Am7 - Fmaj7 - G6 - Dm9 - Cmaj7) × 2
    chords = [
        (41, [53, 60, 64, 69]),  # Fmaj7
        (41, [55, 59, 62, 67]),  # G/F
        (40, [55, 59, 62, 64]),  # Em7
        (45, [57, 60, 64, 67]),  # Am7
        (41, [53, 60, 64, 71]),  # Fmaj7(#11)
        (43, [55, 59, 64, 67]),  # G6
        (38, [53, 57, 60, 64]),  # Dm9
        (48, [55, 60, 64, 67]),  # Cmaj7
    ] * 2

    harp_notes: list[tuple[int, int, int, int]] = []
    piano_notes: list[tuple[int, int, int, int]] = []
    horn_notes: list[tuple[int, int, int, int]] = []
    clarinet_notes: list[tuple[int, int, int, int]] = []
    bass_notes: list[tuple[int, int, int, int]] = []

    for bar, (root, tones) in enumerate(chords):
        base = bar * beats_per_bar * PPQN
        # Bass: warm low root on beat 1 of each 3/4 bar
        bass_notes.append((base, int(2.7 * PPQN), root, 68))

        # Harp: luminous 3/4 arpeggio cradle
        harp_pat = [0, 1, 2, 3, 2, 1]
        for step, idx in enumerate(harp_pat):
            harp_notes.append((
                base + int(step * 0.5 * PPQN),
                int(1.2 * PPQN),
                tones[idx] + (12 if step == 3 else 0),
                52 + (8 if step == 0 else 0),
            ))

        # Felted piano: delicate nocturnal chords / right-hand sparkle
        if bar % 2 == 0:
            piano_notes.append((base, int(2.6 * PPQN), tones[1], 52))
            piano_notes.append((base, int(2.6 * PPQN), tones[2], 50))
            piano_notes.append((base + int(1.0 * PPQN), int(1.7 * PPQN), tones[3] + 12, 58))
        else:
            piano_notes.append((base + int(0.5 * PPQN), int(2.0 * PPQN), tones[2] + 12, 54))
            piano_notes.append((base + int(2.0 * PPQN), int(1.0 * PPQN), tones[0] + 12, 48))

        # French horn: distant noble sustained fifths
        if bar in (0, 4, 8, 12):
            horn_notes.append((base, int(5.4 * PPQN), root + 12, 56))
            horn_notes.append((base + int(1.5 * PPQN), int(4.2 * PPQN), root + 19, 46))

    # Clarinet: lyric Lydian chamber melody floating across bars
    melody = [
        (2, 0.0, 2.0, 71, 60),
        (2, 2.0, 1.0, 69, 54),
        (3, 0.0, 2.5, 67, 56),
        (5, 0.0, 1.5, 74, 58),
        (5, 1.5, 1.5, 72, 54),
        (6, 0.0, 2.6, 69, 56),
        (10, 0.0, 1.5, 76, 58),
        (10, 1.5, 1.5, 74, 54),
        (11, 0.0, 2.8, 71, 56),
        (13, 0.0, 2.0, 69, 54),
        (14, 0.0, 2.5, 67, 52),
        (15, 0.0, 2.8, 64, 48),
    ]
    for bar, beat, dur, note, vel in melody:
        clarinet_notes.append((bar * beats_per_bar * PPQN + int(beat * PPQN), int(dur * PPQN), note, vel))

    stems = [
        {
            "name": "harp_waltz",
            "channel": 0,
            "program": 46,  # Orchestral Harp
            "pan": 46,
            "cc_vol": 96,
            "reverb": 78,
            "chorus": 18,
            "gain": 0.78,
            "ffmpeg_af": "highpass=f=130,lowpass=f=5200,aecho=0.8:0.86:210:0.16",
            "notes": repeat_notes_two_cycles(harp_notes, loop_ticks),
        },
        {
            "name": "felted_piano",
            "channel": 1,
            "program": 0,  # Acoustic Grand Piano (lowpass-felted)
            "pan": 72,
            "cc_vol": 92,
            "reverb": 82,
            "chorus": 14,
            "gain": 0.72,
            "ffmpeg_af": "highpass=f=100,lowpass=f=2400,aecho=0.8:0.86:260:0.18",
            "notes": repeat_notes_two_cycles(piano_notes, loop_ticks),
        },
        {
            "name": "french_horn",
            "channel": 2,
            "program": 60,  # French Horn
            "pan": 58,
            "cc_vol": 84,
            "reverb": 88,
            "chorus": 14,
            "gain": 0.56,
            "ffmpeg_af": "highpass=f=110,lowpass=f=1800,aecho=0.8:0.88:320:0.20",
            "notes": repeat_notes_two_cycles(horn_notes, loop_ticks),
        },
        {
            "name": "clarinet_line",
            "channel": 3,
            "program": 71,  # Clarinet
            "pan": 66,
            "cc_vol": 88,
            "reverb": 82,
            "chorus": 12,
            "gain": 0.62,
            "ffmpeg_af": "highpass=f=180,lowpass=f=3400,aecho=0.8:0.86:240:0.16",
            "notes": repeat_notes_two_cycles(clarinet_notes, loop_ticks),
        },
        {
            "name": "warm_bass",
            "channel": 4,
            "program": 43,  # Contrabass
            "pan": 64,
            "cc_vol": 88,
            "reverb": 46,
            "chorus": 6,
            "gain": 0.64,
            "ffmpeg_af": "highpass=f=42,lowpass=f=360",
            "notes": repeat_notes_two_cycles(bass_notes, loop_ticks),
        },
    ]
    return bpm, loop_sec, 3, 2, stems


def read_wav_stereo_float(path: Path) -> tuple[array.array, array.array]:
    with wave.open(str(path), "rb") as wf:
        ch = wf.getnchannels()
        sw = wf.getsampwidth()
        n = wf.getnframes()
        raw = wf.readframes(n)
    assert sw == 2, f"Expected 16-bit WAV, got {sw*8}-bit"
    pcm = array.array("h")
    pcm.frombytes(raw)
    if ch == 1:
        sL = array.array("d", (x / 32768.0 for x in pcm))
        sR = array.array("d", sL)
    else:
        sL = array.array("d", (pcm[i] / 32768.0 for i in range(0, len(pcm), ch)))
        sR = array.array("d", (pcm[i + 1] / 32768.0 for i in range(0, len(pcm), ch)))
    return sL, sR


def write_wav_stereo_16(path: Path, sL: array.array, sR: array.array) -> None:
    n = min(len(sL), len(sR))
    pcm = array.array("h", [0] * (n * 2))
    for i in range(n):
        pcm[2 * i] = max(-32767, min(32767, int(round(sL[i] * 32767.0))))
        pcm[2 * i + 1] = max(-32767, min(32767, int(round(sR[i] * 32767.0))))
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def render_track(
    track_id: str,
    bpm: float,
    loop_sec: float,
    ts_num: int,
    ts_den_pow: int,
    stems: list[dict],
    out_ogg: Path,
    fluidsynth_bin: str,
    soundfont_path: Path,
    vorbis_q: float = 3.2,
) -> None:
    env = os.environ.copy()
    fs_root = Path(fluidsynth_bin).resolve().parents[2]
    lib_dirs = [
        str(fs_root / "lib/x86_64-linux-gnu"),
        str(fs_root / "lib"),
        str(fs_root / "usr/lib/x86_64-linux-gnu"),
        "/tmp/audio_tools/root/usr/lib/x86_64-linux-gnu",
        "/tmp/audio_tools/root/lib/x86_64-linux-gnu",
    ]
    existing = [d for d in lib_dirs if Path(d).is_dir()]
    if existing:
        env["LD_LIBRARY_PATH"] = ":".join(existing + ([env["LD_LIBRARY_PATH"]] if env.get("LD_LIBRARY_PATH") else []))

    n_loop = int(round(loop_sec * SR))
    n_fade = int(round(0.010 * SR))  # 10ms circular seam crossfade
    total_sec = loop_sec * 2.0 + 3.0
    total_ticks = int(round(total_sec * (bpm / 60.0) * PPQN))

    sum_L = array.array("d", [0.0] * (2 * n_loop + n_fade + SR))
    sum_R = array.array("d", [0.0] * (2 * n_loop + n_fade + SR))

    with tempfile.TemporaryDirectory(prefix=f"fw_{track_id}_") as td:
        tmp_dir = Path(td)
        for stem in stems:
            mid_path = tmp_dir / f"{stem['name']}.mid"
            raw_wav = tmp_dir / f"{stem['name']}_raw.wav"
            fx_wav = tmp_dir / f"{stem['name']}_fx.wav"

            mid_path.write_bytes(build_midi_bytes(bpm, total_ticks, [stem], ts_num, ts_den_pow))
            subprocess.run(
                [
                    fluidsynth_bin,
                    "-ni", "-q",
                    "-F", str(raw_wav),
                    "-r", str(SR),
                    "-g", "0.75",
                    "-R", "1", "-C", "1",
                    str(soundfont_path),
                    str(mid_path),
                ],
                check=True,
                env=env,
                stdout=subprocess.DEVNULL,
            )
            af = stem.get("ffmpeg_af") or "anull"
            subprocess.run(
                [
                    "ffmpeg", "-y", "-v", "error",
                    "-i", str(raw_wav),
                    "-af", af,
                    "-ar", str(SR), "-ac", "2", "-sample_fmt", "s16",
                    str(fx_wav),
                ],
                check=True,
            )
            sL, sR = read_wav_stereo_float(fx_wav)
            gain = float(stem.get("gain", 1.0))
            lim = min(len(sum_L), len(sL))
            for i in range(lim):
                sum_L[i] += sL[i] * gain
                sum_R[i] += sR[i] * gain

        out_L = array.array("d", sum_L[n_loop : 2 * n_loop])
        out_R = array.array("d", sum_R[n_loop : 2 * n_loop])
        for i in range(n_fade):
            w = 0.5 * (1.0 - math.cos(math.pi * i / n_fade))
            tail_idx = 2 * n_loop + i
            if tail_idx < len(sum_L):
                out_L[i] = (1.0 - w) * sum_L[tail_idx] + w * out_L[i]
                out_R[i] = (1.0 - w) * sum_R[tail_idx] + w * out_R[i]

        peak = max(max(abs(x) for x in out_L), max(abs(x) for x in out_R), 1e-6)
        if peak > 0.85:
            sc = 0.85 / peak
            for i in range(n_loop):
                out_L[i] *= sc
                out_R[i] *= sc

        pre_wav = tmp_dir / f"{track_id}_loop.wav"
        write_wav_stereo_16(pre_wav, out_L, out_R)

        p1 = subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(pre_wav),
                "-af", "loudnorm=I=-16:TP=-1.8:LRA=11:print_format=json",
                "-f", "null", "-",
            ],
            capture_output=True, text=True, check=True,
        )
        m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", p1.stderr, re.S)
        assert m, f"Failed to parse loudnorm stats:\n{p1.stderr}"
        stats = json.loads(m.group(0))

        ln_filter = (
            f"loudnorm=I=-16:TP=-1.8:LRA=11:"
            f"measured_I={stats['input_i']}:"
            f"measured_LRA={stats['input_lra']}:"
            f"measured_TP={stats['input_tp']}:"
            f"measured_thresh={stats['input_thresh']}:"
            f"offset={stats['target_offset']}:linear=true"
        )

        out_ogg.parent.mkdir(parents=True, exist_ok=True)
        q = vorbis_q
        while q >= 1.2:
            subprocess.run(
                [
                    "ffmpeg", "-y", "-v", "error",
                    "-i", str(pre_wav),
                    "-af", ln_filter,
                    "-c:a", "libvorbis",
                    "-q:a", f"{q:.2f}",
                    "-ar", str(SR),
                    str(out_ogg),
                ],
                check=True,
            )
            if out_ogg.stat().st_size <= 585 * 1024:
                break
            q -= 0.4

        sz = out_ogg.stat().st_size
        print(
            f"[OK] {track_id}: {loop_sec:.2f}s @ {bpm:.0f} BPM -> {out_ogg} "
            f"({sz / 1024:.1f} KB, q={q:.2f}, in_I={stats['input_i']}, TP={stats['input_tp']})"
        )


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--fluidsynth",
        default=shutil.which("fluidsynth") or "/tmp/audio_tools/root/usr/bin/fluidsynth",
    )
    ap.add_argument(
        "--soundfont",
        default="/tmp/audio_tools/root/usr/share/sounds/sf3/FluidR3Mono_GM.sf3",
    )
    ap.add_argument("--out-dir", default="public/audio")
    ap.add_argument("--quality", type=float, default=3.2)
    args = ap.parse_args()

    sf = Path(args.soundfont)
    if not Path(args.fluidsynth).exists():
        print(f"Missing fluidsynth binary: {args.fluidsynth}", file=sys.stderr)
        return 1
    if not sf.exists():
        print(f"Missing soundfont file: {sf}", file=sys.stderr)
        return 1

    out_dir = Path(args.out_dir)

    bpm_s, sec_s, num_s, den_s, stems_s = compose_sinic_guqin()
    render_track(
        "bgm_sinic_guqin", bpm_s, sec_s, num_s, den_s, stems_s,
        out_dir / "bgm_sinic_guqin.ogg", args.fluidsynth, sf, args.quality,
    )

    bpm_w, sec_w, num_w, den_w, stems_w = compose_western_observatory()
    render_track(
        "bgm_western_observatory", bpm_w, sec_w, num_w, den_w, stems_w,
        out_dir / "bgm_western_observatory.ogg", args.fluidsynth, sf, args.quality,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
