<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'series.view' })

const api = useApi()
const admin = useAdmin()
const toast = useToast()
const { confirmAction } = useConfirm()
const free = ref<number | null>(null)
const saved = ref<number | null>(null)
const error = ref('')
const busy = ref(false)

async function load() {
  error.value = ''
  try {
    const res = await api<{ free_episodes_count: number }>('admin/settings')
    free.value = saved.value = res.free_episodes_count
  } catch (e) {
    error.value = (e as Error).message
  }
}
onMounted(load)

async function save() {
  if (free.value === null || busy.value) return
  if (!(await confirmAction({
    title: 'Enregistrer les paramètres ?',
    message: `Chaque série aura ${free.value} épisode(s) gratuit(s). Le changement est immédiat pour tout le monde.`,
    confirmLabel: 'Enregistrer',
  }))) return
  busy.value = true
  try {
    const res = await api<{ free_episodes_count: number }>('admin/settings', { method: 'PATCH', body: { free_episodes_count: free.value } })
    free.value = saved.value = res.free_episodes_count
    toast.show('Paramètres enregistrés.')
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />
    <form v-else-if="free !== null" class="adm-card box" @submit.prevent="save">
      <div class="adm-card-head"><h2>Épisodes gratuits</h2></div>
      <p class="muted">
        Les épisodes numérotés jusqu'à ce nombre sont visibles par tout le monde, sans compte ni abonnement.
        Les suivants affichent un cadenas et demandent Premium.
      </p>
      <div class="row">
        <div class="adm-field">
          <label for="free-count">Épisodes gratuits par série</label>
          <input id="free-count" v-model.number="free" v-numeric="{ max: 2 }" class="adm-input" type="text" :disabled="!admin.can('series.manage')">
        </div>
        <button v-if="admin.can('series.manage')" type="submit" class="btn btn-primary" :disabled="busy || free === saved || free < 0 || free > 50">
          Enregistrer
        </button>
      </div>
      <p class="example muted">Exemple : avec {{ free }}, les épisodes 1<template v-if="free > 1"> à {{ free }}</template> sont gratuits<template v-if="free === 0"> (aucun épisode gratuit)</template>.</p>
    </form>
  </div>
</template>

<style scoped>
.box { max-width: 640px; }
.row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; margin-top: 14px; }
.row .adm-field { flex: 0 1 240px; }
.example { margin-top: 10px; font-size: .88rem; }
</style>
