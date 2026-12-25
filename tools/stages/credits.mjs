// Writes CREDITS.txt: every scan the outdoor places are made of, with its
// attribution, licence and source, straight from the library's catalogue.
//   node tools/stages/credits.mjs
import fs from 'node:fs'
import { stages } from '../../tour/stages.js'

const root = '.cache/stages/',
  list = JSON.parse(fs.readFileSync('tools/stages/assets.json', 'utf8')),
  used = JSON.parse(fs.readFileSync('tools/stages/used.json', 'utf8')),
  short = Object.values(list).filter(Array.isArray).flat(),
  known = new Map()
fs.mkdirSync(root, { recursive: true })
for (const b of ['cc0', 'kogl1', 'cc-by']) {
  const file = root + `cat-${b}.json`
  if (!fs.existsSync(file)) fs.writeFileSync(file, await (await fetch(list.library + b + '/main/catalog.json')).text())
  for (const a of JSON.parse(fs.readFileSync(file, 'utf8')).assets) known.set(a.asset_id, a)
}
const where = new Map()
for (const [stage, ids] of Object.entries(used))
  for (const id of ids) {
    const full = short.find((v) => v === id || v.replace(/^(ph_model|kr_culture|kr_dgk)_/, '') === id)
    if (!full || !known.has(full)) throw Error('not in the catalogue: ' + id)
    where.set(full, [...(where.get(full) || []), stage])
  }
const name = (id) => stages.find((s) => s.id === id).name.replace('|', ' / ')
const entry = (id) => {
  const a = known.get(id)
  for (const k of ['attribution', 'license', 'license_url', 'source_url']) if (!a[k]) throw Error(id + ' has no ' + k)
  return [
    `${a.name_ko || a.name} (${id})`,
    `  used in: ${where.get(id).map(name).join(', ')}`,
    `  attribution: ${a.attribution.replace(/\s+/g, ' ').trim()}`,
    `  license: ${a.license}`,
    `  license_url: ${a.license_url}`,
    `  source_url: ${a.source_url}`,
  ].join('\n')
}
const text = `The outdoor places in JEPA Badminton are made with these scans, from the
OpenWorld Asset Library (https://openworld-assets.pages.dev/).
They were changed: resized, retinted, arranged into scenes, lit, and rendered
to the pictures and light meshes in assets/stages. Signs, banners, buildings
of the flats and the welfare centre, and all sounds are our own.

약수터, 산사 앞마당, 아파트 공터, 복지회관은 아래 에셋으로 만들었습니다.
크기와 색을 바꾸고 배치해 렌더한 2차 저작물입니다.

This file is written by tools/stages/credits.mjs.

${[...where.keys()].sort().map(entry).join('\n\n')}
`
fs.writeFileSync('CREDITS.txt', text)
console.log('CREDITS.txt:', where.size, 'assets')
