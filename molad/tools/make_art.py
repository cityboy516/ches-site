"""Generate the Molad subsite artwork as SVG (no text in the images; text is HTML).

One visual language: deep night blues, warm parchment, gold linework.
Run: python3 molad/tools/make_art.py   (writes molad/assets/img/*.svg)
"""
import math
import os
import random

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img')
W, H = 1280, 640
GOLD, GOLD2, PARCH, INK = '#e3b65e', '#b98a35', '#efe1bf', '#2a2111'


def f(x):
    return f'{x:.1f}'


def svg(body, defs='', w=W, h=H):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" preserveAspectRatio="xMidYMid slice">'
            f'<defs>{defs}</defs>{body}</svg>')


def sky(id_, stops):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{id_}" x1="0" y1="0" x2="0" y2="1">{s}</linearGradient>'


GLOW = ('<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b"/>'
        '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
        '<filter id="soft"><feGaussianBlur stdDeviation="18"/></filter>')
PAPER = ('<filter id="paper"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="7"/>'
         '<feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.33  0 0 0 0 0.15  0 0 0 0.22 0"/>'
         '<feComposite in2="SourceGraphic" operator="in"/></filter>')


def stars(n, seed, ymax=H, w=W, opacity=0.9):
    r = random.Random(seed)
    out = []
    for _ in range(n):
        x, y = r.uniform(0, w), r.uniform(0, ymax) ** 1.15 / ymax ** 0.15
        rad = r.choice([0.6, 0.8, 1.0, 1.2, 1.6])
        out.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{rad}" fill="#fff" opacity="{r.uniform(0.25, opacity):.2f}"/>')
    return ''.join(out)


def crescent(cx, cy, r, angle_deg, thick=0.22, fill='#fff6dc', glow=True):
    """Thin crescent: a disc minus an offset disc, lit limb pointing at angle_deg (0 = right, 90 = down)."""
    a = math.radians(angle_deg)
    ox, oy = -math.cos(a) * r * thick * 2.2, -math.sin(a) * r * thick * 2.2
    mid = f'm{cx}{cy}'.replace('.', '_').replace('-', 'n')
    return (f'<mask id="{mid}"><circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="#fff"/>'
            f'<circle cx="{f(cx + ox)}" cy="{f(cy + oy)}" r="{f(r * 1.02)}" fill="#000"/></mask>'
            f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="{fill}" mask="url(#{mid})" {"filter=\"url(#glow)\"" if glow else ""}/>')


def hills(seed, base, amp, color, w=W, h=H, n=9, terraces=False):
    r = random.Random(seed)
    pts = []
    xs = [i * w / n for i in range(n + 1)]
    ys = [base - r.uniform(0, amp) for _ in xs]
    d = f'M0 {h} L0 {f(ys[0])} '
    for i in range(1, len(xs)):
        cx = (xs[i - 1] + xs[i]) / 2
        if terraces:
            d += f'L{f(cx)} {f(ys[i - 1])} L{f(cx)} {f(ys[i])} '
        d += f'Q{f(cx)} {f((ys[i - 1] + ys[i]) / 2 - amp * 0.15)} {f(xs[i])} {f(ys[i])} '
    d += f'L{w} {h} Z'
    pts.append(f'<path d="{d}" fill="{color}"/>')
    return ''.join(pts)


def gold_arcs(cx, cy, radii, start=200, end=340, width=1.2, opacity=0.55):
    out = []
    for i, rr in enumerate(radii):
        a0, a1 = math.radians(start + i * 3), math.radians(end - i * 4)
        x0, y0 = cx + rr * math.cos(a0), cy + rr * math.sin(a0)
        x1, y1 = cx + rr * math.cos(a1), cy + rr * math.sin(a1)
        large = 1 if (end - start) > 180 else 0
        out.append(f'<path d="M{f(x0)} {f(y0)} A{rr} {rr} 0 {large} 1 {f(x1)} {f(y1)}" stroke="{GOLD}" stroke-width="{width}" fill="none" opacity="{opacity}"/>')
    return ''.join(out)


def dusk_defs(id_='sky'):
    return sky(id_, [(0, '#070b1c'), (0.45, '#1a2350'), (0.78, '#6a4a6e'), (0.93, '#d98a4a'), (1, '#f2b766')])


def write(name, content):
    with open(os.path.join(OUT, name), 'w') as fh:
        fh.write(content)
    print(name, len(content))


# ------------------------------------------------------------------ images
def tile():
    body = '<rect width="100%" height="100%" fill="url(#sky)"/>' + stars(110, 1, H * 0.6)
    body += gold_arcs(860, 250, [120, 170, 230, 300], 150, 390, 1.1, 0.45)
    body += ''.join(f'<line x1="860" y1="250" x2="{f(860 + 330 * math.cos(math.radians(a)))}" y2="{f(250 + 330 * math.sin(math.radians(a)))}" stroke="{GOLD}" stroke-width="0.8" opacity="0.35"/>' for a in range(180, 361, 30))
    body += '<circle cx="860" cy="250" r="3" fill="#e3b65e"/>'
    body += crescent(860, 250, 34, 140, 0.18)
    body += hills(3, 520, 70, '#2a2238') + hills(4, 575, 60, '#17142a') + hills(5, 615, 40, '#0b0a18')
    return svg(body, dusk_defs() + GLOW)


def hero():
    w, h = 1600, 520
    body = f'<rect width="{w}" height="{h}" fill="url(#sky)"/>' + stars(220, 2, h * 0.7, w)
    for i, (rx, ry) in enumerate([(520, 150), (700, 210), (900, 280)]):
        body += f'<ellipse cx="900" cy="330" rx="{rx}" ry="{ry}" fill="none" stroke="{GOLD}" stroke-width="1" opacity="{0.35 - i * 0.07:.2f}" transform="rotate(-8 900 330)"/>'
    for x in (260, 560, 880, 1200):
        body += f'<path d="M{x} 0 Q{x + 40} {h / 2} {x} {h}" stroke="{GOLD}" stroke-width="0.9" fill="none" opacity="0.28"/>'
    body += crescent(1290, 345, 20, 175, 0.12)
    body += hills(11, 430, 60, '#2b2540', w, h, 12, True) + hills(12, 470, 55, '#1b1730', w, h, 14, True) + hills(13, 505, 30, '#0c0b19', w, h, 10, True)
    return svg(body, dusk_defs() + GLOW, w, h)


def time_machine():
    body = '<rect width="100%" height="100%" fill="url(#sky)"/>' + stars(90, 3, H * 0.7)
    cx, cy = 640, 330
    body += f'<circle cx="{cx}" cy="{cy}" r="250" fill="#2a2010" opacity="0.55"/>'
    for rr, sw in ((250, 6), (236, 1.5), (200, 1.2), (150, 1), (60, 1)):
        body += f'<circle cx="{cx}" cy="{cy}" r="{rr}" fill="none" stroke="{GOLD}" stroke-width="{sw}" opacity="0.9"/>'
    for a in range(0, 360, 5):
        r0 = 236 if a % 30 else 222
        x0, y0 = cx + r0 * math.cos(math.radians(a)), cy + r0 * math.sin(math.radians(a))
        x1, y1 = cx + 248 * math.cos(math.radians(a)), cy + 248 * math.sin(math.radians(a))
        body += f'<line x1="{f(x0)}" y1="{f(y0)}" x2="{f(x1)}" y2="{f(y1)}" stroke="{GOLD}" stroke-width="1"/>'
    # lunar phases around the rim
    for i in range(8):
        a = math.radians(i * 45 - 90)
        x, y = cx + 175 * math.cos(a), cy + 175 * math.sin(a)
        body += f'<circle cx="{f(x)}" cy="{f(y)}" r="16" fill="#1b1a2c" stroke="{GOLD2}" stroke-width="1"/>'
        if i:
            body += crescent(x, y, 15.5, (i * 45) % 360, 0.12 + 0.12 * min(i, 8 - i), '#f5e7c0', False)
    body += f'<ellipse cx="{cx}" cy="{cy - 30}" rx="140" ry="95" fill="none" stroke="{GOLD}" stroke-width="1.5" opacity="0.8"/>'
    body += f'<line x1="{cx - 240}" y1="{cy}" x2="{cx + 240}" y2="{cy}" stroke="{GOLD}" stroke-width="2"/>'
    body += f'<circle cx="{cx}" cy="{cy}" r="9" fill="{GOLD}"/>'
    return svg(body, dusk_defs() + GLOW)


def deviation():
    body = '<rect width="100%" height="100%" fill="#08102a"/>' + stars(160, 4)
    for i in range(14):
        amp, ph, yy = 40 + i * 6, i * 0.45, 140 + i * 26
        d = 'M0 ' + f(yy)
        for x in range(0, W + 20, 20):
            y = yy + amp * math.sin(x / 140 + ph) * math.cos(x / 520 - ph / 3)
            d += f' L{x} {f(y)}'
        body += f'<path d="{d}" stroke="{GOLD}" stroke-width="{1.6 - i * 0.07:.2f}" fill="none" opacity="{0.85 - i * 0.05:.2f}"/>'
    return svg(body, GLOW)


def drift():
    body = '<rect width="100%" height="100%" fill="#050816"/>' + stars(200, 5)
    body += '<radialGradient id="earth" cx="40%" cy="35%"><stop offset="0" stop-color="#7fb2ff"/><stop offset="0.6" stop-color="#2556a8"/><stop offset="1" stop-color="#0d2350"/></radialGradient>'
    for i in range(5):
        body += f'<ellipse cx="460" cy="330" rx="{170 + i * 38}" ry="{140 + i * 22}" fill="none" stroke="{GOLD}" stroke-width="1" opacity="{0.45 - i * 0.07:.2f}"/>'
    body += '<ellipse cx="460" cy="330" rx="138" ry="128" fill="url(#earth)"/>'
    body += '<path d="M380 270 q40 -30 90 -5 t70 40 q-30 30 -80 10 t-80 -45z" fill="#3f8a5a" opacity="0.55"/>'
    body += f'<path d="M600 330 Q 820 250 1010 300" stroke="{GOLD}" stroke-width="1" fill="none" stroke-dasharray="6 8" opacity="0.6"/>'
    body += f'<path d="M600 330 Q 820 410 1010 360" stroke="{GOLD}" stroke-width="1" fill="none" stroke-dasharray="6 8" opacity="0.6"/>'
    body += '<radialGradient id="moonr" cx="35%" cy="35%"><stop offset="0" stop-color="#f4efe2"/><stop offset="1" stop-color="#8d8a84"/></radialGradient>'
    body += '<circle cx="1040" cy="330" r="38" fill="url(#moonr)"/>'
    body += f'<path d="M 1100 330 l 60 0 m -12 -8 l 12 8 l -12 8" stroke="{GOLD}" stroke-width="2" fill="none" opacity="0.8"/>'
    return svg(body, GLOW)


def blob(cx, cy, rx, ry, seed):
    r = random.Random(seed)
    n = 14
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        k = r.uniform(0.7, 1.15)
        pts.append((cx + rx * k * math.cos(a), cy + ry * k * math.sin(a)))
    d = f'M{f(pts[0][0])} {f(pts[0][1])} '
    for i in range(n):
        p0, p1 = pts[i], pts[(i + 1) % n]
        d += f'Q{f(p0[0] + (p1[0] - p0[0]) * 0.1)} {f(p0[1] + (p1[1] - p0[1]) * 0.1)} {f((p0[0] + p1[0]) / 2)} {f((p0[1] + p1[1]) / 2)} '
    return d + 'Z'


def meridian():
    body = f'<rect width="100%" height="100%" fill="{PARCH}"/><rect width="100%" height="100%" fill="{PARCH}" filter="url(#paper)"/>'
    body += '<radialGradient id="vig" cx="50%" cy="50%" r="70%"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#3a2408" stop-opacity="0.45"/></radialGradient>'
    for x in range(40, W, 80):
        body += f'<line x1="{x}" y1="0" x2="{x}" y2="{H}" stroke="#8a6a35" stroke-width="0.7" opacity="0.45"/>'
    for y in range(40, H, 80):
        body += f'<line x1="0" y1="{y}" x2="{W}" y2="{y}" stroke="#8a6a35" stroke-width="0.7" opacity="0.45"/>'
    for i, (cx, cy, rx, ry) in enumerate([(300, 260, 150, 120), (420, 470, 90, 120), (720, 240, 220, 110), (760, 430, 120, 130), (1050, 300, 160, 140), (1120, 520, 70, 50)]):
        body += f'<path d="{blob(cx, cy, rx, ry, 20 + i)}" fill="#d7c08f" stroke="#7b5a26" stroke-width="1.6" opacity="0.9"/>'
    body += '<rect x="770" y="0" width="40" height="640" fill="#f0b63c" opacity="0.35" filter="url(#soft)"/>'
    body += '<rect x="786" y="0" width="8" height="640" fill="#e8a52a"/>'
    body += '<rect x="789" y="0" width="2" height="640" fill="#fff2c8"/>'
    cx, cy = 1130, 130
    body += f'<circle cx="{cx}" cy="{cy}" r="62" fill="none" stroke="#7b5a26" stroke-width="1.5"/>'
    for k, (ln, wd) in enumerate([(70, 14), (40, 9)]):
        for a in range(0, 360, 90 if k == 0 else 45):
            if k == 1 and a % 90 == 0:
                continue
            ar = math.radians(a)
            tip = (cx + ln * math.cos(ar), cy + ln * math.sin(ar))
            l = (cx + wd * math.cos(ar + 1.57), cy + wd * math.sin(ar + 1.57))
            r_ = (cx + wd * math.cos(ar - 1.57), cy + wd * math.sin(ar - 1.57))
            body += f'<path d="M{f(l[0])} {f(l[1])} L{f(tip[0])} {f(tip[1])} L{f(r_[0])} {f(r_[1])} Z" fill="{"#7b5a26" if k == 0 else "#b98a35"}" opacity="0.85"/>'
    body += '<rect width="100%" height="100%" fill="url(#vig)"/>'
    return svg(body, GLOW + PAPER)


def script_lines(x0, y0, width, lines, seed, color='#3b2a12'):
    r = random.Random(seed)
    out = []
    for i in range(lines):
        y = y0 + i * 26
        x = x0 + width
        d = f'M{f(x)} {f(y)}'
        while x > x0 + 10:
            seg = r.uniform(10, 26)
            d += f' q{f(-seg / 2)} {f(r.uniform(-9, 3))} {f(-seg)} 0'
            x -= seg
            if r.random() < 0.18:
                x -= 9
                d += f' m-9 0'
        out.append(f'<path d="{d}" stroke="{color}" stroke-width="{r.uniform(1.6, 2.4):.1f}" fill="none" stroke-linecap="round" opacity="0.75"/>')
    return ''.join(out)


def cases():
    body = '<rect width="100%" height="100%" fill="#120b05"/>'
    body += '<radialGradient id="candle" cx="82%" cy="18%" r="80%"><stop offset="0" stop-color="#ffcf7a" stop-opacity="0.55"/><stop offset="0.5" stop-color="#7a4a14" stop-opacity="0.2"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>'
    body += f'<path d="M150 120 Q 380 90 630 130 L 630 590 Q 380 560 150 590 Z" fill="{PARCH}"/>'
    body += f'<path d="M650 130 Q 900 90 1130 120 L 1130 590 Q 900 560 650 590 Z" fill="{PARCH}"/>'
    body += f'<path d="M150 120 Q 380 90 630 130 L 630 590 Q 380 560 150 590 Z M650 130 Q 900 90 1130 120 L 1130 590 Q 900 560 650 590 Z" fill="{PARCH}" filter="url(#paper)"/>'
    body += '<line x1="640" y1="125" x2="640" y2="592" stroke="#7b5a26" stroke-width="3" opacity="0.5"/>'
    body += script_lines(200, 190, 380, 14, 31) + script_lines(700, 190, 300, 14, 32)
    for i in range(5):  # margin diagram of phases
        y = 210 + i * 70
        body += f'<circle cx="1075" cy="{y}" r="20" fill="none" stroke="#3b2a12" stroke-width="1.2"/>'
        if i:
            body += crescent(1075, y, 19, 0, 0.1 + i * 0.09, '#3b2a12', False)
    body += '<rect width="100%" height="100%" fill="url(#candle)"/>'
    return svg(body, PAPER + GLOW)


def visibility():
    body = '<rect width="100%" height="100%" fill="#03050f"/>' + stars(180, 9)
    body += '<radialGradient id="globe" cx="40%" cy="40%"><stop offset="0" stop-color="#3d6fc4"/><stop offset="0.7" stop-color="#173a7a"/><stop offset="1" stop-color="#081a3d"/></radialGradient>'
    body += '<clipPath id="gc"><circle cx="560" cy="380" r="330"/></clipPath>'
    body += '<circle cx="560" cy="380" r="330" fill="url(#globe)"/>'
    body += '<g clip-path="url(#gc)"><ellipse cx="760" cy="380" rx="150" ry="360" fill="#020611" opacity="0.85"/>'
    body += '<ellipse cx="640" cy="380" rx="60" ry="360" fill="#f2a24a" opacity="0.5" filter="url(#soft)"/>'
    body += f'<ellipse cx="640" cy="380" rx="22" ry="360" fill="none" stroke="{GOLD}" stroke-width="2" opacity="0.75"/></g>'
    body += '<circle cx="560" cy="380" r="334" fill="none" stroke="#8cc2ff" stroke-width="4" opacity="0.35" filter="url(#glow)"/>'
    body += crescent(1060, 170, 40, 200, 0.12)
    return svg(body, GLOW)


def gear(cx, cy, r, teeth, rot=0, fill='#b98a35'):
    pts = []
    for i in range(teeth * 4):
        a = math.radians(rot) + 2 * math.pi * i / (teeth * 4)
        rr = r if (i % 4) in (0, 1) else r * 0.86
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    d = 'M' + ' L'.join(f'{f(x)} {f(y)}' for x, y in pts) + 'Z'
    out = f'<path d="{d}" fill="{fill}" stroke="#5a3d10" stroke-width="1.5"/>'
    out += f'<circle cx="{cx}" cy="{cy}" r="{f(r * 0.72)}" fill="#8a6524" stroke="#5a3d10" stroke-width="1.5"/>'
    for i in range(7):  # seven weekday segments
        a = math.radians(rot) + 2 * math.pi * i / 7
        out += f'<line x1="{cx}" y1="{cy}" x2="{f(cx + r * 0.72 * math.cos(a))}" y2="{f(cy + r * 0.72 * math.sin(a))}" stroke="#f3d79a" stroke-width="1.4" opacity="0.7"/>'
    out += f'<circle cx="{cx}" cy="{cy}" r="{f(r * 0.18)}" fill="#3a280a"/>'
    return out


def postponements():
    body = '<rect width="100%" height="100%" fill="#0c0a12"/>'
    body += '<radialGradient id="warm" cx="45%" cy="40%" r="70%"><stop offset="0" stop-color="#ffcf7a" stop-opacity="0.35"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>'
    body += '<rect width="100%" height="100%" fill="url(#warm)"/>'
    body += gear(480, 330, 210, 28, 4) + gear(835, 220, 150, 20, 12, '#c79a45') + gear(905, 500, 110, 15, 2, '#a97c30')
    return svg(body)


def tishrei():
    grads = sky('aut', [(0, '#0a0f26'), (0.55, '#2a2a55'), (0.85, '#a05a3a'), (1, '#e59a52')])
    grads += sky('dawn', [(0, '#0a1430'), (0.5, '#27406e'), (0.82, '#a87f8e'), (1, '#f6c98a')])
    b = '<rect x="0" y="0" width="640" height="640" fill="url(#aut)"/><rect x="640" y="0" width="640" height="640" fill="url(#dawn)"/>'
    b += stars(60, 10, 320, 640) + f'<g transform="translate(640 0)">{stars(50, 11, 300, 640)}</g>'
    # ecliptic: shallow on the left, steep on the right
    b += f'<line x1="60" y1="560" x2="620" y2="420" stroke="{GOLD}" stroke-width="1.6" opacity="0.8"/>'
    b += f'<line x1="900" y1="560" x2="1180" y2="80" stroke="{GOLD}" stroke-width="1.6" opacity="0.8"/>'
    b += gold_arcs(160, 560, [90], 300, 345, 1.4, 0.8) + gold_arcs(900, 560, [90], 285, 330, 1.4, 0.8)
    b += crescent(330, 502, 22, 160, 0.13) + crescent(1060, 300, 24, 120, 0.14)
    b += f'<rect x="0" y="560" width="{W}" height="80" fill="#0b0a14"/>'
    b += hills(14, 575, 25, '#0b0a14', 640, 640) + f'<g transform="translate(640 0)">{hills(15, 575, 25, "#0b0a14", 640, 640)}</g>'
    b += f'<line x1="640" y1="0" x2="640" y2="640" stroke="{GOLD}" stroke-width="2"/>'
    return svg(b, grads + GLOW)


def announcer():
    body = '<rect width="100%" height="100%" fill="#0b0f22"/>' + stars(70, 12)
    body += f'<rect x="210" y="70" width="860" height="500" rx="18" fill="{PARCH}"/><rect x="210" y="70" width="860" height="500" rx="18" fill="{PARCH}" filter="url(#paper)"/>'
    body += f'<rect x="240" y="100" width="800" height="440" rx="10" fill="none" stroke="{GOLD2}" stroke-width="6"/>'
    body += f'<rect x="256" y="116" width="768" height="408" rx="6" fill="none" stroke="{GOLD}" stroke-width="1.5"/>'
    for (x, y) in ((256, 116), (1024, 116), (256, 524), (1024, 524)):
        body += f'<circle cx="{x}" cy="{y}" r="22" fill="{GOLD}" opacity="0.9"/>'
        body += crescent(x, y, 14, 210, 0.2, '#fff6dc', False)
    for i in range(16):
        a = math.radians(i * 22.5)
        body += f'<line x1="{f(640 + 200 * math.cos(a))}" y1="{f(320 + 120 * math.sin(a))}" x2="{f(640 + 220 * math.cos(a))}" y2="{f(320 + 132 * math.sin(a))}" stroke="{GOLD2}" stroke-width="2" opacity="0.6"/>'
    return svg(body, PAPER + GLOW)


def sandbox():
    body = '<rect width="100%" height="100%" fill="#0a0e20"/>' + stars(120, 13)
    for i in range(5):
        y = 170 + i * 75
        x = 330 + (i * 173) % 520
        body += f'<rect x="240" y="{y - 4}" width="800" height="8" rx="4" fill="#2a3358"/>'
        body += f'<rect x="240" y="{y - 4}" width="{x - 240}" height="8" rx="4" fill="{GOLD2}"/>'
        body += f'<circle cx="{x}" cy="{y}" r="17" fill="{GOLD}" stroke="#6b4a12" stroke-width="2"/>'
    body += crescent(1110, 120, 34, 160, 0.16)
    return svg(body, GLOW)


def methods():
    body = '<rect width="100%" height="100%" fill="#0e0b08"/>'
    body += f'<path d="M140 140 L 630 110 L 630 560 L 140 590 Z" fill="{PARCH}"/><path d="M650 110 L 1140 140 L 1140 590 L 650 560 Z" fill="{PARCH}"/>'
    body += f'<path d="M140 140 L 630 110 L 630 560 L 140 590 Z M650 110 L 1140 140 L 1140 590 L 650 560 Z" fill="{PARCH}" filter="url(#paper)"/>'
    for col in range(3):
        for row in range(13):
            x, y = 190 + col * 140, 170 + row * 29 - col * 2
            body += f'<rect x="{x}" y="{y}" width="{90 - (row * 7 + col * 13) % 40}" height="5" rx="2" fill="#5a4320" opacity="0.6"/>'
    for row in range(13):
        body += f'<line x1="700" y1="{170 + row * 29}" x2="1090" y2="{176 + row * 29}" stroke="#5a4320" stroke-width="1" opacity="0.45"/>'
    body += f'<path d="M900 200 L 820 520 M900 200 L 990 520" stroke="{GOLD}" stroke-width="5" stroke-linecap="round"/><circle cx="900" cy="200" r="12" fill="{GOLD2}"/>'
    body += f'<path d="M 760 470 A 140 140 0 0 1 1040 470" stroke="#3b2a12" stroke-width="1.5" fill="none"/>'
    return svg(body, PAPER)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, fn in [('tile.svg', tile), ('hero.svg', hero), ('time-machine.svg', time_machine), ('deviation.svg', deviation),
                     ('drift-lab.svg', drift), ('meridian-map.svg', meridian), ('cases.svg', cases),
                     ('visibility-map.svg', visibility), ('postponements.svg', postponements),
                     ('tishrei-geometry.svg', tishrei), ('announcer.svg', announcer), ('sandbox.svg', sandbox),
                     ('methods.svg', methods)]:
        write(name, fn())
