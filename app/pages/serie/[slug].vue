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

// ---- Ordinateur : mise en page façon plateforme (aperçu du lecteur + panneau des épisodes).
const DESK_RANGE = 50
const deskRange = ref(0)
const deskRanges = computed(() => {
  const total = detail.value?.episodes.length ?? 0
  return Array.from({ length: Math.ceil(total / DESK_RANGE) }, (_, i) => ({ from: i * DESK_RANGE + 1, to: Math.min(total, (i + 1) * DESK_RANGE) }))
})
const deskEpisodes = computed(() => detail.value?.episodes.slice(deskRange.value * DESK_RANGE, (deskRange.value + 1) * DESK_RANGE) ?? [])
const currentNumber = computed(() => resumeEpisode.value || 1)
watch(currentNumber, (n) => { deskRange.value = Math.floor((n - 1) / DESK_RANGE) }, { immediate: true })
const showAllThumbs = ref(false)
const thumbEpisodes = computed(() => {
  const eps = detail.value?.episodes ?? []
  return showAllThumbs.value ? eps : eps.slice(0, 18)
})
const mainCategory = computed(() => detail.value?.categories[0])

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
    <!-- ============ ORDINATEUR ============ -->
    <div class="desk page container">
      <nav class="crumbs" aria-label="Fil d'Ariane">
        <NuxtLink to="/">Accueil</NuxtLink>
        <AppIcon name="chevron-right" :size="14" />
        <template v-if="mainCategory">
          <NuxtLink :to="`/categorie/${mainCategory.slug}`">{{ mainCategory.name }}</NuxtLink>
          <AppIcon name="chevron-right" :size="14" />
        </template>
        <span aria-current="page">{{ detail.title }}</span>
      </nav>

      <div class="watch-grid">
        <NuxtLink :to="playTarget" class="player-box" :aria-label="`Regarder ${detail.title}, épisode ${currentNumber}`">
          <span v-if="detail.cover_vertical || detail.cover_horizontal" class="ambient"><img :src="detail.cover_vertical || detail.cover_horizontal || ''" alt=""></span>
          <img v-if="detail.cover_vertical" class="frame" :src="detail.cover_vertical" :alt="`Affiche de ${detail.title}`">
          <span class="big-play"><AppIcon name="play" :size="44" /></span>
          <span class="play-label">
            <ClientOnly fallback="Regarder l’épisode 1">{{ resumeEpisode ? `Continuer · Épisode ${resumeEpisode}` : 'Regarder l’épisode 1' }}</ClientOnly>
          </span>
        </NuxtLink>

        <aside class="ep-panel" aria-label="Épisodes">
          <header class="ep-head">
            <h2>Épisodes <span class="faint">({{ currentNumber }}/{{ detail.episodes.length }})</span></h2>
            <div v-if="deskRanges.length > 1" class="d-ranges">
              <button v-for="(r, i) in deskRanges" :key="i" type="button" :class="{ on: deskRange === i }" @click="deskRange = i">{{ r.from }}-{{ r.to }}</button>
            </div>
          </header>
          <div class="ep-grid-d">
            <button
              v-for="ep in deskEpisodes" :key="ep.id" type="button" class="ep-d"
              :class="{ current: ep.number === currentNumber, locked: ep.is_locked }"
              :aria-label="`Épisode ${ep.number}${ep.is_locked ? ' (verrouillé)' : ''}`"
              @click="openEpisode(ep)"
            >
              {{ ep.number }}
              <span v-if="ep.number === currentNumber" class="eq"><i /><i /><i /></span>
              <AppIcon v-else-if="ep.is_locked" name="lock" :size="11" class="ep-lock-d" />
            </button>
          </div>
        </aside>
      </div>

      <section class="d-info">
        <!-- Un seul titre h1 par page (celui de la version mobile, lue en premier par Google). -->
        <h2 class="d-title">{{ detail.title }} <span class="ep-label">· Épisode {{ currentNumber }}</span></h2>
        <p class="faint d-meta">
          <span v-if="detail.is_new" class="badge badge-new">Nouveau</span>
          {{ detail.episodes.length }} épisodes · {{ freeCount }} gratuit{{ freeCount > 1 ? 's' : '' }}
          <template v-if="detail.view_count"> · <AppIcon name="eye" :size="16" class="eye" /> {{ viewsLabel(detail.view_count) }}</template>
        </p>
        <p class="d-synopsis" :class="{ clamp: !expanded }">{{ detail.synopsis }}</p>
        <button v-if="detail.synopsis.length > 260" type="button" class="more" @click="expanded = !expanded">{{ expanded ? 'Voir moins' : 'Voir plus' }}</button>
        <div v-if="detail.categories.length" class="info-row">
          <span class="row-label">Genres :</span>
          <NuxtLink v-for="c in detail.categories" :key="c.id" :to="`/categorie/${c.slug}`" class="genre">{{ c.name }} <AppIcon name="chevron-right" :size="12" /></NuxtLink>
        </div>
        <div class="info-row">
          <NuxtLink :to="playTarget" class="btn btn-primary"><AppIcon name="play" :size="18" /> Regarder</NuxtLink>
          <ClientOnly>
            <button type="button" class="btn btn-ghost" :class="{ fav: isFavorite }" @click="library.toggleFavorite(detail)">
              <AppIcon name="heart" :size="18" /> {{ isFavorite ? 'Dans ma liste' : 'Ajouter à ma liste' }}
            </button>
          </ClientOnly>
        </div>
        <div class="info-row">
          <span class="row-label">Partager :</span>
          <ShareButtons :series="detail" />
        </div>
      </section>

      <section class="section">
        <div class="section-head"><h2>Épisodes de la série</h2></div>
        <div class="thumbs">
          <button
            v-for="ep in thumbEpisodes" :key="ep.id" type="button" class="thumb-card"
            :class="{ current: ep.number === currentNumber }" @click="openEpisode(ep)"
          >
            <span class="thumb-img">
              <img v-if="ep.thumbnail || detail.cover_vertical" :src="ep.thumbnail || detail.cover_vertical || ''" alt="" loading="lazy">
              <span v-if="ep.is_locked" class="thumb-lock"><AppIcon name="lock" :size="22" /></span>
            </span>
            <span class="thumb-text">
              <b>{{ detail.title }}</b>
              <span class="faint">ÉP. {{ ep.number }}<template v-if="ep.is_free"> · Gratuit</template></span>
            </span>
          </button>
        </div>
        <button v-if="detail.episodes.length > 18" type="button" class="btn btn-ghost show-all" @click="showAllThumbs = !showAllThumbs">
          {{ showAllThumbs ? 'Voir moins' : `Voir les ${detail.episodes.length} épisodes` }}
        </button>
      </section>

      <SeriesRail v-if="detail.related.length" title="Recommandé pour toi" :series="detail.related" to="/explorer" />
    </div>

    <!-- ============ TÉLÉPHONE ET TABLETTE ============ -->
    <div class="mob">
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

/* ---------------------------------------------------------------- Ordinateur (≥ 1024 px) */
.desk { display: none; }
@media (min-width: 1024px) {
  .mob { display: none; }
  .desk { display: block; padding-top: calc(var(--header-h) + 18px); }
}
.crumbs { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--muted); margin-bottom: 16px; }
.crumbs a:hover { color: var(--text); }
.crumbs [aria-current] { color: var(--text); font-weight: 650; }
.watch-grid { display: grid; grid-template-columns: minmax(0, 1fr) clamp(340px, 26vw, 430px); gap: 20px; height: clamp(500px, 74vh, 860px); }
.player-box { position: relative; border-radius: 18px; overflow: hidden; background: #0d0d12; display: grid; place-items: center; isolation: isolate; color: #fff; }
.ambient { position: absolute; inset: -60px; z-index: -1; opacity: .45; filter: blur(40px) saturate(1.2); }
.ambient img { width: 100%; height: 100%; object-fit: cover; }
.frame {
  position: absolute; top: 0; bottom: 0; left: 50%; height: 100%; width: auto; max-width: 100%; aspect-ratio: 9 / 16;
  object-fit: cover; transform: translateX(-50%); box-shadow: 0 20px 60px rgba(0, 0, 0, .5); transition: transform .4s var(--ease);
}
.player-box:hover .frame { transform: translateX(-50%) scale(1.015); }
.big-play {
  position: absolute; width: 92px; height: 92px; border-radius: 50%; display: grid; place-items: center;
  background: var(--brand-gradient); box-shadow: 0 14px 40px rgba(224, 38, 43, .55); transition: transform .25s var(--ease);
}
.player-box:hover .big-play { transform: scale(1.08); }
.play-label { position: absolute; bottom: 22px; padding: 10px 18px; border-radius: 999px; background: rgba(0, 0, 0, .6); backdrop-filter: blur(8px); font-weight: 700; }
.ep-panel { display: flex; flex-direction: column; min-height: 0; border-radius: 18px; background: var(--surface); border: 1px solid var(--border); overflow: hidden; }
.ep-head { padding: 16px 16px 10px; background: var(--surface-2); border-bottom: 1px solid var(--border); }
.ep-head h2 { font-size: 1.25rem; }
.ep-head h2 span { font-size: .8rem; font-weight: 600; }
.d-ranges { display: flex; gap: 4px; margin-top: 10px; flex-wrap: wrap; }
.d-ranges button { background: none; border: 0; padding: 3px 10px; color: var(--muted); font-weight: 700; font-size: .92rem; cursor: pointer; }
.d-ranges button + button { border-left: 1px solid var(--border); }
.d-ranges button.on { color: var(--primary); }
.ep-grid-d { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; padding: 14px; overflow-y: auto; align-content: start; }
.ep-d {
  position: relative; aspect-ratio: 1; border-radius: 10px; border: 1px solid var(--border); background: var(--surface-2);
  color: var(--text); font: inherit; font-weight: 800; font-size: 1rem; cursor: pointer; transition: transform .15s var(--ease), border-color .15s;
}
.ep-d:hover { border-color: var(--primary); transform: translateY(-1px); }
.ep-d.current { background: var(--brand-gradient); color: #fff; border-color: transparent; }
.ep-d.locked { color: var(--faint); }
.ep-lock-d { position: absolute; top: 4px; right: 4px; color: var(--gold); }
.eq { position: absolute; left: 6px; bottom: 6px; display: flex; align-items: flex-end; gap: 2px; height: 10px; }
.eq i { width: 2px; background: #fff; animation: eq .9s ease-in-out infinite; }
.eq i:nth-child(2) { animation-delay: .2s; }
.eq i:nth-child(3) { animation-delay: .4s; }
@keyframes eq { 0%, 100% { height: 3px; } 50% { height: 10px; } }
.d-info { margin-top: 26px; display: flex; flex-direction: column; gap: 12px; max-width: 1000px; }
.d-title { font-size: clamp(1.5rem, 1.2vw + 1rem, 2.2rem); letter-spacing: -.02em; }
.ep-label { color: var(--primary); }
.d-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; font-weight: 600; }
.d-synopsis { color: var(--muted); line-height: 1.6; max-width: 90ch; }
.d-synopsis.clamp { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.info-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.row-label { font-weight: 700; margin-right: 4px; }
.genre { display: inline-flex; align-items: center; gap: 2px; padding: 6px 12px 6px 14px; border-radius: 999px; background: var(--surface); border: 1px solid var(--border); font-size: .92rem; font-weight: 600; }
.genre:hover { border-color: var(--primary); }
.btn.fav { color: var(--primary); border-color: var(--primary); }
.thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 14px; }
.thumb-card {
  display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 12px; align-items: center; padding: 8px; border-radius: 12px; text-align: left;
  background: var(--surface); border: 1px solid var(--border); color: inherit; font: inherit; cursor: pointer; transition: border-color .15s, transform .15s var(--ease);
}
.thumb-card:hover { border-color: var(--primary); transform: translateY(-2px); }
.thumb-card.current { border-color: var(--primary); }
.thumb-img { position: relative; aspect-ratio: 3 / 4; border-radius: 8px; overflow: hidden; background: var(--surface-2); display: block; }
.thumb-img img { width: 100%; height: 100%; object-fit: cover; }
.thumb-lock { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, .45); color: var(--primary); }
.thumb-text { display: flex; flex-direction: column; gap: 4px; min-width: 0; font-size: .98rem; }
.thumb-text b { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.show-all { margin: 16px auto 0; display: flex; }
</style>
