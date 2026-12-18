<script setup lang="ts">
import type { Paged } from '~/utils/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'payments.manage' })

interface Hook {
  id: number; event_type: string; environment: string; reference: string; status: string; status_label: string
  signature_valid: boolean; transaction: string | null; error: string; received_at: string; processed_at: string | null
  payload: unknown
}
interface Call {
  id: number; method: string; endpoint: string; status_code: number | null; success: boolean; duration_ms: number
  error: string; created_at: string; transaction: string | null; request: unknown; response: unknown
}

const api = useApi()
const tab = ref<'webhooks' | 'calls'>('webhooks')
const PAGE_SIZE = 30
const page = ref(1)
const search = ref('')
const status = ref('')
const failedOnly = ref(false)
const hooks = ref<Paged<Hook> | null>(null)
const calls = ref<Paged<Call> | null>(null)
const error = ref('')
const loading = ref(true)
const detail = ref<{ title: string; data: unknown } | null>(null)

async function load() {
  loading.value = true
  error.value = ''
  try {
    if (tab.value === 'webhooks') {
      hooks.value = await api<Paged<Hook>>('admin/logs/webhooks', { query: { page: page.value, page_size: PAGE_SIZE, search: search.value.trim(), status: status.value } })
    } else {
      calls.value = await api<Paged<Call>>('admin/logs/provider-calls', { query: { page: page.value, page_size: PAGE_SIZE, search: search.value.trim(), failed: failedOnly.value ? '1' : '' } })
    }
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => { clearTimeout(timer); timer = setTimeout(() => { page.value = 1; load() }, 350) })
watch([tab, status, failedOnly], () => { page.value = 1; load() })
watch(page, load)
onMounted(load)

const HOOK_TONE: Record<string, string> = { processed: 'good', received: 'info', ignored: '', rejected: 'bad', error: 'bad' }
const json = (v: unknown) => JSON.stringify(v, null, 2)
</script>

<template>
  <div>
    <div class="tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="tab === 'webhooks'" :class="{ on: tab === 'webhooks' }" @click="tab = 'webhooks'">Notifications reçues</button>
      <button type="button" role="tab" :aria-selected="tab === 'calls'" :class="{ on: tab === 'calls' }" @click="tab = 'calls'">Appels aux prestataires</button>
    </div>
    <p class="muted hint">
      Trace technique des paiements (Reeserva, MaishaPay) : utile quand un client dit avoir payé. Aucune clé n'est enregistrée et les numéros sont masqués.
    </p>

    <div class="adm-toolbar">
      <label class="adm-search">
        <AppIcon name="search" :size="18" />
        <input v-model="search" type="search" class="adm-input" :placeholder="tab === 'webhooks' ? 'Référence ou événement' : 'Adresse ou erreur'" aria-label="Rechercher">
      </label>
      <select v-if="tab === 'webhooks'" v-model="status" class="adm-input adm-select" aria-label="Statut">
        <option value="">Tous les statuts</option>
        <option value="processed">Traitées</option>
        <option value="ignored">Ignorées</option>
        <option value="rejected">Refusées (signature)</option>
        <option value="error">Erreurs</option>
      </select>
      <label v-else class="check"><input v-model="failedOnly" type="checkbox"> Échecs seulement</label>
    </div>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <div v-else-if="tab === 'webhooks' && hooks" class="adm-card">
      <div v-if="hooks.results.length" class="adm-table-wrap">
        <table class="adm-table cards">
          <thead><tr><th>Reçue le</th><th>Événement</th><th>Référence</th><th>Statut</th><th /></tr></thead>
          <tbody>
            <tr v-for="h in hooks.results" :key="h.id">
              <td data-label="Reçue le" class="nowrap">{{ dateTime(h.received_at) }}</td>
              <td data-label="Événement" class="cell-main"><b>{{ h.event_type || '—' }}</b><small class="adm-sub">{{ h.environment || '' }}</small></td>
              <td data-label="Référence"><code>{{ h.reference || '—' }}</code><small v-if="h.error" class="adm-sub err">{{ h.error }}</small></td>
              <td data-label="Statut"><span class="adm-tag" :class="HOOK_TONE[h.status]">{{ h.status_label }}</span></td>
              <td class="cell-actions">
                <NuxtLink v-if="h.transaction" :to="`/admin/transactions?search=${h.transaction}`" class="btn btn-ghost btn-sm">Transaction</NuxtLink>
                <button type="button" class="btn btn-ghost btn-sm" @click="detail = { title: h.event_type || 'Notification', data: h.payload }">Contenu</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else-if="!loading" class="adm-empty">Aucune notification.</p>
      <AdminPager v-model="page" :count="hooks.count" :page-size="PAGE_SIZE" />
    </div>

    <div v-else-if="tab === 'calls' && calls" class="adm-card">
      <div v-if="calls.results.length" class="adm-table-wrap">
        <table class="adm-table cards">
          <thead><tr><th>Date</th><th>Appel</th><th class="num">Code</th><th class="num">Durée</th><th /></tr></thead>
          <tbody>
            <tr v-for="c in calls.results" :key="c.id">
              <td data-label="Date" class="nowrap">{{ dateTime(c.created_at) }}</td>
              <td data-label="Appel" class="cell-main"><b>{{ c.method }}</b> <code>{{ c.endpoint }}</code><small v-if="c.error" class="adm-sub err">{{ c.error }}</small></td>
              <td data-label="Code" class="num"><span class="adm-tag" :class="c.success ? 'good' : 'bad'">{{ c.status_code ?? 'réseau' }}</span></td>
              <td data-label="Durée" class="num">{{ num(c.duration_ms) }} ms</td>
              <td class="cell-actions">
                <NuxtLink v-if="c.transaction" :to="`/admin/transactions?search=${c.transaction}`" class="btn btn-ghost btn-sm">Transaction</NuxtLink>
                <button type="button" class="btn btn-ghost btn-sm" @click="detail = { title: `${c.method} ${c.endpoint}`, data: { requête: c.request, réponse: c.response } }">Détail</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else-if="!loading" class="adm-empty">Aucun appel.</p>
      <AdminPager v-model="page" :count="calls.count" :page-size="PAGE_SIZE" />
    </div>

    <AppModal :open="Boolean(detail)" :title="detail?.title || ''" @close="detail = null">
      <pre class="json">{{ json(detail?.data) }}</pre>
    </AppModal>
  </div>
</template>

<style scoped>
.tabs { display: inline-flex; gap: 4px; padding: 4px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); margin-bottom: 12px; flex-wrap: wrap; }
.tabs button { border: 0; background: none; padding: 8px 14px; border-radius: 9px; font: inherit; font-weight: 650; color: var(--muted); cursor: pointer; }
.tabs button.on { background: var(--surface-2); color: var(--text); }
.hint { margin-bottom: 14px; font-size: .88rem; max-width: 760px; }
.check { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; }
.nowrap { white-space: nowrap; }
code { font-size: .82rem; overflow-wrap: anywhere; }
.err { color: #c62828; }
html.theme-dark .err { color: #ff7b7b; }
.json { max-height: 60dvh; overflow: auto; background: var(--bg-soft); border-radius: 10px; padding: 12px; font-size: .78rem; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
