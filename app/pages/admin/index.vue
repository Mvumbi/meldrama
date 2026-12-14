<script setup lang="ts">
import type { Money, PeriodInfo, Point } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'dashboard.view' })

interface TopSeries { id: number; title: string; slug: string; cover: string; views_period: number; views_total: number }
interface SeriesRevenue { id: number | null; title: string; slug: string; currency: string; amount: number; count: number }
interface Tx {
  id: string; created_at: string; user: { email: string; name: string }; plan: string
  series: { title: string } | null; method_label: string; operator: string; amount: number; currency: string; status: string
}
interface Overview {
  period: PeriodInfo
  kpis: {
    users_total: number; users_new: number; users_new_prev: number; subscribers_active: number
    sales: number; sales_prev: number; revenue: Money[]; main_currency: string; success_rate: number | null
    visitors: number; visitors_prev: number; pageviews: number; views: number; views_prev: number
    series_published: number; series_total: number; episodes_published: number
  }
  charts: { signups: Point[]; sales: Point[]; revenue: Point[]; visitors: Point[] }
  top_series: TopSeries[]
  revenue_by_series: SeriesRevenue[]
  recent_transactions: Tx[]
}

const api = useApi()
const admin = useAdmin()
const days = admin.days
const data = ref<Overview | null>(null)
const loading = ref(true)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await api<Overview>('admin/overview', { query: { days: days.value } })
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
watch(days, load)
onMounted(load)

const canSales = computed(() => admin.can('transactions.view'))
const k = computed(() => data.value?.kpis)
const g = computed(() => data.value?.period.granularity || 'day')
const mainRevenue = computed(() => k.value?.revenue.find((r) => r.currency === k.value?.main_currency))
const revenueFormat = (v: number) => money(v, k.value?.main_currency || 'XAF')
const periodLabel = computed(() => {
  const p = data.value?.period
  return p ? `du ${dateTime(p.start, false)} au ${dateTime(p.end, false)}` : ''
})
</script>

<template>
  <div>
    <div class="adm-toolbar">
      <AdminPeriod v-model="days" />
      <span class="muted period-txt">{{ periodLabel }}</span>
      <span class="grow" />
      <button type="button" class="btn btn-ghost btn-sm" :disabled="loading" @click="load">
        <AppIcon name="refresh" :size="16" /> Actualiser
      </button>
    </div>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <template v-else-if="k">
      <!-- Chiffres clés -->
      <section class="adm-kpis" aria-label="Chiffres clés">
        <AdminKpi
          label="Inscrits" icon="users" :value="num(k.users_total)"
          :sub="`+${num(k.users_new)} sur la période`" :change="delta(k.users_new, k.users_new_prev)"
        />
        <AdminKpi
          v-if="canSales" label="Revenus" icon="card"
          :value="mainRevenue ? money(mainRevenue.amount, mainRevenue.currency) : money(0)"
          :sub="k.revenue.length > 1 ? `+ ${k.revenue.length - 1} autre(s) devise(s)` : `Net ${money(mainRevenue?.net || 0, k.main_currency)}`"
        />
        <AdminKpi
          label="Ventes" icon="receipt" :value="num(k.sales)"
          :sub="k.success_rate !== null ? `${String(k.success_rate).replace('.', ',')} % de paiements réussis` : 'Aucun paiement terminé'"
          :change="delta(k.sales, k.sales_prev)"
        />
        <AdminKpi
          label="Visiteurs" icon="globe" :value="num(k.visitors)"
          :sub="`${num(k.pageviews)} pages vues`" :change="delta(k.visitors, k.visitors_prev)"
        />
        <AdminKpi label="Abonnés actifs" icon="crown" :value="num(k.subscribers_active)" sub="en ce moment" />
        <AdminKpi
          label="Séries publiées" icon="film" :value="num(k.series_published)"
          :sub="`${num(k.episodes_published)} épisodes · ${num(k.series_total)} séries au total`"
        />
        <AdminKpi label="Vues d'épisodes" icon="eye" :value="num(k.views)" :change="delta(k.views, k.views_prev)" sub="vues réelles (robots exclus)" />
        <AdminKpi
          label="Taux de conversion" icon="sparkles"
          :value="k.visitors ? `${String(Math.round((k.sales / k.visitors) * 1000) / 10).replace('.', ',')} %` : '—'"
          sub="ventes ÷ visiteurs"
        />
      </section>

      <!-- Courbes -->
      <section class="adm-two adm-section">
        <div class="adm-card">
          <div class="adm-card-head"><h2>Visiteurs uniques</h2><p>{{ num(k.visitors) }} sur la période</p></div>
          <AdminLineChart :points="data!.charts.visitors" label="Visiteurs uniques" :granularity="g" />
        </div>
        <div v-if="canSales" class="adm-card">
          <div class="adm-card-head">
            <h2>Revenus ({{ k.main_currency === 'XAF' ? 'FCFA' : k.main_currency }})</h2>
            <p>{{ mainRevenue ? money(mainRevenue.amount, mainRevenue.currency) : money(0) }}</p>
          </div>
          <AdminLineChart :points="data!.charts.revenue" label="Revenus" :granularity="g" :format="revenueFormat" />
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><h2>Nouvelles inscriptions</h2><p>{{ num(k.users_new) }} sur la période</p></div>
          <AdminLineChart :points="data!.charts.signups" label="Nouvelles inscriptions" :granularity="g" />
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><h2>Ventes</h2><p>{{ num(k.sales) }} paiements réussis</p></div>
          <AdminLineChart :points="data!.charts.sales" label="Ventes" :granularity="g" />
        </div>
      </section>

      <!-- Classements -->
      <section class="adm-two adm-section">
        <div class="adm-card">
          <div class="adm-card-head">
            <h2>Séries les plus regardées</h2>
            <NuxtLink v-if="admin.can('series.view')" to="/admin/series">Toutes les séries</NuxtLink>
          </div>
          <ol v-if="data!.top_series.length" class="rank">
            <li v-for="(s, i) in data!.top_series" :key="s.id">
              <span class="rank-n">{{ i + 1 }}</span>
              <img v-if="s.cover" :src="s.cover" alt="" class="adm-cover" loading="lazy">
              <span v-else class="adm-cover" />
              <span class="rank-t">
                <NuxtLink :to="`/serie/${s.slug}`" target="_blank">{{ s.title }}</NuxtLink>
                <small class="adm-sub">{{ num(s.views_total) }} vues au total</small>
              </span>
              <b class="rank-v">{{ num(s.views_period) }}<small> vues</small></b>
            </li>
          </ol>
          <p v-else class="adm-empty">Aucune série pour le moment.</p>
        </div>

        <div v-if="canSales" class="adm-card">
          <div class="adm-card-head"><h2>Revenus par série</h2><p>ventes réussies sur la période</p></div>
          <AdminBarList
            :items="data!.revenue_by_series.map((r) => ({
              key: `${r.id}-${r.currency}`, label: r.title, value: r.amount, display: money(r.amount, r.currency),
              sub: `${num(r.count)} vente${r.count > 1 ? 's' : ''}`,
            }))"
            empty="Aucune vente sur cette période."
          />
        </div>
      </section>

      <!-- Dernières transactions -->
      <section v-if="canSales" class="adm-card adm-section">
        <div class="adm-card-head">
          <h2>Dernières transactions</h2>
          <NuxtLink to="/admin/transactions">Voir tout</NuxtLink>
        </div>
        <div v-if="data!.recent_transactions.length" class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>Date</th><th>Client</th><th>Offre</th><th>Moyen</th><th class="num">Montant</th><th>Statut</th></tr></thead>
            <tbody>
              <tr v-for="t in data!.recent_transactions" :key="t.id">
                <td class="nowrap">{{ dateTime(t.created_at) }}</td>
                <td class="clip">{{ t.user.name || t.user.email }}<small v-if="t.user.name" class="adm-sub">{{ t.user.email }}</small></td>
                <td>{{ t.plan }}<small v-if="t.series" class="adm-sub">{{ t.series.title }}</small></td>
                <td>{{ t.method_label }}<small v-if="t.operator" class="adm-sub">{{ t.operator }}</small></td>
                <td class="num"><b>{{ money(t.amount, t.currency) }}</b></td>
                <td><AdminStatus :status="t.status" /></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="adm-empty">Aucune transaction pour le moment.</p>
      </section>
    </template>

    <div v-else-if="loading" class="adm-kpis" aria-busy="true">
      <div v-for="i in 8" :key="i" class="skeleton" />
    </div>
  </div>
</template>

<style scoped>
.period-txt { font-size: .88rem; }
.nowrap { white-space: nowrap; }
.rank { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.rank li { display: flex; align-items: center; gap: 12px; min-width: 0; }
.rank-n { width: 22px; text-align: center; font-weight: 800; color: var(--muted); flex-shrink: 0; }
.rank-t { flex: 1; min-width: 0; font-weight: 650; }
.rank-t a { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rank-t a:hover { color: var(--primary); }
.rank-v { white-space: nowrap; font-variant-numeric: tabular-nums; }
.rank-v small { color: var(--muted); font-weight: 500; }
.skeleton { height: 128px; border-radius: 18px; background: var(--surface); border: 1px solid var(--border); animation: pulse 1.4s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: .55; } }
</style>
