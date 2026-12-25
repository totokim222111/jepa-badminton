"""Turns a finished scene into pictures and light meshes. See kit.py."""
from kit import *

GROUND = dict(x=(-8.2, 8.2), y=(-12.0, 10.6))


def world_points(objs):
    out = []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        m = o.evaluated_get(dg).to_mesh()
        co = np.empty(len(m.vertices) * 3, np.float32)
        m.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        w = np.array(o.matrix_world)
        out.append(co @ w[:3, :3].T + w[:3, 3])
        o.evaluated_get(dg).to_mesh_clear()
    return np.concatenate(out)


def far(name, width=8192, samples=192):
    show_only(('far', 'ground'))
    panorama(name + '-far', width, samples, (0, 400))
    keep(name + '-far')


def ground(name, area=GROUND, px=(3072, 4096), samples=192):
    """Straight down, through the trees, with all their shadows."""
    s = bpy.context.scene
    show_only(('ground',))
    o = camera('ORTHO')
    w, d = area['x'][1] - area['x'][0], area['y'][1] - area['y'][0]
    o.data.ortho_scale = max(w, d)
    o.location = ((area['x'][0] + area['x'][1]) / 2, (area['y'][0] + area['y'][1]) / 2, 60)
    o.rotation_euler = (0, 0, 0)
    s.render.film_transparent = False
    s.render.pixel_aspect_x, s.render.pixel_aspect_y = 1, 1
    # Pixels need not be square on the ground: stretch the frame to fill it.
    k = (w / px[0]) / (d / px[1])
    if k >= 1:
        s.render.pixel_aspect_x = k
        o.data.ortho_scale = w
        o.data.sensor_fit = 'HORIZONTAL'
    else:
        s.render.pixel_aspect_y = 1 / k
        o.data.ortho_scale = d
        o.data.sensor_fit = 'VERTICAL'
    import kit
    # The light changes slowly over the ground and costs a lot. The surface
    # itself is sharp and costs nothing: no other object, no bounces.
    path = CACHE + name + '-ground'
    kit._render(path + '.exr', px[0] // 2, px[1] // 2, samples, ('colour',))
    lit, tone = read(path + '.exr')[0][..., :3], paint(path + '.exr')
    np.save(path + '-light.npy', (lit / np.maximum(tone, 0.004)).astype(np.float16))
    for k in ('far', 'mid', 'near'):
        bpy.data.collections[k].hide_render = True
    was, s.cycles.max_bounces, s.cycles.use_denoising = s.cycles.max_bounces, 0, False
    kit._render(path + '.exr', px[0], px[1], 24, ('colour',))
    np.save(path + '-paint.npy', paint(path + '.exr').astype(np.float16))
    os.remove(path + '.exr')
    s.cycles.max_bounces, s.cycles.use_denoising = was, True
    for k in ('far', 'mid', 'near'):
        bpy.data.collections[k].hide_render = False
    s.render.pixel_aspect_x = s.render.pixel_aspect_y = 1


def _go(name, w, h, samples, passes=()):
    import kit
    kit._render(CACHE + name + '.exr', w, h, samples, passes)
    keep(name)


def cards(name, sharp=1000, side=620, samples=96):
    """One upright picture for each object in `mid`, from the player's eye."""
    s = bpy.context.scene
    show_only(('far', 'ground'))
    s.render.film_transparent = True
    # Whatever stands in front, the ground included, cuts its shape out.
    cut = [o for k in ('far', 'ground') for o in bpy.data.collections[k].objects]
    for o in cut:
        o.is_holdout = True
    groups = {}
    for o in bpy.data.collections['mid'].objects:
        groups.setdefault(o.get('group') or o.name, []).append(o)
    out = []
    for i, (g, objs) in enumerate(groups.items()):
        P = world_points(objs) - np.array(EYE)
        foot = P[P[:, 2] < P[:, 2].min() + 0.4].mean(0)
        a = math.atan2(foot[0], foot[1])
        for _ in range(3):
            c, n = math.cos(a), math.sin(a)
            depth = P[:, 0] * n + P[:, 1] * c
            across = P[:, 0] * c - P[:, 1] * n
            ok = depth > 0.8
            tx, tz = across[ok] / depth[ok], P[ok, 2] / depth[ok]
            l, r = np.quantile(tx, (0.0005, 0.9995))
            a += math.atan((l + r) / 2) * 0.8
        c, n = math.cos(a), math.sin(a)
        depth = P[:, 0] * n + P[:, 1] * c
        ok = depth > 0.8
        tx, tz = (P[ok, 0] * c - P[ok, 1] * n) / depth[ok], P[ok, 2] / depth[ok]
        l, r = max(-1.6, tx.min() - 0.01), min(1.6, tx.max() + 0.01)
        b, t = tz.min() - 0.005, min(2.4, tz.max() + 0.01)
        ahead = abs((a + pi) % (2 * pi) - pi) < math.radians(75)
        k = sharp if ahead else side
        w, h = int((r - l) * k), int((t - b) * k)
        o = camera()
        d = o.data
        d.sensor_fit = 'HORIZONTAL'
        d.angle = 2 * math.atan((r - l) / 2)
        d.shift_x = (l + r) / 2 / (r - l)
        d.shift_y = (b + t) / 2 / (r - l)
        o.rotation_euler = (pi / 2, 0, -a)
        for q in objs:
            q.visible_camera = True
        _go(f'{name}-card{i}', w, h, samples)
        for q in objs:
            q.visible_camera = False
        # The picture stands where the trunk does.
        at = float(np.median(depth[P[:, 2] < P[:, 2].min() + 1.5]))
        out.append(dict(turn=a, depth=at, box=[float(v) for v in (l, r, b, t)], size=[w, h], name=g))
        print('@card', i, g, w, h, 'at %.1f m' % at, flush=True)
    for o in cut:
        o.is_holdout = False
    s.render.film_transparent = False
    json.dump(out, open(CACHE + name + '-cards.json', 'w'))


def slim(objs, budget=18000):
    """The heaviest scans give way first, until all of them fit the budget."""
    n = [sum(len(p.vertices) - 2 for p in q.data.polygons) for q in objs]
    lo, hi = 0, max(n)
    while hi - lo > 1:
        cap = (lo + hi) // 2
        lo, hi = (cap, hi) if sum(min(c, cap) for c in n) <= budget else (lo, cap)
    for q, c in zip(objs, n):
        if c > lo:
            d = q.modifiers.new('slim', 'DECIMATE')
            d.ratio = lo / c
            d.use_collapse_triangulate = True
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    for q, c in zip(objs, n):
        if c > lo:
            m = bpy.data.meshes.new_from_object(q.evaluated_get(dg))
            q.modifiers.clear()
            q.data = m
    print('@slim %d to at most %d each: %s' % (sum(n), lo, sorted(n)[-14:]), flush=True)


def props(name, px=2048, samples=256, weight=None):
    """Join what stands close by, lay it out flat and bake light and colour."""
    s = bpy.context.scene
    show_only(('far', 'mid', 'near', 'ground'))
    objs = list(bpy.data.collections['near'].objects)
    bpy.ops.object.select_all(action='DESELECT')
    dg = bpy.context.evaluated_depsgraph_get()
    done = []
    for o in objs:
        m = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        m.transform(o.matrix_world)
        q = bpy.data.objects.new('p', m)
        bpy.data.collections['near'].objects.link(q)
        done.append(q)
        bpy.data.objects.remove(o)
    slim(done)
    # Scans keep their own layout under one name, so that joining keeps it.
    for q in done:
        for u in list(q.data.uv_layers)[1:]:
            q.data.uv_layers.remove(u)
        if q.data.uv_layers:
            q.data.uv_layers[0].name = 'UVMap'
        q.select_set(True)
    v = bpy.context.view_layer
    v.objects.active = done[0]
    bpy.ops.object.join()
    o = v.objects.active
    o.name = 'props'
    lay = o.data.uv_layers.new(name='bake')
    o.data.uv_layers.active = lay
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, area_weight=0.2)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=3 / px, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    for m in o.data.materials:
        # Original pictures must keep reading the original layout.
        nt = m.node_tree
        for t in [n for n in nt.nodes if n.type == 'TEX_IMAGE' and not n.inputs[0].is_linked]:
            u = nt.nodes.new('ShaderNodeUVMap')
            u.uv_map = 'UVMap'
            nt.links.new(u.outputs[0], t.inputs[0])
    img = bpy.data.images.new('atlas', px, px, float_buffer=True, alpha=True)
    for m in o.data.materials:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = img
        m.node_tree.nodes.active = t
    camera()
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    # What earlier renders left behind would make the bake come out empty.
    s.render.use_persistent_data = False
    b = s.render.bake
    b.use_pass_direct = b.use_pass_indirect = True
    b.margin = 6
    b.view_from = 'ACTIVE_CAMERA'
    bpy.ops.object.bake(type='COMBINED')
    s.cycles.use_denoising = True
    a = np.empty(px * px * 4, np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(px, px, 4)[::-1]
    assert a[..., 3].max() > 0, 'nothing was baked'
    np.save(CACHE + name + '-props.npy', np.concatenate([a, np.zeros((px, px, 2), np.float32)], -1).astype(np.float16))
    m = o.data
    m.calc_loop_triangles()
    n = len(m.loop_triangles)
    tri = np.empty(n * 3, np.int32)
    m.loop_triangles.foreach_get('loops', tri)
    lv = np.empty(len(m.loops), np.int32)
    m.loops.foreach_get('vertex_index', lv)
    co = np.empty(len(m.vertices) * 3, np.float32)
    m.vertices.foreach_get('co', co)
    uv = np.empty(len(m.loops) * 2, np.float32)
    m.uv_layers['bake'].data.foreach_get('uv', uv)
    np.savez(CACHE + name + '-props.npz', co=co.reshape(-1, 3)[lv[tri]], uv=uv.reshape(-1, 2)[tri])
    print('@props', n, 'triangles', flush=True)


def heights(name, height, area=GROUND, n=(17, 23)):
    xs, ys = np.linspace(*area['x'], n[0]), np.linspace(*area['y'], n[1])
    np.savez(CACHE + name + '-ground.npz', x=xs, y=ys, z=np.array([[height(x, y) for x in xs] for y in ys], np.float32))


def bake(name, height, only=None, area=GROUND, fine=True):
    k = 1 if fine else 0.25
    todo = only or ('ground', 'cards', 'far', 'props')
    heights(name, height, area)
    if 'ground' in todo:
        ground(name, area, (int(3072 * (k ** .5)), int(4096 * (k ** .5))), 96 if fine else 48)
    if 'cards' in todo:
        cards(name, 960 if fine else 480, 600 if fine else 300, 64 if fine else 32)
    if 'far' in todo:
        far(name, 6144 if fine else 4096, 72 if fine else 40)
    if 'props' in todo:
        props(name, 2048 if fine else 1024, 144 if fine else 64)
