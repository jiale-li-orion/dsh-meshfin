/** Run the pinned prototype tests unchanged, substituting the Meshfin SQLite implementation. */
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
const bundle = fileURLToPath(new URL('../', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'meshfin-inbox-contract-'))
const revision = '8c32a9dc5d72c033816c6a8110b37f40cf94fba4'
try {
  const suite = execFileSync('git', ['-C', process.argv[2], 'show', revision + ':tests/core-engine.spec.ts'])
  mkdirSync(join(dir, 'tests'))
  writeFileSync(join(dir, 'tests/core-engine.spec.ts'), suite)
  cpSync(join(bundle, 'core'), join(dir, 'src/core'), { recursive: true })
  cpSync(join(bundle, 'store.js'), join(dir, 'src/store.js'))
  symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'), 'junction')
  writeFileSync(join(dir, 'vitest.config.mjs'), "export default { test: { include: ['tests/*.spec.ts'] } }\n")
  writeFileSync(join(dir, 'src/core/index.ts'), `
import { onTestFinished } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { Store } from '../store.js'
export * from './engine.js'
export * from './model.js'
export * from './ids.js'
export * from './stage.js'
export * from './errors.js'
export class MemoryRepositories extends Store {
  constructor() {
    const path = mkdtempSync(join(import.meta.dirname, 'test-'))
    super(path)
    onTestFinished(() => { this.close(); rmSync(path, { recursive: true, force: true }) })
  }
}
`)
  execFileSync(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', '--config', 'vitest.config.mjs'],
    { cwd: dir, stdio: 'inherit' })
} finally { rmSync(dir, { recursive: true, force: true }) }
