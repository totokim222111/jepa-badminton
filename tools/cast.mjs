// Optional rebuild from the user's ai-character-sheets final game releases.
import { bakeKit } from './atlas.mjs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune, dedup, textureCompress, simplifyPrimitive, meshopt, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const hash = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const report = process.argv[3] ? JSON.parse(fs.readFileSync('docs/models.json', 'utf8')) : {}
for (const id of ['chatjip', 'gemhwang', 'claude']) {
  if (process.argv[3] && id !== process.argv[3]) continue
  const source = id + '-game-' + (id === 'chatjip' ? 'no-jacket-' : '') + 'final.glb'
  const path = process.argv[2] + '/' + id + '/game/' + source
  const doc = await io.read(path),
    root = doc.getRoot()
  for (const a of root.listAnimations()) {
    a.listChannels().forEach((c) => c.dispose())
    a.listSamplers().forEach((c) => c.dispose())
    a.dispose()
  }
  delete root.getAsset().extras
  for (const n of [...root.listNodes(), ...root.listMaterials(), ...root.listSkins()]) n.setExtras({})
  for (const n of root.listNodes()) {
    if (/Folio|Flask|spear/i.test(n.getName()) && n.getMesh()) n.dispose()
    else n.setWeights([])
  }
  for (const m of root.listMeshes()) {
    const names = m.getExtras().targetNames || []
    const keep = names
      .map((n, i) => (/^(blink|aa|ih|ou|ee|oh|fun|joy|sorrow|angry|eyeWide)$/.test(n) ? i : -1))
      .filter((i) => i >= 0)
    for (const p of m.listPrimitives()) {
      p.listTargets().forEach((t, i) => {
        if (!keep.includes(i)) p.removeTarget(t)
      })
      p.setAttribute('TANGENT', null)
    }
    m.setExtras(keep.length ? { targetNames: keep.map((i) => names[i]) } : {}).setWeights(keep.map(() => 0))
  }
  for (const m of root.listMaterials()) {
    for (const ext of m.listExtensions()) m.setExtension(ext.extensionName, null)
    m.setMetallicRoughnessTexture(null).setNormalTexture(null).setOcclusionTexture(null)
  }
  await doc.transform(prune())
  if (id !== 'chatjip') {
    await doc.transform(dedup(), weld())
    for (const m of root.listMeshes()) {
      // This small primitive includes both articulated hands. A generic
      // silhouette simplifier removes the loops around the finger joints.
      if (m.getName() === 'Face' || m.getName() === 'Body__exposed') continue
      // Gem's right loafer has unique UVs for nearly every triangle.
      // Account for texture coordinates while simplifying its dense sole.
      if (id === 'gemhwang' && m.getName() === 'loafer_r') {
        for (const p of m.listPrimitives()) {
          const uv = p.getAttribute('TEXCOORD_0').getArray()
          const simplifier = {
            ...MeshoptSimplifier,
            simplify: (indices, xyz, stride, target, error) =>
              MeshoptSimplifier.simplifyWithAttributes(
                indices,
                xyz,
                stride,
                uv,
                2,
                [0.025, 0.025],
                null,
                target,
                error,
                ['Permissive', 'PreserveFolds']
              ),
          }
          simplifyPrimitive(p, { simplifier, ratio: 0.47, error: 0.02, lockBorder: false })
        }
        continue
      }
      const ratio = /loafer/.test(m.getName()) ? 0.11 : id === 'claude' ? 0.15 : 0.24
      for (const p of m.listPrimitives())
        if (p.getIndices()?.getCount() > 900)
          simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error: 0.009, lockBorder: false })
    }
    await doc.transform(
      prune(),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [768, 768], quality: 93 })
    )
    await bakeKit(doc)
  }
  await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }), prune())
  const out = 'assets/models/' + id + '.glb'
  await io.write(out, doc)
  const check = (await io.read(out)).getRoot(),
    ps = check.listMeshes().flatMap((m) => m.listPrimitives())
  report[id] = {
    source,
    original: hash(path),
    bytes: fs.statSync(out).size,
    hash: hash(out),
    tris: ps.reduce((n, p) => n + p.getIndices().getCount() / 3, 0),
    draws: ps.length,
    joints: check.listSkins()[0].listJoints().length,
  }
  console.log(id, report[id])
}
fs.writeFileSync('docs/models.json', JSON.stringify(report, null, 2))
