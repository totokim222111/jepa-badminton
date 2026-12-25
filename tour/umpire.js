import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// The cat in the umpire's chair. It follows the shuttle with its head, turns to
// whoever won the point, and otherwise watches the player. One draw call: the
// vertices above the collar turn in the shader.
export const seat = { x: -4.36, y: 2.03, z: 0 }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export function gaze(from, to) {
  const x = to.x - from.x,
    y = to.y - from.y,
    z = to.z - from.z
  // Facing +x, across the court. Positive yaw looks towards the player's end.
  return { yaw: clamp(Math.atan2(z, Math.max(0.05, x)), -1.25, 1.25), nod: clamp(Math.atan2(y, Math.hypot(x, z)), -0.5, 0.35) }
}
// The collar's height and centre come with the model, from tools/umpire.mjs.
export async function loadUmpire() {
  const { scene } = await new GLTFLoader().loadAsync('/assets/umpire/cat.glb')
  let cat
  scene.traverse((o) => {
    if (o.isMesh) cat = o
  })
  cat.geometry.computeBoundingBox()
  return cat
}
export function umpire(source) {
  const { neck, axis } = source.userData
  const turn = { value: new T.Vector2() },
    breath = { value: 0 }
  const material = new T.MeshBasicMaterial({ map: source.material.map })
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { turn, breath, pivot: { value: new T.Vector3(axis[0], neck, axis[1]) } })
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 turn; uniform float breath; uniform vec3 pivot; varying float lit;
        vec3 look(vec3 v,float k){
          float a=turn.y*k,b=-turn.x*k;
          v=vec3(v.x*cos(a)-v.y*sin(a),v.x*sin(a)+v.y*cos(a),v.z);
          return vec3(v.x*cos(b)+v.z*sin(b),v.y,-v.x*sin(b)+v.z*cos(b));
        }`
      )
      .replace(
        '#include <begin_vertex>',
        `float k=smoothstep(pivot.y-.018,pivot.y+.018,position.y);
        vec3 transformed=pivot+look(position-pivot,k);
        transformed.xz+=normal.xz*breath*(1.-k)*smoothstep(0.,pivot.y,position.y);
        vec3 bent=look(normal,k);
        // Floodlights above and the bright court in front.
        lit=.56+.34*max(0.,bent.y)+.2*max(0.,bent.x)+.08*bent.z;`
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float lit;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=lit;')
  }
  material.customProgramCacheKey = () => 'umpire'
  const mesh = new T.Mesh(source.geometry, material)
  mesh.name = 'Umpire'
  mesh.position.set(seat.x, seat.y, seat.z)
  const head = new T.Vector3(seat.x, seat.y + neck + 0.12, 0)
  let time = 0
  return {
    mesh,
    turn: turn.value,
    // Outdoors the cat takes the nearest rock, lantern or vending machine.
    sit(stage) {
      const p = stage?.perch || seat
      mesh.position.set(p.x, p.y, p.z)
      head.set(p.x, p.y + neck + 0.12, p.z)
      material.color.fromArray(stage?.cat || [1, 1, 1])
    },
    update(dt, game, player) {
      time += dt
      breath.value = 0.0035 * Math.sin(time * 1.9)
      const at =
        game?.phase === 'flight'
          ? game.ball
          : game?.phase === 'point' && game.t > 0.35
            ? game.winner
              ? { x: 0, y: 1.4, z: -3.5 }
              : player
            : player
      const { yaw, nod } = gaze(head, at)
      // Quick on the shuttle, unhurried otherwise.
      const ease = 1 - Math.exp(-dt * (game?.phase === 'flight' ? 13 : 3.5))
      turn.value.x += (yaw - turn.value.x) * ease
      turn.value.y += (nod - turn.value.y) * ease
    },
  }
}
