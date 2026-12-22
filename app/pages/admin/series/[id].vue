<script setup lang="ts">
import type { AdminEpisode, UploadJob } from '~/composables/useVideoUploads'

definePageMeta({ layout: 'admin', middleware: 'admin', permission: 'series.view' })

interface SeriesDetail {
  id: number; title: string; slug: string; synopsis: string; is_published: boolean
  cover_vertical: string | null; cover_horizontal: string | null
  categories: Array<{ id: number; name: string }>; view_count: number; episodes: AdminEpisode[]
  announcement?: string; push_enabled?: boolean; push?: string | null
}
interface VideoConfig { configured: boolean; webhook_ready: boolean; signed_playback: boolean; max_upload_bytes: number }

const route = useRoute()
const api = useApi()
const admin = useAdmin()
const toast = useToast()
const { ask } = useConfirm()
const uploader = useVideoUploads()

const seriesId = Number(route.params.id)
const series = ref<SeriesDetail | null>(null)
const config = ref<VideoConfig | null>(null)
const error = ref('')
const busy = ref<string>('')
const dragging = ref(false)
const bulkInput = ref<HTMLInputElement | null>(null)
const singleInput = ref<HTMLInputElement | null>(null)
const target = ref<AdminEpisode | null>(null)
const toDelete = ref<AdminEpisode | null>(null)
const editOpen = ref(false)

const canManage = computed(() => admin.can('series.manage'))
const episodes = computed(() => series.value?.episodes ?? [])
const nextNumber = computed(() => Math.max(0, ...episodes.value.map((e) => e.number)) + 1)
const seriesJobs = computed(() => {
  const ids = new Set(episodes.value.map((e) => e.id))
  return uploader.jobs.value.filter((j) => ids.has(j.episodeId))
})
const stats = computed(() => {
  const list = episodes.value
  return {
    total: list.length,
    ready: list.filter((e) => e.status === 'ready').length,
    online: list.filter((e) => e.status === 'ready' && e.is_published).length,
    pending: list.filter((e) => e.status === 'uploading' || e.status === 'encoding').length,
  }
})

async function load() {
  error.value = ''
  try {
    const [detail, cfg] = await Promise.all([
      api<SeriesDetail>(`admin/series/${seriesId}`),
      api<VideoConfig>('admin/video/config'),
    ])
    series.value = detail
    config.value = cfg
  } catch (e) {
    error.value = (e as Error).message
  }
}
onMounted(load)

function upsert(ep: AdminEpisode) {
  if (!series.value) return
  const list = series.value.episodes
  const i = list.findIndex((e) => e.id === ep.id)
  if (i >= 0) list[i] = ep
  else list.push(ep)
  list.sort((a, b) => a.number - b.number)
}
uploader.onEpisodeUpdate(upsert)

// ---------------------------------------------------------------- suivi de l'encodage
let poll: ReturnType<typeof setInterval> | undefined
async function pollEncoding() {
  if (document.hidden) return
  // « Envoi en cours » sans envoi actif dans cet onglet (page rechargée, envoi fini ailleurs) :
  // on demande aussi l'état à Bunny, sinon l'épisode resterait bloqué.
  const busyStates = ['waiting', 'preparing', 'uploading', 'paused']
  const pending = episodes.value.filter((e) => e.status === 'encoding'
    || (e.status === 'uploading' && !busyStates.includes(uploader.jobFor(e.id)?.state ?? '')))
  for (const ep of pending.slice(0, 6)) {
    try {
      const fresh = await api<AdminEpisode>(`admin/episodes/${ep.id}/refresh`, { method: 'POST', body: {} })
      if (ep.status !== 'ready' && fresh.status === 'ready') toast.show(`Épisode ${fresh.number} prêt à être regardé.`)
      if (fresh.status === 'error' && ep.status !== 'error') toast.show(`L'encodage de l'épisode ${fresh.number} a échoué.`, 'error')
      upsert(fresh)
    } catch { /* nouvel essai au prochain passage */ }
  }
}
onMounted(() => { poll = setInterval(pollEncoding, 10_000) })
onBeforeUnmount(() => clearInterval(poll))

// ---------------------------------------------------------------- ajout de vidéos
const VIDEO_EXT = /\.(mp4|mov|m4v|mkv|webm|avi|mpe?g)$/i

function numberFromName(name: string): number | null {
  const base = name.replace(/\.[^.]+$/, '')
  const tagged = base.match(/(?:[ée]pisode|ep|e)[\s._-]*0*(\d{1,4})/i)
  const last = base.match(/(\d{1,4})(?!.*\d)/)
  const n = Number(tagged?.[1] ?? last?.[1] ?? NaN)
  return Number.isInteger(n) && n > 0 ? n : null
}

function checkFile(file: File): string | null {
  if (!VIDEO_EXT.test(file.name) && !file.type.startsWith('video/')) return `« ${file.name} » n'est pas une vidéo.`
  if (config.value && file.size > config.value.max_upload_bytes) return `« ${file.name} » est trop lourd.`
  return null
}

/** Plusieurs vidéos d'un coup : le numéro est lu dans le nom du fichier (ep01, episode-2, 03…). */
async function addFiles(list: FileList | File[]) {
  if (!series.value || !canManage.value) return
  const chosen = [...list].sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }))
  const problems: string[] = []
  let queued = 0
  busy.value = 'bulk'
  try {
    for (const file of chosen) {
      const bad = checkFile(file)
      if (bad) { problems.push(bad); continue }
      const wanted = numberFromName(file.name)
      let ep = wanted ? episodes.value.find((e) => e.number === wanted) : undefined
      if (ep && ep.has_video && ep.status !== 'uploading') {
        problems.push(`L'épisode ${ep.number} a déjà une vidéo : utilisez « Remplacer » sur sa ligne.`)
        continue
      }
      if (!ep) {
        try {
          ep = await api<AdminEpisode>(`admin/series/${seriesId}/episodes`, {
            method: 'POST', body: { number: wanted ?? nextNumber.value, is_published: true },
          })
          upsert(ep)
        } catch (e) {
          problems.push(`${file.name} : ${(e as Error).message}`)
          continue
        }
      }
      if (uploader.enqueue(ep.id, file, `Épisode ${ep.number}`)) queued++
    }
  } finally {
    busy.value = ''
  }
  if (queued) toast.show(`${queued} vidéo${queued > 1 ? 's' : ''} en file d'envoi.`)
  if (problems.length) toast.show(problems.slice(0, 3).join(' '), 'error')
}

function onBulkPick(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files?.length) addFiles(input.files)
  input.value = ''
}

function onDrop(event: DragEvent) {
  dragging.value = false
  if (event.dataTransfer?.files.length) addFiles(event.dataTransfer.files)
}

function pickFor(ep: AdminEpisode) {
  target.value = ep
  singleInput.value?.click()
}

function onSinglePick(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const ep = target.value
  if (!file || !ep) return
  const bad = checkFile(file)
  if (bad) { toast.show(bad, 'error'); return }
  if (!uploader.enqueue(ep.id, file, `Épisode ${ep.number}`)) toast.show('Un envoi est déjà en cours pour cet épisode.', 'error')
}

async function addEmptyEpisode() {
  busy.value = 'add'
  try {
    upsert(await api<AdminEpisode>(`admin/series/${seriesId}/episodes`, { method: 'POST', body: { is_published: true } }))
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = ''
  }
}

// ---------------------------------------------------------------- épisodes
async function patchEpisode(ep: AdminEpisode, body: Record<string, unknown>) {
  busy.value = `ep-${ep.id}`
  try {
    upsert(await api<AdminEpisode>(`admin/episodes/${ep.id}`, { method: 'PATCH', body }))
    return true
  } catch (e) {
    toast.show((e as Error).message, 'error')
    return false
  } finally {
    busy.value = ''
  }
}

function saveTitle(ep: AdminEpisode, event: Event) {
  const value = (event.target as HTMLInputElement).value.trim()
  if (value !== ep.title) patchEpisode(ep, { title: value })
}

async function saveNumber(ep: AdminEpisode, event: Event) {
  const input = event.target as HTMLInputElement
  const value = Number(input.value)
  if (value === ep.number) return
  if (!(await patchEpisode(ep, { number: value }))) input.value = String(ep.number)
}

async function refresh(ep: AdminEpisode) {
  busy.value = `ep-${ep.id}`
  try {
    upsert(await api<AdminEpisode>(`admin/episodes/${ep.id}/refresh`, { method: 'POST', body: {} }))
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = ''
  }
}

async function confirmDelete() {
  const ep = toDelete.value
  if (!ep || !series.value) return
  busy.value = 'delete'
  try {
    const job = uploader.jobFor(ep.id)
    if (job) await uploader.cancel(job.id)
    await api(`admin/episodes/${ep.id}`, { method: 'DELETE', body: {} })
    series.value.episodes = series.value.episodes.filter((e) => e.id !== ep.id)
    toast.show(`Épisode ${ep.number} supprimé.`)
    toDelete.value = null
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = ''
  }
}

// ---------------------------------------------------------------- série
async function togglePublish() {
  if (!series.value) return
  const choice = await confirmSeriesPublication(ask, {
    title: series.value.title,
    publishing: !series.value.is_published,
    announcement: series.value.announcement,
    pushEnabled: series.value.push_enabled,
  })
  if (!choice) return
  busy.value = 'publish'
  try {
    const res = await api<SeriesDetail>(`admin/series/${seriesId}`, {
      method: 'PATCH', body: { is_published: !series.value.is_published, notify: choice.notify },
    })
    series.value = res
    toast.show(res.is_published ? 'Série publiée.' : 'Série masquée du public.')
    const pushMsg = pushResultMessage(res.push)
    if (pushMsg) toast.show(pushMsg, 'success')
  } catch (e) {
    toast.show((e as Error).message, 'error')
  } finally {
    busy.value = ''
  }
}

function openEdit() {
  editOpen.value = true
}

function onSeriesSaved(saved: Record<string, unknown>) {
  series.value = saved as unknown as SeriesDetail
  editOpen.value = false
  toast.show('Série mise à jour.')
}

// ---------------------------------------------------------------- visibilité publique
/** Raison pour laquelle le public ne voit pas l'épisode (null = visible). */
function hiddenReason(ep: AdminEpisode): string | null {
  if (!series.value?.is_published) return 'Série en brouillon'
  if (!ep.is_published) return 'Épisode masqué'
  if (ep.status === 'encoding' || ep.status === 'uploading') return 'Vidéo pas encore prête'
  if (ep.status === 'error') return 'Échec de l\'encodage'
  if (ep.status !== 'ready') return 'Aucune vidéo'
  return null
}

// ---------------------------------------------------------------- affichage
const STATUS_CLASS: Record<string, string> = { ready: 'good', encoding: 'wait', uploading: 'info', error: 'bad', draft: '' }

function bytes(n: number) {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} Go`
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} Mo`
  return `${Math.max(1, Math.round(n / 1024))} Ko`
}
function duration(s: number) {
  if (!s) return '—'
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
function percent(job: UploadJob) {
  return job.size ? Math.min(100, Math.floor((job.sent / job.size) * 100)) : 0
}
function eta(job: UploadJob) {
  if (!job.speed || job.state !== 'uploading') return ''
  const left = Math.round((job.size - job.sent) / job.speed)
  if (left < 60) return `${left} s restantes`
  return `${Math.floor(left / 60)} min ${String(left % 60).padStart(2, '0')} restantes`
}
const JOB_LABEL: Record<string, string> = {
  waiting: 'En attente', preparing: 'Préparation…', uploading: 'Envoi', paused: 'En pause',
  done: 'Envoyée', error: 'Interrompu', cancelled: 'Annulé',
}
</script>

<template>
  <div>
    <NuxtLink to="/admin/series" class="back"><AppIcon name="arrow-left" :size="16" /> Toutes les séries</NuxtLink>

    <StateMessage v-if="error" icon="info" :title="error" action="Réessayer" @action="load" />

    <template v-else-if="series">
      <section class="adm-card head">
        <img v-if="series.cover_vertical" :src="series.cover_vertical" alt="" class="poster">
        <span v-else class="poster" />
        <div class="who">
          <h1>{{ series.title }}</h1>
          <p class="muted">{{ series.categories.map((c) => c.name).join(' · ') || 'Sans catégorie' }}</p>
          <div class="tags">
            <span class="adm-tag" :class="series.is_published ? 'good' : ''">{{ series.is_published ? 'Publiée' : 'Brouillon' }}</span>
            <span class="adm-tag">{{ num(stats.online) }} / {{ num(stats.total) }} épisodes publiés et prêts</span>
            <span v-if="stats.pending" class="adm-tag wait">{{ num(stats.pending) }} en cours de traitement</span>
          </div>
        </div>
        <div class="head-actions">
          <div class="adm-row">
            <button
              type="button" role="switch" class="adm-switch" :aria-checked="series.is_published"
              :aria-label="series.is_published ? 'Dépublier la série' : 'Publier la série'"
              :disabled="!canManage || busy === 'publish'" @click="togglePublish"
            />
            <span>{{ series.is_published ? 'En ligne' : 'Hors ligne' }}</span>
          </div>
          <button v-if="canManage" type="button" class="btn btn-ghost btn-sm" @click="openEdit">
            <AppIcon name="edit" :size="16" /> Modifier
          </button>
          <a :href="`/serie/${series.slug}`" target="_blank" class="btn btn-ghost btn-sm">
            <AppIcon name="external" :size="16" /> Voir
          </a>
        </div>
      </section>

      <p v-if="!series.is_published && stats.ready" class="warn adm-section">
        <AppIcon name="info" :size="16" />
        <span>
          La série est en <b>brouillon</b> : ses épisodes ne sont visibles ni sur le site ni dans l'application.
          <button v-if="canManage" type="button" class="link" :disabled="busy === 'publish'" @click="togglePublish">Publier la série</button>
        </span>
      </p>
      <p v-if="config && !config.configured" class="warn adm-section">
        <AppIcon name="info" :size="16" /> Bunny Stream n'est pas configuré sur le serveur : l'envoi de vidéos est indisponible.
      </p>
      <p v-else-if="config && !config.webhook_ready" class="warn adm-section">
        <AppIcon name="info" :size="16" /> Clé Bunny en lecture seule manquante : le suivi de l'encodage se fera par actualisation.
      </p>

      <!-- Dépôt de vidéos -->
      <section
        v-if="canManage && config?.configured" class="adm-card adm-section drop" :class="{ dragging }"
        @dragover.prevent="dragging = true" @dragleave.prevent="dragging = false" @drop.prevent="onDrop"
      >
        <AppIcon name="film" :size="26" />
        <div class="drop-text">
          <b>Glissez vos vidéos CapCut ici</b>
          <span class="muted">
            Une ou plusieurs à la fois. Le numéro est lu dans le nom du fichier (ex. <code>ep03.mp4</code>) ;
            sinon l'épisode suivant ({{ nextNumber }}) est créé. MP4 recommandé.
          </span>
        </div>
        <div class="drop-actions">
          <button type="button" class="btn btn-primary btn-sm" :disabled="busy === 'bulk'" @click="bulkInput?.click()">
            <AppIcon name="plus" :size="16" /> Choisir des vidéos
          </button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy === 'add'" @click="addEmptyEpisode">
            Épisode vide
          </button>
        </div>
        <input ref="bulkInput" type="file" accept="video/*" multiple hidden @change="onBulkPick">
        <input ref="singleInput" type="file" accept="video/*" hidden @change="onSinglePick">
      </section>

      <!-- File d'envoi -->
      <section v-if="seriesJobs.length" class="adm-card adm-section">
        <div class="adm-card-head">
          <h2>Envois</h2>
          <button type="button" class="link" @click="uploader.clearFinished()">Effacer les terminés</button>
        </div>
        <p class="muted small">Gardez cet onglet ouvert pendant l'envoi. En cas de coupure, l'envoi reprend tout seul.</p>
        <ul class="jobs">
          <li v-for="job in seriesJobs" :key="job.id" class="job" :class="job.state">
            <div class="job-top">
              <b>{{ job.label }}</b>
              <span class="clip muted">{{ job.fileName }}</span>
              <span class="job-state">{{ JOB_LABEL[job.state] }}<template v-if="job.state === 'uploading' || job.state === 'paused'"> · {{ percent(job) }} %</template></span>
            </div>
            <div class="bar" role="progressbar" :aria-valuenow="percent(job)" aria-valuemin="0" aria-valuemax="100" :aria-label="`Envoi ${job.label}`">
              <span :style="{ width: `${job.state === 'done' ? 100 : percent(job)}%` }" />
            </div>
            <div class="job-bottom">
              <span class="muted small">
                {{ bytes(job.sent) }} / {{ bytes(job.size) }}
                <template v-if="job.state === 'uploading' && job.speed"> · {{ bytes(job.speed) }}/s · {{ eta(job) }}</template>
              </span>
              <span v-if="job.error" class="adm-error">{{ job.error }}</span>
              <span class="job-actions">
                <button v-if="job.state === 'uploading'" type="button" class="link" @click="uploader.pause(job.id)">Pause</button>
                <button v-if="job.state === 'paused' || job.state === 'error'" type="button" class="link" @click="uploader.resume(job.id)">
                  {{ job.state === 'paused' ? 'Reprendre' : 'Réessayer' }}
                </button>
                <button v-if="['waiting', 'uploading', 'paused', 'error'].includes(job.state)" type="button" class="link danger" @click="uploader.cancel(job.id)">Annuler</button>
              </span>
            </div>
          </li>
        </ul>
      </section>

      <!-- Épisodes -->
      <section class="adm-card adm-section">
        <div class="adm-card-head">
          <h2>{{ num(stats.total) }} épisode{{ stats.total > 1 ? 's' : '' }}</h2>
          <p>{{ num(stats.ready) }} vidéo{{ stats.ready > 1 ? 's' : '' }} prête{{ stats.ready > 1 ? 's' : '' }}</p>
        </div>
        <div v-if="episodes.length" class="adm-table-wrap">
          <table class="adm-table cards">
            <thead>
              <tr>
                <th>N°</th><th>Titre</th><th>Vidéo</th><th class="num">Durée</th><th class="num">Vues</th><th>Publié</th><th>Public</th><th><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ep in episodes" :key="ep.id">
                <td data-label="N°" class="cell-num">
                  <input
                    v-numeric="{ max: 4 }" class="adm-input mini num-input" type="text" :value="ep.number"
                    :disabled="!canManage" :aria-label="`Numéro de l'épisode ${ep.number}`" @change="saveNumber(ep, $event)"
                  >
                </td>
                <td class="cell-main">
                  <div class="adm-row">
                    <img v-if="ep.thumbnail" :src="ep.thumbnail" alt="" class="thumb" loading="lazy">
                    <span v-else class="thumb" />
                    <input
                      class="adm-input mini title-input" :value="ep.title" maxlength="150" placeholder="Sans titre"
                      :disabled="!canManage" :aria-label="`Titre de l'épisode ${ep.number}`" @change="saveTitle(ep, $event)"
                    >
                  </div>
                </td>
                <td data-label="Vidéo" class="cell-wide">
                  <template v-if="uploader.jobFor(ep.id) && ['waiting', 'preparing', 'uploading', 'paused', 'error'].includes(uploader.jobFor(ep.id)!.state)">
                    <span class="adm-tag info">{{ JOB_LABEL[uploader.jobFor(ep.id)!.state] }} {{ percent(uploader.jobFor(ep.id)!) }} %</span>
                  </template>
                  <template v-else>
                    <span class="adm-tag" :class="STATUS_CLASS[ep.status]">
                      {{ ep.status === 'encoding' && ep.encode_progress ? `${ep.status_label} · ${ep.encode_progress} %` : ep.status_label }}
                    </span>
                    <small v-if="ep.source_filename" class="adm-sub clip">{{ ep.source_filename }}</small>
                  </template>
                </td>
                <td data-label="Durée" class="num">{{ duration(ep.duration_seconds) }}</td>
                <td data-label="Vues" class="num">{{ num(ep.view_count) }}</td>
                <td data-label="Publié">
                  <button
                    type="button" role="switch" class="adm-switch" :aria-checked="ep.is_published"
                    :aria-label="ep.is_published ? `Masquer l'épisode ${ep.number}` : `Publier l'épisode ${ep.number}`"
                    :disabled="!canManage || busy === `ep-${ep.id}`" @click="patchEpisode(ep, { is_published: !ep.is_published })"
                  />
                </td>
                <td data-label="Public">
                  <span v-if="!hiddenReason(ep)" class="adm-tag good"><AppIcon name="eye" :size="12" /> Visible</span>
                  <span v-else class="adm-tag wait">{{ hiddenReason(ep) }}</span>
                </td>
                <td class="cell-actions">
                  <div v-if="canManage" class="row-actions">
                    <button type="button" class="btn btn-ghost btn-xs" :disabled="!config?.configured" @click="pickFor(ep)">
                      {{ ep.status === 'uploading' && !uploader.jobFor(ep.id) ? 'Reprendre' : ep.has_video ? 'Remplacer' : 'Envoyer' }}
                    </button>
                    <button
                      v-if="ep.video_source === 'bunny'" type="button" class="icon-btn" title="Actualiser l'état"
                      aria-label="Actualiser l'état de la vidéo" :disabled="busy === `ep-${ep.id}`" @click="refresh(ep)"
                    >
                      <AppIcon name="refresh" :size="16" />
                    </button>
                    <button type="button" class="icon-btn danger" title="Supprimer" :aria-label="`Supprimer l'épisode ${ep.number}`" @click="toDelete = ep">
                      <AppIcon name="trash" :size="16" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="episodes.some((e) => e.status === 'uploading' && !uploader.jobFor(e.id))" class="hint muted">
          Envoi interrompu ? Cliquez sur « Reprendre » et choisissez le même fichier : l'envoi repart là où il s'était arrêté.
        </p>
        <p v-if="!episodes.length" class="adm-empty">Aucun épisode. Glissez vos vidéos ci-dessus pour commencer.</p>
        <p class="hint muted">
          Un épisode n'apparaît pour le public que si la série est publiée, l'épisode publié et la vidéo « Prête ».
        </p>
      </section>
    </template>

    <AppModal :open="!!toDelete" title="Supprimer l'épisode ?" @close="toDelete = null">
      <p v-if="toDelete">
        L'épisode {{ toDelete.number }} et sa vidéo seront supprimés définitivement, y compris chez Bunny.
        Ses vues disparaissent aussi.
      </p>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost btn-sm" @click="toDelete = null">Annuler</button>
        <button type="button" class="btn btn-primary btn-sm" :disabled="busy === 'delete'" @click="confirmDelete">Supprimer</button>
      </div>
    </AppModal>

    <AppModal :open="editOpen" title="Modifier la série" wide @close="editOpen = false">
      <AdminSeriesForm v-if="editOpen && series" :series="series" @saved="onSeriesSaved" @cancel="editOpen = false" />
    </AppModal>
  </div>
</template>

<style scoped>
.back { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: .86rem; margin-bottom: 12px; }
.back:hover { color: var(--text); }
.head { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; }
.poster { width: 54px; height: 78px; border-radius: 10px; object-fit: cover; background: var(--surface-2); flex-shrink: 0; }
.who { flex: 1 1 220px; min-width: 0; }
.who h1 { font-size: 1.15rem; line-height: 1.25; }
.tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.head-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.warn { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-radius: 12px; background: color-mix(in srgb, #b26a00 12%, transparent); color: #9a5c00; font-size: .9rem; }
.drop { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; border-style: dashed; border-width: 2px; transition: border-color .2s, background .2s; }
.drop.dragging { border-color: var(--primary); background: color-mix(in srgb, var(--primary) 6%, var(--surface)); }
.drop > :deep(svg) { color: var(--primary); flex-shrink: 0; }
.drop-text { flex: 1 1 260px; display: flex; flex-direction: column; gap: 4px; font-size: .92rem; min-width: 0; }
.drop-text code { font-size: .85em; padding: 1px 5px; border-radius: 6px; background: var(--surface-2); }
.drop-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.small { font-size: .82rem; }
.jobs { list-style: none; padding: 0; margin: 12px 0 0; display: flex; flex-direction: column; gap: 12px; }
.job { padding: 10px 12px; border: 1px solid var(--border); border-radius: 12px; }
.job-top, .job-bottom { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 12px; min-width: 0; }
.job-top .clip { flex: 1 1 120px; min-width: 0; font-size: .85rem; }
.job-state { font-size: .85rem; font-weight: 600; }
.job.error .job-state { color: #b42323; }
.job.done .job-state { color: #1b7f47; }
.bar { height: 6px; border-radius: 999px; background: var(--surface-2); overflow: hidden; margin: 8px 0; }
.bar span { display: block; height: 100%; border-radius: inherit; background: var(--primary); transition: width .3s; }
.job.done .bar span { background: #1e8e4f; }
.job.error .bar span, .job.paused .bar span { background: #b26a00; }
.job-actions { margin-left: auto; display: flex; gap: 12px; }
.link { background: none; border: 0; padding: 0; color: var(--primary); font: inherit; font-size: .88rem; font-weight: 600; cursor: pointer; }
.link.danger { color: #b42323; }
.mini { min-height: 32px; padding: 0 8px; font-size: .86rem; }
.num-input { width: 62px; }
.title-input { width: 100%; min-width: 140px; }
.thumb { width: 28px; height: 42px; border-radius: 6px; object-fit: cover; background: var(--surface-2); flex-shrink: 0; }
.row-actions { display: flex; align-items: center; gap: 6px; justify-content: flex-end; }
.btn.btn-xs { min-height: 30px; padding: 0 11px; font-size: .82rem; }
.icon-btn { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 9px; border: 1px solid var(--border); background: var(--surface); color: var(--text); cursor: pointer; }
.icon-btn:hover:not([disabled]) { background: var(--surface-2); }
.icon-btn.danger { color: #b42323; }
.icon-btn[disabled] { opacity: .5; cursor: not-allowed; }
.hint { margin-top: 14px; font-size: .84rem; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
html.theme-dark .warn { color: #f2b24c; }
</style>
