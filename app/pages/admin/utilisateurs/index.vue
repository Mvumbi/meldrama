<script setup lang="ts">
import type { Paged } from '~/utils/admin'
import { DEVICE_ICONS, DEVICE_LABELS } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'users.view' })

interface UserRow {
  id: number; email: string; full_name: string; phone: string; date_joined: string; last_login: string | null
  is_active: boolean; is_subscribed: boolean; purchases: number; country_code: string; city: string
  device_type: string; role: string
}

const api = useApi()
const PAGE_SIZE = 25
const page = ref(1)
const search = ref('')
const filter = ref('')
const ordering = ref('recent')
const data = ref<Paged<UserRow> | null>(null)
const loading = ref(true)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await api<Paged<UserRow>>('admin/users', {
      query: { page: page.value, page_size: PAGE_SIZE, search: search.value.trim(), filter: filter.value, ordering: ordering.value },
    })
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => { clearTimeout(timer); timer = setTimeout(() => { page.value = 1; load() }, 350) })
watch([filter, ordering], () => { page.value = 1; load() })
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
      </select>
      <select v-model="ordering" class="adm-input adm-select" aria-label="Trier">
        <option value="recent">Inscrits récemment</option>
        <option value="oldest">Plus anciens</option>
        <option value="login">Dernière connexion</option>
        <option value="purchases">Plus d'achats</option>
      </select>
    </div>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <div v-else-if="data" class="adm-card">
      <div class="adm-card-head"><h2>{{ num(data.count) }} compte{{ data.count > 1 ? 's' : '' }}</h2></div>
      <div v-if="data.results.length" class="adm-table-wrap">
        <table class="adm-table">
          <thead>
            <tr><th>Utilisateur</th><th>Provenance</th><th>Inscrit le</th><th>Dernière connexion</th><th class="num">Achats</th><th>Statut</th></tr>
          </thead>
          <tbody>
            <tr v-for="u in data.results" :key="u.id" class="clickable" @click="navigateTo(`/admin/utilisateurs/${u.id}`)">
              <td class="clip">
                <NuxtLink :to="`/admin/utilisateurs/${u.id}`" class="name" @click.stop>{{ u.full_name || u.email }}</NuxtLink>
                <small class="adm-sub">{{ u.full_name ? u.email : u.phone || '' }}</small>
              </td>
              <td>
                <span v-if="u.country_code" class="nowrap">{{ flag(u.country_code) }} {{ u.city || countryName(u.country_code) }}</span>
                <span v-else class="muted">—</span>
                <small v-if="u.device_type" class="adm-sub dev"><AppIcon :name="DEVICE_ICONS[u.device_type] || 'globe'" :size="13" /> {{ DEVICE_LABELS[u.device_type] }}</small>
              </td>
              <td class="nowrap">{{ dateTime(u.date_joined, false) }}</td>
              <td class="nowrap">{{ u.last_login ? dateTime(u.last_login) : 'Jamais' }}</td>
              <td class="num">{{ num(u.purchases) }}</td>
              <td>
                <div class="tags">
                  <span v-if="!u.is_active" class="adm-tag bad">Désactivé</span>
                  <span v-else-if="u.is_subscribed" class="adm-tag good"><AppIcon name="crown" :size="12" /> Abonné</span>
                  <span v-else class="adm-tag">Gratuit</span>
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
