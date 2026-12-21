import { BufferAttribute } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Share the full mesh with the lobby. Switch only the triangle index buffer,
// never the skeleton, morph textures, UVs, grip or collision geometry.
export async function courtLevels(scene, bytes) {
  await MeshoptDecoder.ready
  const view = new DataView(bytes),
    meshes = []
  scene.traverse((o) => {
    if (o.isMesh) meshes.push({ g: o.geometry, indices: [o.geometry.index] })
  })
  let cursor = 0
  function word() {
    cursor += 4
    return view.getUint32(cursor - 4, true)
  }
  while (cursor < view.byteLength) {
    const mesh = meshes[word()],
      count = word(),
      level = word(),
      n = word(),
      length = word()
    if (!mesh || mesh.g.index.count !== count || level < 1 || level > 3 || !n || n > count || n % 3)
      throw Error('Court data does not match rig')
    const indices = new Uint16Array(n)
    MeshoptDecoder.decodeIndexBuffer(
      new Uint8Array(indices.buffer),
      n,
      2,
      new Uint8Array(bytes, cursor, length)
    )
    for (const i of indices) if (i >= mesh.g.attributes.position.count) throw Error('Invalid triangle')
    mesh.indices[level] = new BufferAttribute(indices, 1)
    cursor += length
  }
  let current = 0
  return (level) => {
    if (level === current) return
    for (const { g, indices } of meshes) g.setIndex(indices[level] || indices[0])
    current = level
  }
}

export function loadLevels(scene, name) {
  return fetch('/assets/court/' + name + '.bin')
    .then((r) => {
      if (!r.ok) throw Error('Court data unavailable')
      return r.arrayBuffer()
    })
    .then((bytes) => courtLevels(scene, bytes))
    .catch(() => () => {}) // Intact full-detail models remain playable offline.
}
