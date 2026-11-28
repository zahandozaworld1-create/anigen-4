"""Builds the blocky characters and the Rautjärvi farm environment, exports .glb files.
Run:  python3 blender/build_assets.py   (uses the bpy module)
Blender is Z-up / -Y forward; the glTF exporter converts to three.js Y-up / +Z forward."""
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix, noise
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
os.makedirs(OUT, exist_ok=True)
rng = random.Random(1905)

# ------------------------------------------------------------------ helpers
def lin(hexs):
    h = hexs.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1.0]

_mats = {}
def mat(name, hexs, rough=0.6, metal=0.0, emit=None):
    key = (name, hexs, rough)
    if key in _mats: return _mats[key]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(hexs)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = lin(emit); b.inputs["Emission Strength"].default_value = 1.0
    _mats[key] = m
    return m

def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.images):
        for d in list(coll):
            if d.users == 0: coll.remove(d)
    _mats.clear()
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)

def link(obj):
    bpy.context.scene.collection.objects.link(obj); return obj

def empty(name, loc=(0, 0, 0), parent=None):
    e = link(bpy.data.objects.new(name, None)); e.location = loc
    if parent: e.parent = parent
    return e

def finish(me, smooth=True):
    for p in me.polygons: p.use_smooth = smooth
    return me

def box_mesh(name, sx, sy, sz, bevel=0.0, seg=3):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(sx, sy, sz) * 0.49),
                        segments=seg, affect='EDGES', profile=0.5)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return finish(me, smooth=bevel > 0)

def obj(name, me, material, loc=(0, 0, 0), parent=None, rot=(0, 0, 0), scale=(1, 1, 1)):
    o = link(bpy.data.objects.new(name, me))
    if material is not None:
        if not o.data.materials: o.data.materials.append(material)
    o.location = loc; o.rotation_euler = rot; o.scale = scale
    if parent: o.parent = parent
    return o

def box(name, size, loc, material, bevel=0.0, parent=None, rot=(0, 0, 0), seg=3):
    return obj(name, box_mesh(name, *size, bevel=bevel, seg=seg), material, loc, parent, rot)

def cyl_mesh(name, r1, r2, depth, verts=12, smooth=True, cap=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=verts, radius1=r1, radius2=r2, depth=depth)
    bmesh.ops.translate(bm, vec=(0, 0, depth / 2), verts=bm.verts)  # base at z=0
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    me = finish(me, smooth)
    if smooth:  # keep caps flat-looking
        for p in me.polygons:
            if abs(p.normal.z) > 0.9: p.use_smooth = False
    return me

def ico_mesh(name, r, sub=2, smooth=True, squash=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, vec=squash, verts=bm.verts)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return finish(me, smooth)

def merge_meshes(name, parts):
    """parts: list of (mesh, matrix). Returns one mesh (materials by slot order of first-seen)."""
    bm = bmesh.new(); mats = []
    for me, mtx in parts:
        tmp = bmesh.new(); tmp.from_mesh(me); bmesh.ops.transform(tmp, matrix=mtx, verts=tmp.verts)
        m = me.materials[0] if me.materials else None
        if m not in mats: mats.append(m)
        idx = mats.index(m)
        for f in tmp.faces: f.material_index = idx
        tmpme = bpy.data.meshes.new("tmp"); tmp.to_mesh(tmpme); tmp.free()
        bm.from_mesh(tmpme); bpy.data.meshes.remove(tmpme)
    out = bpy.data.meshes.new(name); bm.to_mesh(out); bm.free()
    for m in mats: out.materials.append(m)
    return out

def with_mat(me, m):
    me.materials.clear(); me.materials.append(m); return me

def T(x=0, y=0, z=0, rz=0, rx=0, ry=0, s=(1, 1, 1)):
    return (Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y')
            @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((*s, 1)))

def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True,
                              export_materials='EXPORT', export_cameras=False, export_lights=False)
    print("exported", path, os.path.getsize(path) // 1024, "KB")

# ------------------------------------------------------------------ faces (original decals)
def face_texture(path, style):
    S = 512; im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    ink = (40, 28, 24, 255)
    ey = 228 if style != "mother" else 236
    for ex in (176, 336):  # eyes: tall ovals + highlight
        d.ellipse([ex - 26, ey - 40, ex + 26, ey + 40], fill=ink)
        d.ellipse([ex - 12, ey - 28, ex + 4, ey - 10], fill=(255, 255, 255, 255))
    if style == "simo":       # calm, slight smile, soft brows
        d.line([(146, 160), (204, 152)], fill=ink, width=12); d.line([(308, 152), (366, 160)], fill=ink, width=12)
        d.arc([196, 300, 316, 380], start=20, end=160, fill=ink, width=13)
    elif style == "father":   # moustache + content brows
        d.line([(140, 156), (210, 156)], fill=ink, width=16); d.line([(302, 156), (372, 156)], fill=ink, width=16)
        d.chord([180, 300, 332, 372], start=180, end=360, fill=(88, 56, 34, 255))
        d.arc([214, 330, 298, 390], start=30, end=150, fill=ink, width=10)
    else:                     # mother: warm open smile, lashes
        for ex in (176, 336):
            d.line([(ex - 30, ey - 46), (ex - 40, ey - 58)], fill=ink, width=8)
        d.chord([196, 300, 316, 392], start=0, end=180, fill=(150, 46, 46, 255))
        d.chord([214, 300, 298, 330], start=0, end=180, fill=(255, 255, 255, 255))
    for cx in (130, 382):     # rosy cheeks
        d.ellipse([cx - 30, 300, cx + 30, 334], fill=(232, 120, 110, 70))
    im.save(path)

def decal_material(name, path):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path)
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"]); nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 0.5
    return m

def decal_plane(name, w, h):
    bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5, calc_uvs=True)
    bmesh.ops.scale(bm, vec=(w, h, 1), verts=bm.verts)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'), verts=bm.verts)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return me

# ------------------------------------------------------------------ characters
def avatar(name, pal, style):
    """Classic blocky proportions. Pivots: Hips (root of torso), Neck, ShoulderL/R, HipL/R.
    Units: torso 1.0 x 0.5 x 1.0; character ~2.75 tall. Faces -Y."""
    root = empty(name)
    hips = empty("Hips", (0, 0, 1.0), root)                     # torso bottom centre
    B = 0.06                                                      # soft toy bevel
    M = lambda k, r=0.62: mat(f"{name}_{k}", pal[k], r)
    # --- torso
    if style == "mother":
        box("Torso", (1.0, 0.5, 1.0), (0, 0, 0.5), M("dress"), B, hips)
        box("Apron", (0.72, 0.04, 0.78), (0, -0.265, 0.40), M("apron"), 0.015, hips)
        box("Shawl", (1.04, 0.54, 0.28), (0, 0, 0.88), M("shawl"), 0.05, hips)
    else:
        box("Torso", (1.0, 0.5, 1.0), (0, 0, 0.5), M("shirt"), B, hips)
        box("Vest", (1.025, 0.53, 0.82), (0, 0, 0.42), M("vest"), 0.05, hips)
        # V-neck of shirt showing through the vest + collar
        vn = bmesh.new()
        v = [vn.verts.new(p) for p in ((-0.17, 0, 0.82), (0.17, 0, 0.82), (0, 0, 0.5))]
        vn.faces.new(v); me = bpy.data.meshes.new("VNeck"); vn.to_mesh(me); vn.free()
        obj("VNeck", with_mat(me, M("shirt")), None, (0, -0.268, 0), hips, rot=(0, 0, 0))
        box("Collar", (0.5, 0.52, 0.09), (0, 0, 0.965), M("shirt"), 0.03, hips)
        for i in range(4):
            obj(f"Button{i}", with_mat(ico_mesh(f"btn{i}", 0.032, 1), M("button", 0.35)), None,
                (0, -0.272, 0.44 - i * 0.12), hips, scale=(1, 0.5, 1))
        box("Belt", (1.03, 0.535, 0.07), (0, 0, 0.035), M("belt", 0.5), 0.02, hips)
    # --- head
    neck = empty("Neck", (0, 0, 1.0), hips)
    box("Head", (0.62, 0.6, 0.6), (0, 0, 0.33), M("skin", 0.55), 0.17, neck, seg=4)
    face_png = f"{OUT}/face_{style}.png"; face_texture(face_png, style)
    obj("FaceDecal", with_mat(decal_plane("face", 0.5, 0.5), decal_material(f"{name}_Face", face_png)), None,
        (0, -0.3025, 0.31), neck)
    if style == "mother":   # headscarf
        box("Scarf", (0.68, 0.66, 0.36), (0, 0.02, 0.52), M("scarf"), 0.15, neck, seg=4)
        box("ScarfBack", (0.6, 0.2, 0.42), (0, 0.27, 0.3), M("scarf"), 0.08, neck)
        box("ScarfKnot", (0.16, 0.1, 0.12), (0, 0.38, 0.12), M("scarf"), 0.04, neck)
    else:
        box("HairBack", (0.6, 0.12, 0.2), (0, 0.255, 0.47), M("hair", 0.8), 0.05, neck)
        box("HairSideL", (0.035, 0.22, 0.14), (-0.305, 0.08, 0.5), M("hair", 0.8), 0.015, neck)
        box("HairSideR", (0.035, 0.22, 0.14), (0.305, 0.08, 0.5), M("hair", 0.8), 0.015, neck)
        obj("Cap", with_mat(ico_mesh("cap", 0.5, 3, squash=(0.72, 0.74, 0.30)), M("cap", 0.85)), None, (0, 0.03, 0.62), neck)
        box("CapBand", (0.665, 0.645, 0.1), (0, 0.0, 0.6), M("cap", 0.85), 0.045, neck, seg=4)
        box("Brim", (0.6, 0.24, 0.045), (0, -0.37, 0.575), M("cap", 0.85), 0.02, neck, rot=(math.radians(-10), 0, 0), seg=3)
        if style == "father":
            box("Beard", (0.5, 0.06, 0.16), (0, -0.305, 0.1), M("hair", 0.8), 0.03, neck)
    # --- arms
    for side, sx in (("L", -1), ("R", 1)):
        sh = empty(f"Shoulder{side}", (sx * 0.75, 0, 0.95), hips)
        top = M("dress") if style == "mother" else M("shirt")
        box(f"Arm{side}", (0.5, 0.5, 0.78), (0, 0, -0.39), top, B, sh)
        box(f"Cuff{side}", (0.52, 0.52, 0.08), (0, 0, -0.76), top if style == "mother" else M("cuff"), 0.03, sh)
        box(f"Hand{side}", (0.46, 0.46, 0.22), (0, 0, -0.9), M("skin", 0.55), 0.08, sh)
    # --- legs
    for side, sx in (("L", -1), ("R", 1)):
        hp = empty(f"Hip{side}", (sx * 0.25, 0, 0.0), hips)
        if style == "mother":
            box(f"Skirt{side}", (0.5, 0.52, 0.72), (0, 0, -0.36), M("skirt"), 0.05, hp)
            box(f"Stocking{side}", (0.46, 0.46, 0.08), (0, 0, -0.76), M("stocking"), 0.02, hp)
        else:
            box(f"Leg{side}", (0.5, 0.5, 0.74), (0, 0, -0.37), M("trousers", 0.75), B, hp)
        box(f"Boot{side}", (0.52, 0.58, 0.26), (0, -0.04, -0.87), M("boot", 0.45), 0.07, hp)
        box(f"Sole{side}", (0.53, 0.6, 0.05), (0, -0.04, -0.975), M("sole", 0.7), 0.02, hp)
        box(f"Lace{side}", (0.12, 0.012, 0.09), (0, -0.334, -0.8), M("lace", 0.6), 0.004, hp)
    return root

PAL_SIMO = dict(shirt="#efe6d2", cuff="#e2d6bc", vest="#7a5034", button="#3a2a1e", belt="#3b2a20",
                skin="#f1c79c", hair="#8a5a32", cap="#4b4d52", trousers="#4a382c", boot="#6b4329",
                sole="#2e2420", lace="#3a281c")
PAL_FATHER = dict(shirt="#dfe3e6", cuff="#c9cfd4", vest="#3e4a5a", button="#1e2228", belt="#2b2420",
                  skin="#e9b98e", hair="#6b4a2e", cap="#2f3238", trousers="#3a3f46", boot="#4a3020",
                  sole="#231c18", lace="#2a1e16")
PAL_MOTHER = dict(dress="#3f5f8a", apron="#f2ece0", shawl="#a8443a", scarf="#e9d9a8", skin="#f1c79c",
                  skirt="#2f4a6e", stocking="#e8e2d6", boot="#4a3020", sole="#231c18", lace="#2a1e16")

def build_rake():
    root = empty("Rake")
    wood = mat("rake_wood", "#b08552", 0.7)
    obj("Handle", with_mat(cyl_mesh("handle", 0.035, 0.035, 2.4, 8), wood), None, (0, 0, -0.2), root)
    box("RakeHead", (0.9, 0.08, 0.08), (0, 0, -0.2), wood, 0.02, root)
    for i in range(9):
        obj(f"Tine{i}", with_mat(cyl_mesh(f"tine{i}", 0.018, 0.012, 0.22, 6), wood), None,
            (-0.4 + i * 0.1, 0, -0.42), root)
    return root

# ------------------------------------------------------------------ environment
LAKE = Vector((-46.0, 40.0))
def height(x, y):
    r = math.hypot(x, y)
    hills = noise.noise(Vector((x * 0.018, y * 0.018, 0.3))) * 7 + noise.noise(Vector((x * 0.05, y * 0.05, 4.1))) * 1.6
    rise = max(0.0, r - 40) * 0.07
    t = min(1, max(0, (r - 34) / 60)); t = t * t * (3 - 2 * t)
    h = (hills + 2.0 + rise) * t + noise.noise(Vector((x * 0.08, y * 0.08, 9.0))) * 0.12
    d = (Vector((x, y)) - LAKE).length
    lk = min(1, max(0, (d - 16) / 14)); lk = lk * lk * (3 - 2 * lk)
    h = h * lk - (1 - lk) * 1.6
    return h

def build_ground():
    n, size = 180, 700.0
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=n, y_segments=n, size=size / 2)
    for v in bm.verts: v.co.z = height(v.co.x, v.co.y)
    me = bpy.data.meshes.new("Ground"); bm.to_mesh(me); bm.free(); finish(me)
    obj("Ground", me, mat("grass", "#6f9a3c", 0.95))
    # water
    w = bmesh.new(); bmesh.ops.create_circle(w, cap_ends=True, segments=48, radius=34)
    me = bpy.data.meshes.new("Lake"); w.to_mesh(me); w.free(); finish(me, False)
    obj("Lake", me, mat("water", "#5a86b0", 0.08), (LAKE.x, LAKE.y, -0.55))

def build_field():
    hay = mat("field_stubble", "#c9a650", 0.95)
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=24, y_segments=24, size=1)
    bmesh.ops.scale(bm, vec=(15, 11, 1), verts=bm.verts)
    for v in bm.verts: v.co.z = 0.03 + noise.noise(Vector((v.co.x * 0.3, v.co.y * 0.3, 2))) * 0.04
    me = bpy.data.meshes.new("Field"); bm.to_mesh(me); bm.free(); finish(me)
    obj("Field", me, hay, (1.0, 3.0, 0))
    row = mat("hay_row", "#e0bf63", 0.9)
    for i, y in enumerate((-2.2, 1.0, 4.2, 7.4, 10.6)):  # windrows of cut hay
        if i == 0: continue
        parts = []
        for k in range(44):
            x = -12.6 + k * 0.58 + rng.uniform(-0.15, 0.15)
            parts.append((with_mat(ico_mesh("lump", rng.uniform(0.4, 0.55), 1, smooth=True,
                          squash=(rng.uniform(1.4, 1.9), 1.0, rng.uniform(0.42, 0.55))), row),
                          T(x, y + rng.uniform(-0.15, 0.15), 0.0, rz=rng.uniform(-0.35, 0.35))))
        obj(f"Windrow{i}", merge_meshes(f"windrow{i}", parts), None, (0, 0, 0))
    # loose hay pile next to Simo
    obj("HayPile", with_mat(ico_mesh("haypile", 0.9, 1, squash=(1.4, 1.0, 0.42)), row), None, (2.6, 1.8, 0.0))

def build_haypoles():
    hay = mat("hay_stack", "#d4b25a", 0.95); pole = mat("pole", "#7a5a3a", 0.8)
    stack = merge_meshes("HayStack", [
        (with_mat(cyl_mesh("hs1", 0.75, 0.55, 1.1, 14), hay), T(z=0.25)),
        (with_mat(cyl_mesh("hs2", 0.58, 0.05, 0.9, 14), hay), T(z=1.35)),
        (with_mat(cyl_mesh("hs3", 0.06, 0.05, 2.5, 6), pole), T(z=0.0)),
    ])
    for i, (x, y) in enumerate([(-9, 9), (-5.5, 12), (6, 11.5), (10, 8.5), (12.5, 13), (-12, 5)]):
        obj(f"HayPole{i}", stack, None, (x, y, 0.0), rot=(0, 0, rng.uniform(0, 6.28)),
            scale=(1, 1, rng.uniform(0.9, 1.1)))

def log_house(name, loc, rz, w, d, wall_h, wall, roof_col, door_col="#5a3a26", windows=2, chimney=True):
    root = empty(name, loc); root.rotation_euler = (0, 0, rz)
    W = mat(f"{name}_wall", wall, 0.85); trim = mat("trim_white", "#f1ece2", 0.6)
    R = mat(f"{name}_roof", roof_col, 0.8); base = mat("stone", "#8b8580", 0.9)
    box("Base", (w + 0.3, d + 0.3, 0.5), (0, 0, 0.25), base, 0.08, root)
    # log courses for texture
    n = int(wall_h / 0.32)
    for i in range(n):
        z = 0.5 + i * 0.32 + 0.16
        inset = 0.0 if i % 2 == 0 else 0.03
        box(f"LogF{i}", (w, d - inset, 0.3), (0, 0, z), W, 0.1, root)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(f"Corner{sx}{sy}", (0.34, 0.34, wall_h + 0.05), (sx * (w / 2), sy * (d / 2), 0.5 + wall_h / 2), trim, 0.06, root)
    # gable walls + roof
    top = 0.5 + wall_h; ridge = d * 0.42
    gm = bmesh.new()
    for sx in (-1, 1):
        v = [gm.verts.new(p) for p in ((sx * w / 2, -d / 2, top), (sx * w / 2, d / 2, top), (sx * w / 2, 0, top + ridge))]
        gm.faces.new(v if sx > 0 else v[::-1])
    me = bpy.data.meshes.new(f"{name}_gable"); gm.to_mesh(me); gm.free(); finish(me, False)
    obj("Gables", with_mat(me, W), None, (0, 0, 0), root)
    slope = math.atan2(ridge, d / 2); L = math.hypot(ridge, d / 2) + 0.7
    for sy in (-1, 1):
        box(f"Roof{sy}", (w + 1.2, L, 0.22), (0, sy * (d / 4 + 0.12), top + ridge / 2 + 0.1), R, 0.06, root,
            rot=(-sy * slope, 0, 0))
    box("Ridge", (w + 1.3, 0.3, 0.26), (0, 0, top + ridge + 0.1), R, 0.08, root)
    # front (-Y) door and windows
    box("DoorFrame", (1.3, 0.16, 2.3), (w * 0.18, -d / 2 - 0.05, 0.5 + 1.15), trim, 0.04, root)
    box("Door", (1.0, 0.18, 2.05), (w * 0.18, -d / 2 - 0.06, 0.5 + 1.03), mat("door", door_col, 0.7), 0.03, root)
    box("Step", (1.8, 0.8, 0.3), (w * 0.18, -d / 2 - 0.5, 0.15), base, 0.06, root)
    glass = mat("glass", "#2b3a4a", 0.15, emit=None)
    xs = [-w * 0.3, w * 0.42][:windows] if windows < 3 else [-w * 0.34, -w * 0.08, w * 0.42]
    for i, x in enumerate(xs):
        for face, y, rot in (("F", -d / 2, 0), ("B", d / 2, math.pi)):
            box(f"Win{face}{i}", (1.3, 0.14, 1.4), (x, y + (-0.04 if face == "F" else 0.04), 0.5 + wall_h * 0.55), trim, 0.04, root)
            box(f"Glass{face}{i}", (1.0, 0.16, 1.1), (x, y + (-0.05 if face == "F" else 0.05), 0.5 + wall_h * 0.55), glass, 0.01, root)
            box(f"MuntV{face}{i}", (0.07, 0.18, 1.1), (x, y + (-0.06 if face == "F" else 0.06), 0.5 + wall_h * 0.55), trim, 0.0, root)
            box(f"MuntH{face}{i}", (1.0, 0.18, 0.07), (x, y + (-0.06 if face == "F" else 0.06), 0.5 + wall_h * 0.55), trim, 0.0, root)
    if chimney:
        box("Chimney", (0.8, 0.8, 2.2), (-w * 0.22, d * 0.12, top + ridge * 0.55 + 0.6), mat("brick", "#9a5a46", 0.9), 0.06, root)
        box("ChimneyCap", (0.95, 0.95, 0.15), (-w * 0.22, d * 0.12, top + ridge * 0.55 + 1.75), mat("stone", "#8b8580", 0.9), 0.04, root)
    return root

def build_fence():
    wood = mat("fence_wood", "#9c7a54", 0.85)
    post = with_mat(cyl_mesh("post", 0.08, 0.07, 1.3, 7), wood)
    rail = with_mat(box_mesh("rail", 2.2, 0.08, 0.1, 0.03), wood)
    def run(p0, p1):
        p0, p1 = Vector(p0), Vector(p1); n = max(1, int((p1 - p0).length / 2.0))
        ang = math.atan2(p1.y - p0.y, p1.x - p0.x)
        for i in range(n + 1):
            p = p0.lerp(p1, i / n); obj("FencePost", post, None, (p.x, p.y, 0), rot=(0, 0, rng.uniform(0, 3)))
            if i < n:
                q = p0.lerp(p1, (i + 0.5) / n)
                for zz in (0.55, 1.0):
                    obj("FenceRail", rail, None, (q.x, q.y, zz), rot=(0, rng.uniform(-0.04, 0.04), ang))
    run((-15, -8.5), (16, -8.5)); run((16, -8.5), (16, 15)); run((-15, -8.5), (-15, 6))

def tree_assets():
    trunk = mat("trunk", "#6b4a32", 0.9); birchbark = mat("birch_bark", "#ece8de", 0.8)
    greens = ["#2f5f35", "#36693a", "#2a5530"]; leaf = ["#5f9a3e", "#6aa646", "#7cb24e"]
    spruces = []
    for gi, g in enumerate(greens):
        G = mat(f"spruce{gi}", g, 0.85)
        spruces.append(merge_meshes(f"Spruce{gi}", [
            (with_mat(cyl_mesh("st", 0.18, 0.14, 1.4, 7), trunk), T()),
            (with_mat(cyl_mesh("c1", 1.55, 0.25, 2.6, 9), G), T(z=1.0)),
            (with_mat(cyl_mesh("c2", 1.2, 0.15, 2.2, 9), G), T(z=2.6)),
            (with_mat(cyl_mesh("c3", 0.82, 0.0, 2.0, 9), G), T(z=3.9)),
        ]))
    blobs = []
    for li, c in enumerate(leaf):
        L = mat(f"leaf{li}", c, 0.85)
        parts = [(with_mat(cyl_mesh("bt", 0.16, 0.13, 2.2, 7), trunk if li else birchbark), T())]
        for k in range(4):
            a = k * 1.7; rr = 0.5 if k else 0
            parts.append((with_mat(ico_mesh(f"bl{k}", 1.05 - 0.12 * (k > 0), 2), L),
                          T(math.cos(a) * rr, math.sin(a) * rr, 2.6 + (0.45 if k == 0 else rng.uniform(-0.1, 0.3)))))
        blobs.append(merge_meshes(f"Blob{li}", parts))
    return spruces, blobs

def scatter_trees(spruces, blobs):
    placed = []
    def ok(x, y, minr):
        if -17 < x < 18 and -11 < y < 17: return False                      # field + fence
        if (Vector((x, y)) - LAKE).length < 37: return False                # lake
        if -16 < x < 22 and 13 < y < 32: return False                       # yard
        return all((x - a) ** 2 + (y - b) ** 2 > minr * minr for a, b in placed)
    i = 0; tries = 0
    while i < 900 and tries < 30000:
        tries += 1
        r = 26 + (rng.random() ** 0.7) * 200; a = rng.uniform(0, 6.283)
        x, y = math.cos(a) * r, math.sin(a) * r
        if y < -30 and -25 < x < 25 and r < 60: continue                    # keep the camera side open-ish
        if not ok(x, y, 2.2 if r < 80 else 3.2): continue
        placed.append((x, y))
        me = rng.choice(spruces) if rng.random() < 0.72 else rng.choice(blobs)
        s = rng.uniform(0.8, 1.35) * (1.0 if r < 120 else 1.3)
        obj("Tree", me, None, (x, y, height(x, y) - 0.1), rot=(0, 0, rng.uniform(0, 6.28)), scale=(s, s, s * rng.uniform(0.9, 1.15)))
        i += 1
    # a few hand-placed birches and blobs around the yard
    for x, y in [(-14, 16), (-11, 27), (21, 17), (24, 26), (-18, 9), (19, 3)]:
        s = rng.uniform(0.9, 1.2)
        obj("YardTree", blobs[0] if rng.random() < 0.5 else blobs[1], None, (x, y, height(x, y)), rot=(0, 0, rng.uniform(0, 6)), scale=(s, s, s))

def build_clouds():
    white = mat("cloud", "#ffffff", 1.0)
    for c in range(9):
        a = rng.uniform(0.6, 2.6) if c < 6 else rng.uniform(0, 6.28)
        r = rng.uniform(170, 260); x, y, z = math.cos(a) * r, math.sin(a) * r, rng.uniform(55, 85)
        parts = []
        for k in range(rng.randint(4, 7)):
            parts.append((with_mat(ico_mesh("cl", rng.uniform(6, 11), 1, smooth=False, squash=(1.5, 1.1, 0.6)), white),
                          T(k * 9 - 25 + rng.uniform(-3, 3), rng.uniform(-4, 4), rng.uniform(-2, 3))))
        o = obj(f"Cloud{c}", merge_meshes(f"cloud{c}", parts), None, (x, y, z), rot=(0, 0, a + math.pi / 2))

def build_props():
    wood = mat("cart_wood", "#8a6440", 0.85); iron = mat("iron", "#3a3a3e", 0.5, 0.6)
    cart = empty("Cart", (13.5, 4.5, 0)); cart.rotation_euler = (0, 0, 0.5)
    box("Bed", (2.6, 1.6, 0.12), (0, 0, 0.95), wood, 0.03, cart)
    for sy in (-1, 1): box(f"Side{sy}", (2.6, 0.08, 0.45), (0, sy * 0.78, 1.2), wood, 0.02, cart)
    box("Front", (0.08, 1.6, 0.45), (1.27, 0, 1.2), wood, 0.02, cart)
    obj("CartHay", with_mat(ico_mesh("carthay", 1.1, 2, squash=(1.2, 0.75, 0.55)), mat("hay_row", "#e0bf63", 0.9)), None, (0, 0, 1.25), cart)
    for sx in (-1, 1):
        for sy in (-1, 1):
            obj("Wheel", with_mat(cyl_mesh("wheel", 0.55, 0.55, 0.12, 14), wood), None, (sx * 0.8, sy * 0.88, 0.55), cart, rot=(math.pi / 2, 0, 0))
    box("Shaft", (2.4, 0.08, 0.08), (2.3, 0.4, 0.75), wood, 0.02, cart, rot=(0, 0.25, 0))
    box("Shaft2", (2.4, 0.08, 0.08), (2.3, -0.4, 0.75), wood, 0.02, cart, rot=(0, 0.25, 0))
    # well
    well = empty("Well", (-9, 24, 0))
    obj("WellRing", with_mat(cyl_mesh("wellring", 0.9, 0.9, 0.9, 14), mat("stone", "#8b8580", 0.9)), None, (0, 0, 0), well)
    for sx in (-1, 1): box(f"WellPost{sx}", (0.14, 0.14, 2.2), (sx * 0.8, 0, 1.1), wood, 0.03, well)
    box("WellRoof", (2.2, 1.4, 0.12), (0, 0, 2.3), mat("roof_dark", "#3d3a3a", 0.8), 0.03, well)
    # firewood stack by the house
    logs = with_mat(cyl_mesh("log", 0.16, 0.16, 1.0, 8), mat("logs", "#a07a52", 0.85))
    for i in range(5):
        for j in range(4 - (i // 2)):
            obj("Firewood", logs, None, (-14.5 + j * 0.34 + (i % 2) * 0.17, 20.8, 0.18 + i * 0.3), rot=(math.pi / 2, 0, 0))

# ------------------------------------------------------------------ main
if __name__ == "__main__":
    clear(); avatar("Simo", PAL_SIMO, "simo"); export(f"{OUT}/simo.glb")
    clear(); avatar("Father", PAL_FATHER, "father"); export(f"{OUT}/father.glb")
    clear(); avatar("Mother", PAL_MOTHER, "mother"); export(f"{OUT}/mother.glb")
    clear(); build_rake(); export(f"{OUT}/rake.glb")
    clear()
    build_ground(); build_field(); build_haypoles(); build_fence()
    log_house("Farmhouse", (-3.0, 22.0, 0), 0.08, 10.0, 6.5, 3.4, "#9b3426", "#2f2b2b", windows=3)
    log_house("Barn", (16.0, 26.0, 0), -0.3, 9.0, 7.0, 4.2, "#8a2f24", "#3a3433", door_col="#6a4630", windows=1, chimney=False)
    log_house("Sauna", (-28.0, 28.0, 0), 0.9, 4.0, 3.5, 2.2, "#7a5a3c", "#2f2b2b", windows=1)
    sp, bl = tree_assets(); scatter_trees(sp, bl); build_clouds(); build_props()
    export(f"{OUT}/farm.glb")
