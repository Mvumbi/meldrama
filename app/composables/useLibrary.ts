import type { SeriesSummary } from '~/utils/types'

/** Historique, Ma liste et séries terminées : gardés sur cet appareil (comme dans l'app mobile). */
export interface LibraryItem {
  slug: string
  title: string
  cover: string | null
  episodes: number
  lastEpisode: number
  favorite: boolean
  completed: boolean
  watchedAt: number
}

const KEY = 'md_library_v1'
const MAX_ITEMS = 200

function load(): LibraryItem[] {
  if (import.meta.server) return []
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(raw) ? raw.filter((i) => typeof i?.slug === 'string').slice(0, MAX_ITEMS) : []
  } catch {
    return []
  }
}

export function useLibrary() {
  const items = useState<LibraryItem[]>('md-library', () => [])
  const loaded = useState<boolean>('md-library-loaded', () => false)

  if (import.meta.client && !loaded.value) {
    items.value = load()
    loaded.value = true
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(items.value.slice(0, MAX_ITEMS))) } catch { /* stockage plein */ }
  }

  function upsert(series: SeriesSummary, patch: Partial<LibraryItem>) {
    const existing = items.value.find((i) => i.slug === series.slug)
    const base: LibraryItem = existing ?? {
      slug: series.slug, title: series.title, cover: series.cover_vertical, episodes: series.episodes_count,
      lastEpisode: 0, favorite: false, completed: false, watchedAt: 0,
    }
    const next = { ...base, title: series.title, cover: series.cover_vertical, episodes: series.episodes_count, ...patch }
    items.value = [next, ...items.value.filter((i) => i.slug !== series.slug)]
    save()
  }

  const history = computed(() => items.value.filter((i) => i.watchedAt > 0).sort((a, b) => b.watchedAt - a.watchedAt))
  const favorites = computed(() => items.value.filter((i) => i.favorite))
  const inProgress = computed(() => history.value.filter((i) => !i.completed && i.lastEpisode > 0))

  return {
    items,
    history,
    favorites,
    inProgress,
    isFavorite: (slug: string) => items.value.some((i) => i.slug === slug && i.favorite),
    isCompleted: (slug: string) => items.value.some((i) => i.slug === slug && i.completed),
    lastEpisode: (slug: string) => items.value.find((i) => i.slug === slug)?.lastEpisode ?? 0,
    recordWatch: (series: SeriesSummary, episode: number) => upsert(series, { lastEpisode: episode, watchedAt: Date.now() }),
    markCompleted: (series: SeriesSummary, episode: number) => upsert(series, { lastEpisode: episode, completed: true, watchedAt: Date.now() }),
    toggleFavorite: (series: SeriesSummary) => upsert(series, { favorite: !items.value.find((i) => i.slug === series.slug)?.favorite }),
    removeFromHistory: (slug: string) => {
      items.value = items.value.map((i) => (i.slug === slug ? { ...i, watchedAt: 0, lastEpisode: 0, completed: false } : i))
      save()
    },
    clearHistory: () => {
      items.value = items.value.filter((i) => i.favorite).map((i) => ({ ...i, watchedAt: 0, lastEpisode: 0, completed: false }))
      save()
    },
  }
}
