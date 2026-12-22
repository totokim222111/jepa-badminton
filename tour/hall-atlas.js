// Where each part of the stands sits in the atlas, in pixels from the top.
// Shared by the drawing in tools/arena.mjs and the geometry in tour/hall.js.
export const size = 2048
export const bands = {
  upper: { y: 0, h: 312, rows: 9, pitch: 31, scale: 72 },
  lower: { y: 328, h: 456, rows: 9, pitch: 46, scale: 100 },
  ribbon: { y: 800, h: 96, scale: 120 },
  concourse: { y: 912, h: 216, scale: 110 },
  back: { y: 1144, h: 168, scale: 80 },
  wall: { y: 1328, h: 160, scale: 110 },
  roof: { y: 1504, h: 336, scale: 60 },
  stairs: { y: 1856, h: 128, scale: 116, step: 64 },
}
