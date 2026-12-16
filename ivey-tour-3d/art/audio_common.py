from pathlib import Path
from subprocess import run
import numpy as np
from scipy import signal

OUT = Path(__file__).resolve().parents[1] / "public" / "audio"
OUT.mkdir(exist_ok=True)
rate = 32000
rng = np.random.default_rng(301)
tau = 2 * np.pi


def clock(duration):
    return np.arange(round(duration * rate)) / rate


def noise(t, low, high):
    sos = signal.butter(2, (low, high), fs=rate, btype="bandpass", output="sos")
    return signal.sosfilt(sos, rng.normal(size=len(t)))


def master(name, mix):
    mix = np.tanh(1.42 * mix / np.max(abs(mix))) * .94
    run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(rate),
         "-ac", "2", "-i", "-", "-c:a", "libmp3lame", "-b:a", "112k",
         str(OUT / (name + ".mp3"))], input=mix.astype("<f4").tobytes(), check=True)
