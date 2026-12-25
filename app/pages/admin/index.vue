<script setup lang="ts">
import type { Channel, Money, PeriodInfo, Point, ProviderTotal } from '~/utils/admin'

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
    channels?: Channel[]
    provider_totals?: ProviderTotal[]
    visitors: number; visitors_prev: number; pageviews: number; views: number; views_prev: number
    series_published: number; series_total: number; episodes_published: number
  }
  charts: { signups: Point[]; sales: Point[]; revenue: Point[]; visitors: Point[]; revenue_by_currency?: Record<string, Point[]> }
  top_series: TopSeries[]
  revenue_by_series: SeriesRevenue[]
  recent_transactions: Tx[]
  todo?: { key: string; level: 'danger' | 'warning' | 'info'; count: number; label: string; link: string }[]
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
    data.value = await api<Overview>('admin/overview', { query: { ...admin.periodQuery.value } })
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
watch(admin.periodQuery, load)
onMounted(load)

const canSales = computed(() => admin.can('transactions.view'))
const k = computed(() => data.value?.kpis)
const g = computed(() => data.value?.period.granularity || 'day')
// Courbe des revenus : une devise à la fois (XAF, XOF, CDF en Mobile Money ; USD par carte).
const CURRENCIES = ['XAF', 'XOF', 'CDF', 'USD'] as const
const chartCurrency = ref<string>('')
const shownCurrency = computed(() => chartCurrency.value || k.value?.main_currency || 'XAF')
const revenuePoints = computed(() => data.value?.charts.revenue_by_currency?.[shownCurrency.value] || data.value?.charts.revenue || [])
const shownTotal = computed(() => {
  // Une devise peut venir de plusieurs canaux : on additionne.
  const sum = (k.value?.channels || []).flatMap((c) => c.currencies)
    .filter((c) => c.currency === shownCurrency.value)
    .reduce((total, c) => total + (c.amount || 0), 0)
  return money(sum, shownCurrency.value)
})
const revenueFormat = (v: number) => money(v, shownCurrency.value)
// Mobile Money : page Chariow (et l'ancien Mobile Money direct s'il apparaît encore).
const mmCount = computed(() => (k.value?.channels || []).filter((c) => c.key === 'mobile_money' || c.key === 'partner')
  .reduce((total, c) => total + c.count, 0))
const cardCount = computed(() => k.value?.channels?.find((c) => c.key === 'card')?.count || 0)
const periodLabel = computed(() => {
  const p = data.value?.period
  if (!p) return ''
  // Un seul jour (filtre « Aujourd'hui » ou dates identiques).
  if (p.start === p.end) return `le ${dateTime(p.start, false)}`
  return `du ${dateTime(p.start, false)} au ${dateTime(p.end, false)}`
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
      <!-- À traiter : ce qui demande une action de l'équipe -->
      <section v-if="data!.todo?.length" class="todo" aria-label="À traiter">
        <p class="todo-title"><AppIcon name="bell" :size="16" /> À traiter</p>
        <NuxtLink v-for="t in data!.todo" :key="t.key" :to="t.link" class="todo-item" :class="t.level">
          <b>{{ num(t.count) }}</b> {{ t.label }}
          <AppIcon name="chevron-right" :size="15" />
        </NuxtLink>
      </section>

      <!-- Chiffres clés -->
      <section class="adm-kpis" aria-label="Chiffres clés">
        <AdminKpi
          label="Inscrits" icon="users" :value="num(k.users_total)"
          :sub="`+${num(k.users_new)} sur la période`" :change="delta(k.users_new, k.users_new_prev)"
        />
        <AdminKpi
          v-if="canSales" label="Paiements réussis" icon="card" :value="num(mmCount + cardCount)"
          :sub="`${num(mmCount)} Mobile Money · ${num(cardCount)} carte`"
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

      <!-- Totaux depuis le début : Chariow (devise de la boutique) et MaishaPay (dollars) -->
      <section v-if="canSales && k.provider_totals?.length" class="totals adm-section" aria-label="Totaux par prestataire">
        <article v-for="t in k.provider_totals" :key="t.key" class="adm-card total">
          <span class="total-icon" :class="t.key"><AppIcon :name="t.key === 'card' ? 'card' : 'phone'" :size="18" /></span>
          <div class="total-body">
            <p class="total-label">Total {{ t.label }} <small>· {{ t.key === 'card' ? 'carte bancaire' : 'Mobile Money' }} · depuis le début</small></p>
            <p class="total-amount num">{{ money(t.amount, t.currency) }}</p>
            <p class="adm-sub">
              {{ num(t.count) }} paiement{{ t.count > 1 ? 's' : '' }} · frais {{ money(t.fees, t.currency) }} ·
              net <b>{{ money(t.net, t.currency) }}</b>
            </p>
          </div>
          <span class="total-cur" :title="currencyName(t.currency)">{{ t.currency }}</span>
        </article>
      </section>

      <!-- Encaissements séparés : Mobile Money (XAF, XOF, CDF), Chariow et carte (USD) -->
      <AdminChannels v-if="canSales && k.channels" :channels="k.channels" class="adm-section" />

      <!-- Courbes -->
      <section class="adm-two adm-section">
        <div class="adm-card">
          <div class="adm-card-head"><h2>Visiteurs uniques</h2><p>{{ num(k.visitors) }} sur la période</p></div>
          <AdminLineChart :points="data!.charts.visitors" label="Visiteurs uniques" :granularity="g" />
        </div>
        <div v-if="canSales" class="adm-card">
          <div class="adm-card-head">
            <h2>Revenus ({{ shownCurrency }})</h2>
            <p>{{ shownTotal }}</p>
          </div>
          <div class="cur-tabs" role="tablist" aria-label="Devise de la courbe">
            <button
              v-for="c in CURRENCIES" :key="c" type="button" role="tab" class="cur-tab" :class="{ on: shownCurrency === c }"
              :aria-selected="shownCurrency === c" @click="chartCurrency = c"
            >{{ c }}</button>
          </div>
          <AdminLineChart :points="revenuePoints" :label="`Revenus ${shownCurrency}`" :granularity="g" :format="revenueFormat" />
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
          <table class="adm-table cards">
            <thead><tr><th>Date</th><th>Client</th><th>Offre</th><th>Moyen</th><th class="num">Montant</th><th>Statut</th></tr></thead>
            <tbody>
              <tr v-for="t in data!.recent_transactions" :key="t.id">
                <td data-label="Date" class="nowrap">{{ dateTime(t.created_at) }}</td>
                <td class="cell-main clip">{{ t.user.name || t.user.email }}<small v-if="t.user.name" class="adm-sub">{{ t.user.email }}</small></td>
                <td data-label="Offre">{{ t.plan }}<small v-if="t.series" class="adm-sub">{{ t.series.title }}</small></td>
                <td data-label="Moyen">{{ t.method_label }}<small v-if="t.operator" class="adm-sub">{{ t.operator }}</small></td>
                <td data-label="Montant" class="cell-amount num"><b>{{ money(t.amount, t.currency) }}</b></td>
                <td data-label="Statut"><AdminStatus :status="t.status" /></td>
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
.totals { display: grid; gap: clamp(12px, 1.4vw, 16px); grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); }
.total { display: flex; align-items: flex-start; gap: clamp(10px, 1.2vw, 14px); }
.total-icon { width: clamp(36px, 3vw, 42px); height: clamp(36px, 3vw, 42px); border-radius: 12px; display: grid; place-items: center; flex-shrink: 0; }
.total-icon.partner { background: rgba(46, 157, 79, .14); color: #2e9d4f; }
.total-icon.card { background: rgba(61, 90, 128, .14); color: #3d5a80; }
.total-body { flex: 1; min-width: 0; }
.total-label { margin: 0; font-size: .86rem; font-weight: 700; overflow-wrap: anywhere; }
.total-label small { color: var(--muted); font-weight: 500; }
.total-amount { margin: 4px 0 2px; font-size: clamp(1.25rem, 1rem + 1vw, 1.6rem); overflow-wrap: anywhere; font-weight: 800; letter-spacing: -.01em; line-height: 1.15; }
.total-body .adm-sub { margin: 0; overflow-wrap: anywhere; }
.total-cur { flex-shrink: 0; font-size: .74rem; font-weight: 800; padding: 3px 8px; border-radius: 999px; background: var(--surface-2); color: var(--muted); }
.todo {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 16px; padding: 10px 12px;
  border: 1px solid var(--border); border-radius: 12px; background: var(--surface);
}
.todo-title { display: inline-flex; align-items: center; gap: 6px; font-size: .84rem; font-weight: 750; margin-right: 4px; }
.todo-item {
  display: inline-flex; align-items: center; gap: 6px; min-height: 32px; max-width: 100%; padding: 0 8px 0 12px; border-radius: 999px;
  font-size: .82rem; font-weight: 600; color: var(--text); background: var(--surface-2); border: 1px solid transparent;
}
.todo-item b { font-weight: 800; }
.todo-item.danger { background: rgba(224, 38, 43, .1); color: var(--primary); }
.todo-item.warning { background: rgba(210, 140, 0, .12); color: #b7791f; }
.todo-item:hover { border-color: currentColor; }
@media (max-width: 760px) {
  .todo { flex-direction: column; align-items: stretch; }
  .todo-item { justify-content: space-between; border-radius: 10px; min-height: 40px; }
}
.nowrap { white-space: nowrap; }
.rank { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.rank li { display: flex; align-items: center; gap: clamp(8px, 1vw, 12px); min-width: 0; }
.rank-n { width: 22px; text-align: center; font-weight: 800; color: var(--muted); flex-shrink: 0; }
.rank-t { flex: 1; min-width: 0; font-weight: 650; }
.rank-t a { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rank-t a:hover { color: var(--primary); }
.rank-v { flex-shrink: 0; white-space: nowrap; font-variant-numeric: tabular-nums; }
@media (max-width: 400px) {
  .rank-v small { display: none; }
}
.rank-v small { color: var(--muted); font-weight: 500; }
.skeleton { height: 128px; border-radius: 18px; background: var(--surface); border: 1px solid var(--border); animation: pulse 1.4s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: .55; } }
.cur-tabs { display: flex; gap: 6px; margin: -4px 0 10px; flex-wrap: wrap; }
.cur-tab { padding: 4px 12px; border-radius: 999px; border: 1px solid var(--border); background: transparent; color: var(--muted); font: inherit; font-size: .78rem; font-weight: 600; cursor: pointer; }
.cur-tab.on { background: var(--primary); border-color: var(--primary); color: #fff; }
</style>
