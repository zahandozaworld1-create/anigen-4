"""MUSASHI Part 2 models: rounded, jointed characters + props + sets, exported to assets/m2/*.glb.
Run:  python3 blender/build_musashi_part2.py      (bpy module; reuses the low-level helpers from build_assets.py)

Characters face Blender -Y (three +Z) and are built from lathed, tapered capsule forms hung on a joint hierarchy:
  Root > Hips > Spine > Chest > Neck > Head ;  Chest > ShoulderL/R > ElbowL/R > WristL/R ;  Hips > HipL/R > KneeL/R > AnkleL/R
Secondary-motion pivots (animated with springs in three.js): SleeveL/R (on the elbows), HakamaF/HakamaB (on Hips),
Strand0..N (hair, on Head), Pony0>Pony1>Pony2 (Kojiro's tail), BandTail0/1 (headband tails), HaoriF (Kojiro's coat hem).
Character L side is +X (three +x).  1 unit = 1 m.  Musashi ~1.82 m."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from build_assets import mat, clear, link, empty, obj, box, box_mesh, cyl_mesh, ico_mesh, with_mat, merge_meshes, T, lin

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "m2")
os.makedirs(OUT, exist_ok=True)
rng = random.Random(1612)
FONT = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"

def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True,
                              export_materials='EXPORT', export_cameras=False, export_lights=False)
    print("exported", os.path.basename(path), os.path.getsize(path) // 1024, "KB")

# ------------------------------------------------------------------ geometry primitives
def lathe(name, prof, seg=18, sx=1.0, sy=1.0, cap0=True, cap1=True, yoff=None):
    """prof: [(z, r), ...] top->bottom or bottom->top; revolved around Z with an elliptical (sx, sy) section.
    yoff(z) optionally shifts each ring along Y (to bend a shape)."""
    bm = bmesh.new(); rings = []
    for z, r in prof:
        dy = yoff(z) if yoff else 0.0
        rings.append([bm.verts.new((math.cos(a) * r * sx, math.sin(a) * r * sy + dy, z))
                      for a in (2 * math.pi * k / seg for k in range(seg))] if r > 1e-5 else [bm.verts.new((0, dy, z))])
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1: continue
        for k in range(seg):
            if len(a) == 1: bm.faces.new((a[0], b[(k + 1) % seg], b[k]))
            elif len(b) == 1: bm.faces.new((a[k], a[(k + 1) % seg], b[0]))
            else: bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    if cap0 and len(rings[0]) > 1: bm.faces.new(list(reversed(rings[0])))
    if cap1 and len(rings[-1]) > 1: bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    return me

def capsule_prof(L, r0, r1, n=5):
    """Tapered capsule from z=0 (radius r0) down to z=-L (radius r1), with rounded ends."""
    pr = [(r0, 0.0)]
    for i in range(1, n + 1):
        a = math.pi / 2 * i / n; pr.insert(0, (math.cos(a) * r0, math.sin(a) * r0))
    pts = [(z, r) for r, z in pr]
    for i in range(1, 6): t = i / 6; pts.append((-L * t, r0 + (r1 - r0) * t))
    for i in range(0, n + 1):
        a = math.pi / 2 * i / n; pts.append((-L - math.sin(a) * r1, math.cos(a) * r1))
    return pts

def capsule(name, L, r0, r1, m, parent, loc=(0, 0, 0), sx=1.0, sy=1.0, seg=16, rot=(0, 0, 0)):
    return obj(name, with_mat(lathe(name, capsule_prof(L, r0, r1), seg, sx, sy, cap0=False, cap1=False), m), None, loc, parent, rot)

def blob(name, r, m, parent, loc=(0, 0, 0), squash=(1, 1, 1), sub=3, rot=(0, 0, 0)):
    return obj(name, with_mat(ico_mesh(name, r, sub, squash=squash), m), None, loc, parent, rot)

def shell_decal(name, R, m, parent, loc, half_w, half_h, zc=0.0, th0=-1.25, th1=1.25, ph0=-0.75, ph1=0.75, sq=(1, 1, 1)):
    """Front (-Y) patch of a sphere (radius R, squash sq) with planar front-projected UVs: for face decals on round heads."""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap"); N, M = 16, 14; grid = []
    for i in range(N + 1):
        row = []
        for j in range(M + 1):
            th = th0 + (th1 - th0) * i / N; ph = ph0 + (ph1 - ph0) * j / M
            row.append(bm.verts.new((math.sin(th) * math.cos(ph) * R * sq[0], -math.cos(th) * math.cos(ph) * R * sq[1], math.sin(ph) * R * sq[2])))
        grid.append(row)
    for i in range(N):
        for j in range(M):
            f = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
            for l in f.loops:
                x, _, z = l.vert.co; l[uv].uv = (0.5 + x / (2 * half_w), 0.5 + (z - zc) / (2 * half_h))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.y > 0: f.normal_flip()
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    return obj(name, with_mat(me, m), None, loc, parent)

def tex_material(name, path, rough=0.6, alpha=True):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path)
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    if alpha: nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = rough
    return m

def plane_uv(name, w, h):
    bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap")
    v = [bm.verts.new(p) for p in ((-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2))]
    f = bm.faces.new(v)
    for l, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = c
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if f.normal.y > 0: f.normal_flip()
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return me

# ------------------------------------------------------------------ faces (original, painted)
def face_tex(path, style):
    S = 512; im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    ink = (34, 24, 22, 255); white = (250, 248, 242, 255); ey = 262
    if style in ("musashi", "old"):
        for sx, ex in ((-1, 178), (1, 334)):         # narrow intense eyes with a light catch
            h = 21 if style == "musashi" else 17
            d.ellipse([ex - 38, ey - h, ex + 38, ey + h + 5], fill=white)
            d.ellipse([ex - 20, ey - h + 1, ex + 20, ey + h + 4], fill=ink)
            d.ellipse([ex - 8, ey - h + 5, ex + 3, ey - h + 16], fill=white)
            d.line([(ex - 42, ey - h - 1), (ex + 40, ey - h - 5)], fill=ink, width=9)           # upper lid
        if style == "musashi":                     # heavy, angled brows
            d.polygon([(122, 196), (226, 216), (226, 236), (120, 214)], fill=ink)
            d.polygon([(390, 196), (286, 216), (286, 236), (392, 214)], fill=ink)
            d.line([(214, 380), (300, 375)], fill=ink, width=11)                                 # firm mouth
        else:                                      # older: grey brows, calmer, crow's feet
            grey = (205, 204, 200, 255)
            d.polygon([(132, 206), (224, 212), (222, 226), (130, 220)], fill=grey)
            d.polygon([(380, 206), (288, 212), (290, 226), (382, 220)], fill=grey)
            for ex, s in ((140, -1), (372, 1)):
                for k in (-8, 6): d.line([(ex, ey + k), (ex + s * 18, ey + k + 6)], fill=(120, 80, 70, 160), width=3)
            d.line([(196, 172), (316, 172)], fill=(150, 100, 90, 120), width=3)
    elif style == "kojiro":                         # sharp, proud eyes, arched brow, slight smirk
        for sx, ex in ((-1, 178), (1, 334)):
            d.polygon([(ex - 40 * -sx, ey + 10), (ex + 40 * -sx, ey - 14), (ex + 34 * -sx, ey + 14), (ex - 36 * -sx, ey + 18)], fill=white)
            d.ellipse([ex - 16, ey - 12, ex + 16, ey + 17], fill=ink); d.ellipse([ex - 6, ey - 8, ex + 2, ey], fill=white)
            d.line([(ex - 42 * -sx, ey + 10), (ex + 42 * -sx, ey - 16)], fill=ink, width=9)
        d.line([(124, 214), (178, 190), (230, 210)], fill=ink, width=13); d.line([(282, 210), (334, 190), (388, 214)], fill=ink, width=13)
        d.arc([206, 344, 306, 398], start=15, end=125, fill=ink, width=10)
    elif style == "student":
        for ex in (180, 332):
            d.ellipse([ex - 28, ey - 28, ex + 28, ey + 30], fill=ink); d.ellipse([ex - 12, ey - 19, ex + 2, ey - 6], fill=white)
        d.line([(140, 200), (212, 196)], fill=ink, width=10); d.line([(300, 196), (372, 200)], fill=ink, width=10)
        d.line([(228, 366), (284, 366)], fill=ink, width=8)
    else:                                           # crowd: simple, varied
        k = int(style[-1]) if style[-1].isdigit() else 0
        for ex in (182, 330):
            d.ellipse([ex - 24, ey - 26, ex + 24, ey + 28], fill=ink); d.ellipse([ex - 10, ey - 17, ex + 2, ey - 6], fill=white)
        by = 200 + (k % 3) * 6
        d.line([(140, by + (k % 2) * 10), (214, by)], fill=ink, width=10); d.line([(298, by), (372, by + (k % 2) * 10)], fill=ink, width=10)
        if k % 3 == 0: d.ellipse([234, 350, 278, 392], fill=(90, 34, 30, 255))                     # gasping
        else: d.line([(226, 368), (286, 364)], fill=ink, width=8)
    for cx in (134, 378): d.ellipse([cx - 34, 300, cx + 34, 336], fill=(214, 110, 96, 40))
    im = im.filter(ImageFilter.GaussianBlur(0.8)); im.save(path)

# ------------------------------------------------------------------ the character builder
def M(name, P, k, r=0.75, metal=0.0):
    return mat(f"{name}_{k}", P[k], r, metal)

def person(name, P):
    hs = P.get("scale", 1.0); W = P.get("build", 1.0)
    root = empty(name)
    hips = empty("Hips", (0, 0, 0.93), root)
    spine = empty("Spine", (0, 0, 0.10), hips)
    chest = empty("Chest", (0, 0, 0.21), spine)
    neck = empty("Neck", (0, 0, 0.235), chest)
    head = empty("Head", (0, 0, 0.085), neck)
    skin = M(name, P, "skin", 0.55); kim = M(name, P, "kimono", 0.85); inner = M(name, P, "inner", 0.8)
    hak = M(name, P, "hakama", 0.9); obi = M(name, P, "obi", 0.7)
    top = M(name, P, "haori", 0.8) if P.get("haori") else kim
    # torso: abdomen + chest as soft lathed forms
    obj("Abdomen", with_mat(lathe("abd", [(0.24, 0.150), (0.17, 0.158), (0.08, 0.162), (0.0, 0.165), (-0.06, 0.16)], 20, 1.18 * W, 0.86), kim), None, (0, 0, 0), spine)
    obj("Obi", with_mat(lathe("obi", [(0.07, 0.170), (0.0, 0.174), (-0.05, 0.172)], 20, 1.18 * W, 0.88), obi), None, (0, 0, 0.0), spine)
    obj("ChestM", with_mat(lathe("chest", [(0.285, 0.055), (0.27, 0.10), (0.235, 0.165), (0.17, 0.192), (0.08, 0.19), (0.0, 0.176), (-0.05, 0.165)],
                                 20, 1.22 * W, 0.84, yoff=lambda z: -0.012 * max(0, 0.15 - abs(z - 0.12)) * 6), top), None, (0, 0, 0), chest)
    # V collar of the under-kimono + lapels
    for s in (-1, 1):   # under-kimono collar: a V meeting just above the obi (wearer's left over right)
        box(f"Lapel{s}", (0.034, 0.02, 0.34), (s * 0.034, -0.158 - (0.004 if s > 0 else 0), 0.1), inner, 0.008, chest, rot=(math.radians(-10), s * math.radians(11), 0))
    obj("CollarRing", with_mat(lathe("collar", [(0.30, 0.062), (0.27, 0.075), (0.245, 0.08)], 18, 1.05, 1.0, cap0=False, cap1=False), inner), None, (0, 0, 0), chest)
    if P.get("haori"):   # Kojiro's coat: wider shoulders, hem panel that swings
        hf = empty("HaoriF", (0, 0, -0.03), spine)
        obj("HaoriHem", with_mat(lathe("haorihem", [(0.02, 0.19), (-0.1, 0.205), (-0.24, 0.215)], 22, 1.2 * W, 0.92, cap0=False, cap1=False), top), None, (0, 0, 0), hf)
    capsule("NeckM", 0.12, 0.055, 0.06, skin, neck, (0, 0, 0.06))
    # head: rounded, slightly long; nose, ears, face decal shell
    hr = 0.128
    blob("HeadM", hr, skin, head, (0, 0, 0.115), squash=(0.95, 1.0, 1.1))
    blob("Jaw", 0.085, skin, head, (0, -0.02, 0.05), squash=(1.0, 1.0, 0.8))
    blob("Nose", 0.016, skin, head, (0, -0.126, 0.088), squash=(0.85, 1.0, 1.3), sub=2)
    for s in (-1, 1): blob(f"Ear{s}", 0.03, skin, head, (s * 0.122, 0.0, 0.11), squash=(0.45, 0.8, 1.15), sub=2)
    fp = f"{OUT}/face_{name.lower()}.png"; face_tex(fp, P["face"])
    shell_decal("FaceDecal", hr * 1.012, tex_material(f"{name}_Face", fp, 0.55), head, (0, 0, 0.115), 0.12, 0.12, zc=-0.01,
                th0=-1.0, th1=1.0, ph0=-0.85, ph1=0.75, sq=(0.95, 1.0, 1.1))
    hair = M(name, P, "hair", 0.85)
    hair_style(name, P, head, hair, hr)
    if P.get("beard"):
        bm_ = M(name, P, "beard", 0.95)
        obj("Beard", with_mat(lathe("beard", [(0.07, 0.08), (0.03, 0.095), (-0.03, 0.085), (-0.09, 0.055), (-0.14, 0.02), (-0.16, 0.0)], 16, 1.05, 0.7,
                                    yoff=lambda z: -0.03 * (0.07 - z)), bm_), None, (0, -0.06, -0.005), head)
        for s in (-1, 1): capsule(f"Mous{s}", 0.07, 0.016, 0.008, bm_, head, (s * 0.012, -0.126, 0.065), rot=(0.4, s * 1.25, 0))
    if P.get("band"):    # hachimaki headband with two tails that trail behind
        bnd = M(name, P, "band", 0.85)
        obj("Band", with_mat(lathe("band", [(0.022, 0.134), (-0.022, 0.136)], 24, 0.97, 1.03, cap0=False, cap1=False), bnd), None, (0, 0, 0.15), head)
        for i, s in enumerate((-1, 1)):
            bt = empty(f"BandTail{i}", (s * 0.03, 0.135, 0.15), head)
            box("Tail", (0.045, 0.01, 0.22), (0, 0.0, -0.11), bnd, 0.004, bt)
    # arms
    for side, sx in (("L", 1), ("R", -1)):
        sh = empty(f"Shoulder{side}", (sx * 0.205 * W, 0, 0.19), chest)
        blob("Delt", 0.075, top, sh, (0, 0, -0.01), squash=(1.0, 1.0, 1.0))
        obj("UpperSleeve", with_mat(lathe("us", capsule_prof(0.29, 0.072, 0.075), 16, 1.0, 1.0, False, False), top), None, (0, 0, 0), sh)
        el = empty(f"Elbow{side}", (0, 0, -0.29), sh)
        obj("Cuff", with_mat(lathe("cuff", [(0.03, 0.074), (-0.04, 0.08), (-0.12, 0.088), (-0.13, 0.083)], 16, 1, 1, False, False), top), None, (0, 0, 0), el)
        capsule("Forearm", 0.24, 0.045, 0.034, skin, el, (0, 0, 0))
        sl = empty(f"Sleeve{side}", (0, 0, -0.02), el)        # kimono sleeve bag (spring-driven toward world down)
        obj("SleeveBag", with_mat(lathe("sbag", [(0.0, 0.06), (-0.08, 0.11), (-0.2, 0.12), (-0.27, 0.10), (-0.31, 0.05), (-0.32, 0.0)], 16, 0.42, 1.0,
                                        yoff=lambda z: 0.04 * z), top), None, (0, 0.0, 0.0), sl)
        wr = empty(f"Wrist{side}", (0, 0, -0.245), el)
        hand = empty(f"Hand{side}", (0, 0, 0), wr)
        blob("Palm", 0.048, skin, hand, (0, -0.005, -0.055), squash=(0.6, 1.0, 1.3))
        blob("Fingers", 0.038, skin, hand, (0, -0.018, -0.105), squash=(0.6, 1.05, 1.0))
        capsule("Thumb", 0.05, 0.017, 0.014, skin, hand, (0, -0.035, -0.035), rot=(-0.55, 0, sx * 0.35))
    # legs + hakama
    obj("HakamaTop", with_mat(lathe("haktop", [(0.07, 0.172), (0.0, 0.185), (-0.1, 0.2), (-0.16, 0.205)], 22, 1.18 * W, 0.92, cap0=True, cap1=False), hak), None, (0, 0, 0.0), hips)
    for side, sx in (("L", 1), ("R", -1)):
        hp = empty(f"Hip{side}", (sx * 0.1, 0, -0.04), hips)
        obj("HakThigh", with_mat(lathe("hth", [(0.06, 0.12), (-0.1, 0.135), (-0.3, 0.15), (-0.46, 0.158)], 16, 1.0, 1.08, cap0=True, cap1=False), hak), None, (0, 0, 0), hp)
        kn = empty(f"Knee{side}", (0, 0, -0.43), hp)
        obj("HakShin", with_mat(lathe("hsh", [(0.05, 0.15), (-0.1, 0.16), (-0.25, 0.178), (-0.395, 0.196)], 16, 1.0, 1.08, cap0=False, cap1=False), hak), None, (0, 0, 0), kn)
        capsule("Shin", 0.4, 0.05, 0.04, skin, kn, (0, 0, 0))
        an = empty(f"Ankle{side}", (0, 0, -0.42), kn)
        blob("Foot", 0.05, M(name, P, "tabi", 0.8), an, (0, -0.05, -0.02), squash=(0.85, 1.75, 0.6))
        box("Sole", (0.1, 0.25, 0.022), (0, -0.05, -0.043), M(name, P, "sandal", 0.9), 0.008, an)
    for nm, y in (("HakamaF", -1), ("HakamaB", 1)):
        pv = empty(nm, (0, y * 0.15, -0.06), hips)
        obj("Panel", with_mat(lathe("panel", [(0.0, 0.17), (-0.25, 0.2), (-0.55, 0.24), (-0.75, 0.25)], 16, 1.0, 0.16, cap0=False, cap1=True), hak), None, (0, y * 0.012, 0), pv)
    root.scale = (hs, hs, hs)
    return root

def hair_style(name, P, head, hair, hr):
    st = P["hairstyle"]
    if st in ("wild", "wild_grey"):
        parts = []
        cap = ico_mesh("hcap", hr * 1.06, 3, squash=(1.0, 1.04, 1.0)); parts.append((cap, T(0, 0.012, 0.135)))
        r2 = random.Random(7 if st == "wild" else 9)
        for i in range(34):   # shaggy tufts over the top/back/sides
            th = r2.uniform(-math.pi, math.pi); ph = r2.uniform(-0.15, 1.2)
            if -0.9 < th < 0.9 and ph < 0.75: th = math.copysign(r2.uniform(0.95, 2.6), th)    # keep the face clear
            dx, dy, dz = math.sin(th) * math.cos(ph), -math.cos(th) * math.cos(ph), math.sin(ph)
            rr = r2.uniform(0.045, 0.075)
            parts.append((ico_mesh(f"t{i}", rr, 2, squash=(1, 1, 1.35)), T(dx * hr * 1.02, dy * hr * 1.02 + 0.01, 0.13 + dz * hr * 1.0, rz=r2.uniform(0, 6), rx=r2.uniform(-0.6, 0.6))))
        for i in range(9):    # spiky locks on the crown, swept back
            a = -1.3 + i * 0.33
            parts.append((lathe(f"sp{i}", [(0.0, 0.035), (0.05, 0.03), (0.11, 0.0)], 8), T(math.sin(a) * 0.09, 0.03 + abs(a) * 0.02, 0.22, rx=0.9 + r2.uniform(-0.2, 0.3), ry=a * 0.6)))
        for i in range(5):    # fringe over the forehead
            a = -0.55 + i * 0.27
            parts.append((lathe(f"fr{i}", [(0.0, 0.03), (-0.05, 0.022), (-0.09, 0.0)], 8), T(math.sin(a) * 0.115, -0.108 + abs(a) * 0.03, 0.225, rx=0.55, ry=-a * 0.5)))
        me = merge_meshes("hairmass", parts); me.materials.clear(); me.materials.append(hair)
        for p in me.polygons: p.use_smooth = True
        obj("HairMass", me, None, (0, 0, 0), head)
        # loose strands that swing (springs): back and sides
        spots = [(-0.11, 0.06, 0.12, 0.2), (0.11, 0.06, 0.12, 0.2), (-0.07, 0.12, 0.10, 0.26), (0.07, 0.12, 0.10, 0.26), (0.0, 0.14, 0.12, 0.3),
                 (-0.12, -0.02, 0.10, 0.17), (0.12, -0.02, 0.10, 0.17), (-0.04, 0.13, 0.16, 0.24), (0.04, 0.13, 0.16, 0.24)]
        for i, (x, y, z, L) in enumerate(spots):
            s = empty(f"Strand{i}", (x, y, z), head)
            obj("Lock", with_mat(lathe(f"lk{i}", [(0.01, 0.0), (0.0, 0.028), (-L * 0.5, 0.022), (-L, 0.0)], 8, 1.0, 0.6), hair), None, (0, 0, 0), s,
                rot=(-0.25 if y > 0.05 else 0.0, 0, x * 2.0))
    elif st == "pony":    # Kojiro: neat hair, high tail in three linked pieces
        blob("HairCap", hr * 1.05, hair, head, (0, 0.012, 0.14), squash=(1.0, 1.04, 0.98))
        for s in (-1, 1): capsule(f"Side{s}", 0.07, 0.022, 0.012, hair, head, (s * 0.112, -0.05, 0.15), rot=(0.05, 0, s * 0.1))
        blob("Knot", 0.035, hair, head, (0, 0.06, 0.27), squash=(1, 1, 1.2))
        box("Tie", (0.05, 0.05, 0.03), (0, 0.075, 0.25), mat("kojiro_tie", "#c8a24a", 0.4, 0.6), 0.01, head)
        p = head; loc = (0, 0.085, 0.25)
        for i in range(3):
            p = empty(f"Pony{i}", loc, p)
            capsule("Tail", 0.16, 0.04 - i * 0.008, 0.032 - i * 0.008, hair, p, (0, 0, 0))
            loc = (0, 0, -0.15)
    elif st == "topknot":
        blob("HairCap", hr * 1.04, hair, head, (0, 0.02, 0.13), squash=(1.0, 1.04, 0.95))
        box("Shaved", (0.1, 0.16, 0.02), (0, -0.02, 0.255), M(name, P, "skin", 0.55), 0.008, head)
        capsule("Mage", 0.12, 0.022, 0.018, hair, head, (0, -0.03, 0.27), rot=(-1.45, 0, 0))
    elif st == "hat":     # straw kasa
        blob("HairCap", hr * 1.03, hair, head, (0, 0.02, 0.12), squash=(1.0, 1.04, 0.95))
        obj("Kasa", with_mat(lathe("kasa", [(0.13, 0.0), (0.05, 0.16), (0.0, 0.28), (-0.01, 0.29)], 24), mat("straw", "#c9a86a", 0.95)), None, (0, 0, 0.25), head)

# ------------------------------------------------------------------ palettes (original designs)
SKIN = "#e2b48c"
P_MUSASHI = dict(skin=SKIN, kimono="#2b3340", inner="#a39a86", hakama="#2a2724", obi="#5a4630", hair="#16130f", tabi="#3a3530",
                 sandal="#8a7050", band="#d9d2c0", face="musashi", hairstyle="wild", band_on=True, build=1.06, scale=1.0)
P_MUSASHI["band"] = "#d9d2c0"
P_OLD = dict(P_MUSASHI, kimono="#4a4038", inner="#c9c0ad", hakama="#3a342e", obi="#2e2a26", hair="#b7b4ae", beard="#c9c6c0",
             face="old", hairstyle="wild_grey", build=1.0)
P_OLD.pop("band")
P_KOJIRO = dict(skin="#e8bf98", kimono="#efe9dc", inner="#f6f2e8", hakama="#6d6a80", obi="#26222a", haori="#a3242a", hair="#0f0c0b",
                tabi="#f2efe8", sandal="#4a3a2a", face="kojiro", hairstyle="pony", build=0.98, scale=1.0)
P_KOJIRO["haori"] = "#a3242a"
P_STUDENT = [dict(skin=c, kimono=k, inner="#e6dfcf", hakama=h, obi="#3a3026", hair="#1a1612", tabi="#efece4", sandal="#6a5038",
                  face="student", hairstyle="topknot", build=0.96, scale=0.96) for c, k, h in
             (("#e6b88f", "#e9e4d8", "#30364a"), ("#d9a77c", "#e4ddd0", "#2e3a33"))]
P_CROWD = [dict(skin=c, kimono=k, inner="#d8cfba", hakama=h, obi="#3a3026", hair="#1a1612", tabi="#e9e4d8", sandal="#6a5038",
                face=f"crowd{i}", hairstyle=hs, build=1.0, scale=s) for i, (c, k, h, hs, s) in enumerate((
                ("#e2b48c", "#5a6a7a", "#3a3a42", "topknot", 0.98), ("#d6a57e", "#7a5a3a", "#4a3e30", "hat", 0.95),
                ("#e8c09a", "#3f5a4a", "#2f3236", "topknot", 1.0), ("#dcae86", "#8a8070", "#3c3630", "hat", 0.97)))]
P_BOATMAN = dict(skin="#cf9c74", kimono="#6a6050", inner="#cfc6b0", hakama="#4a4236", obi="#2e2a22", hair="#1a1612", tabi="#3a3530",
                 sandal="#8a7050", face="crowd1", hairstyle="hat", build=1.0, scale=0.97)

# ------------------------------------------------------------------ swords & props (grip at origin, blade along Blender -Y = three +Z)
def blade_mesh(name, L, w, t, curve=0.03):
    prof = [(0, w), (-L * 0.2, w), (-L * 0.6, w * 0.95), (-L * 0.9, w * 0.8), (-L * 0.97, w * 0.45), (-L, 0.0)]
    me = lathe(name, prof, 8, t / w, 1.0, yoff=lambda z: curve * (z / L) ** 2)
    for v in me.vertices: v.co = Vector((v.co.x, v.co.z, -v.co.y))   # z-lathe -> along -Y... rotate so blade runs -Y, edge +Z
    return me

def sword(name, blade_L, handle_L, steel="#c9ced3", wrap="#1d1a1c", guard="#3a3226", wooden=False):
    root = empty(name)
    bm = mat("bokuto_wood", "#9a7148", 0.6) if wooden else mat("steel", steel, 0.18, 1.0)
    me = blade_mesh("blade", blade_L, 0.017 if not wooden else 0.022, 0.006 if not wooden else 0.016, 0.035)
    obj("Blade", with_mat(me, bm), None, (0, -0.06 if not wooden else -0.04, 0), root)
    hmat = mat("bokuto_wood", "#9a7148", 0.6) if wooden else mat("tsuka", wrap, 0.7)
    obj("Handle", with_mat(lathe("handle", [(0.0, 0.016), (-handle_L, 0.015)], 10, 1.0, 0.8), hmat), None, (0, -0.045, 0), root, rot=(math.pi / 2, 0, 0))
    if not wooden:
        obj("Tsuba", with_mat(cyl_mesh("tsuba", 0.04, 0.04, 0.01, 18), mat("tsuba", guard, 0.4, 0.8)), None, (0, -0.055, 0), root, rot=(math.pi / 2, 0, 0))
        obj("Habaki", with_mat(cyl_mesh("habaki", 0.018, 0.016, 0.03, 10), mat("brass2", "#c79a4a", 0.3, 1.0)), None, (0, -0.065, 0), root, rot=(math.pi / 2, 0, 0))
    return root

def oar_sword():                     # Musashi's bokuto carved from a spare oar: thick, long, faceted wood
    root = empty("OarSword"); w = mat("oar_wood", "#a57a4c", 0.7); w2 = mat("oar_wood_dark", "#7a5636", 0.75)
    me = lathe("oarblade", [(0.02, 0.0), (0.0, 0.03), (-0.3, 0.032), (-0.8, 0.03), (-0.98, 0.022), (-1.04, 0.0)], 7, 0.7, 1.0,
               yoff=lambda z: 0.04 * (z / 1.0) ** 2)
    for v in me.vertices: v.co = Vector((v.co.x, v.co.z, -v.co.y))
    obj("Blade", with_mat(me, w), None, (0, -0.08, 0), root)
    obj("Handle", with_mat(lathe("oh", [(0.0, 0.025), (-0.34, 0.023)], 7), w2), None, (0, -0.07, 0), root, rot=(math.pi / 2, 0, 0))
    return root

def raw_oar():                       # the spare oar he carves (half carved: flat blade end still visible)
    root = empty("RawOar"); w = mat("oar_wood", "#a57a4c", 0.7)
    obj("Shaft", with_mat(lathe("rs", [(0.0, 0.028), (-1.0, 0.03)], 8), w), None, (0, -0.6, 0), root, rot=(math.pi / 2, 0, 0))
    box("OarBlade", (0.13, 0.5, 0.03), (0, -0.85, 0), w, 0.01, root)
    return root

def scabbard():
    root = empty("Saya"); lac = mat("saya_lacquer", "#5a1418", 0.25, 0.1)
    me = lathe("saya", [(0.0, 0.024), (-0.9, 0.022), (-1.0, 0.018), (-1.02, 0.0)], 10, 0.65, 1.0, yoff=lambda z: 0.035 * (z / 1.0) ** 2)
    for v in me.vertices: v.co = Vector((v.co.x, v.co.z, -v.co.y))
    obj("SayaM", with_mat(me, lac), None, (0, 0, 0), root)
    obj("Koiguchi", with_mat(cyl_mesh("koi", 0.026, 0.026, 0.03, 12), mat("horn", "#1a1414", 0.4)), None, (0, 0.0, 0), root, rot=(math.pi / 2, 0, 0))
    obj("Sageo", with_mat(lathe("sageo", [(0.0, 0.006), (-0.4, 0.006)], 6), mat("sageo", "#d8b24a", 0.7)), None, (0.03, -0.08, 0), root, rot=(math.pi / 2 + 0.3, 0, 0.3))
    return root

def knife():
    root = empty("Knife"); obj("Blade", with_mat(blade_mesh("kb", 0.12, 0.012, 0.003, 0.0), mat("steel", "#c9ced3", 0.18, 1.0)), None, (0, -0.04, 0), root)
    obj("Handle", with_mat(lathe("kh", [(0, 0.012), (-0.1, 0.012)], 8), mat("tsuka", "#1d1a1c", 0.7)), None, (0, -0.04, 0), root, rot=(math.pi / 2, 0, 0))
    return root

def brush():
    root = empty("Brush")
    obj("Stem", with_mat(lathe("bs", [(0.2, 0.006), (0.0, 0.007)], 8), mat("bamboo", "#b89a5a", 0.5)), None, (0, 0, 0), root)
    obj("Tip", with_mat(lathe("bt", [(0.0, 0.0085), (-0.025, 0.007), (-0.045, 0.0)], 8), mat("inkhair", "#141210", 0.8)), None, (0, 0, 0), root)
    return root

def boat():
    root = empty("Boat"); wood = mat("boat_wood", "#7a5a3c", 0.85); wood2 = mat("boat_wood2", "#5e4430", 0.9)
    bm = bmesh.new(); secs = []; n = 13
    for i in range(n):
        u = i / (n - 1); y = -1.7 + 3.4 * u                       # bow at -Y (three +Z)
        wdt = 0.62 * math.sin(math.pi * min(1, 0.08 + u * 1.0)) ** 0.6 if u > 0.0 else 0.02
        wdt = max(0.03, 0.62 * (math.sin(math.pi * (0.04 + 0.92 * u)) ** 0.55)) * (0.75 if u > 0.92 else 1)
        dep = 0.36 * (0.7 + 0.3 * math.sin(math.pi * u)); rise = 0.18 * (1 - u) ** 3 + 0.05 * u ** 4
        ring = []
        for k in range(9):
            a = math.pi * k / 8
            ring.append(bm.verts.new((-math.cos(a) * wdt, y, 0.4 + rise - math.sin(a) ** 0.7 * dep)))
        secs.append(ring)
    for a, b in zip(secs, secs[1:]):
        for k in range(8): bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    bm.faces.new(list(reversed(secs[-1]))); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("hull"); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    h = obj("Hull", with_mat(me, wood), None, (0, 0, 0), root)
    mod = h.modifiers.new("solid", "SOLIDIFY"); mod.thickness = 0.04; mod.offset = 1
    for y in (-0.6, 0.35, 1.1): box("Seat", (1.05 - abs(y) * 0.2, 0.22, 0.04), (0, y, 0.33), wood2, 0.01, root)
    box("Rail", (0.05, 3.2, 0.05), (0.6, 0.0, 0.43), wood2, 0.01, root); box("Rail2", (0.05, 3.2, 0.05), (-0.6, 0.0, 0.43), wood2, 0.01, root)
    ro = empty("Ro", (0.2, 1.75, 0.5), root)                    # stern sculling oar (rotated in three)
    obj("RoShaft", with_mat(lathe("ros", [(0.0, 0.03), (-2.4, 0.028)], 8), wood2), None, (0, 0, 0), ro, rot=(math.radians(-62), 0, 0))
    return root

def candle(name="Candle"):
    root = empty(name)
    obj("Stand", with_mat(lathe("cst", [(0.0, 0.07), (0.02, 0.07), (0.03, 0.02), (0.22, 0.016), (0.24, 0.05), (0.255, 0.05)], 14), mat("candle_iron", "#2a2422", 0.5, 0.6)), None, (0, 0, 0), root)
    obj("Wax", with_mat(lathe("wax", [(0.255, 0.022), (0.36, 0.021), (0.365, 0.0)], 12), mat("wax", "#efe4cc", 0.5)), None, (0, 0, 0), root)
    obj("Flame", with_mat(lathe("fl", [(0.37, 0.0), (0.385, 0.012), (0.41, 0.0)], 10), mat("candleflame", "#ffb25a", 0.5, 0, emit="#ffb25a")), None, (0, 0, 0), root)
    return root

# ------------------------------------------------------------------ painted textures (ink birds, calligraphy, banners)
def brush_text(path, text, size=(512, 1024), fs=300, vertical=True, paper=(236, 226, 200, 255), ink=(18, 14, 12, 255), seal=True):
    w, h = size; im = Image.new("RGBA", (w, h), paper); g = Image.new("L", (w, h), 0); d = ImageDraw.Draw(g)
    f = ImageFont.truetype(FONT, fs)
    if vertical:
        y = int(h * 0.08)
        for ch in text:
            bb = d.textbbox((0, 0), ch, font=f); d.text(((w - (bb[2] - bb[0])) // 2 - bb[0], y - bb[1]), ch, fill=255, font=f); y += int(fs * 1.08)
    else:
        bb = d.textbbox((0, 0), text, font=f); d.text(((w - (bb[2] - bb[0])) // 2 - bb[0], (h - (bb[3] - bb[1])) // 2 - bb[1]), text, fill=255, font=f)
    # brush look: thicken unevenly, ragged edges, dry-brush streaks
    g = g.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3))
    noise = Image.effect_noise((w, h), 90).filter(ImageFilter.GaussianBlur(1.2))
    g = Image.eval(Image.blend(g, noise, 0.25), lambda v: 255 if v > 118 else (0 if v < 96 else (v - 96) * 11))
    inkl = Image.new("RGBA", (w, h), ink); im.paste(inkl, (0, 0), g)
    if seal:
        dd = ImageDraw.Draw(im); sx, sy = int(w * 0.72), int(h * 0.86); dd.rectangle([sx, sy, sx + w * 0.12, sy + w * 0.12], fill=(170, 36, 30, 255))
    paper_tex(im); im.save(path)

def paper_tex(im):
    w, h = im.size; n = Image.effect_noise((w, h), 18).convert("RGBA"); n.putalpha(22); im.alpha_composite(n)

def ink_birds(path):
    """Original ink painting: a shrike-like bird on a long bare branch, two birds in flight, misty wash."""
    w, h = 768, 1024; im = Image.new("RGBA", (w, h), (238, 229, 205, 255)); d = ImageDraw.Draw(im, "RGBA")
    for k in range(5): d.ellipse([-200 + k * 90, 700 - k * 30, 500 + k * 90, 1200], fill=(120, 110, 95, 10))
    pts = [(470, 1024), (440, 800), (455, 600), (420, 420), (430, 260), (400, 120)]          # tall bare branch
    for (x0, y0), (x1, y1), wd in zip(pts, pts[1:], (16, 13, 11, 9, 7)): d.line([(x0, y0), (x1, y1)], fill=(24, 20, 18, 235), width=wd)
    d.line([(430, 420), (320, 360)], fill=(24, 20, 18, 220), width=6); d.line([(450, 640), (560, 590)], fill=(24, 20, 18, 220), width=7)
    bx, by = 405, 105                                                                            # perched bird
    d.ellipse([bx - 34, by - 30, bx + 30, by + 26], fill=(20, 16, 14, 245)); d.ellipse([bx + 8, by - 52, bx + 42, by - 18], fill=(20, 16, 14, 245))
    d.polygon([(bx + 40, by - 38), (bx + 58, by - 32), (bx + 40, by - 28)], fill=(20, 16, 14, 255))
    d.polygon([(bx - 30, by), (bx - 90, by + 70), (bx - 70, by + 76), (bx - 20, by + 18)], fill=(20, 16, 14, 230))
    for (cx, cy, s) in ((190, 260, 1.0), (120, 330, 0.7)):                                       # birds in flight
        d.line([(cx - 60 * s, cy - 10 * s), (cx - 20 * s, cy - 26 * s), (cx, cy)], fill=(22, 18, 16, 230), width=int(9 * s))
        d.line([(cx, cy), (cx + 22 * s, cy - 30 * s), (cx + 64 * s, cy - 18 * s)], fill=(22, 18, 16, 230), width=int(9 * s))
    im = im.filter(ImageFilter.GaussianBlur(0.9))
    dd = ImageDraw.Draw(im); dd.rectangle([90, 880, 140, 930], fill=(170, 36, 30, 255))
    paper_tex(im); im.save(path)

def maku_tex(path):
    w, h = 256, 256; im = Image.new("RGBA", (w, h), (236, 232, 222, 255)); d = ImageDraw.Draw(im)
    d.rectangle([0, 96, w, 160], fill=(40, 36, 44, 255))
    d.ellipse([88, 88, 168, 168], fill=(236, 232, 222, 255)); d.ellipse([100, 100, 156, 156], fill=(40, 36, 44, 255))   # generic ring crest
    im.save(path)

# ------------------------------------------------------------------ set dressing: pines, rocks, beach, dojo, room, cave
def pine(name, seed, H=6.0):
    r2 = random.Random(seed); root = empty(name)
    bark = mat("pine_bark", "#4a3a30", 0.95); ndl = mat("pine_needles", "#2f4a32", 0.9); ndl2 = mat("pine_needles2", "#3d5c3c", 0.9)
    p = Vector((0, 0, 0)); d = Vector((r2.uniform(-0.3, 0.3), r2.uniform(-0.3, 0.3), 1)).normalized(); r = 0.24; parts = []; tips = []
    for i in range(7):
        L = H / 7; q = p + d * L
        parts.append((cyl_mesh(f"tr{i}", r, r * 0.86, L * 1.05, 9), Matrix.Translation(p) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()))
        p = q; r *= 0.86; d = (d + Vector((r2.uniform(-0.5, 0.5), r2.uniform(-0.5, 0.5), 0.2))).normalized()
        if i >= 3: tips.append(p.copy())
    me = merge_meshes("trunk", parts); me.materials.clear(); me.materials.append(bark); obj("Trunk", me, None, (0, 0, 0), root)
    pads = []
    for i, tp in enumerate(tips + [tips[-1]]):
        for k in range(2):
            a = r2.uniform(0, 6.28); L = r2.uniform(0.6, 1.6)
            c = tp + Vector((math.cos(a) * L, math.sin(a) * L, r2.uniform(0.0, 0.5)))
            pads.append((ico_mesh("pd", 1.0, 2, squash=(1.0, 1.0, 0.36)), T(c.x, c.y, c.z, s=(r2.uniform(0.9, 1.5),) * 2 + (1,))))
    me = merge_meshes("pads", pads); me.materials.clear(); me.materials.append(ndl); obj("Needles", me, None, (0, 0, 0), root)
    return root

def rock(name, seed, s=1.0, col="#6f6a62"):
    r2 = random.Random(seed); me = ico_mesh(name, 1.0, 3)
    off = [Vector((r2.uniform(-1, 1), r2.uniform(-1, 1), r2.uniform(-1, 1))) for _ in range(5)]
    for v in me.vertices:
        n = v.co.normalized(); k = 1 + sum(0.16 * math.sin(3.1 * n.dot(o) + i) for i, o in enumerate(off))
        v.co = n * k; v.co.z *= 0.62
    for p in me.polygons: p.use_smooth = True
    return obj(name, with_mat(me, mat("rock", col, 0.92)), None, (0, 0, 0), None, scale=(s, s, s))

def build_beach_props():
    root = empty("BeachProps")
    lin_ = mat("maku_cloth", "#ffffff", 0.9); post = mat("maku_post", "#4a3a2a", 0.8)
    mt = f"{OUT}/maku.png"; maku_tex(mt); mm = tex_material("Maku", mt, 0.9, alpha=False)
    maku = empty("Maku", (0, 0, 0), root)                      # curtain enclosure behind the officials (three: at z ~ +12)
    for i in range(7):
        x = -9 + i * 3.0
        box(f"Post{i}", (0.1, 0.1, 2.2), (x, 0, 1.1), post, 0.02, maku)
        if i < 6:
            me = plane_uv(f"cl{i}", 3.0, 1.5); o = obj(f"Cloth{i}", with_mat(me, mm), None, (x + 1.5, 0, 1.25), maku)
            o.modifiers.new("s", "SOLIDIFY").thickness = 0.02
    stools = empty("Stools", (0, 0, 0), root)
    for i in range(4): box(f"Stool{i}", (0.45, 0.4, 0.45), (-4.5 + i * 3.0, -1.0, 0.22), post, 0.03, stools)
    for i in range(3):                                         # tall banner poles (plain cloth)
        b = empty(f"Banner{i}", (-11 + i * 11, 0.3, 0), root)
        box("Pole", (0.07, 0.07, 4.2), (0, 0, 2.1), post, 0.02, b)
        box("Flag", (0.7, 0.03, 2.2), (0.38, 0, 2.9), mat("banner", ["#e9e4d6", "#2f2a36", "#e9e4d6"][i], 0.9), 0.01, b)
    return root

def build_dojo():
    root = empty("Dojo"); wf = mat("dojo_floor", "#9a7650", 0.45); wf2 = mat("dojo_floor2", "#86643f", 0.5)
    for i in range(16):
        box(f"Plank{i}", (0.6, 14, 0.06), (-4.5 + i * 0.6, 0, -0.03), wf if i % 2 else wf2, 0.004, root)
    post = mat("dojo_post", "#4a3424", 0.7); plaster = mat("plaster", "#e8e0cc", 0.95)
    for i in range(6):
        x = -4.8 + i * 1.92
        box(f"BackPost{i}", (0.2, 0.2, 4.0), (x, 4.2, 2.0), post, 0.02, root)
    box("BackWall", (9.8, 0.1, 4.0), (0, 4.32, 2.0), plaster, 0.0, root)
    box("BackBeam", (9.8, 0.24, 0.24), (0, 4.2, 3.9), post, 0.02, root); box("BackRail", (9.8, 0.14, 0.14), (0, 4.24, 2.2), post, 0.02, root)
    box("SideWallL", (0.1, 14, 4.0), (5.0, 0, 2.0), plaster, 0.0, root)
    for i in range(7): box(f"SidePost{i}", (0.2, 0.2, 4.0), (4.92, -4 + i * 1.6, 2.0), post, 0.02, root)
    # window lattice on the left side wall (-X) so sun shafts fall across the floor
    box("SideWallR_lo", (0.1, 14, 1.2), (-5.0, 0, 0.6), plaster, 0, root); box("SideWallR_hi", (0.1, 14, 1.0), (-5.0, 0, 3.5), plaster, 0, root)
    for i in range(15): box(f"Lattice{i}", (0.08, 0.06, 1.8), (-5.0, -6.5 + i * 0.9, 2.1), post, 0, root)
    box("Ceiling", (10, 14, 0.1), (0, 0, 4.05), post, 0, root)
    # tokonoma scroll on the back wall + weapon rack
    tp = f"{OUT}/scroll_do.png"; brush_text(tp, "道", (256, 768), 210, True)
    obj("WallScroll", with_mat(plane_uv("ws", 0.75, 2.2), tex_material("ScrollDo", tp, 0.9, alpha=False)), None, (0, 4.24, 2.0), root)
    box("ScrollRod", (0.85, 0.04, 0.04), (0, 4.22, 0.88), post, 0.01, root)
    rack = empty("Rack", (3.0, 4.1, 0), root)
    for z in (0.9, 1.5): box("RackBar", (1.8, 0.08, 0.08), (0, 0, z), post, 0.01, rack)
    for i in range(6):
        b = sword(f"RackBokken{i}", 0.75, 0.25, wooden=True); b.parent = rack; b.location = (-0.75 + i * 0.3, -0.06, 1.6); b.rotation_euler = (math.radians(90), 0, 0)
    return root

def build_room():
    root = empty("Room"); tat = mat("tatami", "#b7a46a", 0.9); edge = mat("tatami_edge", "#2a2a28", 0.8)
    for i in range(3):
        for j in range(2):
            box(f"Tatami{i}{j}", (1.78, 0.88, 0.05), (-1.8 + i * 1.8, -0.45 + j * 0.9, 0.025), tat, 0.01, root)
            box(f"TEdge{i}{j}", (1.8, 0.05, 0.052), (-1.8 + i * 1.8, -0.45 + j * 0.9 - 0.44, 0.026), edge, 0.0, root)
    for i in range(3):
        for j in range(2, 5): box(f"TatamiB{i}{j}", (1.78, 0.88, 0.05), (-1.8 + i * 1.8, -0.45 + j * 0.9, 0.025), tat, 0.01, root)
    post = mat("room_post", "#3a2a1e", 0.7); paper = mat("shoji_paper", "#efe6d0", 0.9)
    box("ShojiPaper", (5.6, 0.03, 2.3), (0, 3.6, 1.2), paper, 0, root)          # back shoji, backlit by a moon/window glow in three
    for i in range(9): box(f"ShojiV{i}", (0.04, 0.05, 2.3), (-2.8 + i * 0.7, 3.58, 1.2), post, 0, root)
    for i in range(6): box(f"ShojiH{i}", (5.6, 0.05, 0.04), (0, 3.58, 0.1 + i * 0.44), post, 0, root)
    box("SideWall", (0.1, 6, 2.6), (-2.9, 0.8, 1.3), mat("room_wall", "#b8a888", 0.95), 0, root)
    box("SideWall2", (0.1, 6, 2.6), (2.9, 0.8, 1.3), mat("room_wall", "#b8a888", 0.95), 0, root)
    box("Ceil", (6, 6, 0.1), (0, 0.8, 2.6), post, 0, root)
    desk = empty("Desk", (0, 0.0, 0), root); dk = mat("desk_lacquer", "#2a1a14", 0.35)
    box("Top", (1.1, 0.5, 0.04), (0, 0, 0.32), dk, 0.01, desk)
    for sx in (-1, 1): box(f"Leg{sx}", (0.05, 0.45, 0.3), (sx * 0.5, 0, 0.15), dk, 0.01, desk)
    pp = f"{OUT}/ink_birds.png"; ink_birds(pp)
    obj("Painting", with_mat(plane_uv("pa", 0.39, 0.52), tex_material("InkBirds", pp, 0.9, alpha=False)), None, (0.0, -0.02, 0.343), desk, rot=(math.radians(-90), 0, 0))
    cp = f"{OUT}/calligraphy.png"; brush_text(cp, "空", (512, 512), 330, False, seal=True)
    obj("CalliSheet", with_mat(plane_uv("ca", 0.36, 0.36), tex_material("Calli", cp, 0.9, alpha=False)), None, (0.0, -0.02, 0.344), desk, rot=(math.radians(-90), 0, 0))
    box("InkStone", (0.1, 0.16, 0.025), (0.38, -0.02, 0.352), mat("inkstone", "#151515", 0.3), 0.01, desk)
    return root

def build_cave():
    root = empty("Cave"); rockm = mat("cave_rock", "#5c5650", 0.95); r2 = random.Random(5)
    me = ico_mesh("cavein", 1.0, 4)
    off = [Vector((r2.uniform(-1, 1), r2.uniform(-1, 1), r2.uniform(-1, 1))) for _ in range(7)]
    bm = bmesh.new(); bm.from_mesh(me)
    for v in bm.verts:
        n = v.co.normalized(); k = 1 + sum(0.07 * math.sin(4.3 * n.dot(o) + i) for i, o in enumerate(off))
        v.co = Vector((n.x * 4.2 * k, n.y * 4.8 * k, n.z * 3.2 * k))
    # open the mouth toward -Y (camera side / three +Z) and the floor
    kill = [f for f in bm.faces if (f.calc_center_median().y < -3.0 and f.calc_center_median().z > -0.2 and abs(f.calc_center_median().x) < 2.4)
            or f.calc_center_median().z < -0.4]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    cv = obj("CaveShell", with_mat(me, rockm), None, (0, 0, 0), root); cv.modifiers.new("s", "SOLIDIFY").thickness = 0.4
    fl = mat("cave_floor", "#4a4540", 0.95)
    obj("Floor", with_mat(lathe("cfl", [(0.0, 5.2), (-0.3, 5.2)], 24, 1.0, 1.1), fl), None, (0, 0, 0), root)
    for i in range(14):
        a = r2.uniform(0, 6.28); d = r2.uniform(2.2, 3.8)
        rk = rock(f"CaveRock{i}", i + 40, r2.uniform(0.25, 0.6), "#57524c"); rk.parent = root; rk.location = (math.cos(a) * d, math.sin(a) * d + 0.8, 0.0)
    mat_ = mat("straw_mat", "#a8925c", 0.95); box("StrawMat", (1.4, 1.0, 0.03), (0, 0.5, 0.015), mat_, 0.01, root)
    desk = empty("CaveDesk", (0, 0.0, 0), root); dk = mat("desk_lacquer", "#2a1a14", 0.35)
    box("Top", (0.9, 0.42, 0.035), (0, 0, 0.28), dk, 0.01, desk)
    for sx in (-1, 1): box(f"Leg{sx}", (0.05, 0.38, 0.26), (sx * 0.4, 0, 0.13), dk, 0.01, desk)
    sp = f"{OUT}/scroll_gorin.png"; brush_text(sp, "五輪書", (1024, 360), 230, False, seal=True)
    scr = empty("Scroll", (0, -0.02, 0.3), desk)
    obj("ScrollPaper", with_mat(plane_uv("sp", 0.62, 0.22), tex_material("ScrollGorin", sp, 0.85, alpha=False)), None, (0, 0, 0.002), scr, rot=(math.radians(-90), 0, 0))
    for sx in (-1, 1): obj(f"Roller{sx}", with_mat(cyl_mesh("rl", 0.018, 0.018, 0.26, 10), mat("roller", "#3a2418", 0.5)), None, (sx * 0.32, -0.13, 0.015), scr, rot=(math.radians(-90), 0, 0))
    return root

def build_islands():
    root = empty("Islands")
    for i, (x, y, s) in enumerate(((-60, 140, 22), (40, 170, 30), (110, 120, 16), (-130, 110, 26))):
        r = rock(f"Island{i}", 90 + i, 1.0, "#55615a"); r.parent = root; r.location = (x, y, -2); r.scale = (s * 1.8, s, s * 0.5)
    return root

# ------------------------------------------------------------------ main
if __name__ == "__main__":
    jobs = [
        ("musashi", lambda: person("Musashi", dict(P_MUSASHI))),
        ("musashi_old", lambda: person("MusashiOld", dict(P_OLD))),
        ("kojiro", lambda: person("Kojiro", dict(P_KOJIRO))),
        ("student0", lambda: person("Student0", dict(P_STUDENT[0]))),
        ("student1", lambda: person("Student1", dict(P_STUDENT[1]))),
        ("boatman", lambda: person("Boatman", dict(P_BOATMAN))),
        *[(f"crowd{i}", (lambda i=i: person(f"Crowd{i}", dict(P_CROWD[i])))) for i in range(4)],
        ("oar_sword", oar_sword), ("raw_oar", raw_oar), ("saya", scabbard), ("knife", knife), ("brush", brush),
        ("nodachi", lambda: sword("Nodachi", 0.95, 0.32, guard="#8a6a2a")),
        ("katana", lambda: sword("Katana", 0.70, 0.25)), ("wakizashi", lambda: sword("Wakizashi", 0.48, 0.17)),
        ("bokken", lambda: sword("Bokken", 0.75, 0.25, wooden=True)), ("bokken_short", lambda: sword("BokkenShort", 0.45, 0.16, wooden=True)),
        ("boat", boat), ("candle", candle),
        ("pine0", lambda: pine("Pine0", 1, 6.5)), ("pine1", lambda: pine("Pine1", 2, 5.0)), ("pine2", lambda: pine("Pine2", 3, 7.5)),
        ("rocks", lambda: [setattr(rock(f"Rock{i}", i, 1.0), "location", (i * 3.0, 0, 0)) for i in range(4)]),
        ("beach_props", build_beach_props), ("islands", build_islands),
        ("set_dojo", build_dojo), ("set_room", build_room), ("set_cave", build_cave),
    ]
    only = set(sys.argv[1:])
    for fn, build in jobs:
        if only and fn not in only: continue
        clear(); build(); export(f"{OUT}/{fn}.glb")
