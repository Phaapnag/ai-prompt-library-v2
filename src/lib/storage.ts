import type { AppSettings, PromptItem } from './types'

const KEY_PROMPTS = 'apl_v2_prompts'
const KEY_SETTINGS = 'apl_v2_settings'

export function loadPrompts(): PromptItem[] {
  try {
    const raw = localStorage.getItem(KEY_PROMPTS)
    if (!raw) return []
    const data = JSON.parse(raw)
    if (!Array.isArray(data)) return []
    return data
  } catch {
    return []
  }
}

export function savePrompts(prompts: PromptItem[]) {
  localStorage.setItem(KEY_PROMPTS, JSON.stringify(prompts))
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY_SETTINGS)
    if (!raw) return { language: 'bilingual' }
    const data = JSON.parse(raw)
    return { language: data?.language ?? 'bilingual' }
  } catch {
    return { language: 'bilingual' }
  }
}

export function saveSettings(settings: AppSettings) {
  localStorage.setItem(KEY_SETTINGS, JSON.stringify(settings))
}
