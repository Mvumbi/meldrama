<script setup lang="ts">
import type { PaymentResult } from '~/utils/types'

// Retour de la page sécurisée du partenaire de paiement : on demande au serveur (seule source de vérité) où en est le paiement.
const api = useApi()
const route = useRoute()
const auth = useAuth()
const state = ref<'checking' | 'success' | 'failed' | 'timeout' | 'none'>('checking')
const message = ref('')
const returnTo = ref('/')
// Mobile Money par push USSD : la demande de paiement attend sur le téléphone du client.
const ussd = computed(() => route.query.mode === 'ussd')
const operatorName = computed(() => (typeof route.query.op === 'string' ? route.query.op.slice(0, 40) : ''))
const maskedPhone = computed(() => (typeof route.query.tel === 'string' && /^[0-9•]{4,20}$/.test(route.query.tel) ? `+${route.query.tel}` : ''))
let timer: ReturnType<typeof setInterval> | undefined
let tries = 0

async function check() {
  // Paiement gardé sur l'appareil, sinon identifiant renvoyé par le serveur dans l'adresse (?tx=…).
  const fromUrl = typeof route.query.tx === 'string' && /^[0-9a-f-]{36}$/i.test(route.query.tx) ? route.query.tx : ''
  const pending = readPendingPayment() || (fromUrl ? { id: fromUrl, at: Date.now(), returnTo: '/' } : null)
  if (!pending) { state.value = 'none'; return stop() }
  returnTo.value = pending.returnTo
  if (!auth.ready.value) await auth.refresh()
  if (!auth.isLoggedIn.value) { state.value = 'none'; return stop() }
  if (++tries > (ussd.value ? 60 : 45)) { state.value = 'timeout'; return stop() }
  try {
    const payment = await api<PaymentResult>(`payments/${pending.id}`)
    if (payment.status === 'completed') {
      clearPendingPayment()
      stop()
      await auth.refresh()
      state.value = 'success'
    } else if (!['pending', 'processing'].includes(payment.status)) {
      clearPendingPayment()
      stop()
      message.value = payment.status === 'cancelled'
        ? 'Paiement annulé.'
        : payment.status === 'expired'
          ? 'Le délai de paiement est dépassé.'
          : ussd.value ? 'La demande n’a pas été validée sur ton téléphone (annulée, expirée ou solde insuffisant).' : 'Le paiement n’a pas abouti.'
      state.value = 'failed'
    }
  } catch (e) {
    if ((e as ApiError).status === 404) { clearPendingPayment(); state.value = 'none'; stop() }
  }
}
function stop() { if (timer) clearInterval(timer) }

onMounted(() => {
  check()
  timer = setInterval(check, 4000)
})
onBeforeUnmount(stop)
useSeoMeta({ title: 'Paiement', robots: 'noindex' })
</script>

<template>
  <div class="page container narrow center">
    <div v-reveal class="box card">
      <template v-if="state === 'checking' && ussd">
        <div class="medal phone"><AppIcon name="phone" :size="34" /></div>
        <h1>Valide le paiement sur ton téléphone</h1>
        <p class="muted">
          Une demande de paiement {{ operatorName }} a été envoyée<template v-if="maskedPhone"> au <b>{{ maskedPhone }}</b></template>.
          Saisis ton code secret Mobile Money pour confirmer.
        </p>
        <p class="hint">Rien ne s’affiche ? Vérifie que ton téléphone est allumé et a du réseau ; sur certains réseaux, compose le menu Mobile Money pour voir les demandes en attente.</p>
        <BrandLoader :size="56" />
        <p class="muted small">En attente de la confirmation de l’opérateur… Garde cette page ouverte.</p>
      </template>
      <template v-else-if="state === 'checking'">
        <BrandLoader :size="80" />
        <h1>Vérification du paiement…</h1>
        <p class="muted">Garde cette page ouverte quelques secondes.</p>
      </template>
      <template v-else-if="state === 'success'">
        <div class="medal"><AppIcon name="crown" :size="36" /></div>
        <h1>Bienvenue dans Premium !</h1>
        <p class="muted">Toutes les séries sont débloquées jusqu’au {{ formatDate(auth.user.value?.subscription.end_at, true) }}.</p>
        <NuxtLink :to="returnTo" class="btn btn-primary"><AppIcon name="play" :size="18" /> Regarder maintenant</NuxtLink>
      </template>
      <template v-else-if="state === 'failed'">
        <div class="medal bad"><AppIcon name="info" :size="34" /></div>
        <h1>Paiement non abouti</h1>
        <p class="muted">{{ message }} Aucun abonnement n’a été facturé.</p>
        <NuxtLink to="/premium" class="btn btn-primary">Réessayer</NuxtLink>
      </template>
      <template v-else-if="state === 'timeout'">
        <div class="medal bad"><AppIcon name="info" :size="34" /></div>
        <h1>Toujours en attente</h1>
        <p class="muted">Si tu as été débité, ton accès sera activé automatiquement dans quelques minutes.</p>
        <NuxtLink to="/" class="btn btn-ghost">Retour à l’accueil</NuxtLink>
      </template>
      <template v-else>
        <h1>Aucun paiement en cours</h1>
        <NuxtLink to="/premium" class="btn btn-primary">Voir les offres</NuxtLink>
      </template>
    </div>
  </div>
</template>

<style scoped>
.narrow { max-width: 560px; }
.box { padding: 36px 24px; display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center; width: 100%; }
.medal { width: 80px; height: 80px; border-radius: 50%; display: grid; place-items: center; background: var(--gold-gradient); color: #1b1200; box-shadow: 0 10px 40px rgba(245, 180, 0, .35); }
.medal.phone { background: rgba(224, 38, 43, .14); color: var(--primary); box-shadow: none; animation: pulse 1.6s ease-in-out infinite; }
.hint { font-size: .85rem; color: var(--faint); max-width: 420px; }
.small { font-size: .85rem; }
@keyframes pulse { 50% { transform: scale(1.06); } }
.medal.bad { background: rgba(224, 38, 43, .14); color: var(--primary); box-shadow: none; }
.spinner { width: 44px; height: 44px; border-radius: 50%; border: 3px solid var(--border); border-top-color: var(--primary); animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
