<script setup lang="ts">
import type { HomeData, SeriesDetail, SeriesSummary } from '~/utils/types'

const api = useApi()
const auth = useAuth()
const library = useLibrary()

// Rendu serveur : contenu public (référencement, aperçus de partage). Le personnalisé arrive ensuite.
const { data: home, status, refresh } = await useAsyncData('home', () => api<HomeData>('catalog/home'), {
  default: () => ({ banners: [], categories: [], sections: [] }) as HomeData,
})

// Séries à la une : celles des bannières de l'admin, puis les tendances, sans doublon (3 au maximum).
const featuredSlugs = computed(() => {
  const slugs: string[] = []
  for (const b of home.value.banners) if (b.series_slug && !slugs.includes(b.series_slug)) slugs.push(b.series_slug)
  for (const section of home.value.sections) {
    for (const s of section.series) if (!slugs.includes(s.slug)) slugs.push(s.slug)
  }
  return slugs.slice(0, 3)
})
const { data: featured } = await useAsyncData(
  'home-featured',
  async () => {
    const results = await Promise.allSettled(featuredSlugs.value.map((slug) => api<SeriesDetail>(`catalog/series/${slug}`)))
    return results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
  },
  { watch: [featuredSlugs], default: () => [] as SeriesDetail[] },
)

const recommended = ref<SeriesSummary[]>([])
async function loadRecommendations() {
  const watched = library.history.value.slice(0, 20).map((i) => i.slug).join(',')
  const liked = library.favorites.value.slice(0, 20).map((i) => i.slug).join(',')
  try {
    const data = await api<{ results: SeriesSummary[] }>('catalog/recommendations', { query: { watched, liked } })
    recommended.value = data.results
  } catch {
    recommended.value = []
  }
}
onMounted(loadRecommendations)
watch(auth.version, loadRecommendations)

const continueItems = computed(() => library.inProgress.value.slice(0, 12))

// Titres façon plateforme de streaming
const SECTION_TITLES: Record<string, string> = { new: 'Nouveautés', trending: 'Tendances' }
function sectionTitle(key: string, title: string) {
  return SECTION_TITLES[key] || title
}

const config = useRuntimeConfig()
const site = config.public.siteUrl.replace(/\/+$/, '')
const DESCRIPTION = 'MelDrama : séries courtes et dramas en plein écran vertical. Romance, vengeance, famille, milliardaires… Les 2 premiers épisodes de chaque série sont gratuits.'
useSeoMeta({
  title: 'MelDrama — Séries courtes et dramas à regarder en vertical',
  titleTemplate: '%s',
  description: DESCRIPTION,
  ogTitle: 'MelDrama — Séries courtes et dramas à regarder en vertical',
  ogDescription: DESCRIPTION,
})
// Données structurées : Google comprend qui est MelDrama et peut afficher une barre de recherche.
useHead({
  script: [{
    key: 'ld-home',
    type: 'application/ld+json',
    innerHTML: JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': `${site}/#organization`,
          name: 'MelDrama',
          url: `${site}/`,
          logo: `${site}/icon-512.png`,
          ...(config.public.contactEmail ? { email: config.public.contactEmail } : {}),
          sameAs: [config.public.facebookUrl, config.public.tiktokUrl, config.public.instagramUrl].filter(Boolean),
        },
        {
          '@type': 'WebSite',
          '@id': `${site}/#website`,
          name: 'MelDrama',
          url: `${site}/`,
          inLanguage: 'fr',
          publisher: { '@id': `${site}/#organization` },
          potentialAction: {
            '@type': 'SearchAction',
            target: { '@type': 'EntryPoint', urlTemplate: `${site}/explorer?q={search_term_string}` },
            'query-input': 'required name=search_term_string',
          },
        },
      ],
    }),
  }],
})
</script>

<template>
  <div class="page container home">
    <h1 class="sr-only">MelDrama — séries courtes et dramas à regarder en plein écran vertical</h1>
    <FeaturedHero v-if="featured.length" :items="featured" />
    <div v-else-if="status === 'pending'" class="hero-skeleton">
      <div class="skeleton big" /><div class="side"><div class="skeleton" /><div class="skeleton" /></div>
    </div>

    <PromoStrip class="promo" />

    <CategoryChips v-if="home.categories.length" :categories="home.categories" as-links class="chips" />

    <StateMessage
      v-if="status === 'error'"
      icon="refresh"
      title="Impossible de charger les séries"
      text="Vérifie ta connexion puis réessaie."
      action="Réessayer"
      @action="refresh()"
    />

    <ClientOnly>
      <section v-if="continueItems.length" class="section">
        <div class="section-head"><h2>Continuer à regarder</h2><NuxtLink to="/ma-liste" class="more">Ma liste <AppIcon name="chevron-right" :size="16" /></NuxtLink></div>
        <div v-reveal="{ selector: '.continue-item' }" class="continue">
          <NuxtLink v-for="item in continueItems" :key="item.slug" :to="`/regarder/${item.slug}/${item.lastEpisode}`" class="continue-item">
            <div class="thumb">
              <img v-if="item.cover" :src="item.cover" alt="" loading="lazy">
              <span class="play"><AppIcon name="play" :size="18" /></span>
              <div class="bar"><i :style="{ width: `${Math.max(6, (item.lastEpisode / Math.max(1, item.episodes)) * 100)}%` }" /></div>
            </div>
            <div class="c-meta">
              <p class="title">{{ item.title }}</p>
              <p class="faint small">Épisode {{ item.lastEpisode }} / {{ item.episodes }}</p>
            </div>
          </NuxtLink>
        </div>
      </section>
      <PushOptIn />
    </ClientOnly>

    <SeriesRail
      v-for="(section, i) in home.sections"
      :key="section.key"
      :title="i === 0 && section.key !== 'new' ? 'Incontournables' : sectionTitle(section.key, section.title)"
      :series="section.series"
      :to="section.category_slug ? `/categorie/${section.category_slug}` : '/explorer'"
    />

    <ClientOnly>
      <SeriesRail v-if="recommended.length" title="Recommandé pour toi" :series="recommended" :rows="2" to="/explorer" />
    </ClientOnly>
  </div>
</template>

<style scoped>
.home { padding-top: calc(var(--header-h) + 22px); }
.promo { margin-top: 26px; }
.chips { margin-top: 22px; }
.more { display: inline-flex; align-items: center; gap: 2px; }
.hero-skeleton { display: grid; gap: 18px; grid-template-columns: 1fr; }
.hero-skeleton .big { height: 420px; border-radius: 18px; }
.hero-skeleton .side { display: none; gap: 18px; }
.hero-skeleton .side div { border-radius: 18px; }
@media (min-width: 1024px) {
  .hero-skeleton { grid-template-columns: 1.75fr 1fr; }
  .hero-skeleton .side { display: grid; grid-template-rows: 1fr 1fr; }
}
.continue { display: flex; gap: var(--gap); overflow-x: auto; scrollbar-width: none; margin-inline: calc(var(--pad) * -1); padding-inline: var(--pad); scroll-snap-type: x mandatory; }
.continue::-webkit-scrollbar { display: none; }
.continue-item { flex: 0 0 clamp(240px, 70vw, 340px); display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 12px; align-items: center; padding: 10px; border-radius: 14px; background: var(--surface); border: 1px solid var(--border); scroll-snap-align: start; }
.thumb { position: relative; aspect-ratio: 3 / 4; border-radius: 10px; overflow: hidden; background: var(--surface-2); }
.thumb img { width: 100%; height: 100%; object-fit: cover; }
.play { position: absolute; inset: 0; margin: auto; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: rgba(0, 0, 0, .55); color: #fff; }
.bar { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: rgba(255, 255, 255, .25); }
.bar i { display: block; height: 100%; background: var(--brand-gradient); }
.c-meta { min-width: 0; }
.title { font-weight: 700; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.small { font-size: .82rem; margin-top: 4px; }
</style>
