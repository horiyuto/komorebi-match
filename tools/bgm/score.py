"""こもれびの小径 — こもれびマッチのBGM（オリジナル曲）の楽譜と演奏の揺らぎ。

D長調・84BPM・4/4拍子・46小節。アコースティックギター（指弾き）が問いかけ、
木琴が覚えやすい主題（ラ・シ・レー・ド#・シ・ラー）で返す。
構成: イントロ2 / A8 / A'8 / B8 / C8 / A''8 / コーダ4。曲全体がそのままループする。
"""
import math
import numpy as np

BPM = 84
EIGHTH = 30.0 / BPM

PITCH = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'Bb': 10, 'B': 11}


def nn(name):
    return 12 * (int(name[-1]) + 1) + PITCH[name[:-1]]


OPEN = {1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40}

# 6弦→1弦のフレット（x はミュート）、ベースの弦、交互ベース (弦, フレット)
SHAPES = {
    'Dadd9':  ('x54230', 5, (4, 4)),
    'D':      ('xx0232', 4, (5, 0)),
    'A/C#':   ('x42220', 5, (4, 2)),
    'Bm7':    ('x24232', 5, (4, 4)),
    'Gmaj7':  ('3x0002', 6, (4, 0)),
    'D/F#':   ('2x0232', 6, (4, 0)),
    'Em7':    ('022033', 6, (5, 2)),
    'Asus4':  ('x02230', 5, (4, 2)),
    'A':      ('x02220', 5, (4, 2)),
    'A7sus4': ('x02030', 5, (4, 2)),
    'G':      ('320033', 6, (4, 0)),
    'F#m7':   ('2x2220', 6, (4, 2)),
}


def frets(shape):
    pattern = SHAPES[shape][0]
    return {6 - i: (None if ch == 'x' else int(ch)) for i, ch in enumerate(pattern)}


# 小節ごとの和音 [(開始位置(八分), 和音名)] と区間
SECTIONS = [
    ('intro', [[(0, 'Dadd9')], [(0, 'Asus4'), (4, 'A')]]),
    ('A', [[(0, 'D')], [(0, 'A/C#')], [(0, 'Bm7')], [(0, 'Gmaj7')],
           [(0, 'D/F#')], [(0, 'Em7')], [(0, 'Asus4'), (4, 'A')], [(0, 'Dadd9')]]),
    ('A2', [[(0, 'D')], [(0, 'A/C#')], [(0, 'Bm7')], [(0, 'Gmaj7')],
            [(0, 'D/F#')], [(0, 'Em7')], [(0, 'Asus4'), (4, 'A')], [(0, 'Dadd9')]]),
    ('B', [[(0, 'G')], [(0, 'A')], [(0, 'F#m7')], [(0, 'Bm7')],
           [(0, 'Em7')], [(0, 'F#m7')], [(0, 'G')], [(0, 'Asus4'), (4, 'A')]]),
    ('C', [[(0, 'Gmaj7')], [(0, 'D/F#')], [(0, 'Bm7')], [(0, 'A')],
           [(0, 'Gmaj7')], [(0, 'D/F#')], [(0, 'Em7')], [(0, 'A7sus4'), (4, 'A')]]),
    ('A3', [[(0, 'D')], [(0, 'A/C#')], [(0, 'Bm7')], [(0, 'Gmaj7')],
            [(0, 'D/F#')], [(0, 'Em7')], [(0, 'Asus4'), (4, 'A')], [(0, 'Dadd9')]]),
    ('coda', [[(0, 'Gmaj7')], [(0, 'F#m7')], [(0, 'Em7')], [(0, 'A7sus4')]]),
]

BARS = []
for _name, _bars in SECTIONS:
    for _i, _chords in enumerate(_bars):
        BARS.append({'section': _name, 'index': _i, 'chords': _chords})

# 小節ごとの強弱（0〜1）
DYNAMICS = ([0.50, 0.53] +
            [0.57, 0.57, 0.59, 0.59, 0.61, 0.61, 0.62, 0.58] +
            [0.63, 0.63, 0.65, 0.66, 0.68, 0.68, 0.70, 0.65] +
            [0.67, 0.69, 0.71, 0.73, 0.76, 0.79, 0.83, 0.78] +
            [0.55, 0.53, 0.55, 0.55, 0.53, 0.52, 0.54, 0.52] +
            [0.73, 0.73, 0.76, 0.77, 0.80, 0.82, 0.83, 0.74] +
            [0.60, 0.55, 0.50, 0.45])
assert len(DYNAMICS) == len(BARS) == 46

# ---- 旋律 -----------------------------------------------------------------
# ギターの問いかけ（A, A''）。(位置(八分), 音, 長さ(八分))
CALL = {
    0: [(0, 'F#4', 2), (2, 'A4', 1), (3, 'D5', 1), (4, 'C#5', 3), (7, 'A4', 1)],
    2: [(0, 'D4', 2), (2, 'F#4', 1), (3, 'B4', 1), (4, 'A4', 3), (7, 'F#4', 1)],
    4: [(0, 'A4', 2), (2, 'D5', 1), (3, 'F#5', 1), (4, 'E5', 3), (7, 'D5', 1)],
    6: [(0, 'E4', 2), (2, 'A4', 1), (3, 'D5', 1), (4, 'C#5', 2), (6, 'B4', 1), (7, 'A4', 1)],
}
# 木琴が返す主題
HOOK_RHYTHM = [(0, 1), (1, 1), (2, 2), (4, 1), (5, 1), (6, 2)]
HOOK = {
    1: ['A5', 'B5', 'D6', 'C#6', 'B5', 'A5'],
    3: ['G5', 'A5', 'B5', 'A5', 'G5', 'F#5'],
    5: ['B5', 'C#6', 'E6', 'D6', 'C#6', 'B5'],
}
CADENCE = [(0, 'A5', 1), (1, 'B5', 1), (2, 'D6', 6)]

B_XYLO = [
    [(0, 'D6', 1), (1, 'E6', 1), (2, 'G6', 2), (4, 'F#6', 1), (5, 'E6', 1), (6, 'D6', 2)],
    [(0, 'C#6', 1), (1, 'D6', 1), (2, 'E6', 2), (4, 'A5', 3), (7, 'B5', 1)],
    [(0, 'A5', 2), (2, 'C#6', 1), (3, 'E6', 1), (4, 'F#6', 2), (6, 'E6', 2)],
    [(0, 'B5', 3), (3, 'D6', 1), (4, 'F#6', 2), (6, 'E6', 1), (7, 'D6', 1)],
    [(0, 'E6', 1), (1, 'F#6', 1), (2, 'G6', 2), (4, 'F#6', 1), (5, 'E6', 1), (6, 'D6', 2)],
    [(0, 'C#6', 1), (1, 'D6', 1), (2, 'E6', 2), (4, 'C#6', 1), (5, 'B5', 1), (6, 'A5', 2)],
    [(0, 'B5', 1), (1, 'D6', 1), (2, 'G6', 3), (5, 'F#6', 1), (6, 'E6', 1), (7, 'D6', 1)],
    [(0, 'D6', 2), (2, 'E6', 2), (4, 'C#6', 1), (5, 'B5', 1), (6, 'A5', 2)],
]
# 間奏C: 主題を倍の長さで、やわらかいマレットで
C_XYLO = [
    [(0, 'F#5', 2), (2, 'G5', 2), (4, 'B5', 4)],
    [(0, 'A5', 2), (2, 'G5', 2), (4, 'F#5', 4)],
    [(0, 'A5', 2), (2, 'B5', 2), (4, 'D6', 4)],
    [(0, 'C#6', 2), (2, 'B5', 2), (4, 'A5', 4)],
    [(0, 'F#5', 2), (2, 'G5', 2), (4, 'B5', 4)],
    [(0, 'A5', 2), (2, 'G5', 2), (4, 'F#5', 4)],
    [(0, 'G5', 2), (2, 'A5', 2), (4, 'B5', 2), (6, 'D6', 2)],
    [(0, 'E6', 4), (4, 'C#6', 2), (6, 'A5', 2)],
]
A3_COUNTER = {
    0: [(2, 'A6', 1), (6, 'F#6', 1)],
    2: [(2, 'F#6', 1), (6, 'D6', 1)],
    4: [(2, 'A6', 1), (6, 'F#6', 1)],
    6: [(2, 'E6', 1), (6, 'C#6', 1)],
}

# 指弾きのパターン (位置, 役割)。'B'=ベース, 'A'=交互ベース, 数字=弦
PAT_FLOW = [(0, 'B'), (1, 3), (2, 2), (3, 1), (4, 'A'), (5, 2), (6, 1), (7, 2)]
PAT_FLOW2 = [(0, 'B'), (1, 3), (2, 2), (3, 3), (4, 'A'), (5, 1), (6, 2), (7, 3)]
PAT_CALL = [(0, 'B'), (2, 3), (4, 'A'), (6, 3)]
PAT_INTRO = [(0, 5), (1, 4), (2, 3), (3, 2), (4, 1), (5, 2), (6, 3), (7, 2)]
PAT_SPARSE = [(0, 'B'), (2, 3), (4, 2), (6, 1)]
PAT_CODA = [(0, 'B'), (1, 3), (2, 2), (3, 1), (5, 2), (6, 3)]
# ゆるいストローク (位置, 向き, 強さ, 弦の範囲)
STRUM = [(0, 'D', 1.0, 6), (2, 'D', 0.62, 4), (3, 'U', 0.48, 3), (5, 'U', 0.55, 3), (6, 'D', 0.74, 4), (7, 'U', 0.42, 2)]


def chord_at(bar, pos):
    current = bar['chords'][0][1]
    for start, name in bar['chords']:
        if pos >= start:
            current = name
    return current


def changes_at(bar, pos):
    return any(start == pos and start > 0 for start, _ in bar['chords'])


def chord_pcs(shape):
    return {(OPEN[s] + f) % 12 for s, f in frets(shape).items() if f is not None}


def string_for(note):
    if note >= 64:
        return 1
    if note >= 59:
        return 2
    return 3


def harmony_below(note, shape):
    """和音の音から、旋律の3度〜6度下をえらぶ。"""
    pcs = chord_pcs(shape)
    for gap in (3, 4, 8, 9, 5):
        if (note - gap) % 12 in pcs:
            return note - gap
    return note - 3


def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def build(fs, seed=8128):
    rng = np.random.default_rng(seed)

    # ---- テンポ（息づかい）: 2小節ごとにわずかに前へ進み、句の終わりでゆるむ ----
    eighth_dur = []
    for b in range(len(BARS)):
        durs = []
        for e in range(8):
            p = ((b % 2) * 8 + e + 0.5) / 16
            factor = 1 + 0.012 * math.sin(math.pi * p) - 0.028 * smoothstep(0.8, 1.0, p)
            if b == 33 and e >= 4:
                factor *= 1 - 0.14 * (e - 3) / 4
            if b == 41 and e >= 6:
                factor *= 0.95
            if b == 45:
                factor *= 1 - 0.18 * (e + 1) / 8
            durs.append(EIGHTH / factor)
        if b == 33:
            durs[7] += 0.12
        if b == 45:
            durs[7] += 0.10
        eighth_dur.append(durs)
    raw_len = sum(sum(d) for d in eighth_dur)
    n_loop = int(round(raw_len * fs / 160.0)) * 160  # 44.1kHzでも整数サンプルになる長さ
    eighth_dur[-1][-1] += n_loop / fs - raw_len
    bar_start = [0.0]
    for durs in eighth_dur:
        bar_start.append(bar_start[-1] + sum(durs))
    loop = n_loop / fs

    def when(b, pos):
        b = b % len(BARS)
        e = int(math.floor(pos))
        t = bar_start[b] + sum(eighth_dur[b][:e])
        if e < 8:
            t += (pos - e) * eighth_dur[b][e]
        return t

    def human(sd=0.006, lim=0.016):
        return float(np.clip(rng.normal(0, sd), -lim, lim))

    def vel(b, pos, scale=1.0, sd=0.06):
        accent = 1.0 if pos == 0 else 0.92 if pos == 4 else 0.82 if int(pos) % 2 == 0 else 0.74
        return float(np.clip(DYNAMICS[b] * accent * scale * (1 + rng.normal(0, sd)), 0.05, 1.0))

    guitar, xylo, lift, shaker, taps, squeaks = [], [], [], [], [], []
    chord_changes = []

    def gnote(b, pos, string, fret, v, kind='pluck', dt=0.0):
        guitar.append({'t': (when(b, pos) + dt + human()) % loop, 'string': string, 'fret': fret,
                       'midi': OPEN[string] + fret, 'vel': v, 'kind': kind})

    def role_note(b, pos, role):
        shape = chord_at(BARS[b], pos)
        fr = frets(shape)
        if role == 'B' or (role == 'A' and changes_at(BARS[b], pos)):
            s = SHAPES[shape][1]
            return s, fr[s]
        if role == 'A':
            return SHAPES[shape][2]
        s = role
        while s >= 1 and fr.get(s) is None:
            s -= 1
        return (s, fr[s]) if s >= 1 else None

    def pattern(b, pat, scale=1.0):
        for pos, role in pat:
            hit = role_note(b, pos, role)
            if not hit:
                continue
            s, f = hit
            bass = role in ('B', 'A')
            gnote(b, pos, s, f, vel(b, pos, scale * (1.06 if bass else 0.86)))

    def strum(b):
        moves = list(STRUM)
        for start, _ in BARS[b]['chords']:
            if start > 0 and all(pos != start for pos, *_ in moves):
                moves.append((start, 'D', 0.85, 6))
        for pos, direction, power, span in sorted(moves):
            shape = chord_at(BARS[b], pos)
            fr = frets(shape)
            top = 6 if (pos == 0 or changes_at(BARS[b], pos)) else span
            strings = [s for s in range(top, 0, -1) if fr.get(s) is not None]
            if direction == 'U':
                strings = strings[::-1]
            v0 = vel(b, pos, 0.9 * power, 0.05)
            spread = 0.009 + 0.012 * (1 - v0)
            base = when(b, pos) + human(0.004, 0.01)
            for i, s in enumerate(strings):
                v = v0 * (1 - 0.05 * i) * (1 + rng.normal(0, 0.05))
                guitar.append({'t': (base + i * spread * (1 + rng.normal(0, 0.15))) % loop, 'string': s,
                               'fret': fr[s], 'midi': OPEN[s] + fr[s], 'vel': float(np.clip(v, 0.05, 1)),
                               'kind': 'pluck'})

    def gmelody(b, notes, scale=1.0, shift=0):
        for pos, name, _length in notes:
            midi = nn(name) + shift
            s = string_for(midi)
            v = vel(b, pos, 1.1 * scale, 0.05) * (1.03 if pos == 0 else 1.0)
            # 親指のベースと同時のときは、旋律がほんの少し遅れて鳴る
            guitar.append({'t': (when(b, pos) + 0.009 + human(0.005)) % loop, 'string': s, 'fret': midi - OPEN[s],
                           'midi': midi, 'vel': float(np.clip(v, 0.05, 1)), 'kind': 'pluck', 'melody': True})

    def xmelody(b, notes, scale=1.0, hard=0.55, shift=0, harmony=False):
        count = len(notes)
        for i, (pos, name, _length) in enumerate(notes):
            midi = nn(name) + shift
            arch = 0.92 + 0.12 * math.sin(math.pi * (i + 0.5) / count)
            v = vel(b, pos, scale * arch, 0.06)
            t = (when(b, pos) + human(0.005, 0.012)) % loop
            xylo.append({'t': t, 'midi': midi, 'vel': v, 'hard': hard})
            if harmony:
                xylo.append({'t': (t + 0.004 + human(0.002, 0.006)) % loop,
                             'midi': harmony_below(midi, chord_at(BARS[b], pos)), 'vel': v * 0.78, 'hard': hard})

    def hook_notes(k):
        return [(pos, name, length) for (pos, length), name in zip(HOOK_RHYTHM, HOOK[k])]

    # ---- 編曲 ----
    for b, bar in enumerate(BARS):
        sec, i = bar['section'], bar['index']
        for start, name in bar['chords']:
            chord_changes.append((when(b, start), name))
        if sec == 'intro':
            if i == 0:
                for pos, s in PAT_INTRO:
                    gnote(b, pos, s, frets('Dadd9')[s], vel(b, pos, 0.95))
            else:
                pattern(b, PAT_FLOW, 0.95)
        elif sec in ('A', 'A3'):
            if i % 2 == 0:
                pattern(b, PAT_CALL, 0.95)
                gmelody(b, CALL[i])
                if sec == 'A3':
                    xmelody(b, A3_COUNTER[i], 0.55, hard=0.45)
            elif i < 7:
                pattern(b, PAT_FLOW if i != 5 else PAT_FLOW2, 0.82 if sec == 'A' else 0.9)
                xmelody(b, hook_notes(i), 1.0, hard=0.6, harmony=(sec == 'A3'))
            elif sec == 'A':
                pattern(b, PAT_FLOW, 0.85)
                xmelody(b, CADENCE, 1.0, hard=0.6)
            else:
                strings = [s for s in range(6, 0, -1) if frets('Dadd9').get(s) is not None]
                for j, s in enumerate(strings):
                    gnote(b, 0, s, frets('Dadd9')[s], vel(b, 0, 0.95), dt=j * 0.028)
                gnote(b, 5, 2, 3, vel(b, 5, 0.7))
                gnote(b, 6, 1, 0, vel(b, 6, 0.65))
                xmelody(b, CADENCE[:2], 1.0, hard=0.6)
                # 締めのロール（D6とF#6を交互に）
                t0, t1 = when(b, 2), when(b, 7.6)
                count = int((t1 - t0) * 10.5)
                for k in range(count):
                    x = k / max(1, count - 1)
                    swell = 0.3 + 0.55 * math.sin(math.pi * min(1.0, x * 1.15)) ** 1.2
                    xylo.append({'t': (t0 + k * (t1 - t0) / count + human(0.004, 0.009)) % loop,
                                 'midi': nn('D6') if k % 2 == 0 else nn('F#6'),
                                 'vel': float(np.clip(DYNAMICS[b] * swell * (1 + rng.normal(0, 0.07)), 0.05, 1)),
                                 'hard': 0.5})
        elif sec == 'A2':
            if i % 2 == 0:
                pattern(b, PAT_FLOW, 0.92)
                xmelody(b, CALL[i], 0.95, hard=0.55, shift=12)
            elif i < 7:
                pattern(b, PAT_CALL, 0.95)
                gmelody(b, hook_notes(i), shift=-12)
            else:
                pattern(b, PAT_CALL, 0.95)
                gmelody(b, CADENCE, shift=-12)
                xmelody(b, [(4, 'A5', 1), (5, 'B5', 1), (6, 'D6', 2)], 0.8, hard=0.5)
        elif sec == 'B':
            strum(b)
            xmelody(b, B_XYLO[i], 1.0, hard=0.62)
            for pos in (2, 6):
                taps.append({'t': (when(b, pos) + human(0.004, 0.01)) % loop, 'vel': vel(b, 0, 0.62, 0.08)})
            for k in range(16):
                acc = [0.45, 0.25, 0.8, 0.3][k % 4]
                shaker.append({'t': (when(b, k / 2) + human(0.003, 0.008)) % loop,
                               'vel': float(np.clip(DYNAMICS[b] * acc * (1 + rng.normal(0, 0.1)), 0.03, 1)),
                               'stroke': k % 2})
        elif sec == 'C':
            pattern(b, PAT_SPARSE, 0.9)
            xmelody(b, C_XYLO[i], 0.95, hard=0.32)
            if i in (0, 4):
                for j, s in enumerate((4, 3, 2)):
                    guitar.append({'t': (when(b, 4 + j) + human(0.004)) % loop, 'string': s, 'fret': 12,
                                   'midi': OPEN[s] + 12, 'vel': vel(b, 4, 0.9), 'kind': 'harm'})
        elif sec == 'coda':
            pattern(b, PAT_CODA, 0.92)
            if i == 1:
                xmelody(b, [(2, 'A5', 1), (3, 'B5', 1), (4, 'C#6', 3)], 0.85, hard=0.4)
            if i == 2:
                guitar.append({'t': (when(b, 6) + human(0.004)) % loop, 'string': 1, 'fret': 12,
                               'midi': 76, 'vel': vel(b, 6, 0.9), 'kind': 'harm'})
            if i == 3:
                xmelody(b, [(2, 'A5', 1), (3, 'B5', 1), (4, 'D6', 4)], 0.85, hard=0.4)

        if sec == 'A3' and i != 7:
            for pos in (2, 6):
                taps.append({'t': (when(b, pos) + human(0.004, 0.01)) % loop, 'vel': vel(b, 0, 0.5, 0.08)})
            for k in range(8):
                shaker.append({'t': (when(b, k) + human(0.003, 0.008)) % loop,
                               'vel': float(np.clip(DYNAMICS[b] * (0.32 if k % 2 == 0 else 0.6) * (1 + rng.normal(0, 0.1)), 0.03, 1)),
                               'stroke': k % 2})

        # ---- 盛り上がり用の木琴（手数が半分を切ったら重ねる層）----
        sparse = sec in ('intro', 'C', 'coda')
        positions = (3, 7) if sparse else (1, 3, 5, 7)
        for j, pos in enumerate(positions):
            pcs = chord_pcs(chord_at(bar, pos))
            tones = sorted({p + 12 * o for p in pcs for o in range(5, 8) if 74 <= p + 12 * o <= 85})
            pick = [1, 2][j % 2] if sparse else [0, 1, 2, 1][j % 4]
            midi = tones[min(pick, len(tones) - 1)]
            lift.append({'t': (when(b, pos) + human(0.004, 0.01)) % loop, 'midi': midi,
                         'vel': float(np.clip((0.3 + 0.35 * DYNAMICS[b]) * (1.0 if pos % 4 == 3 else 0.85)
                                              * (1 + rng.normal(0, 0.06)), 0.05, 1)),
                         'hard': 0.42})

    # ---- 指が弦を移るときのかすかなこすれ音 ----
    prev = None
    for b, bar in enumerate(BARS):
        for start, name in bar['chords']:
            if prev is not None and name != prev and bar['section'] != 'B':
                s = SHAPES[name][1]
                f_old, f_new = frets(prev).get(s), frets(name)[s]
                if s >= 4 and (f_old is None or abs(f_new - f_old) >= 2) and rng.random() < 0.55:
                    squeaks.append({'t': (when(b, start) - rng.uniform(0.06, 0.13)) % loop, 'string': s,
                                    'vel': float(rng.uniform(0.35, 0.7) * DYNAMICS[b])})
            prev = name

    assign_ends(guitar, chord_changes, loop)
    sections = {name: when(idx, 0) for name, idx in
                (('intro', 0), ('A', 2), ('A2', 10), ('B', 18), ('C', 26), ('A3', 34), ('coda', 42))}
    return {'guitar': guitar, 'xylo': xylo, 'lift': lift, 'shaker': shaker, 'taps': taps,
            'squeaks': squeaks, 'n_loop': n_loop, 'loop': loop, 'sections': sections,
            'bar_start': bar_start[:-1]}


def assign_ends(guitar, chord_changes, loop):
    """同じ弦を次に弾く・和音が変わって指が離れる・ミュートされる時刻で音を止める。"""
    chord_changes = sorted(chord_changes)
    times = [t for t, _ in chord_changes]
    by_string = {}
    for g in guitar:
        by_string.setdefault(g['string'], []).append(g)
    for s, notes in by_string.items():
        notes.sort(key=lambda g: g['t'])
        for i, g in enumerate(notes):
            nxt = notes[(i + 1) % len(notes)]['t']
            if nxt <= g['t']:
                nxt += loop
            end = min(nxt, g['t'] + 7.0)
            for k in range(len(times) * 2):
                tc = times[k % len(times)] + (loop if k >= len(times) else 0)
                if tc <= g['t'] + 0.08 or tc >= end:
                    continue
                f_new = frets(chord_changes[k % len(times)][1]).get(s)
                if g['kind'] == 'harm':
                    if f_new is None:
                        end = tc + 0.02
                        break
                    continue
                if f_new != g['fret']:
                    end = tc + (0.035 if g['fret'] else 0.02)
                    break
            g['end'] = end
