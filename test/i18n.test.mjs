import assert from 'node:assert/strict'
import test from 'node:test'
import { hostLanguage, languageOfPreference } from '../src/language.js'
import { registerSkillProvider, skillDir } from '../src/skills.js'
import { buildTools, registerTools } from '../src/tools.js'

const TOOL_NAMES = ['discussion_create', 'discussion_read', 'discussion_update', 'discussion_list_comments', 'discussion_resolve_comments']

function createHostEnv(initial) {
  let preference = initial
  const handlers = new Map()
  const disposers = []
  const settings = {
    describe: () => [{ ns: 'locale', value: preference === undefined ? {} : { preference } }],
  }
  const ctx = {
    get(name) { return name === 'settings' ? settings : undefined },
    on(name, fn) {
      const list = handlers.get(name) ?? []
      list.push(fn)
      handlers.set(name, list)
      return () => {
        const index = list.indexOf(fn)
        if (index >= 0) list.splice(index, 1)
      }
    },
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
  }
  return {
    ctx,
    setPreference(next) {
      preference = next
      for (const fn of [...(handlers.get('settings/document-updated') ?? [])]) fn('locale', 1)
    },
    fire(name, ...args) {
      for (const fn of [...(handlers.get(name) ?? [])]) fn(...args)
    },
    dispose() {
      for (const dispose of disposers.splice(0).reverse()) dispose()
    },
  }
}

test('语言偏好：中文变体用简体中文，其余语言与未设置回退英文', () => {
  for (const zh of ['zh', 'zh-CN', 'zh_TW', 'ZH-hans']) assert.equal(languageOfPreference(zh), 'zh', String(zh))
  for (const other of ['en', 'en-GB', 'fr', 'ja', '', undefined, null, 'zhx']) assert.equal(languageOfPreference(other), 'en', String(other))
})

test('hostLanguage：从设置服务读取 locale 命名空间的持久化偏好', () => {
  assert.equal(hostLanguage(createHostEnv('zh-CN').ctx), 'zh')
  assert.equal(hostLanguage(createHostEnv('en').ctx), 'en')
  assert.equal(hostLanguage(createHostEnv(undefined).ctx), 'en')
  assert.equal(hostLanguage({ get: () => undefined }), 'en')
})

test('工具说明：中英两套名称一致，英文描述与参数说明不含中文', () => {
  const zh = buildTools({}, 'zh')
  const en = buildTools({}, 'en')
  assert.deepEqual(zh.map(tool => tool.name), TOOL_NAMES)
  assert.deepEqual(en.map(tool => tool.name), TOOL_NAMES)
  for (const tool of zh) {
    assert.match(tool.description, /[\u4e00-\u9fff]/, tool.name)
    assert.deepEqual(Object.keys(tool.parameters.properties), Object.keys(en[zh.indexOf(tool)].parameters.properties))
  }
  for (const tool of en) {
    assert.doesNotMatch(tool.description, /[\u4e00-\u9fff]/, tool.name)
    for (const [name, property] of Object.entries(tool.parameters.properties)) {
      assert.equal(typeof property.description, 'string', `${tool.name}.${name}`)
      assert.doesNotMatch(property.description, /[\u4e00-\u9fff]/, `${tool.name}.${name}`)
    }
  }
})

test('工具注册：语言偏好变化后重新注册对应语言的说明，工具名与参数不变', () => {
  const env = createHostEnv('zh')
  const registered = new Map()
  const history = []
  env.ctx.tools = {
    register(tool) {
      if (registered.has(tool.name)) throw new Error('duplicate tool: ' + tool.name)
      registered.set(tool.name, tool)
      history.push(tool)
      return () => {
        if (registered.get(tool.name) === tool) registered.delete(tool.name)
      }
    },
  }
  registerTools(env.ctx, {})
  assert.deepEqual([...registered.keys()], TOOL_NAMES)
  assert.match(registered.get('discussion_create').description, /讨论草稿/)
  assert.equal(history.length, 5)

  env.setPreference('en')
  assert.deepEqual([...registered.keys()], TOOL_NAMES)
  assert.match(registered.get('discussion_create').description, /^Create a new discussion draft/)
  assert.doesNotMatch(registered.get('discussion_resolve_comments').description, /[\u4e00-\u9fff]/)
  assert.equal(history.length, 10)
  assert.equal(history.at(-1).name, 'discussion_resolve_comments')

  env.setPreference('fr')
  assert.equal(history.length, 10, '回退语言未变化时不应重复注册')
  env.fire('settings/document-updated', 'other', 2)
  assert.equal(history.length, 10)

  env.setPreference('zh-CN')
  assert.match(registered.get('discussion_read').description, /同时读取草稿正文/)
  assert.equal(history.length, 15)
  env.dispose()
  assert.equal(registered.size, 0)
})

test('技能描述：按宿主语言返回中英文描述，正文与资源路径保持同一份中文技能', async () => {
  const env = createHostEnv('zh')
  let provider = null
  let invalidations = 0
  const dispose = registerSkillProvider({
    registerProvider(factory) {
      provider = factory({ invalidate() { invalidations += 1 } })
      return () => {}
    },
  }, env.ctx)

  const zhList = await provider.list()
  const zhSkill = await provider.get(zhList[0])
  assert.match(zhList[0].description, /讨论/)
  assert.match(zhSkill.content, /用用户使用的语言回复/)
  assert.equal(zhSkill.resourceBase.path, skillDir())
  assert.equal(invalidations, 0)

  env.setPreference('en')
  assert.equal(invalidations, 1)
  const enList = await provider.list()
  assert.match(enList[0].description, /discuss a decision/i)
  assert.ok(enList[0].description.length <= 500)
  assert.equal(enList[0].locator, skillDir())
  const enSkill = await provider.get(enList[0])
  assert.equal(enSkill.description, enList[0].description)
  assert.equal(enSkill.content, zhSkill.content)
  assert.equal(enSkill.resourceBase.path, skillDir())
  assert.equal(enSkill.path, zhSkill.path)
  assert.equal(enSkill.name, 'discuss-and-plan')

  env.setPreference('fr')
  assert.equal(invalidations, 1, '回退语言仍是英文时不应让目录失效')
  env.setPreference('zh-TW')
  assert.equal(invalidations, 2)
  assert.match((await provider.list())[0].description, /讨论/)

  dispose()
  env.dispose()
})

test('技能描述：未设置偏好或其他语言回退英文，英文描述来自技能文件且非空', async () => {
  const env = createHostEnv(undefined)
  let provider = null
  registerSkillProvider({ registerProvider(factory) { provider = factory({ invalidate() {} }); return () => {} } }, env.ctx)
  const list = await provider.list()
  assert.equal(list.length, 1)
  assert.match(list[0].description, /^Use when the user wants to discuss/)
  assert.equal(list[0].name, 'discuss-and-plan')
})
