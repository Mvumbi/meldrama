<script setup lang="ts">
import type { Paged } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'users.view' })

interface Sub {
  id: number; user: { id: number; email: string; full_name: string }; plan: string; plan_code: string
  start_at: string; end_at: string; source: string; source_label: string; amount_paid: number
  state: 'active' | 'upcoming' | 'ended'
}
type Page = Paged<Sub> & { active_count: number }

const api = useApi()
const admin = useAdmin()
const toast = useToast()
const { confirmAction } = useConfirm()
const PAGE_SIZE = 25
const page = ref(1)
const search = ref('')
const state = ref('active')
const source = ref('')
const started = ref('')
const data = ref<Page | null>(null)
const error = ref('')
const loading = ref(true)

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await api<Page>('admin/subscriptions', {
      query: { page: page.value, page_size: PAGE_SIZE, search: search.value.trim(), state: state.value, source: source.value,
        started_days: started.value },
    })
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => { clearTimeout(timer); timer = setTimeout(() => { page.value = 1; load() }, 350) })
watch([state, source, started], () => { page.value = 1; load() })
watch(page, load)
onMounted(load)

// Export PDF de la liste, avec les filtres affichés.
const exportUrl = computed(() => {
  const params = new URLSearchParams({ report: 'subscriptions' })
  if (search.value.trim()) params.set('search', search.value.trim())
  if (state.value) params.set('state', state.value)
  if (source.value) params.set('source', source.value)
  if (started.value) params.set('started_days', started.value)
  return `/api/admin/export/pdf?${params.toString()}`
})

const STATE_META = { active: ['En cours', 'good'], upcoming: ['À venir', 'info'], ended: ['Terminé', ''] } as const

async function revoke(s: Sub) {
  if (!(await confirmAction({
    title: 'Retirer l’accès Premium ?',
    message: `${s.user.full_name || s.user.email} perdra l’accès immédiatement. Aucun remboursement n’est fait automatiquement.`,
    confirmLabel: 'Retirer l’accès',
    danger: true,
  }))) return
  try {
    await api(`admin/subscriptions/${s.id}`, { method: 'PATCH', body: { action: 'revoke' } })
    toast.show('Accès Premium retiré.')
    await load()
  } catch (e) {
    toast.show((e as Error).message, 'error')
  }
}
</script>

<template>
  <div>
    <section v-if="data" class="adm-kpis">
      <AdminKpi label="Abonnés Premium en ce moment" icon="crown" :value="num(data.active_count)" />
    </section>

    <div class="adm-toolbar adm-section">
      <label class="adm-search">
        <AppIcon name="search" :size="18" />
        <input v-model="search" type="search" class="adm-input" placeholder="Nom ou email" aria-label="Rechercher un abonné">
      </label>
      <select v-model="state" class="adm-input adm-select" aria-label="État">
        <option value="active">En cours</option>
        <option value="ended">Terminés</option>
        <option value="">Tous</option>
      </select>
      <select v-model="source" class="adm-input adm-select" aria-label="Origine">
        <option value="">Toutes les origines</option>
        <option value="payment">Paiement</option>
        <option value="admin">Offert par l'équipe</option>
      </select>
      <select v-model="started" class="adm-input adm-select" aria-label="Date de début">
        <option value="">Toutes les dates</option>
        <option value="1">Commencés aujourd'hui</option>
        <option value="7">Commencés sous 7 jours</option>
        <option value="30">Commencés sous 30 jours</option>
        <option value="90">Commencés sous 90 jours</option>
        <option value="365">Commencés sous 12 mois</option>
      </select>
      <a v-if="admin.can('reports.export')" :href="exportUrl" class="btn btn-ghost btn-sm" download>
        <AppIcon name="download" :size="15" /> Exporter en PDF
      </a>
    </div>
    <p class="muted hint">Pour offrir Premium, ouvrez la fiche de l'utilisateur (Utilisateurs) puis « Offrir Premium ».</p>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />
    <div v-else-if="data" class="adm-card">
      <div class="adm-card-head"><h2>{{ num(data.count) }} période{{ data.count > 1 ? 's' : '' }}</h2></div>
      <div v-if="data.results.length" class="adm-table-wrap">
        <table class="adm-table cards">
          <thead><tr><th>Abonné</th><th>Offre</th><th>Période</th><th>Origine</th><th>État</th><th /></tr></thead>
          <tbody>
            <tr v-for="s in data.results" :key="s.id">
              <td data-label="Abonné" class="cell-main">
                <NuxtLink :to="`/admin/utilisateurs/${s.user.id}`" class="name">{{ s.user.full_name || s.user.email }}</NuxtLink>
                <small v-if="s.user.full_name" class="adm-sub">{{ s.user.email }}</small>
              </td>
              <td data-label="Offre">{{ s.plan }}</td>
              <td data-label="Période" class="nowrap">{{ dateTime(s.start_at, false) }} → {{ dateTime(s.end_at, false) }}</td>
              <td data-label="Origine">{{ s.source_label }}</td>
              <td data-label="État"><span class="adm-tag" :class="STATE_META[s.state][1]">{{ STATE_META[s.state][0] }}</span></td>
              <td class="cell-actions">
                <button v-if="s.state !== 'ended' && admin.can('subscriptions.manage')" type="button" class="btn btn-ghost btn-sm danger" @click="revoke(s)">Retirer</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else-if="!loading" class="adm-empty">Aucun abonnement ne correspond.</p>
      <AdminPager v-model="page" :count="data.count" :page-size="PAGE_SIZE" />
    </div>
  </div>
</template>

<style scoped>
.hint { margin: -6px 0 14px; font-size: .88rem; }
.name { font-weight: 650; }
.name:hover { color: var(--primary); }
.nowrap { white-space: nowrap; }
.danger { color: #c62828; }
html.theme-dark .danger { color: #ff7b7b; }
</style>
