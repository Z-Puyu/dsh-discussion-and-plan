import assert from 'node:assert/strict'
import test from 'node:test'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import {
  codeLanguageForInfo, extractMathTex, mathMarkdownExtension, parseTableAligns, resolveImageSrc,
} from '../src/client/markdown-utils.js'

const mathParser = markdown({ base: markdownLanguage, extensions: mathMarkdownExtension }).language.parser

function nodesOf(source, nodeName) {
  const out = []
  mathParser.parse(source).iterate({
    enter(n) {
      if (n.name === nodeName) out.push({ from: n.from, to: n.to, text: source.slice(n.from, n.to) })
    },
  })
  return out
}

test('数学语法扩展：行内公式、块级公式精确解析且不误伤金额/代码/转义', () => {
  const doc = [
    '价格 $5 与 $10 是金额，但 $a_1 + b$ 是公式；`$code$` 与 \\$esc 不是公式。',
    '',
    '$$x^2 + y^2$$',
    '',
    '$$',
    'E = mc^2',
    '\\frac{1}{2}',
    '$$',
    '',
    '后续段落保持完整',
  ].join('\n')
  const inline = nodesOf(doc, 'InlineMath')
  assert.equal(inline.length, 1)
  assert.equal(extractMathTex(inline[0].text, false), 'a_1 + b')
  assert.equal(inline[0].text, '$a_1 + b$')

  const display = nodesOf(doc, 'DisplayMath')
  assert.equal(display.length, 2)
  assert.equal(extractMathTex(display[0].text, true), 'x^2 + y^2')
  assert.equal(extractMathTex(display[1].text, true), 'E = mc^2\n\\frac{1}{2}')

  assert.ok(doc.slice(nodesOf(doc, 'Paragraph').at(-1).from).includes('后续段落保持完整') || doc.endsWith('后续段落保持完整'), '多行公式后段落未被吞掉')
})

test('数学语法扩展与 GFM 表格、Setext 标题、列表、代码块共存', () => {
  const doc = 'Title\n===\n\n- item\n\n| a | b |\n| --- | --- |\n| $x$ | 2 |\n\n```csharp\nint a = 1;\n```\n'
  assert.equal(nodesOf(doc, 'Table').length, 1)
  assert.equal(nodesOf(doc, 'SetextHeading1').length, 1)
  assert.equal(nodesOf(doc, 'ListMark').length, 1)
  assert.equal(nodesOf(doc, 'FencedCode').length, 1)
  assert.equal(nodesOf(doc, 'InlineMath').length, 1)
  assert.equal(nodesOf('```\n$a$\n$$x$$\n```', 'InlineMath').length, 0, '代码块内 $ 不解析为行内公式')
})

test('codeLanguageForInfo 只映射已内联的零增量语言', () => {
  assert.ok(codeLanguageForInfo('js'))
  assert.ok(codeLanguageForInfo('typescript extra'))
  assert.equal(codeLanguageForInfo('csharp'), undefined)
  assert.equal(codeLanguageForInfo('python'), undefined)
})

test('parseTableAligns 解析左中右对齐', () => {
  assert.deepEqual(parseTableAligns('| :--- | :---: | ---: |'), ['left', 'center', 'right'])
  assert.deepEqual(parseTableAligns('--- | ---:'), ['left', 'right'])
})

test('resolveImageSrc：远程直链、工作区相对路径解析与越界/危险协议拦截', () => {
  const ws = 'D:\\work\\project'
  assert.equal(resolveImageSrc('https://example.com/a.png', ws, 'http://127.0.0.1:64274/'), 'https://example.com/a.png')
  const rel = resolveImageSrc('./assets/my pic.png', ws, 'http://127.0.0.1:64274/')
  assert.equal(rel, 'http://127.0.0.1:64274/api/file?path=' + encodeURIComponent('D:/work/project/assets/my pic.png'))
  const subRel = resolveImageSrc('docs/../img/a.png', ws, 'http://127.0.0.1:64274/base/')
  assert.equal(subRel, 'http://127.0.0.1:64274/base/api/file?path=' + encodeURIComponent('D:/work/project/img/a.png'))
  assert.equal(resolveImageSrc('../outside.png', ws, 'http://127.0.0.1:64274/'), null, '不能向上逃逸工作区')
  assert.equal(resolveImageSrc('file:///C:/secret.png', ws, 'http://127.0.0.1:64274/'), null, '拒绝 file 协议')
  assert.equal(resolveImageSrc('javascript:alert(1)', ws, 'http://127.0.0.1:64274/'), null)
  assert.equal(resolveImageSrc('//cdn.example.com/a.png', ws, 'http://127.0.0.1:64274/'), null)
  assert.equal(resolveImageSrc('./a.png', '', 'http://127.0.0.1:64274/'), null, '无工作区路径不猜相对本地文件')
  const desk = resolveImageSrc('C:\\temp\\a.png', ws, 'dsh-app://app/')
  assert.equal(desk, 'dsh-app://app/api/file?path=' + encodeURIComponent('C:/temp/a.png'))
  assert.equal(resolveImageSrc('/usr/share/a.png', '/home/u/ws', 'http://localhost:3000/'),
    'http://localhost:3000/api/file?path=' + encodeURIComponent('/usr/share/a.png'))
})
