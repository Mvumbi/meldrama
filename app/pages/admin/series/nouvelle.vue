<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'series.manage' })

const toast = useToast()

function created(series: { id: number; title: string }) {
  toast.show(`« ${series.title} » est créée. Ajoutez maintenant les épisodes.`)
  navigateTo(`/admin/series/${series.id}`)
}
</script>

<template>
  <div>
    <NuxtLink to="/admin/series" class="back"><AppIcon name="arrow-left" :size="15" /> Toutes les séries</NuxtLink>
    <section class="adm-card form-card">
      <div class="adm-card-head">
        <h2>Nouvelle série</h2>
        <p>Les épisodes et leurs vidéos s'ajoutent à l'étape suivante.</p>
      </div>
      <AdminSeriesForm @saved="created" @cancel="navigateTo('/admin/series')" />
    </section>
  </div>
</template>

<style scoped>
.back { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: .86rem; margin-bottom: 12px; }
.back:hover { color: var(--text); }
.form-card { max-width: 860px; }
</style>
