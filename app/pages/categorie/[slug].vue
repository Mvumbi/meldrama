<script setup lang="ts">
import type { Category, Page, SeriesSummary } from '~/utils/types'

const route = useRoute()
const api = useApi()
const slug = computed(() => String(route.params.slug || '').slice(0, 170))

const { data: categories } = await useAsyncData('categories', () => api<Category[] | { results: Category[] }>('catalog/categories'), {
  transform: (d) => (Array.isArray(d) ? d : d.results),
  default: () => [] as Category[],
})
const category = computed(() => categories.value.find((c) => c.slug === slug.value))

const { data, status } = await useAsyncData(
  () => `category-${slug.value}`,
  () => api<Page<SeriesSummary>>('catalog/series', { query: { category: slug.value, page_size: 50 } }),
)

if (categories.value.length && !category.value) {
  throw createError({ statusCode: 404, statusMessage: 'Catégorie introuvable' })
}

const config = useRuntimeConfig()
const site = config.public.siteUrl.replace(/\/+$/, '')
useSeoMeta({
  title: () => category.value ? `Séries ${category.value.name}` : 'Catégorie',
  description: () => `Toutes les séries ${category.value?.name || ''} de MelDrama : des épisodes courts à regarder en plein écran vertical. Les 2 premiers épisodes sont gratuits.`,
  ogTitle: () => category.value ? `Séries ${category.value.name} — MelDrama` : 'MelDrama',
})
// Données structurées : liste des séries de la catégorie.
useHead({
  script: [{
    key: 'ld-category',
    type: 'application/ld+json',
    innerHTML: computed(() => JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: category.value ? `Séries ${category.value.name}` : 'Catégorie',
      url: `${site}/categorie/${slug.value}`,
      inLanguage: 'fr',
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: (data.value?.results || []).map((s, i) => ({
          '@type': 'ListItem', position: i + 1, url: `${site}/serie/${s.slug}`, name: s.title,
        })),
      },
    })),
  }],
})
</script>

<template>
  <div class="page container">
    <NuxtLink to="/explorer" class="back muted"><AppIcon name="arrow-left" :size="16" /> Explorer</NuxtLink>
    <h1>{{ category?.name }}</h1>
    <p class="muted count">{{ data?.count ?? 0 }} série{{ (data?.count ?? 0) > 1 ? 's' : '' }}</p>
    <PosterSkeleton v-if="status === 'pending'" :count="12" />
    <StateMessage v-else-if="!data?.results.length" icon="compass" title="Aucune série pour l’instant" action="Explorer" to="/explorer" />
    <div v-else v-reveal="{ selector: '.card-link', stagger: 0.03 }" class="poster-grid">
      <SeriesCard v-for="(s, i) in data.results" :key="s.id" :series="s" :eager="i < 6" />
    </div>
  </div>
</template>

<style scoped>
.back { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; margin-bottom: 12px; }
.count { margin: 6px 0 20px; }
</style>
