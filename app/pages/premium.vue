<script setup lang="ts">
import type { Plan } from '~/utils/types'

const api = useApi()
const auth = useAuth()
const route = useRoute()
const seriesSlug = computed(() => (typeof route.query.serie === 'string' && /^[-a-z0-9_]{1,170}$/i.test(route.query.serie) ? route.query.serie : undefined))

const { data: plans, status } = await useAsyncData('plans', () => api<Plan[] | { results: Plan[] }>('subscriptions/plans'), {
  transform: (d) => (Array.isArray(d) ? d : d.results),
  default: () => [] as Plan[],
})

const selected = ref<Plan | null>(null)
const open = ref(false)

const benefits = [
  { icon: 'play', text: 'Tous les épisodes de toutes les séries' },
  { icon: 'sparkles', text: 'Les nouveautés dès leur sortie' },
  { icon: 'crown', text: 'Sans engagement : tu renouvelles quand tu veux' },
  { icon: 'lock', text: 'Paiement sécurisé par carte bancaire ou Mobile Money' },
]

function perDay(plan: Plan) {
  return (plan.price_usd ?? plan.price) / Math.max(1, plan.duration_days)
}
function perDayLabel(plan: Plan) {
  return plan.price_usd ? formatUsd(perDay(plan)) : formatPrice(Math.round(perDay(plan)), plan.currency)
}
const best = computed(() => [...plans.value].sort((a, b) => perDay(a) - perDay(b))[0]?.code)
const longest = computed(() => [...plans.value].sort((a, b) => b.duration_days - a.duration_days)[0]?.code)
/** Offres d'un mois ou plus : prix ramené au mois ; offres courtes : prix par jour. */
function compareLabel(plan: Plan) {
  if (plan.duration_days >= 28 && plan.price_per_month_usd) return `soit ${formatUsd(plan.price_per_month_usd)} / mois`
  return `environ ${perDayLabel(plan)} / jour`
}

function choose(plan: Plan) {
  if (!auth.isLoggedIn.value) {
    const back = route.fullPath
    return navigateTo(`/connexion?redirect=${encodeURIComponent(back)}`)
  }
  selected.value = plan
  open.value = true
}

useSeoMeta({ title: 'Premium', description: 'Débloque toutes les séries MelDrama avec un abonnement à la semaine, au mois ou à l’année, sans engagement.' })
</script>

<template>
  <div class="page container narrow">
    <section v-reveal="{ selector: '.r', stagger: 0.08 }" class="hero">
      <span class="r crown"><AppIcon name="crown" :size="28" /></span>
      <h1 class="r">MelDrama <span class="gold">Premium</span></h1>
      <p class="r muted">Débloque tous les épisodes de toutes les séries.</p>
    </section>

    <ClientOnly>
      <div v-if="auth.isSubscribed.value" class="active card">
        <AppIcon name="check" :size="22" />
        <div>
          <b>Ton abonnement est actif</b>
          <p class="muted">Accès à toutes les séries jusqu’au {{ formatDate(auth.user.value?.subscription.end_at, true) }}. Tu peux prolonger dès maintenant : les jours s’ajoutent à la suite.</p>
        </div>
      </div>
    </ClientOnly>

    <ul v-reveal="{ selector: 'li', stagger: 0.06 }" class="benefits">
      <li v-for="b in benefits" :key="b.text"><span class="b-icon"><AppIcon :name="b.icon" :size="18" /></span>{{ b.text }}</li>
    </ul>

    <div v-if="status === 'pending'" class="plans"><div v-for="i in 3" :key="i" class="skeleton plan-skel" /></div>
    <div v-else v-reveal="{ selector: '.plan', stagger: 0.1 }" class="plans">
      <article v-for="plan in plans" :key="plan.code" class="plan card" :class="{ best: plan.code === best }">
        <span v-if="plan.code === best && plans.length > 1" class="badge badge-gold best-badge">Meilleure offre</span>
        <span v-else-if="plan.code === longest && plans.length > 1" class="badge badge-new best-badge">Tranquille toute l’année</span>
        <h2>{{ plan.name }} <span v-if="plan.savings_percent" class="save">−{{ plan.savings_percent }} %</span></h2>
        <p class="price">{{ planPrice(plan) }} <span class="per">/ {{ planDuration(plan.duration_days) }}</span></p>
        <p v-if="plan.price_usd" class="local">
          soit <b>{{ formatPrice(plan.price, plan.currency) }}</b> <span class="faint">(XAF · XOF)</span>
          <template v-if="plan.local_prices?.CDF"> · <b>{{ formatPrice(plan.local_prices.CDF, 'CDF') }}</b> <span class="faint">(RDC)</span></template>
        </p>
        <p class="muted">{{ plan.duration_days }} jours d’accès · {{ compareLabel(plan) }}</p>
        <button type="button" class="btn btn-block" :class="plan.code === best ? 'btn-primary' : 'btn-ghost'" @click="choose(plan)">
          {{ auth.isSubscribed.value ? 'Prolonger' : 'S’abonner' }}
        </button>
      </article>
    </div>

    <p class="secure faint"><AppIcon name="lock" :size="16" /> Prix en dollars. Par carte (Visa, Mastercard, American Express), tu paies en dollars depuis n’importe quel pays ; par Mobile Money, le montant est débité dans la monnaie de ton pays (francs CFA, ou francs congolais en RDC). Paiement sur la page sécurisée de nos partenaires.</p>

    <PaymentDialog :open="open" :plan="selected" :series-slug="seriesSlug" @close="open = false" />
  </div>
</template>

<style scoped>
.narrow { max-width: 980px; }
.hero { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 12px 0 8px; }
.crown { width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; background: var(--gold-gradient); color: #1b1200; box-shadow: 0 6px 18px rgba(245, 180, 0, .25); }
.gold { background: var(--gold-gradient); -webkit-background-clip: text; background-clip: text; color: transparent; }
.active { display: flex; gap: 12px; padding: 16px; margin-top: 18px; border-color: rgba(63, 185, 80, .4); color: #3fb950; }
.active p { margin-top: 4px; font-size: .9rem; }
.active b { color: var(--text); }
.benefits { list-style: none; padding: 0; margin: 24px 0; display: grid; gap: 10px; grid-template-columns: 1fr; }
.benefits li { display: flex; align-items: center; gap: 12px; font-weight: 600; }
.b-icon { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: rgba(224, 38, 43, .12); color: var(--primary); flex-shrink: 0; }
.plans { display: grid; gap: 14px; grid-template-columns: 1fr; }
.plan { position: relative; padding: 22px; display: flex; flex-direction: column; gap: 8px; }
.plan.best { border: 2px solid var(--primary); }
.best-badge { position: absolute; top: -11px; right: 16px; }
.price { font-size: 2rem; font-weight: 850; letter-spacing: -.02em; }
.per { font-size: 1rem; font-weight: 650; color: var(--muted); letter-spacing: 0; }
.save { display: inline-block; margin-left: 6px; padding: 2px 8px; border-radius: 999px; font-size: .78rem; font-weight: 800; vertical-align: middle; color: #fff; background: #2e9d4f; }
.local { font-size: .95rem; margin-top: -4px; }
.plan .btn { margin-top: 10px; }
.plan-skel { height: 200px; border-radius: var(--radius-lg); }
.secure { display: flex; gap: 8px; align-items: center; justify-content: center; text-align: center; margin-top: 22px; font-size: .85rem; }
@media (min-width: 640px) {
  .benefits { grid-template-columns: 1fr 1fr; }
  .plans { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
}
</style>
