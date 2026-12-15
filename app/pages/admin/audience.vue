<script setup lang="ts">
import type { PeriodInfo, Point } from '~/utils/admin'
import { DEVICE_ICONS, DEVICE_LABELS, PLATFORM_LABELS } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'analytics.view' })

interface Row { key: string; visitors: number; pageviews: number }
interface Audience {
  period: PeriodInfo
  totals: { visitors: number; pageviews: number; logged_in_users: number; unknown_location: number }
  visitors: Point[]
  pageviews: Point[]
  countries: Row[]
  cities: Array<{ country_code: string; city: string; visitors: number; pageviews: number }>
  devices: Row[]
  os: Row[]
  browsers: Row[]
  platforms: Row[]
  referrers: Row[]
  landing_pages: Row[]
  users_by_country: Array<{ key: string; users: number }>
}

const api = useApi()
const admin = useAdmin()
const days = admin.days
const data = ref<Audience | null>(null)
const loading = ref(true)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await api<Audience>('admin/audience', { query: { ...admin.periodQuery.value } })
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
watch(admin.periodQuery, load)
onMounted(load)

const t = computed(() => data.value?.totals)
const pct = (v: number) => {
  const total = t.value?.visitors || 0
  return total ? `${String(Math.round((v / total) * 1000) / 10).replace('.', ',')} %` : '0 %'
}
const countries = computed(() => (data.value?.countries || []).map((r) => ({
  key: r.key || '??', label: countryName(r.key), prefix: flag(r.key), value: r.visitors,
  display: num(r.visitors), sub: pct(r.visitors),
})))
const cities = computed(() => (data.value?.cities || []).map((r) => ({
  key: `${r.country_code}-${r.city}`, label: r.city, prefix: flag(r.country_code), value: r.visitors,
  sub: countryName(r.country_code),
})))
const devices = computed(() => (data.value?.devices || []).map((r) => ({
  key: r.key, label: DEVICE_LABELS[r.key] || r.key, icon: DEVICE_ICONS[r.key] || 'globe', value: r.visitors, sub: pct(r.visitors),
})))
const simple = (rows: Row[] | undefined, labels: Record<string, string> = {}) => (rows || []).map((r) => ({
  key: r.key, label: labels[r.key] || r.key || '—', value: r.visitors, sub: pct(r.visitors),
}))
const usersByCountry = computed(() => (data.value?.users_by_country || []).map((r) => ({
  key: r.key || '??', label: countryName(r.key), prefix: flag(r.key), value: r.users,
  display: `${num(r.users)} inscrit${r.users > 1 ? 's' : ''}`,
})))
const g = computed(() => data.value?.period.granularity || 'day')
</script>

<template>
  <div>
    <div class="adm-toolbar">
      <AdminPeriod v-model="days" />
      <span class="grow" />
      <button type="button" class="btn btn-ghost btn-sm" :disabled="loading" @click="load">
        <AppIcon name="refresh" :size="16" /> Actualiser
      </button>
    </div>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <template v-else-if="t">
      <section class="adm-kpis">
        <AdminKpi label="Visiteurs uniques" icon="users" :value="num(t.visitors)" />
        <AdminKpi label="Pages vues" icon="eye" :value="num(t.pageviews)"
          :sub="t.visitors ? `${String(Math.round((t.pageviews / t.visitors) * 10) / 10).replace('.', ',')} par visiteur` : ''" />
        <AdminKpi label="Membres connectés" icon="user" :value="num(t.logged_in_users)" sub="comptes venus sur la période" />
        <AdminKpi label="Pays" icon="globe" :value="num(data!.countries.filter((c) => c.key).length)"
          :sub="t.unknown_location ? `${num(t.unknown_location)} visiteurs non localisés` : 'tous localisés'" />
      </section>

      <section class="adm-two adm-section">
        <div class="adm-card">
          <div class="adm-card-head"><h2>Visiteurs uniques</h2><p>par {{ g === 'month' ? 'mois' : 'jour' }}</p></div>
          <AdminLineChart :points="data!.visitors" label="Visiteurs uniques" :granularity="g" />
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><h2>Pages vues</h2><p>par {{ g === 'month' ? 'mois' : 'jour' }}</p></div>
          <AdminLineChart :points="data!.pageviews" label="Pages vues" :granularity="g" />
        </div>
      </section>

      <section class="adm-two adm-section">
        <div class="adm-card">
          <div class="adm-card-head"><h2>Pays des visiteurs</h2><p>visiteurs uniques</p></div>
          <AdminBarList :items="countries" />
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><h2>Villes</h2><p>visiteurs uniques</p></div>
          <AdminBarList :items="cities" empty="Aucune ville connue pour cette période (localisation fournie par l'hébergeur du site)." />
        </div>
      </section>

      <section class="adm-three adm-section">
        <div class="adm-card">
          <div class="adm-card-head"><h2>Appareils</h2></div>
          <AdminBarList :items="devices" />
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><h2>Systèmes</h2></div>
          <AdminBarList :items="simple(data!.os)" />
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><h2>Navigateurs</h2></div>
          <AdminBarList :items="simple(data!.browsers)" />
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><h2>Site ou application</h2></div>
          <AdminBarList :items="simple(data!.platforms, PLATFORM_LABELS)" />
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><h2>Provenance</h2><p>sites d'où arrivent les visiteurs</p></div>
          <AdminBarList :items="simple(data!.referrers)" empty="Visites directes uniquement." />
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><h2>Pages d'arrivée</h2></div>
          <AdminBarList :items="simple(data!.landing_pages)" />
        </div>
      </section>

      <section class="adm-card adm-section">
        <div class="adm-card-head"><h2>Provenance des utilisateurs inscrits</h2><p>pays des comptes connectés sur la période</p></div>
        <AdminBarList :items="usersByCountry" empty="Aucun membre connecté sur cette période." />
      </section>
    </template>
  </div>
</template>

<style scoped>
.adm-three { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 760px) { .adm-three { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (min-width: 1240px) { .adm-three { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>
