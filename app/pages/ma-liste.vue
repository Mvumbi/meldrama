<script setup lang="ts">
import type { LibraryItem } from '~/composables/useLibrary'
import type { SeriesSummary } from '~/utils/types'

const library = useLibrary()
const tab = ref<'history' | 'favorites'>('history')
const items = computed(() => (tab.value === 'history' ? library.history.value : library.favorites.value))

function asSummary(item: LibraryItem): SeriesSummary {
  return { id: 0, slug: item.slug, title: item.title, cover_vertical: item.cover, cover_horizontal: null, categories: [], episodes_count: item.episodes, is_new: false }
}
function remove(item: LibraryItem) {
  if (tab.value === 'history') library.removeFromHistory(item.slug)
  else library.toggleFavorite(asSummary(item))
}
const { confirmAction } = useConfirm()
async function clearAll() {
  if (await confirmAction({
    title: 'Effacer l’historique ?',
    message: 'Tout l’historique de visionnage de cet appareil sera supprimé.',
    confirmLabel: 'Effacer',
    danger: true,
  })) library.clearHistory()
}
useSeoMeta({ title: 'Ma liste', robots: 'noindex' })
</script>

<template>
  <div class="page container">
    <div class="head">
      <h1>Ma liste</h1>
      <ClientOnly>
        <button v-if="tab === 'history' && library.history.value.length" type="button" class="btn btn-ghost btn-sm" @click="clearAll">
          <AppIcon name="trash" :size="16" /> Effacer
        </button>
      </ClientOnly>
    </div>
    <div class="tabs" role="tablist">
      <button role="tab" :aria-selected="tab === 'history'" class="chip" :class="{ active: tab === 'history' }" @click="tab = 'history'">Historique</button>
      <button role="tab" :aria-selected="tab === 'favorites'" class="chip" :class="{ active: tab === 'favorites' }" @click="tab = 'favorites'">Mes favoris</button>
    </div>

    <ClientOnly>
      <StateMessage
        v-if="!items.length"
        :icon="tab === 'history' ? 'play' : 'heart'"
        :title="tab === 'history' ? 'Aucune série regardée' : 'Ta liste est vide'"
        :text="tab === 'history' ? 'Les séries que tu regardes apparaîtront ici.' : 'Appuie sur le cœur d’une série pour la garder ici.'"
        action="Découvrir des séries"
        to="/explorer"
      />
      <div v-else v-reveal="{ selector: '.item', stagger: 0.03 }" class="poster-grid">
        <div v-for="item in items" :key="item.slug" class="item">
          <SeriesCard :series="asSummary(item)" :progress="tab === 'history' && item.episodes ? (item.lastEpisode / item.episodes) * 100 : 0" />
          <div class="item-meta">
            <span v-if="item.completed" class="done"><AppIcon name="trophy" :size="14" /> Série terminée</span>
            <span v-else-if="item.lastEpisode" class="faint">Ép. {{ item.lastEpisode }} / {{ item.episodes }}</span>
            <button type="button" class="remove" :aria-label="`Retirer ${item.title}`" @click="remove(item)"><AppIcon name="close" :size="16" /></button>
          </div>
        </div>
      </div>
      <template #fallback><PosterSkeleton :count="6" /></template>
    </ClientOnly>
  </div>
</template>

<style scoped>
.head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.tabs { display: flex; gap: 8px; margin: 18px 0 22px; }
.item-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: .8rem; margin-top: 2px; }
.done { display: inline-flex; align-items: center; gap: 4px; color: var(--gold); font-weight: 700; }
.remove { margin-left: auto; width: 30px; height: 30px; border-radius: 50%; border: 1px solid var(--border); background: var(--surface); color: var(--muted); display: grid; place-items: center; cursor: pointer; }
</style>
