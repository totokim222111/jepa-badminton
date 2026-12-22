import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('the original game is linked from the title, the README and the credits', () => {
  const source = 'https://github.com/yangwei251003/aerostrike-v2'
  for (const file of ['tour/index.html', 'README.md', 'build.mjs']) assert(readFileSync(new URL('../' + file, import.meta.url), 'utf8').includes(source), file)
  assert.match(readFileSync(new URL('../LICENSE', import.meta.url), 'utf8'), /MIT/)
})
