// Downloads the scans listed in assets.json from the OpenWorld Asset Library,
// checks them against the catalogue and unpacks them for Blender.
//   node tools/stages/fetch.mjs [group ...]
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'

const root = '.cache/stages/',
  list = JSON.parse(fs.readFileSync('tools/stages/assets.json', 'utf8')),
  groups = process.argv.slice(2),
  buckets = ['cc0', 'kogl1', 'cc-by']
fs.mkdirSync(root + 'dl', { recursive: true })
fs.mkdirSync(root + 'src', { recursive: true })
const known = new Map()
for (const b of buckets) {
  const file = root + `cat-${b}.json`
  if (!fs.existsSync(file)) fs.writeFileSync(file, await (await fetch(list.library + b + '/main/catalog.json')).text())
  for (const a of JSON.parse(fs.readFileSync(file, 'utf8')).assets) known.set(a.asset_id, a)
}
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const ids = Object.entries(list).flatMap(([k, v]) => (Array.isArray(v) && (!groups.length || groups.includes(k)) ? v : []))
const queue = [...new Set(ids)]
async function work() {
  for (let id; (id = queue.shift()); ) {
    const out = root + `src/${id}.glb`,
      raw = root + `dl/${id}.glb`
    if (fs.existsSync(out)) continue
    const web = known.get(id)?.variants.WEB
    if (!web) throw Error('not in the library: ' + id)
    if (!fs.existsSync(raw)) {
      const r = await fetch(web.download_url)
      if (!r.ok) throw Error(id + ' ' + r.status)
      const bytes = Buffer.from(await r.arrayBuffer())
      if (createHash('sha256').update(bytes).digest('hex') !== web.checksum) throw Error('checksum: ' + id)
      fs.writeFileSync(raw, bytes)
    }
    const doc = await io.read(raw)
    for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization/i.test(e.extensionName)) e.dispose()
    // Blender reads plain floats.
    for (const mesh of doc.getRoot().listMeshes())
      for (const p of mesh.listPrimitives())
        for (const s of p.listSemantics()) {
          const a = p.getAttribute(s),
            n = a.getCount(),
            k = a.getElementSize(),
            v = new Float32Array(n * k),
            el = []
          if (a.getComponentType() === 5126 || /JOINTS/.test(s)) continue
          for (let i = 0; i < n; i++) v.set(a.getElement(i, el), i * k)
          a.setNormalized(false).setArray(v)
        }
    await io.write(out, doc)
    console.log(id, (fs.statSync(out).size / 1e6).toFixed(1) + ' MB')
  }
}
await Promise.all(Array.from({ length: 6 }, work))
