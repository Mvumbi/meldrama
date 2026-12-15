<script setup lang="ts">
import { DEVICE_ICONS, DEVICE_LABELS, PLATFORM_LABELS } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'users.view' })

interface Detail {
  id: number; email: string; full_name: string; phone: string; date_joined: string; last_login: string | null
  is_active: boolean; is_subscribed: boolean; purchases: number; role: string; series_started: number
  subscriptions: Array<{ plan: string; start_at: string; end_at: string; source: string; amount_paid: number; active: boolean }>
  transactions: Array<{ id: string; created_at: string; plan: string; series: { title: string } | null; method_label: string; operator: string; amount: number; currency: string; status: string; status_label: string }>
  visits: Array<{ day: string; platform: string; country_code: string; city: string; device_type: string; os: string; browser: string; pageviews: number }>
}

const route = useRoute()
const api = useApi()
const admin = useAdmin()
const toast = useToast()
const user = ref<Detail | null>(null)
const error = ref('')
const busy = ref(false)
const confirmOpen = ref(false)

async function load() {
  error.value = ''
  try {
    user.value = await api<Detail>(`admin/users/${Number(route.params.id)}`)
  } catch (e) {
    error.value = (e as Error).message
  }
}
onMounted(load)

async function toggleActive() {
  if (!user.value) return
  busy.value = true
  try {
    const res = await api<{ is_active: boolean }>(`admin/users/${user.value.id}`, {
      method: 'PATCH', body: { is_active: !user.value.is_active },
    })
    user.value.is_active = res.is_active
    toast.show(res.is_active ? 'Compte réactivé.' : 'Compte désactivé : la personne ne peut plus se connecter.')
    confirmOpen.value = false
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = false
  }
}
const isTeam = computed(() => Boolean(user.value?.role))
</script>

<template>
  <div>
    <NuxtLink to="/admin/utilisateurs" class="back"><AppIcon name="arrow-left" :size="16" /> Tous les utilisateurs</NuxtLink>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <template v-else-if="user">
      <section class="adm-card head">
        <span class="big-avatar">{{ (user.full_name || user.email)[0]!.toUpperCase() }}</span>
        <div class="who">
          <h2>{{ user.full_name || 'Sans nom' }}</h2>
          <p class="muted">{{ user.email }}<template v-if="user.phone"> · {{ user.phone }}</template></p>
          <div class="tags">
            <span v-if="!user.is_active" class="adm-tag bad">Désactivé</span>
            <span v-else-if="user.is_subscribed" class="adm-tag good"><AppIcon name="crown" :size="12" /> Abonné</span>
            <span v-else class="adm-tag">Gratuit</span>
            <span v-if="user.role" class="adm-tag info"><AppIcon name="shield" :size="12" /> {{ user.role }}</span>
          </div>
        </div>
        <button
          v-if="admin.can('users.manage') && !isTeam"
          type="button" class="btn btn-sm" :class="user.is_active ? 'btn-ghost danger' : 'btn-primary'"
          @click="user.is_active ? (confirmOpen = true) : toggleActive()"
        >
          {{ user.is_active ? 'Désactiver le compte' : 'Réactiver le compte' }}
        </button>
      </section>

      <section class="adm-kpis adm-section">
        <AdminKpi label="Inscrit le" icon="user" :value="dateTime(user.date_joined, false)" />
        <AdminKpi label="Dernière connexion" icon="history" :value="user.last_login ? dateTime(user.last_login, false) : 'Jamais'" />
        <AdminKpi label="Achats réussis" icon="receipt" :value="num(user.purchases)" />
        <AdminKpi label="Séries commencées" icon="film" :value="num(user.series_started)" />
      </section>

      <section class="adm-two adm-section">
        <div class="adm-card">
          <div class="adm-card-head"><h2>Abonnements</h2></div>
          <ul v-if="user.subscriptions.length" class="list">
            <li v-for="(s, i) in user.subscriptions" :key="i">
              <div><b>{{ s.plan }}</b><small class="adm-sub">{{ dateTime(s.start_at, false) }} → {{ dateTime(s.end_at, false) }} · {{ s.source }}</small></div>
              <span class="adm-tag" :class="s.active ? 'good' : ''">{{ s.active ? 'En cours' : 'Terminé' }}</span>
            </li>
          </ul>
          <p v-else class="adm-empty">Aucun abonnement.</p>
        </div>
        <div class="adm-card">
          <div class="adm-card-head"><h2>Provenance et appareils</h2><p>dernières visites</p></div>
          <ul v-if="user.visits.length" class="list">
            <li v-for="(v, i) in user.visits" :key="i">
              <div>
                <b>{{ flag(v.country_code) }} {{ v.city || countryName(v.country_code) }}</b>
                <small class="adm-sub">{{ dateTime(v.day, false) }} · {{ PLATFORM_LABELS[v.platform] }} · {{ num(v.pageviews) }} page{{ v.pageviews > 1 ? 's' : '' }}</small>
              </div>
              <span class="dev"><AppIcon :name="DEVICE_ICONS[v.device_type] || 'globe'" :size="15" /> {{ DEVICE_LABELS[v.device_type] }}<small v-if="v.os" class="adm-sub">{{ v.os }}{{ v.browser ? ` · ${v.browser}` : '' }}</small></span>
            </li>
          </ul>
          <p v-else class="adm-empty">Aucune visite enregistrée.</p>
        </div>
      </section>

      <section v-if="admin.can('transactions.view')" class="adm-card adm-section">
        <div class="adm-card-head"><h2>Transactions</h2><p>20 plus récentes</p></div>
        <div v-if="user.transactions.length" class="adm-table-wrap">
          <table class="adm-table cards">
            <thead><tr><th>Date</th><th>Offre</th><th>Moyen</th><th class="num">Montant</th><th>Statut</th></tr></thead>
            <tbody>
              <tr v-for="t in user.transactions" :key="t.id">
                <td data-label="Date">{{ dateTime(t.created_at) }}</td>
                <td data-label="Offre">{{ t.plan }}<small v-if="t.series" class="adm-sub">{{ t.series.title }}</small></td>
                <td data-label="Moyen">{{ t.method_label }}<small v-if="t.operator" class="adm-sub">{{ t.operator }}</small></td>
                <td data-label="Montant" class="cell-amount num"><b>{{ money(t.amount, t.currency) }}</b></td>
                <td data-label="Statut"><AdminStatus :status="t.status" :label="t.status_label" /></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="adm-empty">Aucune transaction.</p>
      </section>
    </template>

    <AppModal :open="confirmOpen" title="Désactiver ce compte ?" @close="confirmOpen = false">
      <p class="muted">La personne ne pourra plus se connecter ni regarder les épisodes réservés. Vous pourrez réactiver le compte à tout moment.</p>
      <div class="actions">
        <button type="button" class="btn btn-ghost" @click="confirmOpen = false">Annuler</button>
        <button type="button" class="btn btn-primary" :disabled="busy" @click="toggleActive">Désactiver</button>
      </div>
    </AppModal>
  </div>
</template>

<style scoped>
.back { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-weight: 600; margin-bottom: 14px; }
.back:hover { color: var(--text); }
.head { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; }
.big-avatar { width: 64px; height: 64px; border-radius: 50%; display: grid; place-items: center; background: var(--brand-gradient); color: #fff; font-size: 1.5rem; font-weight: 800; flex-shrink: 0; }
.who { flex: 1 1 220px; min-width: 0; }
.who h2 { font-size: 1.35rem; overflow-wrap: anywhere; }
.who p { overflow-wrap: anywhere; }
.tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.danger { color: #c62828; }
html.theme-dark .danger { color: #ff7b7b; }
.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.list li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--border); }
.list li:last-child { border-bottom: 0; }
.list li > div { min-width: 0; }
.dev { display: inline-flex; flex-direction: column; align-items: flex-end; text-align: right; font-size: .9rem; font-weight: 600; white-space: nowrap; }
.actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
</style>
