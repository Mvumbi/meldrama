<script setup lang="ts">
import type { Paged } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'audit.view' })

interface Entry { id: number; created_at: string; action: string; actor: string; target_type: string; target: string; details: Record<string, unknown>; ip: string | null }

const ACTIONS: Record<string, string> = {
  'role.create': 'Rôle créé', 'role.update': 'Rôle modifié', 'role.delete': 'Rôle supprimé',
  'staff.add': 'Membre ajouté', 'staff.update': 'Membre modifié', 'staff.remove': 'Membre retiré',
  'user.activate': 'Compte réactivé', 'user.deactivate': 'Compte désactivé',
  'series.publish': 'Série publiée', 'series.unpublish': 'Série dépubliée',
  'pricing.update': 'Taux de change modifié', 'pricing.plan_update': 'Prix d\'une offre modifié',
  'series.create': 'Série créée', 'series.update': 'Série modifiée', 'series.delete': 'Série supprimée',
  'episode.create': 'Épisode ajouté', 'episode.update': 'Épisode modifié', 'episode.delete': 'Épisode supprimé',
  'episode.publish': 'Épisode publié', 'episode.unpublish': 'Épisode masqué', 'episode.video_upload': 'Vidéo envoyée',
  'report.pdf': 'Rapport PDF exporté', 'report.csv': 'Export CSV',
}
const FILTERS = [
  { value: '', label: 'Toutes les actions' }, { value: 'staff', label: 'Équipe' }, { value: 'role', label: 'Rôles' },
  { value: 'user', label: 'Utilisateurs' }, { value: 'series', label: 'Séries' }, { value: 'episode', label: 'Épisodes' }, { value: 'pricing', label: 'Tarifs' }, { value: 'report', label: 'Exports' },
]

const api = useApi()
const PAGE_SIZE = 30
const page = ref(1)
const action = ref('')
const data = ref<Paged<Entry> | null>(null)
const error = ref('')
const loading = ref(true)

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await api<Paged<Entry>>('admin/audit', { query: { page: page.value, page_size: PAGE_SIZE, action: action.value } })
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
watch(action, () => { page.value = 1; load() })
watch(page, load)
onMounted(load)

function describe(e: Entry) {
  const d = e.details || {}
  const parts: string[] = []
  if (typeof d.role === 'string') parts.push(`rôle : ${d.role}`)
  if (Array.isArray(d.role)) parts.push(`rôle : ${d.role[0]} → ${d.role[1]}`)
  if (typeof d.is_active === 'boolean') parts.push(d.is_active ? 'accès rétabli' : 'accès suspendu')
  if (Array.isArray(d.permissions)) parts.push(`${(d.permissions.at(-1) as string[] | undefined)?.length ?? d.permissions.length} permission(s)`)
  if (typeof d.filters === 'string') parts.push(`filtres : ${d.filters}`)
  if (d.new_account === true) parts.push('nouveau compte')
  return parts.join(' · ')
}
</script>

<template>
  <div>
    <div class="adm-toolbar">
      <select v-model="action" class="adm-input adm-select" aria-label="Type d'action">
        <option v-for="f in FILTERS" :key="f.value" :value="f.value">{{ f.label }}</option>
      </select>
    </div>
    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />
    <div v-else-if="data" class="adm-card">
      <div class="adm-card-head"><h2>Journal des actions</h2><p>qui a fait quoi, et quand</p></div>
      <div v-if="data.results.length" class="adm-table-wrap">
        <table class="adm-table">
          <thead><tr><th>Date</th><th>Auteur</th><th>Action</th><th>Cible</th><th>Détails</th></tr></thead>
          <tbody>
            <tr v-for="e in data.results" :key="e.id">
              <td class="nowrap">{{ dateTime(e.created_at) }}</td>
              <td class="clip">{{ e.actor }}<small v-if="e.ip" class="adm-sub">{{ e.ip }}</small></td>
              <td><span class="adm-tag">{{ ACTIONS[e.action] || e.action }}</span></td>
              <td class="clip">{{ e.target || '—' }}</td>
              <td class="muted">{{ describe(e) || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else-if="!loading" class="adm-empty">Aucune action enregistrée.</p>
      <AdminPager v-model="page" :count="data.count" :page-size="PAGE_SIZE" />
    </div>
  </div>
</template>

<style scoped>
.nowrap { white-space: nowrap; }
</style>
