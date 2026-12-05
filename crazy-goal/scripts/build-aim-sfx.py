"""
Synthesizes the sound of pulling back before a shot: a build-up that is soft but exciting and clearly musical, with
no noise and no drone (a sustained swell with air under it sounded like a vacuum cleaner).

    python scripts/build-aim-sfx.py                      # writes the game's sound (the drums)
    python scripts/build-aim-sfx.py bloop                # puts another voice in the game
    python scripts/build-aim-sfx.py --all <folder>       # writes every voice there, to listen and compare

The game's file is assets/sfx/aim charge.mp3 (mono, 44.1 kHz). Our own sounds, made from sine waves, so they need no
licence. Requires numpy, and ffmpeg (with libmp3lame) on PATH.
"""
import os
import subprocess
import sys

import numpy as np

RATE = 44100
GAME_FILE = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sfx', 'aim charge.mp3')
# The loudest sample, in dB below full scale. The sound the game had at first peaked at -4 dB and played twice over.
PEAK_DB = -15


def note(freq, length, decay, partials):
    """A struck note: each partial (ratio, level, how much faster it dies) fades out on its own."""
    t = np.arange(int(RATE * length)) / RATE
    wave = sum(level * np.sin(2 * np.pi * freq * ratio * t) * np.exp(-t * faster / decay) for ratio, level, faster in partials)
    # A few milliseconds in and out, so nothing clicks.
    attack = np.clip(t / 0.006, 0, 1)
    release = np.clip((length - t) / 0.03, 0, 1)
    return wave * attack * release


def place(parts, length):
    """Mixes (start seconds, wave) pairs into one buffer."""
    out = np.zeros(int(RATE * length))
    for start, wave in parts:
        i = int(RATE * start)
        n = min(wave.size, out.size - i)
        out[i:i + n] += wave[:n]
    return out


def kalimba():
    """Three mellow thumb-piano notes going up: C, E, G."""
    voice = [(1.0, 1.0, 1.0), (2.0, 0.12, 2.5), (5.4, 0.03, 6.0)]
    return place([(0.00, note(523.25, 0.40, 0.13, voice)),
                  (0.085, 0.9 * note(659.25, 0.40, 0.13, voice)),
                  (0.17, 0.85 * note(783.99, 0.50, 0.17, voice))], 0.70)


def bloop():
    """One round water drop that slides up an octave."""
    t = np.arange(int(RATE * 0.22)) / RATE
    freq = 330 * 2 ** np.clip(t / 0.14, 0, 1)
    wave = np.sin(2 * np.pi * np.cumsum(freq) / RATE)
    return wave * np.clip(t / 0.01, 0, 1) * np.exp(-t / 0.075) * np.clip((0.22 - t) / 0.03, 0, 1)


def marimba():
    """Two warm wooden notes, a fifth apart."""
    voice = [(1.0, 1.0, 1.0), (3.9, 0.10, 5.0)]
    return place([(0.00, note(392.00, 0.35, 0.10, voice)),
                  (0.11, 0.85 * note(587.33, 0.45, 0.14, voice))], 0.60)


BELL = [(1.0, 1.0, 1.0), (2.0, 0.28, 1.8), (3.0, 0.09, 3.0)]
# A pentatonic climb over two octaves, from C4 to A5.
CLIMB = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00]
# The gaps between the notes shrink, so the climb hurries towards the top.
GAPS = [0.160, 0.150, 0.138, 0.124, 0.112, 0.100, 0.090, 0.082, 0.076, 0.072]


def finale(at):
    """The bright chord at the top: C, E and G, ringing out."""
    return [(at + i * 0.018, 0.62 * note(freq, 0.80, 0.26, BELL)) for i, freq in enumerate((1046.50, 1318.51, 1567.98))]


def rise():
    """Mallet notes racing up two octaves over a quickening low heartbeat, into a bright chord."""
    parts, at = [], 0.0
    for i, (freq, gap) in enumerate(zip(CLIMB, GAPS)):
        parts.append((at, (0.5 + 0.05 * i) * note(freq, 0.34, 0.11, BELL)))
        at += gap
    for beat, level in ((0.00, 0.55), (0.31, 0.6), (0.57, 0.68), (0.78, 0.76), (0.95, 0.84)):
        parts.append((beat, level * note(98.0, 0.20, 0.06, [(1.0, 1.0, 1.0), (2.0, 0.2, 2.0)])))
    return place(parts + finale(at), at + 0.86)


def drums():
    """Soft toms rolling faster and higher, into the chord."""
    def tom(freq):
        t = np.arange(int(RATE * 0.18)) / RATE
        glide = freq * (1 + 0.6 * np.exp(-t / 0.018))
        return np.sin(2 * np.pi * np.cumsum(glide) / RATE) * np.clip(t / 0.004, 0, 1) * np.exp(-t / 0.055) * np.clip((0.18 - t) / 0.02, 0, 1)

    parts, at, gap = [], 0.0, 0.17
    for i in range(14):
        parts.append((at, (0.55 + 0.03 * i) * tom(110 * 2 ** (i / 9))))
        at += gap
        gap = max(0.055, gap * 0.87)
    return place(parts + finale(at), at + 0.86)


def arcade():
    """A video-game power-up: quick little triads stepping up, into the chord."""
    voice = [(1.0, 1.0, 1.0), (3.0, 0.22, 1.2), (5.0, 0.07, 1.5)]
    parts, at = [], 0.0
    for step in range(7):
        root = 261.63 * 2 ** (step * 2 / 12)
        for k, ratio in enumerate((1.0, 1.26, 1.5)):
            parts.append((at + k * 0.045, (0.45 + 0.05 * step) * note(root * ratio, 0.14, 0.05, voice)))
        at += 0.17 - step * 0.01
    return place(parts + finale(at), at + 0.86)


VOICES = {'rise': rise, 'drums': drums, 'arcade': arcade, 'kalimba': kalimba, 'bloop': bloop, 'marimba': marimba}


def write(sound, path):
    sound = sound * (10 ** (PEAK_DB / 20) / np.abs(sound).max())
    pcm = (sound * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', 'pipe:0',
                    '-c:a', 'libmp3lame', '-b:a', '96k', path], input=pcm, check=True)
    print('wrote', path, os.path.getsize(path), 'bytes')


if len(sys.argv) > 2 and sys.argv[1] == '--all':
    for name, voice in VOICES.items():
        write(voice(), os.path.join(sys.argv[2], f'charge-{name}.mp3'))
else:
    write(VOICES[sys.argv[1] if len(sys.argv) > 1 else 'drums'](), GAME_FILE)
