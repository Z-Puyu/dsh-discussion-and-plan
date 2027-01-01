/**
 * 「讨论区」Host 入口：注册工具、浏览器数据路由与内置技能。
 */
import { registerHttp } from './src/http.js'
import { registerSkillProvider } from './src/skills.js'
import { registerDraftContext } from './src/context.js'
import { DiscussionService } from './src/service.js'
import { registerTools } from './src/tools.js'

export const name = 'discussion-plan'
export const inject = ['tools']

export function apply(ctx) {
  const service = new DiscussionService(ctx)
  registerTools(ctx, service)
  ctx.inject(['systemPrompt'], mounted => {
    mounted.effect(() => registerDraftContext(mounted, service), 'discussion-plan: draft context')
  })
  ctx.inject(['webServer'], mounted => {
    mounted.effect(() => registerHttp(mounted.webServer, service), 'discussion-plan: http routes')
  })
  ctx.inject(['skills'], mounted => {
    mounted.effect(() => registerSkillProvider(mounted.skills, mounted), 'discussion-plan: bundled skill')
  })
}
