<script setup lang="ts">
import { siMastercard, siVisa } from 'simple-icons'
import type { HomeData, Plan, SeriesSummary } from '~/utils/types'

const api = useApi()
const auth = useAuth()
const route = useRoute()
const seriesSlug = computed(() => (typeof route.query.serie === 'string' && /^[-a-z0-9_]{1,170}$/i.test(route.query.serie) ? route.query.serie : undefined))

const { data: plans, status } = await useAsyncData('plans', () => api<Plan[] | { results: Plan[] }>('subscriptions/plans'), {
  transform: (d) => (Array.isArray(d) ? d : d.results),
  default: () => [] as Plan[],
})

// Affiches du catalogue derrière l'en-tête (chargées après l'affichage, sans effet sur les offres).
const { data: posters } = useAsyncData('premium-posters', async () => {
  const home = await api<HomeData>('catalog/home')
  const seen = new Set<number>()
  const list: string[] = []
  for (const section of home.sections) {
    for (const s of section.series as SeriesSummary[]) {
      if (s.cover_vertical && !seen.has(s.id)) { seen.add(s.id); list.push(s.cover_vertical) }
    }
  }
  return list.slice(0, 6)
}, { server: false, lazy: true, default: () => [] as string[] })

const selected = ref<Plan | null>(null)
const open = ref(false)

function perDay(plan: Plan) {
  return (plan.price_usd ?? plan.price) / Math.max(1, plan.duration_days)
}
const best = computed(() => [...plans.value].sort((a, b) => perDay(a) - perDay(b))[0]?.code)
const longest = computed(() => [...plans.value].sort((a, b) => b.duration_days - a.duration_days)[0]?.code)

function planIcon(plan: Plan) {
  if (plan.duration_days >= 360) return 'crown'
  if (plan.duration_days >= 28) return 'sparkles'
  return 'play'
}
function planTagline(plan: Plan) {
  if (plan.duration_days >= 360) return 'Une année entière sans y penser'
  if (plan.duration_days >= 28) return 'Le choix de la majorité'
  return 'Pour découvrir sans engagement'
}

const included = [
  'Tous les épisodes de toutes les séries',
  'Les nouveautés dès leur sortie',
  'Sur le site et l’application',
  'Aucun renouvellement automatique',
]

const benefits = [
  { icon: 'play', title: 'Tout le catalogue', text: 'Chaque épisode de chaque série, débloqué immédiatement.' },
  { icon: 'sparkles', title: 'Nouveautés chaque semaine', text: 'Les nouveaux épisodes arrivent dans ton accès sans supplément.' },
  { icon: 'monitor', title: 'Partout', text: 'Commence sur ton téléphone, termine sur ton ordinateur.' },
  { icon: 'shield', title: 'Sans engagement', text: 'Pas de prélèvement automatique : tu rachètes quand tu veux.' },
]

const faq = [
  { q: 'L’abonnement se renouvelle-t-il tout seul ?', a: 'Non. Tu paies une fois pour la durée choisie. À la fin, l’accès s’arrête simplement : rien n’est prélevé sans ton accord.' },
  { q: 'Comment payer ?', a: 'Par Mobile Money (Airtel, MTN, Orange, M-Pesa… dans la monnaie de ton pays) ou par carte bancaire Visa et Mastercard, sur la page sécurisée de nos partenaires.' },
  { q: 'Que se passe-t-il si je prolonge avant la fin ?', a: 'Les nouveaux jours s’ajoutent à la suite de ton accès en cours : tu ne perds aucun jour.' },
  { q: 'Quand mon accès est-il ouvert ?', a: 'Dès que le paiement est confirmé par le partenaire, en général en quelques secondes après la validation sur ton téléphone.' },
]
const openFaq = ref<number | null>(0)

function choose(plan: Plan) {
  if (!auth.isLoggedIn.value) {
    return navigateTo(`/connexion?redirect=${encodeURIComponent(route.fullPath)}`)
  }
  selected.value = plan
  open.value = true
}

useSeoMeta({ title: 'Premium', description: 'Débloque toutes les séries MelDrama avec un abonnement à la semaine, au mois ou à l’année, sans engagement ni renouvellement automatique.' })
</script>

<template>
  <div class="page container premium">
    <!-- En-tête -->
    <section class="hero">
      <div class="hero-posters" aria-hidden="true">
        <img v-for="(src, i) in posters" :key="src" :src="src" alt="" loading="lazy" decoding="async" :style="{ '--i': i }">
      </div>
      <div class="hero-shade" aria-hidden="true" />
      <div v-reveal="{ selector: '.r', stagger: 0.08 }" class="hero-text">
        <span class="r pill"><AppIcon name="crown" :size="14" /> MelDrama Premium</span>
        <h1 class="r">Toutes les séries.<br><span class="grad">Sans limite.</span></h1>
        <p class="r lead">Débloque chaque épisode, regarde où tu veux, et arrête quand tu veux. Aucun prélèvement automatique.</p>
        <ClientOnly>
          <p v-if="auth.isSubscribed.value" class="r active-line">
            <AppIcon name="check" :size="16" /> Ton accès Premium est actif jusqu’au <b>{{ formatDate(auth.user.value?.subscription.end_at, true) }}</b>. Prolonge quand tu veux : les jours s’ajoutent à la suite.
          </p>
        </ClientOnly>
      </div>
    </section>

    <!-- Offres -->
    <section class="plans-wrap" aria-labelledby="offres">
      <h2 id="offres" class="sr-only">Choisis ton offre</h2>
      <div v-if="status === 'pending'" class="plans"><div v-for="i in 3" :key="i" class="skeleton plan-skel" /></div>
      <div v-else v-reveal="{ selector: '.plan', stagger: 0.1 }" class="plans">
        <article v-for="plan in plans" :key="plan.code" class="plan" :class="{ best: plan.code === best && plans.length > 1, year: plan.code === longest && plan.code !== best && plans.length > 1 }">
          <span v-if="plan.code === best && plans.length > 1" class="ribbon gold">★ Meilleure offre</span>
          <span v-else-if="plan.code === longest && plans.length > 1" class="ribbon red">Tranquille toute l’année</span>

          <header class="plan-head">
            <span class="plan-icon"><AppIcon :name="planIcon(plan)" :size="20" /></span>
            <div class="plan-title">
              <h3>{{ plan.name }}</h3>
              <p>{{ planTagline(plan) }}</p>
            </div>
            <span v-if="plan.savings_percent" class="save">−{{ plan.savings_percent }} %</span>
          </header>

          <div class="price-block">
            <p class="price"><span class="amount">{{ planPrice(plan) }}</span><span class="per">/ {{ planDuration(plan.duration_days) }}</span></p>
            <p v-if="plan.price_usd" class="locals">
              <span>{{ formatPrice(plan.price, plan.currency) }}</span>
              <template v-if="plan.local_prices?.CDF"><i aria-hidden="true">·</i><span>{{ formatPrice(plan.local_prices.CDF, 'CDF') }} <small>RDC</small></span></template>
              <small class="mm">en Mobile Money</small>
            </p>
          </div>

          <button type="button" class="btn btn-block cta" :class="plan.code === best ? 'btn-primary' : 'btn-outline'" @click="choose(plan)">
            {{ auth.isSubscribed.value ? 'Prolonger' : 'Choisir cette offre' }}
          </button>

          <ul class="included">
            <li v-for="item in included" :key="item"><AppIcon name="check" :size="15" /> {{ item }}</li>
          </ul>
        </article>
      </div>

      <div class="pay-row">
        <span class="pay-label"><AppIcon name="lock" :size="15" /> Paiement sécurisé</span>
        <span class="pay-chip"><AppIcon name="phone" :size="15" /> Mobile Money</span>
        <span class="pay-chip"><svg viewBox="0 0 24 24" aria-hidden="true" :style="{ color: `#${siVisa.hex}` }"><path :d="siVisa.path" /></svg> Visa</span>
        <span class="pay-chip"><svg viewBox="0 0 24 24" aria-hidden="true" :style="{ color: `#${siMastercard.hex}` }"><path :d="siMastercard.path" /></svg> Mastercard</span>
      </div>
    </section>

    <!-- Avantages -->
    <section v-reveal="{ selector: '.benefit', stagger: 0.07 }" class="benefits" aria-label="Avantages Premium">
      <div v-for="b in benefits" :key="b.title" class="benefit">
        <span class="b-icon"><AppIcon :name="b.icon" :size="20" /></span>
        <b>{{ b.title }}</b>
        <p>{{ b.text }}</p>
      </div>
    </section>

    <!-- Questions -->
    <section class="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">Questions fréquentes</h2>
      <div class="faq-list">
        <div v-for="(item, i) in faq" :key="item.q" class="faq-item" :class="{ open: openFaq === i }">
          <button type="button" class="faq-q" :aria-expanded="openFaq === i" @click="openFaq = openFaq === i ? null : i">
            {{ item.q }} <AppIcon name="plus" :size="18" class="faq-icon" />
          </button>
          <p v-show="openFaq === i" class="faq-a">{{ item.a }}</p>
        </div>
      </div>
      <p class="fine">Prix en dollars. Par carte, tu paies en dollars depuis n’importe quel pays (ta banque peut ajouter des frais de change) ; par Mobile Money, le montant est débité dans la monnaie de ton pays. <NuxtLink to="/conditions">Conditions d’utilisation</NuxtLink></p>
    </section>

    <PaymentDialog :open="open" :plan="selected" :series-slug="seriesSlug" @close="open = false" />
  </div>
</template>

<style scoped>
.premium { max-width: 1120px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

/* En-tête cinéma */
.hero {
  position: relative; overflow: hidden; border-radius: 28px; color: #fff; isolation: isolate;
  padding: clamp(34px, 6vw, 64px) clamp(22px, 5vw, 56px) clamp(70px, 9vw, 96px);
  background:
    radial-gradient(60% 80% at 10% 0%, rgba(224, 38, 43, .55), transparent 70%),
    radial-gradient(50% 70% at 100% 20%, rgba(255, 138, 0, .35), transparent 70%),
    #0b0b10;
}
.hero-posters {
  position: absolute; inset: -10% -5% -10% 40%; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;
  transform: rotate(8deg); z-index: -2; opacity: .55;
}
.hero-posters img {
  width: 100%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 14px;
  animation: rise .9s var(--ease) both; animation-delay: calc(var(--i) * 80ms);
}
.hero-posters img:nth-child(3n + 2) { transform: translateY(40px); }
.hero-shade { position: absolute; inset: 0; z-index: -1; background: linear-gradient(90deg, #0b0b10 30%, rgba(11, 11, 16, .75) 60%, rgba(11, 11, 16, .35)); }
.hero-text { max-width: 560px; display: flex; flex-direction: column; gap: 14px; }
.pill { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; background: var(--gold-gradient); color: #1b1200; font-size: .78rem; font-weight: 800; letter-spacing: .03em; }
.hero h1 { font-size: clamp(2rem, 5vw, 3.4rem); line-height: 1.04; letter-spacing: -.03em; margin: 0; font-weight: 900; }
.grad { background: var(--gold-gradient); -webkit-background-clip: text; background-clip: text; color: transparent; }
.lead { color: rgba(255, 255, 255, .78); font-size: clamp(1rem, 1.3vw, 1.1rem); line-height: 1.55; margin: 0; }
.active-line { display: flex; gap: 8px; align-items: flex-start; padding: 12px 14px; border-radius: 14px; background: rgba(63, 185, 80, .14); border: 1px solid rgba(63, 185, 80, .35); color: #b7f5c2; font-size: .92rem; margin: 4px 0 0; }
.active-line b { color: #fff; }

/* Offres : remontent sur l'en-tête */
.plans-wrap { position: relative; margin-top: clamp(-56px, -6vw, -40px); padding: 0 clamp(0px, 2vw, 18px); }
.plans { display: grid; gap: 16px; grid-template-columns: 1fr; }
.plan {
  position: relative; display: flex; flex-direction: column; gap: 18px; padding: 26px 22px 22px;
  border-radius: 24px; background: var(--surface); border: 1px solid var(--border); box-shadow: var(--shadow);
  transition: transform .25s var(--ease), box-shadow .25s var(--ease), border-color .25s;
}
.plan.best {
  border: 2px solid transparent;
  background: linear-gradient(var(--surface), var(--surface)) padding-box, var(--brand-gradient) border-box;
  box-shadow: 0 24px 60px rgba(224, 38, 43, .22);
}
.plan.year { border-color: rgba(224, 38, 43, .35); }
.ribbon { position: absolute; top: -13px; left: 22px; padding: 5px 12px; border-radius: 999px; font-size: .74rem; font-weight: 800; letter-spacing: .03em; white-space: nowrap; }
.ribbon.gold { background: var(--gold-gradient); color: #1b1200; box-shadow: 0 6px 16px rgba(245, 180, 0, .35); }
.ribbon.red { background: var(--primary); color: #fff; }

.plan-head { display: flex; align-items: center; gap: 12px; }
.plan-icon { width: 44px; height: 44px; flex-shrink: 0; border-radius: 14px; display: grid; place-items: center; background: rgba(224, 38, 43, .12); color: var(--primary); }
.plan.best .plan-icon { background: var(--brand-gradient); color: #fff; }
.plan-title { flex: 1; min-width: 0; }
.plan-title h3 { margin: 0; font-size: 1.15rem; font-weight: 800; }
.plan-title p { margin: 2px 0 0; font-size: .84rem; color: var(--muted); }
.save { padding: 4px 10px; border-radius: 999px; font-size: .78rem; font-weight: 800; color: #fff; background: #2e9d4f; white-space: nowrap; }

.price-block { padding: 16px; border-radius: 18px; background: var(--surface-2); }
.price { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px; margin: 0; }
.amount { font-size: clamp(2.1rem, 3.2vw, 2.6rem); font-weight: 900; letter-spacing: -.03em; line-height: 1; }
.per { font-size: .98rem; font-weight: 650; color: var(--muted); }
.locals { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; margin: 10px 0 0; font-size: .9rem; font-weight: 700; }
.locals i { color: var(--faint); font-style: normal; }
.locals small { color: var(--faint); font-weight: 700; font-size: .72rem; }
.locals .mm { width: 100%; font-weight: 600; }

.cta { min-height: 50px; font-size: 1rem; }
.btn-outline { background: transparent; border: 1.5px solid var(--border); color: var(--text); }
.btn-outline:hover { border-color: var(--primary); color: var(--primary); }
.included { list-style: none; margin: 0; padding: 0; display: grid; gap: 9px; font-size: .9rem; color: var(--muted); }
.included li { display: flex; align-items: center; gap: 9px; }
.included :deep(svg) { color: #3fb950; flex-shrink: 0; }
.plan-skel { height: 380px; border-radius: 24px; }

.pay-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px 12px; margin-top: 22px; }
.pay-label { display: inline-flex; align-items: center; gap: 6px; font-size: .85rem; font-weight: 700; color: var(--muted); }
.pay-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); font-size: .84rem; font-weight: 650; }
.pay-chip svg { width: 18px; height: 18px; fill: currentColor; }

/* Avantages */
.benefits { display: grid; gap: 14px; grid-template-columns: 1fr 1fr; margin-top: 48px; }
.benefit { padding: 20px; border-radius: 20px; background: var(--surface); border: 1px solid var(--border); display: flex; flex-direction: column; gap: 8px; }
.benefit b { font-size: 1rem; }
.benefit p { margin: 0; font-size: .88rem; color: var(--muted); line-height: 1.5; }
.b-icon { width: 42px; height: 42px; border-radius: 13px; display: grid; place-items: center; background: rgba(224, 38, 43, .12); color: var(--primary); }

/* FAQ */
.faq { margin-top: 48px; max-width: 760px; margin-inline: auto; }
.faq h2 { text-align: center; font-size: clamp(1.4rem, 2.4vw, 1.8rem); margin: 0 0 18px; }
.faq-list { display: grid; gap: 10px; }
.faq-item { border-radius: 16px; border: 1px solid var(--border); background: var(--surface); overflow: hidden; }
.faq-q { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 18px; background: none; border: 0; color: var(--text); font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.faq-icon { flex-shrink: 0; transition: transform .2s; color: var(--muted); }
.faq-item.open .faq-icon { transform: rotate(45deg); color: var(--primary); }
.faq-a { margin: 0; padding: 0 18px 16px; color: var(--muted); line-height: 1.6; font-size: .94rem; }
.fine { margin-top: 20px; text-align: center; font-size: .8rem; color: var(--faint); line-height: 1.6; }
.fine a { color: var(--muted); text-decoration: underline; }

@keyframes rise { from { opacity: 0; transform: translateY(30px); } to { opacity: 1; } }

@media (max-width: 640px) {
  .hero { border-radius: 22px; }
  .hero-posters { inset: -5% -30% -5% 35%; opacity: .35; }
  .hero-shade { background: linear-gradient(180deg, rgba(11, 11, 16, .55), #0b0b10 85%); }
  .benefits { grid-template-columns: 1fr; }
  .plan { padding: 24px 18px 18px; }
}
/* Tablette et PC : les trois offres côte à côte, même hauteur, boutons alignés. */
@media (min-width: 860px) {
  .plans { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); grid-template-columns: none; align-items: stretch; gap: 20px; }
  .plan.best { transform: translateY(-14px); }
  .plan:hover { transform: translateY(-4px); }
  .plan.best:hover { transform: translateY(-18px); }
  .benefits { grid-template-columns: repeat(4, 1fr); }
}
@media (prefers-reduced-motion: reduce) {
  .hero-posters img { animation: none; }
  .plan, .plan:hover { transition: none; }
}
</style>
