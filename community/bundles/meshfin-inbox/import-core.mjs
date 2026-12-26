/** Import the MIT-licensed upstream engine as plain ESM. No prototype deployment code runs here. */
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const revision = '8c32a9dc5d72c033816c6a8110b37f40cf94fba4'
const root = fileURLToPath(new URL('.', import.meta.url))
const read = file => execFileSync('git', ['-C', process.argv[2], 'show', revision + ':' + file], { encoding: 'utf8' })
mkdirSync(root + 'core', { recursive: true })
writeFileSync(root + 'LICENSE', read('LICENSE'))
for (const name of ['assignments', 'engine', 'errors', 'evals', 'ids', 'intake', 'model', 'part', 'reasons', 'replies', 'stage', 'tickets']) {
  const fileName = 'src/core/' + name + '.ts'
  const { outputText } = ts.transpileModule(read(fileName), { fileName, compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2024, rewriteRelativeImportExtensions: true, removeComments: true,
  } })
  writeFileSync(root + 'core/' + name + '.js', '// MIT · DeepSeek Harness Team · ' + fileName + ' @ ' + revision + '\n' + outputText.trimEnd() + '\n')
}
