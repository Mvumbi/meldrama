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
const best = computed(() => [...plans.value].sort((a, b) => perDay(a) - perDay(b))[0]?.code)
const longest = computed(() => [...plans.value].sort((a, b) => b.duration_days - a.duration_days)[0]?.code)
/** Icône de l'offre selon sa durée. */
function planIcon(plan: Plan) {
  if (plan.duration_days >= 360) return 'crown'
  if (plan.duration_days >= 28) return 'sparkles'
  return 'play'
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
      <article v-for="plan in plans" :key="plan.code" class="plan" :class="{ best: plan.code === best }">
        <span v-if="plan.code === best && plans.length > 1" class="badge badge-gold ribbon">Meilleure offre</span>
        <span v-else-if="plan.code === longest && plans.length > 1" class="badge badge-new ribbon">Tranquille toute l’année</span>

        <header class="plan-head">
          <span class="plan-icon"><AppIcon :name="planIcon(plan)" :size="20" /></span>
          <h2>{{ plan.name }}</h2>
          <span v-if="plan.savings_percent" class="save">−{{ plan.savings_percent }} %</span>
        </header>

        <p class="price">
          <span class="amount">{{ planPrice(plan) }}</span>
          <span class="per">/ {{ planDuration(plan.duration_days) }}</span>
        </p>

        <ul v-if="plan.price_usd" class="locals" aria-label="Montant en Mobile Money">
          <li><b>{{ formatPrice(plan.price, plan.currency) }}</b><span>XAF · XOF</span></li>
          <li v-if="plan.local_prices?.CDF"><b>{{ formatPrice(plan.local_prices.CDF, 'CDF') }}</b><span>RDC</span></li>
        </ul>

        <button type="button" class="btn btn-block cta" :class="plan.code === best ? 'btn-primary' : 'btn-ghost'" @click="choose(plan)">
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
.plans { display: grid; gap: 16px; grid-template-columns: 1fr; margin-top: 8px; }
.plan {
  position: relative; display: flex; flex-direction: column; gap: 14px; padding: 22px 20px 20px;
  border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface);
  transition: transform .2s, border-color .2s, box-shadow .2s;
}
.plan:hover { border-color: rgba(224, 38, 43, .55); box-shadow: 0 10px 28px rgba(0, 0, 0, .18); }
.plan.best { border: 2px solid var(--primary); background: linear-gradient(180deg, rgba(224, 38, 43, .08), var(--surface) 55%); }
.ribbon { position: absolute; top: -11px; left: 50%; transform: translateX(-50%); white-space: nowrap; }
.plan-head { display: flex; align-items: center; gap: 10px; }
.plan-head h2 { font-size: 1.15rem; font-weight: 800; margin: 0; flex: 1; min-width: 0; }
.plan-icon { width: 38px; height: 38px; flex-shrink: 0; border-radius: 12px; display: grid; place-items: center; background: rgba(224, 38, 43, .12); color: var(--primary); }
.plan.best .plan-icon { background: var(--gold-gradient); color: #1b1200; }
.save { padding: 3px 9px; border-radius: 999px; font-size: .78rem; font-weight: 800; color: #fff; background: #2e9d4f; white-space: nowrap; }
.price { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px; margin: 0; }
.amount { font-size: 2.1rem; font-weight: 850; letter-spacing: -.02em; line-height: 1.05; }
.per { font-size: .95rem; font-weight: 650; color: var(--muted); }
.locals { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.locals li { display: inline-flex; align-items: baseline; gap: 6px; padding: 6px 10px; border-radius: 10px; background: var(--surface-2); font-size: .85rem; }
.locals span { color: var(--faint); font-size: .75rem; font-weight: 700; }
.cta { margin-top: auto; }
.plan-skel { height: 230px; border-radius: var(--radius-lg); }
.secure { display: flex; gap: 8px; align-items: center; justify-content: center; text-align: center; margin-top: 22px; font-size: .85rem; }
@media (min-width: 640px) {
  .benefits { grid-template-columns: 1fr 1fr; }
}
/* Tablette et PC : les offres côte à côte, même hauteur, bouton aligné en bas. */
@media (min-width: 760px) {
  .plans { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); grid-template-columns: none; gap: 18px; margin-top: 18px; }
  .plan { padding: 28px 22px 22px; }
  .plan.best { transform: translateY(-6px); }
  .plan:hover { transform: translateY(-3px); }
  .plan.best:hover { transform: translateY(-8px); }
}
@media (max-width: 380px) {
  .plan { padding: 20px 16px 16px; }
  .amount { font-size: 1.8rem; }
}
</style>
