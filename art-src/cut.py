# Turns the generated paintings into web layers: keys out the magenta / white backgrounds,
# despills the edges, splits the doors, and writes compressed WebP into public/art.
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public', 'art')
os.makedirs(OUT, exist_ok=True)


def load(name):
    return np.asarray(Image.open(os.path.join(HERE, name)).convert('RGB')).astype(np.float32)


def key_magenta(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    m = np.minimum(r, b) - g                      # how "magenta" a pixel is
    a = 1 - np.clip((m - 70) / (190 - 70), 0, 1)  # 70 → opaque, 190+ → clear
    # despill: pull red/blue back down towards green where magenta bled into the edge
    spill = np.clip(m, 0, None) * np.clip(1.4 - a, 0, 1)
    out = rgb.copy()
    out[..., 0] = r - spill * 0.55
    out[..., 2] = b - spill * 0.75
    # shave one pixel of fringe
    am = Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    return np.clip(out, 0, 255), np.asarray(am).astype(np.float32) / 255


def key_white_outside(rgb, thresh=232):
    """Clear only the white that is connected to the image border (keeps the cream inside the building)."""
    h, w, _ = rgb.shape
    light = (rgb.min(axis=2) > thresh).astype(np.uint8) * 255
    im = Image.fromarray(light, 'L')
    for seed in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0)]:
        if im.getpixel(seed) == 255:
            ImageDraw.floodfill(im, seed, 128)
    bg = (np.asarray(im) == 128)
    a = Image.fromarray(((~bg) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))
    return rgb, np.asarray(a).astype(np.float32) / 255


def feather(a, px=6):
    """Fade alpha to zero at every border so no leaf can ever end in a hard, straight cut."""
    h, w = a.shape
    ramp = lambda n: np.clip(np.arange(n) / px, 0, 1)
    return a * np.minimum.outer(np.minimum(ramp(h), ramp(h)[::-1]), np.minimum(ramp(w), ramp(w)[::-1]))


def save(rgb, a, name, max_w=None, q=82):
    if a is not None:
        a = feather(a)
    arr =np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8) if a is not None else np.clip(rgb, 0, 255).astype(np.uint8)
    im = Image.fromarray(arr, 'RGBA' if a is not None else 'RGB')
    if max_w and im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, name), 'WEBP', quality=q, method=6)
    print(name, im.size, os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')


save(load('backdrop.png'), None, 'backdrop.webp', q=80)
save(*key_magenta(load('haveli.png')), 'haveli.webp', max_w=1280)
for n in ['flowers', 'toran', 'side']:
    save(*key_magenta(load(n + '.png')), n + '.webp', max_w=1280 if n != 'side' else 900)
p_rgb, p_a = key_magenta(load('petals.png'))
save(p_rgb, p_a, 'petals.webp', max_w=512)

# the doors carry #HirviJeetGayi carved beside the seal (made by door-hashtag/: plain.py, letters.mjs, engrave.py)
d = load('doors-engraved.png' if os.path.exists(os.path.join(HERE, 'doors-engraved.png')) else 'doors.png')
h, w, _ = d.shape
save(d[:, : w // 2], None, 'door-l.webp', q=80)
save(d[:, w // 2:], None, 'door-r.webp', q=80)

# ---- section 2: the inner courtyard ----
save(load('courtyard.png'), None, 'courtyard.webp', q=80)
save(*key_magenta(load('arch.png')), 'arch.webp', max_w=1024)

# diyas: crop to the ledge, and find each flame so the page can give it a live glow
dr, da = key_magenta(load('diyas.png'))
rows = np.where((da > 0.5).any(1))[0]
top = max(0, rows.min() - 12)
dr, da = dr[top:], da[top:]
save(dr, da, 'diyas.webp', max_w=1280)
# flames are the highest points on the ledge: find the columns that rise well above the rest
h, w = da.shape
top_y = np.array([np.argmax(da[:, c] > 0.5) if (da[:, c] > 0.5).any() else h for c in range(w)])
lim = top_y.min() + (np.median(top_y) - top_y.min()) * 0.45
cols = np.where(top_y < lim)[0]
groups, start = [], None
for i, c in enumerate(cols):
    if start is None: start = c
    if i == len(cols) - 1 or cols[i + 1] - c > 10:
        groups.append((start, c)); start = None
flames = [[round((a + b) / 2 / w, 4), round(1 - (top_y[a:b + 1].min() + h * 0.09) / h, 4)] for a, b in groups if b - a >= 3]
import json
json.dump({'aspect': round(w / h, 4), 'flames': flames}, open(os.path.join(OUT, 'diyas.json'), 'w'))
print('flames', len(flames))

# ---- the haveli's inner doorway: a window into the courtyard ----
# A soft mask of the inner cusped arch (in the haveli painting's own UVs). The page shows the
# courtyard through it while we approach, then flies the camera through.
def door_mask(W=1536, H=1024, ss=4):
    import math
    L, R, bottom, spring, apex = 718, 815, 867, 704, 643
    cx, hw = (L + R) / 2, (R - L) / 2
    pts = []
    # left jamb up to the spring line, a cusped pointed arch over the top, right jamb down
    pts += [(L, bottom), (L, spring)]
    n = 60
    for i in range(n + 1):
        t = i / n                                   # 0 = left spring, 1 = right spring
        s = abs(2 * t - 1)                          # 1 at the springs, 0 at the apex
        x = cx + (2 * t - 1) * hw * (0.93 + 0.07 * s ** 4)  # the shoulders sit inside the cusps
        y = apex + (spring - apex) * (s ** 1.5)     # a pointed, slightly ogee profile
        y += 5.0 * abs(math.sin(math.pi * 3.0 * s)) * min(1, s * 6)  # the cusps
        pts.append((x, y))
    pts += [(R, spring), (R, bottom)]
    im = Image.new('L', (W * ss, H * ss), 0)
    ImageDraw.Draw(im).polygon([(x * ss, y * ss) for x, y in pts], fill=255)
    im = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.6))
    return im, pts

dm, dpts = door_mask()
dm.save(os.path.join(OUT, 'door-mask.png'), optimize=True)
print('door-mask.png', os.path.getsize(os.path.join(OUT, 'door-mask.png')) // 1024, 'KB')

# ---- section 3: one painted vignette per celebration, cropped to the painting with a soft margin ----
EVENTS = ['ganesh', 'haldi', 'sangeet', 'baraat', 'reception', 'pheras']
info = {}
for n in EVENTS:
    rgb, a = key_magenta(load(f'ev-{n}.png'))
    ys, xs = np.where(a > 0.05)
    pad = 24
    y0, y1 = max(0, ys.min() - pad), min(a.shape[0], ys.max() + pad)
    x0, x1 = max(0, xs.min() - pad), min(a.shape[1], xs.max() + pad)
    rgb, a = rgb[y0:y1, x0:x1], a[y0:y1, x0:x1]
    save(rgb, a, f'ev-{n}.webp', max_w=900)
    info[n] = round((x1 - x0) / (y1 - y0), 4)
json.dump(info, open(os.path.join(OUT, 'events.json'), 'w'))
print(info)

# ---- the timeline experiment: one painted setting per celebration, at its own time of day ----
for n in EVENTS:
    save(load(f'bg-{n}.png'), None, f'bg-{n}.webp', q=80)
# landscape versions of the same hours, for wide screens
for n in EVENTS:
    save(load(f'bgw-{n}.png'), None, f'bgw-{n}.webp', q=80)

# ---- section 4: the venue, on a painted map of Ujjain (portrait and landscape)
save(load('map.png'), None, 'map.webp', q=80)
save(load('mapw.png'), None, 'mapw.webp', q=80)

# ---- section 4 (v2): arriving at the palace itself, at golden hour (portrait and landscape)
save(load('palace.png'), None, 'palace.webp', q=82)
save(load('palacew.png'), None, 'palacew.webp', q=82)


# ---- section 5: the closing banner, sliced so the silk can unroll to any length and width
def key_grey_outside(rgb, tol=10):
    """Clear the flat grey studio background connected to the border, with a soft edge.
    (The ivory silk is close to the grey, so the tolerance stays tight and only border-connected grey goes.)"""
    bg = rgb[4, 4]
    dist = np.abs(rgb - bg).sum(axis=2)
    near = (dist < tol * 3).astype(np.uint8) * 255
    im = Image.fromarray(near).convert('L').copy()  # a writable copy, or the flood fill silently does nothing
    h, w = near.shape
    for seed in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, h - 1), (w // 2, 0)]:
        if im.getpixel(seed) == 255:
            ImageDraw.floodfill(im, seed, 128)
    bgmask = np.asarray(im) == 128
    a = Image.fromarray(((~bgmask) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    return np.asarray(a).astype(np.float32) / 255


def save_piece(rgb, a, name, q=86):
    arr = np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 1) * 255]).astype(np.uint8)
    os.makedirs(os.path.join(OUT, 'banner'), exist_ok=True)
    Image.fromarray(arr, 'RGBA').save(os.path.join(OUT, 'banner', name), 'WEBP', quality=q, method=6)
    print('banner/' + name, arr.shape[1], 'x', arr.shape[0])


def wrap_v(rgb, a, ov):
    """Make a vertical tile seamless: its last `ov` rows fade into the rows that follow the tile's start."""
    return rgb, a


bn = load('banner.png')
ba = key_grey_outside(bn)
S, P, OV = 236, 391, 64          # top piece ends at S; one repeat of the border is P rows
B0, B1 = 1180, 1500              # the hem, rod and tassels
L0, L1, R0, R1 = 170, 322, 702, 855
# the repeating middle: rows S..S+P, with the end cross-faded into the rows after S+P's start so it wraps
mid = bn[S:S + P].copy(); mida = ba[S:S + P].copy()
nxt = bn[S - OV:S]; nxta = ba[S - OV:S]               # what comes just before the tile's start
w = np.linspace(0, 1, OV)[:, None, None]
mid[P - OV:] = mid[P - OV:] * (1 - w) + nxt * w      # so the tile's end flows into its own start
mida[P - OV:] = mida[P - OV:] * (1 - w[..., 0]) + nxta * w[..., 0]
save_piece(bn[:S, L0:L1], ba[:S, L0:L1], 'tl.webp')
save_piece(bn[:S, R0:R1], ba[:S, R0:R1], 'tr.webp')
save_piece(bn[:S, 360:470], ba[:S, 360:470], 'tc.webp')            # plain rod over silk, stretched
loop = bn[:S, 462:562]; loopa = ba[:S, 462:562].copy()
# the grey inside the cord's loop isn't connected to the border, so clear it by colour (only above the rod)
inner = np.abs(loop[:130] - bn[4, 4]).sum(axis=2) < 30
loopa[:130][inner] = 0
ramp = np.clip(np.minimum(np.arange(100), np.arange(100)[::-1]) / 14, 0, 1)[None, :]
loopa = loopa * ramp                                                # melts into the stretched rod at both sides
save_piece(loop, loopa, 'loop.webp')
save_piece(mid[:, L0:L1], mida[:, L0:L1], 'ml.webp')
save_piece(mid[:, R0:R1], mida[:, R0:R1], 'mr.webp')
save_piece(mid[:, 360:660], mida[:, 360:660], 'mc.webp')
# the hem: its top fades in over the silk above it, so the join never shows
hem = bn[B0:B1].copy(); hema = ba[B0:B1].copy()
hema[:56] *= np.linspace(0, 1, 56)[:, None]
BL1, BR0, T0, T1 = 339, 683, 454, 568
save_piece(hem[:, L0:BL1], hema[:, L0:BL1], 'bl.webp')
save_piece(hem[:, BR0:R1], hema[:, BR0:R1], 'br.webp')
# one tassel's width of hem, repeated: blend its sides so the border runs on without a seam
t = hem[:, T0:T1].copy(); ta = hema[:, T0:T1].copy(); n = 18
wv = np.linspace(0, 1, n)[None, :, None]
t[:, -n:] = t[:, -n:] * (1 - wv) + hem[:, T0 - n:T0] * wv
save_piece(t, ta, 'bc.webp')
# the silk itself, for the 3D cloth: its side borders, a plain middle to stretch, and the hem
CL0, CL1, CR0, CR1 = 264, 340, 683, 760
save_piece(mid[:, CL0:CL1], np.ones_like(mida[:, CL0:CL1]), 'cl.webp')
save_piece(mid[:, CR0:CR1], np.ones_like(mida[:, CR0:CR1]), 'cr.webp')
save_piece(mid[:, 360:660], np.ones_like(mida[:, 360:660]), 'cc.webp')
H0, H1 = 1180, 1290                # silk, then the hem's border down to the middle of the bottom rod
hm = bn[H0:H1]
save_piece(hm[:, CL0:CL1], np.ones((H1 - H0, CL1 - CL0)), 'hl.webp')
save_piece(hm[:, CR0:CR1], np.ones((H1 - H0, CR1 - CR0)), 'hr.webp')
hc = hm[:, T0:T1].copy()
hc[:, -n:] = hc[:, -n:] * (1 - wv) + hm[:, T0 - n:T0] * wv
save_piece(hc, np.ones((H1 - H0, T1 - T0)), 'hc.webp')
# the top rod's ends, wide enough to include the borders' inner lines (they meet the cloth below)
save_piece(bn[:S, 170:340], ba[:S, 170:340], 'tl2.webp')
save_piece(bn[:S, 683:855], ba[:S, 683:855], 'tr2.webp')
