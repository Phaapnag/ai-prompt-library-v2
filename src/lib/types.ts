export type Language = 'bilingual' | 'en' | 'zh'

export type ModelTarget = 'GPT' | 'Claude' | 'Gemini' | 'DeepSeek' | 'Other'

export interface PromptItem {
  id: string
  title: string
  model: ModelTarget
  tags: string[]
  system: string
  prompt: string
  temperature: number
  notes: string
  favorite: boolean
  createdAt: number
  updatedAt: number
}

export interface AppSettings {
  language: Language
}

export interface ExportBundle {
  version: 1
  exportedAt: number
  prompts: PromptItem[]
  settings: AppSettings
}
