"""Render the original score & gallery locally. Requires NumPy, SciPy and ffmpeg."""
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


def gallery():
    # Sliding vowel formants on independent, slightly unsteady glottal pulses.
    # Each voice opens from a narrow 'ee' into a long shouted 'ah'.
    mix = np.zeros((len(clock(2.45)), 2))
    for i in range(76):
        start = int(rate * rng.uniform(0, .43 if i > 5 else .08))
        t = clock(rng.uniform(.82, 1.94))
        pitch = rng.uniform(145, 350)
        hz = pitch * np.interp(t, [0, .16, .43, 2], [.7, 1.23, 1.12, .75])
        phase = np.cumsum(tau / rate * hz * (1 + .035 * np.sin(t * rng.uniform(19, 40))
                                             + .042 * rng.standard_normal(len(t))))
        opening = np.clip((t - .036) / .14, 0, 1)
        size = rng.uniform(.92, 1.23)
        vocal = 0
        for partial in range(1, 18):
            f = hz * partial
            weight = sum(level * np.exp(-((f - size * (a + opening * (b-a))) / width)**2)
                         for a, b, width, level in [(360, 820, 146, 1), (2210, 1460, 222, .8),
                                                    (2940, 2700, 286, .57)])
            vocal += np.sin(phase * partial) * (.09 + weight) / partial**.57
        vocal += .095 * noise(t, 590, 3460)
        pan = rng.uniform(.08, 1.49)
        envelope = np.minimum(t * 14, 1) * (1 - (t / t[-1])**1.6)**1.5
        mix[start:start+len(t)] += (np.tanh(vocal * 2) * envelope)[:, None] * [
            np.cos(pan), np.sin(pan)]
    for c in range(2):
        t = clock(.52)
        echo = noise(t, 200, 6700) * np.exp(-t * 9) * .018
        mix[:, c] += signal.fftconvolve(mix[:, c], echo)[:len(mix)]
    master("roar", mix)


# "Sunday Doubles" • 120 bpm • 32 bars. All offsets in quarter notes.
beat = .5
mix = np.zeros((rate * 64, 2))
send = np.zeros_like(mix)


def add(audio, when, volume, pan=0, space=0):
    start = round((when * beat + rng.uniform(-.003, .003)) * rate) % len(mix)
    samples = (audio * volume)[:, None] * np.sqrt([1 - pan, 1 + pan])
    end = min(start + len(samples), len(mix))
    for bus, factor in [(mix, 1), (send, space)]:
        if factor:
            bus[start:end] += samples[:end-start] * factor
            bus[:len(samples)-(end-start)] += samples[end-start:] * factor


def note(instrument, n, when, length, level, pan=0):
    dur = length * beat
    decay = {"bass": .04, "tines": .21, "pluck": .12, "lead": .15}[instrument]
    t = clock(dur + decay * 6)
    w = tau * 440 * 2**((n-69)/12)
    phase = w * t
    env = np.exp(-np.maximum(t - dur, 0) / decay)
    if instrument == "bass":
        phase += .17 * (1 - np.exp(-t*74))
        wave = np.tanh(np.sin(phase) * 1.52 + np.sin(phase * 2) * .47 +
                       np.exp(-t*7) * (.32*np.sin(phase*3) + .26*np.sin(phase*5)))
        add(wave * env * np.minimum(t*320, 1) * np.exp(-t*1.35), when, level)
    elif instrument == "tines":
        fm = np.sin(phase * 3.002) * (.28 * np.exp(-t*3) + .77*np.exp(-t*25))
        wave = np.sin(phase + fm) + .39 * np.sin(phase*1.002 + .4) + .23*np.sin(phase*2)
        add(wave * env * np.minimum(t*240, 1) * np.exp(-t*1.9), when, level, pan, .26)
    elif instrument == "pluck":
        wave = sum(np.sin(phase * h) * np.exp(-t*(5+h*2)) / h**.82 for h in range(1, 9))
        add(wave * env * np.minimum(t*540, 1), when, level, pan, .32)
    else:
        # Slightly scooped reed in unison with a much softer, wide double.
        phase += w * (.0012 * np.exp(-t*44) + .00013*np.sin(t*33)*np.minimum(t*4, 1))
        for detune, side, gain in [(1, -.12, 1), (1.005, .35, .46)]:
            ph = phase * detune
            wave = np.sin(ph + .62*np.sin(ph) + .15*np.sin(ph*3)) + .25*np.sin(ph*2)
            wave = (wave - np.mean(wave)) * env * (1-np.exp(-t*71)) * np.exp(-t*1.45)
            add(wave, when, level * gain, side, .46)
            add(wave, when + .75, level * gain * .19, -side*2, .53)


def kit(start, bar, bridge):
    positions = [0, 1.53, 2.53] if bar % 2 == 0 else [0, .78, 2, 3.53]
    for pos in positions:
        t = clock(.42)
        kick = np.sin(tau*(52*t + 2.5*(1-np.exp(-t*39)))) * np.exp(-t*12)
        kick += .32 * noise(t, 1600, 5800) * np.exp(-t*245)
        add(np.tanh(kick * 1.6), start+pos, .75 if pos == 0 else .6)
    for pos, vol in [(1.02, .53), (3.015, .59), (2.77, .12 if bar % 2 else 0)]:
        t = clock(.34)
        wire = noise(t, 920, 9900)
        snap = sum(np.exp(-np.maximum(0, t-j)*53) * (t>j) for j in [0,.009,.021])
        snare = .5*wire*(snap + np.exp(-t*16)) + np.sin(t*1250)*np.exp(-t*32)
        add(snare, start+pos, vol * (.54 if bridge else 1), -.06, .37)
    for i in range(16):
        if bridge and i%2: continue
        t = clock(.48)
        decay = 14 if i == 14 and bar%2 else 44 if i%4 == 2 else 91
        hat = noise(t, 7100, 14100)*np.exp(-t*decay)
        add(hat, start + i/4 + .026*(i%2), [.14,.08,.21,.06][i%4], .3 if i%2 else -.32, .1)
    if bar%8 == 0:
        t = clock(2.2)
        add(noise(t, 4800, 14000)*np.exp(-t*2.8), start, .18, .44, .6)
    if bar%8 == 7:
        for i in range(3):
            t = clock(.4)
            add(np.sin((1020-i*183)*t + 1.4*(1-np.exp(-t*32)))*np.exp(-t*16)
                + .25*noise(t, 410, 4000)*np.exp(-t*55), start+3.29+i*.25, .35, .5-i*.5, .4)


# Root, keyboard voicing, bass pickup into the next chord.
A = [(38,[57,61,64,66],37), (35,[57,61,62,66],33), (31,[54,57,59,62],32),
     (33,[55,59,62,64],37), (38,[54,57,61,64],37), (35,[54,57,61,62],33),
     (40,[55,59,62,66],32), (33,[55,59,61,64],37)]
B = [(31,[54,57,59,62],33), (33,[55,59,62,64],35), (30,[52,57,61,66],34),
     (35,[54,57,61,62],33), (31,[54,57,59,62],37), (38,[54,57,61,64],42),
     (40,[55,59,62,66],35), (33,[55,59,61,64],37)]
hook = [
    [(0,69,.65),(.79,73,.19),(1.04,74,.38),(1.54,78,1),(3.28,76,.2),(3.54,74,.36)],
    [(0,73,.85),(1.28,69,.17),(1.54,66,.8),(3.03,69,.28),(3.56,73,.33)],
    [(0,71,.5),(.8,69,.2),(1,67,.3),(1.54,66,.8),(2.79,64,.48)],
    [(.54,64,.37),(1,69,.4),(1.54,73,1.05)],
    [(.5,69,.28),(1,74,.29),(1.54,78,.39),(2,81,.85),(3.27,78,.38)],
    [(0,76,.86),(1.29,74,.21),(1.54,73,.8),(2.78,69,.36),(3.54,66,.27)],
    [(0,67,.4),(.54,71,.38),(1.04,74,.38),(1.54,78,.38),(2,76,1.33)],
    [(0,74,.76),(1.04,73,.33),(1.54,69,1.31)]]

for bar, (root, chord, pickup) in enumerate(A+A+B+A):
    start = bar*4
    bridge = 16 <= bar < 20
    kit(start, bar, bridge)
    bass = [(0,0,.66),(.79,12,.19),(1.54,7,.4),(2,12,.36),(2.54,0,.69)]
    if bar%2: bass = [(0,0,.93),(1.54,7,.29),(2,0,.64),(2.79,12,.28)]
    for pos, interval, length in bass:
        if bridge and interval == 12: continue
        note("bass", root+interval, start+pos, length, .45 if interval != 12 else .32)
    note("bass", pickup, start+3.54, .32, .31)
    rhythm = [(0,1.17), (1.54,.37),(2.78,.64)] if bar%2 == 0 else [(0,.74),(1.28,.29),(2,1.28)]
    if bridge: rhythm = [(0,2.68),(3.54,.36)]
    for pos, length in rhythm:
        for i, n in enumerate(chord):
            note("tines", n, start+pos+i*.014, length, .117, -.56+i*.29)
    for i, pos in enumerate([.53,1.78,2.53,3.28,3.55]):
        if bridge or bar in [7,15,31]: continue
        note("pluck", chord[(bar+i)%4]+12, start+pos, .21, .108, .52*(-1)**i)
    if bar < 8 or bar >= 24:
        for pos, n, length in hook[bar%8]:
            note("lead", n, start+pos, length, .169)
            if bar >= 24 and length > .6:
                note("tines", n-12, start+pos, length, .096, -.42)
    elif bar%2 or bar>=20:
        for i, idx in enumerate([1,2,3,2,0]):
            note("tines", chord[idx]+12, start+[.55,1,1.54,2.78,3.53][i], .4, .128, .23)

# Circular convolution preserves the room tails across the loop point.
for c in range(2):
    t = clock(1.6)
    room = noise(t, 340, 6850) * np.exp(-t*4.9) * .018 * (t>.026)
    tail = signal.fftconvolve(send[:,c], room)
    mix[:,c] += tail[:len(mix)]
    mix[:len(tail)-len(mix),c] += tail[len(mix):]
master("sunday-doubles", mix)
gallery()
