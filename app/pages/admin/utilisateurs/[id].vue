<script setup lang="ts">
import { DEVICE_ICONS, DEVICE_LABELS, PLATFORM_LABELS } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'users.view' })

interface Detail {
  id: number; email: string; full_name: string; phone: string; date_joined: string; last_login: string | null
  is_active: boolean; is_subscribed: boolean; purchases: number; role: string; series_started: number
  email_verified: boolean
  auth_providers?: string[]
  has_password?: boolean
  security: { state: 'ok' | 'blocked' | 'locked'; since?: string; reason?: string; until?: string; minutes?: number; failed_attempts?: number }
  subscriptions: Array<{ id: number; plan: string; start_at: string; end_at: string; source: string; amount_paid: number; active: boolean }>
  transactions: Array<{ id: string; created_at: string; plan: string; series: { title: string } | null; method_label: string; operator: string; amount: number; currency: string; status: string; status_label: string }>
  visits: Array<{ day: string; platform: string; country_code: string; city: string; device_type: string; os: string; browser: string; pageviews: number }>
}

const route = useRoute()
const api = useApi()
const admin = useAdmin()
const toast = useToast()
const { confirmAction } = useConfirm()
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

// ---------------------------------------------------------------- Modifier / supprimer le compte
const editOpen = ref(false)
const editBusy = ref(false)
const editErrors = ref<Record<string, string>>({})
const editKey = ref(0)
function openEdit() { editErrors.value = {}; editKey.value++; editOpen.value = true }
async function saveUser(value: Record<string, unknown>) {
  if (!user.value) return
  if (!Object.keys(value).length) { editOpen.value = false; return }
  const sensitive = 'email' in value || 'password' in value
  if (!(await confirmAction({
    title: 'Enregistrer les modifications ?',
    message: sensitive
      ? 'L’email ou le mot de passe change : la personne sera déconnectée de tous ses appareils.'
      : `Le compte de ${user.value.email} sera modifié.`,
    confirmLabel: 'Enregistrer',
  }))) return
  editBusy.value = true
  editErrors.value = {}
  try {
    const res = await api<{ changed: string[] }>(`admin/users/${user.value.id}`, { method: 'PATCH', body: value })
    toast.show(res.changed.length
      ? (res.changed.includes('email') || res.changed.includes('password')
          ? 'Compte modifié. La personne a été déconnectée de tous ses appareils.'
          : 'Compte modifié.')
      : 'Aucune modification.')
    editOpen.value = false
    await load()
  } catch (e) {
    const err = e as ApiError
    editErrors.value = Object.keys(err.fields || {}).length ? err.fields : { detail: err.message }
  } finally {
    editBusy.value = false
  }
}

const deleteOpen = ref(false)
const deleteConfirm = ref('')
const deleteError = ref('')
const deleteReady = computed(() => Boolean(user.value) && deleteConfirm.value.trim().toLowerCase() === user.value!.email.toLowerCase())
async function deleteUser() {
  if (!user.value || !deleteReady.value) return
  busy.value = true
  deleteError.value = ''
  try {
    const res = await api<{ mode: 'deleted' | 'anonymized' }>(`admin/users/${user.value.id}`, {
      method: 'DELETE', body: { confirm: deleteConfirm.value.trim() },
    })
    toast.show(res.mode === 'deleted'
      ? 'Compte supprimé définitivement.'
      : 'Compte supprimé : données personnelles effacées, paiements conservés pour la comptabilité.')
    deleteOpen.value = false
    await navigateTo('/admin/utilisateurs')
  } catch (e) {
    const err = e as ApiError
    deleteError.value = err.fields?.confirm || err.message
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- Sécurité du compte (comme l'admin Django)
const lockOpen = ref(false)
const lockReason = ref('')
async function security(action: 'unlock' | 'lock' | 'confirm_email') {
  if (!user.value) return
  if (action !== 'lock' && !(await confirmAction(action === 'unlock'
    ? { title: 'Débloquer ce compte ?', message: 'La personne pourra de nouveau se connecter avec son mot de passe.', confirmLabel: 'Débloquer' }
    : { title: 'Confirmer l’adresse email ?', message: `${user.value.email} sera considérée comme vérifiée sans code.`, confirmLabel: 'Confirmer l’adresse' }))) return
  busy.value = true
  try {
    const res = await api<{ security: Detail['security']; email_verified: boolean }>(`admin/users/${user.value.id}`, {
      method: 'PATCH', body: { action, reason: action === 'lock' ? lockReason.value.trim() : undefined },
    })
    user.value.security = res.security
    user.value.email_verified = res.email_verified
    toast.show({ unlock: 'Compte débloqué : la personne peut se reconnecter.', lock: 'Compte verrouillé.', confirm_email: 'Adresse email confirmée.' }[action])
    lockOpen.value = false
    lockReason.value = ''
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- Premium offert / retiré
interface PlanOption { code: string; name: string; duration_days: number }
const giftOpen = ref(false)
const plans = ref<PlanOption[]>([])
const gift = reactive({ plan: '', days: 7, note: '' })
async function openGift() {
  giftOpen.value = true
  if (!plans.value.length) {
    try {
      const res = await api<{ plans: PlanOption[] }>('admin/subscriptions', { query: { user: user.value?.id, page_size: 1 } })
      plans.value = res.plans
      const first = res.plans[0]
      if (first) { gift.plan = first.code; gift.days = first.duration_days }
    } catch (e) {
      toast.show((e as Error).message, 'error')
    }
  }
}
watch(() => gift.plan, (code) => {
  const p = plans.value.find((x) => x.code === code)
  if (p) gift.days = p.duration_days
})
async function grant() {
  if (!user.value || !gift.plan) return
  if (!(await confirmAction({
    title: 'Offrir l’accès Premium ?',
    message: `${user.value.email} aura accès à tout le catalogue sans payer.`,
    details: [`Durée : ${gift.days} jour${gift.days > 1 ? 's' : ''}`, 'Enregistré dans le journal d’activité'],
    confirmLabel: 'Offrir Premium',
  }))) return
  busy.value = true
  try {
    await api('admin/subscriptions', { method: 'POST', body: { user: user.value.id, plan: gift.plan, days: gift.days, note: gift.note.trim() } })
    toast.show(`Premium offert pour ${gift.days} jour${gift.days > 1 ? 's' : ''}.`)
    giftOpen.value = false
    gift.note = ''
    await load()
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = false
  }
}
async function revoke(id: number) {
  if (!(await confirmAction({
    title: 'Retirer l’accès Premium ?',
    message: 'La personne perdra l’accès immédiatement. Aucun remboursement n’est fait automatiquement.',
    confirmLabel: 'Retirer l’accès',
    danger: true,
  }))) return
  try {
    await api(`admin/subscriptions/${id}`, { method: 'PATCH', body: { action: 'revoke' } })
    toast.show('Accès Premium retiré.')
    await load()
  } catch (e) {
    toast.show((e as Error).message, 'error')
  }
}
const lastSeen = computed(() => {
  const u = user.value
  if (!u) return ''
  if (u.last_login) return dateTime(u.last_login, false)
  return u.email_verified ? 'Jamais' : 'Inscription non confirmée'
})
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
            <span v-if="user.security.state === 'locked'" class="adm-tag bad"><AppIcon name="lock" :size="12" /> Verrouillé</span>
            <span v-else-if="user.security.state === 'blocked'" class="adm-tag wait"><AppIcon name="lock" :size="12" /> Bloqué {{ user.security.minutes }} min</span>
            <span v-if="!user.email_verified" class="adm-tag wait">Email non confirmé</span>
            <span v-if="user.auth_providers?.includes('google')" class="adm-tag g-tag" title="Connexion avec Google"><GoogleMark /> Google</span>
            <span v-if="user.has_password === false" class="adm-tag" title="Aucun mot de passe : la personne en définit un avec « Mot de passe oublié »">Sans mot de passe</span>
          </div>
        </div>
        <div v-if="admin.can('users.manage') && !isTeam" class="head-actions">
          <button type="button" class="btn btn-ghost btn-sm" @click="openEdit"><AppIcon name="edit" :size="15" /> Modifier</button>
          <button
            type="button" class="btn btn-sm" :class="user.is_active ? 'btn-ghost danger' : 'btn-primary'"
            @click="user.is_active ? (confirmOpen = true) : toggleActive()"
          >
            {{ user.is_active ? 'Désactiver' : 'Réactiver' }}
          </button>
          <button type="button" class="btn btn-ghost btn-sm danger" @click="deleteConfirm = ''; deleteError = ''; deleteOpen = true">
            <AppIcon name="trash" :size="15" /> Supprimer
          </button>
        </div>
      </section>

      <AppModal :open="editOpen" title="Modifier le compte" @close="editOpen = false">
        <AdminUserForm
          :key="editKey" mode="edit" :errors="editErrors" :busy="editBusy" :has-password="user.has_password"
          :initial="{ email: user.email, full_name: user.full_name, phone: user.phone, email_verified: user.email_verified }"
          @submit="saveUser" @cancel="editOpen = false"
        />
      </AppModal>

      <AppModal :open="deleteOpen" title="Supprimer ce compte ?" @close="deleteOpen = false">
        <div class="del">
          <p class="alert alert-error">
            Action définitive. Le compte, son historique et sa liste sont supprimés, et la personne est déconnectée partout.
            S’il a déjà payé, les paiements sont conservés pour la comptabilité mais son email, son nom et son téléphone sont effacés.
          </p>
          <div class="adm-field">
            <label for="del-confirm">Pour confirmer, saisissez l’adresse email du compte : <b>{{ user.email }}</b></label>
            <input id="del-confirm" v-model="deleteConfirm" class="adm-input" type="email" autocomplete="off" maxlength="254" :placeholder="user.email">
          </div>
          <p v-if="deleteError" class="field-error">{{ deleteError }}</p>
          <div class="del-actions">
            <button type="button" class="btn btn-ghost" @click="deleteOpen = false">Annuler</button>
            <button type="button" class="btn btn-primary danger-btn" :disabled="busy || !deleteReady" @click="deleteUser">Supprimer définitivement</button>
          </div>
        </div>
      </AppModal>

      <section class="adm-kpis adm-section">
        <AdminKpi label="Inscrit le" icon="user" :value="dateTime(user.date_joined, false)" />
        <AdminKpi label="Dernière activité" icon="history" :value="lastSeen" />
        <AdminKpi label="Achats réussis" icon="receipt" :value="num(user.purchases)" />
        <AdminKpi label="Séries commencées" icon="film" :value="num(user.series_started)" />
      </section>

      <section class="adm-card adm-section sec" :class="user.security.state">
        <div class="sec-icon"><AppIcon :name="user.security.state === 'ok' ? 'shield' : 'lock'" :size="22" /></div>
        <div class="sec-text">
          <h2>Sécurité du compte</h2>
          <p v-if="user.security.state === 'locked'">
            <b>Verrouillé</b> depuis le {{ dateTime(user.security.since!) }}<template v-if="user.security.reason"> — {{ user.security.reason }}</template>.
            Même le bon mot de passe est refusé. La personne peut aussi se débloquer avec « Mot de passe oublié ».
          </p>
          <p v-else-if="user.security.state === 'blocked'">
            <b>Bloqué {{ user.security.minutes }} min</b> après 5 mots de passe faux (jusqu'à {{ dateTime(user.security.until!) }}).
            Si les échecs reprennent ensuite, le compte sera verrouillé.
          </p>
          <p v-else>
            Aucun blocage.<template v-if="user.security.failed_attempts"> {{ user.security.failed_attempts }} mot(s) de passe faux récemment (blocage à 5).</template>
          </p>
        </div>
        <div v-if="admin.can('users.manage')" class="sec-actions">
          <button v-if="user.security.state !== 'ok'" type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="security('unlock')">
            <AppIcon name="unlock" :size="16" /> Débloquer
          </button>
          <button v-else-if="!isTeam" type="button" class="btn btn-ghost btn-sm danger" :disabled="busy" @click="lockOpen = true">
            <AppIcon name="lock" :size="16" /> Verrouiller
          </button>
          <button v-if="!user.email_verified" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="security('confirm_email')">
            <AppIcon name="check" :size="16" /> Confirmer l'email
          </button>
        </div>
      </section>

      <section class="adm-two adm-section">
        <div class="adm-card">
          <div class="adm-card-head">
            <h2>Abonnements</h2>
            <button v-if="admin.can('subscriptions.manage')" type="button" class="btn btn-ghost btn-sm" @click="openGift">
              <AppIcon name="crown" :size="15" /> Offrir Premium
            </button>
          </div>
          <ul v-if="user.subscriptions.length" class="list">
            <li v-for="s in user.subscriptions" :key="s.id">
              <div><b>{{ s.plan }}</b><small class="adm-sub">{{ dateTime(s.start_at, false) }} → {{ dateTime(s.end_at, false) }} · {{ s.source }}</small></div>
              <span class="sub-right">
                <span class="adm-tag" :class="s.active ? 'good' : ''">{{ s.active ? 'En cours' : 'Terminé' }}</span>
                <button v-if="s.active && admin.can('subscriptions.manage')" type="button" class="link-danger" @click="revoke(s.id)">Retirer</button>
              </span>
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

    <AppModal :open="lockOpen" title="Verrouiller ce compte ?" @close="lockOpen = false">
      <p class="muted">La personne ne pourra plus se connecter tant que le compte n'est pas débloqué (par l'équipe, ou par elle-même avec « Mot de passe oublié »).</p>
      <div class="field">
        <label for="lock-reason">Motif (visible par l'équipe)</label>
        <input id="lock-reason" v-model="lockReason" class="input" maxlength="150" placeholder="Ex. fraude au paiement">
      </div>
      <div class="actions">
        <button type="button" class="btn btn-ghost" @click="lockOpen = false">Annuler</button>
        <button type="button" class="btn btn-primary" :disabled="busy" @click="security('lock')">Verrouiller</button>
      </div>
    </AppModal>

    <AppModal :open="giftOpen" title="Offrir l'accès Premium" @close="giftOpen = false">
      <div class="field">
        <label for="gift-plan">Offre</label>
        <select id="gift-plan" v-model="gift.plan" class="input">
          <option v-for="p in plans" :key="p.code" :value="p.code">{{ p.name }} ({{ p.duration_days }} jours)</option>
        </select>
      </div>
      <div class="field">
        <label for="gift-days">Durée (jours)</label>
        <input id="gift-days" v-model.number="gift.days" v-numeric="{ max: 3 }" class="input" type="text">
        <p class="field-help">S'ajoute après l'accès en cours, s'il y en a un.</p>
      </div>
      <div class="field">
        <label for="gift-note">Note (journal)</label>
        <input id="gift-note" v-model="gift.note" class="input" maxlength="150" placeholder="Ex. geste commercial, paiement reçu à la main">
      </div>
      <div class="actions">
        <button type="button" class="btn btn-ghost" @click="giftOpen = false">Annuler</button>
        <button type="button" class="btn btn-primary" :disabled="busy || !gift.plan || gift.days < 1" @click="grant">Offrir</button>
      </div>
    </AppModal>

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
.field { margin-top: 14px; }
.sec { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; border-left: 4px solid #2e7d32; }
.sec.blocked { border-left-color: #f5a623; }
.sec.locked { border-left-color: #c62828; }
.sec-icon { width: 46px; height: 46px; border-radius: 12px; display: grid; place-items: center; background: var(--surface-2); flex-shrink: 0; }
.sec.locked .sec-icon { color: #c62828; background: rgba(198, 40, 40, .1); }
.sec.blocked .sec-icon { color: #b26a00; background: rgba(245, 166, 35, .14); }
.sec-text { flex: 1 1 280px; min-width: 0; }
.sec-text h2 { font-size: 1.05rem; margin-bottom: 4px; }
.sec-text p { color: var(--muted); font-size: .92rem; line-height: 1.5; }
.sec-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.sub-right { display: inline-flex; align-items: center; gap: 10px; }
.link-danger { background: none; border: 0; padding: 0; color: #c62828; font: inherit; font-size: .85rem; font-weight: 700; cursor: pointer; }
html.theme-dark .link-danger { color: #ff7b7b; }
.g-tag { display: inline-flex; align-items: center; gap: 4px; }
.g-tag svg { width: 12px; height: 12px; }
.head-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.del { display: flex; flex-direction: column; gap: 14px; }
.del-actions { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }
.danger-btn { background: #c41e23 !important; }
.field-error { color: var(--primary); font-size: .85rem; margin: 0; }
</style>
