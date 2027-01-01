"""Draws curves into a web page. You only use it, so you don't have to read it. Needs only Python."""

from pathlib import Path

COLOURS = ['#6fb7ff', '#ff8a5c', '#9be28f', '#f1d36b', '#d7a6ff']


def draw(curves, file='curves.html'):
    """curves is a dictionary of names and lists of numbers: {'front': [20.1, 20.3], ...}"""
    everything = [v for values in curves.values() for v in values]
    low, high = min(everything), max(everything)
    longest = max(len(values) for values in curves.values())
    across, up = 1000 / max(1, longest - 1), 340 / ((high - low) or 1)
    svg = ''
    for s in range(0, longest, 10):
        x = s * across
        svg += f'<line x1="{x:.1f}" x2="{x:.1f}" y1="0" y2="360" stroke="#333"/>'
        svg += f'<text x="{x + 4:.1f}" y="376" fill="#aaa" font-size="13">{s}</text>'
    names = ''
    for i, (name, values) in enumerate(curves.items()):
        colour = COLOURS[i % len(COLOURS)]
        points = ' '.join(
            f'{s * across:.1f},{350 - (v - low) * up:.1f}' for s, v in enumerate(values)
        )
        svg += f'<polyline points="{points}" fill="none" stroke="{colour}" stroke-width="2"/>'
        names += f'<b style="color:{colour};margin-right:24px">{name}</b>'
    page = (
        '<!doctype html><html lang="en"><meta charset="utf-8"><title>Curves</title>'
        '<body style="background:#000;color:#fff;font:16px monospace;max-width:1100px;margin:auto;'
        f'padding:16px"><p>{names} from {low:g} to {high:g}</p>'
        f'<svg viewBox="0 0 1000 384" style="width:100%">{svg}</svg></body></html>'
    )
    Path(file).write_text(page, encoding='utf-8')
    print('Now open', Path(file).resolve())
