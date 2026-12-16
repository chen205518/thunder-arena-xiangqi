import bpy
import math
import os
import random
import numpy as np
from mathutils import Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'public', 'models')
ASSETS = os.path.join(ROOT, 'assets', 'textures')
BLEND_DIR = os.path.join(ROOT, 'assets', 'blender')
os.makedirs(OUT, exist_ok=True)
os.makedirs(ASSETS, exist_ok=True)
os.makedirs(BLEND_DIR, exist_ok=True)
random.seed(47)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for material in list(bpy.data.materials):
    bpy.data.materials.remove(material)

font = bpy.data.fonts.load('C:/Windows/Fonts/simkai.ttf')

def rgba(hex_color):
    value = hex_color.lstrip('#')
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1,)

def paint_texture(name, color, variation=0.09):
    size = 384
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size
    rng = np.random.default_rng(sum(map(ord, name)) % 1000)
    broad = np.sin(x * 13 + np.sin(y * 9) * 2) * np.cos(y * 15 - x * 3) * variation
    middle = np.sin(x * 49 + y * 31) * np.sin(y * 57 - x * 12) * variation * 0.45
    flecks = (rng.random((size, size), dtype=np.float32) - 0.5) * variation * 0.65
    base = np.array(rgba(color)[:3], dtype=np.float32)
    pixels = np.ones((size, size, 4), dtype=np.float32)
    pixels[:, :, :3] = np.clip(base + (broad + middle + flecks)[:, :, None], 0, 1)
    image = bpy.data.images.new(name, width=size, height=size, alpha=True)
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = os.path.join(ASSETS, name + '.png')
    image.file_format = 'PNG'
    image.save()
    return image

def material(name, color, roughness=0.75, metallic=0, variation=0.07, alpha=1, emission=0):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    nodes = result.node_tree.nodes
    bsdf = nodes.get('Principled BSDF')
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = paint_texture(name + '-paint', color, variation)
    result.node_tree.links.new(texture.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Alpha'].default_value = alpha
    if emission:
        bsdf.inputs['Emission Color'].default_value = rgba(color)
        bsdf.inputs['Emission Strength'].default_value = emission
    if alpha < 1:
        result.surface_render_method = 'DITHERED'
    return result

slate = material('Ink washed blue slate', '#405e61', 0.9, variation=0.12)
slate_light = material('Mist on slate edges', '#65807a', 0.92, variation=0.1)
sandstone = material('Ochre weathered stone', '#a88a5e', 0.94, variation=0.11)
sand_light = material('Warm stone highlights', '#c2a878', 0.9, variation=0.08)
pale_stone = material('Pale river pebbles', '#b5b6a0', 0.88, variation=0.07)
wood = material('Aged warm boat wood', '#806044', 0.72, variation=0.1)
wood_light = material('Worn wooden edges', '#b08a5b', 0.7, variation=0.08)
bark = material('Ink brown curved bark', '#4d4032', 0.96, variation=0.08)
leaf_mats = [material('Lotus leaf ' + str(i), color, 0.78, variation=0.07) for i, color in enumerate(['#728b62', '#8fa572', '#a4b67c'])]
petal_mats = [material('Silk petal ' + str(i), color, 0.62, variation=0.05) for i, color in enumerate(['#df8f91', '#efb1aa', '#f4ccba', '#d87582'])]
gold = material('Brushed antique gold', '#bd9257', 0.38, metallic=0.48, variation=0.035)
line_mat = material('Inlaid umber gold grid', '#8f7147', 0.48, metallic=0.15, variation=0.025)
text_mat = material('River calligraphy', '#786143', 0.72, variation=0.02)
board_mat = material('Translucent jade water mirror', '#d7dcc1', 0.34, metallic=0.04, variation=0.035, alpha=0.72)
river_mat = material('River shallow water', '#91b4a4', 0.3, variation=0.04, alpha=0.4)
light_mat = material('Lotus lantern glow', '#ffd19a', 0.4, variation=0.02, emission=1.8)
rock_paint = bpy.data.materials.new('Continuous ink and ochre rock wash')
rock_paint.use_nodes = True
rock_bsdf = rock_paint.node_tree.nodes.get('Principled BSDF')
rock_bsdf.inputs['Roughness'].default_value = 0.92
rock_color = rock_paint.node_tree.nodes.new('ShaderNodeVertexColor')
rock_color.layer_name = 'RockPaint'
rock_paint.node_tree.links.new(rock_color.outputs['Color'], rock_bsdf.inputs['Base Color'])

asset_objects = []

def register(obj):
    asset_objects.append(obj)
    return obj

def uv_project(obj):
    if obj.type != 'MESH':
        return
    layer = obj.data.uv_layers.active or obj.data.uv_layers.new(name='Paint UV')
    for polygon in obj.data.polygons:
        for loop_index in polygon.loop_indices:
            co = obj.data.vertices[obj.data.loops[loop_index].vertex_index].co
            layer.data[loop_index].uv = (co.x * 0.42 + 0.5, co.y * 0.42 + 0.5)

def assign(obj, mat):
    obj.data.materials.append(mat)
    uv_project(obj)
    return obj

def cube(name, location, scale, mat, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        modifier = obj.modifiers.new('Soft worn edges', 'BEVEL')
        modifier.width = bevel
        modifier.segments = 3
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    assign(obj, mat)
    return register(obj)

sphere_meshes = {}

def sphere(name, location, scale, mat, segments=16, rings=10):
    key = (segments, rings, mat.name)
    if key not in sphere_meshes:
        vertices = []
        coords = []
        faces = []
        for ring in range(rings + 1):
            phi = math.pi * ring / rings
            for segment in range(segments):
                theta = math.tau * segment / segments
                vertices.append((math.sin(phi) * math.cos(theta), math.sin(phi) * math.sin(theta), math.cos(phi)))
                coords.append((segment / segments, ring / rings))
        for ring in range(rings):
            for segment in range(segments):
                nxt = (segment + 1) % segments
                faces.append((ring * segments + segment, ring * segments + nxt, (ring + 1) * segments + nxt, (ring + 1) * segments + segment))
        data = bpy.data.meshes.new(name + ' shared mesh')
        data.from_pydata(vertices, [], faces)
        data.update()
        data.materials.append(mat)
        layer = data.uv_layers.new(name='Paint UV')
        for polygon in data.polygons:
            polygon.use_smooth = True
            for loop_index in polygon.loop_indices:
                layer.data[loop_index].uv = coords[data.loops[loop_index].vertex_index]
        sphere_meshes[key] = data
    obj = bpy.data.objects.new(name, sphere_meshes[key])
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.scale = scale
    return register(obj)

def curve(name, points, radius, mat, resolution=2):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.resolution_u = 12
    data.bevel_depth = radius
    data.bevel_resolution = resolution
    spline = data.splines.new('BEZIER')
    spline.bezier_points.add(len(points) - 1)
    for point, co in zip(spline.bezier_points, points):
        point.co = co
        point.handle_left_type = 'AUTO'
        point.handle_right_type = 'AUTO'
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    obj = bpy.context.object
    uv_project(obj)
    return register(obj)

def rock(name, location, scale, seed):
    rng = random.Random(seed)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1, location=location)
    obj = bpy.context.object
    obj.name = name
    for vertex in obj.data.vertices:
        co = vertex.co
        n = noise.noise_vector(co * 2.2 + Vector((seed * 0.17, 1.7, 3.1)))
        detail = noise.noise_vector(co * 5.7 + Vector((2.4, seed * 0.07, 1.2)))
        co += n * rng.uniform(0.18, 0.38) + detail * 0.07
        co.x *= scale[0] * (1 + co.z * 0.09)
        co.y *= scale[1] * (1 + co.z * 0.07)
        co.z *= scale[2]
    obj.data.update()
    obj.data.materials.append(rock_paint)
    obj.rotation_euler.z = rng.uniform(-0.45, 0.45)
    colors = obj.data.color_attributes.new(name='RockPaint', type='FLOAT_COLOR', domain='POINT')
    dark = rgba('#405e61')[:3]
    light = rgba('#ae9062')[:3]
    def linear(channel):
        return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4
    for vertex in obj.data.vertices:
        height = vertex.co.z / (scale[2] * 2) + 0.5
        wash = noise.noise(vertex.co * 3.4 + Vector((seed * 0.1, 0, 0))) * 0.22
        amount = max(0, min(1, (height - 0.28) * 1.35 + wash))
        tint = tuple(linear(dark[i] * (1 - amount) + light[i] * amount) for i in range(3))
        colors.data[vertex.index].color = tint + (1,)
    for polygon in obj.data.polygons:
        polygon.use_smooth = False
        polygon.material_index = 0
    uv_project(obj)
    return register(obj)

def rock_island(x, y, size, seed):
    for i in range(8):
        angle = i * 2.399
        radius = (i / 8) ** 0.5 * size
        rock('Layered ink stone', (x + math.cos(angle) * radius, y + math.sin(angle) * radius, -0.15 + random.random() * 0.35),
             (0.65 + random.random() * 0.65, 0.55 + random.random() * 0.7, 0.7 + random.random() * 1.4), seed + i)
    for i in range(5):
        sphere('Flat ochre shore slab', (x + (random.random() - 0.5) * size * 2, y + (random.random() - 0.5) * size * 1.6, -0.28 + i * 0.04),
               (0.8 + random.random() * 0.6, 0.55 + random.random() * 0.5, 0.15), sandstone, 12, 8)

cube('Thin floating water mirror', (0, 0, 0.16), (10.15, 11.15, 0.18), board_mat, 0.13)
for x in [-5.06, 5.06]:
    curve('Fine bronze side inlay', [(x, -5.5, 0.265), (x, 0, 0.265), (x, 5.5, 0.265)], 0.018, gold)
for y in [-5.56, 5.56]:
    curve('Fine bronze end inlay', [(-5.0, y, 0.265), (0, y, 0.265), (5.0, y, 0.265)], 0.018, gold)
cube('Actual shallow Chu Han river', (0, 0, 0.257), (10.0, 1.05, 0.012), river_mat, 0.02)

step = 1.05

def grid_line(x1, row1, x2, row2, radius=0.012):
    return curve('Inlaid chess grid', [(x1, -(row1 - 4.5) * step, 0.272), (x2, -(row2 - 4.5) * step, 0.272)], radius, line_mat, 1)

for row in range(10):
    grid_line(-4 * step, row, 4 * step, row)
for col in range(9):
    x = (col - 4) * step
    if col in [0, 8]:
        grid_line(x, 0, x, 9)
    else:
        grid_line(x, 0, x, 4)
        grid_line(x, 5, x, 9)
for top in [0, 7]:
    grid_line(-step, top, step, top + 2)
    grid_line(step, top, -step, top + 2)
marks = [(2, 1), (2, 7), (7, 1), (7, 7)] + [(r, c) for r in [3, 6] for c in [0, 2, 4, 6, 8]]
for row, col in marks:
    x, y = (col - 4) * step, -(row - 4.5) * step
    for side in [-1, 1]:
        if (col == 0 and side < 0) or (col == 8 and side > 0):
            continue
        for vertical in [-1, 1]:
            curve('Position corner mark', [(x + side * 0.07, y + vertical * 0.18, 0.274), (x + side * 0.07, y + vertical * 0.07, 0.274), (x + side * 0.18, y + vertical * 0.07, 0.274)], 0.008, line_mat, 1)
for i in range(7):
    y = -0.38 + i * 0.125
    points = [(x, y + math.sin(x * 2.2 + i) * 0.025, 0.27) for x in np.linspace(-4.7, 4.7, 16)]
    curve('Fine river ripple inlay', points, 0.004, river_mat, 1)

def text(name, body, location, size, mat, rotation=0):
    data = bpy.data.curves.new(name, 'FONT')
    data.body = body
    data.font = font
    data.align_x = 'CENTER'
    data.align_y = 'CENTER'
    data.size = size
    data.extrude = 0.001
    data.resolution_u = 6
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler.z = rotation
    obj.data.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    obj = bpy.context.object
    uv_project(obj)
    return register(obj)

text('Chu river calligraphy', '楚 河', (-2.1, 0, 0.28), 0.48, text_mat)
text('Han border calligraphy', '漢 界', (2.1, 0, 0.28), 0.48, text_mat)
text('Original realm seal', '枫 涟 · 莲 境', (0, 0, 0.28), 0.18, text_mat)

rock_island(-6.25, -3.65, 1.15, 10)
rock_island(6.75, 1.5, 1.15, 30)
rock_island(-6.0, 5.25, 0.85, 50)
rock_island(6.35, -5.0, 0.75, 70)
for i in range(13):
    rock('Distant ink mountain', (-10 + i * 1.65, 8.7 + random.random() * 1.2, 0.25),
         (1.3 + random.random(), 0.8 + random.random() * 0.8, 1.4 + random.random() * 2.0), 100 + i)
for i in range(10):
    sphere('Back pond stepping stone', (-4.3 + i * 0.9, 6.38 + math.sin(i * 0.8) * 0.25, -0.26),
           (0.52, 0.38 + random.random() * 0.12, 0.14), pale_stone, 16, 8)

def flower(x, y, z, size, pink=True):
    petals = []
    for i in range(5):
        angle = i * math.tau / 5
        petal = sphere('Hand painted blossom petal', (x + math.cos(angle) * size * 0.42, y + math.sin(angle) * size * 0.42, z),
                       (size * 0.5, size * 0.23, size * 0.14), petal_mats[(i + int(x * 4)) % len(petal_mats)] if pink else petal_mats[2], 8, 6)
        petal.rotation_euler.z = angle
        petals.append(petal)
    sphere('Blossom honey center', (x, y, z + size * 0.06), (size * 0.2, size * 0.2, size * 0.15), gold, 8, 6)

def tree(x, y, flip=1, large=1):
    curve('Gnarled ink tree trunk', [(x, y, 0), (x - 0.35 * flip, y + 0.12, 0.9 * large), (x + 0.22 * flip, y - 0.12, 1.65 * large), (x - 0.18 * flip, y + 0.2, 2.45 * large), (x + 0.08 * flip, y + 0.15, 3.15 * large)], 0.17 * large, bark)
    tips = [(-1.6, 2.6, 0.2), (1.45, 3.0, -0.25), (-0.7, 3.75, 0.1), (1.8, 2.1, 0.55), (-1.9, 1.8, -0.5), (0.5, 3.45, -0.65)]
    for index, (dx, dz, dy) in enumerate(tips):
        end = (x + dx * flip * large, y + dy * large, dz * large)
        middle = (x + dx * 0.45 * flip * large, y + dy * 0.5 * large, dz * 0.63 * large)
        curve('Flowering curved branch', [(x, y, 1.2 * large), middle, end], 0.065 * large, bark)
        for twig in range(3):
            twig_end = (end[0] + random.uniform(-0.65, 0.65) * large, end[1] + random.uniform(-0.5, 0.5) * large, end[2] + random.uniform(-0.1, 0.5) * large)
            curve('Fine flowering twig', [middle, end, twig_end], 0.022 * large, bark, 1)
            for j in range(9):
                flower(twig_end[0] + random.uniform(-0.48, 0.48) * large,
                       twig_end[1] + random.uniform(-0.42, 0.42) * large,
                       twig_end[2] + random.uniform(-0.2, 0.25) * large,
                       random.uniform(0.13, 0.22) * large)

tree(6.85, 1.5, -1, 0.98)
tree(-6.2, -3.7, 1, 0.78)

boat = sphere('Wooden boat lower hull', (-6.1, 3.65, -0.2), (0.72, 1.65, 0.25), wood, 24, 12)
for side in [-1, 1]:
    curve('Boat raised gunwale', [(-6.1 + side * 0.15, 2.1, 0.05), (-6.1 + side * 0.68, 3.4, 0.18), (-6.1 + side * 0.55, 4.65, 0.22), (-6.1 + side * 0.1, 5.15, 0.12)], 0.055, wood_light)
for i in range(7):
    cube('Boat seat and plank', (-6.1, 2.55 + i * 0.36, 0.06), (1.1 - abs(i - 3) * 0.12, 0.12, 0.07), wood_light, 0.02)
curve('Wooden oar', [(-5.75, 3.0, 0.25), (-5.2, 4.25, 0.12), (-4.9, 4.8, -0.18)], 0.035, wood)

for i in range(55):
    if i < 32:
        x = random.uniform(5.5, 8.2)
        y = random.uniform(-5.8, 6.1)
    else:
        x = random.uniform(-8.0, -5.5)
        y = random.uniform(-5.5, 5.8)
    radius = random.uniform(0.18, 0.44)
    vertices = [(x, y, -0.4)]
    for j in range(25):
        angle = 0.17 + (math.tau - 0.34) * j / 24
        vertices.append((x + math.cos(angle) * radius, y + math.sin(angle) * radius, -0.4 + math.sin(angle * 3) * 0.014))
    faces = [(0, j + 1, j + 2) for j in range(24)]
    data = bpy.data.meshes.new('Notched lotus pad mesh')
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new('Watercolor lotus pad', data)
    bpy.context.collection.objects.link(obj)
    assign(obj, leaf_mats[i % 3])
    register(obj)
    if i % 4 == 0:
        for layer in range(2):
            for p in range(9):
                angle = p * math.tau / 9 + layer * 0.25
                petal = sphere('Lotus silk petal', (x + math.cos(angle) * (0.14 - layer * 0.035), y + math.sin(angle) * (0.14 - layer * 0.035), -0.22 + layer * 0.08),
                               (0.09, 0.22, 0.055), petal_mats[(i + p) % 3], 10, 6)
                petal.rotation_euler = (0.35, 0.25, angle)
        sphere('Lotus golden heart', (x, y, -0.1), (0.1, 0.1, 0.07), light_mat if i % 12 == 0 else gold, 10, 6)
for i in range(24):
    x = random.choice([-1, 1]) * random.uniform(5.6, 7.8)
    y = random.uniform(-5.6, 5.8)
    for j in range(3):
        curve('Water reed', [(x, y, -0.42), (x + random.uniform(-0.12, 0.12), y + random.uniform(-0.1, 0.1), 0.05 + random.random() * 0.35)], 0.012, leaf_mats[0], 1)

bpy.ops.object.select_all(action='DESELECT')
mesh_assets = [obj for obj in asset_objects if obj.name in bpy.data.objects and obj.type == 'MESH']
for obj in mesh_assets:
    obj.select_set(True)
bpy.context.view_layer.objects.active = mesh_assets[0]
bpy.ops.object.join()
merged_asset = bpy.context.object
merged_asset.name = 'Original painted lotus realm'
bpy.ops.object.select_all(action='DESELECT')
merged_asset.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'lotus-realm.glb'), export_format='GLB', use_selection=True,
                          export_apply=True, export_yup=True, export_materials='EXPORT',
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)

water_mat = material('Preview watercolor pond', '#9db9aa', 0.28, variation=0.04)
preview_water = cube('Preview water', (0, 0, -0.53), (200, 200, 0.08), water_mat)
floor_mat = material('Preview distant cream', '#dfd2b5', 0.95, variation=0.03)
cube('Preview distant ground', (0, 0, -0.7), (200, 200, 0.1), floor_mat)
bpy.ops.object.camera_add(location=(10.5, -18.5, 15.5))
camera = bpy.context.object
camera.rotation_euler = (Vector((0, 0, 0.4)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera.data.lens = 48
bpy.context.scene.camera = camera
for location, energy, size, color in [((-6, -4, 13), 1800, 9, (1, .85, .67)), ((5, 5, 10), 1200, 8, (.86, .93, 1))]:
    bpy.ops.object.light_add(type='AREA', location=location)
    lamp = bpy.context.object
    lamp.data.energy = energy
    lamp.data.shape = 'DISK'
    lamp.data.size = size
    lamp.data.color = color
    lamp.rotation_euler = (Vector((0, 0, 0)) - lamp.location).to_track_quat('-Z', 'Y').to_euler()
scene = bpy.context.scene
scene.world.color = (0.65, 0.58, 0.46)
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 1600
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = os.path.join(ROOT, 'lotus-realm-preview.png')
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'lotus-realm.blend'))
bpy.ops.render.render(write_still=True)
print('LOTUS_REALM_COMPLETE')
