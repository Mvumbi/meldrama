<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'pricing.manage' })

interface PricingPlan { code: string; name: string; duration_days: number; is_active: boolean; price_usd: number; price_local: number }
interface Pricing {
  usd_rate: number; rounding_step: number; rounding_choices: number[]; minimum_usd: number
  updated_at: string | null; plans: PricingPlan[]
}

const api = useApi()
const toast = useToast()

const data = ref<Pricing | null>(null)
const error = ref('')
const busy = ref('')
const rate = ref('')
const step = ref(50)
const drafts = reactive<Record<string, string>>({})

function fill(p: Pricing) {
  data.value = p
  rate.value = String(p.usd_rate)
  step.value = p.rounding_step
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

const rateChanged = computed(() => data.value && (parse(rate.value) !== data.value.usd_rate || step.value !== data.value.rounding_step))

async function saveRate() {
  busy.value = 'rate'
  try {
    fill(await api<Pricing>('admin/pricing', { method: 'PATCH', body: { usd_rate: parse(rate.value), rounding_step: step.value } }))
    toast.show('Taux enregistré. Les prix en F CFA sont recalculés.')
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = ''
  }
}

async function savePlan(plan: PricingPlan, body: Record<string, unknown>) {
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
</script>

<template>
  <div>
    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <template v-else-if="data">
      <section class="adm-card">
        <div class="adm-card-head">
          <h2>Taux de change</h2>
          <p v-if="data.updated_at">Modifié le {{ dateTime(data.updated_at) }}</p>
        </div>
        <p class="muted small intro">
          Les clients voient les prix en <b>dollars</b>. Le paiement est débité en <b>francs CFA</b>
          (même montant en XAF et en XOF) : prix en dollars × taux, arrondi. Les prix en francs ne changent
          que lorsque vous modifiez ce taux.
        </p>
        <form class="rate-row" @submit.prevent="saveRate">
          <label class="adm-field">
            <span class="lbl">1 $ =</span>
            <span class="with-unit">
              <input v-model="rate" class="adm-input" inputmode="decimal" required aria-label="Taux : francs CFA pour 1 dollar">
              <span class="unit">F CFA</span>
            </span>
          </label>
          <label class="adm-field">
            <span class="lbl">Arrondi</span>
            <select v-model.number="step" class="adm-input">
              <option v-for="c in data.rounding_choices" :key="c" :value="c">{{ c }} F</option>
            </select>
          </label>
          <button type="submit" class="btn btn-primary btn-sm" :disabled="!rateChanged || busy === 'rate'">Enregistrer le taux</button>
        </form>
        <p class="muted small">Repère : début décembre 2026, 1 $ valait environ 607 F CFA sur les marchés.</p>
      </section>

      <section class="adm-card adm-section">
        <div class="adm-card-head">
          <h2>Offres</h2>
          <p>Minimum : {{ usd(data.minimum_usd) }} $ (200 F CFA)</p>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead>
              <tr><th>Offre</th><th>Durée</th><th>Prix affiché</th><th class="num">Débité (XAF · XOF)</th><th>En vente</th></tr>
            </thead>
            <tbody>
              <tr v-for="plan in data.plans" :key="plan.code">
                <td><b>{{ plan.name }}</b></td>
                <td>{{ plan.duration_days }} jours</td>
                <td>
                  <span class="with-unit">
                    <input
                      v-model="drafts[plan.code]" class="adm-input price-input" inputmode="decimal"
                      :aria-label="`Prix en dollars de l'offre ${plan.name}`" :disabled="busy === plan.code"
                      @change="savePrice(plan)" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
                    >
                    <span class="unit">$</span>
                  </span>
                </td>
                <td class="num">
                  <b>{{ num(preview(drafts[plan.code] ?? plan.price_usd) ?? plan.price_local) }} F</b>
                  <small v-if="rateChanged" class="adm-sub">actuellement {{ num(plan.price_local) }} F</small>
                </td>
                <td>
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

    <div v-else class="adm-card"><span class="spinner" /></div>
  </div>
</template>

<style scoped>
.small { font-size: .85rem; }
.intro { margin-bottom: 14px; max-width: 70ch; line-height: 1.5; }
.rate-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; margin-bottom: 10px; }
.lbl { font-size: .82rem; font-weight: 650; color: var(--muted); }
.with-unit { position: relative; display: inline-flex; align-items: center; }
.with-unit .adm-input { padding-right: 52px; width: 150px; }
.with-unit .unit { position: absolute; right: 12px; color: var(--muted); font-size: .85rem; pointer-events: none; }
.price-input { width: 120px !important; padding-right: 30px !important; }
.hint { margin-top: 12px; }
</style>
