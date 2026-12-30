"""Renders a synthetic phone photo of a flat RSC blank with reference cards. Usage: render.py out.jpg [seed] [cards] [tilt]"""
import os, sys, json, re, pathlib, numpy as np, cv2
PK, PG, PT = (float(v) for v in (sys.argv[6].split(',') if len(sys.argv) > 6 else (1, 0, 1)))  # card print: scale, ink spread per side (mm), thickness (mm)
out, seed, ncards, tilt = sys.argv[1], int((sys.argv + [1])[2] if len(sys.argv) > 2 else 1), int(sys.argv[3]) if len(sys.argv) > 3 else 1, float(sys.argv[4]) if len(sys.argv) > 4 else 14
rng = np.random.default_rng(seed); S = 5  # px per mm on the plane
L, W, D, tab, slot = 300, 200, 180, 35, 8
fl = W / 2 + 2; Y0, Y1 = fl, fl + D; xs = [tab, tab + L, tab + L + W, tab + 2 * L + W, tab + 2 * L + 2 * W - 3]; Ht = 2 * fl + D; h = slot / 2
P = [(xs[0], Y0 + 0), (xs[0], 0)]
for x in xs[1:4]: P += [(x - h, 0), (x - h, Y0), (x + h, Y0), (x + h, 0)]
P += [(xs[4], 0), (xs[4], Ht)]
for x in xs[3:0:-1]: P += [(x + h, Ht), (x + h, Y1), (x - h, Y1), (x - h, Ht)]
P += [(xs[0], Ht), (xs[0], Y1), (0, Y1 - 12), (0, Y0 + 12)]
HOLES = []; TRAY = os.environ.get('TRAY')  # a die-cut tray instead: round and cut corners, half-round notches, tabs and cutouts. Points are x, y, bulge.
def flat(B):
    o = []
    for i, (x, y, b) in enumerate(B):
        o.append((x, y)); u, v, _ = B[(i + 1) % len(B)]
        if not b: continue
        L = np.hypot(u - x, v - y); a = 4 * np.arctan(b); rr = L / 2 / abs(np.sin(a / 2)); k_ = L / 2 / np.tan(a / 2); c = ((x + u) / 2 - (v - y) / L * k_, (y + v) / 2 + (u - x) / L * k_); a0 = np.arctan2(y - c[1], x - c[0])
        o += [(c[0] + rr * np.cos(a0 + a * i_ / 40), c[1] + rr * np.sin(a0 + a * i_ / 40)) for i_ in range(1, 40)]
    return o
if TRAY:
    K = np.tan(np.pi / 8); BP = [(110, 0, 0), (690, 0, 0), (690, 80, 0), (720, 80, 0), (780, 114.64, 0), (780, 170, -1), (780, 230, 0), (780, 300, K), (760, 320, 0), (690, 320, 0), (690, 400, 0), (110, 400, 0), (110, 320, 0), (40, 320, K), (20, 300, 0), (20, 260, 0), (0, 240, 0), (0, 160, 0), (20, 140, 0), (20, 100, K), (40, 80, 0), (110, 80, 0)]
    P = flat(BP); xs = [110, 250, 450, 600, 780]; Ht = 400; Y0, Y1 = 80, 320
    CI = lambda x, y, r_: [(x - r_, y, 1), (x + r_, y, 1)]; HB = [CI(70, 200, 17.5), CI(730, 280, 16), CI(400, 300, 12), [(180, 30, 0), (240, 30, 0), (240, 42, 0), (180, 42, 0)], [(375, 345, 0), (435, 345, 1), (435, 375, 0), (375, 375, 1)], [(150, 170, 0), (230, 170, 0), (230, 250, 0), (150, 250, 0)], [(600, 25, 0), (620, 25, 0), (617, 60, 1), (603, 60, 0)]]
    HOLES = [flat(b_) for b_ in HB]
TW, TH = 1500, 1000; ox, oy = (TW - xs[4]) / 2, (TH - Ht) / 2
def noise(sz, n):
    a = cv2.resize(rng.normal(0, 1, (sz, sz)).astype(np.float32), (TW * S, TH * S), interpolation=cv2.INTER_CUBIC); return a[..., None] * n
im = np.full((TH * S, TW * S, 3), (118, 120, 122), np.float32) + noise(9, 5) + noise(400, 6)
if len(sys.argv) > 5 and sys.argv[5] == 'wood':  # planks in a brown close to kraft, with dark joints
    im[:] = (62, 92, 128); im += cv2.resize(rng.normal(0, 9, (900, 12)).astype(np.float32), (TW * S, TH * S), interpolation=cv2.INTER_CUBIC)[..., None]
    for i in range(0, TH * S, 95 * S): im[i:i + 95 * S] += rng.normal(0, 9); im[i:i + 2 * S] *= 0.5
if len(sys.argv) > 5 and sys.argv[5] == 'light': im += 95
q = lambda pts: np.round(((np.array(pts) + (ox, oy)) * S - .5) * 16).astype(np.int32)
sh = np.zeros(im.shape[:2], np.float32); cv2.fillPoly(sh, [q(P) + 16 * S], 1.0, shift=4); [cv2.fillPoly(sh, [q(b_) + 16 * S], 0.0, shift=4) for b_ in HOLES]; im *= 1 - 0.35 * cv2.GaussianBlur(sh, (0, 0), 1.5 * S)[..., None]
mask = np.zeros(im.shape[:2], np.uint8); cv2.fillPoly(mask, [q(P)], 255, cv2.LINE_AA, 4); [cv2.fillPoly(mask, [q(b_)], 0, cv2.LINE_AA, 4) for b_ in HOLES]
kraft = np.full(im.shape, (105, 150, 188), np.float32) + noise(12, 4) + noise(700, 3)
kraft = np.clip(kraft, 0, 255).astype(np.uint8)
PANEL = os.environ.get('PANEL')  # b,g,r of a printed last panel, flaps included; OBJECT: something of that colour lying on the floor against the box
if PANEL: kraft[:, int((xs[3] + h + ox) * S):] = np.clip(np.array([float(v) for v in PANEL.split(',')]) + noise(300, 3)[:, int((xs[3] + h + ox) * S):], 0, 255)
if os.environ.get('OBJECT'): im[int((oy + Ht - 1) * S):int((oy + Ht + 70) * S), int((ox + 420) * S):int((ox + 520) * S)] = [float(v) for v in os.environ['OBJECT'].split(',')]
def ln(a, b): cv2.line(kraft, tuple(map(int, q([a])[0])), tuple(map(int, q([b])[0])), (80, 120, 155), int(1.5 * S), cv2.LINE_AA, 4)
for y in (Y0, Y1): ln((xs[0], y), (xs[4], y))
for x in xs[:4]: ln((x, Y0), (x, Y1))
if not TRAY: cv2.putText(kraft, 'FRAGIL', tuple(map(int, (q([(xs[0] + 60, Y0 + 140)])[0] / 16))), cv2.FONT_HERSHEY_DUPLEX, 9, (40, 50, 60), 22, cv2.LINE_AA)
a = mask[..., None] / 255; im = im * (1 - a) + kraft * a
im = np.clip(im, 0, 255).astype(np.uint8)
src = (pathlib.Path(__file__).parent.parent / 'js/card.js').read_text(); codes = re.findall(r"'([01]{18})'", src)
CW, CH, m, b, qz = 84, 54, 2, 5, 5
w, hh = 4032, 3024; f = 26 / 43.27 * np.hypot(w, hh); t = np.radians(tilt); ry = np.radians(tilt * 0.6); rz = np.radians(3); T0 = [0, 0, 1050.0]
if os.environ.get('VIEW'): v_ = [float(v) for v in os.environ['VIEW'].split(',')]; t, ry, rz = np.radians(v_[:3]); T0 = v_[3:]  # tilt, roll, turn, then the box's place in front of the camera
Rx = np.array([[1, 0, 0], [0, np.cos(t), -np.sin(t)], [0, np.sin(t), np.cos(t)]]); Ry = np.array([[np.cos(ry), 0, np.sin(ry)], [0, 1, 0], [-np.sin(ry), 0, np.cos(ry)]]); Rz = np.array([[np.cos(rz), -np.sin(rz), 0], [np.sin(rz), np.cos(rz), 0], [0, 0, 1]])
R = Rx @ Ry @ Rz; T = np.array(T0); C = -R.T @ T; LIFT = abs(C[2]) / (abs(C[2]) - PT)  # a raised card covers the area it projects to on the floor
def card(i, cx, cy, ang):
    # Exact pixel slices at 50 px/mm: cv2.fillPoly would grow every shape by about half a pixel.
    Z = 50; tx = np.full((round(CH * Z), round(CW * Z), 3), (232, 236, 236), np.uint8)
    def rect(x, y, w, hh, col): tx[round(y * Z):round((y + hh) * Z), round(x * Z):round((x + w) * Z)] = col
    g = PG; rect(m - g, m - g, CW - 2 * m + 2 * g, CH - 2 * m + 2 * g, (32, 30, 30)); rect(m + b + g, m + b + g, CW - 2 * (m + b + g), CH - 2 * (m + b + g), (232, 236, 236))
    gx = m + b + qz; cw, ch = (CW - 2 * gx) / 6, (CH - 2 * gx) / 3
    for k, v in enumerate(codes[0]):
        if v == '1': rect(gx + k % 6 * cw, gx + k // 6 * ch, cw, ch, (32, 30, 30))
    if os.environ.get('GHOST'):  # black comb on the back showing through the white: darkens it by this fraction
        gh = np.zeros(tx.shape[:2], bool)
        def mark(x, y, w, hh): gh[max(0, round(y * Z)):round((y + hh) * Z), max(0, round(x * Z)):round((x + w) * Z)] = True
        for L_, p, f_ in ((CW, 304.8 / 39, lambda v: mark(CW - v - 1, 0, 1, 6)), (CW, 304.8 / 47, lambda v: mark(CW - v - 1, CH - 6, 1, 6)), (CH, 304.8 / 90, lambda v: mark(CW - 6, v, 6, 1))):
            n = int((L_ - 12) // p); [f_((L_ - n * p) / 2 + i * p - 0.5) for i in range(n + 1)]
        tx[gh & (tx[..., 0] > 100)] = (np.array((232, 236, 236)) * (1 - float(os.environ['GHOST']))).astype(np.uint8)
    k = S / Z * PK * LIFT; cx, cy = [(v + o - h - q) * LIFT + h + q - o for v, o, h, q in ((cx, ox, TW / 2, C[0]), (cy, oy, TH / 2, C[1]))]; c, s = np.cos(ang) * k, np.sin(ang) * k; ex, ey = (cx + ox) * S, (cy + oy) * S; hx, hy = CW * Z / 2, CH * Z / 2
    # Pixel centres sit at +0.5 on both sides of the mapping.
    A = np.array([[c, -s, ex - c * hx + s * hy + (c - s) / 2 - .5], [s, c, ey - s * hx - c * hy + (s + c) / 2 - .5]])
    tx = cv2.GaussianBlur(tx, (0, 0), Z / S / 2.5); size = (im.shape[1], im.shape[0])
    al = cv2.warpAffine(np.ones(tx.shape[:2], np.float32), A, size)[..., None]; im[:] = (im * (1 - al) + cv2.warpAffine(tx, A, size) * al).astype(np.uint8)
spots = [(xs[2] + 170, Y0 + 95, 0.2), (tab + 80, Y0 + 40, -0.4), (xs[4] - 80, Ht - 60, 1.3), (tab + 100, Ht - 60, 2.9)]
if ncards == 1: spots[0] = (xs[2] + 30, 200, 0.15) if TRAY else (xs[2] - 90, Y0 + 90, 0.15)
for i in range(ncards): card(i, *spots[i])
# Camera: 4032x3024, slight lens distortion, tilted.
K = np.array([[f, 0, w / 2], [0, f, hh / 2], [0, 0, 1]])
H = K @ np.column_stack([R[:, 0], R[:, 1], T]) @ np.array([[1 / S, 0, -TW / 2], [0, 1 / S, -TH / 2], [0, 0, 1]])
Hi = np.linalg.inv(H); u, v = np.meshgrid(np.arange(w) + .5, np.arange(hh) + .5); r = np.hypot(w, hh) / 2; du, dv = (u - w / 2) / r, (v - hh / 2) / r; k = 1 + 0.004 * (du**2 + dv**2)
X = np.stack([du * k * r + w / 2, dv * k * r + hh / 2, np.ones_like(u)], -1) @ Hi.T
PX, PY = X[..., 0] / X[..., 2], X[..., 1] / X[..., 2]
if os.environ.get('LIFT'):  # flaps springing up, mm at the left, right, top and bottom edge: seen further from the point below the camera
    hs = [float(v_) for v_ in os.environ['LIFT'].split(',')]; fx, fy = (C[0] + TW / 2) * S, (C[1] + TH / 2) * S; x_, y_ = PX, PY
    for _ in range(6):
        u_ = (x_ / S - ox - xs[4] / 2) / (xs[4] / 2); v_ = (y_ / S - oy - Ht / 2) / (Ht / 2); e_ = np.where(u_ < 0, hs[0], hs[1]) * np.clip(np.abs(u_), 0, 1.05) ** 2 + np.where(v_ < 0, hs[2], hs[3]) * np.clip(np.abs(v_), 0, 1.05) ** 2; k_ = 1 - e_ / abs(C[2]); x_ = fx + (PX - fx) * k_; y_ = fy + (PY - fy) * k_
    PX, PY = x_, y_
ph = cv2.remap(im.astype(np.float32), (PX - .5).astype(np.float32), (PY - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
ph = cv2.GaussianBlur(ph, (0, 0), 0.9); ph *= (1 - 0.25 * (du**2 + dv**2))[..., None] * (1 + 0.12 * du)[..., None]; ph += rng.normal(0, 3, ph.shape)
cv2.imwrite(out, np.clip(ph, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88])
print(json.dumps(dict(tilt=float(np.degrees(np.arccos(R[2, 2]))), w=xs[4], h=Ht, poly=[[float(x), float(y)] for x, y in P], corners=len(BP) if TRAY else len(P), holes=[[[float(x), float(y)] for x, y in b_] for b_ in HOLES])))
