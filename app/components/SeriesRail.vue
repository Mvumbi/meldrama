<script setup lang="ts">
import type { SeriesSummary } from '~/utils/types'

// Rangée d'une ligne (comme DramaBox) : le nombre d'affiches suit la largeur de l'écran.
// Téléphone : 2 colonnes, affiches un peu plus grandes. « Plus » ouvre la liste complète.
const props = withDefaults(defineProps<{ title: string; series: SeriesSummary[]; to?: string; rows?: 1 | 2 }>(), { rows: 1 })
const items = computed(() => props.series.slice(0, 12))
</script>

<template>
  <section class="section rail">
    <div class="section-head">
      <h2>{{ title }}</h2>
      <NuxtLink v-if="to" :to="to" class="more">Plus <AppIcon name="chevron-right" :size="16" /></NuxtLink>
    </div>
    <div v-reveal="{ selector: '.cell', stagger: 0.05 }" class="poster-grid row-grid" :class="`rows-${rows}`">
      <div v-for="(item, i) in items" :key="item.id" class="cell">
        <SeriesCard :series="item" :eager="i < 6" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.more { display: inline-flex; align-items: center; gap: 2px; }
/* Téléphone : 2 affiches par ligne, plus grandes. */
@media (max-width: 479px) { .row-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px 12px; } }
/* Nombre d'affiches selon la largeur : 1 ligne (ou 2) exactement, sans trou. */
.rows-1 .cell { display: none; } .rows-1 .cell:nth-child(-n + 4) { display: block; }
@media (min-width: 480px) { .rows-1 .cell { display: none; } .rows-1 .cell:nth-child(-n + 3) { display: block; } }
@media (min-width: 820px) { .rows-1 .cell { display: none; } .rows-1 .cell:nth-child(-n + 4) { display: block; } }
@media (min-width: 1180px) { .rows-1 .cell { display: none; } .rows-1 .cell:nth-child(-n + 5) { display: block; } }
@media (min-width: 1600px) { .rows-1 .cell { display: none; } .rows-1 .cell:nth-child(-n + 6) { display: block; } }
.rows-2 .cell { display: none; } .rows-2 .cell:nth-child(-n + 4) { display: block; }
@media (min-width: 480px) { .rows-2 .cell { display: none; } .rows-2 .cell:nth-child(-n + 6) { display: block; } }
@media (min-width: 820px) { .rows-2 .cell { display: none; } .rows-2 .cell:nth-child(-n + 8) { display: block; } }
@media (min-width: 1180px) { .rows-2 .cell { display: none; } .rows-2 .cell:nth-child(-n + 10) { display: block; } }
@media (min-width: 1600px) { .rows-2 .cell { display: none; } .rows-2 .cell:nth-child(-n + 12) { display: block; } }
</style>
