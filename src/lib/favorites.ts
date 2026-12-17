/** Persistent user snippets in the browser's local storage (never uploaded). */
import { normalizeTex } from './tex'
import type { FavoriteTemplate } from './types'

const STORAGE_KEY = 'mathflow.favorites.v1'

function valid(value: unknown): value is FavoriteTemplate {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return typeof item.id === 'string' && typeof item.name === 'string'
    && typeof item.tex === 'string' && item.tex.trim() !== ''
    && (item.display === undefined || typeof item.display === 'boolean')
}

/** Parse a serialized favorites array, ignoring malformed entries. */
export function parseFavorites(raw: string | null | undefined): FavoriteTemplate[] {
  if (raw === null || raw === undefined || raw.trim() === '') return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value.filter(valid).map(item => ({
      id: item.id,
      name: item.name.trim() || '未命名模板',
      tex: normalizeTex(item.tex),
      ...(item.display === true ? { display: true } : {}),
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
    })).filter(item => item.tex !== '')
  } catch {
    return []
  }
}

export function loadFavorites(storage: Pick<Storage, 'getItem'> = window.localStorage): FavoriteTemplate[] {
  try { return parseFavorites(storage.getItem(STORAGE_KEY)) } catch { return [] }
}

export function saveFavorites(favorites: readonly FavoriteTemplate[], storage: Pick<Storage, 'setItem'> = window.localStorage): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(favorites))
    return true
  } catch {
    return false
  }
}

export function newFavorite(name: string, tex: string, display: boolean): FavoriteTemplate {
  const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `fav-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  return {
    id, name: name.trim() || '我的公式', tex: normalizeTex(tex),
    ...(display ? { display: true } : {}), createdAt: Date.now(),
  }
}

export const FAVORITES_STORAGE_KEY = STORAGE_KEY
