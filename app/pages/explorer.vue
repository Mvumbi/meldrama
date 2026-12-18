<script setup lang="ts">
import type { Category, Page, SeriesSummary } from '~/utils/types'

const api = useApi()
const route = useRoute()
const router = useRouter()

const search = ref(typeof route.query.q === 'string' ? route.query.q.slice(0, 100) : '')
const category = ref(typeof route.query.categorie === 'string' ? route.query.categorie : '')
const items = ref<SeriesSummary[]>([])
const page = ref(1)
const hasMore = ref(false)
const loading = ref(true)
const failed = ref(false)
const sentinel = ref<HTMLElement | null>(null)
let requestId = 0

const { data: categories } = await useAsyncData('categories', () => api<Category[] | { results: Category[] }>('catalog/categories'), {
  transform: (d) => (Array.isArray(d) ? d : d.results),
  default: () => [] as Category[],
})

async function load(reset = false) {
  if (loading.value && !reset && items.value.length) return
  const id = ++requestId
  if (reset) { page.value = 1; items.value = [] }
  loading.value = true
  failed.value = false
  try {
    const data = await api<Page<SeriesSummary>>('catalog/series', {
      query: { page: page.value, search: search.value.trim() || undefined, category: category.value || undefined },
    })
    if (id !== requestId) return
    items.value = reset ? data.results : [...items.value, ...data.results]
    hasMore.value = Boolean(data.next)
    page.value += 1
  } catch {
    if (id === requestId) failed.value = true
  } finally {
    if (id === requestId) loading.value = false
  }
}

// Recherche : attend que l'utilisateur ait fini de taper (pas d'appel à chaque lettre).
let debounce: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(debounce)
  debounce = setTimeout(() => {
    router.replace({ query: { ...route.query, q: search.value || undefined } })
    load(true)
  }, 350)
})
watch(category, () => {
  router.replace({ query: { ...route.query, categorie: category.value || undefined } })
  load(true)
})

let observer: IntersectionObserver | undefined
onMounted(() => {
  load(true)
  observer = new IntersectionObserver((entries) => {
    if (entries[0]?.isIntersecting && hasMore.value && !loading.value) load()
  }, { rootMargin: '600px' })
  if (sentinel.value) observer.observe(sentinel.value)
})
onBeforeUnmount(() => observer?.disconnect())

const exploreRoute = useRoute()
useSeoMeta({
  title: 'Explorer les séries',
  description: 'Recherche et découvre toutes les séries MelDrama : romance, vengeance, famille, milliardaires… Les premiers épisodes sont gratuits.',
  // Les pages de résultats de recherche (?q=…) ne sont pas indexées : contenu changeant et doublons.
  robots: () => (exploreRoute.query.q ? 'noindex, follow' : 'index, follow'),
})
</script>

<template>
  <div class="page container">
    <div class="sticky-head">
      <h1>Explorer</h1>
      <label class="search">
        <AppIcon name="search" :size="20" />
        <input v-model="search" type="search" placeholder="Rechercher une série" maxlength="100" aria-label="Rechercher une série" enterkeyhint="search">
      </label>
      <CategoryChips v-if="categories.length" v-model="category" :categories="categories" />
    </div>

    <div class="results">
      <PosterSkeleton v-if="loading && !items.length" :count="12" />
      <StateMessage v-else-if="failed && !items.length" icon="refresh" title="Impossible de charger les séries" action="Réessayer" @action="load(true)" />
      <StateMessage v-else-if="!loading && !items.length" icon="search" title="Aucune série trouvée" text="Essaie un autre mot ou une autre catégorie." />
      <div v-else v-reveal="{ selector: '.card-link', stagger: 0.03 }" class="poster-grid">
        <SeriesCard v-for="(s, i) in items" :key="s.id" :series="s" :eager="i < 6" />
      </div>
      <div ref="sentinel" class="sentinel" />
      <p v-if="loading && items.length" class="center muted more">Chargement…</p>
    </div>
  </div>
</template>

<style scoped>
.sticky-head {
  position: sticky; top: var(--header-h); z-index: 10; display: flex; flex-direction: column; gap: 14px;
  padding: 8px 0 14px; background: color-mix(in srgb, var(--bg) 92%, transparent); backdrop-filter: blur(10px);
}
.search { display: flex; align-items: center; gap: 10px; padding: 0 16px; min-height: 50px; border-radius: 999px; background: var(--surface); border: 1px solid var(--border); color: var(--muted); }
.search:focus-within { border-color: var(--primary); }
.search input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--text); font: inherit; outline: none; }
.results { margin-top: 18px; }
.sentinel { height: 1px; }
.more { padding: 18px 0; }
</style>
