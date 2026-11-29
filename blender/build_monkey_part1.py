"""MONKEY KING Part 1 assets: original Sun Wukong + cast (fluid jointed rigs), crowd statues, props and sets.
Run:  python3 blender/build_monkey_part1.py [chars|statues|props|sets|all]
Rigs follow the MUSASHI joint hierarchy (see reference/musashi/blender/build_musashi_assets.py) so web/film_part1_lib/rig.js
can pose them; extra chains: Tail0..Tail7 (procedural curl in three.js), ScarfA0/1 + ScarfB0/1 (pendulums).
Blender is Z-up / -Y forward; characters face -Y here (three.js +Z)."""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, "..", "reference", "musashi", "blender"))
import bpy, bmesh
from mathutils import Vector, Matrix, noise
from PIL import Image, ImageDraw, ImageFilter
from build_assets import lin, mat, clear, link, empty, finish, box_mesh, obj, cyl_mesh, ico_mesh, merge_meshes, with_mat, T, decal_material
import build_musashi_assets as MU
from build_musashi_assets import lathe, capsule_prof, capsule, sphere, sheet, add, M, terrain, hexc, mixc, nz, roof_mesh, rock, mountains

OUT = os.path.join(HERE, "..", "assets", "monkey1")
os.makedirs(OUT, exist_ok=True)
rng = random.Random(1592)

def export(path):
    MU.export(path)

# ------------------------------------------------------------------ shaped head + matching face cap
def head_fn(R, s=(1.05, 0.96, 1.0), bump=0.0, bdir=(0, -0.927, -0.375), bw=0.5):
    b0 = Vector(bdir).normalized()
    def f(d):
        d = d.normalized(); k = math.exp(-(d.angle(b0) / bw) ** 2) * bump
        return Vector((d.x * s[0], d.y * s[1], d.z * s[2])) * R * (1 + k)
    return f

def head_mesh(name, f, seg=32, rings=18):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    for v in bm.verts: v.co = f(v.co.copy())
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return finish(me, True)

def face_cap2(name, f, w_deg=64, h_deg=50, n=20, lift=1.014):
    bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap"); grid = []
    for j in range(n + 1):
        row = []
        for i in range(n + 1):
            lo = math.radians(-w_deg + 2 * w_deg * i / n); la = math.radians(-h_deg + 2 * h_deg * j / n)
            d = Vector((math.sin(lo) * math.cos(la), -math.cos(lo) * math.cos(la), math.sin(la)))
            row.append((bm.verts.new(f(d) * lift), (i / n, j / n)))
        grid.append(row)
    for j in range(n):
        for i in range(n):
            q = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
            fc = bm.faces.new([a[0] for a in q])
            for loop, (_, uvc) in zip(fc.loops, q): loop[uv].uv = uvc
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if me.polygons[len(me.polygons) // 2].normal.y > 0:
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return finish(me, True)

# ------------------------------------------------------------------ faces (original designs, PIL)
S = 1024
def _px(v): return int(v * S / 512)
def monkey_face(path, expr, mask="#efc493", iris=(242, 168, 29)):
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    mk = tuple(int(mask[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
    E = lambda b, **k: d.ellipse([_px(x) for x in b], **k)
    # heart-shaped pale face mask: two eye lobes + muzzle
    for cx in (196, 316): E([cx - 78, 168, cx + 78, 322], fill=mk)
    E([142, 262, 370, 470], fill=mk)
    im = im.filter(ImageFilter.GaussianBlur(2)); d = ImageDraw.Draw(im)
    E = lambda b, **k: d.ellipse([_px(x) for x in b], **k)
    L = lambda pts, w, c: d.line([(_px(x), _px(y)) for x, y in pts], fill=c, width=_px(w), joint="curve")
    ink = (46, 26, 16, 255); white = (255, 255, 255, 255); brow = (92, 52, 24, 255)
    ey = 248
    def eye(ex, open_=1.0, look=0):
        rx, ry = 30, 34 * open_
        E([ex - rx - 5, ey - ry - 5, ex + rx + 5, ey + ry + 5], fill=ink)
        E([ex - rx, ey - ry, ex + rx, ey + ry], fill=(255, 250, 240, 255))
        E([ex - 22 + look, ey - 24 * open_, ex + 22 + look, ey + 24 * open_], fill=iris + (255,))
        E([ex - 11 + look, ey - 13 * open_, ex + 11 + look, ey + 13 * open_], fill=ink)
        E([ex - 14 + look, ey - 20 * open_, ex - 3 + look, ey - 9 * open_], fill=white)
    def nose():
        E([240, 318, 272, 338], fill=(70, 38, 24, 255))
    if expr == "grin":        # cheeky lopsided grin, one brow cocked
        eye(196); eye(316); nose()
        L([(150, 196), (226, 190)], 13, brow); L([(290, 182), (366, 168)], 13, brow)
        d.chord([_px(x) for x in (186, 330, 336, 420)], start=0, end=180, fill=(120, 34, 30, 255))
        d.chord([_px(x) for x in (196, 330, 326, 366)], start=0, end=180, fill=white)
        L([(180, 360), (196, 372), (336, 358), (348, 340)], 8, ink)
    elif expr == "angry":
        eye(196, 0.8); eye(316, 0.8); nose()
        L([(146, 196), (232, 226)], 17, brow); L([(280, 226), (366, 196)], 17, brow)
        d.rectangle([_px(x) for x in (200, 360, 312, 404)], fill=white)
        for x in range(214, 312, 24): L([(x, 360), (x, 404)], 4, (150, 150, 150, 255))
        d.rectangle([_px(x) for x in (200, 356, 312, 408)], outline=ink, width=_px(7))
    elif expr == "sad":
        eye(196, 0.85, -4); eye(316, 0.85, -4); nose()
        L([(150, 206), (226, 186)], 12, brow); L([(286, 186), (362, 206)], 12, brow)
        d.arc([_px(x) for x in (220, 372, 292, 410)], start=200, end=340, fill=ink, width=_px(8))
    elif expr == "laugh":     # eyes squeezed shut, huge open laugh
        for ex in (196, 316): d.arc([_px(x) for x in (ex - 32, ey - 18, ex + 32, ey + 30)], start=190, end=350, fill=ink, width=_px(11))
        nose(); L([(150, 196), (226, 184)], 12, brow); L([(286, 184), (362, 196)], 12, brow)
        d.chord([_px(x) for x in (180, 328, 332, 448)], start=0, end=180, fill=(120, 34, 30, 255))
        d.chord([_px(x) for x in (196, 328, 316, 360)], start=0, end=180, fill=white)
        E([226, 392, 286, 438], fill=(214, 92, 90, 255))
    elif expr == "shock":
        eye(196, 1.1); eye(316, 1.1); nose()
        L([(150, 176), (226, 168)], 12, brow); L([(286, 168), (362, 176)], 12, brow)
        E([232, 358, 280, 416], fill=(110, 30, 28, 255))
    for cx in (156, 356): E([cx - 26, 330, cx + 26, 356], fill=(236, 130, 110, 60))
    im.save(path)

def human_face(path, style):
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    E = lambda b, **k: d.ellipse([_px(x) for x in b], **k)
    L = lambda pts, w, c=(40, 28, 24, 255): d.line([(_px(x), _px(y)) for x, y in pts], fill=c, width=_px(w), joint="curve")
    ink = (40, 28, 24, 255); white = (255, 255, 255, 255)
    def eyes(ey=252, rx=19, ry=22, sq=0):
        for ex in (192, 320):
            E([ex - rx, ey - ry + sq, ex + rx, ey + ry], fill=ink); E([ex - 8, ey - ry + 7 + sq, ex + 3, ey - ry + 17 + sq], fill=white)
    if style == "sage":        # kind old master: soft arched white brows, closed-smile eyes
        for ex in (192, 320): d.arc([_px(x) for x in (ex - 26, 236, ex + 26, 276)], start=200, end=340, fill=ink, width=_px(9))
        L([(150, 214), (176, 196), (228, 204)], 14, (240, 240, 236, 255)); L([(284, 204), (336, 196), (362, 214)], 14, (240, 240, 236, 255))
    elif style == "dragon":    # dragon king: fierce slit-pupil eyes
        for ex in (192, 320):
            E([ex - 26, 228, ex + 26, 276], fill=(250, 214, 80, 255)); E([ex - 6, 230, ex + 6, 274], fill=ink)
            E([ex - 30, 224, ex + 30, 280], outline=ink, width=_px(6))
        L([(146, 210), (230, 226)], 16); L([(282, 226), (366, 210)], 16)
    elif style == "emperor":
        eyes(256, 17, 15, 3); L([(156, 214), (226, 210)], 12); L([(286, 210), (356, 214)], 12)
        E([236, 356, 276, 380], fill=(110, 30, 30, 255))
    elif style == "official":
        eyes(254, 16, 18, 4); L([(156, 214), (228, 222)], 12); L([(284, 222), (356, 214)], 12)
        L([(232, 372), (280, 368)], 8)
    elif style == "soldier":
        eyes(256, 17, 18, 6); L([(152, 212), (230, 228)], 15); L([(282, 228), (360, 212)], 15)
        L([(228, 374), (284, 374)], 9)
    elif style == "shock":
        eyes(250, 21, 27); L([(156, 196), (226, 190)], 11); L([(286, 190), (356, 196)], 11)
        E([234, 352, 278, 404], fill=(100, 30, 30, 255))
    for cx in (150, 362): E([cx - 28, 318, cx + 28, 348], fill=(220, 110, 100, 46))
    im.save(path)

# ------------------------------------------------------------------ Wukong / monkeys
WK = dict(fur="#b5733a", fur2="#8e5328", mask="#efc493", palm="#d8a679", tunic="#e27a1f", tunic2="#c8641a", belt="#5e3a1e",
          pants="#6b4426", wrap="#d9b47a", scarf="#c8231e", inner="#e8a7a0")
MPAL = {"wukong": WK,
        "mk_a": dict(WK, fur="#9a6a3e", fur2="#7a5232", mask="#e6c29a"),
        "mk_b": dict(WK, fur="#7f6a55", fur2="#5f4e3e", mask="#e2c8a6"),
        "mk_c": dict(WK, fur="#b88a50", fur2="#94703c", mask="#f0d4a8")}

def monkey(name, pal="wukong", clothes=True, faces=("grin", "angry", "sad", "laugh", "shock"), scale=0.84, strands=3, tail=True):
    P = MPAL[pal]; m = lambda k, r=0.8: M(f"{pal}_{k}", P[k], r)
    cloth = lambda k: M(f"{pal}_cloth_{k}", P[k], 0.85)
    fur = M(f"{pal}_fur", P["fur"], 0.9); fur2 = M(f"{pal}_fur2", P["fur2"], 0.9)
    root = empty(name); root.scale = (scale, scale, scale)
    hips = empty("Hips", (0, 0, 0.97), root)
    chest = empty("Chest", (0, 0, 0.10), hips)
    # torso: lean, slightly hunched; tunic or fur
    tor = lathe("torso", [(0.0, 0.47), (0.1, 0.462), (0.165, 0.44), (0.19, 0.38), (0.175, 0.26), (0.152, 0.12), (0.142, 0.0), (0.15, -0.1), (0.0, -0.12)],
                22, 1.0, 0.8, yoff=lambda z: 0.02 * math.sin(max(0, min(1, (z - 0.1) / 0.35)) * math.pi))
    add("Torso", tor, cloth("tunic") if clothes else fur, chest)
    if clothes:
        add("Belt", lathe("belt", [(0.158, 0.05), (0.162, 0.0), (0.158, -0.05)], 22, 1.0, 0.82), m("belt", 0.7), chest)
        add("Knot", sphere("knot", 0.04, 10, 6, (1.2, 0.7, 0.9)), m("belt", 0.7), chest, (0.08, -0.13, 0.0))
        add("TunicSkirt", lathe("tsk", [(0.0, -0.02), (0.152, -0.03), (0.17, -0.12), (0.2, -0.26), (0.0, -0.25)], 22, 1.0, 0.85), cloth("tunic"), chest)
        add("SkirtHem", lathe("tsh", [(0.199, -0.22), (0.205, -0.265), (0.0, -0.26)], 22, 1.0, 0.86), cloth("tunic2"), chest)
        # red scarf: neck ring + two flowing tails (pendulum chains)
        add("ScarfRing", lathe("sr", [(0.0, 0.05), (0.09, 0.05), (0.118, 0.02), (0.122, -0.02), (0.1, -0.045), (0.0, -0.05)], 20, 1.0, 0.95), M(f"{pal}_scarf", P["scarf"], 0.7), chest, (0, 0.0, 0.445))
        sc = M(f"{pal}_cloth_scarf", P["scarf"], 0.7)
        for nm, x in (("ScarfA", 0.045), ("ScarfB", -0.03)):
            a = empty(nm + "0", (x, 0.1, 0.43), chest)
            add(nm + "0m", sheet("s0", 0.075, 0.07, 0.17, rows=3, cols=2), sc, a)
            b = empty(nm + "1", (0, 0, -0.16), a)
            add(nm + "1m", sheet("s1", 0.07, 0.055, 0.17, rows=3, cols=2), sc, b)
    else:
        add("Belly", sphere("belly", 0.13, 14, 10, (1.0, 0.6, 1.3)), M(f"{pal}_mask", P["mask"], 0.85), chest, (0, -0.07, 0.15))
    add("Pelvis", lathe("pelvis", [(0.0, 0.06), (0.15, 0.05), (0.158, -0.04), (0.13, -0.12), (0.0, -0.15)], 22, 1.0, 0.85),
        cloth("pants") if clothes else fur, hips)
    # neck + head
    neck = empty("Neck", (0, 0, 0.44), chest)
    add("NeckMesh", capsule("neckm", 0.06, 0.066, 0.05, 14), fur, neck, (0, 0.008, 0.05))
    head = empty("Head", (0, 0, 0.045), neck)
    R = 0.19; hc = (0, -0.01, R * 0.9)
    f = head_fn(R, (1.06, 0.97, 0.98), bump=0.13)
    add("HeadMesh", head_mesh("head", f), fur, head, hc)
    for ex in faces:
        fp = os.path.join(OUT, f"face_{pal}_{ex}.png")
        if not os.path.exists(fp): monkey_face(fp, ex, P["mask"])
        add(f"Face_{ex}", face_cap2("face", f), decal_material(f"{pal}_Face_{ex}", fp), head, hc)
    for sx in (-1, 1):   # big round ears with pale inner
        add(f"Ear{sx}", sphere("ear", 0.07, 14, 8, (0.42, 0.95, 1.0)), fur, head, (sx * R * 1.06, hc[1] + 0.01, hc[2] + 0.0), (0, 0, sx * 0.35))
        add(f"EarIn{sx}", sphere("eari", 0.05, 12, 6, (0.25, 0.8, 0.85)), M(f"{pal}_inner", P["inner"], 0.8), head, (sx * R * 1.08, hc[1] - 0.012, hc[2]), (0, 0, sx * 0.55))
    rr = random.Random(hash(name + pal) & 0xffff); parts = []
    for i in range(22):   # fur tufts swept up and back over the crown, cheek tufts (sideburns)
        th = rr.uniform(-2.4, 2.4); ph = rr.uniform(0.25, 1.35)
        dd = Vector((math.sin(th) * math.cos(ph), math.cos(th) * math.cos(ph), math.sin(ph))).normalized()
        if dd.y < -0.3 and dd.z < 0.8: continue
        L = rr.uniform(0.035, 0.065); rb = rr.uniform(0.035, 0.05)
        out = (dd + Vector((0, 0.9, 0.1))).normalized(); q = Vector((0, 0, -1)).rotation_difference(out)
        parts.append((with_mat(lathe("tf", [(0, 0.012), (rb, 0.0), (rb * 0.7, -L * 0.4), (0, -L)], 7), fur), Matrix.Translation(f(dd) * 0.96) @ q.to_matrix().to_4x4()))
    for k, (a, up) in enumerate([(-0.25, 1.0), (0.0, 1.2), (0.25, 0.95)]):   # cheeky crown spikes at the front
        dd = Vector((math.sin(a) * 0.5, -0.25, 0.95)).normalized(); out = (dd + Vector((0, 0.35, 0.6))).normalized()
        q = Vector((0, 0, -1)).rotation_difference(out)
        parts.append((with_mat(lathe("cs", [(0, 0.012), (0.045, 0.0), (0.03, -0.06 * up), (0, -0.12 * up)], 8), fur2), Matrix.Translation(f(dd) * 0.97) @ q.to_matrix().to_4x4()))
    for sx in (-1, 1):
        for k in range(3):
            dd = Vector((sx * 0.92, -0.25 + k * 0.12, -0.25 - k * 0.12)).normalized(); out = Vector((sx, 0.35, -0.2 - 0.15 * k)).normalized()
            q = Vector((0, 0, -1)).rotation_difference(out)
            parts.append((with_mat(lathe("ck", [(0, 0.01), (0.035, 0.0), (0.02, -0.04), (0, -0.075)], 7), fur), Matrix.Translation(f(dd) * 0.96) @ q.to_matrix().to_4x4()))
    add("Tufts", merge_meshes("tufts", parts), None, head, hc)
    for i in range(strands):   # loose fur locks at the back of the head (pendulums)
        a = -0.6 + 1.2 * i / max(1, strands - 1)
        base = f(Vector((math.sin(a) * 0.6, 0.75, 0.35))) + Vector(hc)
        s1 = empty(f"HairStrand{i}a", tuple(base), head)
        add(f"Lock{i}a", lathe("lk", [(0, 0.015), (0.04, 0.0), (0.03, -0.06), (0.0, -0.1)], 8), fur2, s1)
        s2 = empty(f"HairStrand{i}b", (0, 0, -0.08), s1)
        add(f"Lock{i}b", lathe("lk2", [(0, 0.012), (0.028, 0.0), (0.018, -0.05), (0.0, -0.09)], 8), fur2, s2)
    # arms: tunic sleeve to the elbow, furry forearm, pale mitten hand with thumb
    palm = M(f"{pal}_palm", P["palm"], 0.7)
    for side, sx in (("L", 1), ("R", -1)):
        sh = empty(f"Shoulder{side}", (sx * 0.185, 0.0, 0.37), chest)
        add(f"UpperArm{side}", lathe("ua", capsule_prof(0.062, 0.055, 0.27, 5), 14), fur, sh)
        if clothes: add(f"UpperSleeve{side}", lathe("us", capsule_prof(0.075, 0.078, 0.2, 5), 16), cloth("tunic"), sh)
        el = empty(f"Elbow{side}", (0, 0, -0.27), sh)
        add(f"Forearm{side}", lathe("fa", capsule_prof(0.055, 0.042, 0.24, 5), 14), fur, el)
        sl = empty(f"Sleeve{side}", (0, 0.0, 0.03), el)
        if clothes: add(f"Cuff{side}", lathe("cf", [(0.0, 0.0), (0.085, -0.01), (0.092, -0.07), (0.07, -0.1), (0.0, -0.1)], 14, 0.8, 1.0), cloth("tunic2"), sl)
        else: add(f"Cuff{side}", sphere("cf", 0.02, 6, 4), fur, sl)
        wr = empty(f"Wrist{side}", (0, 0, -0.245), el)
        add(f"Palm{side}", sphere("palm", 0.054, 14, 10, (0.66, 0.95, 1.3)), palm, wr, (0, -0.005, -0.065))
        add(f"Fingers{side}", sphere("fing", 0.046, 12, 8, (0.62, 0.9, 0.9)), palm, wr, (0, -0.018, -0.11), (0.5, 0, 0))
        add(f"Thumb{side}", capsule("th", 0.022, 0.018, 0.045, 8), palm, wr, (-sx * 0.008, -0.04, -0.03), (-0.6, 0, -sx * 0.25))
        empty(f"Grip{side}", (0, -0.005, -0.075), wr)
    for side, sx in (("L", 1), ("R", -1)):
        hp = empty(f"Hip{side}", (sx * 0.088, 0.0, -0.05), hips)
        kn = empty(f"Knee{side}", (0, 0, -0.42), hp)
        an = empty(f"Ankle{side}", (0, 0, -0.41), kn)
        if clothes:
            add(f"Thigh{side}", lathe("tg", [(0.0, 0.07), (0.095, 0.05), (0.098, -0.2), (0.082, -0.42), (0.0, -0.46)], 14), cloth("pants"), hp)
            add(f"Shin{side}", lathe("sn", [(0.0, 0.04), (0.08, 0.02), (0.075, -0.16), (0.0, -0.2)], 14), cloth("pants"), kn)
            add(f"Wrap{side}", lathe("wr", [(0.0, -0.14), (0.068, -0.15), (0.062, -0.27), (0.058, -0.36), (0.0, -0.37)], 12), m("wrap", 0.85), kn)
        else:
            add(f"Thigh{side}", capsule("tg", 0.08, 0.06, 0.42, 14), fur, hp)
            add(f"Shin{side}", capsule("sn", 0.06, 0.045, 0.41, 12), fur, kn)
        # long monkey feet: furry top, pale sole/toes
        add(f"Foot{side}", sphere("foot", 0.065, 14, 8, (0.95, 1.9, 0.62)), fur, an, (0, -0.07, -0.045))
        add(f"Toes{side}", sphere("toes", 0.05, 12, 6, (1.05, 0.9, 0.5)), palm, an, (0, -0.17, -0.06))
        add(f"Sole{side}", sphere("sole", 0.062, 12, 6, (1.0, 2.0, 0.25)), palm, an, (0, -0.08, -0.078))
    if clothes:   # short tunic flaps front/back (pendulums)
        for nm, y in (("HakamaF", -0.12), ("HakamaB", 0.12)):
            pv = empty(nm, (0, y, 0.0), hips)
            add(nm + "Panel", sheet(nm.lower(), 0.26, 0.32, 0.3, curve=0.03 if y < 0 else -0.03), cloth("tunic"), pv)
    if tail:   # 8-link tail chain out of the lower back (local -Z along each link; curled procedurally in three.js)
        par = empty("Tail0", (0, 0.13, -0.1), hips); par.rotation_euler = (math.radians(70), 0, 0)
        for i in range(8):
            r0 = 0.04 - i * 0.0035; L = 0.11
            add(f"TailSeg{i}", capsule("ts", r0, r0 - 0.0035, L, 10), fur if i < 7 else fur2, par)
            if i < 7: par = empty(f"Tail{i + 1}", (0, 0, -L), par)
        add("TailTip", sphere("tt", 0.03, 10, 6, (1, 1, 1.6)), fur2, par, (0, 0, -0.12))
    return root

# ------------------------------------------------------------------ robed people (master, Dragon King, heavenly official, emperor, courtiers)
RPAL = {"sage": dict(skin="#e3b48c", robe="#e9e4d6", robe2="#c9c1ae", sash="#3e5a8a", hair="#f1f0ea", trim="#8a7a5a"),
        "dragon": dict(skin="#6aa890", robe="#1f6b66", robe2="#2a8a80", sash="#d8a532", hair="#e8e2c8", trim="#e0b040", horn="#e8dcb0"),
        "official": dict(skin="#e0aa80", robe="#b2302a", robe2="#c84a3a", sash="#2a2a30", hair="#1a1616", trim="#e0b040", hat="#18161a"),
        "emperor": dict(skin="#e0aa80", robe="#e8b830", robe2="#f2cf5a", sash="#a8261e", hair="#1a1616", trim="#a8261e", hat="#18161a"),
        "court_a": dict(skin="#d8a078", robe="#2e5a8a", robe2="#3d6c9e", sash="#e0b040", hair="#1a1616", trim="#e0b040", hat="#18161a"),
        "court_b": dict(skin="#e0aa80", robe="#4a8a5a", robe2="#5a9a6a", sash="#e0b040", hair="#1a1616", trim="#e0b040", hat="#18161a")}

def robed(name, pal, face, hat=None, beard=None, horns=False, whiskers=False, scale=1.0, build=1.0):
    P = RPAL[pal]; c = lambda k, r=0.85: M(f"{pal}_cloth_{k}", P[k], r); m = lambda k, r=0.7: M(f"{pal}_{k}", P[k], r)
    root = empty(name); root.scale = (scale, scale, scale)
    hips = empty("Hips", (0, 0, 0.97), root); chest = empty("Chest", (0, 0, 0.10), hips); bw = build
    add("Torso", lathe("torso", [(0.0, 0.47), (0.1, 0.462), (0.18 * bw, 0.44), (0.215 * bw, 0.38), (0.2 * bw, 0.25), (0.19 * bw, 0.1), (0.19 * bw, -0.1), (0.0, -0.12)], 22, 1.0, 0.78), c("robe"), chest)
    add("Sash", lathe("sash", [(0.197 * bw, 0.07), (0.2 * bw, 0.0), (0.197 * bw, -0.07)], 22, 1.0, 0.8), m("sash"), chest)
    for sx in (-1, 1): add(f"Lapel{sx}", box_mesh("lp", 0.05, 0.02, 0.3, 0.008), m("trim"), chest, (sx * 0.05, -0.15 * bw, 0.3), (0.12, sx * 0.48, 0))
    # long robe skirt around the legs (static) + front/back flowing panels
    add("Skirt", lathe("skirt", [(0.0, 0.05), (0.2 * bw, 0.04), (0.23 * bw, -0.3), (0.29 * bw, -0.8), (0.3 * bw, -0.9), (0.0, -0.88)], 24, 1.0, 0.82), c("robe"), hips)
    add("Hem", lathe("hem", [(0.302 * bw, -0.84), (0.306 * bw, -0.9), (0.0, -0.9)], 24, 1.0, 0.83), m("trim"), hips)
    add("Collar", lathe("collar", [(0.0, 0.03), (0.075, 0.03), (0.1, 0.0), (0.11, -0.03), (0.0, -0.04)], 18, 1.0, 0.9), m("trim"), chest, (0, 0, 0.455))
    neck = empty("Neck", (0, 0, 0.44), chest); add("NeckMesh", capsule("nk", 0.058, 0.062, 0.05, 14), m("skin", 0.6), neck, (0, 0.008, 0.05))
    head = empty("Head", (0, 0, 0.045), neck); R = 0.165; hc = (0, -0.005, R * 0.92)
    f = head_fn(R, (1.0, 0.96, 1.04), bump=0.0)
    add("HeadMesh", head_mesh("head", f, 28, 16), m("skin", 0.55), head, hc)
    add("Nose", sphere("nose", 0.024, 10, 6, (0.9, 0.8, 1.15)), m("skin", 0.55), head, (0, hc[1] - R * 0.98, hc[2] - R * 0.12))
    for sx in (-1, 1): add(f"Ear{sx}", sphere("ear", 0.032, 10, 6, (0.5, 0.9, 1.25)), m("skin", 0.55), head, (sx * R * 0.98, hc[1] + 0.01, hc[2] - 0.01))
    fp = os.path.join(OUT, f"face_h_{face}.png")
    if not os.path.exists(fp): human_face(fp, face)
    add("FaceDecal", face_cap2("face", f, 62, 48, 16, 1.012), decal_material(f"{name}_Face", fp), head, hc)
    hm = M(f"{pal}_hair", P["hair"], 0.6)
    if hat == "bun": add("Hair", sphere("cap", R * 1.04, 20, 12, (1.02, 1.0, 0.6)), hm, head, (0, hc[1] + 0.05, hc[2] - 0.03))
    else: add("Hair", sphere("cap", R * 1.05, 20, 12, (1.03, 1.0, 0.8)), hm, head, (0, hc[1] + 0.04, hc[2] + 0.0))
    if beard:
        L = 0.42 if beard == "long" else 0.18
        add("Beard", lathe("bd", [(0, 0.03), (0.1, 0.0), (0.085, -L * 0.4), (0.04, -L * 0.85), (0, -L)], 14, 1.0, 0.6), hm, head, (0, hc[1] - R * 0.72, hc[2] - R * 0.55), (-0.25, 0, 0))
        add("Moustache", lathe("ms", [(0, 0.01), (0.03, 0.0), (0, -0.01)], 8, 3.0, 0.8), hm, head, (0, hc[1] - R * 0.97, hc[2] - R * 0.3))
    if hat == "bun":
        add("Bun", sphere("bun", 0.06, 12, 8), hm, head, (0, hc[1] + 0.02, hc[2] + R * 1.0))
        add("Pin", capsule("pin", 0.008, 0.008, 0.16, 6), M("jade", "#5ab08a", 0.3), head, (0.08, hc[1] + 0.02, hc[2] + R * 1.0), (0, math.radians(90), 0))
    elif hat == "winged":   # black official's cap with two long side wings
        hk = M(f"{pal}_hatl", P["hat"], 0.4)
        add("Cap", lathe("cp", [(0, 0.15), (0.13, 0.14), (0.15, 0.05), (0.16, -0.02), (0, -0.02)], 20), hk, head, (0, hc[1] + 0.02, hc[2] + R * 0.55))
        for sx in (-1, 1): add(f"Wing{sx}", box_mesh("wg", 0.36, 0.03, 0.035, 0.01), hk, head, (sx * 0.3, hc[1] + 0.09, hc[2] + R * 0.75))
    elif hat == "crown":    # emperor: flat board crown with bead strings front and back
        hk = M(f"{pal}_hatl", P["hat"], 0.4); gold = M("gold_metal", "#f0c040", 0.25, 1.0)
        add("Cap", lathe("cp", [(0, 0.12), (0.12, 0.12), (0.14, 0.0), (0, 0.0)], 20), hk, head, (0, hc[1], hc[2] + R * 0.6))
        add("Board", box_mesh("bd", 0.34, 0.5, 0.025, 0.008), hk, head, (0, hc[1], hc[2] + R * 0.6 + 0.13))
        beads = []
        for y in (-0.25, 0.25):
            for i in range(9):
                for k in range(5): beads.append((with_mat(sphere("bd", 0.012, 6, 4), M("jade", "#5ab08a", 0.3) if k % 2 else gold), T(-0.15 + i * 0.0375, y, -k * 0.03)))
        add("Beads", merge_meshes("beads", beads), None, head, (0, hc[1], hc[2] + R * 0.6 + 0.12))
    elif hat == "dragon":
        gold = M("gold_metal", "#f0c040", 0.25, 1.0)
        add("Crown", lathe("cr", [(0.12, 0.07), (0.14, 0.0), (0.13, -0.03), (0, -0.03)], 10), gold, head, (0, hc[1], hc[2] + R * 0.9))
    if horns:
        hn = M(f"{pal}_horn", P["horn"], 0.5)
        for sx in (-1, 1):
            parts = []
            pts = [Vector((sx * 0.06, 0, 0)), Vector((sx * 0.1, 0.04, 0.12)), Vector((sx * 0.16, 0.12, 0.2)), Vector((sx * 0.2, 0.22, 0.24))]
            for i in range(3):
                a, b = pts[i], pts[i + 1]; dd = b - a; q = Vector((0, 0, -1)).rotation_difference(dd.normalized())
                parts.append((with_mat(capsule("hn", 0.03 - i * 0.008, 0.024 - i * 0.008, dd.length, 8), hn), Matrix.Translation(a) @ q.to_matrix().to_4x4()))
            parts.append((with_mat(capsule("hb", 0.015, 0.008, 0.08, 6), hn), Matrix.Translation(pts[1]) @ Vector((0, 0, -1)).rotation_difference(Vector((sx * 0.2, -0.3, 1)).normalized()).to_matrix().to_4x4()))
            add(f"Horn{sx}", merge_meshes("horn", parts), None, head, (0, hc[1] + 0.03, hc[2] + R * 0.8))
    if whiskers:   # dragon whiskers as two-link pendulums
        for i, sx in enumerate((-1, 1)):
            s1 = empty(f"HairStrand{i}a", (sx * 0.06, hc[1] - R * 0.95, hc[2] - R * 0.25), head)
            add(f"Wh{i}a", capsule("wh", 0.012, 0.01, 0.16, 6), hm, s1)
            s2 = empty(f"HairStrand{i}b", (0, 0, -0.15), s1); add(f"Wh{i}b", capsule("wh2", 0.01, 0.005, 0.18, 6), hm, s2)
    for side, sx in (("L", 1), ("R", -1)):
        sh = empty(f"Shoulder{side}", (sx * 0.21 * bw, 0.0, 0.37), chest)
        add(f"UpperSleeve{side}", lathe("us", capsule_prof(0.08, 0.09, 0.27, 5), 16), c("robe"), sh)
        el = empty(f"Elbow{side}", (0, 0, -0.27), sh)
        add(f"ForeSleeve{side}", lathe("fs", [(0.0, 0.07), (0.08, 0.05), (0.095, 0.0), (0.12, -0.14), (0.13, -0.2), (0.0, -0.2)], 16), c("robe"), el)
        add(f"Forearm{side}", capsule("fa", 0.042, 0.036, 0.24, 12), m("skin", 0.6), el)
        sl = empty(f"Sleeve{side}", (0, 0.0, -0.02), el)
        add(f"SleeveBag{side}", lathe("sb", [(0.0, 0.0), (0.11, -0.04), (0.14, -0.16), (0.13, -0.28), (0.07, -0.33), (0.0, -0.34)], 14, 0.45, 1.0, yoff=lambda z: 0.05 * (-z / 0.3)), c("robe2"), sl)
        wr = empty(f"Wrist{side}", (0, 0, -0.245), el)
        add(f"Palm{side}", sphere("palm", 0.05, 14, 10, (0.62, 0.95, 1.25)), m("skin", 0.6), wr, (0, -0.005, -0.06))
        add(f"Thumb{side}", capsule("th", 0.02, 0.017, 0.04, 8), m("skin", 0.6), wr, (-sx * 0.006, -0.036, -0.03), (-0.6, 0, -sx * 0.25))
        empty(f"Grip{side}", (0, -0.005, -0.07), wr)
    for side, sx in (("L", 1), ("R", -1)):
        hp = empty(f"Hip{side}", (sx * 0.092, 0.0, -0.05), hips); kn = empty(f"Knee{side}", (0, 0, -0.42), hp); an = empty(f"Ankle{side}", (0, 0, -0.41), kn)
        add(f"Shin{side}", capsule("sn", 0.05, 0.045, 0.38, 10), c("robe2"), kn)
        add(f"Foot{side}", sphere("foot", 0.06, 14, 8, (0.9, 1.9, 0.7)), M("boot", "#1e1a18", 0.6), an, (0, -0.06, -0.045))
    return root

# ------------------------------------------------------------------ heavenly soldier (statue source)
def soldier(name, var=0):
    gold = M("armour_gold", "#d9a635", 0.3, 0.9); silver = M("armour_silver", "#c8d0d8", 0.3, 0.9); white = M("sold_cloth", "#eeeae0", 0.85)
    red = M("plume_red", "#c8231e", 0.8); skin = M("sold_skin", "#e0aa80", 0.6); armour = gold if var == 0 else silver
    root = empty(name); hips = empty("Hips", (0, 0, 0.97), root); chest = empty("Chest", (0, 0, 0.10), hips)
    add("Torso", lathe("torso", [(0.0, 0.47), (0.1, 0.462), (0.19, 0.44), (0.225, 0.38), (0.21, 0.22), (0.19, 0.06), (0.19, -0.1), (0.0, -0.12)], 22, 1.0, 0.8), armour, chest)
    add("Plate", sphere("pl", 0.1, 16, 8, (1.0, 0.3, 1.0)), gold if var else silver, chest, (0, -0.16, 0.28))
    add("Belt", lathe("bl", [(0.2, 0.05), (0.205, 0.0), (0.2, -0.05)], 22, 1.0, 0.82), red, chest)
    add("Skirt", lathe("sk", [(0.0, 0.05), (0.19, 0.04), (0.25, -0.25), (0.27, -0.4), (0.0, -0.38)], 22, 1.0, 0.85), white, hips)
    add("Tasset", lathe("ts", [(0.21, 0.0), (0.26, -0.2), (0.265, -0.24), (0.0, -0.24)], 22, 1.0, 0.86), armour, hips)
    neck = empty("Neck", (0, 0, 0.44), chest); add("NeckMesh", capsule("nk", 0.058, 0.062, 0.05, 14), skin, neck, (0, 0.008, 0.05))
    head = empty("Head", (0, 0, 0.045), neck); R = 0.165; hc = (0, -0.005, R * 0.92); f = head_fn(R, (1.0, 0.96, 1.04))
    add("HeadMesh", head_mesh("head", f, 24, 14), skin, head, hc)
    fp = os.path.join(OUT, "face_h_soldier.png")
    if not os.path.exists(fp): human_face(fp, "soldier")
    add("FaceDecal", face_cap2("face", f, 62, 48, 14, 1.012), decal_material(f"{name}_Face", fp), head, hc)
    add("Helmet", lathe("hm", [(0, R * 1.22), (R * 0.6, R * 1.12), (R * 1.0, R * 0.75), (R * 1.08, R * 0.42), (R * 1.25, R * 0.36), (R * 1.0, R * 0.34), (0, R * 0.5)], 20), armour, head, hc)
    for sx in (-1, 1): add(f"Guard{sx}", sphere("eg", R * 0.5, 12, 8, (0.35, 0.9, 1.1)), armour, head, (sx * R * 0.98, hc[1] + R * 0.15, hc[2] - R * 0.05))
    add("Plume", lathe("pm", [(0, 0.2), (0.045, 0.12), (0.03, 0.0), (0, -0.01)], 10), red, head, (0, hc[1] + 0.02, hc[2] + R * 1.22), (0.35, 0, 0))
    for side, sx in (("L", 1), ("R", -1)):
        sh = empty(f"Shoulder{side}", (sx * 0.215, 0.0, 0.37), chest)
        add(f"Pauldron{side}", sphere("pd", 0.1, 14, 8, (1.0, 1.0, 0.7)), armour, sh, (sx * 0.02, 0, 0.0))
        add(f"Upper{side}", capsule("ua", 0.06, 0.055, 0.27, 12), white, sh)
        el = empty(f"Elbow{side}", (0, 0, -0.27), sh); add(f"Bracer{side}", capsule("br", 0.05, 0.042, 0.24, 12), armour, el)
        wr = empty(f"Wrist{side}", (0, 0, -0.245), el); add(f"Palm{side}", sphere("palm", 0.05, 12, 8, (0.62, 0.95, 1.25)), skin, wr, (0, -0.005, -0.06))
        empty(f"Grip{side}", (0, -0.005, -0.07), wr)
    for side, sx in (("L", 1), ("R", -1)):
        hp = empty(f"Hip{side}", (sx * 0.092, 0.0, -0.05), hips); add(f"Thigh{side}", capsule("tg", 0.08, 0.065, 0.42, 12), white, hp)
        kn = empty(f"Knee{side}", (0, 0, -0.42), hp); add(f"Greave{side}", capsule("gv", 0.065, 0.05, 0.4, 12), armour, kn)
        an = empty(f"Ankle{side}", (0, 0, -0.41), kn); add(f"Foot{side}", sphere("foot", 0.06, 12, 8, (0.9, 1.9, 0.7)), M("boot", "#1e1a18", 0.6), an, (0, -0.06, -0.045))
    return root

def halberd(L=2.3):
    root = empty("Halberd"); gold = M("armour_gold", "#d9a635", 0.3, 0.9)
    add("Shaft", capsule("sh", 0.018, 0.018, L, 8), M("spear_red", "#8a2a20", 0.5), root, (0, 0, L * 0.6))
    add("Blade", lathe("bl", [(0, 0.3), (0.035, 0.08), (0.015, 0.0)], 6, 1.0, 0.35), M("blade_steel", "#dfe6ee", 0.2, 1.0), root, (0, 0, L * 0.6))
    add("Tassel", lathe("tl", [(0, 0.0), (0.05, -0.04), (0.035, -0.16), (0, -0.18)], 10), M("plume_red", "#c8231e", 0.8), root, (0, 0, L * 0.6 - 0.02))
    return root

def bake(name, posemap, props=()):
    MU.bake_statue(None, name, posemap, props)

# ------------------------------------------------------------------ props
def staff_prop(name="Staff", L=1.7):
    root = empty(name); gold = M("staff_gold", "#e8b040", 0.22, 1.0); dark = M("staff_dark", "#8a2a1e", 0.35, 0.3)
    add("Rod", capsule("rod", 0.026, 0.026, L - 0.04, 14), dark, root, (0, 0, (L - 0.04) / 2))
    for s in (-1, 1):
        add(f"Cap{s}", lathe("cap", [(0.0, 0.0), (0.036, -0.004), (0.038, -0.2), (0.034, -0.22), (0.0, -0.225)], 16), gold, root, (0, 0, s * L / 2), (0 if s > 0 else math.pi, 0, 0))
        for k in range(3): add(f"Ring{s}{k}", lathe("rg", [(0.041, 0.01), (0.043, 0.0), (0.041, -0.01)], 16), gold, root, (0, 0, s * (L / 2 - 0.05 - k * 0.06)))
    return root

def egg_prop():
    root = empty("Egg"); stone = M("egg_stone", "#a8a296", 0.85); glow = M("egg_glow", "#ffd27a", 0.4, 0, emit="#ffb43a")
    prof = [(0.0, 1.35), (0.35, 1.28), (0.62, 1.05), (0.78, 0.72), (0.8, 0.4), (0.7, 0.12), (0.4, -0.02), (0.0, -0.05)]
    me = lathe("egg", prof, 32)
    for v in me.vertices: v.co *= 1 + 0.035 * noise.noise(v.co * 3.1)
    add("EggWhole", me, stone, root)
    # glowing crack lines on the surface (a branching zig-zag)
    rr = random.Random(5); parts = []
    for br in range(5):
        a = br * 1.25 + rr.uniform(-0.2, 0.2); z = 0.9 + rr.uniform(-0.1, 0.25); pts = []
        for k in range(7):
            zz = z - k * 0.12 + rr.uniform(-0.04, 0.04); aa = a + rr.uniform(-0.18, 0.18)
            r = 0.81 * math.sin(math.acos(max(-1, min(1, (zz - 0.62) / 0.75)))) if abs(zz - 0.62) < 0.75 else 0.3
            pts.append(Vector((math.cos(aa) * r, math.sin(aa) * r, zz)))
        for p0, p1 in zip(pts, pts[1:]):
            dd = p1 - p0; q = Vector((0, 0, 1)).rotation_difference(dd.normalized())
            parts.append((with_mat(capsule("ck", 0.018, 0.012, dd.length, 6), glow), Matrix.Translation(p1) @ q.to_matrix().to_4x4()))
    add("EggCracks", merge_meshes("cracks", parts), None, root)
    # two jagged shell halves (for the burst)
    for nm, up in (("ShellTop", True), ("ShellBot", False)):
        bm = bmesh.new(); seg, rings = 32, 14
        verts = []
        for j in range(rings + 1):
            row = []; t = j / rings
            for i in range(seg):
                a = 2 * math.pi * i / seg; cut = 0.7 + 0.12 * math.sin(a * 5) + 0.06 * math.sin(a * 11)
                z = (cut + (1.35 - cut) * t) if up else (cut - (cut + 0.05) * t)
                zz = min(1.349, max(-0.049, z)); rad = 0
                for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
                    if z1 <= zz <= z0 or z0 <= zz <= z1:
                        k = (zz - z0) / (z1 - z0) if z1 != z0 else 0; rad = r0 + (r1 - r0) * k; break
                row.append(bm.verts.new((math.cos(a) * rad, math.sin(a) * rad, zz)))
            verts.append(row)
        for j in range(rings):
            for i in range(seg): bm.faces.new([verts[j][i], verts[j][(i + 1) % seg], verts[j + 1][(i + 1) % seg], verts[j + 1][i]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new(nm); bm.to_mesh(me); bm.free(); finish(me, True)
        sh = add(nm, me, stone, root)
    return root

def cloud_prop(name="Cloud", n=14, s=1.0, seed=3):
    rr = random.Random(seed); parts = []; wm = M("cloud_white", "#fbf7f0", 0.95)
    for i in range(n):
        a = rr.uniform(0, 6.28); d = rr.uniform(0, 0.55) * s
        parts.append((with_mat(ico_mesh("cp", rr.uniform(0.22, 0.38) * s, 2, squash=(1.3, 1.0, 0.7)), wm), T(math.cos(a) * d * 1.4, math.sin(a) * d * 0.7, rr.uniform(-0.03, 0.1) * s)))
    root = empty(name); add("Puffs", merge_meshes("cloud", parts), None, root); return root

def peach_prop():
    root = empty("Peach"); pk = M("peach_skin", "#f7a08a", 0.55);
    me = sphere("pc", 0.06, 16, 10, (1.0, 0.95, 1.05))
    for v in me.vertices:
        if v.co.z > 0.04: v.co.z += 0.012 * (1 - abs(v.co.x) / 0.06)
    add("Fruit", me, pk, root); add("Blush", sphere("bl", 0.045, 12, 8, (1, 0.6, 1)), M("peach_blush", "#e8505a", 0.6), root, (0, -0.03, 0.01))
    add("Leaf", sphere("lf", 0.04, 8, 4, (0.45, 1.0, 0.12)), M("leaf_green", "#5a9a3a", 0.7), root, (0.02, 0.02, 0.065), (0.3, 0.4, 0))
    return root

def bird_prop():
    root = empty("Bird"); fur = M("wukong_fur", WK["fur"], 0.9); red = M("wukong_scarf", WK["scarf"], 0.7)
    add("Body", sphere("bd", 0.16, 18, 10, (0.75, 1.6, 0.75)), fur, root)
    add("Head", sphere("hd", 0.1, 14, 8), fur, root, (0, -0.24, 0.06))
    add("Beak", lathe("bk", [(0, 0.0), (0.03, -0.01), (0, -0.08)], 8), M("beak", "#f0b030", 0.5), root, (0, -0.33, 0.05), (math.radians(90), 0, 0))
    add("Band", lathe("bn", [(0.0, 0.03), (0.09, 0.03), (0.1, 0.0), (0.09, -0.03), (0.0, -0.03)], 14), red, root, (0, -0.16, 0.03), (math.radians(90), 0, 0))
    for sx in (-1, 1):
        w = empty(f"Wing{sx}", (sx * 0.08, -0.04, 0.05), root)
        add(f"WingM{sx}", sphere("wg", 0.2, 14, 6, (1.6, 0.7, 0.12)), fur, w, (sx * 0.28, 0.04, 0))
    add("TailF", sphere("tf", 0.14, 10, 4, (0.6, 1.4, 0.1)), M("wukong_fur2", WK["fur2"], 0.9), root, (0, 0.3, 0.02))
    return root

def fish_prop():
    root = empty("Fish"); g = M("fish_gold", "#f0a02a", 0.35, 0.3); fin = M("fish_fin", "#e86a2a", 0.5)
    add("Body", sphere("bd", 0.15, 20, 12, (0.55, 1.7, 0.95)), g, root)
    add("Tail", sphere("tl", 0.14, 10, 6, (0.1, 0.8, 1.2)), fin, root, (0, 0.32, 0.0))
    add("Fin", sphere("fn", 0.08, 10, 6, (0.08, 1.0, 0.8)), fin, root, (0, 0.02, 0.15))
    for sx in (-1, 1): add(f"Eye{sx}", sphere("ey", 0.018, 8, 6), M("ink", "#201410", 0.4), root, (sx * 0.075, -0.18, 0.03))
    return root

def tree_prop():
    root = empty("Tree"); bark = M("bark_pine", "#5a4030", 0.95); ndl = M("pine_needles", "#3f6a3a", 0.9)
    add("Trunk", lathe("tr", [(0, 1.5), (0.06, 1.4), (0.1, 0.4), (0.16, 0.0), (0, -0.02)], 10, yoff=lambda z: 0.12 * math.sin(z * 2.2)), bark, root)
    pads = [(with_mat(ico_mesh("pd", 0.42 - k * 0.06, 2, squash=(1.5, 1.4, 0.5)), ndl), T(0.1 * math.sin(k * 2), 0.1 * math.cos(k * 2), 0.9 + k * 0.28)) for k in range(4)]
    add("Needles", merge_meshes("nd", pads), None, root)
    add("Tail", capsule("tl", 0.03, 0.02, 0.4, 8), M("wukong_fur", WK["fur"], 0.9), root, (0.08, 0.05, 0.5), (0.3, 0.9, 0))   # a give-away monkey tail
    return root

def hand_prop():
    """Vast open palm for the final cliffhanger (Buddha's hand), golden."""
    root = empty("Hand"); g = M("hand_gold", "#ffd58a", 0.35, 0.2, emit="#ffb85a")
    add("Palm", sphere("pm", 1.0, 24, 16, (1.0, 0.45, 1.2)), g, root, (0, 0, 0))
    for i, (x, L) in enumerate([(-0.6, 1.3), (-0.2, 1.55), (0.2, 1.5), (0.58, 1.2)]):
        add(f"F{i}", capsule("fg", 0.2, 0.17, L, 14), g, root, (x, 0, 1.0 + L), (0, 0, -x * 0.12))
    add("Thumb", capsule("th", 0.24, 0.2, 1.1, 14), g, root, (-1.0, -0.1, 0.4), (0, math.radians(-55), 0))
    return root

def horse(name, col, mane):
    c = M(f"{name}_coat", col, 0.7); mn = M(f"{name}_mane", mane, 0.8); root = empty(name)
    add("Body", capsule("bd", 0.33, 0.3, 1.1, 18), c, root, (0, -0.55, 1.25), (math.radians(90), 0, 0))
    add("Neck", capsule("nk", 0.2, 0.15, 0.6, 14), c, root, (0, -0.65, 1.45), (math.radians(35), 0, 0))
    add("Head", capsule("hd", 0.14, 0.1, 0.5, 14), c, root, (0, -1.05, 1.95), (math.radians(115), 0, 0))
    add("Mane", sphere("mn", 0.1, 10, 8, (0.5, 3.2, 1.2)), mn, root, (0, -0.65, 1.8), (math.radians(-35), 0, 0))
    add("TailH", capsule("tl", 0.08, 0.04, 0.7, 10), mn, root, (0, 0.6, 1.4), (math.radians(-20), 0, 0))
    for sx in (-1, 1):
        add(f"Ear{sx}", lathe("er", [(0, 0.1), (0.04, 0.0), (0, -0.01)], 6), c, root, (sx * 0.07, -1.0, 2.12))
        for y in (-0.45, 0.45): add(f"Leg{sx}{y}", capsule("lg", 0.08, 0.06, 1.0, 10), c, root, (sx * 0.17, y, 1.05))
    for sx in (-1, 1): add(f"Eye{sx}", sphere("ey", 0.025, 8, 6), M("ink", "#201410", 0.4), root, (sx * 0.11, -1.17, 1.98))
    return root

def raft_prop():
    root = empty("Raft"); wood = M("raft_wood", "#8a6a44", 0.9); parts = []
    for i in range(7): parts.append((with_mat(capsule("lg", 0.09, 0.09, 2.2, 10), wood), T(-0.54 + i * 0.18, 1.1, 0, rx=math.radians(90))))
    for y in (-0.7, 0.7): parts.append((with_mat(box_mesh("cb", 1.4, 0.08, 0.06, 0.01), M("rope", "#c8a870", 0.9)), T(0, y, 0.09)))
    add("Logs", merge_meshes("raft", parts), None, root)
    add("Mast", capsule("ms", 0.03, 0.03, 1.8, 8), wood, root, (0, 0.3, 1.9))
    add("Sail", sheet("sl", 0.9, 1.0, 1.3, curve=0.08, rows=4, cols=4), M("sail_cloth", "#e8dcc0", 0.9), root, (0, 0.33, 1.85))
    return root

# ------------------------------------------------------------------ set pieces
def karst(name, loc, h, r, parent=None, col="#6e8a6a", top="#4f7a45", seed=0):
    """Tall rounded limestone tower with green cap pads."""
    rr = random.Random(seed); prof = []
    for k in range(12):
        t = k / 11; z = h * (1 - t); rad = r * (0.55 + 0.45 * t ** 0.6) * (1 + 0.1 * math.sin(t * 9 + seed))
        prof.append((rad, z))
    prof = [(0, h + r * 0.35), (r * 0.45, h + r * 0.25)] + prof + [(0, -1)]
    me = lathe("kt", prof, 16)
    for v in me.vertices: v.co += Vector((0, 0, 0)) + v.co.normalized() * 0 + Vector((nz(v.co.x, v.co.y, 0.3, seed) * r * 0.18, nz(v.co.y, v.co.z, 0.3, seed + 1) * r * 0.18, 0))
    o = add(name, me, M("karst_" + col, col, 0.95), parent, loc)
    pads = []
    for k in range(rr.randint(3, 6)):
        a = rr.uniform(0, 6.28); zz = h * rr.uniform(0.5, 1.02)
        rad = r * (0.55 + 0.45 * max(0.0, 1 - zz / h) ** 0.6) * 0.95
        pads.append((with_mat(ico_mesh("pd", r * rr.uniform(0.35, 0.6), 1, squash=(1.4, 1.4, 0.6)), M("karst_green_" + top, top, 0.9)), T(math.cos(a) * rad, math.sin(a) * rad, zz)))
    pads.append((with_mat(ico_mesh("pt", r * 0.7, 2, squash=(1.3, 1.3, 0.55)), M("karst_green_" + top, top, 0.9)), T(0, 0, h + r * 0.2)))
    add(name + "Pads", merge_meshes("pads", pads), None, parent, loc)
    return o

def peach_tree(name, loc, s=1.0, parent=None, fruit=False):
    r = empty(name, loc, parent); r.scale = (s, s, s); bark = M("bark_peach", "#5a3a2a", 0.9); pink = M("blossom", "#f6b2c6", 0.8)
    rr = random.Random(hash(name) & 0xfff); parts = []
    add("Trunk", lathe("tr", [(0.0, 2.0), (0.11, 1.9), (0.15, 1.0), (0.22, 0.1), (0.3, 0.0), (0, -0.05)], 10, yoff=lambda z: 0.2 * math.sin(z * 1.6)), bark, r)
    for i in range(5):
        a = i * 1.3 + rr.uniform(-0.3, 0.3)
        parts.append((with_mat(capsule("br", 0.07, 0.035, 1.3, 8), bark), Matrix.Translation((0, 0.2, 1.8)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.pi - 0.95, 4, 'X')))
    add("Branches", merge_meshes("brs", parts), None, r)
    blobs = []
    for i in range(12):
        a = rr.uniform(0, 6.28); d = rr.uniform(0.2, 1.5)
        blobs.append((with_mat(ico_mesh("bl", rr.uniform(0.55, 0.95), 2, squash=(1.2, 1.2, 0.8)), pink if not fruit else M("peach_leaf", "#6a9a40", 0.85)), T(math.cos(a) * d, math.sin(a) * d + 0.2, 2.4 + rr.uniform(-0.3, 0.7))))
    add("Blossoms", merge_meshes("bls", blobs), None, r)
    if fruit:
        pk = M("peach_skin", "#f7a08a", 0.55); fr = []
        for i in range(22):
            a = rr.uniform(0, 6.28); d = rr.uniform(0.6, 1.8)
            fr.append((with_mat(sphere("pc", 0.13, 10, 6), pk), T(math.cos(a) * d, math.sin(a) * d + 0.2, 2.1 + rr.uniform(-0.2, 0.9))))
        add("Peaches", merge_meshes("pcs", fr), None, r)
    return r

def cn_hall(name, loc, rz, w, d, h, pillar="#b22a22", roof="#3f4650", wall="#e9dcc0", tiers=1, parent=None, gold=False):
    """Chinese hall: platform, round pillars, upturned double-eave roof."""
    r = empty(name, loc, parent); r.rotation_euler = (0, 0, rz)
    pm = M("pillar_" + pillar, pillar, 0.5); rm = M("roof_" + roof, roof, 0.35 if gold else 0.55, 0.8 if gold else 0.0); wm = M("wall_" + wall, wall, 0.85)
    base = M("hall_base", "#e8e4dc" if gold else "#8d887e", 0.8)
    add("Plat", box_mesh("pl", w + 1.6, d + 1.6, 0.8, 0.05), base, r, (0, 0, 0.4))
    add("Walls", box_mesh("wl", w - 0.4, d - 0.4, h * 0.9, 0.02), wm, r, (0, 0, 0.8 + h * 0.45))
    parts = []
    for i in range(6):
        x = -w / 2 + i * w / 5
        for y in (-d / 2, d / 2): parts.append((with_mat(cyl_mesh("pc", 0.18, 0.18, h, 10), pm), T(x, y, 0.8)))
    add("Pillars", merge_meshes("pil", parts), None, r)
    z = 0.8 + h
    for t in range(tiers):
        ww, dd = w * (1 - 0.28 * t), d * (1 - 0.28 * t)
        add(f"Roof{t}", roof_mesh("rf", ww, dd, 1.4, 1.4, 0.7), rm, r, (0, 0, z))
        if t < tiers - 1:
            add(f"Upper{t}", box_mesh("up", ww * 0.7, dd * 0.7, 1.3, 0.02), wm, r, (0, 0, z + 1.0)); z += 1.6
    add("Ridge", box_mesh("rg", w * (1 - 0.28 * (tiers - 1)) * 0.6, 0.3, 0.35, 0.08), rm, r, (0, 0, z + 1.45))
    return r

def paifang(name, loc, rz, w, h, col="#b22a22", roofc="#3f6a5a", parent=None, gold=False):
    r = empty(name, loc, parent); r.rotation_euler = (0, 0, rz); pm = M("pillar_" + col, col, 0.5); rm = M("roof_" + roofc, roofc, 0.35 if gold else 0.55, 0.8 if gold else 0.0)
    for sx in (-1, 1): add(f"P{sx}", cyl_mesh("pp", 0.28, 0.28, h, 12), pm, r, (sx * w / 2, 0, 0))
    add("Beam", box_mesh("bm", w + 1, 0.4, 0.5, 0.04), pm, r, (0, 0, h - 0.8)); add("Beam2", box_mesh("bm2", w * 0.8, 0.3, 0.3, 0.03), pm, r, (0, 0, h - 1.6))
    add("Roof", roof_mesh("rf", w + 0.6, 0.8, 0.9, 0.7, 0.5), rm, r, (0, 0, h - 0.5))
    return r

KEEP_OUT = []
def cloud_floor(name, R, n, z, seed, s=(1.0, 1.0), parent=None, col="#fbf7f0", big=(2.5, 5.5)):
    rr = random.Random(seed); parts = []; wm = M("cloud_" + col, col, 0.95)
    for i in range(n):
        a = rr.uniform(0, 6.28); d = R * math.sqrt(rr.random())
        px, py = math.cos(a) * d * s[0], math.sin(a) * d * s[1]
        if parent is None and any(x0 <= px <= x1 and y0 <= py <= y1 for x0, x1, y0, y1 in KEEP_OUT): continue
        rad = rr.uniform(*big); parts.append((with_mat(ico_mesh("cf", rad, 2, squash=(1.5, 1.5, 0.5)), wm), T(math.cos(a) * d * s[0], math.sin(a) * d * s[1], z + rr.uniform(-0.6, 0.5))))
    return obj(name, merge_meshes(name, parts), None, parent=parent)

# ------------------------------------------------------------------ sets
def set_mountain():
    """Flower-Fruit Mountain: summit plateau with the stone egg (origin), karst towers, peach trees; waterfall gorge at
    (40,0) (falls plane & pool water added in three.js), the Water-Curtain cave interior at (80,0)."""
    def h(x, y):
        r = math.hypot(x, y)
        base = 0.0 if r < 7 else -min(22.0, (r - 7) ** 1.2 * 0.55)
        dg = math.hypot(x - 40, y * 0.8); g = min(1, max(0, (24 - dg) / 10)); g = g * g * (3 - 2 * g)
        return base * (1 - g) + (-1.5) * g + nz(x, y, 0.3, 2) * 0.12 + (nz(x, y, 0.04, 9) * 3 * (1 - g) if r > 14 else 0)
    def c(x, y, z):
        g = mixc(hexc("#79a24a"), hexc("#52783a"), 0.5 + 0.5 * nz(x, y, 0.2, 3))
        rk = mixc(hexc("#9a968a"), hexc("#7a786e"), 0.5 + 0.5 * nz(x, y, 0.5, 4))
        return mixc(g, rk, min(1, max(0, -z / 14))) if z < -2 else g
    terrain("Ground", 260, 140, h, c, M("ground_vc", "#ffffff", 0.95))
    # summit rock ledge under the egg
    rock("EggRock", (0, 0, -0.3), 1.6, col="#8f8a7e")
    for i in range(14):
        a = rng.uniform(0, 6.28); d = rng.uniform(4.5, 9); peach_tree(f"Peach{i}", (math.cos(a) * d, math.sin(a) * d, h(math.cos(a) * d, math.sin(a) * d) - 0.1), rng.uniform(0.8, 1.2))
    for i in range(8): rock(f"R{i}", (rng.uniform(-6, 6), rng.uniform(-6, 6), -0.1), rng.uniform(0.3, 0.7), col="#8a867a")
    # karst towers all around (some near, many far)
    k = 0
    for i in range(46):
        a = rng.uniform(0, 6.28); d = rng.uniform(22, 140); x, y = math.cos(a) * d, math.sin(a) * d
        if abs(x - 40) < 14 and abs(y) < 12: continue
        karst(f"K{k}", (x, y, h(x, y) - 10), rng.uniform(18, 45) * (0.6 + d / 140), rng.uniform(4, 9), seed=k); k += 1
    # waterfall gorge: cliff wall behind the falls (x=40, y=+8), ledge in front, pool
    g = empty("Gorge", (40, 0, 0))
    cliff = ico_mesh("cliff", 1.0, 3, squash=(1, 1, 1))
    for v in cliff.vertices: v.co *= 1 + 0.12 * noise.noise(v.co * 2.3)
    add("Cliff", cliff, M("cliff_rock", "#7c7a70", 0.95), g, (0, 14, 6), (0, 0, 0), (16, 6, 16))
    add("CliffMoss", ico_mesh("cm", 1.0, 2, squash=(1.5, 1.2, 0.35)), M("moss", "#4f7a3c", 0.9), g, (0, 12, 21.5), (0, 0, 0), (12, 6, 4))
    for sx in (-1, 1):
        cl = ico_mesh("cs", 1.0, 2)
        for v in cl.vertices: v.co *= 1 + 0.15 * noise.noise(v.co * 2.0 + Vector((sx, 0, 0)))
        add(f"Side{sx}", cl, M("cliff_rock", "#7c7a70", 0.95), g, (sx * 12, 6, 4), (0, 0, 0), (7, 9, 14))
    for i in range(10): rock(f"GR{i}", (40 + rng.uniform(-7, 7), rng.uniform(-6, 2), -1.6), rng.uniform(0.4, 1.2), col="#6c6a62")
    add("Ledge", box_mesh("ld", 5, 3, 1.2, 0.4), M("cliff_rock", "#7c7a70", 0.95), g, (0, -4.5, -1.2))
    for i in range(6): peach_tree(f"GP{i}", (40 + rng.choice((-1, 1)) * rng.uniform(6, 10), rng.uniform(-8, 4), -1), rng.uniform(0.8, 1.1))
    # cave interior (Water-Curtain Cave) at (80,0): hollow rock dome, stone throne, stalactites, stone bowls
    cv = empty("Cave", (80, 0, 0)); rockm = M("cave_rock", "#6a6258", 0.95)
    dome = lathe("dome", [(0, 9), (5, 8.5), (9, 6), (11, 2), (11.5, -0.5), (0, -0.6)], 28)
    for v in dome.vertices: v.co *= 1 + 0.08 * noise.noise(v.co * 0.6)
    bm = bmesh.new(); bm.from_mesh(dome); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(dome); bm.free()
    add("Dome", dome, rockm, cv)
    add("Floor", sheet("fl", 24, 24, 24, rows=2, cols=2), M("cave_floor", "#7a7064", 0.95), cv, (0, 12, 0.0), (math.radians(-90), 0, 0))
    th = empty("Throne", (0, 6, 0), cv)
    add("Seat", box_mesh("st", 2.0, 1.4, 0.9, 0.25), M("throne_stone", "#9a9284", 0.9), th, (0, 0, 0.45))
    add("Back", box_mesh("bk", 2.2, 0.6, 2.6, 0.3), M("throne_stone", "#9a9284", 0.9), th, (0, 0.5, 1.3))
    add("Steps", box_mesh("sp", 3.0, 1.0, 0.3, 0.1), M("throne_stone", "#9a9284", 0.9), th, (0, -1.1, 0.15))
    add("Cushion", box_mesh("cu", 1.6, 1.0, 0.18, 0.08), M("cushion_red", "#b0281e", 0.8), th, (0, -0.05, 0.95))
    sts = []
    for i in range(40):
        a = rng.uniform(0, 6.28); d = rng.uniform(2, 9); zz = 8.5 - (d / 11) ** 2 * 6
        L = rng.uniform(0.6, 2.2); sts.append((with_mat(lathe("sl", [(0, 0.05), (0.25, 0.0), (0, -L)], 6), rockm), T(math.cos(a) * d, math.sin(a) * d, zz)))
    add("Stalactites", merge_meshes("stl", sts), None, cv)
    for i in range(8): rock(f"CR{i}", (80 + rng.uniform(-8, 8), rng.uniform(-2, 9), 0), rng.uniform(0.4, 1.0), col="#6a6258")
    # distant ranges
    for k2, (R, H, col) in enumerate([(170, 30, "#7f9a88"), (240, 50, "#9fb0b0")]): mountains(f"Range{k2}", R, 80, H, col, 200 + k2)

def set_sea():
    """Open sea (water in three.js), distant karst islands; the master's misty peak temple at (0, 0, 0) on its own island."""
    def h(x, y):
        r = math.hypot(x, y - 0); isl = max(0, 1 - r / 30)
        return -3 + isl ** 0.8 * 9 + nz(x, y, 0.15, 7) * 0.4 * isl
    def c(x, y, z): return mixc(hexc("#c8b890"), hexc("#5f8a44"), min(1, max(0, (z - 0.5) / 2)))
    terrain("Ground", 160, 90, h, c, M("ground_vc", "#ffffff", 0.95))
    # temple courtyard on the island top (z ~ 6)
    add("Court", box_mesh("ct", 16, 14, 0.5, 0.05), M("court_stone", "#c8c0b0", 0.9), None, (0, 0, 5.9))
    cn_hall("Temple", (0, 6, 6.1), 0, 9, 5, 3.2, tiers=2)
    paifang("Gate", (0, -6.5, 6.1), 0, 4.2, 4.6)
    for i, (x, y) in enumerate([(-6, 2), (6.2, 2.5), (-7, -4), (7, -3.5)]): MU.tree_pine(f"P{i}", (x, y, 6.1), rng.uniform(0.9, 1.2), gnarled=i % 2 == 0)
    for i in range(3): add(f"Step{i}", box_mesh("stp", 4, 1, 0.3, 0.05), M("court_stone", "#c8c0b0", 0.9), None, (0, -7.6 - i, 5.7 - i * 0.35))
    add("Incense", lathe("ic", [(0, 1.0), (0.5, 0.95), (0.6, 0.5), (0.4, 0.0), (0, 0)], 12), M("bronze", "#7a5a30", 0.4, 0.7), None, (0, 1.8, 6.15))
    k = 0
    for i in range(36):
        a = rng.uniform(0, 6.28); d = rng.uniform(45, 200); x, y = math.cos(a) * d, math.sin(a) * d
        karst(f"K{k}", (x, y, -6), rng.uniform(14, 38) * (0.5 + d / 200), rng.uniform(4, 8), seed=300 + k, col="#6a8476", top="#4f7a50"); k += 1

def set_palace():
    """Dragon King's palace under the sea: sand floor, jade/coral palace, coral & kelp, open throne court."""
    def h(x, y): return nz(x, y, 0.06, 11) * 1.4 + max(0, math.hypot(x, y) - 30) * 0.2
    def c(x, y, z): return mixc(hexc("#c8b98a"), hexc("#9aa080"), 0.5 + 0.5 * nz(x, y, 0.15, 12))
    terrain("Ground", 200, 100, h, c, M("ground_vc", "#ffffff", 0.95))
    cn_hall("Palace", (0, 16, 0), 0, 16, 7, 6, pillar="#2a8a74", roof="#d8a535", wall="#cfe8e0", tiers=2, gold=True)
    paifang("Gate", (0, 6, 0), 0, 7, 7.5, col="#2a8a74", roofc="#d8a535", gold=True)
    for sx in (-1, 1):
        for i in range(4): add(f"Col{sx}{i}", cyl_mesh("cl", 0.45, 0.45, 8, 14), M("jade_white", "#d8efe4", 0.35), None, (sx * 6, 2 - i * 5, 0))
    corals = []
    for i in range(60):
        a = rng.uniform(0, 6.28); d = rng.uniform(8, 40); x, y = math.cos(a) * d, math.sin(a) * d
        col = rng.choice(["#e8605a", "#f0905a", "#c85a9a", "#f0c050", "#5ac0b0"])
        for b in range(rng.randint(2, 4)):
            L = rng.uniform(0.8, 2.6); q = Vector((rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), 1)).normalized()
            corals.append((with_mat(capsule("co", 0.18, 0.08, L, 8), M("coral_" + col, col, 0.6)), Matrix.Translation((x, y, h(x, y) + L)) @ Vector((0, 0, -1)).rotation_difference(-q).to_matrix().to_4x4()))
        corals.append((with_mat(ico_mesh("cb", rng.uniform(0.5, 1.1), 1, squash=(1.3, 1.3, 0.7)), M("coral_" + col, col, 0.6)), T(x + 1, y, h(x, y) + 0.3)))
    add("Corals", merge_meshes("corals", corals), None, None)
    kelp = []
    for i in range(40):
        a = rng.uniform(0, 6.28); d = rng.uniform(12, 50); x, y = math.cos(a) * d, math.sin(a) * d; L = rng.uniform(4, 9)
        kelp.append((with_mat(lathe("kp", [(0, L), (0.18, L * 0.8), (0.12, 0.0), (0, -0.1)], 6, 1.0, 0.3, yoff=lambda z: 0.4 * math.sin(z * 0.8)), M("kelp", "#3e7a4a", 0.8)), T(x, y, h(x, y), rz=rng.uniform(0, 6))))
    add("Kelp", merge_meshes("kelp", kelp), None, None)
    for i in range(16): rock(f"R{i}", (rng.uniform(-35, 35), rng.uniform(-30, 40), 0), rng.uniform(0.6, 2.0), col="#7a8478")
    # pedestal for the iron pillar (pillar itself = staff prop scaled in three.js)
    add("Pedestal", lathe("pd", [(0, 0.9), (1.6, 0.9), (2.0, 0.4), (2.2, 0.0), (0, 0)], 16), M("jade_white", "#d8efe4", 0.35), None, (0, -4, 0))

def set_heaven():
    """Heaven: cloud floor at z=0, gold/jade palace + gate (0, 20), stables at (-40, 0), heavenly peach orchard at (40, 0),
    battle sky to the south (y<-30): scattered cloud islands."""
    add("CloudBase", sheet("cb", 400, 400, 400, rows=2, cols=2), M("cloud_base", "#f2efe8", 0.95), None, (0, 200, -0.4), (math.radians(-90), 0, 0))
    KEEP_OUT[:] = [(-9, 9, -45, 22), (-27, 27, 12, 45), (-55, -25, -12, 12), (24, 56, -16, 16)]
    cloud_floor("CloudFloor", 70, 260, -1.4, 41, (1.0, 1.0))
    cloud_floor("CloudFar", 220, 160, -2.0, 43, (1.0, 1.0), big=(6, 14))
    add("Path", box_mesh("pt", 6, 40, 0.3, 0.05), M("jade_white", "#e8f2ec", 0.3), None, (0, 2, 0.15))
    cn_hall("Hall", (0, 28, 0.2), 0, 20, 9, 7, pillar="#f2f0ea", roof="#e8b030", wall="#f8f2e0", tiers=3, gold=True)
    paifang("Gate", (0, 12, 0.2), 0, 8, 9, col="#b22a22", roofc="#e8b030", gold=True)
    for sx in (-1, 1):
        cn_hall(f"Side{sx}", (sx * 18, 22, 0.2), sx * 0.3, 10, 6, 4.5, pillar="#f2f0ea", roof="#e8b030", wall="#f8f2e0", tiers=2, gold=True)
        for i in range(5): add(f"Col{sx}{i}", cyl_mesh("cl", 0.4, 0.4, 7, 14), M("jade_white", "#e8f2ec", 0.3), None, (sx * 4.5, 8 - i * 5, 0.2))
    # stables (-40, 0): plain wooden stalls, hay, fence
    st = empty("Stable", (-40, 0, 0.2)); wood = M("stable_wood", "#9a7048", 0.85)
    add("Floor", box_mesh("sf", 16, 10, 0.3, 0.02), M("stable_floor", "#c8a870", 0.95), st, (0, 0, 0.0))
    add("Roof", roof_mesh("sr", 14, 7, 1.8, 1.0, 0.3), M("stable_roof", "#6a5038", 0.8), st, (0, 2, 3.6))
    for i in range(6):
        add(f"Post{i}", box_mesh("sp", 0.25, 0.25, 3.6, 0.02), wood, st, (-7 + i * 2.8, 0.5, 1.8)); add(f"PostB{i}", box_mesh("sp", 0.25, 0.25, 3.6, 0.02), wood, st, (-7 + i * 2.8, 5.5, 1.8))
        if i < 5: add(f"Div{i}", box_mesh("dv", 0.12, 4.0, 1.4, 0.02), wood, st, (-5.6 + i * 2.8, 3.3, 0.85))
    add("BackWall", box_mesh("bw", 15, 0.2, 3.4, 0.02), wood, st, (0, 5.6, 1.8))
    for i in range(5): add(f"Hay{i}", ico_mesh("hy", 0.6, 2, squash=(1.4, 1.0, 0.6)), M("hay", "#e0c060", 0.95), st, (-5.6 + i * 2.8 + 1.4, 4.6, 0.3))
    add("Bucket", lathe("bk", [(0, 0.5), (0.3, 0.5), (0.25, 0.0), (0, 0)], 12), wood, st, (2.5, -2.5, 0.15))
    add("Sign", box_mesh("sg", 2.2, 0.12, 0.7, 0.04), M("sign_wood", "#e0c890", 0.8), st, (0, -1.1, 4.0))
    # heavenly peach orchard (40, 0)
    for i in range(16):
        x = 40 + (i % 4) * 5 - 7.5 + rng.uniform(-0.8, 0.8); y = (i // 4) * 5 - 7.5 + rng.uniform(-0.8, 0.8)
        peach_tree(f"HP{i}", (x, y, 0.2), rng.uniform(1.0, 1.3), fruit=True)
    add("Orchard", box_mesh("or", 26, 26, 0.3, 0.05), M("orchard_grass", "#9ac86a", 0.9), None, (40, 0, 0.05))
    # battle sky: cloud islands to the south
    for i in range(26):
        a = rng.uniform(math.pi * 1.1, math.pi * 1.9); d = rng.uniform(30, 110)
        cloud_floor(f"Isle{i}", rng.uniform(4, 10), 18, rng.uniform(-6, 10), 500 + i, parent=empty(f"IsleP{i}", (math.cos(a) * d, math.sin(a) * d - 40, 0)))
    mountains("Peaks", 330, 70, 40, "#f0e6d8", 77)

# ------------------------------------------------------------------ build
def build_chars():
    clear(); monkey("wukong"); export(f"{OUT}/wukong.glb")
    clear(); robed("master", "sage", "sage", hat="bun", beard="long"); export(f"{OUT}/master.glb")
    clear(); robed("dragonking", "dragon", "dragon", hat="dragon", beard="short", horns=True, whiskers=True, build=1.15, scale=1.08); export(f"{OUT}/dragonking.glb")
    clear(); robed("official", "official", "official", hat="winged", beard="short"); export(f"{OUT}/official.glb")

def build_statues():
    cheer = {"ShoulderL": (-0.3, -2.5, 0), "ElbowL": (-0.6, 0, 0), "ShoulderR": (-0.3, 2.5, 0), "ElbowR": (-0.6, 0, 0), "Chest": (-0.1, 0, 0), "Tail0": (2.2, 0, 0), "Tail2": (0.4, 0, 0), "Tail4": (0.5, 0, 0)}
    crouch = {"Hips": (0.5, 0, 0), "HipL": (-1.3, 0, 0.1), "KneeL": (1.9, 0, 0), "HipR": (-1.3, 0, -0.1), "KneeR": (1.9, 0, 0), "AnkleL": (-0.4, 0, 0), "AnkleR": (-0.4, 0, 0),
              "ShoulderL": (-0.9, 0, 0.3), "ElbowL": (-1.2, 0, 0), "ShoulderR": (-1.6, 0, -0.2), "ElbowR": (-0.3, 0, 0), "Neck": (-0.4, 0, 0), "Tail0": (2.0, 0, 0), "Tail3": (0.5, 0, 0), "Tail5": (0.5, 0, 0)}
    for v in ("a", "b", "c"):
        for pn, pz in (("cheer", cheer), ("crouch", crouch)):
            clear(); monkey("mk", pal=f"mk_{v}", clothes=False, faces=("laugh" if pn == "cheer" else "shock",), scale=0.62 + 0.04 * "abc".index(v), strands=0)
            bake(f"monkey_{v}_{pn}", pz); export(f"{OUT}/statue_monkey_{v}_{pn}.glb")
    guard = {"ShoulderR": (-1.0, 0, 0.1), "ElbowR": (-0.6, 0, 0), "ShoulderL": (-0.3, 0, 0.2), "ElbowL": (-1.2, 0, 0)}
    charge = {"Hips": (0.2, 0, 0), "HipL": (-0.7, 0, 0), "KneeL": (0.6, 0, 0), "HipR": (0.4, 0, 0), "KneeR": (0.3, 0, 0), "Chest": (0.25, 0, 0),
              "ShoulderR": (-1.4, 0, -0.3), "ElbowR": (-0.2, 0, 0), "ShoulderL": (-1.2, 0, 0.4), "ElbowL": (-0.5, 0, 0)}
    for v in (0, 1):
        for pn, pz, rot in (("guard", guard, (math.radians(-80), 0, 0)), ("charge", charge, (math.radians(-170), 0, 0))):
            clear(); soldier("sd", v); hb = halberd(); bake(f"soldier{v}_{pn}", pz, [(hb, "GripR", rot)]); export(f"{OUT}/statue_soldier{v}_{pn}.glb")
    startle = {"ShoulderL": (-2.4, 0, 0.4), "ElbowL": (-0.6, 0, 0), "ShoulderR": (-0.9, 0, -0.3), "ElbowR": (-1.3, 0, 0), "Neck": (-0.25, 0, 0), "Chest": (-0.12, 0, 0)}
    clear(); robed("em", "emperor", "shock", hat="crown", beard="short", build=1.15); bake("emperor", startle); export(f"{OUT}/statue_emperor.glb")
    for v in ("a", "b"):
        clear(); robed("ct", f"court_{v}", "shock", hat="winged", beard="short" if v == "a" else None); bake(f"court_{v}", startle); export(f"{OUT}/statue_court_{v}.glb")
    clear(); horse("horse_w", "#ece6dc", "#b8b0a0"); bake("horse_w", {}); export(f"{OUT}/statue_horse_w.glb")
    clear(); horse("horse_b", "#8a5a3a", "#3a2a20"); bake("horse_b", {}); export(f"{OUT}/statue_horse_b.glb")
    # fighting clone of Wukong (instanced in the battle)
    fight = {"Hips": (0.15, 0, 0.3), "HipL": (-0.8, 0, 0.3), "KneeL": (1.0, 0, 0), "HipR": (0.5, 0, -0.2), "KneeR": (0.6, 0, 0),
             "ShoulderR": (-1.9, 0, -0.6), "ElbowR": (-0.6, 0, 0), "ShoulderL": (-1.2, 0, 0.9), "ElbowL": (-0.9, 0, 0), "Tail0": (2.2, 0, 0), "Tail2": (0.5, 0, 0), "Tail4": (0.5, 0, 0)}
    clear(); monkey("wk", faces=("laugh",), strands=0); st = staff_prop(); bake("clone", fight, [(st, "GripR", (math.radians(-60), 0, 0))]); export(f"{OUT}/statue_clone.glb")

def build_props():
    for nm, fn in [("staff", staff_prop), ("egg", egg_prop), ("cloud", cloud_prop), ("peach", peach_prop), ("bird", bird_prop), ("fish", fish_prop),
                   ("tree", tree_prop), ("hand", hand_prop), ("raft", raft_prop)]:
        clear(); fn(); export(f"{OUT}/{nm}.glb")

def build_sets():
    for nm, fn in [("set_mountain", set_mountain), ("set_sea", set_sea), ("set_palace", set_palace), ("set_heaven", set_heaven)]:
        clear(); fn(); export(f"{OUT}/{nm}.glb")

if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    if what in ("chars", "all"): build_chars()
    if what in ("statues", "all"): build_statues()
    if what in ("props", "all"): build_props()
    if what in ("sets", "all"): build_sets()
    if what.startswith("set_"):
        clear(); globals()[what](); export(f"{OUT}/{what}.glb")
