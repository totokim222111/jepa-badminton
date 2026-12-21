import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { cast } from '../tour/game.js'

// Node does not decode GPU textures. Drop only material/image data from
// the in-memory test asset so the same skin indices, weights and binds load.
export async function skeleton(id) {
  const input = readFileSync(new URL('../assets/models/' + cast[id] + '.glb', import.meta.url))
  const end = 20 + input.readUInt32LE(12)
  const json = JSON.parse(input.subarray(20, end))
  for (const m of json.meshes) for (const p of m.primitives) delete p.material
  for (const key of ['materials', 'images', 'textures', 'samplers']) delete json[key]
  const data = Buffer.from(JSON.stringify(json)),
    size = Math.ceil(data.length / 4) * 4
  const copy = Buffer.concat([
    input.subarray(0, 20),
    data,
    Buffer.alloc(size - data.length, 32),
    input.subarray(end),
  ])
  copy.writeUInt32LE(size, 12)
  copy.writeUInt32LE(copy.length, 8)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  return (await loader.parseAsync(copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength), ''))
    .scene
}
