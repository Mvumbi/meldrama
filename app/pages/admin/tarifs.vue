<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'pricing.manage' })

interface PricingPlan { code: string; name: string; duration_days: number; is_active: boolean; price_usd: number; price_local: number; price_cdf: number }
interface Pricing {
  usd_rate: number; rounding_step: number; rounding_choices: number[]; minimum_usd: number
  cdf_rate: number; cdf_rounding_step: number; cdf_rounding_choices: number[]
  updated_at: string | null; plans: PricingPlan[]
}

const api = useApi()
const toast = useToast()
const { confirmAction } = useConfirm()

const data = ref<Pricing | null>(null)
const error = ref('')
const busy = ref('')
const rate = ref('')
const step = ref(50)
const cdfRate = ref('')
const cdfStep = ref(100)
const drafts = reactive<Record<string, string>>({})

function fill(p: Pricing) {
  data.value = p
  rate.value = String(p.usd_rate)
  step.value = p.rounding_step
  cdfRate.value = String(p.cdf_rate)
  cdfStep.value = p.cdf_rounding_step
  for (const plan of p.plans) drafts[plan.code] = plan.price_usd.toFixed(2)
}

async function load() {
  error.value = ''
  try {
    fill(await api<Pricing>('admin/pricing'))
  } catch (e) {
    error.value = (e as Error).message
  }
}
onMounted(load)

const parse = (v: string) => Number(String(v).replace(',', '.'))

/** Aperçu du calcul fait par le serveur : prix $ × taux, arrondi au pas choisi, 200 F minimum. */
function preview(usd: string | number, r = parse(rate.value), s = step.value) {
  const value = typeof usd === 'number' ? usd : parse(usd)
  if (!Number.isFinite(value) || !Number.isFinite(r) || r <= 0) return null
  return Math.max(200, Math.round((value * r) / s) * s)
}

const rateChanged = computed(() => data.value && (
  parse(rate.value) !== data.value.usd_rate || step.value !== data.value.rounding_step
  || parse(cdfRate.value) !== data.value.cdf_rate || cdfStep.value !== data.value.cdf_rounding_step
))

/** Aperçu en francs congolais (RD Congo), 500 FC minimum. */
function previewCdf(usd: string | number) {
  const value = typeof usd === 'number' ? usd : parse(usd)
  const r = parse(cdfRate.value)
  if (!Number.isFinite(value) || !Number.isFinite(r) || r <= 0) return null
  return Math.max(500, Math.round((value * r) / cdfStep.value) * cdfStep.value)
}

async function saveRate() {
  if (!(await confirmAction({
    title: 'Enregistrer les nouveaux taux ?',
    message: 'Tous les prix en monnaie locale (F CFA, francs congolais) seront recalculés immédiatement.',
    details: [`1 $ = ${rate.value} F CFA`, `1 $ = ${cdfRate.value} FC`],
    confirmLabel: 'Enregistrer les taux',
  }))) return
  busy.value = 'rate'
  try {
    fill(await api<Pricing>('admin/pricing', { method: 'PATCH', body: { usd_rate: parse(rate.value), rounding_step: step.value, cdf_rate: parse(cdfRate.value), cdf_rounding_step: cdfStep.value } }))
    toast.show('Taux enregistrés. Les prix sont recalculés.')
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = ''
  }
}

async function savePlan(plan: PricingPlan, body: Record<string, unknown>) {
  const ok = await confirmAction('is_active' in body
    ? (body.is_active
        ? { title: `Remettre « ${plan.name} » en vente ?`, message: 'Les clients pourront de nouveau acheter cette offre.', confirmLabel: 'Remettre en vente' }
        : { title: `Retirer « ${plan.name} » de la vente ?`, message: 'Plus personne ne pourra acheter cette offre (les abonnements en cours continuent).', confirmLabel: 'Retirer de la vente', danger: true })
    : { title: `Changer le prix de « ${plan.name} » ?`, message: `Nouveau prix : ${body.price_usd} $ (au lieu de ${plan.price_usd.toFixed(2)} $). Il s’applique aux prochains paiements.`, confirmLabel: 'Changer le prix' })
  if (!ok) {
    drafts[plan.code] = plan.price_usd.toFixed(2)
    return
  }
  busy.value = plan.code
  try {
    fill(await api<Pricing>(`admin/pricing/plans/${plan.code}`, { method: 'PATCH', body }))
    toast.show(`${plan.name} : mis à jour.`)
  } catch (e) {
    toast.show((e as Error).message, 'error')
    drafts[plan.code] = plan.price_usd.toFixed(2)
  } finally {
    busy.value = ''
  }
}

function savePrice(plan: PricingPlan) {
  const value = parse(drafts[plan.code] ?? '')
  if (!Number.isFinite(value) || value.toFixed(2) === plan.price_usd.toFixed(2)) return
  savePlan(plan, { price_usd: value.toFixed(2) })
}

const usd = (n: number) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
// Export PDF de la grille tarifaire (permission « export »).
const canExport = computed(() => useAdmin().can('reports.export'))
</script>

<template>
  <div>
    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <template v-else-if="data">
      <div v-if="canExport" class="export-bar">
        <a href="/api/admin/export/pdf?report=pricing" class="btn btn-ghost btn-sm" download>
          <AppIcon name="download" :size="15" /> Exporter la grille en PDF
        </a>
      </div>
      <section class="adm-card">
        <div class="adm-card-head">
          <h2>Taux de change</h2>
          <p v-if="data.updated_at">Modifié le {{ dateTime(data.updated_at) }}</p>
        </div>
        <p class="muted small intro">
          Les clients voient les prix en <b>dollars</b>. Le paiement Mobile Money est débité dans la monnaie
          du pays : <b>francs CFA</b> (même montant en XAF et en XOF) ou <b>francs congolais</b> en RD Congo.
          Prix en dollars × taux, arrondi. Les montants ne changent que lorsque vous modifiez un taux.
        </p>
        <form class="rate-row" @submit.prevent="saveRate">
          <label class="adm-field">
            <span class="lbl">1 $ =</span>
            <span class="with-unit">
              <input v-model="rate" v-numeric="{ max: 6, decimal: true }" class="adm-input" required aria-label="Taux : francs CFA pour 1 dollar">
              <span class="unit">F CFA</span>
            </span>
          </label>
          <label class="adm-field">
            <span class="lbl">Arrondi</span>
            <select v-model.number="step" class="adm-input">
              <option v-for="c in data.rounding_choices" :key="c" :value="c">{{ c }} F</option>
            </select>
          </label>
          <label class="adm-field">
            <span class="lbl">RD Congo : 1 $ =</span>
            <span class="with-unit">
              <input v-model="cdfRate" v-numeric="{ max: 6, decimal: true }" class="adm-input" required aria-label="Taux : francs congolais pour 1 dollar">
              <span class="unit">FC</span>
            </span>
          </label>
          <label class="adm-field">
            <span class="lbl">Arrondi FC</span>
            <select v-model.number="cdfStep" class="adm-input">
              <option v-for="c in data.cdf_rounding_choices" :key="c" :value="c">{{ c }} FC</option>
            </select>
          </label>
          <button type="submit" class="btn btn-primary btn-sm" :disabled="!rateChanged || busy === 'rate'">Enregistrer les taux</button>
        </form>
        <p class="muted small">Repères début décembre 2026 : 1 $ ≈ 607 F CFA ; 1 $ ≈ 2 260 FC (interbancaire) à 2 330 FC (marché parallèle).</p>
      </section>

      <section class="adm-card adm-section">
        <div class="adm-card-head">
          <h2>Offres</h2>
          <p>Minimum : {{ usd(data.minimum_usd) }} $ (200 F CFA)</p>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table cards">
            <thead>
              <tr><th>Offre</th><th>Durée</th><th>Prix affiché</th><th class="num">Débité XAF · XOF</th><th class="num">Débité RDC</th><th>En vente</th></tr>
            </thead>
            <tbody>
              <tr v-for="plan in data.plans" :key="plan.code">
                <td class="cell-main"><b>{{ plan.name }}</b></td>
                <td data-label="Durée">{{ plan.duration_days }} jours</td>
                <td data-label="Prix affiché">
                  <span class="with-unit">
                    <input
                      v-model="drafts[plan.code]" v-numeric="{ max: 5, decimal: true }" class="adm-input price-input"
                      :aria-label="`Prix en dollars de l'offre ${plan.name}`" :disabled="busy === plan.code"
                      @change="savePrice(plan)" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
                    >
                    <span class="unit">$</span>
                  </span>
                </td>
                <td data-label="Débité XAF · XOF" class="num">
                  <b>{{ num(preview(drafts[plan.code] ?? plan.price_usd) ?? plan.price_local) }} F</b>
                  <small v-if="rateChanged" class="adm-sub">actuellement {{ num(plan.price_local) }} F</small>
                </td>
                <td data-label="Débité RDC" class="num">
                  <b>{{ num(previewCdf(drafts[plan.code] ?? plan.price_usd) ?? plan.price_cdf) }} FC</b>
                  <small v-if="rateChanged" class="adm-sub">actuellement {{ num(plan.price_cdf) }} FC</small>
                </td>
                <td data-label="En vente">
                  <button
                    type="button" role="switch" class="adm-switch" :aria-checked="plan.is_active"
                    :aria-label="plan.is_active ? `Retirer l'offre ${plan.name} de la vente` : `Remettre l'offre ${plan.name} en vente`"
                    :disabled="busy === plan.code" @click="savePlan(plan, { is_active: !plan.is_active })"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="hint muted small">
          Un nouveau prix s'applique aux paiements lancés après l'enregistrement. Chaque transaction garde
          le prix en dollars et le taux utilisés.
        </p>
      </section>
    </template>

    <div v-else class="adm-card center-load"><BrandLoader :size="64" /></div>
  </div>
</template>

<style scoped>
.export-bar { display: flex; justify-content: flex-end; margin-bottom: 12px; }
.small { font-size: .85rem; }
.intro { margin-bottom: 14px; max-width: 70ch; line-height: 1.5; }
.rate-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; margin-bottom: 10px; }
.lbl { font-size: .82rem; font-weight: 650; color: var(--muted); }
.with-unit { position: relative; display: inline-flex; align-items: center; }
.with-unit .adm-input { padding-right: 52px; width: 150px; }
.with-unit .unit { position: absolute; right: 12px; color: var(--muted); font-size: .85rem; pointer-events: none; }
.price-input { width: 120px !important; padding-right: 30px !important; }
.hint { margin-top: 12px; }
@media (max-width: 760px) {
  .rate-row { gap: 10px; }
  .rate-row .adm-field { flex: 1 1 calc(50% - 10px); min-width: 0; }
  .rate-row .with-unit, .rate-row .with-unit .adm-input, .rate-row select { width: 100%; }
  .rate-row .btn { flex: 1 1 100%; justify-content: center; }
  .price-input { width: 100% !important; }
  td .with-unit { width: 100%; }
}
.center-load { display: grid; place-items: center; min-height: 200px; }
</style>
