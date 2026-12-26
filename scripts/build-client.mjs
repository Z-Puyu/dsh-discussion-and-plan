/**
 * 把 src/client/index.js 打包成根目录 client.js：
 * 内联 CodeMirror 等依赖，仅 react 与 react-dom 走宿主共享模块表；
 * 产物保持 window.__ModuleLoader__.load({ id, factory(require) }) 单文件形式。
 */
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)

function esbuildBinary() {
  const binName = process.platform === 'win32' ? 'esbuild.exe' : 'esbuild'
  const pkgDir = join(dirname(dirname(dirname(require.resolve('esbuild')))), '@esbuild', `${process.platform}-${process.arch}`)
  return join(pkgDir, binName)
}

const tmpDir = join(root, 'node_modules', '.cache', 'dsh-discussion-and-plan-build')
const tmpOut = join(tmpDir, 'client.cjs')
await mkdir(tmpDir, { recursive: true })

try {
  const args = [
    join(root, 'src', 'client', 'index.js'),
    '--bundle',
    '--format=cjs',
    '--platform=browser',
    '--target=es2022',
    '--external:react',
    '--external:react-dom',
    '--external:react-dom/client',
    '--external:@deepseek-ai/dsh-client-ui-primitives/client',
    '--loader:.css=text',
    '--legal-comments=none',
    '--minify-whitespace',
    '--charset=utf8',
    '--outfile=' + tmpOut,
  ]
  execFileSync(esbuildBinary(), args, { cwd: root, stdio: 'inherit' })
  const bundled = await readFile(tmpOut, 'utf8')
  const output = [
    'window.__ModuleLoader__.load({',
    "  id: 'dsh-discussion-and-plan',",
    '  factory(require) {',
    '    var module = { exports: {} }',
    '    var exports = module.exports',
    bundled.trimEnd(),
    '    return module.exports',
    '  },',
    '})',
    '',
  ].join('\n')
  await writeFile(join(root, 'client.js'), output, 'utf8')
  console.log(`Built client.js (${Buffer.byteLength(output, 'utf8')} bytes)`)
} finally {
  await rm(tmpDir, { recursive: true, force: true })
}
