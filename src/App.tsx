import React, { useMemo, useRef, useState } from 'react'
import type { AppSettings, ExportBundle, ModelTarget, PromptItem } from './lib/types'
import { loadPrompts, loadSettings, savePrompts, saveSettings } from './lib/storage'
import { collectAllTags, filterAndSort, normalizeTag, type Query } from './lib/search'

const MODELS: (ModelTarget | 'All')[] = ['All', 'GPT', 'Claude', 'Gemini', 'DeepSeek', 'Other']

function t(settings: AppSettings, en: string, zh: string): string {
  if (settings.language === 'en') return en
  if (settings.language === 'zh') return zh
  return `${en} / ${zh}`
}

function newId() {
  return crypto.randomUUID()
}

function downloadText(filename: string, content: string, mime = 'application/json') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function safeParseJSON(text: string): unknown {
  return JSON.parse(text)
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  const [items, setItems] = useState<PromptItem[]>(() => loadPrompts())

  const [query, setQuery] = useState<Query>({
    text: '',
    model: 'All',
    tag: '',
    favoritesOnly: false,
    sort: 'updated_desc',
  })

  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<PromptItem>(() => {
    const now = Date.now()
    return {
      id: newId(),
      title: '',
      model: 'GPT',
      tags: [],
      system: '',
      prompt: '',
      temperature: 0.7,
      notes: '',
      favorite: false,
      createdAt: now,
      updatedAt: now,
    }
  })

  const fileRef = useRef<HTMLInputElement | null>(null)

  const tags = useMemo(() => collectAllTags(items), [items])
  const filtered = useMemo(() => filterAndSort(items, query), [items, query])

  function persist(next: PromptItem[]) {
    setItems(next)
    savePrompts(next)
  }

  function persistSettings(next: AppSettings) {
    setSettings(next)
    saveSettings(next)
  }

  function resetDraft(toModel?: ModelTarget) {
    const now = Date.now()
    setEditingId(null)
    setDraft({
      id: newId(),
      title: '',
      model: toModel ?? 'GPT',
      tags: [],
      system: '',
      prompt: '',
      temperature: 0.7,
      notes: '',
      favorite: false,
      createdAt: now,
      updatedAt: now,
    })
  }

  function startEdit(it: PromptItem) {
    setEditingId(it.id)
    setDraft({ ...it, tags: [...(it.tags || [])] })
  }

  function upsert() {
    const now = Date.now()
    const cleanTitle = draft.title.trim()
    const cleanPrompt = draft.prompt.trim()
    if (!cleanTitle) {
      alert(t(settings, 'Title is required.', '需要填寫標題。'))
      return
    }
    if (!cleanPrompt) {
      alert(t(settings, 'Prompt is required.', '需要填寫 Prompt。'))
      return
    }

    const next: PromptItem = {
      ...draft,
      title: cleanTitle,
      system: draft.system.trim(),
      prompt: cleanPrompt,
      notes: draft.notes.trim(),
      tags: (draft.tags || []).map(normalizeTag).filter(Boolean),
      temperature: Number.isFinite(draft.temperature) ? Math.max(0, Math.min(2, draft.temperature)) : 0.7,
      updatedAt: now,
      createdAt: editingId ? draft.createdAt : now,
    }

    const exists = items.some((x) => x.id === next.id)
    const merged = exists ? items.map((x) => (x.id === next.id ? next : x)) : [next, ...items]
    persist(merged)
    resetDraft(next.model)
  }

  function remove(id: string) {
    const ok = confirm(t(settings, 'Delete this prompt?', '刪除呢個 Prompt？'))
    if (!ok) return
    persist(items.filter((x) => x.id !== id))
    if (editingId === id) resetDraft()
  }

  function toggleFav(id: string) {
    const next = items.map((x) => (x.id === id ? { ...x, favorite: !x.favorite, updatedAt: Date.now() } : x))
    persist(next)
  }

  function exportJSON() {
    const bundle: ExportBundle = {
      version: 1,
      exportedAt: Date.now(),
      prompts: items,
      settings,
    }
    const stamp = new Date(bundle.exportedAt).toISOString().replace(/[:.]/g, '-')
    downloadText(`ai-prompt-library-${stamp}.json`, JSON.stringify(bundle, null, 2))
  }

  async function importJSON(file: File) {
    const text = await file.text()
    let data: any
    try {
      data = safeParseJSON(text)
    } catch {
      alert(t(settings, 'Invalid JSON file.', 'JSON 檔案格式錯誤。'))
      return
    }

    const incomingPrompts: PromptItem[] = Array.isArray(data?.prompts) ? data.prompts : Array.isArray(data) ? data : []
    if (!incomingPrompts.length) {
      alert(t(settings, 'No prompts found in file.', '檔案入面搵唔到 prompts。'))
      return
    }

    const ok = confirm(
      t(
        settings,
        `Import ${incomingPrompts.length} prompts? (This will merge by id)` ,
        `匯入 ${incomingPrompts.length} 個 prompts？（會用 id 合併）`
      )
    )
    if (!ok) return

    const map = new Map<string, PromptItem>()
    for (const it of items) map.set(it.id, it)

    for (const raw of incomingPrompts) {
      if (!raw || typeof raw !== 'object') continue
      const now = Date.now()
      const merged: PromptItem = {
        id: String((raw as any).id || newId()),
        title: String((raw as any).title || '').trim() || 'Untitled',
        model: (['GPT', 'Claude', 'Gemini', 'DeepSeek', 'Other'].includes((raw as any).model)
          ? (raw as any).model
          : 'Other') as ModelTarget,
        tags: Array.isArray((raw as any).tags) ? (raw as any).tags.map((x: any) => normalizeTag(String(x))).filter(Boolean) : [],
        system: String((raw as any).system || ''),
        prompt: String((raw as any).prompt || ''),
        temperature: Number((raw as any).temperature ?? 0.7),
        notes: String((raw as any).notes || ''),
        favorite: Boolean((raw as any).favorite ?? false),
        createdAt: Number((raw as any).createdAt ?? now),
        updatedAt: Number((raw as any).updatedAt ?? now),
      }
      map.set(merged.id, merged)
    }

    const mergedAll = Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt)
    persist(mergedAll)
    alert(t(settings, 'Import completed.', '匯入完成。'))
  }

  return (
    <div className="container">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 800 }}>AI Prompt Library</div>
          <div className="muted" style={{ marginTop: 4 }}>
            {t(settings, 'Local-first prompt manager (export/import JSON).', '本地優先 prompt 管理器（可匯出/匯入 JSON）。')}
          </div>
        </div>
        <div className="row">
          <select
            className="select"
            value={settings.language}
            onChange={(e) => persistSettings({ language: e.target.value as any })}
            style={{ width: 220 }}
          >
            <option value="bilingual">Bilingual / 雙語</option>
            <option value="en">English</option>
            <option value="zh">中文</option>
          </select>
          <button className="btn" onClick={exportJSON}>
            {t(settings, 'Export', '匯出')}
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            {t(settings, 'Import', '匯入')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) importJSON(f)
              if (e.target) e.target.value = ''
            }}
          />
        </div>
      </div>

      <div className="grid">
        <div className="card" style={{ padding: 16 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div style={{ fontWeight: 700 }}>{t(settings, 'Library', '資料庫')}</div>
            <div className="muted">
              {filtered.length} {t(settings, 'items', '條')}
            </div>
          </div>

          <div className="row" style={{ marginTop: 12 }}>
            <input
              className="input"
              placeholder={t(settings, 'Search title/tags/content…', '搜尋標題/標籤/內容…')}
              value={query.text}
              onChange={(e) => setQuery((q) => ({ ...q, text: e.target.value }))}
            />
            <select
              className="select"
              value={query.model}
              onChange={(e) => setQuery((q) => ({ ...q, model: e.target.value as any }))}
              style={{ width: 180 }}
            >
              {MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              className="select"
              value={query.sort}
              onChange={(e) => setQuery((q) => ({ ...q, sort: e.target.value as any }))}
              style={{ width: 200 }}
            >
              <option value="updated_desc">{t(settings, 'Updated (new→old)', '更新（新→舊）')}</option>
              <option value="created_desc">{t(settings, 'Created (new→old)', '建立（新→舊）')}</option>
              <option value="title_asc">{t(settings, 'Title (A→Z)', '標題（A→Z）')}</option>
            </select>
            <label className="row" style={{ gap: 8 }}>
              <input
                type="checkbox"
                checked={query.favoritesOnly}
                onChange={(e) => setQuery((q) => ({ ...q, favoritesOnly: e.target.checked }))}
              />
              <span className="muted">{t(settings, 'Favorites', '收藏')}</span>
            </label>
          </div>

          <div className="row" style={{ marginTop: 10 }}>
            <select
              className="select"
              value={query.tag}
              onChange={(e) => setQuery((q) => ({ ...q, tag: e.target.value }))}
              style={{ width: 260 }}
            >
              <option value="">{t(settings, 'All tags', '所有標籤')}</option>
              {tags.map((tg) => (
                <option key={tg} value={tg}>
                  {tg}
                </option>
              ))}
            </select>
            <button className="btn" onClick={() => setQuery({ text: '', model: 'All', tag: '', favoritesOnly: false, sort: 'updated_desc' })}>
              {t(settings, 'Reset filters', '重設篩選')}
            </button>
          </div>

          <div style={{ marginTop: 14, overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 220 }}>{t(settings, 'Title', '標題')}</th>
                  <th style={{ width: 110 }}>{t(settings, 'Model', '模型')}</th>
                  <th>{t(settings, 'Tags', '標籤')}</th>
                  <th style={{ width: 210 }}>{t(settings, 'Actions', '操作')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="muted">
                      {t(settings, 'No prompts yet. Create one on the right.', '未有 prompts。右邊新增一個。')}
                    </td>
                  </tr>
                ) : (
                  filtered.map((it) => (
                    <tr key={it.id}>
                      <td>
                        <div style={{ fontWeight: 700, marginBottom: 6 }}>
                          {it.title}
                          {it.favorite ? <span className="badge">★</span> : null}
                        </div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {t(settings, 'Updated', '更新')}:{' '}
                          {new Date(it.updatedAt).toLocaleString()}
                        </div>
                      </td>
                      <td>{it.model}</td>
                      <td>
                        {(it.tags || []).slice(0, 8).map((tg) => (
                          <span className="badge" key={tg}>
                            {tg}
                          </span>
                        ))}
                        {(it.tags || []).length > 8 ? <span className="muted">…</span> : null}
                      </td>
                      <td>
                        <div className="row">
                          <button className="btn" onClick={() => startEdit(it)}>
                            {t(settings, 'Edit', '編輯')}
                          </button>
                          <button className="btn" onClick={() => toggleFav(it.id)}>
                            {it.favorite ? t(settings, 'Unfav', '取消收藏') : t(settings, 'Fav', '收藏')}
                          </button>
                          <button className="btn danger" onClick={() => remove(it.id)}>
                            {t(settings, 'Delete', '刪除')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="muted" style={{ marginTop: 12, fontSize: 12 }}>
            {t(settings, 'Tip: export regularly to keep backups.', '提示：記得定期匯出做備份。')}
          </div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div style={{ fontWeight: 700 }}>{editingId ? t(settings, 'Edit prompt', '編輯 prompt') : t(settings, 'New prompt', '新增 prompt')}</div>
            <button className="btn" onClick={() => resetDraft(draft.model)}>
              {t(settings, 'New', '新建')}
            </button>
          </div>

          <div style={{ marginTop: 12 }}>
            <label className="muted" style={{ fontSize: 12 }}>{t(settings, 'Title', '標題')}</label>
            <input className="input" value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
          </div>

          <div className="row" style={{ marginTop: 12 }}>
            <div style={{ flex: 1 }}>
              <label className="muted" style={{ fontSize: 12 }}>{t(settings, 'Model', '模型')}</label>
              <select className="select" value={draft.model} onChange={(e) => setDraft((d) => ({ ...d, model: e.target.value as any }))}>
                {MODELS.filter((m) => m !== 'All').map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ width: 160 }}>
              <label className="muted" style={{ fontSize: 12 }}>{t(settings, 'Temperature', '溫度')}</label>
              <input
                className="input"
                type="number"
                min={0}
                max={2}
                step={0.05}
                value={draft.temperature}
                onChange={(e) => setDraft((d) => ({ ...d, temperature: Number(e.target.value) }))}
              />
            </div>
          </div>

          <div style={{ marginTop: 12 }}>
            <label className="muted" style={{ fontSize: 12 }}>{t(settings, 'Tags (comma separated)', '標籤（用逗號分隔）')}</label>
            <input
              className="input"
              value={draft.tags.join(', ')}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  tags: e.target.value
                    .split(',')
                    .map((x) => normalizeTag(x))
                    .filter(Boolean),
                }))
              }
            />
          </div>

          <div style={{ marginTop: 12 }}>
            <label className="muted" style={{ fontSize: 12 }}>{t(settings, 'System (optional)', 'System（可選）')}</label>
            <textarea className="textarea" value={draft.system} onChange={(e) => setDraft((d) => ({ ...d, system: e.target.value }))} />
          </div>

          <div style={{ marginTop: 12 }}>
            <label className="muted" style={{ fontSize: 12 }}>{t(settings, 'Prompt', 'Prompt')}</label>
            <textarea className="textarea" value={draft.prompt} onChange={(e) => setDraft((d) => ({ ...d, prompt: e.target.value }))} />
          </div>

          <div style={{ marginTop: 12 }}>
            <label className="muted" style={{ fontSize: 12 }}>{t(settings, 'Notes (optional)', '備註（可選）')}</label>
            <textarea className="textarea" value={draft.notes} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} />
          </div>

          <div className="row" style={{ marginTop: 12, justifyContent: 'space-between' }}>
            <label className="row" style={{ gap: 8 }}>
              <input type="checkbox" checked={draft.favorite} onChange={(e) => setDraft((d) => ({ ...d, favorite: e.target.checked }))} />
              <span className="muted">{t(settings, 'Favorite', '收藏')}</span>
            </label>
            <button className="btn primary" onClick={upsert}>
              {editingId ? t(settings, 'Save changes', '儲存修改') : t(settings, 'Create', '新增')}
            </button>
          </div>

          <div className="muted" style={{ marginTop: 12, fontSize: 12 }}>
            {t(
              settings,
              'Fields: title, model, tags, system, prompt, temperature, notes (plus favorite).',
              '欄位：title、model、tags、system、prompt、temperature、notes（另有收藏）。'
            )}
            <div style={{ marginTop: 6 }}>
              {t(settings, 'Shortcut: use ', '小技巧：用 ')}
              <span className="kbd">Ctrl/Cmd + F</span>
              {t(settings, ' to find quickly.', ' 快速搵嘢。')}
            </div>
          </div>
        </div>
      </div>

      <div className="muted" style={{ marginTop: 18, fontSize: 12 }}>
        {t(settings, 'Data stays in your browser (localStorage). Export JSON for backup.', '資料只會儲存在你部機（localStorage）。匯出 JSON 做備份。')}
      </div>
    </div>
  )
}
