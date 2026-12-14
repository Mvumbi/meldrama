/**
 * File d'envoi des vidéos vers Bunny Stream (tableau de bord).
 *
 * - Une vidéo à la fois : toute la connexion sert à l'envoi en cours.
 * - Le fichier part directement du navigateur vers Bunny (protocole TUS) : rien ne transite par le site.
 * - Coupure réseau : reprise automatique là où l'envoi s'était arrêté.
 * - Page rechargée : choisir à nouveau le même fichier pour le même épisode reprend l'envoi.
 * - La clé Bunny ne quitte jamais le serveur : Django donne une autorisation pour UNE vidéo, qui expire.
 */
import type { Upload } from 'tus-js-client'

export type JobState = 'waiting' | 'preparing' | 'uploading' | 'paused' | 'done' | 'error' | 'cancelled'

export interface UploadJob {
  id: string
  episodeId: number
  label: string
  fileName: string
  size: number
  sent: number
  speed: number
  state: JobState
  error: string
}

interface Credentials {
  endpoint: string
  library_id: string
  video_id: string
  signature: string
  expires: number
  title: string
}

interface SavedUpload extends Credentials {
  name: string
  fileSize: number
  modified: number
}

export interface AdminEpisode {
  id: number; number: number; title: string; status: string; status_label: string; is_published: boolean
  duration_seconds: number; encode_progress: number; has_video: boolean; video_source: string | null
  source_filename: string; thumbnail: string | null; view_count: number; video_updated_at: string | null; created_at: string
}

const STORE_PREFIX = 'md-upload:'
const RETRY_DELAYS = [0, 2000, 5000, 10_000, 20_000, 30_000, 60_000, 60_000, 120_000, 120_000]

const jobs = ref<UploadJob[]>([])
const files = new Map<string, File>()
const uploads = new Map<string, Upload>()
// Fin de l'envoi en cours (succès, erreur ou annulation) : libère la file pour la vidéo suivante.
const finishers = new Map<string, () => void>()
const listeners = new Set<(episode: AdminEpisode) => void>()
let running = false
let unloadGuard = false

function storageKey(episodeId: number) {
  return `${STORE_PREFIX}${episodeId}`
}

function readSaved(episodeId: number, file: File): Credentials | null {
  try {
    const raw = localStorage.getItem(storageKey(episodeId))
    if (!raw) return null
    const saved = JSON.parse(raw) as SavedUpload
    const sameFile = saved.name === file.name && saved.fileSize === file.size && saved.modified === file.lastModified
    // Marge de 10 minutes : inutile de reprendre avec une autorisation sur le point d'expirer.
    if (!sameFile || saved.expires * 1000 < Date.now() + 10 * 60_000) return null
    return saved
  } catch {
    return null
  }
}

function save(episodeId: number, file: File, creds: Credentials) {
  try {
    const data: SavedUpload = { ...creds, name: file.name, fileSize: file.size, modified: file.lastModified }
    localStorage.setItem(storageKey(episodeId), JSON.stringify(data))
  } catch { /* stockage indisponible : la reprise après rechargement ne sera pas possible */ }
}

function forget(episodeId: number) {
  try { localStorage.removeItem(storageKey(episodeId)) } catch { /* ignoré */ }
}

function notify(episode: AdminEpisode) {
  for (const fn of listeners) fn(episode)
}

function protectUnload(on: boolean) {
  if (!import.meta.client || on === unloadGuard) return
  unloadGuard = on
  if (on) window.addEventListener('beforeunload', onBeforeUnload)
  else window.removeEventListener('beforeunload', onBeforeUnload)
}

function onBeforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = ''
}

function active() {
  return jobs.value.some((j) => ['waiting', 'preparing', 'uploading', 'paused'].includes(j.state))
}

export function useVideoUploads() {
  const api = useApi()

  async function credentialsFor(job: UploadJob, file: File, episode: AdminEpisode | null): Promise<Credentials> {
    // Reprise : même épisode, même fichier, envoi interrompu et autorisation encore valable.
    const saved = episode?.status === 'uploading' ? readSaved(job.episodeId, file) : null
    if (saved) return saved
    const res = await api<{ episode: AdminEpisode; upload: Credentials }>(`admin/episodes/${job.episodeId}/upload`, {
      method: 'POST',
      body: { filename: file.name, size: file.size, content_type: file.type || 'video/mp4' },
    })
    save(job.episodeId, file, res.upload)
    notify(res.episode)
    return res.upload
  }

  async function runJob(job: UploadJob) {
    const file = files.get(job.id)
    if (!file) { job.state = 'error'; job.error = 'Fichier introuvable, choisissez-le à nouveau.'; return }
    job.state = 'preparing'
    job.error = ''
    let creds: Credentials
    try {
      const episode = await api<AdminEpisode>(`admin/episodes/${job.episodeId}`)
      creds = await credentialsFor(job, file, episode)
    } catch (e) {
      job.state = 'error'
      job.error = (e as Error).message
      return
    }

    const { Upload } = await import('tus-js-client')
    await new Promise<void>((done) => {
      const resolve = () => { finishers.delete(job.id); done() }
      finishers.set(job.id, resolve)
      let lastBytes = 0
      let lastTime = performance.now()
      const upload = new Upload(file, {
        endpoint: creds.endpoint,
        retryDelays: RETRY_DELAYS,
        chunkSize: 32 * 1024 * 1024,
        removeFingerprintOnSuccess: true,
        // Empreinte liée à la vidéo Bunny : jamais de reprise sur la vidéo d'un autre épisode.
        fingerprint: async () => ['meldrama', creds.video_id, file.name, file.size, file.lastModified].join(':'),
        headers: {
          AuthorizationSignature: creds.signature,
          AuthorizationExpire: String(creds.expires),
          VideoId: creds.video_id,
          LibraryId: creds.library_id,
        },
        metadata: { filetype: file.type || 'video/mp4', title: creds.title },
        onProgress(sent, total) {
          job.sent = sent
          job.size = total
          const now = performance.now()
          if (now - lastTime >= 1000) {
            job.speed = Math.max(0, (sent - lastBytes) / ((now - lastTime) / 1000))
            lastBytes = sent
            lastTime = now
          }
        },
        onError(error) {
          const status = (error as { originalResponse?: { getStatus(): number } }).originalResponse?.getStatus?.() || 0
          job.state = 'error'
          job.error = status === 401 || status === 403
            ? 'Autorisation d\'envoi expirée. Cliquez sur « Réessayer ».'
            : 'L\'envoi a été interrompu. Vérifiez la connexion puis cliquez sur « Reprendre ».'
          if (status === 401 || status === 403) forget(job.episodeId)
          uploads.delete(job.id)
          resolve()
        },
        async onSuccess() {
          job.sent = job.size
          job.state = 'done'
          uploads.delete(job.id)
          files.delete(job.id)
          forget(job.episodeId)
          try {
            notify(await api<AdminEpisode>(`admin/episodes/${job.episodeId}/refresh`, { method: 'POST', body: {} }))
          } catch { /* le suivi de l'encodage reprendra au prochain actualiser */ }
          resolve()
        },
      })
      uploads.set(job.id, upload)
      job.state = 'uploading'
      upload.findPreviousUploads().then((previous) => {
        if (previous[0]) upload.resumeFromPreviousUpload(previous[0])
        upload.start()
      }).catch(() => upload.start())
    })
  }

  async function pump() {
    if (running) return
    running = true
    protectUnload(true)
    try {
      let next: UploadJob | undefined
      while ((next = jobs.value.find((j) => j.state === 'waiting'))) await runJob(next)
    } finally {
      running = false
      protectUnload(active())
    }
  }

  /** Ajoute une vidéo à la file. Si l'épisode a déjà un envoi en cours, il est remplacé. */
  function enqueue(episodeId: number, file: File, label: string) {
    const existing = jobs.value.find((j) => j.episodeId === episodeId && j.state !== 'done' && j.state !== 'cancelled')
    if (existing && (existing.state === 'uploading' || existing.state === 'preparing')) return false
    if (existing) remove(existing.id)
    const id = `${episodeId}-${Date.now()}`
    files.set(id, file)
    jobs.value.push({
      id, episodeId, label, fileName: file.name, size: file.size, sent: 0, speed: 0, state: 'waiting', error: '',
    })
    pump()
    return true
  }

  function pause(id: string) {
    const job = jobs.value.find((j) => j.id === id)
    const upload = uploads.get(id)
    if (!job || !upload) return
    upload.abort()
    job.state = 'paused'
    job.speed = 0
  }

  function resume(id: string) {
    const job = jobs.value.find((j) => j.id === id)
    if (!job) return
    const upload = uploads.get(id)
    if (job.state === 'paused' && upload) {
      job.state = 'uploading'
      upload.start()
      return
    }
    if (job.state === 'error') {
      job.state = 'waiting'
      pump()
    }
  }

  async function cancel(id: string) {
    const job = jobs.value.find((j) => j.id === id)
    if (!job) return
    const upload = uploads.get(id)
    if (upload) await upload.abort(true).catch(() => undefined)
    uploads.delete(id)
    files.delete(id)
    forget(job.episodeId)
    finishers.get(id)?.()
    const wasStarted = job.state !== 'waiting'
    job.state = 'cancelled'
    if (wasStarted) {
      try {
        notify(await api<AdminEpisode>(`admin/episodes/${job.episodeId}/upload-failed`, { method: 'POST', body: {} }))
      } catch { /* ignoré */ }
    }
    protectUnload(active())
  }

  function remove(id: string) {
    files.delete(id)
    uploads.delete(id)
    jobs.value = jobs.value.filter((j) => j.id !== id)
  }

  function clearFinished() {
    jobs.value = jobs.value.filter((j) => !['done', 'cancelled'].includes(j.state))
  }

  function jobFor(episodeId: number) {
    return [...jobs.value].reverse().find((j) => j.episodeId === episodeId && j.state !== 'cancelled')
  }

  function onEpisodeUpdate(fn: (episode: AdminEpisode) => void) {
    listeners.add(fn)
    onBeforeUnmount(() => listeners.delete(fn))
  }

  return { jobs, enqueue, pause, resume, cancel, remove, clearFinished, jobFor, onEpisodeUpdate, active }
}
