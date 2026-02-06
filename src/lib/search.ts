import type { ModelTarget, PromptItem } from './types'

export type SortMode = 'updated_desc' | 'created_desc' | 'title_asc'

export interface Query {
  text: string
  model: ModelTarget | 'All'
  tag: string
  favoritesOnly: boolean
  sort: SortMode
}

export function normalizeTag(tag: string): string {
  return tag.trim().replace(/\s+/g, ' ')
}

export function collectAllTags(items: PromptItem[]): string[] {
  const set = new Set<string>()
  for (const it of items) {
    for (const t of it.tags || []) {
      const nt = normalizeTag(String(t))
      if (nt) set.add(nt)
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b))
}

export function matchesText(it: PromptItem, q: string): boolean {
  const s = q.trim().toLowerCase()
  if (!s) return true
  const hay = [it.title, it.model, ...(it.tags || []), it.system, it.prompt, it.notes]
    .join('\n')
    .toLowerCase()
  return hay.includes(s)
}

export function filterAndSort(items: PromptItem[], query: Query): PromptItem[] {
  const out = items.filter((it) => {
    if (query.favoritesOnly && !it.favorite) return false
    if (query.model !== 'All' && it.model !== query.model) return false
    if (query.tag && !((it.tags || []).map(normalizeTag).includes(normalizeTag(query.tag)))) return false
    if (!matchesText(it, query.text)) return false
    return true
  })

  out.sort((a, b) => {
    switch (query.sort) {
      case 'created_desc':
        return b.createdAt - a.createdAt
      case 'title_asc':
        return a.title.localeCompare(b.title)
      case 'updated_desc':
      default:
        return b.updatedAt - a.updatedAt
    }
  })

  return out
}
