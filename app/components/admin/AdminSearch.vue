<!--
  Recherche rapide du tableau de bord (Ctrl + K ou ⌘ + K) : pages, séries, utilisateurs,
  et recherche directe dans les transactions. Les résultats respectent les permissions.
-->
<script setup lang="ts">
interface Result { key: string; group: string; label: string; sub?: string; icon: string; to: string }

const api = useApi()
const admin = useAdmin()
const open = ref(false)
const q = ref('')
const active = ref(0)
const loading = ref(false)
const remote = ref<Result[]>([])
const input = ref<HTMLInputElement | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
let seq = 0

const isMac = ref(false)
const pages = computed(() => ADMIN_PAGES.filter((p) => admin.can(p.permission)))

function norm(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

const results = computed<Result[]>(() => {
  const term = norm(q.value.trim())
  const list: Result[] = pages.value
    .filter((p) => !term || norm(p.label).includes(term))
    .map((p) => ({ key: `page-${p.to}`, group: 'Pages', label: p.label, icon: p.icon, to: p.to }))
  if (term.length >= 2 && admin.can('transactions.view')) {
    list.push({
      key: 'tx-search', group: 'Transactions', label: `Chercher « ${q.value.trim()} » dans les transactions`,
      sub: 'Email, nom, référence, téléphone', icon: 'receipt',
      to: `/admin/transactions?search=${encodeURIComponent(q.value.trim())}`,
    })
  }
  return [...list, ...remote.value]
})
const groups = computed(() => {
  const map = new Map<string, { r: Result; i: number }[]>()
  results.value.forEach((r, i) => {
    if (!map.has(r.group)) map.set(r.group, [])
    map.get(r.group)!.push({ r, i })
  })
  return [...map.entries()]
})

async function searchRemote(term: string) {
  const id = ++seq
  if (term.length < 2) { remote.value = []; loading.value = false; return }
  loading.value = true
  const out: Result[] = []
  const tasks: Promise<void>[] = []
  if (admin.can('series.view')) {
    tasks.push(api<{ results: { id: number; title: string; is_published: boolean; episodes_total: number }[] }>(
      'admin/series', { query: { search: term, ordering: 'title' } },
    ).then((d) => {
      for (const s of d.results.slice(0, 5)) {
        out.push({
          key: `series-${s.id}`, group: 'Séries', label: s.title, icon: 'film', to: `/admin/series/${s.id}`,
          sub: `${s.episodes_total} épisode${s.episodes_total > 1 ? 's' : ''} · ${s.is_published ? 'Publiée' : 'Brouillon'}`,
        })
      }
    }).catch(() => {}))
  }
  if (admin.can('users.view')) {
    tasks.push(api<{ results: { id: number; email: string; full_name: string }[] }>(
      'admin/users', { query: { search: term, page_size: 5 } },
    ).then((d) => {
      for (const u of d.results) {
        out.push({ key: `user-${u.id}`, group: 'Utilisateurs', label: u.full_name || u.email, sub: u.full_name ? u.email : undefined, icon: 'user', to: `/admin/utilisateurs/${u.id}` })
      }
    }).catch(() => {}))
  }
  await Promise.all(tasks)
  if (id !== seq) return
  const order = ['Séries', 'Utilisateurs']
  remote.value = out.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group))
  loading.value = false
}

watch(q, (v) => {
  active.value = 0
  clearTimeout(timer)
  timer = setTimeout(() => searchRemote(v.trim()), 250)
})

function show() {
  open.value = true
  nextTick(() => input.value?.focus())
}
function close() {
  open.value = false
  q.value = ''
  remote.value = []
}
async function pick(r?: Result) {
  if (!r) return
  close()
  await navigateTo(r.to)
}
function onInputKey(e: KeyboardEvent) {
  const n = results.value.length
  if (e.key === 'ArrowDown') { e.preventDefault(); active.value = n ? (active.value + 1) % n : 0 }
  else if (e.key === 'ArrowUp') { e.preventDefault(); active.value = n ? (active.value - 1 + n) % n : 0 }
  else if (e.key === 'Enter') { e.preventDefault(); pick(results.value[active.value]) }
}
watch(active, (i) => nextTick(() => document.getElementById(`adm-sr-${i}`)?.scrollIntoView({ block: 'nearest' })))

function onKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open.value ? close() : show() }
  else if (e.key === 'Escape' && open.value) close()
}
watch(open, (v) => document.documentElement.classList.toggle('adm-lock', v))
onMounted(() => {
  isMac.value = /Mac|iPhone|iPad/.test(navigator.platform)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  document.documentElement.classList.remove('adm-lock')
})
</script>

<template>
  <button type="button" class="trigger" aria-label="Rechercher (Ctrl + K)" @click="show">
    <AppIcon name="search" :size="17" />
    <span class="ph">Rechercher…</span>
    <kbd class="kbd">{{ isMac ? '⌘' : 'Ctrl' }} K</kbd>
  </button>

  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="overlay" @click.self="close">
        <div class="box" role="dialog" aria-modal="true" aria-label="Recherche rapide">
          <div class="sbar">
            <AppIcon name="search" :size="18" />
            <input
              ref="input" v-model="q" type="search" placeholder="Page, série, utilisateur, référence…"
              aria-label="Rechercher" role="combobox" aria-controls="adm-sr" :aria-expanded="true"
              :aria-activedescendant="results.length ? `adm-sr-${active}` : undefined"
              autocomplete="off" maxlength="100" @keydown="onInputKey"
            >
            <button type="button" class="esc" @click="close">Échap</button>
          </div>
          <div id="adm-sr" class="results" role="listbox">
            <template v-for="[group, entries] in groups" :key="group">
              <p class="group">{{ group }}</p>
              <button
                v-for="{ r, i } in entries" :id="`adm-sr-${i}`" :key="r.key" type="button" role="option"
                class="row" :class="{ on: i === active }" :aria-selected="i === active"
                @mouseenter="active = i" @click="pick(r)"
              >
                <span class="ico"><AppIcon :name="r.icon" :size="16" /></span>
                <span class="txt"><b>{{ r.label }}</b><small v-if="r.sub">{{ r.sub }}</small></span>
                <AppIcon name="chevron-right" :size="16" class="go" />
              </button>
            </template>
            <p v-if="loading" class="hint">Recherche…</p>
            <p v-else-if="!results.length" class="hint">Aucun résultat pour « {{ q }} ».</p>
          </div>
          <footer class="foot">
            <span><kbd>↑</kbd><kbd>↓</kbd> naviguer</span>
            <span><kbd>Entrée</kbd> ouvrir</span>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.trigger {
  display: inline-flex; align-items: center; gap: 8px; height: 36px; width: min(320px, 32vw); padding: 0 8px 0 12px;
  border: 1px solid var(--border); border-radius: 10px; background: var(--surface); color: var(--muted);
  font: inherit; font-size: .88rem; cursor: pointer; transition: border-color .15s;
}
.trigger:hover { border-color: var(--faint); color: var(--text); }
.ph { flex: 1; text-align: left; }
kbd {
  font: inherit; font-size: .72rem; font-weight: 700; padding: 2px 6px; border-radius: 6px;
  border: 1px solid var(--border); background: var(--surface-2); color: var(--muted);
}
.overlay {
  position: fixed; inset: 0; z-index: 90; background: rgba(0, 0, 0, .45);
  display: flex; justify-content: center; align-items: flex-start; padding: min(12vh, 110px) 12px 12px;
}
.box {
  width: min(620px, 100%); max-height: min(560px, calc(100dvh - 40px)); display: flex; flex-direction: column;
  background: var(--surface); border: 1px solid var(--border); border-radius: 14px; overflow: hidden;
  box-shadow: 0 24px 70px rgba(0, 0, 0, .35);
}
.sbar { display: flex; align-items: center; gap: 10px; padding: 0 14px; border-bottom: 1px solid var(--border); color: var(--muted); }
.sbar input {
  flex: 1; min-width: 0; height: 54px; border: 0; background: transparent; color: var(--text);
  font: inherit; font-size: 1rem; outline: none;
}
.sbar input::-webkit-search-cancel-button { display: none; }
.esc { border: 1px solid var(--border); background: var(--surface-2); color: var(--muted); border-radius: 6px; font: inherit; font-size: .72rem; font-weight: 700; padding: 3px 7px; cursor: pointer; }
.results { overflow-y: auto; padding: 6px; overscroll-behavior: contain; }
.group { font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: var(--faint); padding: 10px 10px 4px; }
.row {
  width: 100%; display: flex; align-items: center; gap: 12px; padding: 9px 10px; border: 0; border-radius: 9px;
  background: transparent; color: var(--text); font: inherit; text-align: left; cursor: pointer;
}
.row.on { background: var(--surface-2); }
.ico { flex: none; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 8px; background: var(--surface-2); color: var(--muted); }
.row.on .ico { background: var(--surface); }
.txt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.txt b { font-size: .9rem; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.txt small { font-size: .78rem; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.go { color: var(--faint); opacity: 0; }
.row.on .go { opacity: 1; }
.hint { padding: 22px 10px; text-align: center; color: var(--muted); font-size: .88rem; }
.foot { display: flex; gap: 16px; padding: 9px 14px; border-top: 1px solid var(--border); font-size: .76rem; color: var(--faint); }
.foot kbd { margin-right: 3px; }
.fade-enter-active, .fade-leave-active { transition: opacity .15s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

@media (max-width: 760px) {
  .trigger { width: 38px; height: 38px; padding: 0; justify-content: center; border-radius: 50%; }
  .ph, .trigger kbd { display: none; }
  .overlay { padding: 8px; }
  .box { max-height: calc(100dvh - 16px); }
  .foot { display: none; }
}
</style>
