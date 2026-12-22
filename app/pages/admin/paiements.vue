<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'payments.manage' })

interface Operator {
  id: number; code: string; name: string; prefixes: string; color: string; logo: string | null
  is_active: boolean; order: number; payable: boolean
}
interface Country {
  id: number; code: string; name: string; flag: string; dial_code: string; currency: string; phone_digits: number
  is_active: boolean; mobile_money_enabled: boolean; order: number; covered: boolean; operators: Operator[]
}

const api = useApi()
const toast = useToast()
const { confirmAction } = useConfirm()
const countries = ref<Country[]>([])
const provider = ref('')
const error = ref('')
const loading = ref(true)
const search = ref('')
const onlyCovered = ref(true)
const openId = ref<number | null>(null)

async function load() {
  error.value = ''
  loading.value = true
  try {
    const res = await api<{ provider: string; countries: Country[] }>('admin/countries')
    countries.value = res.countries
    provider.value = res.provider
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
onMounted(load)

const shown = computed(() => {
  const q = search.value.trim().toLowerCase()
  return countries.value.filter((c) => (!onlyCovered.value || c.covered)
    && (!q || c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q || c.dial_code.includes(q)))
})
/** Ouvert au paiement Mobile Money : pays actif, Mobile Money activé, couvert par le prestataire, au moins un opérateur payable. */
function live(c: Country) {
  return c.is_active && c.mobile_money_enabled && c.covered && c.operators.some((o) => o.is_active && o.payable)
}

const COUNTRY_FIELDS: Record<string, [string, string]> = {
  is_active: ['Afficher ce pays', 'Masquer ce pays'],
  mobile_money_enabled: ['Activer le Mobile Money', 'Désactiver le Mobile Money'],
}
async function patchCountry(c: Country, body: Record<string, unknown>) {
  const [field, value] = Object.entries(body)[0] ?? ['', null]
  const labels = COUNTRY_FIELDS[field]
  const title = labels ? `${value ? labels[0] : labels[1]} (${c.name}) ?` : `Modifier les réglages de ${c.name} ?`
  if (!(await confirmAction({
    title,
    message: labels && !value
      ? 'Les clients de ce pays ne pourront plus payer par Mobile Money tant que ce n’est pas réactivé.'
      : 'Le changement s’applique immédiatement aux paiements.',
    confirmLabel: 'Confirmer',
    danger: Boolean(labels && !value),
  }))) {
    countries.value = [...countries.value] // remet le champ modifié à sa valeur affichée
    return
  }
  try {
    Object.assign(c, await api<Country>(`admin/countries/${c.id}`, { method: 'PATCH', body }))
  } catch (e) {
    toast.show((e as Error).message, 'error')
  }
}

const drafts = reactive<Record<number, string>>({})
async function saveOperator(op: Operator, fields: Record<string, string>, logo?: Blob) {
  if ('is_active' in fields && !(await confirmAction(fields.is_active === 'true'
    ? { title: `Activer ${op.name} ?`, message: 'Les clients pourront payer avec cet opérateur.', confirmLabel: 'Activer' }
    : { title: `Désactiver ${op.name} ?`, message: 'Les clients ne pourront plus payer avec cet opérateur.', confirmLabel: 'Désactiver', danger: true }))) return false
  const body = new FormData()
  body.append('kind', 'operator')
  body.append('id', String(op.id))
  for (const [k, v] of Object.entries(fields)) body.append(k, v)
  if (logo) body.append('logo', logo, logo.type === 'image/webp' ? 'logo.webp' : 'logo.jpg')
  try {
    Object.assign(op, await postForm<Operator>('/api/admin/media-save', body))
    return true
  } catch (e) {
    toast.show((e as Error).message, 'error')
    return false
  }
}
async function savePrefixes(op: Operator) {
  const value = drafts[op.id]
  if (value === undefined || value === op.prefixes) return
  if (await saveOperator(op, { prefixes: value })) {
    delete drafts[op.id]
    toast.show(`Préfixes ${op.name} enregistrés.`)
  }
}
async function pickLogo(op: Operator, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const blob = await shrinkImage(file, 256, 256)
    if (await saveOperator(op, {}, blob)) toast.show(`Logo ${op.name} mis à jour.`)
  } catch {
    toast.show('Impossible de lire cette image.', 'error')
  }
}
</script>

<template>
  <div>
    <div class="adm-card intro">
      <AppIcon name="info" :size="20" />
      <p>
        Prestataire Mobile Money : <b>{{ provider === 'reeserva' ? 'Reeserva' : provider || '…' }}</b>.
        Un pays est proposé aux clients s'il est actif, que le Mobile Money y est activé, qu'il est couvert par le prestataire
        et qu'au moins un de ses opérateurs payables est actif. Les préfixes servent à refuser un numéro qui n'est pas celui de l'opérateur choisi
        (vide = tous les numéros acceptés).
      </p>
    </div>

    <div class="adm-toolbar adm-section">
      <label class="adm-search">
        <AppIcon name="search" :size="18" />
        <input v-model="search" type="search" class="adm-input" placeholder="Pays, code ou indicatif" aria-label="Rechercher un pays">
      </label>
      <label class="check"><input v-model="onlyCovered" type="checkbox"> Pays couverts par le prestataire</label>
    </div>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />
    <div v-else class="list">
      <article v-for="c in shown" :key="c.id" class="adm-card country" :class="{ open: openId === c.id }">
        <header>
          <button type="button" class="head-btn" :aria-expanded="openId === c.id" @click="openId = openId === c.id ? null : c.id">
            <span class="flag">{{ c.flag }}</span>
            <span class="who">
              <b>{{ c.name }}</b>
              <small class="adm-sub">{{ c.dial_code }} · {{ c.currency }} · {{ c.phone_digits }} chiffres · {{ c.operators.filter((o) => o.is_active && o.payable).length }} opérateur(s) payable(s)</small>
            </span>
            <span class="adm-tag" :class="live(c) ? 'good' : (c.covered ? 'wait' : '')">{{ live(c) ? 'Ouvert' : (c.covered ? 'Fermé' : 'Non couvert') }}</span>
            <AppIcon name="chevron-down" :size="18" class="chev" />
          </button>
        </header>
        <div v-if="openId === c.id" class="body">
          <div class="switches">
            <label><button type="button" role="switch" class="adm-switch" :aria-checked="c.is_active" @click="patchCountry(c, { is_active: !c.is_active })" /> Pays affiché</label>
            <label><button type="button" role="switch" class="adm-switch" :aria-checked="c.mobile_money_enabled" @click="patchCountry(c, { mobile_money_enabled: !c.mobile_money_enabled })" /> Mobile Money activé</label>
            <label class="digits">Chiffres du numéro
              <input v-numeric="{ max: 2 }" class="adm-input" type="text" :value="c.phone_digits" @change="patchCountry(c, { phone_digits: Number(($event.target as HTMLInputElement).value) })">
            </label>
          </div>
          <ul class="ops">
            <li v-for="op in c.operators" :key="op.id" :class="{ dim: !op.payable }">
              <label class="logo" :title="`Changer le logo ${op.name}`">
                <img v-if="op.logo" :src="op.logo" :alt="op.name">
                <span v-else :style="{ background: op.color }">{{ op.name.slice(0, 2).toUpperCase() }}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" @change="pickLogo(op, $event)">
              </label>
              <div class="op-main">
                <b>{{ op.name }}</b>
                <small class="adm-sub">{{ op.payable ? `code ${op.code}` : 'Non proposé par le prestataire' }}</small>
              </div>
              <input
                v-numeric="{ max: 60, list: true }" class="adm-input prefixes" :value="drafts[op.id] ?? op.prefixes" placeholder="Préfixes, ex. 06" aria-label="Préfixes"
                @input="drafts[op.id] = ($event.target as HTMLInputElement).value" @keydown.enter.prevent="savePrefixes(op)" @blur="savePrefixes(op)"
              >
              <button
                type="button" role="switch" class="adm-switch" :aria-checked="op.is_active" :disabled="!op.payable && !op.is_active"
                :aria-label="op.is_active ? `Désactiver ${op.name}` : `Activer ${op.name}`" @click="saveOperator(op, { is_active: op.is_active ? 'false' : 'true' })"
              />
            </li>
          </ul>
        </div>
      </article>
      <p v-if="!loading && !shown.length" class="adm-card adm-empty">Aucun pays ne correspond.</p>
    </div>
  </div>
</template>

<style scoped>
.intro { display: flex; gap: 12px; align-items: flex-start; color: var(--muted); font-size: .92rem; line-height: 1.5; }
.intro :deep(svg) { flex-shrink: 0; margin-top: 2px; color: var(--primary); }
.check { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; }
.list { display: flex; flex-direction: column; gap: 10px; }
.country { padding: 0; }
.head-btn { width: 100%; display: flex; align-items: center; gap: 12px; padding: 14px 16px; background: none; border: 0; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.flag { font-size: 1.7rem; }
.who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.chev { transition: transform .2s; color: var(--muted); }
.country.open .chev { transform: rotate(180deg); }
.body { border-top: 1px solid var(--border); padding: 14px 16px; display: flex; flex-direction: column; gap: 14px; }
.switches { display: flex; flex-wrap: wrap; gap: 18px; align-items: center; }
.switches label { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; font-size: .92rem; }
.digits .adm-input { width: 80px; }
.ops { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.ops li { display: flex; align-items: center; gap: 12px; padding: 8px; border-radius: 12px; background: var(--bg-soft); }
.ops li.dim { opacity: .6; }
.logo { position: relative; width: 44px; height: 44px; border-radius: 12px; overflow: hidden; cursor: pointer; flex-shrink: 0; background: #fff; }
.logo img { width: 100%; height: 100%; object-fit: contain; }
.logo span { width: 100%; height: 100%; display: grid; place-items: center; color: #fff; font-weight: 800; font-size: .85rem; }
.logo input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.op-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.prefixes { width: 160px; }
@media (max-width: 560px) {
  .ops li { flex-wrap: wrap; }
  .prefixes { order: 3; width: 100%; }
}
</style>
