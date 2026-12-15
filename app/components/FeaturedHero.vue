<script setup lang="ts">
import type { SeriesDetail } from '~/utils/types'

// Mise en avant : une grande série à gauche, deux à droite (inspiré de DramaBox, à la sauce MelDrama).
const props = defineProps<{ items: SeriesDetail[] }>()
const main = computed(() => props.items[0])
const side = computed(() => props.items.slice(1, 3))
</script>

<template>
  <section v-if="main" class="featured">
    <NuxtLink v-reveal="{ y: 30 }" :to="`/serie/${main.slug}`" class="big">
      <div class="big-poster">
        <img v-if="main.cover_vertical" :src="main.cover_vertical" :alt="`Affiche de ${main.title}`" fetchpriority="high">
        <span v-if="main.is_new" class="badge badge-new corner">Nouveau</span>
      </div>
      <div class="big-body">
        <p class="kicker"><AppIcon name="sparkles" :size="14" /> À la une</p>
        <h2 class="big-title">{{ main.title }}</h2>
        <p class="count">{{ main.episodes.length }} épisodes · {{ main.episodes.filter((e) => e.is_free).length }} gratuits<template v-if="main.view_count"> · {{ viewsLabel(main.view_count) }}</template></p>
        <p class="synopsis">{{ main.synopsis }}</p>
        <div class="spacer" />
        <div class="tags">
          <span v-for="c in main.categories" :key="c.id" class="tag">{{ c.name }}</span>
        </div>
        <span class="btn btn-primary cta"><AppIcon name="play" :size="18" /> <span class="cta-long">Regarder l’épisode 1</span><span class="cta-short">Regarder</span></span>
      </div>
      <div class="glow" />
    </NuxtLink>

    <div v-reveal="{ selector: '.small', stagger: 0.12, y: 30 }" class="side">
      <NuxtLink v-for="s in side" :key="s.id" :to="`/serie/${s.slug}`" class="small">
        <div class="small-poster">
          <img v-if="s.cover_vertical" :src="s.cover_vertical" alt="" loading="eager">
        </div>
        <div class="small-body">
          <h3>{{ s.title }}</h3>
          <p class="count">{{ s.episodes.length }} épisodes<template v-if="s.view_count"> · {{ viewsLabel(s.view_count) }}</template></p>
          <p class="synopsis small-syn">{{ s.synopsis }}</p>
          <div class="tags">
            <span v-for="c in s.categories.slice(0, 2)" :key="c.id" class="tag">{{ c.name }}</span>
          </div>
        </div>
      </NuxtLink>
    </div>
  </section>
</template>

<style scoped>
.featured { display: grid; gap: 18px; grid-template-columns: 1fr; }
.big, .small {
  position: relative; display: grid; overflow: hidden; border-radius: 18px; background: var(--surface);
  border: 1px solid var(--border); isolation: isolate; transition: transform .35s var(--ease), border-color .35s, box-shadow .35s;
}
/* Mobile : carte horizontale compacte (affiche à gauche) */
.big { grid-template-columns: 140px minmax(0, 1fr); }
.big-poster { position: relative; aspect-ratio: 3 / 4; overflow: hidden; }
.big-poster img, .small-poster img { width: 100%; height: 100%; object-fit: cover; transition: transform .8s var(--ease); }
.corner { position: absolute; top: 12px; left: 12px; }
.big-body { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; min-width: 0; }
@media (max-width: 639px) {
  .big .synopsis { -webkit-line-clamp: 3; font-size: .86rem; }
  .big .tags, .big .spacer, .big .kicker { display: none; }
  .big .cta { min-height: 38px; padding: 0 14px; font-size: .85rem; }
  .big-title { font-size: 1.12rem; }
  .corner { top: 8px; left: 8px; }
}
.kicker { display: inline-flex; align-items: center; gap: 6px; color: var(--gold); font-weight: 800; font-size: .78rem; letter-spacing: .08em; text-transform: uppercase; }
.big-title { font-size: clamp(1.3rem, 1.2vw + .95rem, 2rem); font-weight: 850; color: var(--primary); line-height: 1.15; }
.count { font-weight: 650; font-size: .9rem; }
.synopsis { color: var(--muted); font-size: .94rem; display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; }
.spacer { flex: 1; }
.tags { display: flex; flex-wrap: wrap; gap: 6px; }
.tag { padding: 5px 12px; border-radius: 999px; font-size: .82rem; font-weight: 600; background: var(--surface-2); border: 1px solid var(--border); color: var(--muted); }
.cta { align-self: flex-start; margin-top: 6px; }
.cta-short { display: none; }
.glow { display: none; position: absolute; z-index: -1; right: -120px; top: -120px; width: 360px; height: 360px; border-radius: 50%; background: radial-gradient(circle, rgba(224, 38, 43, .22), transparent 70%); }
.side { display: grid; gap: 18px; }
.small { grid-template-columns: 116px minmax(0, 1fr); }
.small-poster { aspect-ratio: 3 / 4; overflow: hidden; }
.small-body { padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.small-body h3 { font-size: 1.05rem; font-weight: 750; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.small-syn { -webkit-line-clamp: 3; font-size: .86rem; }
/* Téléphones étroits : affiche plus petite, textes et bouton plus compacts. */
@media (max-width: 420px) {
  .featured, .side { gap: 14px; }
  .big { grid-template-columns: 112px minmax(0, 1fr); }
  .small { grid-template-columns: 100px minmax(0, 1fr); }
  .big-body, .small-body { padding: 12px; gap: 5px; }
  .big-title { font-size: 1.12rem; }
  .small-body h3 { font-size: 1.02rem; }
  .count { font-size: .86rem; }
  .big .synopsis { -webkit-line-clamp: 2; font-size: .82rem; }
  .small-syn { -webkit-line-clamp: 2; font-size: .84rem; }
  .small .tags .tag:nth-child(n + 2) { display: none; }
  .tag { padding: 3px 10px; font-size: .76rem; }
  .big .cta { min-height: 36px; padding: 0 14px; }
  .cta-long { display: none; }
  .cta-short { display: inline; }
}
@media (hover: hover) {
  .big:hover, .small:hover { transform: translateY(-3px); border-color: rgba(224, 38, 43, .45); box-shadow: 0 20px 50px rgba(0, 0, 0, .3); }
  .big:hover img, .small:hover img { transform: scale(1.05); }
}
@media (min-width: 640px) {
  .big { grid-template-columns: minmax(220px, 38%) minmax(0, 1fr); }
  .big-poster { aspect-ratio: auto; min-height: 100%; max-height: none; }
  .big-body { padding: 26px 28px; gap: 10px; }
  .small { grid-template-columns: 150px minmax(0, 1fr); }
}
@media (min-width: 1024px) {
  .featured { grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr); align-items: stretch; }
  .big { min-height: 500px; }
  .side { grid-template-rows: 1fr 1fr; }
  .small { grid-template-columns: 38% minmax(0, 1fr); }
  .small-poster { aspect-ratio: auto; min-height: 100%; }
}
</style>
