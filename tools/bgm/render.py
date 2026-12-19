"""こもれびの小径を物理モデリングで合成し、継ぎ目なくループするMP3に書き出す。

    pip install numpy scipy numba soundfile lameenc pyloudnorm
    python tools/bgm/render.py [--preview 解析用フォルダ]

ギター: 弦ごとの導波管モデル（2方向の振動・フレットで変わる減衰・指の位置）＋胴鳴り
木琴:   音板のモード合成（3倍音の調律・共鳴管・マレットの硬さ）
部屋:   合成したステレオ残響（帯域ごとの残響時間）
ファイルの前後には同じ曲の続きを PAD 秒ずつ入れてある。MP3のエンコーダ遅延で
数十ミリ秒ずれても、loopStart=PAD, loopEnd=PAD+ループ長 の区間は必ず1周ぶんの連続した音になる。
"""
import argparse
import json
import math
import os
import sys
from pathlib import Path

import numpy as np
import numba
import soundfile as sf
import lameenc
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d

sys.path.insert(0, str(Path(__file__).resolve().parent))
import score  # noqa: E402

FS = 48000
PAD = 1.0
ROOT = Path(__file__).resolve().parents[2]
NAME = 'komorebi-path'


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


# ---------------------------------------------------------------- 共通 ----
def add_circ(buf, x, start):
    n_loop = buf.shape[-1]
    s = start % n_loop
    off = 0
    while off < x.shape[-1]:
        k = min(x.shape[-1] - off, n_loop - s)
        buf[..., s:s + k] += x[..., off:off + k]
        off += k
        s = 0


def circ_conv(x, h):
    n = x.shape[-1]
    ext = np.concatenate([x[-len(h):], x])
    return signal.oaconvolve(ext, h)[len(h):len(h) + n]


def circ_sos(x, sos):
    ext = np.concatenate([x, x], axis=-1)
    return signal.sosfilt(sos, ext, axis=-1)[..., x.shape[-1]:]


def biquad(kind, f, q=0.707, gain=0.0):
    a_ = 10 ** (gain / 40)
    w = 2 * math.pi * f / FS
    cw, sw = math.cos(w), math.sin(w)
    alpha = sw / (2 * q)
    if kind == 'lp':
        b = [(1 - cw) / 2, 1 - cw, (1 - cw) / 2]; a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == 'hp':
        b = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2]; a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == 'peak':
        b = [1 + alpha * a_, -2 * cw, 1 - alpha * a_]; a = [1 + alpha / a_, -2 * cw, 1 - alpha / a_]
    elif kind == 'hs':
        sq = 2 * math.sqrt(a_) * alpha
        b = [a_ * ((a_ + 1) + (a_ - 1) * cw + sq), -2 * a_ * ((a_ - 1) + (a_ + 1) * cw), a_ * ((a_ + 1) + (a_ - 1) * cw - sq)]
        a = [(a_ + 1) - (a_ - 1) * cw + sq, 2 * ((a_ - 1) - (a_ + 1) * cw), (a_ + 1) - (a_ - 1) * cw - sq]
    elif kind == 'ls':
        sq = 2 * math.sqrt(a_) * alpha
        b = [a_ * ((a_ + 1) - (a_ - 1) * cw + sq), 2 * a_ * ((a_ - 1) - (a_ + 1) * cw), a_ * ((a_ + 1) - (a_ - 1) * cw - sq)]
        a = [(a_ + 1) + (a_ - 1) * cw + sq, -2 * ((a_ - 1) + (a_ + 1) * cw), (a_ + 1) + (a_ - 1) * cw - sq]
    else:
        raise ValueError(kind)
    return np.array([[b[0] / a[0], b[1] / a[0], b[2] / a[0], 1.0, a[1] / a[0], a[2] / a[0]]])


def chain(*sections):
    return np.vstack(sections)


def rms(x):
    return float(np.sqrt(np.mean(np.square(x))))


def pan_gains(p):
    ang = (p + 1) * math.pi / 4
    return math.cos(ang), math.sin(ang)


# ------------------------------------------------------------- ギター ----
@numba.njit(cache=True)
def waveguide(exc, n_total, length, eta, g, a, n_damp, g2, a2):
    out = np.zeros(n_total)
    buf = np.zeros(length)
    idx = 0
    lp = 0.0
    apx = 0.0
    apy = 0.0
    ne = exc.shape[0]
    for n in range(n_total):
        v = buf[idx]
        if n < n_damp:
            lp = g * (1.0 + a) * v - a * lp
        else:
            lp = g2 * (1.0 + a2) * v - a2 * lp
        ap = eta * lp + apx - eta * apy
        apx = lp
        apy = ap
        y = ap
        if n < ne:
            y += exc[n]
        buf[idx] = y
        out[n] = y
        idx += 1
        if idx >= length:
            idx = 0
    return out


def loss_filter(f0, t60_low, t60_high, f_high):
    """基音での残響時間と高域の残響時間から、1周ごとのゲイン g と一次ローパス係数 a を決める。"""
    w0 = 2 * math.pi * f0 / FS
    wh = 2 * math.pi * min(f_high, 0.42 * FS) / FS
    g0 = 10 ** (-3 / (t60_low * f0))
    gh = 10 ** (-3 / (t60_high * f0))
    target = gh / g0

    def ratio(a):
        return abs(1 + a * np.exp(-1j * w0)) / abs(1 + a * np.exp(-1j * wh))

    lo, hi = -0.98, 0.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if ratio(mid) > target:
            hi = mid
        else:
            lo = mid
    a = (lo + hi) / 2
    g = g0 * abs(1 + a * np.exp(-1j * w0)) / (1 + a)
    return g, a


def tuning(f0, a):
    """一次ローパスとオールパスの位相遅れを差し引いて、遅延線の長さとオールパス係数を決める。"""
    w0 = 2 * math.pi * f0 / FS
    tau_lp = np.angle(1 + a * np.exp(-1j * w0)) / w0
    total = FS / f0 - tau_lp
    length = int(math.floor(total - 0.5))
    d = total - length
    eta = (1 - d) / (1 + d)
    for _ in range(6):
        z = np.exp(-1j * w0)
        tau = -np.angle((eta + z) / (1 + eta * z)) / w0
        eps = 1e-5
        tau2 = -np.angle((eta + eps + z) / (1 + (eta + eps) * z)) / w0
        eta -= (tau - d) / ((tau2 - tau) / eps)
    return length, eta


T60 = {6: 9.0, 5: 8.0, 4: 6.5, 3: 5.4, 2: 4.6, 1: 4.0}
T60_HIGH = {6: 1.0, 5: 1.1, 4: 1.25, 3: 1.4, 2: 1.55, 1: 1.7}


def excitation(length, beta, vel, rng, soft=1.0):
    """指で弾いたときの1周期ぶんの初期波形。"""
    w = int(np.clip(FS * (0.0009 - 0.00055 * vel) * soft, 3, max(3, length * 0.3)))
    p = np.zeros(length)
    p[:w] = np.hanning(w + 2)[1:-1]
    p += rng.normal(0, 0.03 + 0.05 * vel, length)
    m = max(1, int(round(beta * length)))
    e = p - np.roll(p, m)
    spec = np.fft.rfft(e)
    freqs = np.fft.rfftfreq(length, 1 / FS)
    fc = (2400 + 6000 * vel ** 1.5) / soft
    spec *= 1 / np.sqrt(1 + (freqs / fc) ** 2)
    e = np.fft.irfft(spec, length)
    e -= e.mean()
    return e / (np.max(np.abs(e)) + 1e-12)


def guitar_note(note, rng):
    s, fret, vel = note['string'], note['fret'], note['vel']
    harm = note['kind'] == 'harm'
    f0 = hz(note['midi'])
    life = 2 ** (-fret / 12 * 0.55) if not harm else 1.25
    t_low, t_high = T60[s] * life, T60_HIGH[s] * (life ** 0.5)
    ring = min(note['end'] - note['t'], 7.0)
    n_damp = int(ring * FS)
    n_total = n_damp + int(0.28 * FS)
    if harm:
        beta, soft = 0.22, 3.5
    else:
        beta = float(np.clip(0.19 * 2 ** (fret / 12) * (1 + rng.normal(0, 0.08)), 0.08, 0.45))
        soft = 1.0
    out = np.zeros(n_total)
    share = float(np.clip(0.68 + rng.normal(0, 0.06), 0.5, 0.82))
    for pol, (detune, tl, th, amp) in enumerate((
            (0.0, t_low, t_high, share),
            (0.12 + 0.0018 * f0, t_low * 0.42, t_high * 0.6, 1 - share))):
        f = f0 + detune
        g, a = loss_filter(f, tl, th, max(2200.0, 3 * f))
        g2, a2 = loss_filter(f, 0.11, 0.035, max(2200.0, 3 * f))
        length, eta = tuning(f, a)
        exc = excitation(length, beta, vel, rng, soft) * amp
        out += waveguide(exc, n_total, length, eta, g, a, n_damp, g2, a2)
    level = vel ** 1.45 * (0.85 if s >= 5 else 1.0) * (0.55 if harm else 1.0)
    fade = np.ones(n_total)
    tail = int(0.02 * FS)
    fade[-tail:] = np.linspace(1, 0, tail)
    return out * level * fade


def body_ir(rng):
    n = int(0.32 * FS)
    t = np.arange(n) / FS
    modes = [(98, 0.070, 1.9), (197, 0.045, 2.0), (228, 0.034, 1.3), (285, 0.031, 1.4), (382, 0.027, 1.25),
             (446, 0.024, 1.15), (538, 0.021, 1.05), (652, 0.019, 1.0), (790, 0.017, 0.9), (935, 0.015, 0.85),
             (1105, 0.013, 0.8), (1320, 0.011, 0.72), (1590, 0.0095, 0.62), (1940, 0.008, 0.52), (2380, 0.0062, 0.45)]
    ir = np.zeros(n)
    ir[0] = 1.0
    for f, tau, gain in modes:
        f *= 1 + rng.normal(0, 0.025)
        tau *= 1 + rng.normal(0, 0.1)
        gain *= math.exp(rng.normal(0, 0.2))
        ir += rng.choice([-1, 1]) * 2 * gain / (tau * FS) * np.sin(2 * math.pi * f * t) * np.exp(-t / tau)
    hf = rng.normal(0, 1, n) * np.exp(-t / 0.0028)
    ir += 0.3 * signal.sosfilt(biquad('hp', 2600), hf)
    return ir


def squeak(note, rng):
    dur = rng.uniform(0.09, 0.15)
    n = int(dur * FS)
    t = np.arange(n) / FS
    rate = 520 + 620 * t / dur
    phase = np.cumsum(rate / FS)
    clicks = np.diff(np.floor(phase), prepend=0.0) * rng.uniform(0.5, 1.0, n)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.5
    x = signal.sosfilt(chain(biquad('hp', 1300), biquad('peak', 2600, 1.2, 6), biquad('lp', 6000)),
                       clicks * env + 0.15 * rng.normal(0, 1, n) * env)
    return x * note['vel'] * 0.035


def tap(note, rng):
    n = int(0.03 * FS)
    x = np.zeros(n)
    w = int(0.0014 * FS)
    x[:w] = np.hanning(w + 2)[1:-1]
    x += signal.sosfilt(biquad('lp', 1400), rng.normal(0, 1, n)) * np.exp(-np.arange(n) / (0.006 * FS)) * 0.25
    return x * note['vel'] ** 1.3 * 0.9


# --------------------------------------------------------------- 木琴 ----
def xylo_note(note, rng):
    midi, vel, hard = note['midi'], note['vel'], note['hard']
    f0 = hz(midi)
    t60 = float(np.clip(1.55 * (523.25 / f0) ** 0.85, 0.3, 2.4))
    n = int((t60 * 1.05 + 0.04) * FS)
    t = np.arange(n) / FS
    ratios = [1.0, 3.0 * (1 + rng.normal(0, 0.0015)), 6.27 * (1 + rng.normal(0, 0.003)), 9.92, 13.7]
    amps = [1.0, 0.36, 0.16, 0.075, 0.035]
    decays = [t60, t60 / 2.8, t60 / 5.5, t60 / 9.0, t60 / 13.0]
    tau = (1.3 - 0.8 * hard) * (1.15 - 0.3 * vel) * 1e-3
    x = np.zeros(n)
    for r, amp, d in zip(ratios, amps, decays):
        f = f0 * r
        if f > 0.42 * FS:
            continue
        u = 2 * f * tau
        mallet = abs(math.cos(math.pi * f * tau) / (1 - u * u)) if abs(1 - u * u) > 1e-4 else math.pi / 4
        x += amp * mallet * np.sin(2 * math.pi * f * t) * np.exp(-6.9078 * t / d)
    x += 0.5 * (1 - np.exp(-t / 0.004)) * np.sin(2 * math.pi * f0 * 1.0007 * t + 0.3) * np.exp(-6.9078 * t / (t60 * 1.3))
    k = int(0.008 * FS)
    tock = rng.normal(0, 1, k) * np.exp(-np.arange(k) / (0.0012 * FS))
    tock = signal.sosfilt(chain(biquad('hp', 1500), biquad('lp', 6500)), tock)
    x[:k] += tock * 0.05 * (0.3 + hard)
    a = int(0.0007 * FS)
    x[:a] *= 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, a))
    comp = 10 ** (-1.5 * (midi - 81) / 12 / 20)
    return x * vel ** 1.5 * comp


def xylo_pan(midi):
    return -0.05 + 0.42 * float(np.clip((midi - 66) / 28, 0, 1))


# ------------------------------------------------------------ シェイカー ----
def shaker_stroke(note, rng):
    n = int(0.1 * FS)
    t = np.arange(n) / FS
    beads = (rng.random(n) < 9000 / FS) * rng.exponential(1.0, n) * rng.choice([-1, 1], n)
    att, dec = (0.003, 0.016) if note['stroke'] == 0 else (0.008, 0.024)
    env = (1 - np.exp(-t / att)) * np.exp(-t / dec)
    x = (beads + 0.3 * rng.normal(0, 1, n)) * env
    x = signal.sosfilt(chain(biquad('hp', 3800), biquad('peak', 7200, 1.0, 3), biquad('lp', 12000)), x)
    return x * note['vel']


# ---------------------------------------------------------------- 残響 ----
def reverb_ir(rng, seconds=2.9):
    n = int(seconds * FS)
    t = np.arange(n) / FS
    centers = np.array([125, 250, 500, 1000, 2000, 4000, 8000, 16000.0])
    rt = np.array([2.1, 2.0, 1.9, 1.75, 1.55, 1.25, 0.9, 0.55])
    freqs = np.fft.rfftfreq(n, 1 / FS)
    lf = np.log2(np.maximum(freqs, 1.0))
    lc = np.log2(centers)
    masks = []
    for k in range(len(centers)):
        m = np.zeros_like(lf)
        if k == 0:
            m[lf <= lc[0]] = 1
        else:
            sel = (lf > lc[k - 1]) & (lf <= lc[k])
            m[sel] = np.sin(0.5 * math.pi * (lf[sel] - lc[k - 1]) / (lc[k] - lc[k - 1])) ** 2
        if k == len(centers) - 1:
            m[lf > lc[k]] = 1
        else:
            sel = (lf > lc[k]) & (lf <= lc[k + 1])
            m[sel] = np.cos(0.5 * math.pi * (lf[sel] - lc[k]) / (lc[k + 1] - lc[k])) ** 2
        masks.append(m)
    onset = np.clip((t - 0.012) / 0.06, 0, 1)
    onset = 0.5 - 0.5 * np.cos(math.pi * onset)
    out = np.zeros((2, n))
    for ch in range(2):
        spec = np.fft.rfft(rng.normal(0, 1, n))
        late = np.zeros(n)
        for m, r in zip(masks, rt):
            late += np.fft.irfft(spec * m, n) * np.exp(-6.9078 * t / r)
        late *= onset
        late /= np.sqrt(np.sum(late ** 2))
        er = np.zeros(n)
        for _ in range(18):
            ti = rng.uniform(0.006, 0.07)
            er[int(ti * FS)] += 0.55 * math.exp(-ti / 0.045) * rng.choice([-1, 1])
        er = signal.sosfilt(biquad('lp', 5500), er)
        ir = late + er
        out[ch] = ir / np.sqrt(np.sum(ir ** 2))
    return out


# --------------------------------------------------------------- 仕上げ ----
@numba.njit(cache=True)
def compressor(x, thresh_db, ratio, knee, att, rel, rms_tc):
    n = x.shape[1]
    out = np.empty_like(x)
    ca = math.exp(-1.0 / (att * 48000.0))
    cr = math.exp(-1.0 / (rel * 48000.0))
    cd = math.exp(-1.0 / (rms_tc * 48000.0))
    p = 1e-9
    gr = 0.0
    for i in range(n):
        s = 0.5 * (x[0, i] * x[0, i] + x[1, i] * x[1, i])
        p = cd * p + (1 - cd) * s
        lvl = 10 * math.log10(p + 1e-12)
        over = lvl - thresh_db
        if over <= -knee / 2:
            target = 0.0
        elif over >= knee / 2:
            target = over * (1 - 1 / ratio)
        else:
            target = (1 - 1 / ratio) * (over + knee / 2) ** 2 / (2 * knee)
        if target > gr:
            gr = ca * gr + (1 - ca) * target
        else:
            gr = cr * gr + (1 - cr) * target
        g = 10 ** (-gr / 20)
        out[0, i] = x[0, i] * g
        out[1, i] = x[1, i] * g
    return out


@numba.njit(cache=True)
def release(m, coef):
    r = np.empty_like(m)
    prev = 1.0
    for i in range(m.shape[0]):
        v = prev + (1 - prev) * coef
        if m[i] < v:
            v = m[i]
        r[i] = v
        prev = v
    return r


def limiter(x, ceiling_db=-1.0, look=0.003, rel=0.08):
    ceiling = 10 ** (ceiling_db / 20)
    peak = np.max(np.abs(x), axis=0)
    need = np.minimum(1.0, ceiling / np.maximum(peak, 1e-12))
    la = int(look * FS)
    m = minimum_filter1d(need, 2 * la + 1)
    r = release(m, 1 - math.exp(-1 / (rel * FS)))
    gain = uniform_filter1d(r, la + 1)
    return x * gain, gain


def true_peak(x):
    peak = 0.0
    step = FS * 5
    for s in range(0, x.shape[-1], step):
        seg = x[..., max(0, s - 64):s + step + 64]
        up = signal.resample_poly(seg, 4, 1, axis=-1)
        peak = max(peak, float(np.max(np.abs(up))))
    return 20 * math.log10(peak)


def to_mp3(x, kbps):
    channels = x.shape[0]
    rng = np.random.default_rng(7)
    dither = (rng.random(x.shape) - rng.random(x.shape)) / 32768
    pcm = np.clip(np.round((x + dither) * 32767), -32768, 32767).astype('<i2')
    enc = lameenc.Encoder()
    enc.set_bit_rate(kbps)
    enc.set_in_sample_rate(FS)
    enc.set_channels(channels)
    enc.set_quality(2)
    data = pcm.T.copy().tobytes() if channels > 1 else pcm[0].tobytes()
    return bytes(enc.encode(data) + enc.flush())


# ---------------------------------------------------------------- 本体 ----
def render(preview=None):
    sc = score.build(FS)
    n_loop = sc['n_loop']
    rng = np.random.default_rng(20261220)
    print(f'loop {sc["loop"]:.4f}s ({n_loop} samples), guitar {len(sc["guitar"])} notes, '
          f'xylophone {len(sc["xylo"])}+{len(sc["lift"])} notes')

    # ギター: 弦ごとの定位で左右の「弦の振動」を作り、胴の応答をたたみ込む
    raw = np.zeros((2, n_loop))
    for note in sc['guitar']:
        x = guitar_note(note, rng)
        gl, gr = pan_gains(-0.26 + (6 - note['string']) * 0.085)
        add_circ(raw, np.vstack([x * gl, x * gr]), int(round(note['t'] * FS)))
    for note in sc['squeaks']:
        x = squeak(note, rng)
        gl, gr = pan_gains(-0.26 + (6 - note['string']) * 0.085)
        add_circ(raw, np.vstack([x * gl, x * gr]), int(round(note['t'] * FS)))
    taps = np.zeros(n_loop)
    for note in sc['taps']:
        add_circ(taps, tap(note, rng), int(round(note['t'] * FS)))
    raw += np.vstack([taps, taps]) * 0.9
    body = [body_ir(rng), body_ir(rng)]
    guitar = np.vstack([circ_conv(raw[0], body[0]), circ_conv(raw[1], body[1])])
    guitar += 0.13 * circ_sos(raw, biquad('hp', 1800))
    guitar = circ_sos(guitar, chain(biquad('hp', 62, 0.6), biquad('ls', 150, 0.7, -1.5), biquad('peak', 240, 1.0, -2.5),
                                    biquad('peak', 3300, 0.8, 2.0), biquad('hs', 9500, 0.7, 1.5), biquad('lp', 16000, 0.6)))

    def xylophone(notes, mono=False):
        out = np.zeros((1 if mono else 2, n_loop))
        for note in notes:
            x = xylo_note(note, rng)
            if mono:
                add_circ(out, x[None, :], int(round(note['t'] * FS)))
            else:
                gl, gr = pan_gains(xylo_pan(note['midi']))
                add_circ(out, np.vstack([x * gl, x * gr]), int(round(note['t'] * FS)))
        return circ_sos(out, chain(biquad('hp', 240, 0.6), biquad('peak', 2600, 0.9, -1.5), biquad('lp', 13000, 0.6)))

    xylo = xylophone(sc['xylo'])
    lift = xylophone(sc['lift'], mono=True)

    shaker = np.zeros((2, n_loop))
    for note in sc['shaker']:
        x = shaker_stroke(note, rng)
        add_circ(shaker, np.vstack([x * 0.62, x * 0.78]), int(round(note['t'] * FS)))

    # 音量バランス
    g_gtr = 10 ** (-20 / 20) / rms(guitar)
    g_xyl = 10 ** (-26.5 / 20) / rms(xylo)
    g_shk = 10 ** (-39 / 20) / rms(shaker)
    guitar *= g_gtr
    xylo *= g_xyl
    shaker *= g_shk

    ir = reverb_ir(rng)
    send = 0.24 * guitar + 0.38 * xylo + 0.14 * shaker
    wet = np.vstack([circ_conv(send[0], ir[0]), circ_conv(send[1], ir[1])])
    wet = circ_sos(wet, chain(biquad('hp', 140, 0.6), biquad('lp', 9000, 0.6)))
    dry = guitar + xylo + shaker
    wet *= 10 ** (-9.5 / 20) * rms(dry) / rms(wet)
    mix = dry + wet
    lift = lift[0] * 10 ** (-10 / 20) * rms(mix) / rms(lift[0])
    lift_wet = circ_sos(circ_conv(lift, 0.5 * (ir[0] + ir[1])), chain(biquad('hp', 140, 0.6), biquad('lp', 9000, 0.6)))
    lift = lift + lift_wet * 10 ** (-9.5 / 20) * rms(lift) / rms(lift_wet)

    # マスタリング（3周ぶん処理して、真ん中を前後PAD付きで切り出す）
    tiled = np.tile(mix, 3)
    tiled = signal.sosfilt(biquad('hp', 28, 0.6), tiled, axis=-1)
    tiled = compressor(tiled, -24.0, 1.7, 8.0, 0.03, 0.32, 0.03)
    import pyloudnorm
    meter = pyloudnorm.Meter(FS)
    middle = tiled[:, n_loop:2 * n_loop]
    loud = meter.integrated_loudness(middle.T)
    gain = 10 ** ((-19.0 - loud) / 20)
    tiled *= gain
    tiled, lim_gain = limiter(tiled, -1.6)
    lim_db = -20 * np.log10(lim_gain[n_loop:2 * n_loop])
    over = np.flatnonzero(lim_db[::480] > 1.0) * 480 / FS
    print(f'limiter: max {lim_db.max():.2f} dB, >1 dB in {len(over) * 10} ms total '
          f'at {sorted({round(t, 1) for t in over})[:12]}')
    pad = int(PAD * FS)
    main = tiled[:, n_loop - pad:2 * n_loop + pad].astype(np.float32)
    # 盛り上がり層は、重ねたときに本体より10dB小さくなる大きさにそろえる
    lift_t = np.tile(lift, 3)
    lift_t *= 10 ** (-10 / 20) * rms(main[:, pad:pad + n_loop]) / rms(lift_t[n_loop:2 * n_loop])
    lift_out = lift_t[None, n_loop - pad:2 * n_loop + pad].astype(np.float32)

    seam = main[:, pad:pad + pad] - main[:, pad + n_loop:pad + n_loop + pad]
    print(f'loudness {meter.integrated_loudness(main[:, pad:pad + n_loop].T):.2f} LUFS, '
          f'true peak {true_peak(main):.2f} dBTP, '
          f'periodicity error {20 * math.log10(np.max(np.abs(seam)) + 1e-12):.1f} dBFS')
    print(f'lift rms {20 * math.log10(rms(lift_out)):.1f} dBFS, peak {20 * math.log10(np.max(np.abs(lift_out))):.1f} dBFS')

    out_dir = ROOT / 'audio'
    out_dir.mkdir(exist_ok=True)
    (out_dir / f'{NAME}.mp3').write_bytes(to_mp3(main, 192))
    (out_dir / f'{NAME}-lift.mp3').write_bytes(to_mp3(lift_out, 80))
    meta = {'loopStart': PAD, 'loopLength': n_loop / FS, 'sampleRate': FS,
            'sections': {k: round(v, 4) for k, v in sc['sections'].items()}}
    print(json.dumps(meta, ensure_ascii=False))
    if preview:
        os.makedirs(preview, exist_ok=True)
        sf.write(os.path.join(preview, f'{NAME}.wav'), main.T, FS, subtype='FLOAT')
        sf.write(os.path.join(preview, f'{NAME}-lift.wav'), lift_out.T, FS, subtype='FLOAT')
        np.save(os.path.join(preview, 'stems.npy'), np.vstack([guitar, xylo, shaker, wet]).astype(np.float32))
        with open(os.path.join(preview, 'meta.json'), 'w', encoding='utf-8') as f:
            json.dump({**meta, 'bar_start': sc['bar_start']}, f)
    return meta


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview')
    render(ap.parse_args().preview)
