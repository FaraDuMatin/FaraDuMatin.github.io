# Builds the category card icons: public/icons-3d/cat-*.glb
# Run from the repo root:  blender -b --factory-startup --python blender/category-icons.py
#
# Every model fits a ~2 unit box around the origin and uses two materials only:
#   body = dark glossy shell, glow = the part that takes the background color.
# components/CategoryIcon.tsx replaces both at runtime, matching them by name.
import bpy, math, os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "icons-3d")


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for name in ("body", "glow"):
        bpy.data.materials.new(name)


def finish(obj, mat, bevel=0.0, segments=3):
    """Assign the material, round the edges, keep the flat faces flat-looking."""
    obj.data.materials.clear()
    obj.data.materials.append(bpy.data.materials[mat])
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel:
        m = obj.modifiers.new("bevel", "BEVEL")
        m.width, m.segments, m.limit_method, m.angle_limit = bevel, segments, "ANGLE", math.radians(40)
        m.harden_normals = True
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.select_set(False)
    return obj


def box(size, at, mat, bevel=0.06, segments=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    o.scale = size
    return finish(o, mat, bevel, segments)


def prism(points, depth, at, mat, bevel=0.05, segments=3, holes=()):
    """Extrude a 2D outline (XY) along Z, centered on `at`. holes: more outlines, cut out."""
    curve = bpy.data.curves.new("outline", "CURVE")
    curve.dimensions, curve.fill_mode = "2D", "BOTH"
    curve.extrude = depth / 2
    for pts in (points, *holes):
        s = curve.splines.new("POLY")
        s.points.add(len(pts) - 1)
        for p, (x, y) in zip(s.points, pts):
            p.co = (x, y, 0, 1)
        s.use_cyclic_u = True
    tmp = bpy.data.objects.new("outline", curve)
    bpy.context.collection.objects.link(tmp)
    mesh = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    o = bpy.data.objects.new("prism", mesh)
    bpy.context.collection.objects.link(o)
    # The curve's caps and sides are separate shells: weld them so the bevel sees real edges.
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.mesh.dissolve_limited(angle_limit=math.radians(1))
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    o.location = at
    return finish(o, mat, bevel, segments)


def rounded(w, h, r, n=6):
    pts = []
    for cx, cy, a0 in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90), (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        pts += [(cx + r*math.cos(math.radians(a0+90*i/n)), cy + r*math.sin(math.radians(a0+90*i/n))) for i in range(n+1)]
    return pts


def polygon(n, r, start=90):
    return [(r*math.cos(math.radians(start+360*i/n)), r*math.sin(math.radians(start+360*i/n))) for i in range(n)]


def export(name):
    for o in bpy.context.scene.objects:
        o.select_set(True)
    path = os.path.join(OUT, f"cat-{name}.glb")
    # Z stays Z: the shapes are drawn facing +Z, which is where the three.js camera sits.
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, export_yup=False,
                              export_texcoords=False, export_animations=False)
    print(f"{name}: {os.path.getsize(path) / 1024:.0f} KB")


def ball(r, at, mat, squash=(1, 1, 1), detail=3):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=r, subdivisions=detail, location=at)
    o = bpy.context.object
    o.scale = squash
    return finish(o, mat)


def cube():
    """3D: a wireframe cube, like a mesh in an editor, with a cut gem inside."""
    s, r = 0.74, 0.075
    for a in (-1, 1):
        for b in (-1, 1):
            box((2*s, 2*r, 2*r), (0, a*s, b*s), "body", 0.05)
            box((2*r, 2*s, 2*r), (a*s, 0, b*s), "body", 0.05)
            box((2*r, 2*r, 2*s), (a*s, b*s, 0), "body", 0.05)
            for c in (-1, 1):
                ball(0.15, (a*s, b*s, c*s), "glow", detail=2)
    bpy.ops.mesh.primitive_ico_sphere_add(radius=0.56, subdivisions=1, rotation=(0.35, 0.3, 0.2))
    gem = finish(bpy.context.object, "glow", 0.02, 2)
    for f in gem.data.polygons:
        f.use_smooth = False


def robot():
    """AI: a robot head with a lit visor."""
    y = -0.12
    prism(rounded(1.5, 1.2, 0.4, 8), 1.0, (0, y, 0), "body", 0.17, 5)
    prism(rounded(1.2, 0.72, 0.3, 8), 0.1, (0, y + 0.04, 0.5), "glow", 0.03)
    prism(rounded(1.1, 0.62, 0.26, 8), 0.1, (0, y + 0.04, 0.54), "body", 0.03)
    for s in (-1, 1):
        prism(rounded(0.19, 0.32, 0.09), 0.1, (s*0.27, y + 0.06, 0.6), "glow", 0.04, 3)          # eyes
        for r, d, x, mat in ((0.3, 0.16, 0.79, "body"), (0.2, 0.12, 0.91, "glow")):             # ears
            bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, vertices=32, rotation=(0, math.pi/2, 0), location=(s*x, y, 0))
            finish(bpy.context.object, mat, 0.04)
    for i in (-1, 0, 1):  # vents on the back
        prism(rounded(0.6, 0.09, 0.04), 0.06, (0, y + i*0.2, -0.5), "glow", 0.015, 2)
    prism(rounded(0.1, 0.36, 0.04), 0.1, (0, y + 0.74, 0), "body", 0.03)                          # antenna
    ball(0.15, (0, y + 1.0, 0), "glow")
    prism(rounded(0.66, 0.16, 0.06), 0.5, (0, y - 0.66, 0), "glow", 0.04)                         # neck
    prism(rounded(1.0, 0.2, 0.09), 0.7, (0, y - 0.82, 0), "body", 0.07)


def full_stack():
    """Full Stack: the browser window in front, its database behind the corner."""
    w, h, at = 1.72, 1.36, (-0.12, 0.2)
    prism(rounded(w, h, 0.17), 0.3, (*at, 0), "body", 0.06, 4)
    for s in (-1, 1):  # both faces, since it spins
        z = s * 0.15
        prism(rounded(w - 0.2, h - 0.46, 0.09), 0.07, (at[0], at[1] - 0.13, z), "body", 0.025)
        for i in range(3):
            ball(0.062, (at[0] - s*(0.66 - i*0.19), at[1] + 0.51, z), "glow", (1, 1, 0.7), 2)
        prism(rounded(0.62, 0.1, 0.05), 0.06, (at[0] + s*0.4, at[1] + 0.51, z), "glow", 0.02, 2)
        # < / >
        y, t = at[1] - 0.06, 0.085
        for d in (-1, 1):
            x = at[0] + d*0.36
            chevron = [(d*0.22, 0), (0, 0.27), (-d*t, 0.27 - t), (d*(0.22 - 1.45*t), 0), (-d*t, t - 0.27), (0, -0.27)]
            prism(chevron, 0.12, (x - d*0.02, y, z + s*0.05), "glow", 0.025)
        slash = [(0.03, 0.3), (0.13, 0.3), (-0.03, -0.3), (-0.13, -0.3)]
        prism([(s*x, v) for x, v in slash], 0.12, (at[0], y, z + s*0.05), "glow", 0.025)
    for i in range(3):  # database
        bpy.ops.mesh.primitive_cylinder_add(radius=0.42, depth=0.24, vertices=40, rotation=(math.pi/2, 0, 0),
                                            location=(0.62, -0.76 + i*0.28, 0.42))
        finish(bpy.context.object, "glow" if i != 1 else "body", 0.07, 4)


def stopwatch():
    """Real-time: a stopwatch mid-run, the elapsed part lit."""
    y = -0.14
    for radius, tube, z, mat in ((0.78, 0.17, 0, "body"), (0.62, 0.035, -0.12, "glow"), (0.62, 0.035, 0.12, "glow")):
        bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=tube, location=(0, y, z),
                                         major_segments=56, minor_segments=16 if z == 0 else 8)
        finish(bpy.context.object, mat)
    prism(polygon(48, 0.7), 0.2, (0, y, 0), "body")
    a = math.radians(55)
    def turned(size, r, angle, z, depth, mat, bevel):
        """A bar pointing outward at `angle`, clockwise from 12 o'clock."""
        c, n = math.cos(angle), math.sin(angle)
        pts = [(x*c + v*n, v*c - x*n) for x, v in rounded(*size, min(size)*0.45, 4)]
        prism(pts, depth, (r*n, y + r*c, z), mat, bevel, 2)
    for angle in (0, math.radians(42), math.radians(-42)):  # crown and the two buttons
        big = angle == 0
        turned((0.2, 0.24), 0.96, angle, 0, 0.22, "body", 0.03)
        turned((0.48, 0.2) if big else (0.28, 0.15), 1.13 if big else 1.08, angle, 0, 0.4 if big else 0.26, "glow", 0.05)
    for s in (-1, 1):  # both faces, since it spins
        for i in range(12):
            if not 0 <= i * math.pi/6 <= 2*a:  # the lit part covers the others
                turned((0.055, 0.13 if i % 3 == 0 else 0.07), 0.49, s*i*math.pi/6, s*0.11, 0.05, "glow", 0)
        sweep = [(0, 0)] + [(0.54*math.sin(s*i/20*2*a), 0.54*math.cos(i/20*2*a)) for i in range(21)]
        prism(sweep, 0.14, (0, y, s*0.12), "glow", 0.04, 3)
        turned((0.1, 0.66), 0.2, s*2*a, s*0.22, 0.1, "body", 0.03)
        ball(0.12, (0, y, s*0.24), "glow", (1, 1, 0.6), 2)


def shapes():
    """All: the four background shapes."""
    d, depth = 0.56, 0.36
    prism(rounded(0.86, 0.86, 0.05), depth, (-d, d, 0), "body", 0.035, holes=[rounded(0.5, 0.5, 0.03)])
    prism(polygon(3, 0.58), depth, (d, d - 0.1, 0), "glow", 0.035, holes=[polygon(3, 0.25)])
    prism(polygon(40, 0.46), depth, (-d, -d, 0), "glow", 0.035, holes=[polygon(40, 0.28)])
    a, b = 0.46, 0.11
    plus = [(b, b), (b, a), (-b, a), (-b, b), (-a, b), (-a, -b), (-b, -b), (-b, -a), (b, -a), (b, -b), (a, -b), (a, b)]
    prism(plus, depth, (d, -d, 0), "body", 0.035)


for name, build in {"3d": cube, "ai": robot, "full-stack": full_stack, "real-time": stopwatch, "all": shapes}.items():
    reset()
    build()
    export(name)
