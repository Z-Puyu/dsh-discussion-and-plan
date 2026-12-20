/**
 * 随包提供的唯一技能：「讨论与计划」。
 */
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { hostLanguage, watchHostLanguage } from './language.js'

const PROVIDER = 'discussion-plan'
const SKILL_NAME = 'discuss-and-plan'
const SKILL_RANK = 600

export function skillDir() {
  return join(dirname(fileURLToPath(import.meta.url)), '..', 'skills', SKILL_NAME)
}

function parseSkill(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) return null
  const data = {}
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!kv) continue
    let value = kv[2].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
    data[kv[1]] = value
  }
  if (typeof data.name !== 'string' || typeof data.description !== 'string') return null
  return {
    name: data.name,
    description: data.description,
    descriptionEn: typeof data.descriptionEn === 'string' ? data.descriptionEn : undefined,
    whenToUse: typeof data.whenToUse === 'string' ? data.whenToUse : undefined,
    content: match[2].trim(),
  }
}

async function readSkill(language) {
  const dir = skillDir()
  const path = join(dir, 'SKILL.md')
  let text
  try {
    text = await readFile(path, 'utf8')
  } catch {
    return null
  }
  const skill = parseSkill(text)
  if (skill === null) return null
  const description = language === 'en' && skill.descriptionEn !== undefined ? skill.descriptionEn : skill.description
  return { ...skill, description, dir, path }
}

export function registerSkillProvider(skills, ctx) {
  let control = null
  const language = () => (ctx === undefined ? 'zh' : hostLanguage(ctx))
  const dispose = skills.registerProvider(created => {
    control = created
    return {
      name: PROVIDER,
      async list() {
        const skill = await readSkill(language())
        if (skill === null) return []
        return [{
          name: skill.name,
          description: skill.description,
          ...(skill.whenToUse === undefined ? {} : { whenToUse: skill.whenToUse }),
          invocation: { modelInvocable: true, userInvocable: true },
          source: 'bundled',
          provider: PROVIDER,
          rank: SKILL_RANK,
          locator: skill.dir,
          resourceBase: { kind: 'directory', path: skill.dir },
          path: skill.path,
        }]
      },
      async get(candidate) {
        if (candidate?.name !== SKILL_NAME) return undefined
        if (typeof candidate?.locator === 'string' && candidate.locator !== skillDir()) return undefined
        const skill = await readSkill(language())
        if (skill === null) return undefined
        return {
          name: skill.name,
          description: skill.description,
          ...(skill.whenToUse === undefined ? {} : { whenToUse: skill.whenToUse }),
          invocation: { modelInvocable: true, userInvocable: true },
          source: 'bundled',
          provider: PROVIDER,
          content: skill.content,
          resourceBase: { kind: 'directory', path: skill.dir },
          path: skill.path,
        }
      },
    }
  })
  const stop = ctx === undefined ? () => {} : watchHostLanguage(ctx, () => {
    if (typeof control?.invalidate === 'function') control.invalidate()
  })
  return () => {
    stop()
    if (typeof dispose === 'function') dispose()
  }
}
