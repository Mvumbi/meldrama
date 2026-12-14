<script setup lang="ts">
import type { Money, Paged, PeriodInfo } from '~/utils/admin'
import { STATUS_META } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'transactions.view' })

interface Tx {
  id: string; created_at: string; completed_at: string | null
  user: { id: number; email: string; name: string }; plan: string; series: { id: number; title: string } | null
  method: string; method_label: string; operator: string; country_code: string; phone: string
  amount: number; currency: string; fees: number | null; net_amount: number | null
  status: string; status_label: string; reference: string; failure_reason: string
}
type Result = Paged<Tx> & { summary: { count: number; completed: number; revenue: Money[] }; period: PeriodInfo }

const api = useApi()
const admin = useAdmin()
const days = admin.days
const PAGE_SIZE = 25
const page = ref(1)
const filters = reactive({ status: '', method: '', country: '', search: '' })
const data = ref<Result | null>(null)
const loading = ref(true)
const error = ref('')
const selected = ref<Tx | null>(null)

const query = computed(() => ({
  days: days.value, status: filters.status, method: filters.method, country: filters.country,
  search: filters.search.trim(),
}))

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await api<Result>('admin/transactions', { query: { ...query.value, page: page.value, page_size: PAGE_SIZE } })
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => filters.search, () => { clearTimeout(timer); timer = setTimeout(() => { page.value = 1; load() }, 350) })
watch([days, () => filters.status, () => filters.method, () => filters.country], () => { page.value = 1; load() })
watch(page, load)
onMounted(load)

/** Lien de téléchargement : mêmes filtres que l'écran. */
function exportUrl(format: 'pdf' | 'csv') {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query.value)) if (value !== '' && value !== undefined) params.set(key, String(value))
  return `/api/admin/export/${format}?${params.toString()}`
}
const canExport = computed(() => admin.can('reports.export'))
const s = computed(() => data.value?.summary)
const countries = computed(() => {
  const codes = new Set((data.value?.results || []).map((t) => t.country_code).filter(Boolean))
  if (filters.country) codes.add(filters.country)
  return [...codes].sort()
})
</script>

<template>
  <div>
    <div class="adm-toolbar">
      <AdminPeriod v-model="days" />
      <span class="grow" />
      <template v-if="canExport">
        <a :href="exportUrl('pdf')" class="btn btn-primary btn-sm" download>
          <AppIcon name="download" :size="16" /> Rapport PDF
        </a>
        <a :href="exportUrl('csv')" class="btn btn-ghost btn-sm" download>
          <AppIcon name="download" :size="16" /> CSV (Excel)
        </a>
      </template>
    </div>

    <div class="adm-toolbar filters">
      <label class="adm-search">
        <AppIcon name="search" :size="18" />
        <input v-model="filters.search" type="search" class="adm-input" placeholder="Email, nom, référence, téléphone…" aria-label="Rechercher une transaction">
      </label>
      <select v-model="filters.status" class="adm-input adm-select" aria-label="Statut">
        <option value="">Tous les statuts</option>
        <option v-for="(m, key) in STATUS_META" :key="key" :value="key">{{ m.label }}</option>
      </select>
      <select v-model="filters.method" class="adm-input adm-select" aria-label="Moyen de paiement">
        <option value="">Tous les moyens</option>
        <option value="mobile_money">Mobile Money</option>
        <option value="card">Carte bancaire</option>
      </select>
      <select v-model="filters.country" class="adm-input adm-select" aria-label="Pays">
        <option value="">Tous les pays</option>
        <option v-for="c in countries" :key="c" :value="c">{{ flag(c) }} {{ countryName(c) }}</option>
      </select>
    </div>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <template v-else-if="data">
      <section class="adm-kpis">
        <AdminKpi label="Transactions" icon="receipt" :value="num(s!.count)" sub="selon les filtres" />
        <AdminKpi label="Réussies" icon="check" :value="num(s!.completed)"
          :sub="s!.count ? `${String(Math.round((s!.completed / s!.count) * 1000) / 10).replace('.', ',')} % du total` : ''" />
        <AdminKpi label="Montant encaissé" icon="card" :value="moneyList(s!.revenue)" />
        <AdminKpi label="Net après frais" icon="sparkles"
          :value="s!.revenue.length ? s!.revenue.map((r) => money(r.net || (r.amount - (r.fees || 0)), r.currency)).join(' + ') : money(0)" />
      </section>

      <div class="adm-card adm-section">
        <div v-if="data.results.length" class="adm-table-wrap">
          <table class="adm-table">
            <thead>
              <tr><th>Date</th><th>Client</th><th>Offre / série</th><th>Moyen</th><th>Pays</th><th class="num">Montant</th><th>Statut</th><th /></tr>
            </thead>
            <tbody>
              <tr v-for="t in data.results" :key="t.id" class="clickable" @click="selected = t">
                <td class="nowrap">{{ dateTime(t.created_at) }}</td>
                <td class="clip">{{ t.user.name || t.user.email }}<small v-if="t.user.name" class="adm-sub">{{ t.user.email }}</small></td>
                <td>{{ t.plan }}<small v-if="t.series" class="adm-sub">{{ t.series.title }}</small></td>
                <td class="nowrap">{{ t.method_label }}<small v-if="t.operator" class="adm-sub">{{ t.operator }}</small></td>
                <td class="nowrap">{{ t.country_code ? `${flag(t.country_code)} ${t.country_code}` : '—' }}</td>
                <td class="num"><b>{{ money(t.amount, t.currency) }}</b></td>
                <td><AdminStatus :status="t.status" :label="t.status_label" /></td>
                <td><button type="button" class="icon-btn small" :aria-label="`Détails de la transaction du ${dateTime(t.created_at)}`" @click.stop="selected = t"><AppIcon name="chevron-right" :size="16" /></button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else-if="!loading" class="adm-empty">Aucune transaction pour cette période et ces filtres.</p>
        <AdminPager v-model="page" :count="data.count" :page-size="PAGE_SIZE" />
      </div>
    </template>

    <AppModal :open="!!selected" title="Détail de la transaction" @close="selected = null">
      <dl v-if="selected" class="detail">
        <div><dt>Statut</dt><dd><AdminStatus :status="selected.status" :label="selected.status_label" /></dd></div>
        <div><dt>Montant</dt><dd><b>{{ money(selected.amount, selected.currency) }}</b></dd></div>
        <div v-if="selected.fees !== null"><dt>Frais</dt><dd>{{ money(selected.fees, selected.currency) }}</dd></div>
        <div v-if="selected.net_amount !== null"><dt>Net</dt><dd>{{ money(selected.net_amount, selected.currency) }}</dd></div>
        <div><dt>Client</dt><dd>{{ selected.user.name || '—' }}<small class="adm-sub">{{ selected.user.email }}</small></dd></div>
        <div><dt>Offre</dt><dd>{{ selected.plan }}<small v-if="selected.series" class="adm-sub">depuis « {{ selected.series.title }} »</small></dd></div>
        <div><dt>Moyen</dt><dd>{{ selected.method_label }}{{ selected.operator ? ` · ${selected.operator}` : '' }}{{ selected.phone ? ` · ${selected.phone}` : '' }}</dd></div>
        <div><dt>Pays</dt><dd>{{ selected.country_code ? `${flag(selected.country_code)} ${countryName(selected.country_code)}` : '—' }}</dd></div>
        <div><dt>Créée le</dt><dd>{{ dateTime(selected.created_at) }}</dd></div>
        <div><dt>Payée le</dt><dd>{{ dateTime(selected.completed_at) }}</dd></div>
        <div><dt>Référence</dt><dd class="mono">{{ selected.reference || '—' }}</dd></div>
        <div><dt>Identifiant</dt><dd class="mono">{{ selected.id }}</dd></div>
        <div v-if="selected.failure_reason"><dt>Motif d'échec</dt><dd>{{ selected.failure_reason }}</dd></div>
      </dl>
      <NuxtLink v-if="selected && admin.can('users.view')" :to="`/admin/utilisateurs/${selected.user.id}`" class="btn btn-ghost btn-sm to-user">
        <AppIcon name="user" :size="16" /> Voir le client
      </NuxtLink>
    </AppModal>
  </div>
</template>

<style scoped>
.filters { margin-top: -6px; }
.nowrap { white-space: nowrap; }
.clickable { cursor: pointer; }
.icon-btn.small { width: 34px; height: 34px; }
.detail { margin: 0; display: grid; gap: 2px; }
.detail div { display: grid; grid-template-columns: 130px minmax(0, 1fr); gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--border); }
.detail dt { color: var(--muted); font-size: .88rem; }
.detail dd { margin: 0; overflow-wrap: anywhere; }
.mono { font-family: ui-monospace, monospace; font-size: .85rem; }
.to-user { margin-top: 14px; }
</style>
