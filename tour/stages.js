// Where to play. The first two are the indoor hall. The others are real places,
// path traced in Blender (tools/stages) and shown here as pictures on light
// geometry, so that a headset pays for a few textures and nothing else.
//   sun     where the top of a person one metre tall throws its shadow
//   light   what the players are lit with: sky, ground, sun, rim and the sun's place
//   perch   where the umpire's feet are
//   air     the recorded place, and how loud
export const stages = [
  { id: 'arena', name: '아레나|Arena' },
  { id: 'cyber', name: '사이버|Cyber' },
  {
    id: 'spring',
    name: '약수터|Mountain spring',
    ink: '#f3f1e6',
    perch: { x: -4.55, y: 1.05, z: -0.02 },
    shadow: { sun: { x: -1.08, z: 0.68, a: 0.3 }, tone: [0.045, 0.036, 0.024] },
    light: { sky: [0xdfeaf2, 1.25], ground: 0x8a7350, sun: [0xffe2b0, 1.9], rim: [0xbfd8c0, 0.8], from: [5.6, 5.2, -3.5] },
    cat: [1.06, 1.0, 0.9],
    air: 0.5,
  },
  {
    id: 'temple',
    name: '산사 앞마당|Mountain temple',
    ink: '#f6f2e4',
    perch: { x: -4.55, y: 1.5, z: 0 },
    shadow: { sun: { x: -0.99, z: -0.89, a: 0.42 }, tone: [0.06, 0.04, 0.03] },
    light: { sky: [0xe6ecf6, 1.2], ground: 0xa58358, sun: [0xffd49a, 2.3], rim: [0xffb27a, 0.6], from: [5.9, 6, 5.3] },
    cat: [1.1, 1.0, 0.86],
    air: 0.5,
  },
  {
    id: 'apartment',
    name: '아파트 공터|Apartment lot',
    ink: '#eceae2',
    perch: { x: -4.62, y: 1.58, z: -0.05 },
    shadow: { tone: [0.012, 0.014, 0.03] },
    light: { sky: [0x9aa6d8, 1.0], ground: 0x7a5f48, sun: [0xffc27c, 1.5], rim: [0xffb46c, 1.4], from: [-6, 6, 4] },
    cat: [0.66, 0.56, 0.56],
    air: 0.55,
  },
  {
    id: 'welfare',
    name: '복지회관|Welfare centre',
    ink: '#f4f6f2',
    perch: { x: -4.6, y: 1.83, z: -0.02 },
    shadow: { sun: { x: 0.69, z: -0.62, a: 0.5 }, tone: [0.02, 0.03, 0.04] },
    light: { sky: [0xe2eefc, 1.35], ground: 0x7d8a72, sun: [0xfff0d6, 2.4], rim: [0xd8e8ff, 0.7], from: [-5.1, 7.3, 4.6] },
    cat: [1.1, 1.07, 1.0],
    air: 0.45,
  },
]
export const outdoors = (i) => (stages[i]?.perch ? stages[i] : null)
