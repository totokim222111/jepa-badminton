// Draw the stands as one SVG, then bake it for the headset.
//   node tools/arena.mjs [--svg-only]
// Every band tiles sideways across the full width, so tour/hall.js can wrap a
// whole arena with one texture and one draw call. Sizes are pixels per metre
// as seen from the court, about twice what a Quest 2 can resolve there.
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { bands, size } from '../tour/hall-atlas.js'

const lcg = (s) => () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296
const r = lcg(26)
const pick = (list) => list[Math.floor(r() * list.length)]
const f = (n) => String(Math.round(n * 10) / 10)
const mix = (a, b, t) => {
  const v = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const x = v(a), y = v(b)
  return '#' + x.map((c, i) => Math.round(c + (y[i] - c) * t).toString(16).padStart(2, '0')).join('')
}
const out = []
const put = (s) => out.push(s)
// Anything crossing the right edge appears again at the left one.
function wrap(x, half, draw) {
  draw(x)
  if (x + half > size) draw(x - size)
  if (x - half < 0) draw(x + size)
}
const night = '#070d1c'
const shirts = ['#1c2a4c', '#24365f', '#131b30', '#2c3f66', '#39496b', '#4d5c7c', '#66748f', '#73819b', '#121626', '#7a2332', '#9b2c38', '#1d4a5c', '#256070', '#343b58', '#443a63']
const skins = ['#a9826f', '#9a7462', '#b48d79', '#80604f', '#6b4d40']
const hairs = ['#0d0f18', '#14131b', '#1f1714', '#2b1d17', '#0f1524', '#3a2a22']
const lime = '#cdff43'

// One spectator, bust upwards. `u` is a metre in pixels, `dim` the distance.
function person(x, y, u, dim, detail) {
  const shirt = mix(pick(shirts), night, dim), skin = mix(pick(skins), night, dim * 0.92), hair = mix(pick(hairs), night, dim * 0.6)
  const w = u * (0.205 + 0.035 * r()), lean = (r() - 0.5) * u * 0.06, turn = (r() - 0.5) * 2
  const hx = x + lean, hy = y - u * (0.155 + 0.03 * r()), hw = u * 0.083, hh = u * 0.112
  const light = mix(shirt, '#a9c8ff', 0.3), shade = mix(shirt, night, 0.45)
  let s = `<path d="M${f(x - w)} ${f(y + u * 0.62)}C${f(x - w * 1.08)} ${f(y + u * 0.2)} ${f(x - w * 1.02)} ${f(y + u * 0.055)} ${f(x - w * 0.62)} ${f(y + u * 0.02)}L${f(hx - hw * 0.5)} ${f(y - u * 0.035)}H${f(hx + hw * 0.5)}L${f(x + w * 0.62)} ${f(y + u * 0.02)}C${f(x + w * 1.02)} ${f(y + u * 0.055)} ${f(x + w * 1.08)} ${f(y + u * 0.2)} ${f(x + w)} ${f(y + u * 0.62)}Z" fill="${shirt}"/>`
  // Floodlight on the shoulders, shadow under the chin and down one side.
  s += `<path d="M${f(x - w * 0.97)} ${f(y + u * 0.12)}C${f(x - w * 0.95)} ${f(y + u * 0.06)} ${f(x - w * 0.85)} ${f(y + u * 0.04)} ${f(x - w * 0.6)} ${f(y + u * 0.026)}L${f(hx - hw * 0.7)} ${f(y - u * 0.02)}M${f(hx + hw * 0.7)} ${f(y - u * 0.02)}L${f(x + w * 0.6)} ${f(y + u * 0.026)}C${f(x + w * 0.85)} ${f(y + u * 0.04)} ${f(x + w * 0.95)} ${f(y + u * 0.06)} ${f(x + w * 0.97)} ${f(y + u * 0.12)}" fill="none" stroke="${light}" stroke-width="${f(u * 0.022)}" stroke-linecap="round"/>`
  if (detail) {
    s += `<path d="M${f(hx - hw * 0.8)} ${f(y)}Q${f(hx)} ${f(y + u * 0.09)} ${f(hx + hw * 0.8)} ${f(y)}L${f(hx + hw * 0.4)} ${f(y - u * 0.04)}H${f(hx - hw * 0.4)}Z" fill="${shade}"/>`
    const cut = r()
    if (cut < 0.22) s += `<path d="M${f(x)} ${f(y + u * 0.04)}V${f(y + u * 0.6)}" stroke="${shade}" stroke-width="${f(u * 0.018)}"/>`
    else if (cut < 0.36) s += `<path d="M${f(x - w * 0.98)} ${f(y + u * 0.2)}H${f(x + w * 0.98)}V${f(y + u * 0.27)}H${f(x - w * 0.98)}Z" fill="${light}" opacity=".7"/>`
  }
  s += `<path d="M${f(hx - hw * 0.45)} ${f(hy + hh * 0.5)}V${f(y)}Q${f(hx)} ${f(y + u * 0.035)} ${f(hx + hw * 0.45)} ${f(y)}V${f(hy + hh * 0.5)}Z" fill="${mix(skin, night, 0.38)}"/>`
  const style = r()
  if (style > 0.62 && style < 0.86)
    s += `<path d="M${f(hx - hw * 1.35)} ${f(y + u * (style > 0.75 ? 0.09 : 0.0))}C${f(hx - hw * 1.5)} ${f(hy - hh * 1.5)} ${f(hx + hw * 1.5)} ${f(hy - hh * 1.5)} ${f(hx + hw * 1.35)} ${f(y + u * (style > 0.75 ? 0.09 : 0.0))}Z" fill="${hair}"/>`
  s += `<ellipse cx="${f(hx)}" cy="${f(hy)}" rx="${f(hw)}" ry="${f(hh)}" fill="${skin}"/>`
  // The side of the face away from the lights.
  s += `<path d="M${f(hx + turn * hw * 0.3)} ${f(hy - hh)}A${f(hw)} ${f(hh)} 0 0 ${turn > 0 ? 0 : 1} ${f(hx)} ${f(hy + hh)}A${f(hw * 2)} ${f(hh * 1.2)} 0 0 ${turn > 0 ? 1 : 0} ${f(hx + turn * hw * 0.3)} ${f(hy - hh)}Z" fill="${night}" opacity=".26"/>`
  if (detail) {
    const e = hw * 0.4, ex = hx + turn * hw * 0.16, ink = mix(skin, '#05070f', 0.75)
    s += `<path d="M${f(ex - e)} ${f(hy + hh * 0.05)}h.01M${f(ex + e)} ${f(hy + hh * 0.05)}h.01" stroke="${ink}" stroke-width="${f(u * 0.024)}" stroke-linecap="round"/><path d="M${f(ex - e * 0.55)} ${f(hy + hh * 0.52)}Q${f(ex)} ${f(hy + hh * (0.5 + 0.22 * r()))} ${f(ex + e * 0.55)} ${f(hy + hh * 0.52)}" stroke="${ink}" stroke-width="${f(u * 0.013)}" fill="none"/>`
  }
  if (style < 0.86)
    s += `<path d="M${f(hx - hw * 1.08)} ${f(hy + hh * 0.1)}C${f(hx - hw * 1.25)} ${f(hy - hh * 1.35)} ${f(hx + hw * 1.25)} ${f(hy - hh * 1.35)} ${f(hx + hw * 1.08)} ${f(hy + hh * 0.1)}C${f(hx + hw * 0.8)} ${f(hy - hh * 0.55)} ${f(hx + turn * hw * 0.5)} ${f(hy - hh * 0.6)} ${f(hx - hw * 1.08)} ${f(hy + hh * 0.1)}Z" fill="${hair}"/>`
  else {
    const cap = mix(pick(['#8b99b3', '#2a55b8', '#a02a37', '#10182c']), night, dim)
    s += `<path d="M${f(hx - hw * 1.1)} ${f(hy - hh * 0.25)}C${f(hx - hw * 1.1)} ${f(hy - hh * 1.4)} ${f(hx + hw * 1.1)} ${f(hy - hh * 1.4)} ${f(hx + hw * 1.1)} ${f(hy - hh * 0.25)}Q${f(hx + turn * hw)} ${f(hy - hh * 0.02)} ${f(hx - hw * 1.1)} ${f(hy - hh * 0.25)}Z" fill="${cap}"/>`
  }
  s += `<path d="M${f(hx - hw * 0.7)} ${f(hy - hh * 0.82)}Q${f(hx)} ${f(hy - hh * 1.22)} ${f(hx + hw * 0.7)} ${f(hy - hh * 0.82)}" stroke="#86a9e8" stroke-width="${f(u * 0.014)}" fill="none" opacity="${f(0.75 * (1 - dim))}" stroke-linecap="round"/>`
  // What the hands are doing.
  const act = r(), arm = `stroke="${mix(shirt, '#8fb0f0', 0.1)}" stroke-width="${f(u * 0.075)}" fill="none" stroke-linecap="round" stroke-linejoin="round"`, hand = (a, b) => `<circle cx="${f(a)}" cy="${f(b)}" r="${f(u * 0.042)}" fill="${skin}"/>`
  if (act < 0.17) {
    const cy = y + u * 0.13
    s += `<path d="M${f(x - w * 0.9)} ${f(y + u * 0.3)}L${f(x - u * 0.03)} ${f(cy + u * 0.03)}M${f(x + w * 0.9)} ${f(y + u * 0.3)}L${f(x + u * 0.03)} ${f(cy + u * 0.03)}" ${arm}/>` + hand(x - u * 0.022, cy) + hand(x + u * 0.022, cy)
  } else if (act < 0.225) {
    const up = y - u * (0.3 + 0.08 * r())
    s += `<path d="M${f(x - w * 0.85)} ${f(y + u * 0.1)}L${f(x - w * 1.25)} ${f(y - u * 0.12)}L${f(x - w * 1.0)} ${f(up)}M${f(x + w * 0.85)} ${f(y + u * 0.1)}L${f(x + w * 1.25)} ${f(y - u * 0.12)}L${f(x + w * 1.0)} ${f(up)}" ${arm}/>` + hand(x - w, up - u * 0.03) + hand(x + w, up - u * 0.03)
  } else if (act < 0.27) {
    const px = x + w * 0.5, py = y - u * 0.03
    s += `<path d="M${f(x + w * 0.9)} ${f(y + u * 0.32)}L${f(px)} ${f(py + u * 0.06)}" ${arm}/>` + hand(px, py + u * 0.03) + `<rect x="${f(px - u * 0.034)}" y="${f(py - u * 0.09)}" width="${f(u * 0.068)}" height="${f(u * 0.115)}" rx="${f(u * 0.012)}" fill="${mix('#9cc9ff', night, dim * 0.6)}"/>`
  } else if (act < 0.31) {
    const px = x - w * 1.02, py = y - u * 0.2
    s += `<path d="M${f(x - w * 0.8)} ${f(y + u * 0.16)}L${f(px)} ${f(py + u * 0.03)}" ${arm}/><path d="M${f(px)} ${f(py - u * 0.02)}l${f(-u * 0.05)} ${f(-u * 0.17)}" stroke="${mix(lime, night, dim * 0.55)}" stroke-width="${f(u * 0.036)}" stroke-linecap="round"/>` + hand(px, py)
  }
  return s
}
function crowd({ y, h, rows, pitch, scale, dim, detail }) {
  const band = `<svg x="0" y="${y}" width="${size}" height="${h}" viewBox="0 0 ${size} ${h}" overflow="hidden"><rect width="${size}" height="${h}" fill="${night}"/>`
  put(band)
  const seat = scale * 0.52, n = Math.round(size / seat), step = size / n
  for (let k = rows - 1; k >= 0; k--) {
    // The front row is at the bottom of the band. Rows further up are dimmer.
    const line = h - (k + 1) * pitch + pitch * 0.42, far = dim[0] + ((dim[1] - dim[0]) * k) / (rows - 1)
    put(`<rect x="0" y="${f(line + scale * 0.02)}" width="${size}" height="${f(pitch * 1.9)}" fill="${mix('#0d1730', night, far)}"/>`)
    const empty = [], people = []
    for (let i = 0; i < n; i++) {
      const x = (i + (k % 2) * 0.5 + 0.25) * step + (r() - 0.5) * step * 0.16
      const back = mix('#1b3a86', night, 0.25 + far * 0.6)
      wrap(x, step, (x) => empty.push(`<rect x="${f(x - step * 0.43)}" y="${f(line - scale * 0.06)}" width="${f(step * 0.86)}" height="${f(scale * 0.5)}" rx="${f(scale * 0.06)}" fill="${back}"/><rect x="${f(x - step * 0.36)}" y="${f(line - scale * 0.05)}" width="${f(step * 0.72)}" height="${f(scale * 0.018)}" fill="${mix(back, '#9fc0ff', 0.35)}"/>`))
      if (r() < 0.075) continue
      let first
      wrap(x, step, (x) => {
        // Same person on both edges: draw once at the origin and move it.
        first ??= person(0, line + (r() - 0.5) * scale * 0.05, scale, far, detail)
        people.push(`<g transform="translate(${f(x)} 0)">${first}</g>`)
      })
    }
    put(empty.join('') + people.join(''))
  }
  put('</svg>')
}
const shuttleMark = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}"><path d="M-.5-.62h.27L-.02.3h-.1zM-.13-.7h.27L.05.3h-.1zM.24-.62h.27L.12.3h-.1z"/><circle cx="0" cy=".5" r=".17"/></g>`

crowd({ ...bands.upper, dim: [0.3, 0.66], detail: false })
crowd({ ...bands.lower, dim: [0.1, 0.44], detail: true })
{
  // LED ribbon on the front of the upper tier.
  const { y, h } = bands.ribbon, words = ['JEPA BADMINTON', 'WORLD MODEL OPEN / 26', 'JEPA BADMINTON', 'READ THE PLAYER'], w = size / words.length
  put(`<rect y="${y}" width="${size}" height="${h}" fill="#0a1531"/><rect y="${y + 14}" width="${size}" height="${h - 30}" fill="url(#led)"/>`)
  put(`<rect y="${y}" width="${size}" height="5" fill="#46608f"/><rect y="${y + 5}" width="${size}" height="3" fill="#1a2747"/><rect y="${y + h - 12}" width="${size}" height="12" fill="#050a17"/>`)
  words.forEach((word, i) => {
    const x = w * (i + 0.5), c = i % 2 ? '#dce9ff' : lime
    put(`<text x="${x + 14}" y="${y + 62}" text-anchor="middle" font-family="Barlow" font-style="italic" font-weight="600" font-size="42" letter-spacing="3" fill="${c}">${word}</text>`)
    put(shuttleMark(w * i + 26, y + 46, 34, i % 2 ? '#3f74ff' : lime))
  })
}
{
  // The walkway under the balcony: doors, exit signs, people on their way.
  const { y, h, scale } = bands.concourse, floor = y + h
  put(`<rect y="${y}" width="${size}" height="${h}" fill="#0a1222"/><rect y="${y}" width="${size}" height="${h * 0.42}" fill="url(#under)"/>`)
  for (let x = 0; x < size; x += size / 16) put(`<rect x="${f(x)}" y="${y}" width="3" height="${h}" fill="#060b17"/><rect x="${f(x + 3)}" y="${y}" width="1.5" height="${h}" fill="#1b2945"/>`)
  for (const [i, x] of [250, 760, 1280, 1790].entries()) {
    const w = 1.7 * scale, top = y + h * 0.12
    put(`<rect x="${x - w / 2 - 8}" y="${top - 8}" width="${w + 16}" height="${floor - top + 8}" fill="#16233f"/><rect x="${x - w / 2}" y="${top}" width="${w}" height="${floor - top}" fill="url(#door)"/>`)
    put(`<path d="M${x - w / 2} ${floor}l${w * 0.24} ${-h * 0.2}h${w * 0.52}l${w * 0.24} ${h * 0.2}Z" fill="#6d5636" opacity=".55"/>`)
    put(`<rect x="${x + w / 2 + 22}" y="${top + 20}" width="46" height="18" rx="2" fill="#1f9d6d"/><path d="M${x + w / 2 + 30} ${top + 29}h20m-7-5l7 5-7 5" stroke="#d9ffe9" stroke-width="2.6" fill="none"/>`)
    for (const [dx, tall] of i % 2 ? [[-34, 1.62], [30, 1.74]] : [[14, 1.7]]) {
      const u = scale * tall * 0.56, px = x + dx, ink = '#0b0f1b', head = floor - u * 1.66
      put(`<path d="M${f(px - u * 0.17)} ${floor}L${f(px - u * 0.2)} ${f(head + u * 0.4)}Q${f(px - u * 0.2)} ${f(head + u * 0.24)} ${f(px)} ${f(head + u * 0.22)}Q${f(px + u * 0.2)} ${f(head + u * 0.24)} ${f(px + u * 0.2)} ${f(head + u * 0.4)}L${f(px + u * 0.15)} ${floor}H${f(px + u * 0.03)}L${f(px)} ${f(floor - u * 0.62)}L${f(px - u * 0.05)} ${floor}H${f(px - u * 0.17)}Z" fill="${ink}"/><circle cx="${f(px)}" cy="${f(head + u * 0.1)}" r="${f(u * 0.115)}" fill="${ink}"/>`)
    }
  }
  for (const x of [505, 1020, 1535, 2030]) put(`<rect x="${x - 62}" y="${y + h * 0.3}" width="96" height="${h * 0.4}" rx="3" fill="#10264f"/><rect x="${x - 56}" y="${y + h * 0.3 + 6}" width="84" height="${h * 0.4 - 12}" fill="#1c3f86"/>` + shuttleMark(x - 14, y + h * 0.5, 40, '#9dbcff'))
  put(`<rect y="${floor - 7}" width="${size}" height="7" fill="#22345b"/>`)
}
{
  // Behind the last row: glazed boxes, a rail and hanging banners.
  const { y, h } = bands.back
  put(`<rect y="${y}" width="${size}" height="${h}" fill="#080e1d"/><rect y="${y + h - 10}" width="${size}" height="10" fill="#16213c"/>`)
  for (let i = 0; i < 16; i++) {
    const x = (i * size) / 16, lit = [2, 3, 7, 11, 12].includes(i)
    put(`<rect x="${x + 7}" y="${y + 34}" width="${size / 16 - 14}" height="${h - 66}" rx="2" fill="${lit ? '#3a3527' : '#0e1830'}"/><rect x="${x + 7}" y="${y + 34}" width="${size / 16 - 14}" height="5" fill="${lit ? '#8d7a4c' : '#1d2c4e'}"/>`)
    if (lit) for (const dx of [32, 64, 92]) put(`<path d="M${x + dx - 9} ${y + h - 32}v-26q9-12 18 0v26z" fill="#0b0f1a"/><circle cx="${x + dx}" cy="${y + h - 72}" r="6.5" fill="#0b0f1a"/>`)
  }
  put(`<rect y="${y + 16}" width="${size}" height="3" fill="#26365a"/>`)
}
{
  // Padded wall round the hall floor.
  const { y, h } = bands.wall, n = 10
  put(`<rect y="${y}" width="${size}" height="${h}" fill="#0f1e40"/>`)
  for (let i = 0; i < n; i++) {
    const x = (i * size) / n, w = size / n
    put(`<rect x="${f(x + 2)}" y="${y + 14}" width="${f(w - 4)}" height="${h - 22}" rx="7" fill="url(#pad)"/><rect x="${f(x + 9)}" y="${y + 19}" width="${f(w - 18)}" height="2.5" rx="1.2" fill="#3a5490" opacity=".8"/>`)
    if (i % 5 === 2) put(shuttleMark(f(x + w / 2 - 92), y + h * 0.52, 44, '#5d7fc4') + `<text x="${f(x + w / 2 + 14)}" y="${y + h * 0.52 + 17}" text-anchor="middle" font-family="Barlow" font-style="italic" font-weight="600" font-size="50" letter-spacing="2" fill="#5d7fc4">JEPA</text>`)
  }
  put(`<rect y="${y}" width="${size}" height="12" fill="#2a3d66"/><rect y="${y}" width="${size}" height="4" fill="#58c6f2"/>`)
}
{
  // Roof: purlins, a lattice truss along each strip, ducts and small lamps.
  const { y, h } = bands.roof
  put(`<rect y="${y}" width="${size}" height="${h}" fill="#050912"/>`)
  for (let i = 0; i < 32; i++) put(`<rect x="${i * 64}" y="${y}" width="${i % 4 ? 2 : 5}" height="${h}" fill="${i % 4 ? '#0a1120' : '#0e172a'}"/>`)
  const a = y + h * 0.32, b = y + h * 0.5
  put(`<path d="M0 ${a}H${size}M0 ${b}H${size}" stroke="#1d2a44" stroke-width="6"/><path d="M0 ${a - 2}H${size}M0 ${b - 2}H${size}" stroke="#31456c" stroke-width="1.6"/>`)
  let zig = ''
  for (let x = 0; x < size; x += 64) zig += `M${x} ${b}L${x + 32} ${a}L${x + 64} ${b}M${x + 32} ${a}V${b}`
  put(`<path d="${zig}" stroke="#18233b" stroke-width="3.4" fill="none"/>`)
  put(`<rect y="${y + h * 0.74}" width="${size}" height="26" fill="#0b1323"/><rect y="${y + h * 0.74}" width="${size}" height="3" fill="#182440"/>`)
  for (let x = 128; x < size; x += 512) put(`<circle cx="${x}" cy="${y + h * 0.63}" r="22" fill="#2c4676" opacity=".22"/><circle cx="${x}" cy="${y + h * 0.63}" r="7" fill="#c7dcff"/>`)
}
{
  // Stairs, drawn sideways: along x is up the stand.
  const { y, h, step } = bands.stairs
  put(`<rect y="${y}" width="${size}" height="${h}" fill="#0a1224"/>`)
  for (let x = 0; x < size; x += step)
    put(`<rect x="${x}" y="${y}" width="${step * 0.5}" height="${h}" fill="#131f39"/><rect x="${x}" y="${y}" width="3" height="${h}" fill="#31466f"/><circle cx="${x + step * 0.25}" cy="${y + 16}" r="3.6" fill="#e9f2ff"/><circle cx="${x + step * 0.25}" cy="${y + h - 16}" r="3.6" fill="#e9f2ff"/>`)
  put(`<rect y="${y}" width="${size}" height="6" fill="#26375c"/><rect y="${y + h - 6}" width="${size}" height="6" fill="#26375c"/>`)
}
const gradient = (id, stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><defs>${gradient('led', [[0, '#12308a'], [0.5, '#173fb4'], [1, '#0e2566']])}${gradient('door', [[0, '#e0b66a'], [0.55, '#a37b42'], [1, '#6b5030']])}${gradient('under', [[0, '#03060d'], [1, '#0a1222']])}${gradient('pad', [[0, '#1b3468'], [0.3, '#152a56'], [1, '#0b1732']])}</defs><rect width="${size}" height="${size}" fill="${night}"/>${out.join('\n')}</svg>`
fs.mkdirSync('art-source/arena', { recursive: true })
fs.writeFileSync('art-source/arena/stands.svg', svg)
console.log('stands.svg', (svg.length / 1024).toFixed(0) + ' KB')

if (!process.argv.includes('--svg-only')) {
  const { chromium } = await import('playwright')
  const { default: sharp } = await import('sharp')
  const font = fs.readFileSync('src/title.ttf').toString('base64')
  const browser = await chromium.launch({ headless: true, channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
  await page.setContent(`<style>@font-face{font-family:Barlow;src:url(data:font/ttf;base64,${font})}body{margin:0}svg{display:block}</style>${svg}`)
  await page.evaluate(() => document.fonts.load('italic 600 42px Barlow').then(() => document.fonts.ready))
  const png = await page.screenshot({ type: 'png' })
  await browser.close()
  fs.mkdirSync('assets/arena', { recursive: true })
  const info = await sharp(png).webp({ quality: 88, effort: 6, smartSubsample: true }).toFile('assets/arena/stands.webp')
  console.log('stands.webp', info.width + 'x' + info.height, (info.size / 1024).toFixed(0) + ' KB')
}
