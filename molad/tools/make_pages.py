"""Write the small HTML shells for each module page (the content is built by js/pages/<id>.js).
Run: python3 molad/tools/make_pages.py
"""
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
V = '1'  # bump to bust caches after big changes

PAGES = {
    'time-machine': ('Time Machine', 'The molad, the mean and the true new moon, sunsets and the crescent for any month from AM 1.'),
    'deviation': ('Deviation Explorer', 'Molad minus the real new moon, for every month across fourteen thousand years.'),
    'drift-lab': ('Drift Lab', 'Why the molad slowly runs late: tides, the receding moon and the slowing Earth.'),
    'meridian-map': ('Meridian Map', 'Whose clock is the molad keeping? The meridian where molad and new moon agree.'),
    'sandbox': ('Calendar Sandbox', 'Build a rule for starting the month and run it over any range of years.'),
    'cases': ('Case Files', 'Talmudic and historical episodes about the new moon, tested against the sky.'),
    'visibility-map': ('Crescent Visibility Map', 'Where on Earth the new crescent could be seen on a given evening.'),
    'postponements': ('Postponement Machine', 'Lo ADU, molad zaken, GaTaRaD and BeTU\'TaKPaT, step by step, for any year.'),
    'tishrei-geometry': ('Why Tishrei Is Different', 'The angle of the ecliptic at sunset and sunrise through the year.'),
    'announcer': ('Molad Announcer', 'The molad for any month as announced in shul, with the real new moon alongside.'),
    'methods': ('Methods and Sources', 'Every algorithm, model, assumption and source behind the Molad pages.'),
}

TEMPLATE = '''<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title} · Molad · ches.uk</title>
<meta name="description" content="{desc}">
<meta property="og:title" content="{title} · Molad">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="https://ches.uk/molad/assets/img/{id}.svg">
<link rel="icon" href="../assets/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=STIX+Two+Text:ital@0;1&family=Frank+Ruhl+Libre:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../assets/molad.css?v={v}">
<script>try{{if(localStorage.getItem('molad-theme')==='light')document.documentElement.setAttribute('data-theme','light')}}catch(e){{}}</script>
</head>
<body>
<main id="app"><noscript><p>This page builds its charts in your browser, so it needs JavaScript switched on.</p></noscript></main>
<script type="module" src="../js/pages/{id}.js?v={v}"></script>
</body>
</html>
'''

for pid, (title, desc) in PAGES.items():
    d = os.path.join(ROOT, pid)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, 'index.html'), 'w') as fh:
        fh.write(TEMPLATE.format(id=pid, title=title, desc=desc, v=V))
    print(pid)
