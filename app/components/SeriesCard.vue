<script setup lang="ts">
import type { SeriesSummary } from '~/utils/types'

// Carte d'affiche : hauteur identique partout (affiche 2:3 + titre sur 2 lignes + genre).
const props = withDefaults(defineProps<{ series: SeriesSummary; eager?: boolean; progress?: number; showGenre?: boolean }>(), { showGenre: true })
const library = useLibrary()
const mounted = useMounted()
const completed = computed(() => mounted.value && library.isCompleted(props.series.slug))
const genre = computed(() => props.series.categories[0])
</script>

<template>
  <NuxtLink :to="`/serie/${series.slug}`" class="card-link" :aria-label="series.title">
    <div class="poster">
      <img
        v-if="series.cover_vertical"
        :src="series.cover_vertical"
        :alt="`Affiche de la série ${series.title}`"
        :loading="eager ? 'eager' : 'lazy'"
        decoding="async"
        width="300"
        height="450"
      >
      <div v-else class="poster-fallback">{{ series.title.slice(0, 1) }}</div>
      <div class="poster-shade" />
      <span v-if="series.is_new" class="badge badge-new corner">Nouveau</span>
      <span v-if="completed" class="badge badge-gold corner right" title="Série terminée"><AppIcon name="trophy" :size="12" /></span>
      <div class="meta">
        <span class="episodes"><span class="dot-play"><AppIcon name="play" :size="9" /></span>{{ series.episodes_count }}<span class="ep-word">épisodes</span><span class="ep-short">ép.</span></span>
        <span v-if="series.view_count" class="views"><AppIcon name="eye" :size="13" />{{ formatViews(series.view_count) }}</span>
      </div>
      <div v-if="progress" class="progress"><i :style="{ width: `${Math.min(100, Math.max(4, progress))}%` }" /></div>
      <span class="play"><AppIcon name="play" :size="22" /></span>
    </div>
    <p class="title">{{ series.title }}</p>
    <span v-if="showGenre && genre" class="genre">{{ genre.name }}</span>
  </NuxtLink>
</template>

<style scoped>
.card-link { display: block; min-width: 0; }
.poster {
  position: relative; aspect-ratio: 3 / 4; border-radius: 12px; overflow: hidden;
  background: var(--surface-2); isolation: isolate; box-shadow: 0 6px 20px rgba(0, 0, 0, .18);
}
.poster img { width: 100%; height: 100%; object-fit: cover; transition: transform .6s var(--ease); }
.poster-fallback { width: 100%; height: 100%; display: grid; place-items: center; font-size: 2.4rem; font-weight: 900; background: var(--brand-gradient); color: #fff; }
.poster-shade { position: absolute; inset: 0; background: linear-gradient(to top, rgba(0, 0, 0, .72), transparent 38%); }
.corner { position: absolute; top: 8px; left: 8px; }
.corner.right { left: auto; right: 8px; }
.meta {
  position: absolute; left: 10px; right: 10px; bottom: 9px; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  color: #fff; font-weight: 600; text-shadow: 0 1px 6px rgba(0, 0, 0, .6); white-space: nowrap;
}
.episodes { display: inline-flex; align-items: center; gap: 6px; min-width: 0; font-size: .84rem; }
.views { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; font-size: .8rem; }
.ep-short { display: none; }
/* Affiche étroite (téléphone) : « 12 ép. » au lieu de « 12 épisodes » pour laisser la place aux vues. */
.poster { container-type: inline-size; }
@container (max-width: 175px) {
  .meta { left: 8px; right: 8px; bottom: 8px; gap: 6px; }
  .episodes { font-size: .76rem; gap: 4px; }
  .views { font-size: .74rem; }
  .ep-word { display: none; }
  .ep-short { display: inline; }
}
/* Très étroite (3 affiches par ligne sur téléphone) : vues masquées, texte compact. */
@container (max-width: 130px) {
  .views { display: none; }
  .dot-play { width: 15px; height: 15px; }
}
.dot-play { width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; background: rgba(255, 255, 255, .92); color: #111; }
.progress { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: rgba(255, 255, 255, .25); }
.progress i { display: block; height: 100%; background: var(--brand-gradient); }
.play {
  position: absolute; inset: 0; margin: auto; width: 60px; height: 60px; border-radius: 50%; display: grid; place-items: center;
  background: var(--brand-gradient); color: #fff; opacity: 0; transform: scale(.7); transition: all .3s var(--ease);
  box-shadow: 0 10px 30px rgba(224, 38, 43, .5);
}
.title {
  margin-top: 8px; font-weight: 650; font-size: .92rem; line-height: 1.3;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  min-height: calc(1.3em * 2);
}
.genre {
  display: inline-block; max-width: 100%; margin-top: 6px; padding: 2px 9px; border-radius: 999px; font-size: .74rem; font-weight: 600;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--muted); background: var(--surface-2); border: 1px solid var(--border);
}
@media (max-width: 480px) {
  .poster { border-radius: 10px; box-shadow: 0 4px 12px rgba(0, 0, 0, .14); }
  .title { font-size: .84rem; margin-top: 6px; }
  .corner { top: 6px; left: 6px; }
  .corner :deep(.badge), .badge.corner { height: 1.3rem; padding: 0 .4rem; font-size: .62rem; }
}
@media (hover: hover) {
  .card-link:hover .poster img { transform: scale(1.07); }
  .card-link:hover .play { opacity: 1; transform: scale(1); }
  .card-link:hover .title { color: var(--primary); }
}
</style>
