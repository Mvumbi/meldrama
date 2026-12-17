<script setup lang="ts">
import type { Paged } from '~/utils/admin'
import { DEVICE_ICONS, DEVICE_LABELS } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'users.view' })

interface UserRow {
  id: number; email: string; full_name: string; phone: string; date_joined: string; last_login: string | null
  is_active: boolean; is_subscribed: boolean; purchases: number; country_code: string; city: string
  email_verified?: boolean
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
      </select>
      <select v-model="joined" class="adm-input adm-select" aria-label="Date d'inscription">
        <option value="">Toutes les inscriptions</option>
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
        <option value="login">Dernière connexion</option>
        <option value="purchases">Plus d'achats</option>
      </select>
      <button v-if="activeFilters" type="button" class="btn btn-ghost btn-sm" @click="resetFilters">
        <AppIcon name="close" :size="15" /> Réinitialiser ({{ activeFilters }})
      </button>
    </div>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <div v-else-if="data" class="adm-card">
      <div class="adm-card-head"><h2>{{ num(data.count) }} compte{{ data.count > 1 ? 's' : '' }}</h2></div>
      <div v-if="data.results.length" class="adm-table-wrap">
        <table class="adm-table cards">
          <thead>
            <tr><th>Utilisateur</th><th>Provenance</th><th>Inscrit le</th><th>Dernière connexion</th><th class="num">Achats</th><th>Statut</th></tr>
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
              <td data-label="Dernière connexion" class="nowrap">{{ u.last_login ? dateTime(u.last_login) : 'Jamais' }}</td>
              <td data-label="Achats" class="num">{{ num(u.purchases) }}</td>
              <td data-label="Statut" class="cell-wide">
                <div class="tags">
                  <span v-if="!u.is_active" class="adm-tag bad">Désactivé</span>
                  <span v-else-if="u.is_subscribed" class="adm-tag good"><AppIcon name="crown" :size="12" /> Abonné</span>
                  <span v-else class="adm-tag">Gratuit</span>
                  <span v-if="u.email_verified === false" class="adm-tag wait" title="Inscription jamais confirmée : aucun accès, suppression automatique après 48 h">Email non confirmé</span>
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
</style>
