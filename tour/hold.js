import { Vector3, Matrix4, Quaternion } from 'three'

const V = Vector3
// The shaft runs diagonally from the heel of the palm towards the gap
// between the index and thumb. Distances are hand-local millimetres.
// Curl triples are MCP/PIP/DIP flexion in degrees, followed by splay.
// Each set was fitted against the skinned surface of the final game GLB.
const fits = [
  {
    anchor: [50.8, -29.48, 4, 0.175],
    curl: [
      [46.84, 43.32, 48.32, 5.9],
      [50.23, 57.18, 45.15, 0.98],
      [53.71, 49.62, 37.83, -0.7],
      [52.66, 41.36, 36.11, -2],
    ],
    thumb: [
      [0.417, -0.818, -0.435],
      [0.88, -0.268, 0.387],
      [0.658, 0.083, 0.749],
    ],
  },
  {
    anchor: [59, -26.92, 5, 0.153],
    curl: [
      [44.26, 49.62, 48.5, 5.9],
      [48.5, 62.22, 47.87, 0.97],
      [52.05, 54.07, 42.32, -0.7],
      [50.07, 46.4, 40.27, -2],
    ],
    thumb: [
      [0.589, -0.737, -0.4],
      [0.907, -0.201, 0.376],
      [0.659, 0.06, 0.751],
    ],
  },
  {
    anchor: [63.67, -29.07, 5, 0.159],
    curl: [
      [47.74, 54.69, 50.67, 5.9],
      [50.48, 69.18, 46.64, 0.97],
      [55.12, 58.89, 42.03, -0.7],
      [53.58, 49.83, 41.31, -2],
    ],
    thumb: [
      [0.583, -0.727, -0.43],
      [0.902, -0.173, 0.4],
      [0.676, 0.062, 0.735],
    ],
  },
]
export function makeHold(B, id) {
  const {
    anchor: [x, y, z, slant],
    curl,
    thumb,
  } = fits[id]
  const pivot = new V(x, y, z).multiplyScalar(0.001)
  const shaft = new V(slant, 0.02, -1).normalize()
  const across = new V(1, 0, 0).addScaledVector(shaft, -shaft.x).normalize()
  const inverse = new Quaternion()
    .setFromRotationMatrix(new Matrix4().makeBasis(across, shaft, new V().crossVectors(across, shaft)))
    .invert()
  const rad = Math.PI / 180
  const fingers = ['Index', 'Middle', 'Ring', 'Little']
  for (const [i, finger] of fingers.entries()) {
    const pose = curl[i]
    for (let k = 0; k < 3; k++) {
      const joint = B['R_' + finger + (k + 1)]
      if (!k) joint.rotateY(pose[3] * rad)
      joint.rotateZ(-pose[k] * rad)
      joint.rest.copy(joint.quaternion)
    }
  }
  // Oppose the thumb. Each target points along its own phalanx, in
  // palm space, including the thumb's diagonal bind pose.
  const parent = new Quaternion()
  for (let i = 0; i < 3; i++) {
    const joint = B['R_Thumb' + (i + 1)]
    const local = i === 2 ? new V(0.8, 0, -0.6) : B['R_Thumb' + (i + 2)].position.clone().normalize()
    const dir = new V(...thumb[i]).normalize().applyQuaternion(parent.clone().invert())
    joint.quaternion.setFromUnitVectors(local, dir)
    parent.multiply(joint.quaternion)
    joint.rest.copy(joint.quaternion)
  }
  return { pivot, across, inverse }
}
