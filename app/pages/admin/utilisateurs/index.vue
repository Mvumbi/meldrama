<script setup lang="ts">
import type { Paged } from '~/utils/admin'
import { DEVICE_ICONS, DEVICE_LABELS } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'users.view' })

interface UserRow {
  id: number; email: string; full_name: string; phone: string; date_joined: string; last_login: string | null
  is_active: boolean; is_subscribed: boolean; purchases: number; country_code: string; city: string
  email_verified?: boolean
  auth_providers?: string[]
  security?: { state: 'ok' | 'blocked' | 'locked'; minutes?: number }
  device_type: string; role: string
}

const api = useApi()
const PAGE_SIZE = 25
const page = ref(1)
const search = ref('')
const filter = ref('')
const ordering = ref('recent')
const country = ref('')
const joined = ref('')
// Pays les plus fréquents du public MelDrama (le filtre porte sur la dernière visite connue).
const COUNTRIES = ['CG', 'CD', 'CM', 'GA', 'CF', 'TD', 'GQ', 'CI', 'SN', 'BJ', 'BF', 'ML', 'NE', 'TG', 'GN', 'FR', 'BE', 'CA', 'US']
const activeFilters = computed(() => [search.value.trim(), filter.value, country.value, joined.value].filter(Boolean).length)
function resetFilters() {
  search.value = ''; filter.value = ''; country.value = ''; joined.value = ''
}
const data = ref<Paged<UserRow> | null>(null)
const loading = ref(true)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await api<Paged<UserRow>>('admin/users', {
      query: { page: page.value, page_size: PAGE_SIZE, search: search.value.trim(), filter: filter.value, ordering: ordering.value,
        country: country.value, joined_days: joined.value },
    })
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => { clearTimeout(timer); timer = setTimeout(() => { page.value = 1; load() }, 350) })
watch([filter, ordering, country, joined], () => { page.value = 1; load() })
watch(page, load)
onMounted(load)

// Inscriptions jamais confirmées (robots) : suppression manuelle, en plus de la suppression automatique.
const admin = useAdmin()
const toast = useToast()
const { confirmAction } = useConfirm()
const purgeOpen = ref(false)
const purgeCount = ref<number | null>(null)
const purging = ref(false)
async function openPurge() {
  purgeOpen.value = true
  purgeCount.value = null
  try {
    purgeCount.value = (await api<{ count: number }>('admin/users/purge-unverified', { query: { hours: 1 } })).count
  } catch (e) {
    toast.show((e as Error).message, 'error')
  }
}
// Création d'un compte client
const createOpen = ref(false)
const createBusy = ref(false)
const createErrors = ref<Record<string, string>>({})
const createKey = ref(0)
function openCreate() { createErrors.value = {}; createKey.value++; createOpen.value = true }
async function createUser(value: Record<string, unknown>) {
  if (!(await confirmAction({
    title: 'Créer ce compte ?',
    message: `Un compte sera créé pour ${String(value.email || '')}.`,
    confirmLabel: 'Créer le compte',
  }))) return
  createBusy.value = true
  createErrors.value = {}
  try {
    const row = await api<UserRow>('admin/users', { method: 'POST', body: value })
    toast.show('Compte créé.')
    createOpen.value = false
    await navigateTo(`/admin/utilisateurs/${row.id}`)
  } catch (e) {
    const err = e as ApiError
    createErrors.value = Object.keys(err.fields || {}).length ? err.fields : { detail: err.message }
  } finally {
    createBusy.value = false
  }
}

// Export PDF de la liste, avec les filtres affichés.
const canExport = computed(() => admin.can('reports.export'))
const exportUrl = computed(() => {
  const params = new URLSearchParams({ report: 'users', ordering: ordering.value })
  if (search.value.trim()) params.set('search', search.value.trim())
  if (filter.value) params.set('filter', filter.value)
  if (country.value) params.set('country', country.value)
  if (joined.value) params.set('joined_days', joined.value)
  return `/api/admin/export/pdf?${params.toString()}`
})

async function purge() {
  purging.value = true
  try {
    const res = await api<{ deleted: number }>('admin/users/purge-unverified', { method: 'POST', body: { hours: 1 } })
    toast.show(`${res.deleted} inscription(s) non confirmée(s) supprimée(s).`)
    purgeOpen.value = false
    await load()
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    purging.value = false
  }
}
</script>

<template>
  <div>
    <div class="adm-toolbar">
      <label class="adm-search">
        <AppIcon name="search" :size="18" />
        <input v-model="search" type="search" class="adm-input" placeholder="Nom, email ou téléphone" aria-label="Rechercher un utilisateur">
      </label>
      <select v-model="filter" class="adm-input adm-select" aria-label="Filtre">
        <option value="">Tous les comptes</option>
        <option value="subscribed">Abonnés actifs</option>
        <option value="inactive">Comptes désactivés</option>
        <option value="staff">Équipe</option>
        <option value="buyers">Ont déjà acheté</option>
        <option value="never_bought">N'ont jamais acheté</option>
        <option value="unverified">Email non confirmé</option>
        <option value="locked">Bloqués ou verrouillés</option>
        <option value="google">Inscrits avec Google</option>
      </select>
      <select v-model="joined" class="adm-input adm-select" aria-label="Date d'inscription">
        <option value="">Toutes les inscriptions</option>
        <option value="1">Inscrits aujourd'hui</option>
        <option value="7">Inscrits sous 7 jours</option>
        <option value="30">Inscrits sous 30 jours</option>
        <option value="90">Inscrits sous 90 jours</option>
        <option value="365">Inscrits sous 12 mois</option>
      </select>
      <select v-model="country" class="adm-input adm-select" aria-label="Pays">
        <option value="">Tous les pays</option>
        <option v-for="c in COUNTRIES" :key="c" :value="c">{{ flag(c) }} {{ countryName(c) }}</option>
      </select>
      <select v-model="ordering" class="adm-input adm-select" aria-label="Trier">
        <option value="recent">Inscrits récemment</option>
        <option value="oldest">Plus anciens</option>
        <option value="login">Dernière activité</option>
        <option value="purchases">Plus d'achats</option>
      </select>
      <button v-if="activeFilters" type="button" class="btn btn-ghost btn-sm" @click="resetFilters">
        <AppIcon name="close" :size="15" /> Réinitialiser ({{ activeFilters }})
      </button>
      <a v-if="canExport" :href="exportUrl" class="btn btn-ghost btn-sm" download>
        <AppIcon name="download" :size="15" /> Exporter en PDF
      </a>
      <button v-if="admin.can('users.manage')" type="button" class="btn btn-ghost btn-sm" @click="openPurge">
        <AppIcon name="trash" :size="15" /> Inscriptions robots
      </button>
      <button v-if="admin.can('users.manage')" type="button" class="btn btn-primary btn-sm" @click="openCreate">
        <AppIcon name="plus" :size="15" /> Nouvel utilisateur
      </button>
    </div>

    <AppModal :open="createOpen" title="Créer un compte client" @close="createOpen = false">
      <AdminUserForm :key="createKey" mode="create" :errors="createErrors" :busy="createBusy" @submit="createUser" @cancel="createOpen = false" />
    </AppModal>

    <AppModal :open="purgeOpen" title="Supprimer les inscriptions jamais confirmées ?" @close="purgeOpen = false">
      <p class="muted">
        Comptes dont l'adresse email n'a jamais été confirmée depuis plus d'une heure, sans aucun paiement :
        ce sont presque toujours des robots. Ils sont aussi supprimés automatiquement après 24 h.
      </p>
      <p class="purge-count"><b>{{ purgeCount === null ? '…' : num(purgeCount) }}</b> compte(s) concerné(s)</p>
      <div class="purge-actions">
        <button type="button" class="btn btn-ghost" @click="purgeOpen = false">Annuler</button>
        <button type="button" class="btn btn-primary" :disabled="purging || !purgeCount" @click="purge">Supprimer</button>
      </div>
    </AppModal>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <div v-else-if="data" class="adm-card">
      <div class="adm-card-head"><h2>{{ num(data.count) }} compte{{ data.count > 1 ? 's' : '' }}</h2></div>
      <div v-if="data.results.length" class="adm-table-wrap">
        <table class="adm-table cards">
          <thead>
            <tr><th>Utilisateur</th><th>Provenance</th><th>Inscrit le</th><th>Dernière activité</th><th class="num">Achats</th><th>Statut</th></tr>
          </thead>
          <tbody>
            <tr v-for="u in data.results" :key="u.id" class="clickable" @click="navigateTo(`/admin/utilisateurs/${u.id}`)">
              <td class="cell-main clip">
                <NuxtLink :to="`/admin/utilisateurs/${u.id}`" class="name" @click.stop>{{ u.full_name || u.email }}</NuxtLink>
                <small class="adm-sub">{{ u.full_name ? u.email : u.phone || '' }}</small>
              </td>
              <td data-label="Provenance">
                <span v-if="u.country_code" class="nowrap">{{ flag(u.country_code) }} {{ u.city || countryName(u.country_code) }}</span>
                <span v-else class="muted">—</span>
                <small v-if="u.device_type" class="adm-sub dev"><AppIcon :name="DEVICE_ICONS[u.device_type] || 'globe'" :size="13" /> {{ DEVICE_LABELS[u.device_type] }}</small>
              </td>
              <td data-label="Inscrit le" class="nowrap">{{ dateTime(u.date_joined, false) }}</td>
              <td data-label="Dernière activité" class="nowrap">{{ u.last_login ? dateTime(u.last_login) : (u.email_verified === false ? 'Non confirmé' : 'Jamais') }}</td>
              <td data-label="Achats" class="num">{{ num(u.purchases) }}</td>
              <td data-label="Statut" class="cell-wide">
                <div class="tags">
                  <span v-if="!u.is_active" class="adm-tag bad">Désactivé</span>
                  <span v-else-if="u.is_subscribed" class="adm-tag good"><AppIcon name="crown" :size="12" /> Abonné</span>
                  <span v-else class="adm-tag">Gratuit</span>
                  <span v-if="u.email_verified === false" class="adm-tag wait" title="Inscription jamais confirmée : aucun accès, suppression automatique après 24 h">Email non confirmé</span>
                  <span v-if="u.security?.state === 'locked'" class="adm-tag bad"><AppIcon name="lock" :size="12" /> Verrouillé</span>
                  <span v-else-if="u.security?.state === 'blocked'" class="adm-tag wait"><AppIcon name="lock" :size="12" /> Bloqué</span>
                  <span v-if="u.auth_providers?.includes('google')" class="adm-tag g-tag" title="Connexion avec Google"><GoogleMark /> Google</span>
                  <span v-if="u.role" class="adm-tag info"><AppIcon name="shield" :size="12" /> {{ u.role }}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else-if="!loading" class="adm-empty">Aucun compte ne correspond.</p>
      <AdminPager v-model="page" :count="data.count" :page-size="PAGE_SIZE" />
    </div>
  </div>
</template>

<style scoped>
.clickable { cursor: pointer; }
.nowrap { white-space: nowrap; }
.name { font-weight: 650; }
.name:hover { color: var(--primary); }
.dev { display: inline-flex; align-items: center; gap: 4px; }
.tags { display: flex; flex-wrap: wrap; gap: 6px; }
.purge-count { margin-top: 12px; font-size: 1.05rem; }
.purge-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
.g-tag { display: inline-flex; align-items: center; gap: 4px; }
.g-tag svg { width: 12px; height: 12px; }
</style>
