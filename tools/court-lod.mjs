// Offline index-only levels. Never quantize the skin twice or move a vertex.
import { MeshoptSimplifier as meshopt, MeshoptEncoder as encoder } from 'meshoptimizer'
import { skeleton } from './fixture.mjs'
import { cast } from '../tour/game.js'
import { mkdir, writeFile } from 'node:fs/promises'

function reduce(mesh, level) {
  const {
    index,
    attributes: { position, uv, normal, color },
  } = mesh.geometry
  const face = mesh.name.startsWith('Face')
  if (index.count < 3000 || (face && level === 1)) return
  const xyz = new Float32Array(position.count * 3)
  const attr = new Float32Array(position.count * 8)
  for (let i = 0; i < position.count; i++) {
    for (let k = 0; k < 3; k++) {
      xyz[i * 3 + k] = position.getComponent(i, k)
      attr[i * 8 + k] = normal.getComponent(i, k)
      if (color) attr[i * 8 + 5 + k] = color.getComponent(i, k)
    }
    if (uv) {
      attr[i * 8 + 3] = uv.getX(i)
      attr[i * 8 + 4] = uv.getY(i)
    }
  }
  // Jipi shares one material for her eyes and outfit. Preserve all moving
  // facial vertices. Keep UV islands together except on the dense soles.
  const lock = new Uint8Array(position.count)
  const twin = meshopt.generatePositionRemap(xyz, 3)
  const moves = mesh.geometry.morphAttributes.position || []
  const shoes = mesh.name === 'Body__exposed'
  const joints = mesh.geometry.attributes.skinIndex
  const protectedJoint = mesh.skeleton.bones.map((b) =>
    /^J_Bip_(C_(UpperChest|Chest|Spine|Neck)|[LR]_(Hand|(Thumb|Index|Middle|Ring|Little)[123]))$/.test(b.name)
  )
  for (let i = 0; i < twin.length; i++) {
    const j = twin[i]
    if (shoes && position.getY(i) < -0.83) continue
    // Preserve overlapping layers such as the vest trim and suspenders.
    if (protectedJoint[joints.getX(i)]) lock[j] = 1
    if (uv && (uv.getX(i) !== uv.getX(j) || uv.getY(i) !== uv.getY(j))) lock[j] ||= 2
    if (!face && moves.some((m) => m.getX(i) || m.getY(i) || m.getZ(i))) lock[j] = 1
  }
  for (let i = 0; i < twin.length; i++) lock[i] = lock[twin[i]]
  // Keep the full face nearby. Across the net, reserve geometry for the grip.
  const ratio = face
    ? [0, 1, 0.68, 0.58][level]
    : mesh.name.startsWith('Skin_Body')
      ? 0.96
      : [0, 0.76, 0.49, 0.35][level]
  const target = Math.floor((index.count * ratio) / 3) * 3
  const [result] = meshopt.simplifyWithAttributes(
    Uint32Array.from(index.array),
    xyz,
    3,
    attr,
    8,
    [0.006, 0.006, 0.006, 0.12, 0.12, 0.08, 0.08, 0.08],
    lock,
    target,
    [0, 0.0016, 0.004, 0.007][level],
    ['RegularizeLight', 'PreserveFolds', 'Permissive']
  )
  if (result.length >= index.count || !result.length) return
  return result
}

export async function writeCourtLevels(dir) {
  await Promise.all([meshopt.ready, encoder.ready, mkdir(dir, { recursive: true })])
  for (const [id, name] of cast.entries()) {
    const scene = await skeleton(id)
    const chunks = [],
      totals = [0, 0, 0, 0]
    let mesh = 0
    scene.traverse((o) => {
      if (!o.isMesh) return
      const count = o.geometry.index.count
      totals[0] += count / 3
      for (let level = 1; level <= 3; level++) {
        const reduced = reduce(o, level)
        totals[level] += (reduced?.length ?? count) / 3
        if (!reduced) continue
        const bytes = encoder.encodeIndexBuffer(
          new Uint8Array(reduced.buffer, reduced.byteOffset, reduced.byteLength),
          reduced.length,
          4
        )
        chunks.push(
          Buffer.from(new Uint32Array([mesh, count, level, reduced.length, bytes.length]).buffer),
          bytes
        )
      }
      mesh++
    })
    await writeFile(dir + '/' + name + '.bin', Buffer.concat(chunks))
    console.log(name, 'triangles (full/near/far/pressure)', ...totals)
  }
}
