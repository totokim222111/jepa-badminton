import sharp from 'sharp'
import { joinPrimitives } from '@gltf-transform/functions'
export async function bakeKit(doc) {
  const root = doc.getRoot(),
    buf = root.listBuffers()[0],
    icons = [],
    groups = new Map()
  let owner
  const cell = 384,
    dim = cell * 4,
    pad = 8
  const atlas = doc.createTexture('Club kit').setMimeType('image/webp')
  for (const node of root.listNodes()) {
    const m = node.getMesh()
    if (!m || !node.getSkin() || m.getName() === 'Face') continue
    for (const prim of m.listPrimitives()) {
      const mat = prim.getMaterial()
      if (mat.getAlphaMode() === 'BLEND' || prim.listTargets().length) continue
      owner ??= node
      const image = mat.getBaseColorTexture(),
        uv = prim.getAttribute('TEXCOORD_0')
      let slot = 0,
        wrap = false
      if (image && uv) {
        wrap = uv.getMin([]).some((x) => x < -0.002) || uv.getMax([]).some((x) => x > 1.002)
        if (!wrap) {
          if (!icons.includes(image)) icons.push(image)
          slot = icons.indexOf(image) + 1
        }
      }
      if (slot >= 16) throw Error('texture budget')
      const kind = wrap ? image : atlas
      if (!groups.has(kind))
        groups.set(kind, {
          list: [],
          mat: doc
            .createMaterial('Outfit')
            .setDoubleSided(true)
            .setAlphaMode('MASK')
            .setAlphaCutoff(0.42)
            .setBaseColorTexture(kind),
        })
      const group = groups.get(kind)
      const color = mat.getBaseColorFactor(),
        old = prim.getAttribute('COLOR_0'),
        n = prim.getAttribute('POSITION').getCount()
      const colors = new Uint8Array(n * 4),
        coords = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) {
        const c = old ? old.getElement(i, []) : [1, 1, 1, 1]
        for (let j = 0; j < 4; j++)
          colors[i * 4 + j] = Math.round(Math.min(255, (c[j] ?? 1) * 255 * color[j]))
        const u = uv ? uv.getElement(i, []) : [0.5, 0.5]
        coords[i * 2] = wrap ? u[0] : ((slot % 4) * cell + pad + u[0] * (cell - pad * 2)) / dim
        coords[i * 2 + 1] = wrap ? u[1] : (Math.floor(slot / 4) * cell + pad + u[1] * (cell - pad * 2)) / dim
      }
      prim
        .setMaterial(group.mat)
        .setAttribute(
          'COLOR_0',
          doc.createAccessor('', buf).setType('VEC4').setArray(colors).setNormalized(true)
        )
      prim.setAttribute('TEXCOORD_0', doc.createAccessor('', buf).setType('VEC2').setArray(coords))
      for (const k of ['TEXCOORD_1', 'JOINTS_1', 'WEIGHTS_1']) prim.setAttribute(k, null)
      group.list.push(prim)
    }
  }
  const layers = []
  for (let i = 0; i < icons.length; i++) {
    const input = await sharp(icons[i].getImage())
      .resize(cell - 2 * pad, cell - 2 * pad, { fit: 'fill' })
      .extend({ top: pad, left: pad, right: pad, bottom: pad, extendWith: 'copy' })
      .png()
      .toBuffer()
    layers.push({ input, left: ((i + 1) % 4) * cell, top: Math.floor((i + 1) / 4) * cell })
  }
  atlas.setImage(
    await sharp({ create: { width: dim, height: dim, channels: 4, background: '#ffffff' } })
      .composite(layers)
      .webp({ quality: 91 })
      .toBuffer()
  )
  for (const { list } of groups.values()) {
    const joined = joinPrimitives(list, { skipValidation: true })
    for (const p of list) p.dispose()
    owner.getMesh().addPrimitive(joined)
  }
  for (const n of root.listNodes()) if (n.getMesh() && !n.getMesh().listPrimitives().length) n.dispose()
}
