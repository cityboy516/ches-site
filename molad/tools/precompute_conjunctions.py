"""Precompute true geocentric conjunctions (new moons) from JPL DE441.

Output (committed to the repo):
  molad/assets/data/conj-de441.f32   little-endian float32, one value per lunation k from K0 to K1:
                                     (true conjunction TT) - (Meeus mean new moon k, TT), in seconds
  molad/assets/data/conj-de441.json  metadata: k range, definition, and a comparison with Meeus ch. 49

Conjunction = the instant the geocentric APPARENT ecliptic longitudes (ecliptic and equinox of date)
of the moon and the sun are equal. Everything is in TT, so no ΔT model is involved here.

Usage (the ephemeris is ~3.3 GB, keep it outside the repo):
  mkdir -p ~/.cache/de441 && cd ~/.cache/de441
  curl -O https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de441_part-1.bsp
  curl -O https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de441_part-2.bsp
  pip install skyfield numpy
  python molad/tools/precompute_conjunctions.py ~/.cache/de441
"""
import json
import math
import os
import sys
import time

import numpy as np
from skyfield.api import load_file, load
from skyfield.framelib import ecliptic_frame

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, '..', 'assets', 'data')

YEAR_FROM, YEAR_TO = -4000, 10000          # astronomical years
K_EPOCH, LUN = 2451550.09766, 29.530588861
D2R = math.pi / 180


def mean_jde(k):
    T = k / 1236.85
    return K_EPOCH + LUN * k + 0.00015437 * T**2 - 0.000000150 * T**3 + 0.00000000073 * T**4


def meeus_true_jde(k):
    """Meeus ch. 49 (same as the JS engine), vectorised."""
    T = k / 1236.85
    jde = mean_jde(k)
    E = 1 - 0.002516 * T - 0.0000074 * T**2
    M = (2.5534 + 29.10535670 * k - 0.0000014 * T**2 - 0.00000011 * T**3) * D2R
    Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T**2 + 0.00001238 * T**3 - 0.000000058 * T**4) * D2R
    F = (160.7108 + 390.67050284 * k - 0.0016118 * T**2 - 0.00000227 * T**3 + 0.000000011 * T**4) * D2R
    Om = (124.7746 - 1.56375588 * k + 0.0020672 * T**2 + 0.00000215 * T**3) * D2R
    s = np.sin
    c = (-0.40720*s(Mp) + 0.17241*E*s(M) + 0.01608*s(2*Mp) + 0.01039*s(2*F)
         + 0.00739*E*s(Mp-M) - 0.00514*E*s(Mp+M) + 0.00208*E*E*s(2*M)
         - 0.00111*s(Mp-2*F) - 0.00057*s(Mp+2*F) + 0.00056*E*s(2*Mp+M)
         - 0.00042*s(3*Mp) + 0.00042*E*s(M+2*F) + 0.00038*E*s(M-2*F)
         - 0.00024*E*s(2*Mp-M) - 0.00017*s(Om) - 0.00007*s(Mp+2*M)
         + 0.00004*s(2*Mp-2*F) + 0.00004*s(3*M) + 0.00003*s(Mp+M-2*F)
         + 0.00003*s(2*Mp+2*F) - 0.00003*s(Mp+M+2*F) + 0.00003*s(Mp-M+2*F)
         - 0.00002*s(Mp-M-2*F) - 0.00002*s(3*Mp+M) + 0.00002*s(4*Mp))
    A = [299.77+0.107408*k-0.009173*T**2, 251.88+0.016321*k, 251.83+26.651886*k,
         349.42+36.412478*k, 84.66+18.206239*k, 141.74+53.303771*k, 207.14+2.453732*k,
         154.84+7.306860*k, 34.52+27.261239*k, 207.19+0.121824*k, 291.34+1.844379*k,
         161.72+24.198154*k, 239.56+25.513099*k, 331.55+3.592518*k]
    co = [325, 165, 164, 126, 110, 62, 60, 56, 47, 42, 40, 37, 35, 23]
    pl = sum(cc * 1e-6 * s(a * D2R) for cc, a in zip(co, A))
    return jde + c + pl


def main(eph_dir):
    ts = load.timescale(builtin=True)
    parts = [load_file(os.path.join(eph_dir, f'de441_part-{i}.bsp')) for i in (1, 2)]
    # split time between the two files (end of part 1)
    split_jd = 0.5 * (min(s.spk_segment.end_jd for s in parts[0].segments)
                      + max(s.spk_segment.start_jd for s in parts[1].segments))  # middle of the overlap

    k0 = math.ceil((YEAR_FROM - 2000) * 12.3685)
    k1 = math.floor((YEAR_TO - 2000) * 12.3685)
    ks = np.arange(k0, k1 + 1, dtype=np.float64)
    print(f'{len(ks)} lunations, k = {k0}..{k1}')
    guess = meeus_true_jde(ks)
    result = np.empty_like(guess)

    def elong(eph, jd):
        t = ts.tt_jd(jd)
        e = eph['earth'].at(t)
        _, lm, _ = e.observe(eph['moon']).apparent().frame_latlon(ecliptic_frame)
        _, ls, _ = e.observe(eph['sun']).apparent().frame_latlon(ecliptic_frame)
        d = (lm.degrees - ls.degrees + 180.0) % 360.0 - 180.0
        return d

    t_start = time.time()
    CH = 20000
    for i in range(0, len(ks), CH):
        jd = guess[i:i + CH].copy()
        for which, eph in enumerate(parts):
            mask = (jd < split_jd) if which == 0 else (jd >= split_jd)
            if not mask.any():
                continue
            x = jd[mask]
            for _ in range(6):
                d1 = elong(eph, x)
                d2 = elong(eph, x + 0.01)
                rate = (d2 - d1) / 0.01           # deg/day
                step = -d1 / rate
                x = x + step
                if np.max(np.abs(step)) * 86400 < 0.01:
                    break
            jd[mask] = x
        result[i:i + CH] = jd
        print(f'  {i + len(jd)}/{len(ks)}  ({time.time() - t_start:.0f}s)')

    resid = (result - mean_jde(ks)) * 86400.0
    os.makedirs(OUT_DIR, exist_ok=True)
    resid.astype('<f4').tofile(os.path.join(OUT_DIR, 'conj-de441.f32'))

    meeus_err = (guess - result) * 86400.0    # Meeus minus DE441, seconds
    years = 2000 + ks / 12.3685
    comparison = []
    for y0 in range(YEAR_FROM, YEAR_TO, 1000):
        m = (years >= y0) & (years < y0 + 1000)
        if m.any():
            comparison.append({'from': y0, 'to': y0 + 1000,
                               'meanDiffMin': round(float(meeus_err[m].mean()) / 60, 2),
                               'rmsMin': round(float(np.sqrt((meeus_err[m] ** 2).mean())) / 60, 2),
                               'maxAbsMin': round(float(np.abs(meeus_err[m]).max()) / 60, 2)})
    meta = {
        'source': 'JPL DE441 (de441_part-1.bsp, de441_part-2.bsp) via Skyfield ' + __import__('skyfield').__version__,
        'definition': 'geocentric apparent ecliptic longitude of moon = that of sun (ecliptic and equinox of date)',
        'timeScale': 'TT',
        'encoding': 'float32 little-endian, seconds, value = trueConjunctionTT - meeusMeanNewMoonTT(k)',
        'k0': int(k0), 'k1': int(k1), 'count': int(len(ks)),
        'meeusMinusDe441ByMillennium': comparison,
        'generated': time.strftime('%Y-%m-%d'),
    }
    with open(os.path.join(OUT_DIR, 'conj-de441.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print(json.dumps(comparison, indent=1))


if __name__ == '__main__':
    main(os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/.cache/de441'))
