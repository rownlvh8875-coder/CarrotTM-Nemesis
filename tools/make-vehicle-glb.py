"""Build the lightweight TM facelift display model in the app's GLB coordinates."""
import math
import sys

import bmesh
import bpy

LENGTH, WIDTH, HEIGHT, WHEELBASE = 4.785, 1.900, 1.685, 2.765
FRONT_AXLE, REAR_AXLE = 0.970, 0.970 + WHEELBASE
WHEEL_RADIUS = 0.369

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

palette = {
    'Body': ((0.80, 0.82, 0.85), 0.17, 0.32),
    'Glass': ((0.028, 0.048, 0.068), 0.18, 0.23),
    'Taillight': ((0.50, 0.012, 0.021), 0.18, 0.26),
    'Tire': ((0.018, 0.020, 0.024), 0.00, 0.83),
    'Trim': ((0.032, 0.038, 0.045), 0.05, 0.50),
    'Rim': ((0.54, 0.57, 0.61), 0.46, 0.29),
    'Headlight': ((0.88, 0.92, 0.99), 0.05, 0.24),
    'BlinkerL': ((0.72, 0.22, 0.042), 0.05, 0.28),
    'BlinkerR': ((0.72, 0.22, 0.042), 0.05, 0.28),
}

materials = {}
for name, (color, metallic, roughness) in palette.items():
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    if name in ('Headlight', 'Taillight'):
        shader.inputs['Emission Color'].default_value = (*color, 1)
        shader.inputs['Emission Strength'].default_value = 0.32 if name == 'Headlight' else 0.20
    materials[name] = material

parts = {name: ([], [], []) for name in materials}


def mesh(material, points, faces, smooth=False):
    vertices, polygons, shading = parts[material]
    offset = len(vertices)
    vertices.extend((x, -z, y) for x, y, z in points)
    polygons.extend(tuple(offset + i for i in face) for face in faces)
    shading.extend([smooth] * len(faces))


def surface(material, rows, *, smooth=False, wrap=False, reverse=False, caps=False):
    stride = len(rows[0])
    faces = []
    for row in range(len(rows) - 1):
        for column in range(stride if wrap else stride - 1):
            following = (column + 1) % stride
            face = (row * stride + column, row * stride + following,
                    (row + 1) * stride + following, (row + 1) * stride + column)
            faces.append(face[::-1] if reverse else face)
    if caps:
        faces.extend((tuple(range(stride - 1, -1, -1)),
                      tuple(range((len(rows) - 1) * stride, len(rows) * stride))))
    mesh(material, [point for row in rows for point in row], faces, smooth)


def sample(table, z):
    for first, second in zip(table, table[1:]):
        if z <= second[0]:
            fraction = (z - first[0]) / (second[0] - first[0])
            return tuple(a + (b - a) * fraction for a, b in zip(first[1:], second[1:]))
    return table[-1][1:]


def span(start, end, count):
    return [start + (end - start) * i / (count - 1) for i in range(count)]


def tube(material, points, radius, sides=8):
    from mathutils import Vector

    rows = []
    for i, point in enumerate(points):
        tangent = (Vector(points[min(i + 1, len(points) - 1)]) -
                   Vector(points[max(0, i - 1)])).normalized()
        normal = tangent.cross(Vector((0, 1, 0)))
        if normal.length < 0.1:
            normal = tangent.cross(Vector((1, 0, 0)))
        normal.normalize()
        other = tangent.cross(normal).normalized()
        rows.append([
            tuple(Vector(point) + radius * (normal * math.cos(a) + other * math.sin(a)))
            for a in [2 * math.pi * j / sides for j in range(sides)]
        ])
    surface(material, rows, smooth=True, wrap=True, caps=True)


# Station columns are distance from the nose, outer half-width, shoulder height,
# centre hood/deck height, and rocker height.
body_profile = [
    (0.065, .780, .982, 1.031, .324), (0.105, .816, 1.015, 1.055, .297),
    (.190, .895, 1.041, 1.086, .280), (.330, .925, 1.061, 1.114, .267),
    (.520, .935, 1.082, 1.145, .257), (.790, .949, 1.105, 1.173, .247),
    (1.060, .950, 1.128, 1.206, .239), (1.350, .935, 1.144, 1.221, .233),
    (1.650, .925, 1.147, 1.225, .232), (2.150, .921, 1.153, 1.225, .233),
    (2.760, .923, 1.165, 1.228, .234), (3.230, .936, 1.177, 1.240, .240),
    (3.570, .949, 1.186, 1.250, .246), (3.870, .949, 1.184, 1.242, .251),
    (4.240, .937, 1.158, 1.216, .265), (4.480, .917, 1.121, 1.202, .282),
    (4.645, .873, 1.083, 1.185, .309), (4.736, .784, 1.025, 1.110, .352),
]


def arch(z, rocker):
    distance = min(abs(z - FRONT_AXLE), abs(z - REAR_AXLE))
    radius = .440
    if distance >= radius:
        return rocker
    return max(rocker, WHEEL_RADIUS + math.sqrt(radius**2 - distance**2))


stations = set(row[0] for row in body_profile)
stations.update(span(body_profile[0][0], body_profile[-1][0], 98))
for axle in (FRONT_AXLE, REAR_AXLE):
    stations.update(axle + .440 * math.cos(math.pi * i / 30) for i in range(31))

rings = []
for z in sorted(stations):
    w, shoulder, deck, rocker = sample(body_profile, z)
    lip = arch(z, rocker)
    side = [
        (w * .74, rocker - .019, z), (w * .934, lip + .006, z),
        (w * .983, lip + .028, z), (w, max(lip + .048, shoulder - .25), z),
        (w * .994, shoulder - .075, z), (w * .974, shoulder, z),
        (w * .905, shoulder + (deck - shoulder) * .37, z),
        (w * .674, shoulder + (deck - shoulder) * .79, z),
        (w * .360, deck - .004, z),
    ]
    rings.append([(0, rocker - .022, z), *side, (0, deck, z),
                  *[(-x, y, pz) for x, y, pz in reversed(side)]])
def curve_nose(point):
    x, y, z = point
    taper = max(0, 1 - z / .46)
    return x, y, z + .145 * (abs(x) / .95)**2.4 * taper


surface('Body', [[curve_nose(point) for point in ring] for ring in rings],
        smooth=True, wrap=True, caps=True)

# Roof and pillars. Side glass sits on the same loft, just above the painted skin.
cabin_profile = [
    (1.030, .745, 1.188, .430, 1.206),
    (1.171, .788, 1.196, .593, 1.283),
    (1.405, .818, 1.191, .671, 1.431),
    (1.628, .833, 1.171, .715, 1.568),
    (1.835, .855, 1.158, .748, 1.635),
    (2.112, .860, 1.162, .760, 1.653),
    (2.764, .857, 1.176, .759, 1.654),
    (3.300, .847, 1.189, .746, 1.642),
    (3.775, .825, 1.190, .731, 1.619),
    (4.090, .803, 1.186, .693, 1.590),
    (4.260, .790, 1.181, .665, 1.538),
    (4.456, .773, 1.173, .628, 1.404),
    (4.616, .746, 1.168, .478, 1.226),
    (4.646, .705, 1.156, .360, 1.177),
]


def cabin_side(z, fraction, side=1, lift=0):
    low_x, low_y, high_x, high_y = sample(cabin_profile, z)
    return (side * (low_x + (high_x - low_x) * fraction + lift),
            low_y + (high_y - low_y) * fraction, z)


def cabin_top(z, fraction, lift=0):
    _, _, x, y = sample(cabin_profile, z)
    return (x * fraction, y + .017 * (1 - fraction**2) + lift, z)


cabin_stations = sorted(set(span(1.030, 4.646, 65)) | {row[0] for row in cabin_profile})
surface('Body', [
    [cabin_side(z, 0), cabin_side(z, .5), *[cabin_top(z, u) for u in (1, .65, .3, 0, -.3, -.65, -1)],
     cabin_side(z, .5, -1), cabin_side(z, 0, -1)]
    for z in cabin_stations
], smooth=True, wrap=True, caps=True)

for side in (1, -1):
    for outline in [
        [(1.385, .14, .28), (1.510, .13, .56), (1.735, .12, .86), (1.870, .12, .95),
         (2.330, .12, .95)],
        [(2.386, .12, .95), (3.157, .12, .95), (3.300, .15, .94)],
        [(3.355, .16, .94), (3.635, .17, .93), (3.908, .20, .91), (4.112, .33, .84),
         (4.191, .55, .73)],
    ]:
        rows = [[cabin_side(z, f, side, .009) for f in span(lo, hi, 4)]
                for z in sorted(set(span(outline[0][0], outline[-1][0], 14)) | {s[0] for s in outline}) 
                for lo, hi in [sample(outline, z)]]
        surface('Glass', rows, smooth=True, reverse=(side > 0))
        tube('Rim', [r[0] for r in rows], .008, sides=5)

    tube('Trim', [(side * x, y, z) for x, y, z in
                  [(.584, 1.630, 1.980), (.602, 1.670, 2.125), (.614, 1.671, 3.580),
                   (.610, 1.632, 3.893)]], .014)
    for start, end in ((1.876, 2.122), (2.698, 2.933)):
        tube('Body', [(side * .924, 1.063, start),
                      (side * .938, 1.067, (start + end) / 2),
                      (side * .924, 1.063, end)], .019, sides=8)
    tube('Trim', [(side * .921, .354, 1.420), (side * .930, .324, 1.560),
                  (side * .930, .328, 3.190), (side * .922, .360, 3.282)], .035)
    tube('Rim', [(side * .927, .364, 1.530), (side * .942, .353, 1.685),
                 (side * .943, .354, 3.111), (side * .927, .369, 3.230)], .012)
    for axle in (FRONT_AXLE, REAR_AXLE):
        rows = []
        for angle in span(.05, math.pi - .05, 31):
            z = axle + .439 * math.cos(angle)
            w, _, _, _ = sample(body_profile, z)
            y = WHEEL_RADIUS + .439 * math.sin(angle)
            rows.append([(side * (w * .982 + .005), y - .018, z),
                         (side * (w + .002), y + .020, z),
                         (side * (w * .996 + .003), y + .056, z)])
        surface('Trim', rows, smooth=True, reverse=(side < 0))

    tube('Trim', [(side * .817, 1.218, 1.594), (side * .926, 1.253, 1.584)], .028)
    mirror = [(side * x, y, z) for x, y, z in
              [(.885, 1.256, 1.500), (.990, 1.269, 1.476), (1.056, 1.276, 1.517),
               (1.047, 1.306, 1.600), (.903, 1.298, 1.605)]]
    tube('Body', mirror[1:4], .051)
    tube('Trim', [mirror[0], mirror[1], mirror[2]], .022)

for start, end, width, reverse in ((1.173, 1.818, .918, False),
                                   (4.174, 4.558, .950, False)):
    surface('Glass', [[cabin_top(z, u * width, .009) for u in span(-1, 1, 13)]
                      for z in sorted(set(span(start, end, 21)) |
                                      {r[0] for r in cabin_profile if start < r[0] < end})],
            smooth=True, reverse=reverse)

tube('Body', [cabin_top(4.177, u, .022) for u in span(-1, 1, 18)], .03)
tube('Taillight', [cabin_top(4.201, u, .018) for u in span(-.36, .36, 10)], .009)

# A shallow curved front fascia keeps the main grille and the split T lights
# readable at both the road camera distance and in the settings preview.
def front_z(x):
    return .029 + .107 * (abs(x) / .92)**2.45


def front_patch(material, rows, offset=0):
    surface(material, [[(x, y, front_z(x) + offset) for x in span(-w, w, 32)]
                       for y, w in rows], reverse=True)


front_patch('Rim', [(.497, .543), (.534, .675), (.670, .758), (.816, .812),
                    (.914, .763), (.956, .675)])
front_patch('Trim', [(.519, .550), (.551, .661), (.676, .739), (.810, .793),
                     (.899, .751), (.932, .667)], -.009)
for band, (y, width) in enumerate([(.563, .636), (.625, .673), (.689, .716),
                                  (.751, .738), (.813, .748), (.873, .715)]):
    for x in span(-width, width, 15 + band % 2):
        points = [(x - .039, y + .009), (x - .011, y + .022), (x + .034, y + .008),
                  (x + .035, y - .008), (x + .010, y - .019), (x - .033, y - .007)]
        mesh('Rim', [(u, v, front_z(u) - .020) for u, v in points], [tuple(reversed(range(6)))])
front_patch('Trim', [(.329, .620), (.362, .745), (.444, .773), (.485, .704)], -.012)
front_patch('Rim', [(.309, .589), (.326, .719), (.349, .706)], -.009)
tube('Rim', [(0.066 * math.cos(a), .883 + .035 * math.sin(a), .002)
             for a in span(0, 2 * math.pi, 33)], .006, sides=6)
tube('Rim', [(-.039, .863, .001), (-.018, .900, .001), (.022, .879, .001), (.040, .903, .001)], .008)

for side, blinker in ((-1, 'BlinkerL'), (1, 'BlinkerR')):
    def front_line(points, material, radius, offset=-.018):
        tube(material, [(side * x, y, front_z(x) + offset + z) for x, y, z in points], radius)

    front_line([(.580, 1.001, .021), (.712, 1.012, .021), (.840, 1.028, .057),
                (.908, 1.042, .131)], 'Trim', .033)
    front_line([(.591, 1.006, .011), (.711, 1.016, .011), (.838, 1.036, .044),
                (.904, 1.047, .119)], 'Headlight', .017)
    front_line([(.777, .801, -.018), (.813, .866, -.007), (.844, .933, .018)], 'Trim', .066)
    front_line([(.798, .793, -.064), (.823, .902, -.052), (.842, .967, -.022)], 'Headlight', .021)
    front_line([(.746, .893, -.016), (.774, .923, -.010)], 'Headlight', .018)
    front_line([(.879, .940, .033), (.911, .955, .093)], blinker, .010)
    front_line([(.700, .422, .009), (.817, .439, .033), (.887, .483, .087)], 'Trim', .047)
    front_line([(.784, .460, .011), (.871, .479, .071)], 'Rim', .010)

# Tail lamp bar, reflectors and lower trim.
def rear_z(x):
    return LENGTH - .016 - .22 * (abs(x) / .95)**3


def tail_patch(material, rows, offset=0):
    surface(material, [[(x, y, rear_z(x) + offset) for x in span(-w, w, 32)] 
                       for y, w in rows])


tail_patch('Body', [(.754, .605), (.828, .763), (.937, .796), (1.031, .766)], -.037)
tail_patch('Trim', [(.351, .632), (.394, .746), (.465, .795), (.512, .729)], -.027)
tail_patch('Rim', [(.370, .613), (.397, .675), (.425, .662)], -.010)
tail_patch('Rim', [(.948, .659), (.978, .746)], -.005)
tube('Taillight', [(x, .988, rear_z(x) + .002) for x in span(-.78, .78, 26)], .016)
tube('Rim', [(x, .867, rear_z(x) + .003) for x in span(-.214, .214, 9)], .020)
for side, blinker in ((-1, 'BlinkerL'), (1, 'BlinkerR')):
    tube('Taillight', [(side * x, y, z) for x, y, z in [
        (.671, .994, 4.694), (.754, 1.002, 4.685), (.828, 1.020, 4.623),
        (.894, 1.041, 4.526), (.911, 1.055, 4.439)]], .041)
    tube('Taillight', [(side * .679, .512, 4.694), (side * .762, .521, 4.659),
                      (side * .837, .550, 4.597)], .021)
    tube(blinker, [(side * .725, .479, 4.663), (side * .805, .491, 4.607)], .011)


def wheel_ring(name, side, axle, profile):
    rows = []
    for x, radius in profile:
        rows.append([
            (side * x, WHEEL_RADIUS + radius * math.sin(a), axle + radius * math.cos(a))
            for a in [2 * math.pi * i / 40 for i in range(40)]
        ])
    surface(name, rows, smooth=True, wrap=True, reverse=(side < 0))


for side in (1, -1):
    for axle in (FRONT_AXLE, REAR_AXLE):
        wheel_ring('Tire', side, axle, [
            (.700, .248), (.692, .322), (.719, .353), (.751, .367), (.873, WHEEL_RADIUS),
            (.911, .355), (.935, .327), (.924, .252), (.700, .248),
        ])
        wheel_ring('Trim', side, axle, [(.889, .012), (.889, .252), (.908, .262)])
        wheel_ring('Rim', side, axle, [(.906, .238), (.928, .244), (.925, .263), (.909, .270)])
        wheel_ring('Rim', side, axle, [(.927, .002), (.937, .066), (.929, .091)])
        for i in range(10):
            angle = i * math.pi / 5
            vertices = []
            for x, radius, skew in ((.931, .067, -.22), (.930, .081, .24),
                                     (.922, .251, .090), (.919, .250, -.093)):
                vertices.append((side * x, WHEEL_RADIUS + radius * math.sin(angle + skew),
                                 axle + radius * math.cos(angle + skew)))
            mesh('Rim', vertices, [(0, 1, 2, 3) if side > 0 else (3, 2, 1, 0)])

objects = []
for name, (vertices, faces, shading) in parts.items():
    geometry = bpy.data.meshes.new(name)
    geometry.from_pydata(vertices, [], faces)
    geometry.materials.append(materials[name])
    for polygon, smooth in zip(geometry.polygons, shading):
        polygon.use_smooth = smooth
    if name == 'Body':
        blender_mesh = bmesh.new()
        blender_mesh.from_mesh(geometry)
        bmesh.ops.recalc_face_normals(blender_mesh, faces=list(blender_mesh.faces))
        blender_mesh.to_mesh(geometry)
        blender_mesh.free()
    obj = bpy.data.objects.new(name, geometry)
    bpy.context.collection.objects.link(obj)
    obj.select_set(True)
    objects.append(obj)

bpy.context.view_layer.objects.active = objects[0]
bpy.ops.object.join()
bpy.context.object.name = 'ego_santafe_tm_2021'
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format='GLB', use_selection=True)
