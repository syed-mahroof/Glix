import math, sys, os
out = sys.argv[1]
def svg(body, bg=None):
    b = f'<rect width="256" height="256" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">{b}{body}</svg>'

def orbit(ink, gap):
    # gyroscope, not Saturn: orbit hugs the lens (rx 1.6r, ry 0.8r), tilted -35deg
    full  = '<ellipse cx="128" cy="128" rx="98" ry="50" fill="none" stroke="INK" stroke-width="16"/>'
    front = 'M35.9 145.1 A98 50 0 0 0 220.1 145.1'  # trimmed off the arc ends: no seam
    g = 'transform="rotate(-35 128 128)"'
    return (f'<g {g}>' + full.replace('INK', ink) + '</g>'
            f'<circle cx="128" cy="128" r="58" fill="none" stroke="{gap}" stroke-width="32"/>'
            f'<circle cx="128" cy="128" r="58" fill="none" stroke="{ink}" stroke-width="20"/>'
            f'<path {g} d="{front}" fill="none" stroke="{gap}" stroke-width="26"/>'
            f'<path {g} d="{front}" fill="none" stroke="{ink}" stroke-width="16"/>'
            f'<circle cx="128" cy="128" r="16" fill="{ink}"/>')

def eclipse(ink, gap):
    # outer r96 @ centre, inner r78 shifted down-left 14px: rim 4px..32px, thickest upper-right
    d = 'M224 128 A96 96 0 1 0 32 128 A96 96 0 1 0 224 128 Z M196.1 132 A78 78 0 1 0 40.1 132 A78 78 0 1 0 196.1 132 Z'
    return f'<path fill-rule="evenodd" fill="{ink}" d="M224 128a96 96 0 1 0-192 0a96 96 0 1 0 192 0ZM188.9 142.1a74 74 0 1 0-148 0a74 74 0 1 0 148 0Z"/>'

def glens(ink, gap):
    r = 84; a0 = math.radians(300)
    sx, sy = 128 + r*math.cos(a0), 128 + r*math.sin(a0)
    return (f'<path d="M{sx:.1f} {sy:.1f} A{r} {r} 0 1 0 {128+r} 128 L170 128" fill="none" stroke="{ink}" '
            f'stroke-width="34" stroke-linejoin="miter"/>'
            f'<circle cx="128" cy="128" r="19" fill="{ink}"/>')

for name, fn in [('a-orbit', orbit), ('b-eclipse', eclipse), ('c-glens', glens)]:
    open(os.path.join(out, f'{name}.svg'), 'w').write(svg(fn('#000', '#fff')))
    open(os.path.join(out, f'{name}-neon.svg'), 'w').write(svg(fn('#E4FA1A', '#000'), bg='#000'))
