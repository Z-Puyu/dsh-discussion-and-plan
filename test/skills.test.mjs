import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { registerSkillProvider, skillDir } from '../src/skills.js'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

test('技能提供者列出并可读取「讨论与计划」', async () => {
  let provider = null
  const dispose = registerSkillProvider({ registerProvider(factory) { provider = factory(); return () => {} } })
  assert.equal(typeof dispose, 'function')
  assert.equal(provider.name, 'discussion-plan')
  const list = await provider.list()
  assert.equal(list.length, 1)
  const [candidate] = list
  assert.equal(candidate.name, 'discuss-and-plan')
  assert.match(candidate.description, /讨论/)
  assert.deepEqual(candidate.invocation, { modelInvocable: true, userInvocable: true })
  assert.equal(candidate.locator, skillDir())
  const skill = await provider.get(candidate)
  assert.match(skill.content, /discussion_create/)
  assert.match(skill.content, /需求研究员/)
  assert.match(skill.content, /plan-researcher/)
  assert.doesNotMatch(skill.content, /即使不能启动调研，也不影响|用户不会直接改正文/)
  assert.doesNotMatch(skill.content, /:::question_for_user|@Plan|open_in_codex|set_thread_title/)
  assert.equal(await provider.get({ ...candidate, name: 'other' }), undefined)
})

test('技能目录的中文文档齐全，相对链接都有对应文件', async () => {
  const skillFile = join(skillDir(), 'SKILL.md')
  const text = await readFile(skillFile, 'utf8')
  const linked = []
  for (const match of text.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1]
    if (/^(https?:|#)/.test(target)) continue
    linked.push(target)
  }
  assert.ok(linked.length >= 2)
  for (const target of linked) {
    const path = resolve(dirname(skillFile), target.split('#')[0])
    await access(path)
  }
  const expected = [
    'references/brief/markdown.md',
    'references/brief/page.md',
    'references/disciplines/software.md',
    'references/visualizations/diagrams.md',
    'references/visualizations/images.md',
    'references/visualizations/interactive.md',
    'references/visualizations/interface.md',
    'references/visualizations/terminal.md',
  ]
  for (const relative of expected) {
    const content = await readFile(join(skillDir(), relative), 'utf8')
    assert.ok(content.trim().length > 100, relative + ' 内容过短')
    assert.match(content, /[\u4e00-\u9fff]/, relative + ' 应为中文')
  }
  assert.equal(text.includes('它们会再次出现'), false)
})

test('插件声明与文件清单完整', async () => {
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  assert.equal(pkg.name, 'dsh-discussion-and-plan')
  assert.equal(pkg.private, undefined)
  assert.equal(pkg.repository.url, 'git+https://github.com/Z-Puyu/dsh-discussion-and-plan.git')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.ok(pkg.files.includes('skills'))
  assert.ok(pkg.files.includes('client.js'))
  assert.ok(pkg.files.includes('screenshots.json'))
  const patch = await readFile(join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /name: 'dsh-discussion-and-plan'/)
  const screenshots = JSON.parse(await readFile(join(root, 'screenshots.json'), 'utf8'))
  assert.ok(screenshots.length >= 1 && screenshots.length <= 8)
  for (const path of screenshots) {
    assert.equal(path.startsWith('/') || path.includes('..'), false)
    await access(join(root, path))
  }
  const zh = JSON.parse(await readFile(join(root, 'locale/zh.json'), 'utf8'))
  assert.equal(zh.meta.title, '讨论区')
  assert.equal(zh.meta.detail, 'docs/DETAIL.zh.md')
  await access(join(root, zh.meta.detail))
  const en = JSON.parse(await readFile(join(root, 'locale/en.json'), 'utf8'))
  assert.equal(en.meta.title, 'Discussion area')
  assert.equal(en.meta.detail, 'docs/DETAIL.md')
  await access(join(root, en.meta.detail))
  await access(join(root, 'icon.svg'))
})
