<script setup lang="ts">
import type { Paged } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'audit.view' })

interface Entry { id: number; created_at: string; action: string; actor: string; target_type: string; target: string; details: Record<string, unknown>; ip: string | null }

const ACTIONS: Record<string, string> = {
  'role.create': 'Rôle créé', 'role.update': 'Rôle modifié', 'role.delete': 'Rôle supprimé',
  'staff.add': 'Membre ajouté', 'staff.update': 'Membre modifié', 'staff.remove': 'Membre retiré',
  'user.activate': 'Compte réactivé', 'user.deactivate': 'Compte désactivé',
  'series.publish': 'Série publiée', 'series.unpublish': 'Série dépubliée', 'series.announce': 'Nouvelle série annoncée (notification)',
  'pricing.update': 'Taux de change modifié', 'pricing.plan_update': 'Prix d\'une offre modifié',
  'series.create': 'Série créée', 'series.update': 'Série modifiée', 'series.delete': 'Série supprimée',
  'episode.create': 'Épisode ajouté', 'episode.update': 'Épisode modifié', 'episode.delete': 'Épisode supprimé',
  'episode.publish': 'Épisode publié', 'episode.unpublish': 'Épisode masqué', 'episode.video_upload': 'Vidéo envoyée',
  'report.pdf': 'Rapport PDF exporté', 'report.csv': 'Export CSV',
  'user.unlock': 'Compte débloqué', 'user.lock': 'Compte verrouillé', 'user.confirm_email': 'Email confirmé à la main',
  'user.purge_unverified': 'Inscriptions robots supprimées',
  'user.create': 'Compte client créé',
  'user.update': 'Compte client modifié',
  'user.delete': 'Compte client supprimé',
  'subscription.grant': 'Premium offert', 'subscription.revoke': 'Premium retiré',
  'category.create': 'Catégorie créée', 'category.update': 'Catégorie modifiée', 'category.delete': 'Catégorie supprimée',
  'banner.create': 'Bannière créée', 'banner.update': 'Bannière modifiée', 'banner.delete': 'Bannière supprimée',
  'settings.update': 'Paramètres modifiés', 'country.update': 'Pays modifié', 'operator.update': 'Opérateur modifié',
}
const FILTERS = [
  { value: '', label: 'Toutes les actions' }, { value: 'staff', label: 'Équipe' }, { value: 'role', label: 'Rôles' },
  { value: 'user', label: 'Utilisateurs' }, { value: 'series', label: 'Séries' }, { value: 'episode', label: 'Épisodes' }, { value: 'pricing', label: 'Tarifs' }, { value: 'report', label: 'Exports' },
  { value: 'subscription', label: 'Abonnements' }, { value: 'category', label: 'Catégories' }, { value: 'banner', label: 'Bannières' },
  { value: 'country', label: 'Pays' }, { value: 'operator', label: 'Opérateurs' },
]

const api = useApi()
const PAGE_SIZE = 30
const page = ref(1)
const action = ref('')
const search = ref('')
const days = ref('')
const activeFilters = computed(() => [action.value, search.value.trim(), days.value].filter(Boolean).length)
function resetFilters() { action.value = ''; search.value = ''; days.value = '' }
const data = ref<Paged<Entry> | null>(null)
const error = ref('')
const loading = ref(true)

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await api<Paged<Entry>>('admin/audit', {
      query: { page: page.value, page_size: PAGE_SIZE, action: action.value, search: search.value.trim(), days: days.value },
    })
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
watch([action, days], () => { page.value = 1; load() })
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => { clearTimeout(timer); timer = setTimeout(() => { page.value = 1; load() }, 350) })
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
      <label class="adm-search">
        <AppIcon name="search" :size="18" />
        <input v-model="search" type="search" class="adm-input" placeholder="Auteur, cible ou adresse IP" aria-label="Rechercher dans le journal">
      </label>
      <select v-model="action" class="adm-input adm-select" aria-label="Type d'action">
        <option v-for="f in FILTERS" :key="f.value" :value="f.value">{{ f.label }}</option>
      </select>
      <select v-model="days" class="adm-input adm-select" aria-label="Période">
        <option value="">Depuis le début</option>
        <option value="1">Aujourd'hui</option>
        <option value="7">7 derniers jours</option>
        <option value="30">30 derniers jours</option>
        <option value="90">90 derniers jours</option>
        <option value="365">12 derniers mois</option>
      </select>
      <button v-if="activeFilters" type="button" class="btn btn-ghost btn-sm" @click="resetFilters">
        <AppIcon name="close" :size="15" /> Réinitialiser ({{ activeFilters }})
      </button>
    </div>
    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />
    <div v-else-if="data" class="adm-card">
      <div class="adm-card-head"><h2>Journal des actions</h2><p>{{ num(data.count) }} action{{ data.count > 1 ? 's' : '' }} · qui a fait quoi, et quand</p></div>
      <div v-if="data.results.length" class="adm-table-wrap">
        <table class="adm-table cards">
          <thead><tr><th>Date</th><th>Auteur</th><th>Action</th><th>Cible</th><th>Détails</th></tr></thead>
          <tbody>
            <tr v-for="e in data.results" :key="e.id">
              <td data-label="Date" class="nowrap">{{ dateTime(e.created_at) }}</td>
              <td data-label="Auteur" class="clip">{{ e.actor }}<small v-if="e.ip" class="adm-sub">{{ e.ip }}</small></td>
              <td class="cell-main"><span class="adm-tag">{{ ACTIONS[e.action] || e.action }}</span></td>
              <td data-label="Cible" class="cell-wide clip">{{ e.target || '—' }}</td>
              <td data-label="Détails" class="cell-wide muted">{{ describe(e) || '—' }}</td>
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
