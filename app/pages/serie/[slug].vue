<script setup lang="ts">
import type { Episode, SeriesDetail } from '~/utils/types'

const route = useRoute()
const api = useApi()
const auth = useAuth()
const library = useLibrary()
const config = useRuntimeConfig()
const slug = computed(() => String(route.params.slug || '').slice(0, 170))

// Rendu serveur anonyme : titre, résumé et image pour le référencement et les aperçus de partage.
const { data: detail, error, refresh } = await useAsyncData(
  () => `series-${slug.value}`,
  () => api<SeriesDetail>(`catalog/series/${slug.value}`).catch((e: ApiError) => {
    throw createError({ statusCode: e.status || 500, statusMessage: e.message })
  }),
)
if (error.value?.statusCode === 404) {
  throw createError({ statusCode: 404, statusMessage: 'Série introuvable', fatal: true })
}

// Dans le navigateur : cadenas recalculés par le serveur pour l'utilisateur connecté.
onMounted(() => refresh())
watch(auth.version, () => refresh())

const expanded = ref(false)
const range = ref(0)
const RANGE = 30
const ranges = computed(() => {
  const total = detail.value?.episodes.length ?? 0
  return Array.from({ length: Math.ceil(total / RANGE) }, (_, i) => ({ from: i * RANGE + 1, to: Math.min(total, (i + 1) * RANGE) }))
})
const visibleEpisodes = computed(() => detail.value?.episodes.slice(range.value * RANGE, (range.value + 1) * RANGE) ?? [])
const freeCount = computed(() => detail.value?.episodes.filter((e) => e.is_free).length ?? 0)
const mounted = useMounted()
const resumeEpisode = computed(() => (mounted.value ? library.lastEpisode(slug.value) : 0))
const isFavorite = computed(() => mounted.value && library.isFavorite(slug.value))

function openEpisode(ep: Episode) {
  if (ep.is_locked) {
    if (!auth.isLoggedIn.value) return navigateTo(`/connexion?redirect=${encodeURIComponent(`/regarder/${slug.value}/${ep.number}`)}`)
    return navigateTo(`/premium?serie=${encodeURIComponent(slug.value)}`)
  }
  return navigateTo(`/regarder/${slug.value}/${ep.number}`)
}

const playTarget = computed(() => {
  const n = resumeEpisode.value || 1
  return `/regarder/${slug.value}/${n}`
})

const pageUrl = computed(() => `${config.public.siteUrl.replace(/\/$/, '')}/serie/${slug.value}`)
useSeoMeta({
  title: () => detail.value?.title || 'Série',
  description: () => detail.value
    ? `${detail.value.title} : ${detail.value.episodes.length} épisodes à regarder en vertical sur MelDrama. ${detail.value.synopsis || ''}`.slice(0, 160)
    : 'Série MelDrama',
  ogTitle: () => detail.value ? `${detail.value.title} — MelDrama` : 'MelDrama',
  ogDescription: () => (detail.value?.synopsis || 'Les premiers épisodes sont gratuits sur MelDrama.').slice(0, 200),
  ogImage: () => detail.value?.cover_horizontal || detail.value?.cover_vertical || undefined,
  ogUrl: () => pageUrl.value,
  ogType: 'video.tv_show',
  twitterCard: 'summary_large_image',
})
// Données structurées : série TV + fil d'Ariane (affichés dans les résultats Google).
const site = config.public.siteUrl.replace(/\/+$/, '')
useHead({
  script: [{
    key: 'ld-series',
    type: 'application/ld+json',
    innerHTML: computed(() => {
      const d = detail.value
      if (!d) return '{}'
      const firstCategory = d.categories[0]
      return JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'TVSeries',
            '@id': `${pageUrl.value}#serie`,
            name: d.title,
            url: pageUrl.value,
            description: (d.synopsis || '').slice(0, 300),
            image: d.cover_vertical || d.cover_horizontal || `${site}/og-image.jpg`,
            genre: d.categories.map((c) => c.name),
            numberOfEpisodes: d.episodes.length,
            inLanguage: 'fr',
            isAccessibleForFree: false,
            publisher: { '@type': 'Organization', name: 'MelDrama', url: `${site}/` },
            ...(d.view_count ? { interactionStatistic: { '@type': 'InteractionCounter', interactionType: 'https://schema.org/WatchAction', userInteractionCount: d.view_count } } : {}),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${site}/` },
              ...(firstCategory
                ? [{ '@type': 'ListItem', position: 2, name: firstCategory.name, item: `${site}/categorie/${firstCategory.slug}` }]
                : []),
              { '@type': 'ListItem', position: firstCategory ? 3 : 2, name: d.title, item: pageUrl.value },
            ],
          },
        ],
      })
    }),
  }],
})
</script>

<template>
  <div v-if="detail" class="detail">
    <section class="hero">
      <div class="backdrop">
        <img v-if="detail.cover_horizontal || detail.cover_vertical" :src="detail.cover_horizontal || detail.cover_vertical || ''" alt="" fetchpriority="high">
      </div>
      <div class="container hero-inner">
        <div v-reveal="{ y: 30 }" class="poster">
          <img v-if="detail.cover_vertical" :src="detail.cover_vertical" :alt="`Affiche de ${detail.title}`" width="300" height="450">
        </div>
        <div v-reveal="{ selector: '.r', stagger: 0.07 }" class="info">
          <div class="r row wrap">
            <span v-if="detail.is_new" class="badge badge-new">Nouveau</span>
            <NuxtLink v-for="c in detail.categories" :key="c.id" :to="`/categorie/${c.slug}`" class="tag">{{ c.name }}</NuxtLink>
          </div>
          <h1 class="r">{{ detail.title }}</h1>
          <p class="r muted meta">{{ detail.episodes.length }} épisodes · {{ freeCount }} gratuit{{ freeCount > 1 ? 's' : '' }}<template v-if="detail.view_count"> · <AppIcon name="eye" :size="15" class="eye" /> {{ viewsLabel(detail.view_count) }}</template></p>
          <div class="r row wrap actions">
            <NuxtLink :to="playTarget" class="btn btn-primary">
              <AppIcon name="play" :size="18" />
              <ClientOnly fallback="Regarder l’épisode 1">{{ resumeEpisode ? `Continuer · Ép. ${resumeEpisode}` : 'Regarder l’épisode 1' }}</ClientOnly>
            </NuxtLink>
            <ClientOnly>
              <button type="button" class="icon-btn fav" :class="{ on: isFavorite }" :aria-pressed="isFavorite" :aria-label="isFavorite ? 'Retirer de Ma liste' : 'Ajouter à Ma liste'" @click="library.toggleFavorite(detail)">
                <AppIcon name="heart" :size="20" />
              </button>
            </ClientOnly>
          </div>
          <p class="r synopsis" :class="{ clamp: !expanded }">{{ detail.synopsis }}</p>
          <button v-if="detail.synopsis.length > 220" type="button" class="r more" @click="expanded = !expanded">{{ expanded ? 'Voir moins' : 'Voir plus' }}</button>
        </div>
      </div>
    </section>

    <div class="container content">
      <section class="section">
        <div class="section-head"><h2>Épisodes</h2></div>
        <div v-if="ranges.length > 1" class="ranges">
          <button v-for="(r, i) in ranges" :key="i" type="button" class="chip" :class="{ active: range === i }" @click="range = i">{{ r.from }}–{{ r.to }}</button>
        </div>
        <div class="episodes">
          <button
            v-for="ep in visibleEpisodes"
            :key="ep.id"
            type="button"
            class="episode"
            :class="{ locked: ep.is_locked, current: resumeEpisode === ep.number }"
            :aria-label="`Épisode ${ep.number}${ep.is_locked ? ' (verrouillé)' : ''}`"
            @click="openEpisode(ep)"
          >
            {{ ep.number }}
            <AppIcon v-if="ep.is_locked" name="lock" :size="10" class="lock" />
            <span v-else-if="ep.is_free" class="free">Gratuit</span>
          </button>
        </div>
      </section>

      <section class="section">
        <div class="section-head"><h2>Partager cette série</h2></div>
        <ShareButtons :series="detail" />
      </section>

      <SeriesRail v-if="detail.related.length" title="Tu vas aussi adorer" :series="detail.related" />
    </div>
  </div>
  <div v-else class="page container"><PosterSkeleton :count="6" /></div>
</template>

<style scoped>
.hero { position: relative; padding-top: calc(var(--header-h) + 24px); padding-bottom: 28px; overflow: hidden; }
.backdrop { position: absolute; inset: 0; z-index: -1; }
.backdrop img { width: 100%; height: 100%; object-fit: cover; filter: blur(2px); transform: scale(1.04); opacity: .55; }
.backdrop::after { content: ''; position: absolute; inset: 0; background: linear-gradient(to top, var(--bg) 4%, color-mix(in srgb, var(--bg) 55%, transparent) 60%, color-mix(in srgb, var(--bg) 35%, transparent)); }
.hero-inner { display: grid; grid-template-columns: 1fr; gap: 22px; align-items: end; }
.poster { width: min(38vw, 170px); aspect-ratio: 2 / 3; border-radius: var(--radius-lg); overflow: hidden; box-shadow: var(--shadow); background: var(--surface-2); }
.poster img { width: 100%; height: 100%; object-fit: cover; }
.info { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.tag { padding: 4px 11px; border-radius: 999px; background: color-mix(in srgb, var(--surface) 80%, transparent); border: 1px solid var(--border); font-size: .8rem; font-weight: 650; }
.meta { font-weight: 600; }
.eye { display: inline; vertical-align: -2px; }
.actions { gap: 10px; }
.fav.on { color: var(--primary); border-color: var(--primary); }
.synopsis { max-width: 70ch; color: var(--muted); }
.synopsis.clamp { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.more { align-self: flex-start; background: none; border: 0; padding: 0; font-weight: 700; color: var(--text); cursor: pointer; }
.content { padding-bottom: calc(var(--bottom-nav-h) + 24px); }
.ranges { display: flex; gap: 8px; overflow-x: auto; margin-bottom: 14px; scrollbar-width: none; }
.episodes { display: grid; grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); gap: 8px; }
@media (min-width: 760px) { .episodes { grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 10px; } }
.episode {
  position: relative; aspect-ratio: 1; border-radius: 12px; border: 1px solid var(--border); background: var(--surface);
  font-weight: 800; font-size: .92rem; cursor: pointer; transition: transform .15s var(--ease), border-color .15s;
}
.episode:hover { transform: translateY(-2px); border-color: var(--primary); }
.episode.locked { color: var(--faint); }
.episode.current { background: var(--brand-gradient); color: #fff; border-color: transparent; }
.lock { position: absolute; top: 4px; right: 4px; color: var(--gold); }
.free { position: absolute; left: 0; right: 0; bottom: 5px; font-size: .58rem; font-weight: 800; color: #3fb950; text-transform: uppercase; }
@media (min-width: 760px) {
  .hero { padding-top: calc(var(--header-h) + 48px); }
  .hero-inner { grid-template-columns: auto 1fr; gap: 36px; }
  .poster { width: 240px; }
}
@media (min-width: 900px) { .content { padding-bottom: 32px; } }
</style>
