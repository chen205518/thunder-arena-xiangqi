import bpy
import math
import os
import random
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MODEL_DIR = os.path.join(ROOT, 'public', 'models')
TEXTURE_DIR = os.path.join(ROOT, 'assets', 'textures')
BLEND_DIR = os.path.join(ROOT, 'assets', 'blender')
os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(TEXTURE_DIR, exist_ok=True)
os.makedirs(BLEND_DIR, exist_ok=True)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for material in list(bpy.data.materials):
    bpy.data.materials.remove(material)

random.seed(24)

def create_wood_image(name, top=False):
    size = 512
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size
    rng = np.random.default_rng(12 if top else 18)
    if top:
        radius = np.sqrt((x - 0.43) ** 2 + (y - 0.56) ** 2)
        rings = np.sin(radius * 155 + np.sin(y * 17) * 1.8) * 0.022
        fibers = np.sin(x * 62 + np.sin(y * 11) * 2.5) * 0.012
        grain = rings + fibers
        base = np.array([0.84, 0.70, 0.48], dtype=np.float32)
    else:
        wave = np.sin(x * 92 + np.sin(y * 8) * 3.2) * 0.028
        fine = np.sin(x * 310 + y * 7) * 0.012
        broad = np.sin(x * 21 + np.sin(y * 4)) * 0.025
        grain = wave + fine + broad
        base = np.array([0.77, 0.59, 0.35], dtype=np.float32)
    noise = (rng.random((size, size), dtype=np.float32) - 0.5) * 0.018
    pixels = np.ones((size, size, 4), dtype=np.float32)
    pixels[:, :, :3] = np.clip(base + grain[:, :, None] + noise[:, :, None], 0, 1)
    image = bpy.data.images.new(name, width=size, height=size, alpha=True)
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = os.path.join(TEXTURE_DIR, name + '.png')
    image.file_format = 'PNG'
    image.save()
    return image

side_image = create_wood_image('boxwood-side')
top_image = create_wood_image('boxwood-top', True)

def wood_material(name, image):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    principled = nodes.get('Principled BSDF')
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = image
    material.node_tree.links.new(texture.outputs['Color'], principled.inputs['Base Color'])
    principled.inputs['Roughness'].default_value = 0.3
    principled.inputs['Coat Weight'].default_value = 0.28
    principled.inputs['Coat Roughness'].default_value = 0.24
    return material

side_mat = wood_material('Boxwood long grain', side_image)
top_mat = wood_material('Boxwood end grain', top_image)
red_mat = bpy.data.materials.new('Cinnabar engraved lacquer')
red_mat.diffuse_color = (0.18, 0.005, 0.009, 1)
red_mat.use_nodes = True
red_bsdf = red_mat.node_tree.nodes.get('Principled BSDF')
red_bsdf.inputs['Base Color'].default_value = (0.18, 0.005, 0.009, 1)
red_bsdf.inputs['Roughness'].default_value = 0.27
red_bsdf.inputs['Coat Weight'].default_value = 0.35
black_mat = bpy.data.materials.new('Ink engraved lacquer')
black_mat.diffuse_color = (0.003, 0.002, 0.001, 1)
black_mat.use_nodes = True
black_bsdf = black_mat.node_tree.nodes.get('Principled BSDF')
black_bsdf.inputs['Base Color'].default_value = (0.003, 0.002, 0.001, 1)
black_bsdf.inputs['Roughness'].default_value = 0.3
black_bsdf.inputs['Coat Weight'].default_value = 0.3

font = bpy.data.fonts.load('C:/Windows/Fonts/simkai.ttf')
profile = [
    (0.355, 0.0), (0.397, 0.009), (0.429, 0.025), (0.444, 0.05),
    (0.447, 0.085), (0.447, 0.195), (0.441, 0.225), (0.425, 0.25),
    (0.397, 0.269), (0.375, 0.277), (0.363, 0.278), (0.353, 0.27),
    (0.342, 0.271), (0.335, 0.281),
]
segments = 96

def create_body():
    vertices = []
    uvs = []
    for radius, z in profile:
        for i in range(segments):
            angle = 2 * math.pi * i / segments
            vertices.append((radius * math.cos(angle), radius * math.sin(angle), z))
            uvs.append((i / segments, z / profile[-1][1]))
    faces = []
    face_uvs = []
    material_indices = []
    for ring in range(len(profile) - 1):
        for i in range(segments):
            j = (i + 1) % segments
            faces.append((ring * segments + i, ring * segments + j, (ring + 1) * segments + j, (ring + 1) * segments + i))
            face_uvs.append((uvs[ring * segments + i], ((i + 1) / segments, uvs[ring * segments + i][1]), ((i + 1) / segments, uvs[(ring + 1) * segments + i][1]), uvs[(ring + 1) * segments + i]))
            material_indices.append(0)
    top_start = len(vertices)
    top_radius, top_z = profile[-1]
    for i in range(segments):
        angle = 2 * math.pi * i / segments
        x, y = top_radius * math.cos(angle), top_radius * math.sin(angle)
        vertices.append((x, y, top_z))
        uvs.append((x / (top_radius * 2) + 0.5, y / (top_radius * 2) + 0.5))
    bottom_center = len(vertices)
    vertices.append((0, 0, 0))
    uvs.append((0.5, 0.5))
    top_center = len(vertices)
    vertices.append((0, 0, top_z))
    uvs.append((0.5, 0.5))
    for i in range(segments):
        j = (i + 1) % segments
        faces.append((bottom_center, j, i))
        face_uvs.append(((0.5, 0.5), uvs[j], uvs[i]))
        material_indices.append(0)
        faces.append((top_center, top_start + i, top_start + j))
        face_uvs.append((uvs[top_center], uvs[top_start + i], uvs[top_start + j]))
        material_indices.append(1)
    mesh = bpy.data.meshes.new('Turned boxwood mesh')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    uv_layer = mesh.uv_layers.new(name='Wood UV')
    for polygon, coords, material_index in zip(mesh.polygons, face_uvs, material_indices):
        polygon.material_index = material_index
        polygon.use_smooth = len(polygon.vertices) == 4
        for loop_index, uv in zip(polygon.loop_indices, coords):
            uv_layer.data[loop_index].uv = uv
    body = bpy.data.objects.new('Hand-turned boxwood', mesh)
    bpy.context.collection.objects.link(body)
    body.data.materials.append(side_mat)
    body.data.materials.append(top_mat)
    return body

def text_mesh(name, char, z, extrude, material=None):
    curve = bpy.data.curves.new(name, 'FONT')
    curve.body = char
    curve.font = font
    curve.align_x = 'CENTER'
    curve.align_y = 'CENTER'
    curve.size = 0.59
    curve.offset = 0.006
    curve.space_character = 1.0
    curve.extrude = extrude
    curve.bevel_depth = 0.0008
    curve.bevel_resolution = 1
    curve.resolution_u = 7
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.location = (0, -0.005, z)
    if material:
        obj.data.materials.append(material)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object

characters = {
    'general': ('帅', '将'), 'advisor': ('仕', '士'), 'elephant': ('相', '象'),
    'horse': ('马', '馬'), 'chariot': ('车', '車'), 'cannon': ('炮', '砲'),
    'soldier': ('兵', '卒'),
}
roots = []
for color_index, color in enumerate(['red', 'black']):
    for type_index, (piece_type, names) in enumerate(characters.items()):
        root = bpy.data.objects.new(f'{color}_{piece_type}', None)
        bpy.context.collection.objects.link(root)
        body = create_body()
        body.parent = root
        cutter = text_mesh('Engraving cutter', names[color_index], 0.259, 0.04)
        cutter.parent = root
        bpy.ops.object.select_all(action='DESELECT')
        body.select_set(True)
        bpy.context.view_layer.objects.active = body
        boolean = body.modifiers.new('Recessed Chinese character', 'BOOLEAN')
        boolean.operation = 'DIFFERENCE'
        boolean.solver = 'EXACT'
        boolean.use_self = True
        boolean.object = cutter
        bpy.ops.object.modifier_apply(modifier=boolean.name)
        bpy.data.objects.remove(cutter, do_unlink=True)
        for polygon in body.data.polygons:
            if len(polygon.vertices) <= 4:
                polygon.use_smooth = True
        inlay = text_mesh('Recessed lacquer', names[color_index], 0.2815, 0.0015, red_mat if color == 'red' else black_mat)
        inlay.parent = root
        root['piece_type'] = piece_type
        root['color'] = color
        roots.append(root)

bpy.ops.object.select_all(action='DESELECT')
for root in roots:
    root.select_set(True)
    for child in root.children:
        child.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(MODEL_DIR, 'boxwood-pieces.glb'),
    export_format='GLB', use_selection=True, export_apply=True,
    export_yup=True, export_materials='EXPORT', export_extras=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
)

for index, root in enumerate(roots):
    root.location = ((index % 7 - 3) * 1.18, (index // 7 - 0.5) * 1.35, 0)

floor_mat = bpy.data.materials.new('Preview warm plaster')
floor_mat.diffuse_color = (0.18, 0.105, 0.065, 1)
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.012))
floor = bpy.context.object
floor.data.materials.append(floor_mat)
bpy.ops.object.camera_add(location=(0, -5, 14))
camera = bpy.context.object
camera.rotation_euler = (Vector((0, 0, 0.1)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 9.4
bpy.context.scene.camera = camera
for location, energy, size, color in [
    ((-3, -4, 8), 1300, 7, (1.0, 0.83, 0.65)),
    ((4, 2, 6), 950, 6, (1.0, 0.95, 0.83)),
]:
    bpy.ops.object.light_add(type='AREA', location=location)
    light = bpy.context.object
    light.data.energy = energy
    light.data.shape = 'DISK'
    light.data.size = size
    light.data.color = color
    light.rotation_euler = (Vector((0, 0, 0)) - light.location).to_track_quat('-Z', 'Y').to_euler()
scene = bpy.context.scene
scene.world.color = (0.22, 0.16, 0.12)
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 1600
scene.render.resolution_y = 700
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = os.path.join(ROOT, 'wood-pieces-preview.png')
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'wood-pieces.blend'))
bpy.ops.render.render(write_still=True)
print('WOOD_PIECES_COMPLETE')
