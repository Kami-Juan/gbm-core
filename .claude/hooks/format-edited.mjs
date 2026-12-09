// PostToolUse hook: formats the file Claude Code just edited.
import { readFile, writeFile } from 'node:fs/promises'
import { relative, resolve } from 'node:path'
import { text } from 'node:stream/consumers'

import { ESLint } from 'eslint'
import * as prettier from 'prettier'

const root = resolve(import.meta.dirname, '../..')
const edited = JSON.parse(await text(process.stdin)).tool_input?.file_path

if (edited && !relative(root, edited).startsWith('..')) {
  await sortImports(edited)
  await format(edited)
}

// Only import order: other fixes would delete an import whose use is the next edit.
async function sortImports(filePath) {
  if (!/\.(ts|tsx|js|mjs|cjs)$/.test(filePath)) {
    return
  }

  const eslint = new ESLint({
    cwd: root,
    fix: (message) => message.ruleId?.startsWith('simple-import-sort/') ?? false
  })

  if (!(await eslint.isPathIgnored(filePath))) {
    await ESLint.outputFixes(await eslint.lintFiles([filePath]))
  }
}

async function format(filePath) {
  const info = await prettier.getFileInfo(filePath, {
    ignorePath: resolve(root, '.prettierignore')
  })

  if (info.ignored || !info.inferredParser) {
    return
  }

  const source = await readFile(filePath, 'utf8')
  const options = await prettier.resolveConfig(filePath)
  const formatted = await prettier.format(source, { ...options, filepath: filePath })

  if (formatted !== source) {
    await writeFile(filePath, formatted)
  }
}
