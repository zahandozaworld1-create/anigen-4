"""MUSASHI assets: rounded, jointed characters, props, crowd statues and the Part 1 sets.
Run:  python3 blender/build_musashi_assets.py [chars|props|sets|all]
Blender is Z-up / -Y forward; glTF export turns that into three.js Y-up / +Z forward (characters face +Z in three).

Character node hierarchy (all empties = joints, meshes hang off them):
  <Root> > Hips > Chest > Neck > Head > (HairStrand{i}a > HairStrand{i}b)
                  Chest > ShoulderL/R > ElbowL/R > WristL/R > GripL/R
                  Chest > ... ElbowL > SleeveL (pendulum)            Hips > HakamaF / HakamaB (pendulums)
          Hips > HipL/R > KneeL/R > AnkleL/R
L is the character's left (+X in Blender).  Limbs point down local -Z (three: -Y) from each joint."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix, noise
from PIL import Image, ImageDraw
from build_assets import lin, mat, clear, link, empty, finish, box_mesh, obj, box, cyl_mesh, ico_mesh, merge_meshes, with_mat, T, decal_material

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "musashi")
os.makedirs(OUT, exist_ok=True)
rng = random.Random(1584)

def export(path):
    kw = dict(filepath=path, export_format='GLB', export_apply=True, export_yup=True, export_materials='EXPORT',
              export_cameras=False, export_lights=False)
    try: bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE')
    except TypeError: bpy.ops.export_scene.gltf(**kw)
    print("exported", os.path.basename(path), os.path.getsize(path) // 1024, "KB")

# ------------------------------------------------------------------ geometry helpers
def lathe(name, prof, seg=20, sx=1.0, sy=1.0, smooth=True, yoff=None):
    """Surface of revolution around Z. prof: [(r, z), ...] top->bottom; r==0 collapses to a pole.
    yoff(z) optionally shifts rings along Y (for bellies, bent shapes)."""
    verts, faces, rings = [], [], []
    for r, z in prof:
        oy = yoff(z) if yoff else 0.0
        if r < 1e-5: rings.append([len(verts)]); verts.append((0, oy, z)); continue
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            ring.append(len(verts)); verts.append((math.cos(a) * r * sx, math.sin(a) * r * sy + oy, z))
        rings.append(ring)
    for A, B in zip(rings, rings[1:]):
        if len(A) == 1 and len(B) == 1: continue
        if len(A) == 1: faces += [(A[0], B[(k + 1) % seg], B[k]) for k in range(seg)]
        elif len(B) == 1: faces += [(A[k], A[(k + 1) % seg], B[0]) for k in range(seg)]
        else: faces += [(A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]) for k in range(seg)]
    if len(rings[0]) > 1: faces.append(tuple(reversed(rings[0])))
    if len(rings[-1]) > 1: faces.append(tuple(rings[-1]))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return finish(me, smooth)

def capsule_prof(r1, r2, L, n=6):
    """Tapered capsule from z=0 (radius r1) to z=-L (radius r2), rounded ends extending past both joints."""
    top = [(r1 * math.cos(a), r1 * math.sin(a)) for a in [math.pi / 2 * (1 - i / n) for i in range(n + 1)]]
    bot = [(r2 * math.cos(a), -L - r2 * math.sin(a)) for a in [math.pi / 2 * i / n for i in range(n + 1)]]
    return top + bot

def capsule(name, r1, r2, L, seg=18, sx=1, sy=1):
    return lathe(name, capsule_prof(r1, r2, L), seg, sx, sy)

def sphere(name, r, seg=24, rings=14, s=(1, 1, 1)):
    prof = [(r * math.sin(math.pi * i / rings), r * math.cos(math.pi * i / rings)) for i in range(rings + 1)]
    me = lathe(name, prof, seg)
    for v in me.vertices: v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
    return me

def cone(name, r, L, seg=8):
    return lathe(name, [(0, 0), (r, -0.0001), (r * 0.6, -L * 0.45), (0, -L)][::-1][::-1], seg)

def M(name, hexs, rough=0.7, metal=0.0, emit=None):
    return mat(name, hexs, rough, metal, emit)

def add(name, me, material, parent, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    if material is not None: with_mat(me, material)
    return obj(name, me, None, loc, parent, rot, scale)

def sheet(name, w0, w1, L, curve=0.0, pleats=0, depth=0.012, cols=10, rows=6):
    """Hanging cloth panel in the XZ plane (hangs down -Z from the top edge), optionally curved around Y and pleated."""
    verts, faces = [], []
    for j in range(rows + 1):
        v = j / rows; w = w0 + (w1 - w0) * v; z = -L * v
        for i in range(cols + 1):
            u = i / cols - 0.5; x = u * w
            y = curve * (u * 2) ** 2 + (depth * (1 if (i % 2) else -1) * (0.4 + 0.6 * v) if pleats else 0)
            verts.append((x, y, z))
    for j in range(rows):
        for i in range(cols):
            a = j * (cols + 1) + i; faces.append((a, a + 1, a + cols + 2, a + cols + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); return finish(me, True)

def face_cap(name, R, s, w_deg=62, h_deg=48, n=16):
    """Sphere-cap patch in front of the head (facing -Y), UV mapped as a planar front projection, for face decals."""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap"); grid = []
    for j in range(n + 1):
        row = []
        for i in range(n + 1):
            lo = math.radians(-w_deg + 2 * w_deg * i / n); la = math.radians(-h_deg + 2 * h_deg * j / n)
            p = Vector((math.sin(lo) * math.cos(la), -math.cos(lo) * math.cos(la), math.sin(la))) * R * 1.012
            row.append((bm.verts.new((p.x * s[0], p.y * s[1], p.z * s[2])), (i / n, j / n)))
        grid.append(row)
    for j in range(n):
        for i in range(n):
            q = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
            f = bm.faces.new([a[0] for a in q])
            for loop, (_, uvc) in zip(f.loops, q): loop[uv].uv = uvc
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    # make sure normals face outward (-Y)
    if me.polygons[len(me.polygons) // 2].normal.y > 0:
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return finish(me, True)

# ------------------------------------------------------------------ faces (original designs, drawn with PIL)
def face_png(path, style):
    S = 512; im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    ink = (34, 24, 22, 255); white = (255, 255, 255, 255)
    def eyes(ey=250, rx=22, ry=26, hl=True, squint=0):
        for ex in (190, 322):
            d.ellipse([ex - rx, ey - ry + squint, ex + rx, ey + ry], fill=ink)
            if hl: d.ellipse([ex - 9, ey - ry + 8 + squint, ex + 3, ey - ry + 20 + squint], fill=white)
    def brows(y, slope, w=16, inner=0):
        d.line([(146, y - slope), (222, y + slope + inner)], fill=ink, width=w)
        d.line([(290, y + slope + inner), (366, y - slope)], fill=ink, width=w)
    if style == "musashi":        # intense: heavy angled brows, narrowed eyes, firm mouth, light stubble
        eyes(258, 21, 20, squint=6); brows(206, -16, 19)
        d.line([(222, 368), (292, 362)], fill=ink, width=11)
        for k in range(40):
            x = 200 + rng.uniform(0, 112); y = 382 + rng.uniform(0, 44)
            d.ellipse([x - 2.5, y - 2.5, x + 2.5, y + 2.5], fill=(60, 44, 40, 110))
    elif style == "young":        # 13-year-old: bigger eyes, determined brows
        eyes(258, 24, 30); brows(198, -12, 15)
        d.line([(232, 362), (282, 360)], fill=ink, width=10)
    elif style == "arima":        # grown samurai: scowl + moustache
        eyes(256, 18, 20, squint=4); brows(204, -18, 20, inner=4)
        d.polygon([(206, 352), (256, 340), (306, 352), (296, 366), (256, 356), (216, 366)], fill=ink)
        d.line([(230, 392), (282, 392)], fill=ink, width=9)
    elif style == "master":       # Yoshioka master: stern, thin long moustache, goatee
        eyes(256, 18, 18, squint=3); brows(206, -10, 17)
        d.line([(216, 356), (180, 392)], fill=ink, width=8); d.line([(296, 356), (332, 392)], fill=ink, width=8)
        d.line([(214, 354), (298, 354)], fill=ink, width=8); d.ellipse([240, 404, 272, 446], fill=ink)
    elif style == "brother":      # brother: angry, open mouth shout
        eyes(254, 19, 22, squint=2); brows(202, -20, 18, inner=6)
        d.chord([214, 340, 298, 410], start=0, end=180, fill=(90, 30, 30, 255))
    elif style == "swordsman":    # generic Yoshioka swordsman: hard stare
        eyes(256, 18, 20, squint=5); brows(206, -14, 16)
        d.line([(228, 366), (284, 366)], fill=ink, width=10)
    elif style == "gasp":         # villager: surprised
        eyes(250, 22, 30); brows(186, 8, 12)
        d.ellipse([236, 344, 276, 396], fill=(90, 30, 30, 255))
    else:                         # villager calm
        eyes(252, 20, 26); brows(198, 4, 12)
        d.arc([216, 330, 296, 380], start=20, end=160, fill=ink, width=9)
    for cx in (150, 362):
        d.ellipse([cx - 30, 318, cx + 30, 350], fill=(220, 110, 100, 46))
    im.save(path)

# ------------------------------------------------------------------ the character builder
PAL = {
    "musashi":  dict(skin="#d9a477", kimono="#2c2b36", kimono2="#3a3846", collar="#b9b2a2", obi="#5e4630", hakama="#3b3530", hair="#17141a", feet="#d8d0c0", sole="#8a6a44", saya="#1b1716", tsuka="#2c2420"),
    "young":    dict(skin="#e2ad80", kimono="#3c4d70", kimono2="#46597f", collar="#cfc6b4", obi="#7a5a3a", hakama="#5a4f45", hair="#17141a", feet="#d8d0c0", sole="#8a6a44", saya="#1b1716", tsuka="#2c2420"),
    "arima":    dict(skin="#d39c70", kimono="#7d2f25", kimono2="#8e3a2d", collar="#e2dccd", obi="#2e2a28", hakama="#5c5f68", hair="#1d1918", feet="#e0dacb", sole="#7a5a3a", saya="#2a1a14", tsuka="#e8e0cf"),
    "master":   dict(skin="#d6a072", kimono="#4b3a2a", kimono2="#5a4734", collar="#efe8d8", obi="#1e1c1c", hakama="#24232a", hair="#211c1a", feet="#efe8da", sole="#6a5038", saya="#3a1612", tsuka="#202020"),
    "brother":  dict(skin="#d2996b", kimono="#2f4a3c", kimono2="#3a5848", collar="#e8e1d1", obi="#5a2a22", hakama="#4a3b2e", hair="#1b1716", feet="#efe8da", sole="#6a5038", saya="#151515", tsuka="#c8bfa8"),
    "sword_a":  dict(skin="#d6a072", kimono="#2a3550", kimono2="#33405f", collar="#ddd6c6", obi="#c9bfa8", hakama="#3d3a40", hair="#1b1716", feet="#e5dfd0", sole="#6a5038", saya="#151515", tsuka="#2a2a2a", band="#f2eee6"),
    "sword_b":  dict(skin="#cf9a6c", kimono="#5d5a55", kimono2="#6b6862", collar="#ddd6c6", obi="#2a2a2a", hakama="#2e2c30", hair="#1b1716", feet="#e5dfd0", sole="#6a5038", saya="#151515", tsuka="#2a2a2a", band="#f2eee6"),
    "sword_c":  dict(skin="#d9a477", kimono="#7a5b2a", kimono2="#8a6a35", collar="#ddd6c6", obi="#2a2a2a", hakama="#38332e", hair="#1b1716", feet="#e5dfd0", sole="#6a5038", saya="#151515", tsuka="#2a2a2a", band="#f2eee6"),
    "vill_a":   dict(skin="#d9a477", kimono="#6d7a5a", kimono2="#7a8866", collar="#d8d0bf", obi="#4a3a2a", hakama="#5a5048", hair="#1d1918", feet="#c8a878", sole="#8a6a44", band="#cfc7b5"),
    "vill_b":   dict(skin="#cf9a6c", kimono="#8a5a3a", kimono2="#996849", collar="#d8d0bf", obi="#3a3a44", hakama="#4e4a46", hair="#1d1918", feet="#c8a878", sole="#8a6a44", band="#5a6a88"),
    "vill_c":   dict(skin="#e2ad80", kimono="#4f5f7a", kimono2="#5c6d8a", collar="#d8d0bf", obi="#b08a5a", hakama="#5a5048", hair="#1d1918", feet="#c8a878", sole="#8a6a44", band="#d8c8a8"),
    "ash_east": dict(skin="#d6a072", kimono="#2e3a5a", kimono2="#36446a", collar="#cfc6b4", obi="#2a2a2a", hakama="#3a3a40", hair="#1b1716", feet="#c8a878", sole="#8a6a44", armour="#2a2d3a", lace="#c9b27a", hat="#26262c"),
    "ash_west": dict(skin="#d39c70", kimono="#6a2a24", kimono2="#7a332c", collar="#cfc6b4", obi="#2a2a2a", hakama="#3a3430", hair="#1b1716", feet="#c8a878", sole="#8a6a44", armour="#7a2620", lace="#d8c48a", hat="#2c2422"),
}

def person(name, pal, face="musashi", hair="wild", swords=True, legs="hakama", hat=None, band=False, armour=False,
           strands=5, scale=1.0, headk=1.0, build=1.0):
    P = PAL[pal]; m = lambda k, r=0.75: M(f"{pal}_{k}", P[k], r)
    cloth = lambda k: M(f"{pal}_cloth_{k}", P[k], 0.85)
    root = empty(name); root.scale = (scale, scale, scale)
    hips = empty("Hips", (0, 0, 0.97), root)
    chest = empty("Chest", (0, 0, 0.10), hips)
    bw = build
    # torso: kimono with soft belly/chest, flattened front-back
    add("Torso", lathe("torso", [(0.0, 0.468), (0.1, 0.462), (0.17 * bw, 0.44), (0.205 * bw, 0.385), (0.195 * bw, 0.27), (0.18 * bw, 0.12),
                                 (0.172 * bw, 0.0), (0.176 * bw, -0.1), (0.0, -0.12)], 22, 1.0, 0.74,
                         yoff=lambda z: -0.012 * math.sin(max(0, min(1, (z + 0.05) / 0.4)) * math.pi)), cloth("kimono"), chest)
    col = m("collar", 0.8)
    for sx in (-1, 1):   # V lapel showing the under-kimono
        add(f"Lapel{sx}", box_mesh("lapel", 0.034, 0.02, 0.27, 0.008), col, chest, (sx * 0.045, -0.142 * bw, 0.31), (0.12, sx * 0.48, 0))
        add(f"Lapel2{sx}", box_mesh("lapel2", 0.05, 0.02, 0.29, 0.008), m("kimono2"), chest, (sx * 0.075, -0.136 * bw, 0.3), (0.12, sx * 0.48, 0))
    add("Obi", lathe("obi", [(0.183 * bw, 0.07), (0.186 * bw, 0.0), (0.183 * bw, -0.07)], 22, 1.0, 0.76), m("obi", 0.8), chest, (0, 0, 0.0))
    if armour:   # ashigaru do (cuirass) + shoulder guards
        add("Do", lathe("do", [(0.12, 0.43), (0.21, 0.36), (0.215, 0.2), (0.2, 0.05), (0.205, -0.03), (0.0, -0.035)], 22, 1.0, 0.8),
            M(f"{pal}_lacquer", P["armour"], 0.35), chest)
        for i, z in enumerate((0.3, 0.2, 0.1)):
            add(f"DoLace{i}", lathe("dl", [(0.218, z + 0.006), (0.218, z - 0.006)], 22, 1.0, 0.81), M(f"{pal}_lace", P["lace"], 0.6), chest)
    # pelvis / lower kimono
    add("Pelvis", lathe("pelvis", [(0.0, 0.06), (0.17 * bw, 0.05), (0.178 * bw, -0.04), (0.15, -0.12), (0.0, -0.15)], 22, 1.0, 0.8),
        cloth("hakama" if legs != "bare" else "kimono"), hips)
    if armour:
        add("Kusazuri", lathe("kz", [(0.19, 0.0), (0.24, -0.16), (0.26, -0.2), (0.0, -0.2)], 22, 1.0, 0.85), M(f"{pal}_lacquer", P["armour"], 0.35), hips)
    # neck + head
    add("Collar", lathe("collar", [(0.0, 0.03), (0.07, 0.03), (0.095, 0.0), (0.105, -0.03), (0.0, -0.04)], 18, 1.0, 0.9), col, chest, (0, 0.0, 0.455))
    neck = empty("Neck", (0, 0, 0.44), chest)
    add("NeckMesh", capsule("neckm", 0.058, 0.062, 0.05, 14), m("skin", 0.6), neck, (0, 0.008, 0.05))
    head = empty("Head", (0, 0, 0.045), neck)
    R = 0.165 * headk; hs = (1.0, 0.96, 1.04); hc = (0, -0.005, R * 0.92)
    add("HeadMesh", sphere("head", R, 28, 16, hs), m("skin", 0.55), head, hc)
    add("Nose", sphere("nose", 0.024 * headk, 10, 6, (0.9, 0.8, 1.15)), m("skin", 0.55), head, (0, hc[1] - R * 0.98, hc[2] - R * 0.12))
    for sx in (-1, 1):
        add(f"Ear{sx}", sphere("ear", 0.032 * headk, 10, 6, (0.5, 0.9, 1.25)), m("skin", 0.55), head, (sx * R * 0.98, hc[1] + 0.01, hc[2] - 0.01))
    fp = os.path.join(OUT, f"face_{face}.png")
    if not os.path.exists(fp): face_png(fp, face)
    add("FaceDecal", face_cap("face", R, hs), decal_material(f"{name}_Face", fp), head, hc)
    hm = M(f"{pal}_hair", P["hair"], 0.55)
    if hair in ("wild", "wild_short"):
        k = 1.0 if hair == "wild" else 0.7
        parts = [(with_mat(sphere("cap", R * 1.07, 20, 12, (1.04, 1.0, 0.98)), hm), T(0, 0.032, R * 0.08))]
        rr = random.Random(hash(name) & 0xffff)
        for i in range(46):   # wild untied locks over the top, sides and back, swept backwards
            th = rr.uniform(-3.0, 3.0); ph = rr.uniform(-0.1, 1.45)
            d = Vector((math.sin(th) * math.cos(ph), math.cos(th) * math.cos(ph), math.sin(ph))).normalized()
            if d.y < -0.2 and d.z < 0.62: continue    # keep the face clear
            if abs(d.x) > 0.75 and d.z < 0.1: continue   # nothing sticking out over the ears
            L = rr.uniform(0.07, 0.13) * k * (1.3 if d.y > 0.4 else 1.0); rb = rr.uniform(0.035, 0.055)
            out = (d + Vector((0, 0.9, -0.25 if d.z < 0.5 else 0.35))).normalized()
            q = Vector((0, 0, -1)).rotation_difference(out)
            parts.append((with_mat(lathe("sp", [(0, 0.015), (rb, 0.0), (rb * 0.8, -L * 0.35), (rb * 0.35, -L * 0.8), (0, -L)], 7), hm),
                          Matrix.Translation(d * R * 0.97) @ q.to_matrix().to_4x4()))
        add("Hair", merge_meshes("hair", parts), None, head, hc)
        for i in range(strands if hair == "wild" else 3):   # loose locks: two-link pendulum chains
            a = -0.85 + 1.7 * i / max(1, (strands if hair == "wild" else 3) - 1)
            base = Vector((math.sin(a) * R * 0.8, math.cos(a) * R * 0.85 + 0.03, R * 0.05)) + Vector(hc)
            s1 = empty(f"HairStrand{i}a", tuple(base), head)
            add(f"Lock{i}a", lathe("lk", [(0, 0.02), (0.045, 0.0), (0.035, -0.08), (0.0, -0.13 * k)], 8), hm, s1)
            s2 = empty(f"HairStrand{i}b", (0, 0, -0.1 * k), s1)
            add(f"Lock{i}b", lathe("lk2", [(0, 0.015), (0.033, 0.0), (0.022, -0.07), (0.0, -0.12 * k)], 8), hm, s2)
    elif hair == "topknot":
        parts = [(with_mat(sphere("cap", R * 1.05, 20, 12, (1.03, 1.0, 0.75)), hm), T(0, 0.04, -R * 0.12))]
        add("Hair", merge_meshes("hair", parts), None, head, hc)
        add("Pate", sphere("pate", R * 1.01, 20, 10, (0.8, 0.85, 0.8)), M(f"{pal}_pate", "#b7c0c6", 0.6), head, (hc[0], hc[1] - 0.005, hc[2] + 0.025))
        add("Topknot", capsule("tk", 0.024, 0.022, 0.1, 10), hm, head, (0, hc[1] + 0.07, hc[2] + R * 0.98), (math.radians(80), 0, 0))
    elif hair == "cloth":
        add("Hair", sphere("cap", R * 1.04, 20, 12, (1.03, 1.0, 0.9)), hm, head, (hc[0], hc[1] + 0.035, hc[2] + 0.0))
        add("Tenugui", lathe("tn", [(R * 1.07, 0.03), (R * 1.08, 0.0), (R * 1.07, -0.03)], 22), M(f"{pal}_band", P["band"], 0.85), head, (0, hc[1] + 0.01, hc[2] + R * 0.45), (-0.25, 0, 0))
    if band:
        add("Hachimaki", lathe("hb", [(R * 1.075, 0.022), (R * 1.085, 0.0), (R * 1.075, -0.022)], 22), M(f"{pal}_band", P["band"], 0.85), head, (0, hc[1] + 0.005, hc[2] + R * 0.38), (-0.18, 0, 0))
        add("BandTail", sheet("bt", 0.04, 0.03, 0.18, rows=3, cols=2), M(f"{pal}_cloth_band", P["band"], 0.85), head, (0, hc[1] + R * 1.05, hc[2] + R * 0.3), (0.5, 0, 0))
    if hat == "jingasa":
        add("Jingasa", lathe("jg", [(0, 0.14), (0.06, 0.12), (0.33, 0.0), (0.33, -0.015), (0.0, 0.1)], 24), M(f"{pal}_hatl", P["hat"], 0.35), head, (0, hc[1], hc[2] + R * 0.75))
    # arms
    for side, sx in (("L", 1), ("R", -1)):
        sh = empty(f"Shoulder{side}", (sx * 0.205 * bw, 0.0, 0.37), chest)
        add(f"UpperSleeve{side}", lathe("us", capsule_prof(0.074, 0.084, 0.27, 5), 16), cloth("kimono"), sh)
        el = empty(f"Elbow{side}", (0, 0, -0.27), sh)
        add(f"ForeSleeve{side}", lathe("fs", [(0.0, 0.07), (0.07, 0.05), (0.086, 0.0), (0.1, -0.12), (0.112, -0.19), (0.104, -0.205), (0.0, -0.2)], 16), cloth("kimono"), el)
        add(f"Forearm{side}", capsule("fa", 0.042, 0.036, 0.24, 12), m("skin", 0.6), el)
        sl = empty(f"Sleeve{side}", (sx * 0.0, 0.0, -0.02), el)
        add(f"SleeveBag{side}", lathe("sb", [(0.0, 0.0), (0.09, -0.03), (0.11, -0.12), (0.1, -0.2), (0.06, -0.25), (0.0, -0.26)], 14, 0.45, 1.0,
                                     yoff=lambda z: 0.04 * (-z / 0.26)), cloth("kimono2"), sl)
        wr = empty(f"Wrist{side}", (0, 0, -0.245), el)
        add(f"Palm{side}", sphere("palm", 0.05, 14, 10, (0.62, 0.95, 1.25)), m("skin", 0.6), wr, (0, -0.005, -0.06))
        add(f"Thumb{side}", capsule("th", 0.02, 0.017, 0.04, 8), m("skin", 0.6), wr, (-sx * 0.006, -0.036, -0.03), (-0.6, 0, -sx * 0.25))
        empty(f"Grip{side}", (0, -0.005, -0.07), wr)
    # legs
    for side, sx in (("L", 1), ("R", -1)):
        hp = empty(f"Hip{side}", (sx * 0.092, 0.0, -0.05), hips)
        kn = empty(f"Knee{side}", (0, 0, -0.42), hp)
        an = empty(f"Ankle{side}", (0, 0, -0.41), kn)
        if legs == "hakama":
            add(f"HakamaThigh{side}", lathe("ht", [(0.0, 0.08), (0.12, 0.06), (0.135, -0.1), (0.16, -0.42), (0.0, -0.46)], 16), cloth("hakama"), hp)
            add(f"HakamaShin{side}", lathe("hs", [(0.0, 0.06), (0.155, 0.03), (0.18, -0.2), (0.205, -0.38), (0.19, -0.395), (0.0, -0.36)], 16), cloth("hakama"), kn)
            add(f"Shin{side}", capsule("sn", 0.045, 0.04, 0.4, 10), m("feet", 0.8), kn)
        else:   # bare legs / short pants with leg wraps
            add(f"Thigh{side}", capsule("tg", 0.078, 0.06, 0.42, 14), cloth("hakama") if legs == "pants" else m("skin", 0.6), hp)
            add(f"ShinM{side}", capsule("sn", 0.058, 0.045, 0.41, 12), m("skin", 0.6), kn)
            if legs == "pants":
                add(f"Wrap{side}", lathe("wr", [(0.064, -0.12), (0.06, -0.3), (0.05, -0.38)], 12), m("feet", 0.85), kn)
        add(f"Foot{side}", sphere("foot", 0.06, 14, 8, (0.85, 1.85, 0.7)), m("feet", 0.8), an, (0, -0.06, -0.045))
        add(f"Sole{side}", box_mesh("sole", 0.11, 0.25, 0.022, 0.009), m("sole", 0.9), an, (0, -0.06, -0.085))
    if legs == "hakama":
        for nm, y, L, w0, w1 in (("HakamaF", -0.12, 0.84, 0.3, 0.46), ("HakamaB", 0.125, 0.86, 0.32, 0.5)):
            pv = empty(nm, (0, y, -0.02), hips)
            add(nm + "Panel", sheet(nm.lower(), w0, w1, L, curve=0.03 if y < 0 else -0.03, pleats=1, cols=10, rows=6), cloth("hakama"), pv)
    elif legs == "bare":   # short kimono skirt panels
        for nm, y in (("HakamaF", -0.12), ("HakamaB", 0.125)):
            pv = empty(nm, (0, y, 0.0), hips)
            add(nm + "Panel", sheet(nm.lower(), 0.32, 0.4, 0.34, curve=0.03 if y < 0 else -0.03), cloth("kimono"), pv)
    if swords:   # daisho through the obi at the left hip
        sk, tk = M(f"{pal}_saya", P["saya"], 0.3), M(f"{pal}_tsuka", P["tsuka"], 0.8); gold = M("tsuba_metal", "#3a3530", 0.4, 0.8)
        for nm, L, hl, z, ang, y in (("K", 0.74, 0.25, 0.1, 0.42, -0.03), ("W", 0.48, 0.17, 0.13, 0.36, -0.07)):
            piv = empty(f"Daisho{nm}", (0.19, y, z), hips); piv.rotation_euler = (math.radians(90) + ang, 0, -0.18)
            add(f"Saya{nm}", capsule("sy", 0.018, 0.016, L, 10, 1.0, 0.7), sk, piv, (0, 0, 0))
            hilt = empty(f"Hilt{nm}", (0, 0, 0.0), piv)
            add(f"Tsuba{nm}", lathe("tb", [(0.04, 0.006), (0.04, -0.006)], 16), gold, hilt, (0, 0, 0.02))
            add(f"Tsuka{nm}", capsule("ts", 0.017, 0.016, hl, 10, 1.0, 0.8), tk, hilt, (0, 0, 0.03 + hl), (0, 0, 0))
    return root

# ------------------------------------------------------------------ props (each exported alone; handle/grip at origin, blade along +Z)
def katana(name="Katana", L=0.72, wood=False):
    root = empty(name)
    steel = M("blade_steel", "#dfe6ee", 0.18, 1.0) if not wood else M("bokken_wood", "#8a5c34", 0.55)
    pts = []
    for i in range(9):   # curved blade (sori) built as a chain of tapered segments
        v = i / 8; pts.append(Vector((0, 0.035 * v * v, 0.03 + L * v)))
    parts = []
    for i in range(8):
        a, b = pts[i], pts[i + 1]; d = (b - a); w = 0.03 * (1 - 0.35 * i / 8) if not wood else 0.034
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        parts.append((with_mat(box_mesh("seg", 0.009 if not wood else 0.026, w, d.length * 1.02, 0.003 if not wood else 0.008), steel),
                      Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4()))
    tip = pts[-1]; parts.append((with_mat(sphere("tip", 0.016, 8, 6, (0.5 if not wood else 1.4, 1.0, 1.4)), steel), Matrix.Translation(tip)))
    add("Blade", merge_meshes("blade", parts), None, root)
    if not wood:
        add("Tsuba", lathe("tb", [(0.042, 0.006), (0.042, -0.006)], 18), M("tsuba_metal", "#3a3530", 0.4, 0.8), root, (0, 0, 0.022))
        add("Tsuka", capsule("ts", 0.017, 0.016, 0.23, 10, 1.0, 0.8), M("tsuka_wrap", "#2a2420", 0.8), root, (0, 0, 0.012))
    else:
        add("Tsuka", capsule("ts", 0.019, 0.019, 0.24, 10, 1.0, 0.8), steel, root, (0, 0, 0.03))
    return root

def staff(L=1.75):
    root = empty("Staff"); add("Pole", capsule("pole", 0.022, 0.022, L, 10), M("staff_wood", "#9a7048", 0.6), root, (0, 0, L / 2)); return root

def spear(L=2.6):
    root = empty("Spear"); add("Shaft", capsule("sh", 0.018, 0.018, L, 8), M("spear_wood", "#4a3424", 0.6), root, (0, 0, L * 0.4))
    add("Head", lathe("hd", [(0, 0.24), (0.025, 0.06), (0.012, 0.0)], 6, 1.0, 0.4), M("blade_steel", "#dfe6ee", 0.2, 1.0), root, (0, 0, L * 0.4))
    return root

# ------------------------------------------------------------------ crowd statues: posed, merged single meshes for instancing
def bake_statue(root, name, pose, props=()):
    for jn, rot in pose.items():
        o = bpy.data.objects.get(jn)
        if o: o.rotation_euler = rot
    bpy.context.view_layer.update()
    for prop, grip, rot in props:
        g = bpy.data.objects[grip]; prop.parent = g; prop.location = (0, 0, 0); prop.rotation_euler = rot
    bpy.context.view_layer.update()
    parts = [(o.data, o.matrix_world.copy()) for o in bpy.data.objects if o.type == 'MESH' and "Face" not in (o.data.materials[0].name if o.data.materials else "")]
    face = [(o.data, o.matrix_world.copy()) for o in bpy.data.objects if o.type == 'MESH' and o.data.materials and "Face" in o.data.materials[0].name]
    me = merge_meshes(name, parts); fme = merge_meshes(name + "_face", face)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    r = empty(name); obj(name + "Body", me, None, (0, 0, 0), r); obj(name + "FaceM", fme, None, (0, 0, 0), r)

def build_chars():
    jobs = [
        ("musashi", dict(pal="musashi", face="musashi", hair="wild", swords=True, strands=6)),
        ("musashi_young", dict(pal="young", face="young", hair="wild_short", swords=False, scale=0.8, headk=1.12, build=0.92)),
        ("arima", dict(pal="arima", face="arima", hair="topknot", swords=True, build=1.12, scale=1.06)),
        ("yoshioka_master", dict(pal="master", face="master", hair="topknot", swords=True, build=1.05, scale=1.03)),
        ("yoshioka_brother", dict(pal="brother", face="brother", hair="topknot", swords=True, build=1.08, scale=1.04)),
        ("swordsman_a", dict(pal="sword_a", face="swordsman", hair="topknot", swords=True, band=True)),
        ("swordsman_b", dict(pal="sword_b", face="swordsman", hair="topknot", swords=True, band=True, build=1.06)),
        ("villager_a", dict(pal="vill_a", face="gasp", hair="cloth", swords=False, legs="bare")),
        ("villager_b", dict(pal="vill_b", face="gasp", hair="topknot", swords=False, legs="pants", build=1.05)),
        ("villager_c", dict(pal="vill_c", face="calm", hair="cloth", swords=False, legs="bare", scale=0.92)),
    ]
    for n, kw in jobs:
        clear(); person(n, **kw); export(f"{OUT}/{n}.glb")
    # instancing statues -----------------------------------------------------------------
    run = {"HipL": (0.7, 0, 0), "KneeL": (-0.9, 0, 0), "HipR": (-0.5, 0, 0), "KneeR": (-0.3, 0, 0), "Chest": (0.25, 0, 0),
           "ShoulderL": (0.5, 0, 0.15), "ElbowL": (1.2, 0, 0), "ShoulderR": (-0.9, 0, -0.2), "ElbowR": (1.4, 0, 0), "Hips": (0.15, 0, 0)}
    for side in ("east", "west"):
        clear(); person("ash", pal=f"ash_{side}", face="swordsman", hair="topknot", swords=False, legs="pants", hat="jingasa", armour=True, strands=0)
        sp = spear(2.4); bake_statue(None, f"ashigaru_{side}", run, [(sp, "GripR", (math.radians(-60), 0, 0))]); export(f"{OUT}/statue_ashigaru_{side}.glb")
    guard = {"ShoulderL": (-1.0, 0, -0.35), "ElbowL": (-0.9, 0, 0), "ShoulderR": (-1.1, 0, 0.35), "ElbowR": (-0.75, 0, 0),
             "HipL": (-0.35, 0, 0.12), "KneeL": (0.45, 0, 0), "HipR": (0.3, 0, -0.1), "KneeR": (0.25, 0, 0), "Hips": (0, 0, 0)}
    for v in ("a", "b"):
        clear(); person("sw", pal=f"sword_{v}", face="swordsman", hair="topknot", swords=True, band=True, strands=0)
        k = katana(); bake_statue(None, f"swordsman_{v}", guard, [(k, "GripR", (math.radians(-100), 0, 0))]); export(f"{OUT}/statue_swordsman_{v}.glb")
    for v in ("a", "b", "c"):
        clear(); person("vl", pal=f"vill_{v}", face="gasp", hair="cloth" if v != "b" else "topknot", swords=False, legs="bare" if v != "b" else "pants")
        bake_statue(None, f"villager_{v}", {"ShoulderL": (-0.2, 0, 0.2), "ElbowL": (-1.6, 0, 0), "ShoulderR": (-0.15, 0, -0.2), "ElbowR": (-1.5, 0, 0),
                                            "Neck": (-0.1, 0, 0)}); export(f"{OUT}/statue_villager_{v}.glb")

def build_props():
    clear(); katana(); export(f"{OUT}/katana.glb")
    clear(); katana("Wakizashi", L=0.46); export(f"{OUT}/wakizashi.glb")
    clear(); katana("Bokken", L=0.78, wood=True); export(f"{OUT}/bokken.glb")
    clear(); staff(); export(f"{OUT}/staff.glb")
    clear(); spear(); export(f"{OUT}/spear.glb")

# ------------------------------------------------------------------ set building blocks
def terrain(name, size, n, hfun, colfun, material):
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=n, y_segments=n, size=size / 2)
    for v in bm.verts: v.co.z = hfun(v.co.x, v.co.y)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); finish(me)
    ca = me.color_attributes.new("Color", 'BYTE_COLOR', 'POINT')
    for i, v in enumerate(me.vertices): ca.data[i].color = (*colfun(v.co.x, v.co.y, v.co.z), 1.0)
    return obj(name, me, material)

def hexc(h):
    c = lin(h); return c[:3]

def mixc(a, b, t):
    return [a[i] + (b[i] - a[i]) * t for i in range(3)]

def nz(x, y, s, o=0.0):
    return noise.noise(Vector((x * s, y * s, o)))

def roof_mesh(name, w, d, h, over=0.6, flare=0.18):
    """Hip roof with eaves overhang and a slight upward flare at the corners (Japanese style)."""
    W, D = w / 2 + over, d / 2 + over; rw = max(0.1, w / 2 - d / 2 * 0.55)
    v = [(-W, -D, 0), (W, -D, 0), (W, D, 0), (-W, D, 0), (-rw, 0, h), (rw, 0, h),
         (-W - flare, -D - flare, flare * 0.6), (W + flare, -D - flare, flare * 0.6), (W + flare, D + flare, flare * 0.6), (-W - flare, D + flare, flare * 0.6)]
    f = [(6, 7, 5, 4), (7, 8, 5), (8, 9, 4, 5), (9, 6, 4), (0, 3, 2, 1), (0, 1, 7, 6), (1, 2, 8, 7), (2, 3, 9, 8), (3, 0, 6, 9)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update(); return finish(me, False)

def house(name, loc, rz, w, d, wh, roof="thatch", parent=None):
    r = empty(name, loc, parent); r.rotation_euler = (0, 0, rz)
    plaster = M("plaster", "#e9e2d2", 0.9); timber = M("timber", "#4a3626", 0.8); stone = M("stone_base", "#7d7870", 0.95)
    add("Base", box_mesh("hb", w + 0.2, d + 0.2, 0.35, 0.05), stone, r, (0, 0, 0.17))
    add("Walls", box_mesh("hw", w, d, wh, 0.03), plaster, r, (0, 0, 0.35 + wh / 2))
    for i in range(int(w / 1.2) + 1):
        x = -w / 2 + i * w / int(w / 1.2)
        for y in (-d / 2 - 0.02, d / 2 + 0.02):
            add("Post", box_mesh("hp", 0.14, 0.06, wh, 0.01), timber, r, (x, y, 0.35 + wh / 2))
    for y in (-d / 2 - 0.03, d / 2 + 0.03):
        add("Beam", box_mesh("hbm", w + 0.1, 0.07, 0.14, 0.01), timber, r, (0, y, 0.35 + wh * 0.62))
    add("Door", box_mesh("hd", 1.0, 0.05, wh * 0.78, 0.01), M("shoji", "#d8ccb0", 0.9), r, (w * 0.18, -d / 2 - 0.04, 0.35 + wh * 0.39))
    if roof == "thatch":
        add("Roof", roof_mesh("rf", w, d, wh * 0.95 + 0.6, 0.7, 0.05), M("thatch", "#7f6744", 0.95), r, (0, 0, 0.35 + wh))
        add("Ridge", box_mesh("rg", max(0.3, w - d * 0.55) + 0.5, 0.45, 0.28, 0.08), M("thatch_dark", "#5e4b33", 0.95), r, (0, 0, 0.35 + wh + wh * 0.95 + 0.6))
    else:
        add("Roof", roof_mesh("rf", w, d, wh * 0.75 + 0.4, 0.75, 0.32), M("roof_tile", "#3f4650", 0.55), r, (0, 0, 0.35 + wh))
        add("Ridge", box_mesh("rg", max(0.3, w - d * 0.55) + 0.6, 0.3, 0.3, 0.05), M("roof_tile_dark", "#2c3138", 0.5), r, (0, 0, 0.35 + wh + wh * 0.75 + 0.45))
    return r

def tree_cherry(name, loc, s=1.0, parent=None):
    r = empty(name, loc, parent); r.scale = (s, s, s); bark = M("bark_cherry", "#4b3328", 0.9); pink = M("blossom", "#f3b9c9", 0.8)
    parts = []; rr = random.Random(hash(name) & 0xfff)
    add("Trunk", lathe("tr", [(0.0, 2.6), (0.13, 2.5), (0.17, 1.2), (0.24, 0.1), (0.32, 0.0), (0, -0.05)], 10, yoff=lambda z: 0.25 * math.sin(z * 1.3)), bark, r)
    for i in range(5):
        a = i * 1.3 + rr.uniform(-0.3, 0.3)
        parts.append((with_mat(capsule("br", 0.08, 0.04, 1.6, 8), bark), Matrix.Translation((0, 0.25 * math.sin(2.4 * 1.3), 2.3)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(-1.0, 4, 'X')))
    add("Branches", merge_meshes("brs", parts), None, r)
    blobs = []
    for i in range(16):
        a = rr.uniform(0, 6.28); d = rr.uniform(0.2, 1.8)
        blobs.append((with_mat(ico_mesh("bl", rr.uniform(0.7, 1.15), 2, squash=(1.2, 1.2, 0.8)), pink), T(math.cos(a) * d, math.sin(a) * d + 0.3, 3.0 + rr.uniform(-0.3, 0.9))))
    add("Blossoms", merge_meshes("bls", blobs), None, r)
    return r

def tree_pine(name, loc, s=1.0, parent=None, gnarled=False):
    r = empty(name, loc, parent); r.scale = (s, s, s); bark = M("bark_pine", "#4a3a30", 0.95); ndl = M("pine_needles", "#2f4a33", 0.9)
    rr = random.Random(hash(name) & 0xfff); parts = []; pads = []
    H = 6.5 if not gnarled else 7.5
    pts = [Vector((0, 0, 0))]
    for i in range(1, 9):   # leaning, twisting trunk
        p = pts[-1] + Vector((0.35 * math.sin(i * 0.9) * (1.6 if gnarled else 0.6), 0.25 * math.cos(i * 0.7), H / 8)); pts.append(p)
    for i in range(8):
        a, b = pts[i], pts[i + 1]; d = b - a; rad = (0.5 if gnarled else 0.28) * (1 - i / 10)
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        parts.append((with_mat(capsule("tk", rad, rad * 0.9, d.length, 10), bark), Matrix.Translation(b) @ q.to_matrix().to_4x4()))
    nb = 7 if gnarled else 4
    for i in range(nb):
        base = pts[3 + i % 5]; a = i * 2.4 + rr.uniform(-0.4, 0.4); L = rr.uniform(1.6, 3.2) * (1.4 if gnarled else 0.8)
        d = Vector((math.cos(a), math.sin(a), rr.uniform(0.05, 0.4))).normalized(); q = Vector((0, 0, 1)).rotation_difference(d)
        parts.append((with_mat(capsule("bb", 0.12 if gnarled else 0.07, 0.05, L, 8), bark), Matrix.Translation(base + d * L) @ q.to_matrix().to_4x4()))
        tip = base + d * L
        for k in range(2):
            pads.append((with_mat(ico_mesh("pd", rr.uniform(0.9, 1.4) * (1.3 if gnarled else 0.9), 2, squash=(1.5, 1.4, 0.45)), ndl), T(*(tip + Vector((rr.uniform(-0.5, 0.5), rr.uniform(-0.5, 0.5), 0.2 + k * 0.35))))))
    for k in range(3):
        pads.append((with_mat(ico_mesh("pd", 1.3 * (1.4 if gnarled else 1.0), 2, squash=(1.5, 1.4, 0.5)), ndl), T(*(pts[-1] + Vector((rr.uniform(-0.6, 0.6), rr.uniform(-0.6, 0.6), k * 0.4))))))
    add("Trunk", merge_meshes("pt", parts), None, r); add("Needles", merge_meshes("pn", pads), None, r)
    return r

def tree_cedar(name, loc, s=1.0, parent=None):
    r = empty(name, loc, parent); r.scale = (s, s, s)
    add("Trunk", lathe("ct", [(0, 9), (0.16, 8.5), (0.3, 0.0), (0, -0.1)], 8), M("bark_cedar", "#5a3e2e", 0.95), r)
    tiers = [(with_mat(lathe("cn", [(0, 0), (1.6 - k * 0.22, -2.4), (0, -2.0)][::1], 10), M("cedar_green", "#2c4232", 0.9)), T(0, 0, 10.5 - k * 1.3)) for k in range(6)]
    add("Foliage", merge_meshes("cf", tiers), None, r)
    return r

def rock(name, loc, s, parent=None, col="#7c776f"):
    me = ico_mesh(name, 1.0, 2, squash=(1.3, 1.0, 0.7)); rr = random.Random(hash(name) & 0xfff)
    for v in me.vertices: v.co *= 1 + 0.25 * noise.noise(v.co * 1.7 + Vector((rr.random() * 9, 0, 0)))
    return add(name, me, M("rock", col, 0.95), parent, loc, (0, 0, rr.uniform(0, 6)), (s, s, s))

def mountains(name, R, n, h, col, seed, parent=None):
    """Ring of distant mountain ridges (single mesh)."""
    verts, faces = [], []; rr = random.Random(seed); seg = n
    for i in range(seg + 1):
        a = 2 * math.pi * i / seg
        hh = h * (0.45 + 0.55 * abs(nz(math.cos(a) * 3, math.sin(a) * 3, 1.0, seed)) * 2 + 0.25 * nz(math.cos(a) * 9, math.sin(a) * 9, 1.0, seed + 3))
        verts += [(math.cos(a) * R, math.sin(a) * R, -5), (math.cos(a) * R * 0.97, math.sin(a) * R * 0.97, max(4, hh))]
    for i in range(seg): faces.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); finish(me, True)
    return obj(name, me, M(name + "_mat", col, 1.0), parent=parent)

def fence(name, a, b, n, parent=None):
    wood = M("fence_wood", "#6a5038", 0.9); a, b = Vector(a), Vector(b); parts = []
    for i in range(n + 1):
        p = a.lerp(b, i / n); parts.append((with_mat(cyl_mesh("fp", 0.05, 0.05, 1.1, 6), wood), T(p.x, p.y, 0)))
    d = b - a; ang = math.atan2(d.y, d.x)
    for z in (0.45, 0.9):
        parts.append((with_mat(box_mesh("fr", d.length, 0.05, 0.06, 0.01), wood), T((a.x + b.x) / 2, (a.y + b.y) / 2, z, rz=ang)))
    return obj(name, merge_meshes(name, parts), None, parent=parent)

# ------------------------------------------------------------------ the sets
def set_village():
    """Village square (Harima, 1597) + the opening wide 'Japan 1584' vista with a hilltop castle."""
    def h(x, y):
        r = math.hypot(x, y); t = min(1, max(0, (r - 22) / 40)); t = t * t * (3 - 2 * t)
        return (nz(x, y, 0.025, 1) * 8 + 5 + max(0, r - 50) * 0.12) * t + nz(x, y, 0.3, 4) * 0.05
    def c(x, y, z):
        dirt, grass, dark = hexc("#a88b66"), hexc("#7a9a48"), hexc("#55703a")
        sq = min(1, max(0, (math.hypot(x, y * 1.2) - 9) / 6))
        g = mixc(grass, dark, 0.5 + 0.5 * nz(x, y, 0.15, 2))
        return mixc(dirt, g, sq) if z < 2 else mixc(g, dark, min(1, z / 12))
    terrain("Ground", 360, 150, h, c, M("ground_vc", "#ffffff", 0.95))
    k = 0
    for (x, y, rz, w, d) in [(-11, 6, 0.3, 6, 4.5), (-12, -5, -0.2, 5.5, 4), (11, 7, -0.35, 6.5, 4.5), (12.5, -4, 0.15, 5, 4), (0, 15, 0, 7, 5),
                              (-6, 17, 0.4, 5, 4), (7, 16, -0.3, 5, 4), (-20, 2, 1.2, 6, 4.5), (20, 3, -1.3, 6, 4.5)]:
        house(f"House{k}", (x, y, h(x, y)), rz + math.atan2(-x, -y) * 0 , w, d, 2.3, "thatch"); k += 1
    for i, (x, y, s) in enumerate([(-7, 9, 1.0), (8, 10, 1.1), (-15, -12, 1.2), (15, -11, 0.9), (2, 24, 1.3)]): tree_cherry(f"Cherry{i}", (x, y, h(x, y)), s)
    for i in range(26):
        a = rng.uniform(0, 6.28); d = rng.uniform(30, 70); x, y = math.cos(a) * d, math.sin(a) * d
        tree_pine(f"Pine{i}", (x, y, h(x, y) - 0.3), rng.uniform(1.0, 1.6))
    fence("Fence0", (-9, -9), (-3, -12), 6); fence("Fence1", (3, -12), (9, -9), 6)
    # well + barrels
    add("Well", lathe("wl", [(0.0, 0.8), (0.7, 0.8), (0.7, 0.0), (0, 0)], 16), M("stone_base", "#7d7870", 0.95), None, (-6, 1.5, 0))
    # castle on the hill (for the opening vista)
    cr = empty("Castle", (-55, 95, h(-55, 95)))
    add("CBase", lathe("cb", [(0, 6), (7.5, 6), (10.5, 0), (0, 0)], 4), M("castle_stone", "#6f6a62", 0.95), cr, (0, 0, -1), (0, 0, math.pi / 4))
    for j, (w, hh) in enumerate([(9, 3.2), (7, 2.8), (5, 2.6), (3.4, 2.4)]):
        z = 5 + sum(x[1] + 1.0 for x in [(9, 3.2), (7, 2.8), (5, 2.6), (3.4, 2.4)][:j])
        add(f"CWall{j}", box_mesh("cw", w, w * 0.8, hh, 0.05), M("plaster", "#e9e2d2", 0.9), cr, (0, 0, z + hh / 2))
        add(f"CRoof{j}", roof_mesh("cr", w, w * 0.8, 1.3, 1.1, 0.5), M("roof_tile", "#3f4650", 0.55), cr, (0, 0, z + hh))
    mountains("Mountains", 230, 90, 55, "#5f7186", 11); mountains("MountainsFar", 320, 70, 95, "#8597ad", 23)

def set_road():
    """Mountain road (travel montage), rain ridge and a cedar forest clearing with a campfire."""
    def h(x, y):
        path = math.exp(-((x - 3 * math.sin(y * 0.06)) ** 2) / 18)
        base = nz(x, y, 0.02, 7) * 14 + x * 0.25 + nz(x, y, 0.08, 9) * 2.0
        return base * (1 - 0.65 * path) + nz(x, y, 0.5, 3) * 0.06
    def c(x, y, z):
        path = math.exp(-((x - 3 * math.sin(y * 0.06)) ** 2) / 4)
        g = mixc(hexc("#5f7f3a"), hexc("#3f5a2c"), 0.5 + 0.5 * nz(x, y, 0.1, 5))
        return mixc(g, hexc("#9a8462"), min(1, path * 1.3))
    terrain("Ground", 300, 150, h, c, M("ground_vc", "#ffffff", 0.95))
    for i in range(70):
        y = rng.uniform(-120, 120); side = rng.choice((-1, 1)); x = 3 * math.sin(y * 0.06) + side * rng.uniform(5, 40)
        (tree_cedar if rng.random() < 0.55 else tree_pine)(f"T{i}", (x, y, h(x, y) - 0.2), rng.uniform(0.8, 1.4))
    for i in range(30):
        y = rng.uniform(-100, 100); x = 3 * math.sin(y * 0.06) + rng.choice((-1, 1)) * rng.uniform(3.5, 25)
        rock(f"Rock{i}", (x, y, h(x, y)), rng.uniform(0.4, 2.2))
    # forest clearing (campfire scene) off to the side at (60, 0)
    fr = empty("Clearing", (60, 0, 0))
    add("ClearGround", sheet("cg", 60, 60, 60, rows=2, cols=2), M("forest_floor", "#3e4a2a", 1.0), fr, (0, 30, 0.0), (math.radians(-90), 0, 0))
    for i in range(36):
        a = rng.uniform(0, 6.28); d = rng.uniform(4.5, 26)
        tree_cedar(f"FC{i}", (math.cos(a) * d, math.sin(a) * d, 0), rng.uniform(0.9, 1.5), fr)
    stones = [(with_mat(ico_mesh("fs", 0.13, 1, squash=(1.2, 1, 0.7)), M("rock", "#7c776f", 0.95)), T(math.cos(a) * 0.45, math.sin(a) * 0.45, 0.05)) for a in [i * 0.7 for i in range(9)]]
    obj("FireStones", merge_meshes("fst", stones), None, (0, 0, 0), fr)
    logs = [(with_mat(cyl_mesh("lg", 0.05, 0.04, 0.6, 6), M("logs", "#5a3e2a", 0.9)), T(0, 0, 0.05, rz=a, rx=1.2)) for a in (0, 2.1, 4.2)]
    obj("FireLogs", merge_meshes("flg", logs), None, (0, 0, 0), fr)
    mountains("Mountains", 200, 80, 60, "#596a7c", 31); mountains("MountainsFar", 280, 70, 90, "#7f90a6", 37)

def set_field():
    """Sekigahara plain: wide valley, hills, a few groves; armies/banners are instanced in three.js."""
    def h(x, y):
        r = math.hypot(x * 0.7, y); t = min(1, max(0, (r - 60) / 80))
        return nz(x, y, 0.012, 41) * 6 * t + t * 18 + nz(x, y, 0.05, 43) * 0.8
    def c(x, y, z):
        g = mixc(hexc("#8a9a50"), hexc("#6a7c3c"), 0.5 + 0.5 * nz(x, y, 0.04, 44))
        mud = mixc(g, hexc("#8a7556"), max(0, nz(x, y, 0.08, 45)) * 1.4)
        return mud if z < 3 else mixc(g, hexc("#4a5e30"), min(1, z / 25))
    terrain("Ground", 520, 160, h, c, M("ground_vc", "#ffffff", 0.95))
    for i in range(40):
        a = rng.uniform(0, 6.28); d = rng.uniform(90, 170); x, y = math.cos(a) * d / 0.7, math.sin(a) * d
        tree_pine(f"P{i}", (x, y, h(x, y) - 0.3), rng.uniform(1.4, 2.2))
    mountains("Mountains", 260, 90, 50, "#61707e", 51); mountains("MountainsFar", 360, 70, 85, "#8794a6", 53)

def set_kyoto():
    """Yoshioka school courtyard: plastered walls with tile caps, dojo hall, gate, gravel, stone lanterns, cherry."""
    add("Gravel", sheet("gv", 80, 80, 80, rows=2, cols=2), M("gravel", "#b8b0a0", 0.95), None, (0, 40, 0.0), (math.radians(-90), 0, 0))
    plaster = M("plaster", "#e9e2d2", 0.9); tile = M("roof_tile", "#3f4650", 0.55); timber = M("timber", "#4a3626", 0.8)
    for nm, (x, y, L, rz) in {"WallL": (-11, 2, 26, math.pi / 2), "WallR": (11, 2, 26, math.pi / 2), "WallB": (0, 15, 22, 0)}.items():
        w = empty(nm, (x, y, 0)); w.rotation_euler = (0, 0, rz)
        add("W", box_mesh("w", L, 0.5, 2.6, 0.02), plaster, w, (0, 0, 1.3)); add("Sk", box_mesh("sk", L, 0.56, 0.5, 0.02), M("stone_base", "#7d7870", 0.95), w, (0, 0, 0.25))
        add("Cap", roof_mesh("cap", L - 1.2, 0.5, 0.35, 0.4, 0.05), tile, w, (0, 0, 2.6))
    house("Dojo", (0, 10.5, 0), 0.0, 13, 6, 3.4, "tile")
    g = empty("Gate", (0, -10, 0))
    for sx in (-1, 1): add(f"GP{sx}", box_mesh("gp", 0.4, 0.4, 3.6, 0.03), timber, g, (sx * 1.8, 0, 1.8))
    add("GBeam", box_mesh("gb", 4.6, 0.45, 0.4, 0.03), timber, g, (0, 0, 3.4)); add("GRoof", roof_mesh("gr", 4.4, 1.2, 0.9, 0.6, 0.25), tile, g, (0, 0, 3.6))
    for i, (x, y) in enumerate([(-6, 6), (6, 6), (-6, -4), (6, -4)]):
        lt = empty(f"Lantern{i}", (x, y, 0)); st = M("lantern_stone", "#8d887e", 0.95)
        add("Base", lathe("lb", [(0, 0.3), (0.25, 0.3), (0.3, 0.0), (0, 0)], 6), st, lt); add("Post", lathe("lp", [(0.12, 1.1), (0.12, 0.3)], 8), st, lt)
        add("Box", box_mesh("lbx", 0.5, 0.5, 0.4, 0.03), st, lt, (0, 0, 1.3)); add("Top", roof_mesh("lt", 0.5, 0.5, 0.3, 0.12, 0.06), st, lt, (0, 0, 1.5))
    tree_cherry("Cherry0", (-7.5, 11, 0), 1.2); tree_cherry("Cherry1", (8, 12.5, 0), 1.0)
    for i in range(12):
        x = rng.uniform(-30, 30); y = rng.uniform(20, 45); tree_pine(f"P{i}", (x, y, 0), rng.uniform(1.2, 1.8))
    for i in range(20):   # neighbouring roofs beyond the walls
        x = rng.choice((-1, 1)) * rng.uniform(15, 40); y = rng.uniform(-30, 30)
        house(f"Nb{i}", (x, y, 0), rng.uniform(-0.2, 0.2), rng.uniform(5, 8), rng.uniform(4, 6), 2.4, "tile")
    mountains("Mountains", 200, 80, 45, "#6a7a8c", 61)

def set_pine():
    """Night grove around an ancient spreading pine (the Ichijoji ambush)."""
    def h(x, y): return nz(x, y, 0.05, 71) * 1.2 + max(0, math.hypot(x, y) - 20) * 0.15
    def c(x, y, z): return mixc(hexc("#3c4a2c"), hexc("#55603a"), 0.5 + 0.5 * nz(x, y, 0.2, 72))
    terrain("Ground", 200, 110, h, c, M("ground_vc", "#ffffff", 0.95))
    tree_pine("GreatPine", (0, 2.5, h(0, 2.5) - 0.1), 1.25, gnarled=True)
    for i in range(46):
        a = rng.uniform(0, 6.28); d = rng.uniform(13, 45); x, y = math.cos(a) * d, math.sin(a) * d
        (tree_cedar if rng.random() < 0.6 else tree_pine)(f"T{i}", (x, y, h(x, y) - 0.2), rng.uniform(0.9, 1.5))
    for i in range(10):
        a = rng.uniform(0, 6.28); d = rng.uniform(5, 14); rock(f"R{i}", (math.cos(a) * d, math.sin(a) * d, h(math.cos(a) * d, math.sin(a) * d)), rng.uniform(0.3, 1.0))
    # a small roadside stone marker under the pine
    add("Marker", box_mesh("mk", 0.35, 0.25, 1.0, 0.06), M("lantern_stone", "#8d887e", 0.95), None, (1.6, 1.2, 0.4))

def set_hill():
    """Hilltop at sunrise above a sea of mist: grass crest, rocks, layered distant ranges."""
    def h(x, y): return 8 - 0.012 * (x * x + (y + 2) ** 2) + nz(x, y, 0.15, 81) * 0.25
    def c(x, y, z): return mixc(hexc("#6f8a3e"), hexc("#a39350"), 0.5 + 0.5 * nz(x, y, 0.2, 82))
    terrain("Ground", 120, 120, h, c, M("ground_vc", "#ffffff", 0.95))
    for i in range(7): rock(f"R{i}", (rng.uniform(-7, 7), rng.uniform(-6, 6), 7.2), rng.uniform(0.3, 0.9), col="#6c675f")
    tree_pine("LonePine", (-5.5, 3.5, h(-5.5, 3.5) - 0.2), 1.1, gnarled=True)
    for k, (R, H, col) in enumerate([(160, 18, "#3e4e66"), (230, 32, "#5c6d88"), (320, 52, "#8494b0")]):
        mountains(f"Range{k}", R, 80, H, col, 90 + k)

def build_sets():
    for nm, fn in [("set_village", set_village), ("set_road", set_road), ("set_field", set_field), ("set_kyoto", set_kyoto),
                   ("set_pine", set_pine), ("set_hill", set_hill)]:
        clear(); fn(); export(f"{OUT}/{nm}.glb")

if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    if what in ("chars", "all"): build_chars()
    if what in ("props", "all"): build_props()
    if what in ("sets", "all"): build_sets()
