"""MONKEY KING Part 2 assets: Sun Wukong (original design), the monk, the pig spirit, the river spirit, the white horse,
a demon + the harmless creature it turns back into, the Buddha's great hand and seated figure, props and the sets.
Run:  python3 blender/build_monkey_part2.py [chars|props|sets|all]
Uses the MUSASHI jointed-character helpers (reference/musashi/blender) so the node hierarchy matches web/m1/rig.js:
  <Root> > Hips > Chest > Neck > Head ;  Chest > Shoulder > Elbow > Wrist > Grip ;  Hips > Hip > Knee > Ankle
Blender Z-up / -Y forward -> three.js Y-up / +Z forward."""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, "..", "reference", "musashi", "blender"))
import bpy, bmesh
from mathutils import Vector, Matrix, noise
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import build_musashi_assets as BM
from build_assets import lin, mat, clear, empty, finish, box_mesh, obj, cyl_mesh, ico_mesh, merge_meshes, with_mat, T, decal_material
from build_musashi_assets import lathe, capsule_prof, capsule, sphere, add, M, sheet, face_cap, terrain, hexc, mixc, nz, tree_pine, tree_cherry, rock, mountains, export

OUT = os.path.join(HERE, "..", "assets", "monkey2"); os.makedirs(OUT, exist_ok=True)
BM.OUT = OUT
rng = random.Random(1592)
FONT = "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"
INK = (30, 20, 16, 255); WHITE = (255, 255, 255, 255)

# ================================================================== face decals (PIL, original drawings)
def eyes_png(path, kind):
    """Monkey eye plate: amber irises, dark rims, expressive brows. Drawn on the upper half (v > 0.5)."""
    S = 512; im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    amber, amber2 = (236, 160, 32, 255), (255, 206, 80, 255)
    ey = 214
    for ex, sgn in ((178, -1), (334, 1)):
        if kind == "calm":       # closed, content: curved lids
            d.arc([ex - 40, ey - 26, ex + 40, ey + 30], start=200, end=340, fill=INK, width=13)
            d.arc([ex - 40, ey - 6, ex + 40, ey + 40], start=20, end=160, fill=INK, width=9)
            continue
        rx, ry = (40, 44) if kind != "wide" else (44, 52)
        d.ellipse([ex - rx, ey - ry, ex + rx, ey + ry], fill=WHITE, outline=INK, width=9)
        ir = 30 if kind != "wide" else 26; ox = 4 * sgn * (-1 if kind == "sly" else 0)
        d.ellipse([ex - ir + ox, ey - ir + 4, ex + ir + ox, ey + ir + 4], fill=amber)
        d.ellipse([ex - ir * 0.6 + ox, ey - ir * 0.2 + 4, ex + ir * 0.6 + ox, ey + ir * 0.75 + 4], fill=amber2)
        pr = 13 if kind != "wide" else 9
        d.ellipse([ex - pr + ox, ey - pr + 6, ex + pr + ox, ey + pr + 6], fill=INK)
        d.ellipse([ex - 16 + ox, ey - 22, ex - 4 + ox, ey - 10], fill=WHITE)
        if kind in ("grin", "sly"):   # cheeky half-lid on top
            d.chord([ex - rx - 4, ey - ry - 6, ex + rx + 4, ey + ry - 8], start=180, end=360, fill=(150, 96, 52, 255))
            d.line([(ex - rx, ey - 12), (ex + rx, ey - 12)], fill=INK, width=8)
        if kind == "fierce":
            d.polygon([(ex - rx - 6, ey - ry - 4), (ex + rx + 6, ey - ry - 4), (ex + rx + 6, ey - 22 - 10 * sgn) if sgn > 0 else (ex + rx + 6, ey - 12),
                       (ex - rx - 6, ey - 12) if sgn > 0 else (ex - rx - 6, ey - 32)], fill=(150, 96, 52, 255))
    # brows: thick tufts
    if kind == "wide": by, sl = 140, 6
    elif kind == "fierce": by, sl = 160, -16
    elif kind == "calm": by, sl = 160, 4
    else: by, sl = 152, -6
    for ex, sgn in ((178, -1), (334, 1)):
        d.line([(ex - 44 * (-sgn), by + sl), (ex + 44 * (-sgn), by - sl)], fill=(110, 62, 30, 255), width=20)
    im.save(path)

def mouth_png(path, kind):
    """Muzzle decal: nostrils at the top, mouth below."""
    S = 512; im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for nx in (226, 286): d.ellipse([nx - 11, 168, nx + 11, 186], fill=INK)
    if kind == "grin":       # big cheeky grin with teeth
        d.chord([140, 200, 372, 360], start=0, end=180, fill=(110, 30, 30, 255))
        d.chord([160, 200, 352, 270], start=0, end=180, fill=WHITE)
        d.arc([140, 200, 372, 360], start=0, end=180, fill=INK, width=10)
        d.line([(140, 280), (372, 280)], fill=INK, width=8)
    elif kind == "smile":
        d.arc([170, 210, 342, 330], start=15, end=165, fill=INK, width=12)
    elif kind == "o":        # shock
        d.ellipse([222, 236, 290, 320], fill=(110, 30, 30, 255), outline=INK, width=8)
    elif kind == "strain":   # gritted teeth
        d.rounded_rectangle([170, 246, 342, 300], radius=18, fill=WHITE, outline=INK, width=9)
        for x in range(198, 330, 28): d.line([(x, 248), (x, 298)], fill=INK, width=5)
    else:                    # flat / calm
        d.arc([196, 230, 316, 300], start=25, end=155, fill=INK, width=10)
    im.save(path)

def person_face_png(path, style):
    S = 512; im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def eyes(ey=250, rx=20, ry=24, squint=0, hl=True):
        for ex in (190, 322):
            d.ellipse([ex - rx, ey - ry + squint, ex + rx, ey + ry], fill=INK)
            if hl: d.ellipse([ex - 9, ey - ry + 8 + squint, ex + 3, ey - ry + 20 + squint], fill=WHITE)
    if style == "monk":      # gentle, kind: soft brows, small serene smile
        eyes(258, 18, 22); d.line([(150, 206), (220, 200)], fill=INK, width=11); d.line([(292, 200), (362, 206)], fill=INK, width=11)
        d.arc([220, 330, 292, 380], start=20, end=160, fill=INK, width=9)
        d.ellipse([248, 150, 264, 166], fill=(200, 60, 50, 255))           # small red dot on the brow
    elif style == "pig":     # cheerful, small round eyes, huge smile (snout is geometry)
        eyes(226, 15, 17); d.arc([130, 168, 220, 210], start=200, end=340, fill=INK, width=10); d.arc([292, 168, 382, 210], start=200, end=340, fill=INK, width=10)
        d.chord([170, 330, 342, 450], start=0, end=180, fill=(120, 36, 40, 255)); d.arc([170, 330, 342, 450], start=0, end=180, fill=INK, width=9)
    elif style == "river":   # quiet, steady: heavy brows, flat mouth
        eyes(256, 17, 18, squint=5); d.polygon([(140, 200), (226, 214), (226, 228), (140, 216)], fill=(60, 30, 26, 255))
        d.polygon([(372, 200), (286, 214), (286, 228), (372, 216)], fill=(60, 30, 26, 255))
        d.line([(226, 372), (286, 372)], fill=INK, width=9)
    elif style == "demon":   # grumpy cartoon ogre: angry brows, toothy frown with two blunt tusks
        eyes(250, 24, 24, squint=4)
        for ex in (190, 322): d.ellipse([ex - 8, 238, ex + 8, 254], fill=(255, 220, 60, 255))
        d.line([(140, 190), (226, 222)], fill=INK, width=20); d.line([(372, 190), (286, 222)], fill=INK, width=20)
        d.chord([180, 330, 332, 420], start=180, end=360, fill=(90, 20, 30, 255))
        for tx in (204, 296): d.polygon([(tx - 12, 380), (tx + 12, 380), (tx, 340)], fill=WHITE)
    elif style == "buddha":  # serene: closed downcast eyes, gentle smile, urna dot
        for ex in (190, 322): d.arc([ex - 40, 220, ex + 40, 270], start=20, end=160, fill=(120, 70, 20, 255), width=9)
        d.arc([160, 180, 230, 214], start=200, end=340, fill=(120, 70, 20, 255), width=7); d.arc([282, 180, 352, 214], start=200, end=340, fill=(120, 70, 20, 255), width=7)
        d.arc([222, 340, 290, 380], start=20, end=160, fill=(120, 60, 20, 255), width=8)
        d.ellipse([246, 168, 266, 188], fill=(255, 240, 200, 255))
    im.save(path)

def brush_char_png(path, ch, ink=(20, 14, 10, 255), size=256, glow=False):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0)); g = Image.new("L", (size, size), 0); d = ImageDraw.Draw(g)
    f = ImageFont.truetype(FONT, int(size * 0.86)); bb = d.textbbox((0, 0), ch, font=f)
    d.text(((size - (bb[2] - bb[0])) // 2 - bb[0], (size - (bb[3] - bb[1])) // 2 - bb[1]), ch, fill=255, font=f)
    g = g.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(2.2))
    nzi = Image.effect_noise((size, size), 80).filter(ImageFilter.GaussianBlur(1.0))
    g = Image.eval(Image.blend(g, nzi, 0.22), lambda v: 255 if v > 112 else (0 if v < 92 else (v - 92) * 12))
    im.paste(Image.new("RGBA", (size, size), ink), (0, 0), g); im.save(path)

def talisman_png(path):
    w, h = 256, 640; im = Image.new("RGBA", (w, h), (232, 190, 70, 255)); d = ImageDraw.Draw(im)
    d.rectangle([10, 10, w - 10, h - 10], outline=(170, 40, 30, 255), width=8)
    f = ImageFont.truetype(FONT, 88); y = 40
    for ch in "唵嘛呢叭咪吽":
        bb = d.textbbox((0, 0), ch, font=f); d.text(((w - (bb[2] - bb[0])) // 2 - bb[0], y - bb[1]), ch, fill=(150, 30, 24, 255), font=f); y += 96
    im.save(path)

# ================================================================== Sun Wukong (original design)
WK = dict(fur="#b9772f", fur2="#8f5622", furlite="#e2ad6a", skin="#f0c79a", muzzle="#f6d8b4", ear="#e8a888",
          tunic="#e07a1c", tunic2="#c45f12", trim="#5a3418", pants="#6b4423", wrap="#e9d9b8", scarf="#c8231e", belt="#3a2412",
          gold="#f2c14e", band="#5a3418")

def wukong(name="Wukong"):
    P = WK; m = lambda k, r=0.75: M(f"wk_{k}", P[k], r); cloth = lambda k: M(f"wk_cloth_{k}", P[k], 0.85)
    root = empty(name); s = 0.9; root.scale = (s, s, s)
    hips = empty("Hips", (0, 0, 0.95), root)
    chest = empty("Chest", (0, 0, 0.10), hips)
    # lean torso: short wrap tunic, cinched with a belt, slight chest
    add("Torso", lathe("torso", [(0.0, 0.45), (0.1, 0.445), (0.15, 0.42), (0.178, 0.37), (0.17, 0.26), (0.15, 0.12), (0.142, 0.0), (0.15, -0.1), (0.0, -0.12)],
                       22, 1.0, 0.78, yoff=lambda z: -0.01 * math.sin(max(0, min(1, (z + 0.05) / 0.4)) * math.pi)), cloth("tunic"), chest)
    for sx in (-1, 1):   # crossed lapel trim
        add(f"Lapel{sx}", box_mesh("lapel", 0.04, 0.02, 0.3, 0.008), m("trim", 0.8), chest, (sx * 0.04, -0.128, 0.3), (0.1, sx * 0.55, 0))
    add("FurChest", sphere("fch", 0.07, 14, 8, (1.0, 0.4, 1.3)), m("furlite", 0.9), chest, (0, -0.118, 0.37))
    add("Belt", lathe("belt", [(0.155, 0.04), (0.158, 0.0), (0.155, -0.04)], 22, 1.0, 0.8), m("belt", 0.6), chest, (0, 0, 0.0))
    add("BeltKnot", sphere("bk", 0.035, 10, 8, (1.2, 0.6, 0.8)), m("belt", 0.6), chest, (0.06, -0.12, 0.0))
    add("Pelvis", lathe("pelvis", [(0.0, 0.06), (0.15, 0.05), (0.158, -0.04), (0.13, -0.12), (0.0, -0.15)], 22, 1.0, 0.82), cloth("pants"), hips)
    # tunic skirt panels (front/back pendulums -> HakamaF/B so rig.js gives them secondary motion)
    for nm, y in (("HakamaF", -0.11), ("HakamaB", 0.115)):
        pv = empty(nm, (0, y, 0.02), hips)
        add(nm + "Panel", sheet(nm.lower(), 0.26, 0.32, 0.3, curve=0.03 if y < 0 else -0.03, cols=8, rows=4), cloth("tunic2"), pv)
    # red scarf: collar ring + two tails
    add("ScarfRing", lathe("sr", [(0.0, 0.05), (0.09, 0.05), (0.118, 0.02), (0.12, -0.02), (0.1, -0.045), (0.0, -0.05)], 18, 1.0, 0.92), cloth("scarf"), chest, (0, 0.0, 0.45))
    tail = empty("BandTail", (0.05, 0.08, 0.44), chest); tail.rotation_euler = (0.6, 0, 0.3)
    add("ScarfTail", sheet("st", 0.075, 0.05, 0.3, rows=4, cols=2), cloth("scarf"), tail)
    # neck + head
    neck = empty("Neck", (0, 0, 0.44), chest)
    add("NeckMesh", capsule("neckm", 0.05, 0.055, 0.05, 14), m("fur", 0.8), neck, (0, 0.008, 0.05))
    head = empty("Head", (0, 0, 0.045), neck)
    R = 0.17; hc = (0, 0.0, R * 0.95)
    add("HeadMesh", sphere("head", R, 28, 16, (1.0, 0.95, 1.0)), m("fur", 0.8), head, hc)
    # heart-shaped pale face plate + protruding muzzle (eyes and mouth are decals on these)
    pr = R * 0.78; pc = (0, hc[1] - R * 0.30, hc[2] + R * 0.02)
    add("FacePlate", sphere("plate", pr, 24, 14), m("skin", 0.6), head, pc)
    mr = R * 0.42; mc = (0, hc[1] - R * 0.86, hc[2] - R * 0.40)
    add("Muzzle", sphere("muzzle", mr, 20, 12), m("muzzle", 0.6), head, mc)
    add("Jaw", sphere("jaw", mr * 0.9, 16, 10, (1.0, 0.9, 0.6)), m("muzzle", 0.6), head, (0, mc[1] + 0.02, mc[2] - mr * 0.45))
    for v in ("grin", "smile", "o", "strain", "flat"):
        mouth_png(os.path.join(OUT, f"wk_mouth_{v}.png"), v)
    for v in ("grin", "wide", "calm", "fierce", "sly", "open"):
        eyes_png(os.path.join(OUT, f"wk_eyes_{v}.png"), "grin" if v == "grin" else v)
    add("EyesDecal", face_cap("eyes", pr, (1, 1, 1), 58, 50), decal_material("wk_eyes_Face", os.path.join(OUT, "wk_eyes_grin.png")), head, pc)
    add("MouthDecal", face_cap("mouth", mr, (1, 1, 1), 70, 62), decal_material("wk_mouth_Face", os.path.join(OUT, "wk_mouth_grin.png")), head, mc)
    # brow ridge of fur over the plate
    # round ears with pale insides
    for sx in (-1, 1):
        e = add(f"Ear{sx}", sphere("ear", 0.06, 14, 8, (0.45, 1.0, 1.0)), m("fur", 0.8), head, (sx * R * 1.02, hc[1] + 0.01, hc[2] + 0.0))
        add(f"EarIn{sx}", sphere("eari", 0.042, 12, 8, (0.25, 0.9, 0.9)), m("ear", 0.7), head, (sx * R * 1.06, hc[1] - 0.012, hc[2]))
    # fur: swept-back cheek tufts and crown spikes (merged), plus loose tufts as pendulum strands
    hm = m("fur2", 0.85); parts = []
    rr = random.Random(7)
    for i in range(34):
        th = rr.uniform(-2.6, 2.6); ph = rr.uniform(0.15, 1.35)
        d = Vector((math.sin(th) * math.cos(ph), math.cos(th) * math.cos(ph), math.sin(ph))).normalized()
        if d.y < -0.15 and d.z < 0.8: continue
        L = rr.uniform(0.05, 0.085); rb = rr.uniform(0.028, 0.04)
        out = (d + Vector((0, 1.3, -0.1))).normalized(); q = Vector((0, 0, -1)).rotation_difference(out)
        parts.append((with_mat(lathe("sp", [(0, 0.012), (rb, 0.0), (rb * 0.7, -L * 0.4), (0, -L)], 7), hm), Matrix.Translation(d * R * 0.95) @ q.to_matrix().to_4x4()))
    for sx in (-1, 1):   # cheek sideburns sweeping out and back
        for k in range(3):
            d = Vector((sx * 0.85, -0.2 + k * 0.18, -0.25 - k * 0.12)).normalized()
            out = (d + Vector((sx * 0.5, 0.6, 0.1))).normalized(); q = Vector((0, 0, -1)).rotation_difference(out)
            parts.append((with_mat(lathe("cb", [(0, 0.012), (0.045, 0.0), (0.03, -0.04), (0, -0.1)], 7), m("furlite", 0.9)), Matrix.Translation(d * R * 0.92) @ q.to_matrix().to_4x4()))
    add("Fur", merge_meshes("fur", parts), None, head, hc)
    for i in range(3):
        a = -0.5 + 0.5 * i
        s1 = empty(f"HairStrand{i}a", (math.sin(a) * R * 0.45, hc[1] - R * 0.2 + 0.04 * abs(a), hc[2] + R * 0.9), head); s1.rotation_euler = (2.6, 0, a * 0.8)
        add(f"Tuft{i}a", lathe("tf", [(0, 0.015), (0.04, 0.0), (0.03, -0.06), (0.0, -0.1)], 8), hm, s1)
        s2 = empty(f"HairStrand{i}b", (0, 0, -0.08), s1)
        add(f"Tuft{i}b", lathe("tf2", [(0, 0.012), (0.028, 0.0), (0.016, -0.05), (0.0, -0.09)], 8), hm, s2)
    # golden circlet (hidden in three.js until the monk frees him)
    add("Circlet", lathe("circ", [(R * 1.03, 0.022), (R * 1.055, 0.0), (R * 1.03, -0.022)], 28), M("wk_gold_metal", P["gold"], 0.25, 1.0), head, (0, hc[1] + 0.0, hc[2] + R * 0.42), (-0.2, 0, 0))
    for sx in (-1, 1):
        add(f"CircletCurl{sx}", lathe("cc", [(0, 0.02), (0.022, 0.0), (0.0, -0.02)], 10), M("wk_gold_metal", P["gold"], 0.25, 1.0), head, (sx * 0.05, hc[1] - R * 1.0, hc[2] + R * 0.36))
    # arms: short tunic sleeves, furry forearms, long-fingered mitten hands
    for side, sx in (("L", 1), ("R", -1)):
        sh = empty(f"Shoulder{side}", (sx * 0.175, 0.0, 0.37), chest)
        add(f"UpperSleeve{side}", lathe("us", capsule_prof(0.062, 0.06, 0.26, 5), 16), cloth("tunic"), sh)
        el = empty(f"Elbow{side}", (0, 0, -0.27), sh)
        add(f"Cuff{side}", lathe("cf", [(0.0, 0.05), (0.06, 0.03), (0.07, -0.02), (0.065, -0.06), (0.0, -0.05)], 14), m("trim", 0.8), el)
        add(f"Forearm{side}", capsule("fa", 0.044, 0.036, 0.25, 12), m("fur", 0.85), el)
        wr = empty(f"Wrist{side}", (0, 0, -0.255), el)
        add(f"Palm{side}", sphere("palm", 0.052, 14, 10, (0.62, 0.95, 1.35)), m("skin", 0.6), wr, (0, -0.005, -0.065))
        add(f"HandBack{side}", sphere("hb", 0.05, 12, 8, (0.55, 0.9, 1.2)), m("fur", 0.85), wr, (0, 0.012, -0.055))
        add(f"Thumb{side}", capsule("th", 0.02, 0.016, 0.045, 8), m("skin", 0.6), wr, (-sx * 0.006, -0.038, -0.03), (-0.6, 0, -sx * 0.25))
        empty(f"Grip{side}", (0, -0.005, -0.075), wr)
    # legs: knee-length pants, wrapped shins, long bare monkey feet
    for side, sx in (("L", 1), ("R", -1)):
        hp = empty(f"Hip{side}", (sx * 0.085, 0.0, -0.05), hips)
        kn = empty(f"Knee{side}", (0, 0, -0.4), hp)
        an = empty(f"Ankle{side}", (0, 0, -0.4), kn)
        add(f"Thigh{side}", lathe("tg", [(0.0, 0.07), (0.085, 0.05), (0.09, -0.15), (0.085, -0.36), (0.07, -0.42), (0.0, -0.43)], 14), cloth("pants"), hp)
        add(f"Shin{side}", capsule("sn", 0.05, 0.04, 0.38, 12), m("fur", 0.85), kn)
        add(f"Wrap{side}", lathe("wr", [(0.058, -0.06), (0.054, -0.18), (0.047, -0.3)], 12), m("wrap", 0.85), kn)
        add(f"Foot{side}", sphere("foot", 0.06, 14, 8, (0.8, 2.0, 0.6)), m("fur", 0.85), an, (0, -0.07, -0.05))
        add(f"Sole{side}", sphere("sole", 0.06, 14, 8, (0.75, 1.95, 0.25)), m("skin", 0.7), an, (0, -0.07, -0.075))
        add(f"Toe{side}", capsule("toe", 0.018, 0.014, 0.04, 8), m("skin", 0.7), an, (sx * 0.04, -0.12, -0.06), (1.2, 0, 0))
    # tail: 7-link chain curling up behind (pendulums driven from three.js)
    par = empty("Tail0", (0, 0.14, -0.06), hips); par.rotation_euler = (2.2, 0, 0)
    for i in range(7):
        r0 = 0.032 - i * 0.003
        add(f"TailSeg{i}", capsule("ts", r0, r0 - 0.003, 0.12, 10), m("fur", 0.85), par)
        if i == 6: add("TailTip", sphere("tt", 0.03, 10, 8, (1, 1, 1.6)), m("fur2", 0.85), par, (0, 0, -0.14))
        if i < 6:
            nxt = empty(f"Tail{i + 1}", (0, 0, -0.12), par); nxt.rotation_euler = (0.32 if i < 3 else -0.15, 0, 0); par = nxt
    return root

# ================================================================== the monk and the companions (person() variants)
BM.PAL.update({
    "monk":  dict(skin="#e8b98c", kimono="#b03a26", kimono2="#c04a30", collar="#f0c050", obi="#e8b048", hakama="#e09a30", hair="#2a2420", feet="#efe4cc", sole="#7a5a3a"),
    "pig":   dict(skin="#f0b0a4", kimono="#2c2e3c", kimono2="#3a3d50", collar="#d8c9a8", obi="#c99a3a", hakama="#5a4630", hair="#2a2020", feet="#3a3030", sole="#2a2420"),
    "river": dict(skin="#8aa6a8", kimono="#2f5a5c", kimono2="#3a6a6a", collar="#c8b88a", obi="#6a3a24", hakama="#3c4446", hair="#6a2a1e", feet="#d8ccb0", sole="#5a4030"),
    "demon": dict(skin="#7f9a46", kimono="#6a2a66", kimono2="#7a3478", collar="#e8c040", obi="#2a2a2a", hakama="#3a2a40", hair="#1d1a1a", feet="#5e7434", sole="#3a2a20"),
})

def monk(name="Monk"):
    pf = os.path.join(OUT, "face_monk.png"); person_face_png(pf, "monk")
    r = BM.person(name, "monk", face="monk", hair="none", swords=False, legs="hakama", strands=0, build=0.96, headk=1.05)
    chest = bpy.data.objects["Chest"]
    red = M("monk_cloth_kasaya", "#a8321e", 0.85); gold = M("monk_gold", "#e2b04a", 0.35, 0.6)
    # red kasaya draped diagonally over the left shoulder, with gold border bands
    for i, (x, rz) in enumerate(((0.06, 0.62), (-0.1, 0.62))):   # gold border bands of the kasaya, diagonal over the chest
        add(f"KasayaBand{i}", box_mesh("kb", 0.03, 0.02, 0.5, 0.008), gold, chest, (x, -0.15, 0.2), (0.1, rz, 0))
    beads = [(with_mat(sphere("bd", 0.018, 8, 6), M("monk_beads", "#5a3420", 0.4)), T(math.sin(a) * 0.12, -math.cos(a) * 0.105 - 0.03, 0.43 - 0.16 * (1 - abs(math.cos(a)))))
             for a in [i / 22 * 2 * math.pi for i in range(22)]]
    add("Beads", merge_meshes("beads", beads), None, chest)
    return r

def pig(name="Pig"):
    pf = os.path.join(OUT, "face_pig.png"); person_face_png(pf, "pig")
    r = BM.person(name, "pig", face="pig", hair="none", swords=False, legs="pants", strands=0, build=1.42, headk=1.18, scale=1.02)
    head = bpy.data.objects["Head"]; hips = bpy.data.objects["Hips"]; chest = bpy.data.objects["Chest"]
    for nm in ("Nose",): o = bpy.data.objects.get(nm); o and bpy.data.objects.remove(o, do_unlink=True)
    for o in [o for o in bpy.data.objects if o.name.startswith("Ear")]: bpy.data.objects.remove(o, do_unlink=True)
    R = 0.165 * 1.18; hc = (0, -0.005, R * 0.92); pink = M("pig_skin", "#f0b0a4", 0.55); pink2 = M("pig_snout", "#e8948a", 0.5)
    add("Snout", lathe("sn", [(0.0, 0.0), (0.075, -0.002), (0.082, -0.05), (0.07, -0.09), (0.0, -0.092)], 18), pink2, head, (0, hc[1] - R * 0.86, hc[2] - R * 0.18), (math.radians(90), 0, 0))
    for sx in (-1, 1):
        add(f"Nostril{sx}", sphere("ns", 0.016, 8, 6, (0.8, 0.5, 1.2)), M("pig_ink", "#3a2020", 0.6), head, (sx * 0.028, hc[1] - R * 0.86 - 0.092, hc[2] - R * 0.18))
        ear = empty(f"HairStrand{0 if sx < 0 else 1}a", (sx * R * 0.72, hc[1] + 0.0, hc[2] + R * 0.72), head); ear.rotation_euler = (0.4, sx * 0.3, sx * 2.0)
        add(f"PigEar{sx}", sphere("pe", 0.11, 14, 8, (0.85, 0.25, 1.0)), pink, ear, (0, 0, -0.07))
    add("Belly", sphere("belly", 0.24, 22, 14, (1.0, 0.85, 1.0)), M("pig_cloth_belly", "#f2bcae", 0.6), chest, (0, -0.07, 0.12))
    add("Vest", lathe("vest", [(0.0, 0.46), (0.17, 0.44), (0.26, 0.36), (0.27, 0.15), (0.0, 0.14)], 22, 1.0, 0.85), M("pig_cloth_vest", "#2c2e3c", 0.8), chest, (0, 0.03, 0))
    add("Cap", sphere("pcap", R * 0.6, 16, 10, (1.0, 1.0, 0.55)), M("pig_cap", "#2c2e3c", 0.8), head, (0, hc[1] + 0.02, hc[2] + R * 0.82))
    return r

def river(name="River"):
    pf = os.path.join(OUT, "face_river.png"); person_face_png(pf, "river")
    r = BM.person(name, "river", face="river", hair="wild_short", swords=False, legs="hakama", strands=3, build=1.14, scale=1.1)
    head = bpy.data.objects["Head"]; chest = bpy.data.objects["Chest"]
    R = 0.165; hc = (0, -0.005, R * 0.92)
    add("Beard", lathe("bd", [(0.0, 0.01), (0.07, 0.0), (0.065, -0.06), (0.03, -0.13), (0.0, -0.15)], 14, 1.0, 0.6), M("river_hair", "#6a2a1e", 0.6), head, (0, hc[1] - R * 0.78, hc[2] - R * 0.78))
    beads = [(with_mat(sphere("bd", 0.03, 10, 8), M("river_beads", "#7a5a34", 0.4)), T(math.sin(a) * 0.2, -math.cos(a) * 0.16 - 0.02, 0.42 - 0.2 * (1 - abs(math.cos(a)))))
             for a in [i / 16 * 2 * math.pi for i in range(16)]]
    add("Beads", merge_meshes("beads", beads), None, chest)
    return r

def demon(name="Demon"):
    pf = os.path.join(OUT, "face_demon.png"); person_face_png(pf, "demon")
    r = BM.person(name, "demon", face="demon", hair="wild", swords=False, legs="pants", strands=3, build=1.35, headk=1.2, scale=1.15)
    head = bpy.data.objects["Head"]; R = 0.165 * 1.2; hc = (0, -0.005, R * 0.92)
    for sx in (-1, 1):
        add(f"Horn{sx}", lathe("hn", [(0, 0.16), (0.02, 0.12), (0.045, 0.0), (0.0, -0.01)], 10), M("demon_horn", "#efe2c0", 0.5), head,
            (sx * R * 0.55, hc[1] - 0.02, hc[2] + R * 0.8), (0, sx * 0.5, 0))
    return r

def bunny(name="Bunny"):
    root = empty(name); w = M("bunny_fur", "#f4efe6", 0.9); pk = M("bunny_pink", "#f0b0b8", 0.6)
    add("Body", sphere("bb", 0.12, 18, 12, (0.9, 1.25, 0.9)), w, root, (0, 0, 0.12))
    add("Head", sphere("bh", 0.08, 16, 10), w, root, (0, -0.13, 0.22))
    for sx in (-1, 1):
        add(f"Ear{sx}", sphere("be", 0.03, 10, 8, (0.6, 0.4, 2.6)), w, root, (sx * 0.035, -0.12, 0.34), (0.2, sx * 0.2, 0))
        add(f"Eye{sx}", sphere("bey", 0.014, 8, 6), M("bunny_eye", "#201818", 0.3), root, (sx * 0.045, -0.195, 0.24))
    add("Tail", sphere("bt", 0.04, 10, 8), w, root, (0, 0.15, 0.12)); add("Nose", sphere("bn", 0.012, 8, 6), pk, root, (0, -0.21, 0.215))
    return root

# ================================================================== the white horse (FK rig, animated in three.js)
def horse(name="Horse"):
    root = empty(name); wht = M("horse_white", "#f3f0ea", 0.6); grey = M("horse_grey", "#d8d4cc", 0.65); hoof = M("horse_hoof", "#4a4038", 0.6)
    mane = M("horse_mane", "#e9e6e0", 0.7); red = M("horse_cloth_saddle", "#a8321e", 0.8); gold = M("horse_gold", "#e2b04a", 0.35, 0.6)
    body = empty("Body", (0, 0, 1.02), root)
    add("Barrel", lathe("barrel", [(0.0, 0.62), (0.2, 0.6), (0.31, 0.45), (0.34, 0.1), (0.33, -0.3), (0.29, -0.55), (0.18, -0.68), (0.0, -0.7)], 22, 1.0, 1.12),
        wht, body, (0, 0.0, 0.0), (math.radians(90), 0, 0))
    add("Chest", sphere("hch", 0.28, 18, 12, (1.0, 0.9, 1.1)), wht, body, (0, -0.52, 0.02))
    add("Rump", sphere("hr", 0.3, 18, 12, (1.0, 1.0, 1.0)), wht, body, (0, 0.5, 0.04))
    add("Saddle", sphere("sd", 0.3, 18, 10, (1.0, 1.1, 0.35)), red, body, (0, -0.05, 0.25))
    add("SaddleTrim", lathe("st", [(0.31, 0.01), (0.31, -0.01)], 22, 1.0, 1.1), gold, body, (0, -0.05, 0.22))
    add("SaddleCloth", sheet("sc", 0.7, 0.75, 0.42, rows=3, cols=6), red, body, (0, -0.05, 0.2), (0, 0, math.radians(90)))
    neck = empty("HNeck", (0, -0.6, 0.18), body); neck.rotation_euler = (math.radians(52), 0, 0)
    add("NeckM", lathe("nm", [(0.0, 0.54), (0.13, 0.52), (0.17, 0.26), (0.23, 0.0), (0.0, -0.1)], 16, 0.8, 1.0), wht, neck)
    hd = empty("HHead", (0, 0, 0.5), neck); hd.rotation_euler = (math.radians(-97), 0, 0)
    add("HeadM", lathe("hm", [(0.0, 0.08), (0.1, 0.06), (0.12, -0.05), (0.1, -0.3), (0.085, -0.44), (0.0, -0.47)], 16, 0.85, 1.0), wht, hd)
    add("Nose", sphere("hn", 0.09, 14, 8, (0.95, 1.0, 0.7)), grey, hd, (0, 0, -0.43))
    for sx in (-1, 1):
        add(f"HEar{sx}", lathe("he", [(0, 0.12), (0.03, 0.06), (0.035, 0.0), (0, -0.01)], 8), wht, hd, (sx * 0.06, -0.07, 0.07), (math.radians(45), 0, sx * 0.3))
        add(f"HEye{sx}", sphere("hey", 0.024, 10, 8), M("horse_eye", "#1a1414", 0.2), hd, (sx * 0.1, -0.04, -0.12))
    add("Bridle", lathe("br", [(0.105, 0.012), (0.105, -0.012)], 16, 0.88, 1.0), red, hd, (0, 0, -0.3))
    for i in range(5):   # mane locks along the neck (pendulums)
        mv = empty(f"Mane{i}", (0, 0.1, 0.12 + i * 0.1), neck); mv.rotation_euler = (math.radians(-50), 0, 0)
        add(f"ManeM{i}", lathe("mn", [(0, 0.02), (0.05, 0.0), (0.035, -0.1), (0.0, -0.18)], 8, 0.5, 1.0), mane, mv)
    tv = empty("HTail0", (0, 0.72, 0.15), body); tv.rotation_euler = (math.radians(30), 0, 0)
    add("HTailM0", lathe("ht", [(0, 0.03), (0.07, 0.0), (0.08, -0.2), (0.0, -0.3)], 10), mane, tv)
    tv2 = empty("HTail1", (0, 0, -0.28), tv); add("HTailM1", lathe("ht2", [(0, 0.03), (0.08, 0.0), (0.06, -0.25), (0.0, -0.4)], 10), mane, tv2)
    # legs: thigh > shin > pastern (FK joints)
    for nm, x, y in (("FL", 0.16, -0.5), ("FR", -0.16, -0.5), ("BL", 0.16, 0.5), ("BR", -0.16, 0.5)):
        a = empty(f"Leg{nm}0", (x, y, -0.05), body)
        add(f"Thigh{nm}", capsule("lt", 0.13 if nm[0] == "B" else 0.11, 0.065, 0.4, 12), wht, a)
        b = empty(f"Leg{nm}1", (0, 0, -0.4), a)
        add(f"Shin{nm}", capsule("ls", 0.055, 0.045, 0.34, 10), wht, b)
        c = empty(f"Leg{nm}2", (0, 0, -0.34), b)
        add(f"Pastern{nm}", capsule("lp", 0.045, 0.05, 0.1, 10), grey, c)
        add(f"Hoof{nm}", lathe("hf", [(0.0, 0.0), (0.055, -0.0), (0.065, -0.09), (0.0, -0.1)], 12), hoof, c, (0, 0, -0.12))
    return root

# ================================================================== the Buddha: great hand (finger joints) + seated figure
GOLD = "#f0b848"
def big_hand(name="BigHand", side=1):
    """Right hand, wrist at origin, palm facing -Y (toward the viewer in Blender), fingers along +Z.
    Joints: Finger{i}_0..2 (i=0 index .. 3 little), Thumb_0..2. Units: palm ~2.2 wide."""
    root = empty(name); g = M("buddha_gold", GOLD, 0.32, 0.85); g2 = M("buddha_gold_soft", "#e8b050", 0.45, 0.6)
    add("Palm", sphere("palm", 1.0, 28, 18, (1.1, 0.42, 1.15)), g, root, (0, 0, 1.05))
    add("Wrist", capsule("wr", 0.72, 0.8, 1.4, 22, 1.0, 0.55), g, root, (0, 0.04, 0.2))
    add("Sleeve", lathe("sl", [(0.0, 0.0), (0.98, 0.0), (1.1, -0.6), (1.2, -2.6), (0.0, -2.6)], 24, 1.0, 0.7), M("buddha_robe", "#d88a2a", 0.6, 0.2), root, (0, 0.05, -0.35))
    add("PalmMark", lathe("pm", [(0.0, 0.01), (0.22, 0.0), (0.0, -0.01)], 20), M("buddha_mark", "#ffe7a8", 0.2, 0.3, emit="#ffd36a"), root, (0, -0.43, 1.05), (math.radians(90), 0, 0))
    lens = [(1.0, 0.68, 0.52), (1.12, 0.78, 0.56), (1.02, 0.7, 0.52), (0.8, 0.55, 0.45)]
    xs = [0.78, 0.27, -0.26, -0.74]; rad = [0.2, 0.215, 0.2, 0.175]
    for i in range(4):
        x = xs[i] * side; j = empty(f"Finger{i}_0", (x, 0, 2.05 - abs(xs[i]) * 0.18), root)
        par = j
        for k in range(3):
            L = lens[i][k]; r0 = rad[i] * (1 - 0.1 * k)
            add(f"Phal{i}{k}", capsule("ph", r0, r0 * 0.93, L, 18), g, par, (0, 0, 0), (math.radians(180), 0, 0))
            if k < 2: par = empty(f"Finger{i}_{k + 1}", (0, 0, L), par)
        add(f"Nail{i}", sphere("nl", rad[i] * 0.7, 12, 8, (0.9, 0.35, 1.1)), g2, par, (0, rad[i] * 0.55, lens[i][2] * 0.7))
    t = empty("Thumb_0", (1.0 * side, -0.15, 0.7), root); t.rotation_euler = (0, -0.6 * side, 0)
    par = t
    for k, L in enumerate((0.8, 0.62, 0.5)):
        add(f"ThumbPh{k}", capsule("tp", 0.33 - 0.03 * k, 0.3 - 0.03 * k, L, 18), g, par, (0, 0, 0), (math.radians(180), 0, 0))
        if k < 2: par = empty(f"Thumb_{k + 1}", (0, 0, L), par)
    return root

def buddha(name="Buddha"):
    """Huge seated, robed figure with halo; right arm reaches forward. HandMount empty = where the big hand attaches."""
    pf = os.path.join(OUT, "face_buddha.png"); person_face_png(pf, "buddha")
    root = empty(name); g = M("buddha_gold", GOLD, 0.32, 0.85); robe = M("buddha_robe", "#d88a2a", 0.6, 0.2); robe2 = M("buddha_robe2", "#b8641e", 0.6, 0.1)
    add("Lotus", lathe("lt", [(0, 1.2), (3.6, 1.2), (4.2, 0.6), (3.8, 0.0), (0, 0)], 32), M("buddha_lotus", "#f2c0b0", 0.5, 0.2), root)
    petals = []
    for i in range(16):
        a = i / 16 * 2 * math.pi
        petals.append((with_mat(sphere("lp", 0.9, 14, 8, (0.7, 0.3, 1.0)), M("buddha_lotus", "#f2c0b0", 0.5, 0.2)), T(math.cos(a) * 3.9, math.sin(a) * 3.9, 0.9, rz=a + math.pi / 2, rx=0.5)))
    add("Petals", merge_meshes("pts", petals), None, root)
    add("Legs", sphere("lg", 3.2, 28, 14, (1.0, 0.8, 0.42)), robe, root, (0, -0.4, 1.9))
    add("Body", lathe("bd", [(0, 6.4), (1.1, 6.3), (2.1, 5.8), (2.3, 4.8), (2.1, 3.4), (2.4, 2.2), (0, 2.0)], 28, 1.0, 0.75), robe, root)
    add("Chest", sphere("ch", 1.7, 22, 14, (1.0, 0.6, 0.9)), g, root, (0.3, -0.75, 5.0))
    add("RobeDrape", lathe("rd", [(0, 6.2), (1.6, 6.0), (2.38, 4.9), (2.3, 3.2), (0, 3.0)], 28, 1.0, 0.78), robe2, root, (0, 0.05, 0), (0, 0.5, 0))
    add("Neck", capsule("nk", 0.7, 0.75, 0.8, 18), g, root, (0, 0, 7.0))
    hd = empty("BHead", (0, 0, 8.2), root)
    add("HeadM", sphere("hd", 1.35, 28, 16, (0.95, 0.95, 1.08)), g, hd)
    add("FaceDecal", face_cap("face", 1.35, (0.95, 0.95, 1.08)), decal_material("buddha_Face", pf), hd)
    curls = []
    for i in range(80):
        th = rng.uniform(-math.pi, math.pi); ph = rng.uniform(0.35, 1.5)
        d = Vector((math.sin(th) * math.cos(ph), math.cos(th) * math.cos(ph), math.sin(ph)))
        if d.y < -0.3 and d.z < 0.55: continue
        curls.append((with_mat(sphere("cu", 0.16, 8, 6), M("buddha_hair", "#3a4a8a", 0.5, 0.3)), T(*(Vector((d.x * 1.3, d.y * 1.3, d.z * 1.45))))))
    add("Curls", merge_meshes("curls", curls), None, hd)
    add("Ushnisha", sphere("us", 0.7, 16, 10, (1, 1, 0.9)), M("buddha_hair", "#3a4a8a", 0.5, 0.3), hd, (0, 0.05, 1.45))
    for sx in (-1, 1):
        add(f"Lobe{sx}", capsule("lb", 0.22, 0.28, 1.0, 12, 0.5, 1.0), g, hd, (sx * 1.3, 0.1, 0.3))
    add("Halo", lathe("hl", [(3.0, 0.08), (3.4, 0.0), (3.0, -0.08)], 48), M("buddha_halo", "#ffe2a0", 0.2, 0.3, emit="#ffc860"), root, (0, 0.9, 8.0), (math.radians(90), 0, 0))
    add("HaloDisc", lathe("hd2", [(0.0, 0.01), (3.0, 0.0), (0.0, -0.01)], 48), M("buddha_halo_disc", "#ffd890", 0.4, 0.0, emit="#ffb840"), root, (0, 1.0, 8.0), (math.radians(90), 0, 0))
    # left arm resting, right arm forward to the hand mount
    add("ArmL", capsule("al", 0.7, 0.6, 3.4, 18), robe, root, (2.2, -0.2, 6.0), (0.6, -0.3, 0))
    sh = empty("BShoulderR", (-2.2, -0.2, 6.1), root); sh.rotation_euler = (math.radians(-80), 0, math.radians(-10))
    add("ArmR", capsule("ar", 0.75, 0.62, 3.6, 18), robe, sh)
    el = empty("BElbowR", (0, 0, -3.6), sh); el.rotation_euler = (math.radians(-10), 0, 0)
    add("ForeR", capsule("fr", 0.62, 0.55, 3.2, 18), robe, el)
    empty("HandMount", (0, 0, -3.3), el)
    return root

# ================================================================== props
def gold_staff(name="Staff", L=1.8):
    root = empty(name); red = M("staff_lacquer", "#a01e18", 0.3); gold = M("staff_gold_metal", "#f2c14e", 0.22, 1.0)
    add("Pole", capsule("pole", 0.024, 0.024, L, 12), red, root, (0, 0, L / 2))
    for k, z in enumerate((L / 2, -L / 2 + 0.22)):
        add(f"Cap{k}", capsule("cap", 0.032, 0.032, 0.22, 14), gold, root, (0, 0, z))
        add(f"Ring{k}", lathe("rg", [(0.042, 0.014), (0.042, -0.014)], 14), gold, root, (0, 0, z - 0.22 if k == 0 else z))
    return root

def cloud_board(name="Cloud"):
    root = empty(name); w = M("cloud_white", "#fff6e4", 0.9); parts = []; rr = random.Random(3)
    for i in range(14):
        x = rr.uniform(-0.6, 0.6); y = rr.uniform(-0.3, 0.3); r = rr.uniform(0.18, 0.32) * (1 - abs(x) * 0.5)
        parts.append((with_mat(ico_mesh("cb", r, 2, squash=(1.3, 1.0, 0.7)), w), T(x, y, rr.uniform(-0.05, 0.08))))
    for i in range(5):   # trailing wisp
        parts.append((with_mat(ico_mesh("cw", 0.16 - i * 0.025, 2, squash=(1.5, 1, 0.6)), w), T(0.7 + i * 0.22, 0.05 * math.sin(i), -0.02)))
    add("Puffs", merge_meshes("puffs", parts), None, root)
    return root

def rake(name="Rake", L=1.7):
    root = empty(name); wood = M("rake_wood", "#6a4a2a", 0.7); iron = M("rake_iron", "#5c5a58", 0.4, 0.8)
    add("Handle", capsule("h", 0.022, 0.022, L, 10), wood, root, (0, 0, L * 0.82))
    add("Bar", capsule("b", 0.03, 0.03, 0.42, 10), iron, root, (0.21, 0, L * 0.84), (0, math.radians(90), 0))
    for i in range(9):
        add(f"Tooth{i}", capsule("t", 0.012, 0.008, 0.14, 6), iron, root, (-0.19 + i * 0.0475, -0.0, L * 0.84 - 0.0), (math.radians(90), 0, 0))
    return root

def spade_staff(name="Spade", L=1.85):
    root = empty(name); wood = M("spade_wood", "#4a3424", 0.6); steel = M("spade_steel", "#c9d0d4", 0.3, 0.8)
    add("Shaft", capsule("s", 0.022, 0.022, L, 10), wood, root, (0, 0, L * 0.85))
    add("Blade", lathe("bl", [(0, 0.16), (0.11, 0.06), (0.1, 0.0), (0.0, -0.02)], 12, 1.0, 0.25), steel, root, (0, 0, L * 0.86))
    add("Crescent", lathe("cr", [(0.12, 0.02), (0.16, 0.0), (0.12, -0.02)], 20, 1.0, 1.0), steel, root, (0, 0, -0.12), (0, math.radians(90), 0))
    return root

def monk_staff(name="MonkStaff", L=1.9):
    root = empty(name); wood = M("ms_wood", "#5a3a22", 0.6); gold = M("ms_gold", "#e2b04a", 0.3, 0.9)
    add("Shaft", capsule("s", 0.02, 0.02, L, 10), wood, root, (0, 0, L * 0.85))
    add("Loop", lathe("lp", [(0.1, 0.012), (0.11, 0.0), (0.1, -0.012)], 18), gold, root, (0, 0, L * 0.85 + 0.1), (math.radians(90), 0, 0))
    for i, a in enumerate((-0.7, -0.25, 0.25, 0.7)):
        add(f"Jingle{i}", lathe("jg", [(0.03, 0.006), (0.03, -0.006)], 10), gold, root, (math.sin(a) * 0.1, 0, L * 0.85 + 0.1 - math.cos(a) * 0.06 + 0.0))
    return root

def bird(name="Bird"):
    root = empty(name); b = M("bird_body", "#6a5a4a", 0.7); w = M("bird_belly", "#e8dcc6", 0.8)
    add("Body", sphere("bb", 0.05, 12, 8, (0.8, 1.3, 0.8)), b, root, (0, 0, 0.05)); add("Belly", sphere("bl", 0.042, 10, 8, (0.7, 1.1, 0.7)), w, root, (0, -0.01, 0.04))
    add("Head", sphere("bh", 0.032, 10, 8), b, root, (0, -0.055, 0.09)); add("Beak", lathe("bk", [(0, 0.0), (0.01, -0.0), (0, -0.025)], 6), M("bird_beak", "#e0a030", 0.5), root, (0, -0.085, 0.09), (math.radians(90), 0, 0))
    add("Tail", sphere("bt", 0.03, 8, 6, (0.5, 1.4, 0.2)), b, root, (0, 0.07, 0.06))
    for sx in (-1, 1):
        wg = empty(f"Wing{sx}", (sx * 0.035, 0, 0.07), root); add(f"WingM{sx}", sphere("bw", 0.04, 10, 6, (0.3, 1.0, 0.7)), b, wg, (sx * 0.01, 0.01, -0.0))
    return root

# ================================================================== sets
def set_heaven():
    """Sea of clouds at the edge of Heaven: rolling cloud floor + towering cloud banks."""
    w = M("cloud_white", "#fff6e4", 0.95); w2 = M("cloud_gold", "#ffe2b0", 0.95)
    floor = []
    for i in range(420):
        a = rng.uniform(0, 6.28); d = math.sqrt(rng.random()) * 140; x, y = math.cos(a) * d, math.sin(a) * d
        r = rng.uniform(2.0, 5.5) * (1 + d / 160)
        floor.append((with_mat(ico_mesh("cf", r, 2, squash=(1.4, 1.4, 0.55)), w if rng.random() < 0.7 else w2), T(x, y, -1.5 + nz(x, y, 0.04, 5) * 1.5 - r * 0.25)))
    obj("CloudFloor", merge_meshes("cloudfloor", floor), None)
    banks = []
    for i in range(26):
        a = rng.uniform(0, 6.28); d = rng.uniform(150, 260); x, y = math.cos(a) * d, math.sin(a) * d
        for k in range(6):
            r = rng.uniform(10, 22) * (1 - k * 0.1)
            banks.append((with_mat(ico_mesh("cb", r, 2, squash=(1.2, 1.2, 0.9)), w), T(x + rng.uniform(-8, 8), y + rng.uniform(-8, 8), k * 10 + rng.uniform(-3, 3))))
    obj("CloudBanks", merge_meshes("cloudbanks", banks), None)
    for i in range(8): empty(f"Marker{i}", (0, 0, 0))

def stone_col(x, y, z, seed=0):
    base = mixc(hexc("#77736b"), hexc("#9a958a"), 0.5 + 0.5 * nz(x, y, 0.15, seed + 1))
    base = mixc(base, hexc("#5f5a52"), max(0, nz(x, y, 0.6, seed + 2)) * 0.7)
    return base

def set_mountain():
    """Five Elements Mountain: a central massif with five finger-like ridges reaching back; Wukong's head pokes out of
    a ledge at the front foot (HeadSpot, Blender (0, -0.0, 0)). Season cover meshes: SnowCover (white), MossCover (green)."""
    ridges = [(-0.62, 1.0), (-0.3, 1.12), (0.0, 1.18), (0.3, 1.1), (0.62, 0.9)]     # angle, length factor
    def h(x, y):
        # massif centred at (0, 28)
        dx, dy = x, y - 28; r = math.hypot(dx, dy)
        v = 46 * math.exp(-(r / 22) ** 2)
        for a, L in ridges:   # ridges radiate toward +y (away from camera)
            ux, uy = math.sin(a), math.cos(a); t = dx * ux + dy * uy; px = dx * uy - dy * ux
            if t > -5:
                along = max(0, min(1, t / (70 * L))); v = max(v, (52 * (1 - along) ** 1.4 + 4) * math.exp(-(px / (6 + 3 * along)) ** 2) * (1 if t > 0 else math.exp(-(t / 4) ** 2)))
        v += nz(x, y, 0.08, 11) * 4 + nz(x, y, 0.25, 12) * 1.2 + max(0, nz(x, y, 0.5, 13)) * 1.0
        # front ledge where the head pokes out: a flatter shelf at y ~ 0
        shelf = math.exp(-((x / 9) ** 2 + ((y + 1) / 5) ** 2)); v = v * (1 - 0.75 * shelf) + 0.6 * shelf
        return v + 0.3 * math.exp(-((x / 40) ** 2)) - 0.6
    def c(x, y, z):
        col = stone_col(x, y, z, 20)
        if z < 2.5: col = mixc(col, hexc("#6a7a44"), 0.5)
        return col
    g = terrain("Ground", 260, 190, h, c, M("ground_vc", "#ffffff", 0.95))
    # snow & moss covers: copy the terrain, lift slightly, keep only up-facing faces
    for nm, colr, thr, lift in (("SnowCover", "#f4f6fa", 0.55, 0.08), ("MossCover", "#7aa04a", 0.75, 0.05)):
        me = g.data.copy(); bm = bmesh.new(); bm.from_mesh(me)
        bm.normal_update()
        kill = [f for f in bm.faces if f.normal.z < thr or (nm == "SnowCover" and f.calc_center_median().z < 1.0)]
        bmesh.ops.delete(bm, geom=kill, context='FACES')
        for v in bm.verts: v.co.z += lift
        bm.to_mesh(me); bm.free()
        if me.color_attributes: me.color_attributes.remove(me.color_attributes[0])
        me.materials.clear()
        o = obj(nm, me, M(nm.lower() + "_mat", colr, 0.9))
    # boulders framing the head + the shrine with the talisman on a rock above it
    for i, (x, y, s) in enumerate([(-1.4, 0.6, 0.9), (1.5, 0.5, 1.0), (-0.9, 1.6, 1.2), (1.0, 1.8, 1.3), (0.0, 2.2, 1.5), (-2.6, -0.2, 0.7), (2.7, 0.0, 0.8),
                                   (-4.0, 2.0, 1.6), (4.2, 2.4, 1.8), (0.3, -0.9, 0.35), (-0.6, -0.8, 0.3)]):
        rock(f"Rk{i}", (x, y, h(x, y) - 0.2 * s), s, col="#807a70")
    add("ShrineRock", ico_mesh("sr", 1.0, 2, squash=(1.0, 0.9, 1.3)), M("rock", "#807a70", 0.95), None, (2.4, 3.0, h(2.4, 3.0) + 0.6), (0, 0, 0.4), (0.9, 0.9, 0.9))
    talisman_png(os.path.join(OUT, "talisman.png"))
    empty("HeadSpot", (0, 0.0, h(0, 0.0)))
    tree_cherry("SeasonTree", (-3.4, 1.4, h(-3.4, 1.4) - 0.1), 0.95)
    for i in range(10):
        x, y = rng.uniform(-30, 30), rng.uniform(-18, -4); tree_pine(f"P{i}", (x, y, h(x, y) - 0.2), rng.uniform(0.8, 1.3))
    for k, (R, H, col) in enumerate([(200, 30, "#6a7488"), (280, 50, "#8a94a8")]):
        mountains(f"Range{k}", R, 80, H, col, 300 + k)

def set_road():
    """Dusty road winding west through green hills, karst peaks behind (road runs along -x .. +x at y ~ 0)."""
    def roadY(x): return 3.0 * math.sin(x * 0.045)
    def h(x, y):
        d = abs(y - roadY(x)); v = nz(x, y, 0.03, 31) * 3 + max(0, d - 4) * 0.12 + nz(x, y, 0.12, 32) * 0.4
        return v * min(1, max(0, (d - 2.0) / 3.0)) + 0.05 * nz(x, y, 0.5, 33)
    def c(x, y, z):
        d = abs(y - roadY(x)); dirt = mixc(hexc("#b8946a"), hexc("#a8845a"), 0.5 + 0.5 * nz(x, y, 0.4, 34)); grass = mixc(hexc("#6f8a3e"), hexc("#94a050"), 0.5 + 0.5 * nz(x, y, 0.1, 35))
        return mixc(dirt, grass, min(1, max(0, (d - 1.8) / 1.6)))
    terrain("Ground", 300, 170, h, c, M("ground_vc", "#ffffff", 0.95))
    for i in range(40):
        x = rng.uniform(-120, 120); y = rng.choice([-1, 1]) * rng.uniform(7, 40) + roadY(x)
        tree_pine(f"P{i}", (x, y, h(x, y) - 0.2), rng.uniform(0.8, 1.4))
    for i in range(18):
        x = rng.uniform(-80, 80); y = rng.choice([-1, 1]) * rng.uniform(4.5, 14) + roadY(x); rock(f"R{i}", (x, y, h(x, y)), rng.uniform(0.3, 1.0), col="#8a8478")
    karst(260, 22, "#6e8a7a", 400, (60, 140))
    for k, (R, H, col) in enumerate([(320, 60, "#8aa0a8")]): mountains(f"Range{k}", R, 70, H, col, 410 + k)

def karst(n_unused, count, col, seed, dist):
    rr = random.Random(seed); parts = []
    for i in range(count):
        a = rr.uniform(0.2, math.pi - 0.2); d = rr.uniform(*dist); x, y = math.cos(a) * d * 1.6, math.sin(a) * d
        H = rr.uniform(25, 60); Rb = H * rr.uniform(0.2, 0.32)
        prof = [(0, H), (Rb * 0.45, H * 0.97), (Rb * 0.7, H * 0.85), (Rb * 0.8, H * 0.55), (Rb * 0.95, H * 0.2), (Rb * 1.25, 0), (0, -2)]
        me = lathe("kp", prof, 14, 1.0, rr.uniform(0.8, 1.2))
        for v in me.vertices: v.co += Vector((nz(v.co.x, v.co.y, 0.3, seed + i) * 1.5, nz(v.co.y, v.co.z, 0.3, seed) * 1.5, 0))
        parts.append((with_mat(me, M(f"karst_{seed}", col, 0.95)), T(x, y, -1)))
        # a cap of green on top
        parts.append((with_mat(sphere("kc", Rb * 0.5, 12, 6, (1.1, 1.1, 0.4)), M(f"karst_green_{seed}", "#5a7a4a", 0.95)), T(x, y, H * 0.95 - 1)))
    obj(f"Karst{seed}", merge_meshes(f"karst{seed}", parts), None)

def set_desert():
    def h(x, y): return 2.2 * math.sin(x * 0.06 + y * 0.03) + 1.4 * math.sin(x * 0.13 - y * 0.08 + 1) + max(0, abs(y) - 30) * 0.15 + nz(x, y, 0.05, 41) * 2
    def c(x, y, z): return mixc(hexc("#d8a868"), hexc("#e8c08a"), 0.5 + 0.5 * math.sin(x * 0.2 + y * 0.1 + z))
    terrain("Ground", 300, 170, h, c, M("ground_vc", "#ffffff", 0.95))
    for i in range(10): x, y = rng.uniform(-60, 60), rng.uniform(-40, 40); rock(f"R{i}", (x, y, h(x, y) - 0.3), rng.uniform(0.5, 2.2), col="#a8745a")
    for k, (R, H, col) in enumerate([(220, 40, "#c08a68"), (300, 60, "#d0a488")]): mountains(f"Range{k}", R, 70, H, col, 420 + k)

def set_river():
    """Wide river along x; banks either side. Water plane is added in three.js at y = 0 (Blender z = 0)."""
    def h(x, y):
        d = abs(y - 2 * math.sin(x * 0.05)); v = -1.4 + 1.6 * min(1, max(0, (d - 9) / 6)) + max(0, d - 16) * 0.08 + nz(x, y, 0.06, 51) * 0.6
        return v
    def c(x, y, z):
        if z < 0.2: return mixc(hexc("#8a7a5a"), hexc("#6a6048"), 0.5 + 0.5 * nz(x, y, 0.3, 52))
        return mixc(hexc("#6a8a3e"), hexc("#8a9a4e"), 0.5 + 0.5 * nz(x, y, 0.1, 53))
    terrain("Ground", 300, 170, h, c, M("ground_vc", "#ffffff", 0.95))
    reeds = []
    for i in range(260):
        x = rng.uniform(-60, 60); y = rng.choice([-1, 1]) * rng.uniform(9, 12.5) + 2 * math.sin(x * 0.05)
        L = rng.uniform(0.6, 1.3); reeds.append((with_mat(lathe("rd", [(0, L), (0.02, L * 0.6), (0.025, 0), (0, -0.05)], 5), M("reed", "#8a9a4a", 0.9)), T(x, y, h(x, y), rx=rng.uniform(-0.2, 0.2), ry=rng.uniform(-0.2, 0.2))))
    obj("Reeds", merge_meshes("reeds", reeds), None)
    for i in range(14): x = rng.uniform(-40, 40); y = rng.choice([-1, 1]) * rng.uniform(6, 12); rock(f"R{i}", (x, y, h(x, y) - 0.2), rng.uniform(0.4, 1.3), col="#6a6a62")
    for i in range(30):
        x = rng.uniform(-110, 110); y = rng.choice([-1, 1]) * rng.uniform(18, 50); tree_pine(f"P{i}", (x, y, h(x, y) - 0.2), rng.uniform(0.9, 1.4))
    karst(0, 20, "#6e8a8a", 430, (70, 150))

def set_temple():
    """Hall at the end of the road: red columns, gold altar with a glowing lotus seat, open doors to the light (doors at -y),
    plus the exterior: stone steps and the temple roof on a peak above a sea of mist (TempleTop group at (0, 300, 0))."""
    red = M("temple_lacquer", "#a8241c", 0.35); gold = M("temple_gold", "#e8b84a", 0.3, 0.9); floor = M("temple_floor", "#5a3a2a", 0.4)
    beam = M("temple_beam", "#3a4a5a", 0.6); wall = M("temple_wall", "#e8dcc4", 0.9); roof = M("temple_roof", "#2e3a40", 0.5)
    add("Floor", box_mesh("fl", 16, 30, 0.4, 0.02), floor, None, (0, 4, -0.2))
    for x in (-5, 5):
        for i in range(7):
            y = -6 + i * 3.4
            add(f"Col{x}_{i}", cyl_mesh("col", 0.38, 0.38, 9, 18), red, None, (x, y, 0))
            add(f"ColBase{x}_{i}", cyl_mesh("cb", 0.6, 0.55, 0.5, 18), M("temple_stone", "#9a9488", 0.8), None, (x, y, 0))
            add(f"ColCap{x}_{i}", box_mesh("cc", 1.1, 1.1, 0.5, 0.05), gold, None, (x, y, 9.2))
    for x in (-8, 8): add(f"Wall{x}", box_mesh("w", 0.4, 30, 11, 0.02), wall, None, (x, 4, 5.5))
    add("BackWall", box_mesh("bw", 16, 0.4, 11, 0.02), wall, None, (0, 18.5, 5.5))
    add("Ceiling", box_mesh("ce", 16, 30, 0.5, 0.02), beam, None, (0, 4, 11))
    for i in range(9): add(f"Beam{i}", box_mesh("bm", 16, 0.4, 0.6, 0.02), red, None, (0, -6 + i * 3, 10.5))
    add("Dais", box_mesh("ds", 7, 5, 1.2, 0.05), gold, None, (0, 15.5, 0.6))
    add("DaisStep", box_mesh("st", 5, 1.5, 0.6, 0.03), gold, None, (0, 12.4, 0.3))
    add("Lotus", lathe("lt", [(0, 0.8), (1.6, 0.8), (2.0, 0.3), (1.6, 0), (0, 0)], 28), M("temple_lotus", "#f4c8b4", 0.4, 0.3, emit="#ffb070"), None, (0, 15.5, 1.2))
    add("BackHalo", lathe("bh", [(3.6, 0.1), (4.2, 0.0), (3.6, -0.1)], 48), M("temple_halo", "#ffe2a0", 0.2, 0.3, emit="#ffc860"), None, (0, 17.8, 6.0), (math.radians(90), 0, 0))
    add("BackHaloDisc", lathe("bhd", [(0.0, 0.01), (3.6, 0.0), (0.0, -0.01)], 48), M("temple_halo_disc", "#ffd890", 0.4, 0.0, emit="#ffb040"), None, (0, 18.0, 6.0), (math.radians(90), 0, 0))
    for x in (-3.2, 3.2):   # incense burners
        add(f"Burner{x}", lathe("bn", [(0, 1.2), (0.5, 1.1), (0.6, 0.6), (0.3, 0.2), (0.4, 0), (0, 0)], 16), M("temple_bronze", "#6a5030", 0.35, 0.8), None, (x, 10.5, 0))
    # doors at the front (y = -9): two open leaves
    for sx in (-1, 1):
        add(f"Door{sx}", box_mesh("dr", 3.0, 0.2, 7.5, 0.02), red, None, (sx * 4.6, -9.6, 3.75), (0, 0, sx * 0.9))
    add("FrontWallL", box_mesh("fw", 4, 0.4, 11, 0.02), wall, None, (-6.5, -9, 5.5)); add("FrontWallR", box_mesh("fw", 4, 0.4, 11, 0.02), wall, None, (6.5, -9, 5.5))
    add("Lintel", box_mesh("lt", 9, 0.4, 3, 0.02), wall, None, (0, -9, 9.5))
    # exterior: hall roof + steps on a peak (offset far away so it never shows inside)
    top = empty("TempleTop", (0, 400, 0))
    add("Peak", lathe("pk", [(0, 2), (14, 1.5), (22, -10), (34, -60), (48, -140), (0, -150)], 24, 1.0, 1.0), M("temple_peak", "#6a7468", 0.95), top)
    add("Platform", box_mesh("pf", 20, 26, 1.0, 0.05), M("temple_stone", "#9a9488", 0.8), top, (0, 0, 2.5))
    add("HallBody", box_mesh("hb", 14, 20, 8, 0.05), red, top, (0, 0, 7))
    add("HallRoof", BM.roof_mesh("hr", 14, 20, 5, 2.2, 0.8), roof, top, (0, 0, 11))
    add("HallRoof2", BM.roof_mesh("hr2", 8, 13, 3, 1.6, 0.6), roof, top, (0, 0, 15.5))
    add("Finial", sphere("fn", 0.7, 12, 8), gold, top, (0, 0, 18.8))
    for i in range(12): add(f"Step{i}", box_mesh("sp", 6, 1.2, 0.5, 0.02), M("temple_stone", "#9a9488", 0.8), top, (0, -13.5 - i * 1.2, 2.2 - i * 0.55))
    karst(0, 26, "#5e7070", 440, (90, 220))
    for k, (R, H, col) in enumerate([(500, 70, "#7a8a98")]): mountains(f"Range{k}", R, 70, H, col, 450 + k)

# ================================================================== builders
def build_chars():
    for n, fn in [("wukong", wukong), ("monk", monk), ("pig", pig), ("river", river), ("demon", demon), ("horse", horse), ("bunny", bunny),
                  ("big_hand", big_hand), ("buddha", buddha), ("bird", bird)]:
        clear(); fn(); export(f"{OUT}/{n}.glb")
    for i, ch in enumerate("齊天大聖到此一遊"): brush_char_png(os.path.join(OUT, f"ink_{i}.png"), ch)

def build_props():
    for n, fn in [("staff", gold_staff), ("cloud", cloud_board), ("rake", rake), ("spade", spade_staff), ("monkstaff", monk_staff)]:
        clear(); fn(); export(f"{OUT}/{n}.glb")

def build_sets():
    for nm, fn in [("set_heaven", set_heaven), ("set_mountain", set_mountain), ("set_road", set_road), ("set_desert", set_desert),
                   ("set_river", set_river), ("set_temple", set_temple)]:
        clear(); fn(); export(f"{OUT}/{nm}.glb")

if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    if what in ("chars", "all"): build_chars()
    if what in ("props", "all"): build_props()
    if what in ("sets", "all"): build_sets()
