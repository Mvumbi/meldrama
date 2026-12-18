<!--
  Cloche de notifications du tableau de bord : paiements reçus ou échoués, nouveaux inscrits,
  vidéos prêtes ou en échec. Django ne renvoie que ce que les permissions du membre autorisent.
  Actualisation toutes les 60 s quand l'onglet est visible ; annonce discrète des nouveautés.
-->
<script setup lang="ts">
interface Item {
  id: string; type: string; level: 'success' | 'danger' | 'info'
  title: string; body: string; at: string; link: string; unread: boolean
}
interface Feed { unread: number; seen_at: string | null; items: Item[] }

const api = useApi()
const toast = useToast()
const open = ref(false)
const feed = ref<Feed | null>(null)
const tab = ref<'all' | 'unread'>('all')
const error = ref('')
const root = ref<HTMLElement | null>(null)
const known = new Set<string>()
let first = true
let timer: ReturnType<typeof setInterval> | undefined

const ICONS: Record<string, string> = {
  payment: 'receipt', payment_failed: 'info', signup: 'user', video_ready: 'film', video_error: 'film',
  account_locked: 'lock',
}
const items = computed(() => (feed.value?.items || []).filter((i) => tab.value === 'all' || i.unread))
const unread = computed(() => feed.value?.unread || 0)

async function load() {
  try {
    const data = await api<Feed>('admin/notifications')
    // Annonce les nouveautés arrivées depuis la dernière actualisation (jamais au premier chargement).
    const fresh = data.items.filter((i) => i.unread && !known.has(i.id))
    if (!first && fresh.length && !open.value) {
      toast.show(fresh.length === 1 ? fresh[0]!.title : `${fresh.length} nouvelles notifications`, 'info')
    }
    data.items.forEach((i) => known.add(i.id))
    first = false
    feed.value = data
    error.value = ''
  } catch (e) {
    error.value = (e as Error).message
  }
}

async function markAll() {
  try {
    feed.value = await api<Feed>('admin/notifications', { method: 'POST' })
  } catch (e) {
    toast.show((e as Error).message, 'error')
  }
}

function toggle() {
  open.value = !open.value
  if (open.value) load()
}
/** Ouvrir une notification la marque comme lue (le compteur baisse tout de suite). */
async function go(item: Item) {
  open.value = false
  if (item.unread && feed.value) {
    item.unread = false
    feed.value.unread = Math.max(0, feed.value.unread - 1)
    api<Feed>('admin/notifications', { method: 'POST', body: { id: item.id } })
      .then((data) => { feed.value = data })
      .catch(() => { /* réessayé au prochain rafraîchissement */ })
  }
  await navigateTo(item.link)
}

function ago(value: string) {
  const diff = Math.max(0, (Date.now() - new Date(value).getTime()) / 1000)
  if (diff < 60) return 'à l’instant'
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`
  const days = Math.floor(diff / 86400)
  return days === 1 ? 'hier' : `il y a ${days} j`
}

function onDoc(e: MouseEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') open.value = false }
function onVisible() { if (document.visibilityState === 'visible') load() }

onMounted(() => {
  load()
  timer = setInterval(() => { if (document.visibilityState === 'visible') load() }, 60_000)
  document.addEventListener('click', onDoc)
  document.addEventListener('keydown', onKey)
  document.addEventListener('visibilitychange', onVisible)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('click', onDoc)
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <div ref="root" class="notif">
    <button
      type="button" class="icon-btn bell" :aria-expanded="open" aria-controls="adm-notif"
      :aria-label="unread ? `Notifications, ${unread} non lues` : 'Notifications'" @click.stop="toggle"
    >
      <AppIcon name="bell" :size="19" />
      <span v-if="unread" class="dot">{{ unread > 9 ? '9+' : unread }}</span>
    </button>

    <Transition name="pop">
      <section v-if="open" id="adm-notif" class="panel" role="dialog" aria-label="Notifications">
        <header class="head">
          <b>Notifications</b>
          <button v-if="unread" type="button" class="link" @click="markAll">Tout marquer comme lu</button>
        </header>
        <div class="tabs" role="tablist">
          <button type="button" role="tab" :aria-selected="tab === 'all'" :class="{ on: tab === 'all' }" @click="tab = 'all'">Toutes</button>
          <button type="button" role="tab" :aria-selected="tab === 'unread'" :class="{ on: tab === 'unread' }" @click="tab = 'unread'">
            Non lues<span v-if="unread" class="count">{{ unread }}</span>
          </button>
        </div>

        <p v-if="error && !feed" class="empty">{{ error }}</p>
        <p v-else-if="!feed" class="empty">Chargement…</p>
        <p v-else-if="!items.length" class="empty">
          {{ tab === 'unread' ? 'Tout est lu.' : 'Aucune activité ces 14 derniers jours.' }}
        </p>
        <ul v-else class="list">
          <li v-for="i in items" :key="i.id">
            <button type="button" class="item" :class="{ unread: i.unread }" @click="go(i)">
              <span class="ico" :class="i.level"><AppIcon :name="ICONS[i.type] || 'bell'" :size="16" /></span>
              <span class="txt">
                <b>{{ i.title }}</b>
                <span class="body">{{ i.body }}</span>
                <time :datetime="i.at">{{ ago(i.at) }}</time>
              </span>
              <span v-if="i.unread" class="new" aria-label="Non lue" />
            </button>
          </li>
        </ul>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.notif { position: relative; }
.bell { position: relative; }
.dot {
  position: absolute; top: -3px; right: -3px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px;
  background: var(--primary); color: #fff; font-size: .62rem; font-weight: 800; line-height: 14px; text-align: center;
  border: 2px solid var(--bg); box-sizing: border-box; pointer-events: none;
}
.panel {
  position: absolute; top: calc(100% + 8px); right: 0; z-index: 70; width: 380px; max-height: min(560px, calc(100dvh - 90px));
  display: flex; flex-direction: column; background: var(--surface); border: 1px solid var(--border);
  border-radius: 14px; box-shadow: 0 18px 50px rgba(0, 0, 0, .22); overflow: hidden;
}
.head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 16px 8px; }
.head b { font-size: .98rem; }
.link { border: 0; background: none; color: var(--primary); font: inherit; font-size: .82rem; font-weight: 700; cursor: pointer; padding: 4px 0; }
.tabs { display: flex; gap: 4px; padding: 0 12px 10px; border-bottom: 1px solid var(--border); }
.tabs button {
  display: inline-flex; align-items: center; gap: 6px; min-height: 30px; padding: 0 12px; border-radius: 8px; border: 0;
  background: transparent; color: var(--muted); font: inherit; font-size: .84rem; font-weight: 650; cursor: pointer;
}
.tabs button.on { background: var(--surface-2); color: var(--text); }
.count { font-size: .72rem; background: var(--primary); color: #fff; border-radius: 9px; padding: 0 6px; line-height: 17px; }
.list { list-style: none; margin: 0; padding: 4px 0; overflow-y: auto; overscroll-behavior: contain; }
.item {
  width: 100%; display: flex; align-items: flex-start; gap: 12px; padding: 11px 16px; border: 0; background: transparent;
  color: var(--text); font: inherit; text-align: left; cursor: pointer;
}
.item:hover, .item:focus-visible { background: var(--surface-2); outline: none; }
.item.unread { background: color-mix(in srgb, var(--primary) 5%, transparent); }
.ico { flex: none; width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; }
.ico.success { background: rgba(46, 160, 67, .14); color: #2ea043; }
.ico.danger { background: rgba(224, 38, 43, .12); color: var(--primary); }
.ico.info { background: rgba(56, 132, 255, .13); color: #3884ff; }
.txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.txt b { font-size: .87rem; font-weight: 700; }
.body { font-size: .82rem; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
time { font-size: .74rem; color: var(--faint); }
.new { flex: none; width: 8px; height: 8px; margin-top: 6px; border-radius: 50%; background: var(--primary); }
.empty { padding: 28px 16px; text-align: center; color: var(--muted); font-size: .88rem; }

.pop-enter-active, .pop-leave-active { transition: opacity .15s, transform .15s; }
.pop-enter-from, .pop-leave-to { opacity: 0; transform: translateY(-4px); }

/* Mobile : panneau pleine largeur sous la barre du haut. */
@media (max-width: 560px) {
  .panel { position: fixed; top: 60px; left: 8px; right: 8px; width: auto; max-height: calc(100dvh - 76px); }
}
</style>
