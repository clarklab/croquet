"""Render three stereo gallery calls with NumPy, SciPy and ffmpeg."""
import numpy as np
from scipy import signal
from audio_common import clock, master, noise, rate, rng, tau

# Fractional time, relative pitch and the first three vocal resonances in Hz.
calls = {
    "woo": [
        (0, .76, 310, 740, 2150), (.15, 1.54, 460, 890, 2480),
        (.34, 1.78, 405, 860, 2540), (.69, 1.47, 365, 790, 2460),
        (1, .91, 330, 710, 2200)],
    "hey": [
        (0, .83, 520, 1420, 2530), (.18, 1.29, 740, 1700, 2710),
        (.42, 1.22, 645, 1980, 2790), (.69, 1.04, 443, 2330, 3020),
        (1, .77, 330, 2510, 3080)],
    "oh": [
        (0, .68, 485, 1050, 2480), (.22, .92, 620, 1110, 2480),
        (.62, 1.08, 540, 890, 2380), (1, 1.38, 380, 810, 2270)],
    "yeah": [
        (0, .81, 310, 2460, 3050), (.11, 1.21, 360, 2380, 2930),
        (.21, 1.46, 840, 1510, 2710), (.49, 1.33, 900, 1450, 2680),
        (1, .88, 734, 1320, 2500)],
}


def voice(word, duration, pitch, size):
    t = clock(duration)
    u = t / duration
    keys = np.array(calls[word]).T
    contour, *bands = (np.interp(u, keys[0], key) for key in keys[1:])
    hz = pitch * contour * (1 + .035 * np.sin(t * rng.uniform(22, 40)))
    phase = np.cumsum(tau * hz / rate * (1 + rng.normal(0, .037, len(t))))
    vocal = 0
    for h in range(1, 17):
        f = hz * h
        weight = sum(amp * np.exp(-((f - size * band) / width)**2)
                     for band, width, amp in zip(bands, [150, 220, 295], [1, .8, .46]))
        vocal += np.sin(h * phase) * (.05 + weight) / h**.57
    breath = noise(t, 530, 3800)
    if word == "hey":
        onset = np.clip((t - .036) * 33, 0, 1)
        vocal = vocal * onset + .51 * breath * (1 - onset)
    env = np.minimum(t * 29, 1) * (1 - u**1.8)**1.4
    return np.tanh(2 * (vocal + .08 * breath)) * env


def add(mix, sound, when, pan):
    start = round(rate * when)
    dest = mix[start:start+len(sound)]
    dest += sound[:len(dest), None] * np.sqrt([1 - pan, 1 + pan])


def gallery(name, parts):
    mix = np.zeros((len(clock(2.45)), 2))
    for i in range(64):
        pan = rng.uniform(-.98, .98)
        pitch = rng.uniform(148, 336)
        size = rng.uniform(.94, 1.2)
        for word, start, spread, duration, tone in parts:
            delay = start + rng.uniform(0, spread * (.21 if i < 6 else 1))
            sound = voice(word, duration * rng.uniform(.76, 1.17), pitch * tone, size)
            add(mix, sound, delay, pan)
    if name == "whoop":
        # Solo whistles from opposite sides of the lawn.
        for start, pitch, pan in [(.29, 1650, -.73), (.67, 1890, .81)]:
            t = clock(.86)
            hz = pitch * np.interp(t, [0, .13, .31, .86], [.8, 1.27, 1.23, .76])
            phase = np.cumsum(tau * hz * (1 + .014*np.sin(61*t)) / rate)
            add(mix, np.sin(phase) * np.sin(np.pi*t/.86)**2, start, pan)
    if name == "chant":
        for beat in [.097, .626]:
            t = clock(.29)
            add(mix, 3*np.sin(460*t + 7*(1-np.exp(-40*t)))*np.exp(-16*t), beat, 0)
            for _ in range(17):
                clap = noise(t, 690, 8600) * np.exp(-39*t)
                add(mix, 2*clap, beat + rng.uniform(0, .06), rng.uniform(-1, 1))
    for channel in mix.T:
        t = clock(.6)
        echo = noise(t, 225, 6900) * np.exp(-t * 8) * .021 * (t > .028)
        channel += signal.fftconvolve(channel, echo)[:len(channel)]
    mix[-3200:] *= np.linspace(1, 0, 3200)[:, None]
    master(name, mix)


gallery("whoop", [("woo", 0, .48, 1.56, 1.14), ("woo", .78, .48, .89, 1.31)])
gallery("chant", [("hey", 0, .086, .47, .96), ("hey", .52, .12, 1.18, 1.13)])
gallery("oh-yeah", [("oh", 0, .13, .61, .89), ("yeah", .47, .23, 1.47, 1.02)])
