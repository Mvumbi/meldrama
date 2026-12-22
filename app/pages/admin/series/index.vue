<script setup lang="ts">
import type { Money, PeriodInfo } from '~/utils/admin'
import { confirmSeriesPublication, pushResultMessage } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'series.view' })

interface SeriesRow {
  id: number; title: string; slug: string; cover: string; is_published: boolean; categories: string[]
  episodes_published: number; episodes_total: number; views_total: number; views_period: number
  sales_period: number | null; revenue_period: Money[]; created_at: string
}

const api = useApi()
const admin = useAdmin()
const toast = useToast()
const { ask } = useConfirm()
const days = admin.days
const rows = ref<SeriesRow[]>([])
const period = ref<PeriodInfo | null>(null)
const loading = ref(true)
const error = ref('')
const search = ref('')
const ordering = ref('views')
const status = ref('')
const visible = computed(() => rows.value.filter((r) => {
  if (status.value === 'published') return r.is_published
  if (status.value === 'draft') return !r.is_published
  if (status.value === 'incomplete') return r.episodes_published < r.episodes_total || !r.episodes_total
  return true
}))
const busy = ref<number | null>(null)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api<{ period: PeriodInfo; results: SeriesRow[] }>('admin/series', {
      query: { ...admin.periodQuery.value, search: search.value.trim(), ordering: ordering.value },
    })
    rows.value = data.results
    period.value = data.period
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => { clearTimeout(timer); timer = setTimeout(load, 350) })
watch([admin.periodQuery, ordering], load)
onMounted(load)

async function togglePublish(row: SeriesRow) {
  const choice = await confirmSeriesPublication(ask, { title: row.title, publishing: !row.is_published })
  if (!choice) return
  busy.value = row.id
  try {
    const res = await api<{ is_published: boolean; push?: string | null }>(`admin/series/${row.id}`, {
      method: 'PATCH', body: { is_published: !row.is_published, notify: choice.notify },
    })
    row.is_published = res.is_published
    toast.show(res.is_published ? `« ${row.title} » est publiée.` : `« ${row.title} » est masquée du public.`)
    const pushMsg = pushResultMessage(res.push)
    if (pushMsg) toast.show(pushMsg, 'success')
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = null
  }
}

const canSales = computed(() => admin.can('transactions.view'))
const canManage = computed(() => admin.can('series.manage'))
const published = computed(() => rows.value.filter((r) => r.is_published).length)
</script>

<template>
  <div>
    <div class="adm-toolbar">
      <AdminPeriod v-model="days" />
      <label class="adm-search">
        <AppIcon name="search" :size="18" />
        <input v-model="search" type="search" class="adm-input" placeholder="Rechercher une série" aria-label="Rechercher une série">
      </label>
      <select v-model="status" class="adm-input adm-select" aria-label="Statut">
        <option value="">Toutes les séries</option>
        <option value="published">Publiées</option>
        <option value="draft">Brouillons</option>
        <option value="incomplete">Épisodes à compléter</option>
      </select>
      <select v-model="ordering" class="adm-input adm-select" aria-label="Trier">
        <option value="views">Plus vues (période)</option>
        <option value="views_total">Plus vues (total)</option>
        <option v-if="canSales" value="revenue">Plus gros revenus</option>
        <option v-if="canSales" value="sales">Plus de ventes</option>
        <option value="recent">Plus récentes</option>
        <option value="title">Titre (A → Z)</option>
      </select>
      <NuxtLink v-if="canManage" to="/admin/series/nouvelle" class="btn btn-primary btn-sm new-btn">
        <AppIcon name="plus" :size="15" /> Nouvelle série
      </NuxtLink>
    </div>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <div v-else class="adm-card">
      <div class="adm-card-head">
        <h2>{{ num(visible.length) }} série{{ visible.length > 1 ? 's' : '' }}<template v-if="status"> sur {{ num(rows.length) }}</template></h2>
        <p>{{ num(published) }} publiée{{ published > 1 ? 's' : '' }} · vues et ventes sur la période</p>
      </div>
      <div v-if="visible.length" class="adm-table-wrap">
        <table class="adm-table cards">
          <thead>
            <tr>
              <th>Série</th>
              <th class="num">Épisodes</th>
              <th class="num">Vues (période)</th>
              <th class="num">Vues (total)</th>
              <th v-if="canSales" class="num">Ventes</th>
              <th v-if="canSales" class="num">Revenus</th>
              <th>Publication</th>
              <th><span class="sr-only">Gérer</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in visible" :key="r.id">
              <td class="cell-main">
                <div class="adm-row">
                  <img v-if="r.cover" :src="r.cover" alt="" class="adm-cover" loading="lazy">
                  <span v-else class="adm-cover" />
                  <span class="clip">
                    <NuxtLink :to="`/admin/series/${r.id}`" class="title-link">{{ r.title }}</NuxtLink>
                    <small class="adm-sub">{{ r.categories.join(' · ') || 'Sans catégorie' }}</small>
                  </span>
                </div>
              </td>
              <td data-label="Épisodes" class="num">{{ num(r.episodes_published) }}<small class="adm-sub">sur {{ num(r.episodes_total) }}</small></td>
              <td data-label="Vues (période)" class="num"><b>{{ num(r.views_period) }}</b></td>
              <td data-label="Vues (total)" class="num">{{ num(r.views_total) }}</td>
              <td data-label="Ventes" v-if="canSales" class="num">{{ num(r.sales_period || 0) }}</td>
              <td data-label="Revenus" v-if="canSales" class="num"><b>{{ r.revenue_period.length ? moneyList(r.revenue_period) : '—' }}</b></td>
              <td data-label="Publication" class="cell-wide">
                <div class="adm-row">
                  <button
                    type="button" role="switch" class="adm-switch" :aria-checked="r.is_published"
                    :aria-label="r.is_published ? `Dépublier ${r.title}` : `Publier ${r.title}`"
                    :disabled="!canManage || busy === r.id" @click="togglePublish(r)"
                  />
                  <span class="adm-tag" :class="r.is_published ? 'good' : 'neutral'">{{ r.is_published ? 'Publiée' : 'Brouillon' }}</span>
                </div>
              </td>
              <td class="cell-actions">
                <NuxtLink :to="`/admin/series/${r.id}`" class="btn btn-ghost btn-xs">
                  {{ canManage ? 'Épisodes et vidéos' : 'Détails' }}
                </NuxtLink>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else-if="!loading" class="adm-empty">Aucune série ne correspond.</p>
      <p class="hint muted">
        Cliquez sur une série pour modifier ses informations, gérer ses épisodes et envoyer les vidéos.
      </p>
    </div>
  </div>
</template>

<style scoped>
.title-link { font-weight: 650; }
.title-link:hover { color: var(--primary); }
.hint { margin-top: 14px; font-size: .84rem; }
.new-btn { margin-left: auto; }
.btn.btn-xs { min-height: 30px; padding: 0 11px; font-size: .82rem; white-space: nowrap; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
