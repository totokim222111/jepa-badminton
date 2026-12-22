// Turn a cat into the umpire: upright, facing +x, light enough for a headset,
// and with the height of the collar the head turns on.
//   python tools/cat.py && node tools/umpire.mjs
//   node tools/umpire.mjs <raw.glb> [triangles] [yaw degrees] [height m] [collar 0-1]
import fs from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { dedup, flatten, join, normals, prune, reorder, simplify, weld, transformMesh } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const [raw = '.cache/umpire/sculpt.glb', target = '6000', yaw = '0', tall = '0.72', collar = '0.655'] = process.argv.slice(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(raw),
  root = doc.getRoot()
const count = () => root.listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0)
console.log('raw', Math.round(count()), 'triangles', root.listTextures().map((t) => t.getMimeType() + ' ' + t.getSize()).join(', '))
for (const m of root.listMaterials()) m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null).setDoubleSided(false).setAlphaMode('OPAQUE')
await doc.transform(prune(), dedup(), flatten(), join(), weld())
const ratio = +target / count()
if (ratio < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02 }))
const mesh = root.listMeshes()[0],
  node = root.listNodes().find((n) => n.getMesh())
// Stand it on the seat, centred, `tall` metres high.
const a = (+yaw * Math.PI) / 180,
  turn = [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]
transformMesh(mesh, node.getWorldMatrix())
transformMesh(mesh, turn)
node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
const each = (f) => {
  const v = [0, 0, 0]
  for (const p of mesh.listPrimitives()) {
    const at = p.getAttribute('POSITION')
    for (let i = 0; i < at.getCount(); i++) f(at.getElement(i, v), at, i)
  }
}
const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]
each((v) => v.forEach((x, k) => ((lo[k] = Math.min(lo[k], x)), (hi[k] = Math.max(hi[k], x)))))
const s = +tall / (hi[1] - lo[1])
transformMesh(mesh, [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, (-s * (lo[0] + hi[0])) / 2, -s * lo[1], (-s * (lo[2] + hi[2])) / 2, 1])
// The head turns about the middle of the neck.
const neck = +collar * +tall, ring = []
each((v) => Math.abs(v[1] - neck) < 0.02 && ring.push([v[0], v[2]]))
const mid = [0, 1].map((k) => (Math.min(...ring.map((v) => v[k])) + Math.max(...ring.map((v) => v[k]))) / 2)
// normals() splits every triangle, so only where there are none.
if (mesh.listPrimitives().some((p) => !p.getAttribute('NORMAL'))) await doc.transform(normals(), weld())
await doc.transform(prune())
for (const n of root.listNodes()) if (n.getMesh()) n.setName('Umpire').setExtras({ neck, axis: mid.map((v) => +v.toFixed(4)) })
doc.createExtension(EXTTextureWebP).setRequired(true)
for (const t of root.listTextures()) t.setImage(await sharp(t.getImage()).resize(1024, 1024, { kernel: 'lanczos3' }).webp({ quality: 88 }).toBuffer()).setMimeType('image/webp')
// Plain floats: the shader turns the head in metres, about the collar.
await doc.transform(reorder({ encoder: MeshoptEncoder }))
fs.mkdirSync('assets/umpire', { recursive: true })
await io.write('assets/umpire/cat.glb', doc)
console.log('cat.glb', Math.round(count()), 'triangles', (fs.statSync('assets/umpire/cat.glb').size / 1024).toFixed(0) + ' KB', 'neck', neck.toFixed(3), mid)
