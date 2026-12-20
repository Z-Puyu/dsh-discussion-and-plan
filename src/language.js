/**
 * Host 侧语言偏好：读取设置服务里持久化的界面语言；中文用简体中文，其余回退英文。
 */
export const LOCALE_NS = 'locale'

export function languageOfPreference(preference) {
  return typeof preference === 'string' && /^zh(?:[-_]|$)/i.test(preference.trim()) ? 'zh' : 'en'
}

export function hostLanguage(ctx) {
  const settings = typeof ctx?.get === 'function' ? ctx.get('settings') : undefined
  const descriptors = typeof settings?.describe === 'function' ? settings.describe() : undefined
  if (!Array.isArray(descriptors)) return 'en'
  const locale = descriptors.find(item => item?.ns === LOCALE_NS)
  return languageOfPreference(locale?.value?.preference)
}

/** 监听设置变化；只有语言偏好真正改变时才调用 onChange。返回取消订阅函数。 */
export function watchHostLanguage(ctx, onChange) {
  let language = hostLanguage(ctx)
  const off = typeof ctx?.on === 'function'
    ? ctx.on('settings/document-updated', ns => {
      if (ns !== LOCALE_NS) return
      const next = hostLanguage(ctx)
      if (next === language) return
      language = next
      onChange()
    })
    : undefined
  return () => { if (typeof off === 'function') off() }
}
