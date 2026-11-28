"""Extra characters, props and sets for 'The White Death: Part 1'.
Run: python3 blender/build_film_assets.py   (reuses helpers from build_assets.py)"""
import sys, math, random
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_assets import *          # noqa: F401,F403  (helpers, palettes, avatar, tree_assets, log_house, export, clear ...)
from PIL import Image, ImageDraw

rng = random.Random(1939)

# ------------------------------------------------------------------ faces
def face2(path, style):
    S = 512; im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); ink = (40, 28, 24, 255)
    ey = 232
    for ex in (176, 336):
        if style == "focused":   # narrowed, determined eyes
            d.ellipse([ex - 24, ey - 22, ex + 24, ey + 26], fill=ink)
            d.ellipse([ex - 10, ey - 14, ex + 2, ey - 2], fill=(255, 255, 255, 255))
        else:
            d.ellipse([ex - 25, ey - 38, ex + 25, ey + 38], fill=ink)
            d.ellipse([ex - 12, ey - 27, ex + 3, ey - 10], fill=(255, 255, 255, 255))
    if style == "focused":
        d.line([(140, 178), (210, 194)], fill=ink, width=14); d.line([(302, 194), (372, 178)], fill=ink, width=14)
        d.line([(222, 346), (290, 346)], fill=ink, width=12)
    elif style == "stern":
        d.line([(142, 160), (208, 166)], fill=ink, width=14); d.line([(304, 166), (370, 160)], fill=ink, width=14)
        d.line([(214, 344), (298, 344)], fill=ink, width=12)
    elif style == "grin":
        d.line([(146, 158), (204, 150)], fill=ink, width=12); d.line([(308, 150), (366, 158)], fill=ink, width=12)
        d.chord([190, 296, 322, 388], start=0, end=180, fill=(120, 40, 40, 255))
        d.chord([206, 296, 306, 326], start=0, end=180, fill=(255, 255, 255, 255))
    elif style == "talk":
        d.line([(146, 156), (204, 150)], fill=ink, width=12); d.line([(308, 150), (366, 156)], fill=ink, width=12)
        d.ellipse([226, 318, 286, 378], fill=(120, 40, 40, 255))
    else:  # calm (Simo)
        d.line([(146, 160), (204, 152)], fill=ink, width=12); d.line([(308, 152), (366, 160)], fill=ink, width=12)
        d.arc([196, 300, 316, 380], start=20, end=160, fill=ink, width=13)
    for cx in (130, 382):
        d.ellipse([cx - 30, 300, cx + 30, 334], fill=(232, 120, 110, 60))
    im.save(path)

# ------------------------------------------------------------------ uniformed / winter avatars
def avatar2(name, pal, top, headwear, face, rifle_on_back=False):
    """top: 'jacket' (grey uniform) | 'snowsuit'.  headwear: 'kepi' | 'hood'."""
    root = empty(name); hips = empty("Hips", (0, 0, 1.0), root); B = 0.06
    M = lambda k, r=0.65: mat(f"{name}_{k}", pal[k], r)
    box("Torso", (1.0, 0.5, 1.0), (0, 0, 0.5), M("top"), B, hips)
    if top == "jacket":
        box("Collar", (0.56, 0.54, 0.12), (0, 0, 0.95), M("top"), 0.04, hips)
        for sx in (-1, 1):
            box(f"Tab{sx}", (0.1, 0.02, 0.08), (sx * 0.17, -0.275, 0.93), M("tab", 0.5), 0.01, hips)
            box(f"Pocket{sx}", (0.26, 0.03, 0.2), (sx * 0.24, -0.262, 0.68), M("top"), 0.02, hips)
            box(f"Flap{sx}", (0.28, 0.035, 0.06), (sx * 0.24, -0.266, 0.79), M("trim"), 0.015, hips)
        for i in range(5):
            obj(f"Button{i}", with_mat(ico_mesh(f"btn{i}", 0.03, 1), M("brass", 0.3)), None, (0, -0.272, 0.86 - i * 0.16), hips, scale=(1, 0.5, 1))
        box("Belt", (1.03, 0.54, 0.09), (0, 0, 0.1), M("belt", 0.5), 0.02, hips)
        box("Buckle", (0.14, 0.03, 0.08), (0, -0.28, 0.1), M("brass", 0.3), 0.01, hips)
        box("Strap", (0.08, 0.54, 1.0), (0.22, 0, 0.5), M("belt", 0.5), 0.01, hips, rot=(0, 0.42, 0))
    else:  # snowsuit: smock with drawstring and slightly puffy shape
        box("Smock", (1.05, 0.56, 0.9), (0, 0, 0.47), M("top"), 0.12, hips)
        box("Belt", (1.06, 0.58, 0.08), (0, 0, 0.12), M("trim", 0.7), 0.03, hips)
        box("Scarf", (0.66, 0.6, 0.16), (0, 0, 0.98), M("scarf", 0.9), 0.07, hips)
    neck = empty("Neck", (0, 0, 1.0), hips)
    box("Head", (0.62, 0.6, 0.6), (0, 0, 0.33), M("skin", 0.55), 0.17, neck, seg=4)
    fp = f"{OUT}/face_{name.lower()}.png"; face2(fp, face)
    obj("FaceDecal", with_mat(decal_plane("face", 0.5, 0.5), decal_material(f"{name}_Face", fp)), None, (0, -0.3025, 0.31), neck)
    if headwear == "kepi":
        box("Kepi", (0.66, 0.64, 0.3), (0, 0.01, 0.66), M("top"), 0.07, neck, seg=3)
        box("KepiTop", (0.6, 0.66, 0.06), (0, 0.04, 0.81), M("top"), 0.03, neck)
        box("Peak", (0.6, 0.24, 0.045), (0, -0.37, 0.53), M("peak", 0.4), 0.02, neck, rot=(math.radians(-14), 0, 0))
        obj("Cockade", with_mat(ico_mesh("cockade", 0.05, 1), M("brass", 0.3)), None, (0, -0.33, 0.68), neck, scale=(1, 0.4, 1))
        box("HairBack", (0.6, 0.1, 0.12), (0, 0.27, 0.47), M("hair", 0.8), 0.04, neck)
    else:  # white hood framing the face, plus a face-mask scarf the animation can raise
        box("HoodBack", (0.74, 0.5, 0.78), (0, 0.1, 0.38), M("top"), 0.2, neck, seg=4)
        box("HoodTop", (0.7, 0.66, 0.2), (0, 0.0, 0.7), M("top"), 0.09, neck, seg=3)
        for sx in (-1, 1):
            box(f"HoodSide{sx}", (0.08, 0.62, 0.62), (sx * 0.345, 0.0, 0.34), M("top"), 0.04, neck)
        mask = empty("Mask", (0, -0.31, 0.0), neck)                  # raised by the animation (z from 0 to ~0.24)
        box("MaskCloth", (0.66, 0.08, 0.26), (0, 0, 0.13), M("scarf", 0.9), 0.04, mask)
    for side, sx in (("L", -1), ("R", 1)):
        sh = empty(f"Shoulder{side}", (sx * 0.75, 0, 0.95), hips)
        box(f"Arm{side}", (0.5, 0.5, 0.78), (0, 0, -0.39), M("top"), B, sh)
        box(f"Cuff{side}", (0.52, 0.52, 0.08), (0, 0, -0.76), M("trim"), 0.03, sh)
        box(f"Hand{side}", (0.46, 0.46, 0.22), (0, 0, -0.9), M("hand", 0.6), 0.08, sh)
        hp = empty(f"Hip{side}", (sx * 0.25, 0, 0.0), hips)
        box(f"Leg{side}", (0.5, 0.5, 0.74), (0, 0, -0.37), M("legs", 0.7), B, hp)
        box(f"Boot{side}", (0.52, 0.58, 0.28), (0, -0.04, -0.86), M("boot", 0.45), 0.07, hp)
        box(f"Sole{side}", (0.53, 0.6, 0.05), (0, -0.04, -0.975), M("sole", 0.7), 0.02, hp)
    if rifle_on_back:
        r = rifle("BackRifle"); r.parent = hips; r.location = (0.05, 0.33, 0.5); r.rotation_euler = (math.radians(90), math.radians(35), 0)
    return root

PAL_GUARD = dict(top="#7c8074", trim="#6c7066", tab="#3d5a8a", brass="#c9a24a", belt="#5a3f2a", skin="#f1c79c",
                 hand="#f1c79c", hair="#8a5a32", peak="#2c2a28", legs="#6f736a", boot="#3e2c20", sole="#221a16", scarf="#eeeeee")
PAL_SOLDIER = [dict(PAL_GUARD, skin=c, hand=c, hair=h) for c, h in
               (("#e9b98e", "#5b3d26"), ("#f3cfa8", "#c79a5a"), ("#dcae84", "#3a2a1e"), ("#f0c39a", "#7a5232"))]
PAL_WINTER = dict(top="#eef2f5", trim="#d6dde3", scarf="#f6f7f8", skin="#f1c79c", hand="#e9edf0", legs="#e6ebef",
                  boot="#cfd6dc", sole="#9aa3ab", brass="#c9a24a", belt="#5a3f2a", tab="#3d5a8a", peak="#2c2a28", hair="#8a5a32")

# ------------------------------------------------------------------ props
def rifle(name="Rifle"):
    root = empty(name); wood = mat("rifle_wood", "#8a5a34", 0.55); steel = mat("rifle_steel", "#2e3236", 0.35, 0.8)
    box("Stock", (0.1, 0.62, 0.16), (0, 0.42, -0.05), wood, 0.03, root, rot=(math.radians(-6), 0, 0))
    box("Fore", (0.09, 0.8, 0.09), (0, -0.25, 0.0), wood, 0.025, root)
    obj("Barrel", with_mat(cyl_mesh("barrel", 0.025, 0.022, 1.0, 8), steel), None, (0, -0.15, 0.06), root, rot=(math.radians(90), 0, 0))
    box("Receiver", (0.08, 0.22, 0.09), (0, 0.05, 0.06), steel, 0.015, root)
    box("Bolt", (0.12, 0.03, 0.03), (0.07, 0.1, 0.08), steel, 0.008, root)
    return root

def deer():
    root = empty("Deer"); fur = mat("deer_fur", "#9a6a3e", 0.85); belly = mat("deer_belly", "#efe2cc", 0.85)
    dark = mat("deer_dark", "#3a2a20", 0.6); antler = mat("antler", "#e5d6b8", 0.7)
    body = empty("Body", (0, 0, 1.15), root)
    box("Torso", (0.62, 1.5, 0.62), (0, 0, 0), fur, 0.14, body, seg=3)
    box("Belly", (0.5, 1.2, 0.08), (0, 0, -0.3), belly, 0.03, body)
    box("Tail", (0.16, 0.12, 0.24), (0, 0.8, 0.12), belly, 0.05, body)
    neck = empty("Neck", (0, -0.62, 0.22), body)
    box("NeckBox", (0.34, 0.34, 0.75), (0, -0.1, 0.32), fur, 0.1, neck, rot=(math.radians(-25), 0, 0))
    head = empty("Head", (0, -0.28, 0.7), neck)
    box("HeadBox", (0.36, 0.5, 0.36), (0, -0.1, 0.0), fur, 0.11, head, seg=3)
    box("Snout", (0.24, 0.26, 0.22), (0, -0.4, -0.06), belly, 0.07, head)
    box("Nose", (0.12, 0.05, 0.08), (0, -0.54, -0.02), dark, 0.02, head)
    for sx in (-1, 1):
        obj(f"Eye{sx}", with_mat(ico_mesh(f"eye{sx}", 0.045, 1), dark), None, (sx * 0.18, -0.16, 0.06), head)
        box(f"Ear{sx}", (0.22, 0.05, 0.12), (sx * 0.27, 0.04, 0.16), fur, 0.03, head, rot=(0, sx * 0.4, 0))
        a = empty(f"Antler{sx}", (sx * 0.1, 0.0, 0.18), head)
        obj("A1", with_mat(cyl_mesh("a1", 0.03, 0.025, 0.55, 6), antler), None, (0, 0, 0), a, rot=(0.2, sx * 0.45, 0))
        obj("A2", with_mat(cyl_mesh("a2", 0.022, 0.015, 0.3, 6), antler), None, (sx * 0.12, -0.04, 0.3), a, rot=(-0.5, sx * 0.9, 0))
        obj("A3", with_mat(cyl_mesh("a3", 0.022, 0.015, 0.25, 6), antler), None, (sx * 0.2, 0.05, 0.48), a, rot=(0.4, sx * 0.3, 0))
    for i, (x, y) in enumerate(((-0.2, -0.55), (0.2, -0.55), (-0.2, 0.55), (0.2, 0.55))):
        lg = empty(f"Leg{i}", (x, y, -0.25), body)
        box("LegBox", (0.15, 0.15, 0.95), (0, 0, -0.45), fur, 0.04, lg)
        box("Hoof", (0.16, 0.17, 0.1), (0, -0.01, -0.92), dark, 0.02, lg)
    return root

def trophy(h, parent, loc):
    gold = mat("gold", "#e2b54a", 0.22, 0.95); wood = mat("plinth", "#4a2e1e", 0.5)
    t = empty("Trophy", loc, parent)
    box("Plinth", (0.26 * h, 0.26 * h, 0.12 * h), (0, 0, 0.06 * h), wood, 0.015, t)
    obj("Stem", with_mat(cyl_mesh("stem", 0.05 * h, 0.035 * h, 0.2 * h, 10), gold), None, (0, 0, 0.12 * h), t)
    obj("Knob", with_mat(ico_mesh("knob", 0.06 * h, 2), gold), None, (0, 0, 0.32 * h), t)
    obj("Cup", with_mat(cyl_mesh("cup", 0.08 * h, 0.17 * h, 0.28 * h, 16), gold), None, (0, 0, 0.34 * h), t)
    for sx in (-1, 1):
        obj("Handle", with_mat(cyl_mesh("handle", 0.022 * h, 0.022 * h, 0.2 * h, 6), gold), None, (sx * 0.17 * h, 0, 0.4 * h), t, rot=(0, sx * 0.5, 0))
    return t

def flag_mesh(name, w, h, segs=16):
    bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_grid(bm, x_segments=segs, y_segments=6, size=0.5, calc_uvs=True)
    bmesh.ops.scale(bm, vec=(w, h, 1), verts=bm.verts)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(w / 2, 0, 0), verts=bm.verts)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return finish(me, True)

def finnish_flag_material():
    p = f"{OUT}/flag_fi.png"; im = Image.new("RGB", (360, 220), (248, 248, 246)); d = ImageDraw.Draw(im)
    blue = (0, 47, 108); d.rectangle([100, 0, 160, 220], fill=blue); d.rectangle([0, 80, 360, 140], fill=blue); im.save(p)
    m = decal_material("FlagFI", p); return m

def tank(name="Tank"):
    root = empty(name); olive = mat("tank_olive", "#4b5233", 0.7); dark = mat("tank_dark", "#262622", 0.8)
    box("Hull", (2.0, 3.6, 0.8), (0, 0, 0.75), olive, 0.1, root)
    box("Glacis", (1.9, 0.8, 0.5), (0, -1.85, 0.7), olive, 0.1, root, rot=(math.radians(35), 0, 0))
    for sx in (-1, 1): box(f"Track{sx}", (0.55, 3.9, 0.7), (sx * 1.15, 0, 0.38), dark, 0.18, root)
    box("Turret", (1.3, 1.5, 0.6), (0, 0.2, 1.42), olive, 0.18, root, seg=3)
    obj("Gun", with_mat(cyl_mesh("gun", 0.08, 0.07, 2.0, 8), dark), None, (0, -0.5, 1.45), root, rot=(math.radians(90), 0, 0))
    return root

def red_flag(name="RedFlag"):
    root = empty(name); pole = mat("flagpole_dark", "#2e2a26", 0.6); red = mat("red_cloth", "#c81e1e", 0.8)
    obj("Pole", with_mat(cyl_mesh("pole", 0.04, 0.035, 3.2, 6), pole), None, (0, 0, 0), root)
    obj("Cloth", with_mat(flag_mesh("cloth", 1.3, 0.8, 8), red), None, (0.03, 0, 2.75), root)
    return root

# ------------------------------------------------------------------ sets
def ground(name, size, segs, color, hfun, rough=0.95, loc=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=segs, y_segments=segs, size=size / 2)
    for v in bm.verts: v.co.z = hfun(v.co.x, v.co.y)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); finish(me)
    return obj(name, me, mat(name + "_mat", color, rough), loc)

def snowy_spruce_meshes():
    trunk = mat("trunk", "#5e4330", 0.9); snow = mat("snow_cap", "#f4f7fa", 0.75)
    out = []
    for gi, g in enumerate(("#2b4a33", "#30543a")):
        G = mat(f"wspruce{gi}", g, 0.85)
        out.append(merge_meshes(f"SnowSpruce{gi}", [
            (with_mat(cyl_mesh("st", 0.18, 0.14, 1.4, 7), trunk), T()),
            (with_mat(cyl_mesh("c1", 1.55, 0.25, 2.6, 9), G), T(z=1.0)),
            (with_mat(cyl_mesh("s1", 1.25, 0.2, 1.6, 9), snow), T(z=2.0)),
            (with_mat(cyl_mesh("c2", 1.2, 0.15, 2.2, 9), G), T(z=2.6)),
            (with_mat(cyl_mesh("s2", 0.95, 0.12, 1.4, 9), snow), T(z=3.4)),
            (with_mat(cyl_mesh("c3", 0.82, 0.0, 2.0, 9), G), T(z=3.9)),
            (with_mat(cyl_mesh("s3", 0.55, 0.0, 1.2, 9), snow), T(z=4.7)),
        ]))
    return out

def scatter(meshes, n, ok, rmin, rmax, hfun, scale=(0.8, 1.3), minsep=2.2, name="Tree"):
    placed = []; tries = 0
    while len(placed) < n and tries < 20000:
        tries += 1; r = rmin + (rng.random() ** 0.8) * (rmax - rmin); a = rng.uniform(0, 6.283)
        x, y = math.cos(a) * r, math.sin(a) * r
        if not ok(x, y) or any((x - p) ** 2 + (y - q) ** 2 < minsep ** 2 for p, q in placed): continue
        placed.append((x, y)); s = rng.uniform(*scale)
        obj(name, rng.choice(meshes), None, (x, y, hfun(x, y) - 0.1), rot=(0, 0, rng.uniform(0, 6.28)), scale=(s, s, s * rng.uniform(0.9, 1.15)))
    return placed

def build_forest():
    hf = lambda x, y: noise.noise(Vector((x * 0.06, y * 0.06, 1.3))) * 0.9 + max(0, math.hypot(x, y) - 30) * 0.05
    ground("ForestFloor", 220, 110, "#566f35", hf)
    sp, bl = tree_assets()
    # big hero spruce Simo hides behind (Blender +Y is away from camera)
    obj("HeroTree", sp[1], None, (0.95, 1.0, hf(0.95, 1.0) - 0.2), rot=(0, 0, 0.4), scale=(1.6, 1.6, 1.7))
    clearing = lambda x, y: not (-9 < x < 9 and -14 < y < 22) and not (-3 < x < 3 and -30 < y < -2)
    scatter(sp * 3 + bl, 420, clearing, 4, 100, hf, minsep=2.0)
    for x, y in ((-6, 3), (6.5, 6), (-7.5, 12), (7, 17), (-4, 21)):
        obj("EdgeTree", rng.choice(sp), None, (x, y, hf(x, y) - 0.1), rot=(0, 0, rng.uniform(0, 6)), scale=(1.2, 1.2, 1.3))
    fern = mat("fern", "#4f8a36", 0.85); rock = mat("rock", "#8a8a86", 0.9); moss = mat("moss", "#6a8f3a", 0.95)
    fm = merge_meshes("Fern", [(with_mat(cyl_mesh("f", 0.06, 0.0, 0.7, 4, smooth=False), fern), T(rz=k * 0.9, ry=0.9, s=(1, 3.2, 1))) for k in range(7)])
    for _ in range(160):
        x, y = rng.uniform(-14, 14), rng.uniform(-12, 26)
        if -1.5 < x < 1.5 and -8 < y < 2: continue
        obj("Fern", fm, None, (x, y, hf(x, y)), rot=(0, 0, rng.uniform(0, 6)), scale=(rng.uniform(0.6, 1.1),) * 3)
    for _ in range(26):
        x, y = rng.uniform(-12, 12), rng.uniform(-6, 26)
        if -1.5 < x < 1.5 and -8 < y < 2: continue
        obj("Rock", with_mat(ico_mesh("rock", rng.uniform(0.25, 0.8), 1, smooth=False, squash=(1.2, 1.0, 0.6)), rock if rng.random() < 0.7 else moss), None, (x, y, hf(x, y)), rot=(0, 0, rng.uniform(0, 6)))
    obj("Log", with_mat(cyl_mesh("log", 0.32, 0.3, 4.5, 10), mat("trunk", "#6b4a32", 0.9)), None, (-3.2, 8.5, hf(-3.2, 8.5) + 0.25), rot=(math.radians(90), 0, 0.9))
    cap = mat("mushroom_red", "#d0352b", 0.6); stem = mat("mushroom_stem", "#f2ebdc", 0.7)
    for k in range(7):
        x, y = -2.6 + rng.uniform(-0.8, 0.8), 7.6 + rng.uniform(-0.8, 0.8)
        obj("MStem", with_mat(cyl_mesh("ms", 0.05, 0.05, 0.18, 6), stem), None, (x, y, hf(x, y)))
        obj("MCap", with_mat(ico_mesh("mc", 0.12, 1, squash=(1, 1, 0.55)), cap), None, (x, y, hf(x, y) + 0.2))

def build_cabin():
    wood = mat("cabin_logs", "#a8774a", 0.85); dark = mat("cabin_dark", "#6e4a2e", 0.8); floor = mat("planks", "#8c6040", 0.8)
    trim = mat("trim_white", "#f1ece2", 0.6)
    for i in range(14): box(f"Plank{i}", (0.58, 9, 0.1), (-4 + i * 0.6, 0, 0.05), floor, 0.02)
    for k in range(11):      # back wall logs
        box(f"BackLog{k}", (9.2, 0.36, 0.34), (0, 3.2, 0.2 + k * 0.33), wood if k % 2 else dark, 0.12)
    for k in range(11):      # left wall logs with a window gap
        z = 0.2 + k * 0.33
        if 4 <= k <= 7:
            box(f"LeftLogA{k}", (0.36, 2.3, 0.34), (-4.3, 2.2, z), wood if k % 2 else dark, 0.12)
            box(f"LeftLogB{k}", (0.36, 3.2, 0.34), (-4.3, -2.6, z), wood if k % 2 else dark, 0.12)
        else:
            box(f"LeftLog{k}", (0.36, 7.6, 0.34), (-4.3, 0.2, z), wood if k % 2 else dark, 0.12)
    box("WinFrame", (0.2, 2.0, 1.5), (-4.25, -0.05, 1.98), trim, 0.03)
    box("WinGlass", (0.1, 1.7, 1.2), (-4.25, -0.05, 1.98), mat("winglow", "#fff2d6", 0.3, emit="#ffe4b0"), 0.0)
    box("Beam", (9.2, 0.4, 0.4), (0, 1.0, 3.75), dark, 0.08)
    box("Shelf1", (3.6, 0.55, 0.1), (-1.6, 2.85, 1.35), dark, 0.03)
    box("Shelf2", (3.6, 0.55, 0.1), (-1.6, 2.85, 2.2), dark, 0.03)
    for sx in (-3.3, 0.1): box("Bracket", (0.1, 0.5, 0.9), (sx, 2.9, 1.75), dark, 0.02)
    shelf = empty("Trophies")
    for i, h in enumerate((0.9, 1.25, 1.0, 1.4, 0.95)): trophy(h, shelf, (-3.0 + i * 0.68, 2.85, 1.4))
    for i, h in enumerate((1.1, 0.85, 1.3, 1.0)): trophy(h, shelf, (-2.75 + i * 0.75, 2.85, 2.25))
    paper = mat("paper", "#f3ead4", 0.8); frame = mat("frame_gold", "#b88a3a", 0.35, 0.6)
    box("CertFrame", (1.1, 0.06, 0.8), (1.6, 3.0, 2.3), frame, 0.02)
    box("CertPaper", (0.95, 0.07, 0.65), (1.6, 2.99, 2.3), paper, 0.0)
    box("CertLine", (0.6, 0.075, 0.05), (1.6, 2.985, 2.42), mat("ink", "#6a5a4a", 0.6), 0.0)
    ribbon = mat("ribbon_blue", "#2f5fa8", 0.6); ribbon2 = mat("ribbon_white", "#f2f2f2", 0.6); gold = mat("gold", "#e2b54a", 0.22, 0.95)
    for i in range(3):
        x = 0.9 + i * 0.55
        box(f"Rib{i}", (0.16, 0.03, 0.42), (x, 3.0, 1.5), ribbon if i % 2 == 0 else ribbon2, 0.0)
        obj(f"Medal{i}", with_mat(cyl_mesh(f"medal{i}", 0.13, 0.13, 0.03, 16), gold), None, (x, 2.99, 1.22), rot=(math.radians(90), 0, 0))
    box("Table", (1.6, 0.9, 0.08), (-2.4, 0.6, 0.95), dark, 0.03)
    for sx in (-1, 1):
        for sy in (-1, 1): box("TLeg", (0.08, 0.08, 0.92), (-2.4 + sx * 0.7, 0.6 + sy * 0.35, 0.46), dark, 0.02)
    lan = empty("Lantern", (-2.6, 0.6, 1.0))
    box("LanBase", (0.26, 0.26, 0.06), (0, 0, 0.03), mat("iron", "#3a3a3e", 0.5, 0.6), 0.01, lan)
    obj("LanGlass", with_mat(cyl_mesh("lg", 0.11, 0.11, 0.3, 10), mat("lanflame", "#ffd38a", 0.2, emit="#ffb347")), None, (0, 0, 0.06), lan)
    box("LanTop", (0.26, 0.26, 0.06), (0, 0, 0.39), mat("iron", "#3a3a3e", 0.5, 0.6), 0.01, lan)
    r = rifle("WallRifle"); r.location = (2.9, 3.0, 1.6); r.rotation_euler = (0, 0, 0); r.rotation_euler = (math.radians(0), math.radians(90), math.radians(90))
    rug = mat("rug", "#8a2f2a", 0.95)
    box("Rug", (2.6, 1.8, 0.02), (0.9, 0.2, 0.11), rug, 0.01)
    box("RugStripe", (2.62, 0.2, 0.025), (0.9, 0.2, 0.115), mat("rug_cream", "#e9dcc0", 0.95), 0.0)

def build_parade():
    hf = lambda x, y: max(0, math.hypot(x, y) - 40) * 0.06 + noise.noise(Vector((x * 0.05, y * 0.05, 3))) * 0.3 * min(1, max(0, (math.hypot(x, y) - 25) / 20))
    ground("ParadeGround", 300, 90, "#b8a684", hf)
    obj("GrassRing", with_mat(cyl_mesh("ring", 160, 160, 0.02, 48), mat("grass", "#6f9a3c", 0.95)), None, (0, 0, -0.08))
    log_house("BarracksA", (-9.0, 17.0, 0), 0.0, 14.0, 7.0, 3.6, "#c9a85e", "#3d3a3a", windows=3, chimney=True)
    log_house("BarracksB", (12.0, 18.5, 0), -0.12, 12.0, 7.0, 3.6, "#c2a058", "#3d3a3a", windows=3, chimney=False)
    pole = mat("flagpole", "#f0f0f0", 0.5)
    obj("FlagPole", with_mat(cyl_mesh("fp", 0.09, 0.06, 11.0, 10), pole), None, (7.0, 6.0, 0))
    obj("FlagFI", with_mat(flag_mesh("flagfi", 3.0, 1.85, 18), finnish_flag_material()), None, (7.08, 6.0, 9.0))
    sp, bl = tree_assets()
    scatter(bl + sp, 160, lambda x, y: (y > 26 or abs(x) > 26) and math.hypot(x, y) > 28, 28, 120, hf, minsep=3)

def build_border():
    hf = lambda x, y: noise.noise(Vector((x * 0.03, y * 0.03, 7.0))) * 1.6 + max(0, -y - 30) * 0.05
    ground("Snow", 600, 140, "#eaf0f5", hf, rough=0.85)
    obj("FrozenLake", with_mat(cyl_mesh("lake", 40, 40, 0.05, 40), mat("ice", "#b9cfe0", 0.25)), None, (-35, 70, -0.4), scale=(1.6, 1, 1))
    ws = snowy_spruce_meshes()
    scatter(ws, 260, lambda x, y: not (-14 < x < 14 and -12 < y < 110) and math.hypot(x + 35, y - 70) > 66, 10, 260, hf, minsep=3.0)
    for x, y in ((-5.5, 2.5), (6, -1.5), (-8, -6), (9, 6)):
        obj("NearTree", ws[0], None, (x, y, hf(x, y) - 0.1), rot=(0, 0, rng.uniform(0, 6)), scale=(1.1, 1.1, 1.2))
    post = empty("BorderPost", (2.6, 6.0, hf(2.6, 6.0)))
    wood = mat("post_wood", "#6a4a2e", 0.8)
    box("PostBody", (0.22, 0.22, 2.0), (0, 0, 1.0), wood, 0.04, post)
    box("PostSign", (1.1, 0.08, 0.5), (0, 0, 1.75), mat("sign", "#e9e2cf", 0.8), 0.03, post)
    obj("PostSnow", with_mat(ico_mesh("ps", 0.2, 1, squash=(3, 1.1, 0.5)), mat("snow_cap", "#f4f7fa", 0.75)), None, (0, 0, 2.05), post)
    # the enemy line on the far eastern horizon (+Y far away)
    for k in range(34):
        x = -70 + k * 4.3 + rng.uniform(-1, 1); y = 150 + rng.uniform(-6, 6)
        f = red_flag(f"RedFlag{k}"); f.location = (x, y, hf(x, y)); f.scale = (1.6, 1.6, 1.6)
    for k in range(9):
        x = -55 + k * 13 + rng.uniform(-3, 3); y = 140 + rng.uniform(-5, 5)
        t = tank(f"Tank{k}"); t.location = (x, y, hf(x, y)); t.rotation_euler = (0, 0, math.pi + rng.uniform(-0.15, 0.15))
    troop = with_mat(box_mesh("trooper", 0.6, 0.5, 1.9, 0.12), mat("troop_dark", "#3b3a34", 0.8))
    for k in range(120):
        x = -70 + rng.uniform(0, 145); y = 135 + rng.uniform(-8, 10)
        obj("Trooper", troop, None, (x, y, hf(x, y) + 0.95))

# ------------------------------------------------------------------ main
if __name__ == "__main__":
    clear(); avatar2("SimoGuard", PAL_GUARD, "jacket", "kepi", "calm"); export(f"{OUT}/simo_guard.glb")
    clear(); avatar2("SimoSoldier", PAL_GUARD, "jacket", "kepi", "focused"); export(f"{OUT}/simo_soldier.glb")
    clear(); avatar2("SimoWinter", PAL_WINTER, "snowsuit", "hood", "focused", rifle_on_back=True); export(f"{OUT}/simo_winter.glb")
    for i, (pal, face) in enumerate(zip(PAL_SOLDIER, ("stern", "grin", "stern", "calm"))):
        clear(); avatar2(f"Soldier{i}", pal, "jacket", "kepi", face); export(f"{OUT}/soldier{i}.glb")
    clear(); avatar("SibBoy", dict(PAL_SIMO, shirt="#d9e4ec", cuff="#c3d2de", vest="#3f6a8a", cap="#6a5a48", hair="#c9974f"), "simo"); export(f"{OUT}/sib_boy.glb")
    clear(); avatar("SibGirl", dict(PAL_MOTHER, dress="#b0443a", skirt="#8a3a32", scarf="#f2e6c2", shawl="#e0a43a"), "mother"); export(f"{OUT}/sib_girl.glb")
    clear(); rifle("Rifle"); export(f"{OUT}/rifle.glb")
    clear(); deer(); export(f"{OUT}/deer.glb")
    clear(); build_forest(); export(f"{OUT}/set_forest.glb")
    clear(); build_cabin(); export(f"{OUT}/set_cabin.glb")
    clear(); build_parade(); export(f"{OUT}/set_parade.glb")
    clear(); build_border(); export(f"{OUT}/set_border.glb")
