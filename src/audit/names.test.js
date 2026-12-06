import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// The real company and plant names must not appear anywhere in the repository (it is public).
// The words are built from pieces so that this file does not match itself.
const WORDS = [['js', 'w'], ['kho', 'poli']].map((p) => p.join(''))
const SKIP = new Set(['node_modules', 'dist', '.git', '.screenshots', 'private', 'uploads', 'docs', 'package-lock.json'])

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) yield* walk(path)
    else yield path
  }
}

test('no company or plant name is left in file names or contents', () => {
  const hits = []
  for (const file of walk('.')) {
    const text = /\.(png|jpe?g|pdf|xlsx|ico|woff2?)$/i.test(file) ? '' : readFileSync(file, 'utf8')
    for (const w of WORDS) if (file.toLowerCase().includes(w) || text.toLowerCase().includes(w)) hits.push(`${file}: ${w}`)
  }
  assert.deepEqual(hits, [])
})
