<script setup lang="ts">
import type Hls from 'hls.js'
import type { Episode, Playback, SeriesDetail } from '~/utils/types'

/**
 * Lecteur vertical. L'accès à chaque épisode est décidé par le serveur : l'adresse de lecture
 * n'est donnée que si l'épisode est gratuit ou si l'abonnement est actif (sinon cadenas).
 */
// Ordinateur : page façon plateforme (lecteur + liste des épisodes + infos).
// Mobile : lecteur vertical plein écran (glisser pour changer d'épisode).
definePageMeta({ key: (r) => `player-${String(r.params.slug)}` })

const route = useRoute()
const router = useRouter()
const api = useApi()
const auth = useAuth()
const library = useLibrary()
const toast = useToast()
const nuxtApp = useNuxtApp()

const slug = String(route.params.slug || '').slice(0, 170)
const detail = ref<SeriesDetail | null>(null)
const loadError = ref('')
const index = ref(Math.max(0, (Number.parseInt(String(route.params.numero), 10) || 1) - 1))

const video = ref<HTMLVideoElement | null>(null)
const stage = ref<HTMLElement | null>(null)
const screen = ref<HTMLElement | null>(null)
let hls: Hls | null = null
let HlsClass: typeof Hls | null = null

const state = reactive({
  preparing: false,
  locked: '' as '' | 'LOGIN_REQUIRED' | 'SUBSCRIPTION_REQUIRED',
  error: '',
  playing: false,
  buffering: false,
  needsTap: false,
  current: 0,
  duration: 0,
  controls: true,
  muted: false,
  fullscreen: false,
  showEpisodes: false,
  showShare: false,
  celebrate: false,
  seekHint: '' as string,
  seekRight: true,
})
let hideTimer: ReturnType<typeof setTimeout> | undefined
let hintTimer: ReturnType<typeof setTimeout> | undefined
let recoveries = 0
let resumeAt = 0
let prepareId = 0

// ---- Vues : comptées par le serveur après un vrai visionnage (robots et abus exclus côté serveur).
const VIEW_MIN_SECONDS = 10
let viewToken = ''
let viewEpisodeId = 0
let viewSent = false
let watchedSeconds = 0
let lastTick = 0
const automated = import.meta.client && Boolean((navigator as Navigator & { webdriver?: boolean }).webdriver)

function resetViewTracking(token = '', episodeId = 0) {
  viewToken = token
  viewEpisodeId = episodeId
  viewSent = false
  watchedSeconds = 0
  lastTick = 0
}

async function sendView() {
  if (viewSent || !viewToken || automated) return
  viewSent = true
  try {
    const res = await api<{ counted: boolean; views: number }>(`catalog/episodes/${viewEpisodeId}/view`, {
      method: 'POST',
      body: { token: viewToken, platform: 'web', watched_seconds: Math.round(watchedSeconds) },
    })
    const ep = detail.value?.episodes.find((e) => e.id === viewEpisodeId)
    if (ep) ep.view_count = res.views
    if (res.counted && detail.value) detail.value.view_count = (detail.value.view_count || 0) + 1
  } catch {
    // Silencieux : une vue manquée n'empêche jamais la lecture.
  }
}

/** Compte uniquement le temps réellement regardé (pas les sauts dans la barre de progression). */
function trackWatch(currentTime: number, playing: boolean) {
  if (!playing || viewSent) {
    lastTick = currentTime
    return
  }
  const delta = currentTime - lastTick
  if (delta > 0 && delta < 1.5) watchedSeconds += delta
  lastTick = currentTime
  const needed = Math.min(VIEW_MIN_SECONDS, Math.max(3, (state.duration || VIEW_MIN_SECONDS * 2) / 2))
  if (watchedSeconds >= needed) sendView()
}

const episode = computed<Episode | undefined>(() => detail.value?.episodes[index.value])
const isDesktop = ref<boolean | null>(null)
const RANGE = 50
const range = ref(0)
const ranges = computed(() => {
  const total = detail.value?.episodes.length ?? 0
  return Array.from({ length: Math.ceil(total / RANGE) }, (_, i) => ({ from: i * RANGE + 1, to: Math.min(total, (i + 1) * RANGE) }))
})
const rangeEpisodes = computed(() => detail.value?.episodes.slice(range.value * RANGE, (range.value + 1) * RANGE) ?? [])
const showAllThumbs = ref(false)
const thumbEpisodes = computed(() => {
  const eps = detail.value?.episodes ?? []
  return showAllThumbs.value ? eps : eps.slice(0, 18)
})
const mainCategory = computed(() => detail.value?.categories[0])
watch(index, (i) => { range.value = Math.floor(i / RANGE) })
const progress = computed(() => (state.duration ? (state.current / state.duration) * 100 : 0))

useSeoMeta({ title: () => (detail.value ? `${detail.value.title} · Épisode ${index.value + 1}` : 'Lecture'), robots: 'noindex' })

// ---------------------------------------------------------------- Chargement
async function loadDetail() {
  try {
    detail.value = await api<SeriesDetail>(`catalog/series/${slug}`)
    if (index.value >= detail.value.episodes.length) index.value = 0
    await prepare()
  } catch (e) {
    loadError.value = (e as ApiError).message
  }
}

function destroyPlayer() {
  if (hls) {
    hls.destroy()
    hls = null
  }
  const v = video.value
  if (v) {
    v.pause()
    v.removeAttribute('src')
    v.load()
  }
}

async function prepare(startAt = 0) {
  const ep = episode.value
  if (!ep) return
  const id = ++prepareId
  destroyPlayer()
  Object.assign(state, { preparing: true, locked: '', error: '', current: startAt, duration: ep.duration_seconds || 0, needsTap: false, buffering: false })
  try {
    // Le serveur décide : adresse de lecture ou refus (connexion / abonnement).
    const playback = await api<Playback>(`catalog/episodes/${ep.id}/play`)
    if (id !== prepareId) return
    resetViewTracking(playback.view_token || '', ep.id)
    await attach(playback.hls_url, startAt)
    library.recordWatch(detail.value!, ep.number)
  } catch (e) {
    if (id !== prepareId) return
    const err = e as ApiError
    if (err.code === 'LOGIN_REQUIRED' || err.code === 'SUBSCRIPTION_REQUIRED') state.locked = err.code
    else state.error = err.message || 'Impossible de lire cet épisode.'
  } finally {
    if (id === prepareId) state.preparing = false
  }
}

async function attach(url: string, startAt: number) {
  const v = video.value
  if (!v) return
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new ApiError('Adresse vidéo invalide.')
  }
  v.muted = state.muted
  const isHls = parsed.pathname.toLowerCase().endsWith('.m3u8')
  if (isHls && !v.canPlayType('application/vnd.apple.mpegurl')) {
    if (!HlsClass) HlsClass = (await import('hls.js')).default
    if (!HlsClass.isSupported()) throw new ApiError('Ton navigateur ne peut pas lire cette vidéo.')
    hls = new HlsClass({ enableWorker: true, maxBufferLength: 30, backBufferLength: 30, startPosition: startAt || -1 })
    hls.on(HlsClass.Events.ERROR, (_event, data) => {
      if (!data.fatal || !hls) return
      if (data.type === HlsClass!.ErrorTypes.MEDIA_ERROR && recoveries < 3) {
        recoveries++
        hls.recoverMediaError()
      } else if (data.type === HlsClass!.ErrorTypes.NETWORK_ERROR && recoveries < 3) {
        recoveries++
        setTimeout(() => hls?.startLoad(), 800 * recoveries)
      } else {
        resumeAt = state.current
        state.error = 'La lecture a été interrompue. Vérifie ta connexion.'
      }
    })
    hls.loadSource(parsed.toString())
    hls.attachMedia(v)
  } else {
    v.src = parsed.toString()
    if (startAt) v.currentTime = startAt
  }
  await play()
}

async function play() {
  const v = video.value
  if (!v) return
  try {
    await v.play()
    state.needsTap = false
  } catch {
    // Lecture automatique bloquée par le navigateur : un appui suffit.
    state.needsTap = true
  }
}

// ---------------------------------------------------------------- Événements vidéo
function onTime() {
  const v = video.value
  if (!v) return
  state.current = v.currentTime
  if (Number.isFinite(v.duration) && v.duration > 0) state.duration = v.duration
  trackWatch(v.currentTime, !v.paused && !v.seeking)
  if (v.currentTime > resumeAt + 5) recoveries = 0
}
function onEnded() {
  next(true)
}
function onVideoError() {
  if (hls) return // géré par hls.js
  resumeAt = state.current
  state.error = 'La lecture a été interrompue. Vérifie ta connexion.'
}

// ---------------------------------------------------------------- Commandes
function showControls() {
  state.controls = true
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => { if (state.playing) state.controls = false }, 3000)
}
function togglePlay() {
  const v = video.value
  if (!v) return
  if (v.paused) play()
  else v.pause()
  showControls()
}
function seek(delta: number, hint = false) {
  const v = video.value
  if (!v) return
  const target = Math.min(Math.max(0, v.currentTime + delta), (state.duration || v.duration || 0) - 0.2)
  v.currentTime = Math.max(0, target)
  state.current = v.currentTime
  if (hint) {
    state.seekRight = delta > 0
    state.seekHint = `${delta > 0 ? '+' : '−'}${Math.abs(delta)} s`
    clearTimeout(hintTimer)
    hintTimer = setTimeout(() => { state.seekHint = '' }, 650)
  } else showControls()
}
function onScrub(event: Event) {
  const v = video.value
  const value = Number((event.target as HTMLInputElement).value)
  if (v && Number.isFinite(value)) v.currentTime = value
  showControls()
}
function toggleMute() {
  state.muted = !state.muted
  if (video.value) video.value.muted = state.muted
  try { localStorage.setItem('md_muted', state.muted ? '1' : '0') } catch { /* privé */ }
  showControls()
}
async function toggleFullscreen() {
  const el = screen.value
  if (!el) return
  try {
    if (!document.fullscreenElement) {
      await el.requestFullscreen({ navigationUI: 'hide' })
      // Rotation en paysage quand le navigateur le permet (mobile).
      const orientation = screen.value && (window.screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })
      await orientation?.lock?.('landscape').catch(() => {})
    } else {
      window.screen.orientation?.unlock?.()
      await document.exitFullscreen()
    }
  } catch {
    toast.show('Le plein écran n’est pas disponible sur ce navigateur.', 'error')
  }
}
function onFullscreenChange() {
  state.fullscreen = Boolean(document.fullscreenElement)
}

let lastTap = 0
function onStageTap(event: MouseEvent | PointerEvent) {
  if (isDesktop.value) {
    // Ordinateur : clic = lecture/pause, double-clic sur les côtés = ±10 s.
    const now = Date.now()
    const rect = stage.value?.getBoundingClientRect()
    if (now - lastTap < 300 && rect) {
      const x = event.clientX - rect.left
      if (x < rect.width * 0.35) seek(-10, true)
      else if (x > rect.width * 0.65) seek(10, true)
      else toggleFullscreen()
      lastTap = 0
      return
    }
    lastTap = now
    setTimeout(() => { if (lastTap === now) togglePlay() }, 250)
    return
  }
  const now = Date.now()
  const rect = stage.value?.getBoundingClientRect()
  if (now - lastTap < 300 && rect) {
    const x = event.clientX - rect.left
    if (x < rect.width * 0.4) seek(-10, true)
    else if (x > rect.width * 0.6) seek(10, true)
    else togglePlay()
    lastTap = 0
    return
  }
  lastTap = now
  setTimeout(() => {
    if (lastTap === now) {
      if (state.controls && state.playing) state.controls = false
      else showControls()
    }
  }, 280)
}

// ---------------------------------------------------------------- Épisodes
// Transition façon application : l'épisode actuel monte et disparaît pendant que le suivant
// sort du bas. Les deux bougent en même temps (≈ 0,45 s) et le chargement du suivant démarre
// tout de suite, sans attendre la fin de l'animation.
const SWAP_DURATION = 0.45
let ghost: HTMLElement | null = null

function removeGhost() {
  const gsap = nuxtApp.$gsap as typeof import('gsap').gsap | undefined
  if (ghost) {
    gsap?.killTweensOf(ghost)
    ghost.remove()
    ghost = null
  }
}

/** Copie figée de l'épisode qui s'en va (dernière image de la vidéo, sinon la vignette). */
function makeGhost(fallbackImage: string | null): HTMLElement | null {
  const s = stage.value
  const parent = s?.parentElement
  if (!s || !parent) return null
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  Object.assign(el.style, {
    position: 'absolute',
    left: `${s.offsetLeft}px`,
    top: `${s.offsetTop}px`,
    width: `${s.offsetWidth}px`,
    height: `${s.offsetHeight}px`,
    zIndex: '9',
    overflow: 'hidden',
    pointerEvents: 'none',
    background: '#000',
  })
  const v = video.value
  let drawn = false
  if (v && v.readyState >= 2 && v.videoWidth > 0 && !state.locked) {
    const canvas = document.createElement('canvas')
    canvas.width = v.videoWidth
    canvas.height = v.videoHeight
    try {
      canvas.getContext('2d')?.drawImage(v, 0, 0)
      drawn = true
    } catch { /* image indisponible */ }
    if (drawn) {
      Object.assign(canvas.style, { width: '100%', height: '100%', display: 'block', objectFit: getComputedStyle(v).objectFit || 'contain' })
      el.appendChild(canvas)
    }
  }
  if (!drawn && fallbackImage) {
    const img = document.createElement('img')
    img.src = fallbackImage
    img.alt = ''
    Object.assign(img.style, { width: '100%', height: '100%', objectFit: 'cover', display: 'block' })
    el.appendChild(img)
  }
  parent.appendChild(el)
  return el
}

function goTo(target: number, direction: 1 | -1 = 1) {
  const eps = detail.value?.episodes
  if (!eps || target < 0 || target >= eps.length || target === index.value) return
  state.showEpisodes = false
  const gsap = nuxtApp.$gsap as typeof import('gsap').gsap | undefined
  const el = stage.value
  const animate = !!gsap && !!el && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

  removeGhost()
  if (animate) {
    gsap!.killTweensOf(el!)
    ghost = makeGhost(eps[index.value]?.thumbnail || detail.value?.cover_vertical || null)
  }

  index.value = target
  router.replace({ params: { slug, numero: String(target + 1) } })
  resumeAt = 0
  recoveries = 0
  if (isDesktop.value) window.scrollTo({ top: 0, behavior: 'smooth' })
  // Le chargement part immédiatement ; l'animation se joue pendant ce temps.
  void prepare()

  if (!animate) return
  const ease = 'power3.inOut'
  if (ghost) {
    const g = ghost
    gsap!.to(g, {
      yPercent: -100 * direction,
      scale: 0.94,
      autoAlpha: 0.35,
      duration: SWAP_DURATION,
      ease,
      onComplete: () => { if (ghost === g) removeGhost() },
    })
  }
  gsap!.fromTo(el!,
    { yPercent: 100 * direction },
    { yPercent: 0, duration: SWAP_DURATION, ease, clearProps: 'transform' })
}
function next(auto = false) {
  const eps = detail.value?.episodes ?? []
  if (index.value + 1 < eps.length) goTo(index.value + 1, 1)
  else if (auto && detail.value) {
    library.markCompleted(detail.value, eps.length)
    state.celebrate = true
  }
}
function prev() { goTo(index.value - 1, -1) }

// Glisser vers le haut / le bas (mobile) pour changer d'épisode.
let touchY = 0
let touchX = 0
function onTouchStart(e: TouchEvent) {
  touchY = e.touches[0]?.clientY ?? 0
  touchX = e.touches[0]?.clientX ?? 0
}
function onTouchEnd(e: TouchEvent) {
  if (isDesktop.value) return
  const dy = (e.changedTouches[0]?.clientY ?? 0) - touchY
  const dx = (e.changedTouches[0]?.clientX ?? 0) - touchX
  if (Math.abs(dy) > 70 && Math.abs(dy) > Math.abs(dx) * 1.5 && !state.showEpisodes) {
    if (dy < 0) next()
    else prev()
  }
}

function onKey(e: KeyboardEvent) {
  const target = e.target as HTMLElement
  if (target?.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range') return
  switch (e.key) {
    case ' ': case 'k': e.preventDefault(); togglePlay(); break
    case 'ArrowRight': e.preventDefault(); seek(10, true); break
    case 'ArrowLeft': e.preventDefault(); seek(-10, true); break
    case 'ArrowDown': if (!isDesktop.value) { e.preventDefault(); next() } break
    case 'ArrowUp': if (!isDesktop.value) { e.preventDefault(); prev() } break
    case 'n': next(); break
    case 'p': prev(); break
    case 'm': toggleMute(); break
    case 'f': toggleFullscreen(); break
    case 'Escape': state.showEpisodes = false; state.showShare = false; break
  }
}

// ---------------------------------------------------------------- Déblocage
async function unlock() {
  const here = `/regarder/${slug}/${index.value + 1}`
  if (!auth.isLoggedIn.value) return navigateTo(`/connexion?redirect=${encodeURIComponent(here)}`)
  return navigateTo(`/premium?serie=${encodeURIComponent(slug)}&retour=${encodeURIComponent(here)}`)
}
watch(auth.version, () => {
  if (state.locked) prepare()
})

function onCelebration(action: 'discover' | 'replay' | 'close') {
  state.celebrate = false
  if (action === 'discover') navigateTo(`/serie/${slug}`)
  else if (action === 'replay') goTo(0, -1)
}

let media: MediaQueryList | undefined
function onMediaChange() {
  const desktop = Boolean(media?.matches)
  if (desktop === isDesktop.value) return
  const resumeTime = state.current
  isDesktop.value = desktop
  document.body.style.overflow = desktop ? '' : 'hidden'
  // Le lecteur change de place : on reprend au même moment.
  if (detail.value) nextTick(() => prepare(resumeTime))
}

// ---------------------------------------------------------------- Filigrane anti-enregistrement
// Email masqué + numéro de compte, déplacé toutes les 20 s à un endroit aléatoire de l'image.
const watermark = computed(() => {
  const u = auth.user.value
  if (!u?.email) return ''
  const [name = '', domain = ''] = u.email.split('@')
  return `${name.slice(0, 2)}•••@${domain} · #${u.id}`
})
const watermarkPos = ref<Record<string, string>>({ top: '18%', left: '12%' })
let watermarkTimer: ReturnType<typeof setInterval> | undefined
function moveWatermark() {
  watermarkPos.value = { top: `${8 + Math.random() * 74}%`, left: `${4 + Math.random() * 52}%` }
}
// Raccourcis d'enregistrement de page (Ctrl+S / Cmd+S) désactivés sur le lecteur.
function blockSave(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) e.preventDefault()
}

onMounted(() => {
  moveWatermark()
  watermarkTimer = setInterval(moveWatermark, 20000)
  document.addEventListener('keydown', blockSave)
  try { state.muted = localStorage.getItem('md_muted') === '1' } catch { /* privé */ }
  media = window.matchMedia('(min-width: 1024px)')
  isDesktop.value = media.matches
  document.body.style.overflow = isDesktop.value ? '' : 'hidden'
  media.addEventListener('change', onMediaChange)
  document.addEventListener('keydown', onKey)
  document.addEventListener('fullscreenchange', onFullscreenChange)
  nextTick(loadDetail)
})
onBeforeUnmount(() => {
  clearInterval(watermarkTimer)
  document.removeEventListener('keydown', blockSave)
  media?.removeEventListener('change', onMediaChange)
  document.body.style.overflow = ''
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  clearTimeout(hideTimer)
  clearTimeout(hintTimer)
  removeGhost()
  destroyPlayer()
})
</script>

<template>
  <div class="watch-root">
    <!-- ============ ORDINATEUR ============ -->
    <div v-if="isDesktop" class="page container watch">
      <nav class="crumbs" aria-label="Fil d'Ariane">
        <NuxtLink to="/">Accueil</NuxtLink>
        <AppIcon name="chevron-right" :size="14" />
        <template v-if="mainCategory">
          <NuxtLink :to="`/categorie/${mainCategory.slug}`">{{ mainCategory.name }}</NuxtLink>
          <AppIcon name="chevron-right" :size="14" />
        </template>
        <NuxtLink :to="`/serie/${slug}`">{{ detail?.title || '…' }}</NuxtLink>
        <AppIcon name="chevron-right" :size="14" />
        <span aria-current="page">Épisode {{ index + 1 }}</span>
      </nav>

      <StateMessage v-if="loadError" icon="refresh" :title="loadError" action="Réessayer" @action="loadError = ''; loadDetail()" />

      <div v-else class="watch-grid">
        <div ref="screen" class="player-box" :class="{ fullscreen: state.fullscreen }">
          <div v-if="detail?.cover_vertical" class="ambient"><img :src="detail.cover_vertical" alt=""></div>
    <div
      ref="stage"
      class="stage"
      @contextmenu.prevent
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <video
        ref="video"
        class="video"
        draggable="false"
        playsinline
        preload="auto"
        disablepictureinpicture
        disableremoteplayback
        controlslist="nodownload noplaybackrate noremoteplayback"
        @play="state.playing = true; showControls()"
        @pause="state.playing = false; state.controls = true"
        @waiting="state.buffering = true"
        @playing="state.buffering = false"
        @canplay="state.buffering = false"
        @timeupdate="onTime"
        @durationchange="onTime"
        @ended="onEnded"
        @error="onVideoError"
      />

      <!-- Filigrane discret (compte du spectateur) qui se déplace : dissuade l'enregistrement et la rediffusion. -->
      <ClientOnly>
        <span v-if="watermark" class="watermark" :style="watermarkPos" aria-hidden="true">{{ watermark }}</span>
      </ClientOnly>

      <!-- Zone de toucher : un appui affiche les commandes, double appui = ±10 s -->
      <div class="tap" @click="onStageTap" />

      <div v-if="state.preparing || (state.buffering && !state.locked)" class="center overlay-center"><BrandLoader :size="76" light /></div>

      <div v-if="state.seekHint" class="seek-hint" :class="{ right: state.seekRight }">{{ state.seekHint }}</div>

      <button v-if="state.needsTap && !state.locked && !state.error" type="button" class="big-play" aria-label="Lire" @click="play()">
        <AppIcon name="play" :size="40" />
      </button>

      <!-- Commandes -->
      <Transition name="fade">
        <div v-show="(state.controls || !state.playing) && !state.locked && !state.error && !state.preparing" class="controls">
          <div class="center-row">
            <button type="button" class="ctrl" aria-label="Reculer de 10 secondes" @click.stop="seek(-10)"><AppIcon name="back10" :size="28" /></button>
            <button type="button" class="ctrl main" :aria-label="state.playing ? 'Pause' : 'Lecture'" @click.stop="togglePlay"><AppIcon :name="state.playing ? 'pause' : 'play'" :size="34" /></button>
            <button type="button" class="ctrl" aria-label="Avancer de 10 secondes" @click.stop="seek(10)"><AppIcon name="fwd10" :size="28" /></button>
          </div>
          <div class="bottom-row" @click.stop>
            <span class="time">{{ formatClock(state.current) }}</span>
            <input
              class="scrub"
              type="range"
              min="0"
              :max="Math.max(1, state.duration)"
              step="0.1"
              :value="state.current"
              :style="{ '--p': `${progress}%` }"
              aria-label="Position dans l’épisode"
              @input="onScrub"
            >
            <span class="time">{{ formatClock(state.duration) }}</span>
            <button type="button" class="bar-btn desk-only" :aria-label="state.muted ? 'Activer le son' : 'Couper le son'" @click="toggleMute">
              <AppIcon :name="state.muted ? 'mute' : 'volume'" :size="20" />
            </button>
            <button type="button" class="bar-btn desk-only" :aria-label="state.fullscreen ? 'Quitter le plein écran' : 'Plein écran'" @click="toggleFullscreen">
              <AppIcon :name="state.fullscreen ? 'shrink' : 'expand'" :size="20" />
            </button>
          </div>
        </div>
      </Transition>
      <div v-show="!state.controls && state.playing" class="thin-progress"><i :style="{ width: `${progress}%` }" /></div>

      <!-- Actions latérales -->
      <div v-if="detail" class="side" @click.stop>
        <button type="button" class="side-btn" :aria-label="state.muted ? 'Activer le son' : 'Couper le son'" @click="toggleMute">
          <AppIcon :name="state.muted ? 'mute' : 'volume'" />
        </button>
        <button type="button" class="side-btn" :aria-label="state.fullscreen ? 'Quitter le plein écran' : 'Plein écran (rotation)'" @click="toggleFullscreen">
          <AppIcon :name="state.fullscreen ? 'shrink' : 'rotate'" />
        </button>
        <button type="button" class="side-btn" :class="{ on: library.isFavorite(slug) }" aria-label="Ma liste" @click="library.toggleFavorite(detail)">
          <AppIcon name="heart" />
        </button>
        <button type="button" class="side-btn" aria-label="Épisodes" @click="state.showEpisodes = true"><AppIcon name="grid" /></button>
        <button type="button" class="side-btn" aria-label="Partager" @click="state.showShare = true"><AppIcon name="share" /></button>
      </div>

      <!-- Épisode bloqué : décision du serveur -->
      <div v-if="state.locked" class="locked">
        <div class="lock-icon"><AppIcon name="lock" :size="34" /></div>
        <h2>L’épisode {{ index + 1 }} t’attend</h2>
        <p>{{ state.locked === 'LOGIN_REQUIRED' ? 'Connecte-toi pour continuer à regarder.' : 'Abonne-toi pour découvrir la suite et toutes les séries MelDrama.' }}</p>
        <button type="button" class="btn btn-primary" @click="unlock">
          <AppIcon :name="state.locked === 'LOGIN_REQUIRED' ? 'user' : 'crown'" :size="18" />
          {{ state.locked === 'LOGIN_REQUIRED' ? 'Se connecter' : 'Débloquer maintenant' }}
        </button>
      </div>

      <div v-if="state.error && !state.locked" class="locked">
        <AppIcon name="info" :size="34" />
        <p>{{ state.error }}</p>
        <button type="button" class="btn btn-ghost" @click="prepare(resumeAt)">Réessayer</button>
      </div>
    </div>

        </div>

        <aside class="ep-panel" aria-label="Épisodes">
          <header class="ep-head">
            <h2>Épisodes <span class="faint">({{ index + 1 }}/{{ detail?.episodes.length || 0 }})</span></h2>
            <div v-if="ranges.length > 1" class="ranges">
              <button v-for="(r, i) in ranges" :key="i" type="button" :class="{ on: range === i }" @click="range = i">{{ r.from }}-{{ r.to }}</button>
            </div>
          </header>
          <div class="ep-grid-d">
            <button
              v-for="ep in rangeEpisodes"
              :key="ep.id"
              type="button"
              class="ep-d"
              :class="{ current: ep.number === index + 1, locked: ep.is_locked }"
              :aria-label="`Épisode ${ep.number}${ep.is_locked ? ' (verrouillé)' : ''}`"
              :aria-current="ep.number === index + 1 ? 'true' : undefined"
              @click="goTo(ep.number - 1, ep.number - 1 > index ? 1 : -1)"
            >
              {{ ep.number }}
              <span v-if="ep.number === index + 1" class="eq" :class="{ paused: !state.playing }"><i /><i /><i /></span>
              <AppIcon v-else-if="ep.is_locked" name="lock" :size="11" class="ep-lock-d" />
            </button>
          </div>
        </aside>
      </div>

      <section v-if="detail" class="info">
        <h1>{{ detail.title }} <span class="ep-label">· Épisode {{ index + 1 }}</span></h1>
        <p class="faint meta">
          {{ detail.episodes.length }} épisodes · {{ episode?.is_free ? 'Épisode gratuit' : 'Inclus dans Premium' }}
          <template v-if="episode?.view_count"> · <AppIcon name="eye" :size="15" class="eye" /> {{ viewsLabel(episode.view_count) }} pour cet épisode</template>
          <template v-if="detail.view_count"> · {{ viewsLabel(detail.view_count) }} au total</template>
        </p>
        <p class="synopsis">{{ detail.synopsis }}</p>
        <div class="info-row">
          <span class="row-label">Genres :</span>
          <NuxtLink v-for="c in detail.categories" :key="c.id" :to="`/categorie/${c.slug}`" class="genre">{{ c.name }} <AppIcon name="chevron-right" :size="12" /></NuxtLink>
        </div>
        <div class="info-row actions-row">
          <button type="button" class="btn btn-ghost btn-sm" :class="{ fav: library.isFavorite(slug) }" @click="library.toggleFavorite(detail)">
            <AppIcon name="heart" :size="16" /> {{ library.isFavorite(slug) ? 'Dans ma liste' : 'Ajouter à ma liste' }}
          </button>
          <NuxtLink :to="`/serie/${slug}`" class="btn btn-ghost btn-sm"><AppIcon name="info" :size="16" /> Fiche de la série</NuxtLink>
        </div>
        <div class="info-row share-row">
          <span class="row-label">Partager :</span>
          <ShareButtons :series="detail" />
        </div>
      </section>

      <section v-if="detail" class="section">
        <div class="section-head"><h2>Épisodes de la série</h2></div>
        <div class="thumbs">
          <button
            v-for="ep in thumbEpisodes"
            :key="ep.id"
            type="button"
            class="thumb-card"
            :class="{ current: ep.number === index + 1 }"
            @click="goTo(ep.number - 1, ep.number - 1 > index ? 1 : -1)"
          >
            <span class="thumb-img">
              <img v-if="ep.thumbnail || detail.cover_vertical" :src="ep.thumbnail || detail.cover_vertical || ''" alt="" loading="lazy">
              <span v-if="ep.is_locked" class="thumb-lock"><AppIcon name="lock" :size="20" /></span>
              <span v-else-if="ep.number === index + 1" class="thumb-now"><AppIcon name="play" :size="16" /></span>
            </span>
            <span class="thumb-text">
              <b>{{ detail.title }}</b>
              <span class="faint">ÉP. {{ ep.number }}<template v-if="ep.is_free"> · Gratuit</template></span>
            </span>
          </button>
        </div>
        <button v-if="detail.episodes.length > 18" type="button" class="btn btn-ghost show-all" @click="showAllThumbs = !showAllThumbs">
          {{ showAllThumbs ? 'Voir moins' : `Voir les ${detail.episodes.length} épisodes` }}
        </button>
      </section>

      <SeriesRail v-if="detail?.related.length" title="Recommandé pour toi" :series="detail.related" :rows="1" to="/explorer" />
    </div>

    <!-- ============ MOBILE : lecteur vertical plein écran ============ -->
    <div v-else-if="isDesktop === false" ref="screen" class="screen" :class="{ fullscreen: state.fullscreen }">
      <div v-if="detail?.cover_vertical" class="ambient"><img :src="detail.cover_vertical" alt=""></div>

      <div class="topbar">
        <NuxtLink :to="`/serie/${slug}`" class="round" aria-label="Retour à la série"><AppIcon name="arrow-left" :size="20" /></NuxtLink>
        <div v-if="detail" class="top-title">
          <b>{{ detail.title }}</b>
          <span>Épisode {{ index + 1 }} / {{ detail.episodes.length }}</span>
        </div>
      </div>

      <div v-if="loadError" class="center fill">
        <StateMessage icon="refresh" :title="loadError" action="Réessayer" @action="loadError = ''; loadDetail()" />
      </div>
    <div
      v-else
      ref="stage"
      class="stage"
      @contextmenu.prevent
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <video
        ref="video"
        class="video"
        draggable="false"
        playsinline
        preload="auto"
        disablepictureinpicture
        disableremoteplayback
        controlslist="nodownload noplaybackrate noremoteplayback"
        @play="state.playing = true; showControls()"
        @pause="state.playing = false; state.controls = true"
        @waiting="state.buffering = true"
        @playing="state.buffering = false"
        @canplay="state.buffering = false"
        @timeupdate="onTime"
        @durationchange="onTime"
        @ended="onEnded"
        @error="onVideoError"
      />

      <!-- Filigrane discret (compte du spectateur) qui se déplace : dissuade l'enregistrement et la rediffusion. -->
      <ClientOnly>
        <span v-if="watermark" class="watermark" :style="watermarkPos" aria-hidden="true">{{ watermark }}</span>
      </ClientOnly>

      <!-- Zone de toucher : un appui affiche les commandes, double appui = ±10 s -->
      <div class="tap" @click="onStageTap" />

      <div v-if="state.preparing || (state.buffering && !state.locked)" class="center overlay-center"><BrandLoader :size="76" light /></div>

      <div v-if="state.seekHint" class="seek-hint" :class="{ right: state.seekRight }">{{ state.seekHint }}</div>

      <button v-if="state.needsTap && !state.locked && !state.error" type="button" class="big-play" aria-label="Lire" @click="play()">
        <AppIcon name="play" :size="40" />
      </button>

      <!-- Commandes -->
      <Transition name="fade">
        <div v-show="(state.controls || !state.playing) && !state.locked && !state.error && !state.preparing" class="controls">
          <div class="center-row">
            <button type="button" class="ctrl" aria-label="Reculer de 10 secondes" @click.stop="seek(-10)"><AppIcon name="back10" :size="28" /></button>
            <button type="button" class="ctrl main" :aria-label="state.playing ? 'Pause' : 'Lecture'" @click.stop="togglePlay"><AppIcon :name="state.playing ? 'pause' : 'play'" :size="34" /></button>
            <button type="button" class="ctrl" aria-label="Avancer de 10 secondes" @click.stop="seek(10)"><AppIcon name="fwd10" :size="28" /></button>
          </div>
          <div class="bottom-row" @click.stop>
            <span class="time">{{ formatClock(state.current) }}</span>
            <input
              class="scrub"
              type="range"
              min="0"
              :max="Math.max(1, state.duration)"
              step="0.1"
              :value="state.current"
              :style="{ '--p': `${progress}%` }"
              aria-label="Position dans l’épisode"
              @input="onScrub"
            >
            <span class="time">{{ formatClock(state.duration) }}</span>
            <button type="button" class="bar-btn desk-only" :aria-label="state.muted ? 'Activer le son' : 'Couper le son'" @click="toggleMute">
              <AppIcon :name="state.muted ? 'mute' : 'volume'" :size="20" />
            </button>
            <button type="button" class="bar-btn desk-only" :aria-label="state.fullscreen ? 'Quitter le plein écran' : 'Plein écran'" @click="toggleFullscreen">
              <AppIcon :name="state.fullscreen ? 'shrink' : 'expand'" :size="20" />
            </button>
          </div>
        </div>
      </Transition>
      <div v-show="!state.controls && state.playing" class="thin-progress"><i :style="{ width: `${progress}%` }" /></div>

      <!-- Actions latérales -->
      <div v-if="detail" class="side" @click.stop>
        <button type="button" class="side-btn" :aria-label="state.muted ? 'Activer le son' : 'Couper le son'" @click="toggleMute">
          <AppIcon :name="state.muted ? 'mute' : 'volume'" />
        </button>
        <button type="button" class="side-btn" :aria-label="state.fullscreen ? 'Quitter le plein écran' : 'Plein écran (rotation)'" @click="toggleFullscreen">
          <AppIcon :name="state.fullscreen ? 'shrink' : 'rotate'" />
        </button>
        <button type="button" class="side-btn" :class="{ on: library.isFavorite(slug) }" aria-label="Ma liste" @click="library.toggleFavorite(detail)">
          <AppIcon name="heart" />
        </button>
        <button type="button" class="side-btn" aria-label="Épisodes" @click="state.showEpisodes = true"><AppIcon name="grid" /></button>
        <button type="button" class="side-btn" aria-label="Partager" @click="state.showShare = true"><AppIcon name="share" /></button>
      </div>

      <!-- Épisode bloqué : décision du serveur -->
      <div v-if="state.locked" class="locked">
        <div class="lock-icon"><AppIcon name="lock" :size="34" /></div>
        <h2>L’épisode {{ index + 1 }} t’attend</h2>
        <p>{{ state.locked === 'LOGIN_REQUIRED' ? 'Connecte-toi pour continuer à regarder.' : 'Abonne-toi pour découvrir la suite et toutes les séries MelDrama.' }}</p>
        <button type="button" class="btn btn-primary" @click="unlock">
          <AppIcon :name="state.locked === 'LOGIN_REQUIRED' ? 'user' : 'crown'" :size="18" />
          {{ state.locked === 'LOGIN_REQUIRED' ? 'Se connecter' : 'Débloquer maintenant' }}
        </button>
      </div>

      <div v-if="state.error && !state.locked" class="locked">
        <AppIcon name="info" :size="34" />
        <p>{{ state.error }}</p>
        <button type="button" class="btn btn-ghost" @click="prepare(resumeAt)">Réessayer</button>
      </div>
    </div>

    </div>

    <div v-else class="page container"><div class="skeleton" style="height: 60vh; border-radius: 18px" /></div>

    <!-- Liste des épisodes -->
    <AppModal :open="state.showEpisodes" :title="detail?.title" @close="state.showEpisodes = false">
      <div class="ep-grid">
        <button
          v-for="(ep, i) in detail?.episodes || []"
          :key="ep.id"
          type="button"
          class="ep"
          :class="{ current: i === index, locked: ep.is_locked }"
          @click="goTo(i, i > index ? 1 : -1)"
        >
          {{ ep.number }}<AppIcon v-if="ep.is_locked" name="lock" :size="11" class="ep-lock" />
        </button>
      </div>
    </AppModal>

    <AppModal :open="state.showShare" title="Partager cette série" @close="state.showShare = false">
      <ShareButtons v-if="detail" :series="detail" />
    </AppModal>

    <TrophyCelebration
      :open="state.celebrate"
      :title="detail?.title || ''"
      :episodes="detail?.episodes.length || 0"
      @discover="onCelebration('discover')"
      @replay="onCelebration('replay')"
      @close="onCelebration('close')"
    />
  </div>
</template>

<style scoped>
.screen { position: fixed; inset: 0; z-index: 70; height: 100dvh; width: 100%; overflow: hidden; background: #000; color: #fff; display: grid; place-items: center; }
.ambient { position: absolute; inset: -40px; opacity: .35; filter: blur(40px) saturate(1.2); }
.ambient img { width: 100%; height: 100%; object-fit: cover; }
.topbar { position: absolute; z-index: 20; top: 0; left: 0; right: 0; display: flex; align-items: center; gap: 12px; padding: max(12px, env(safe-area-inset-top)) 14px 12px; background: linear-gradient(to bottom, rgba(0, 0, 0, .55), transparent); pointer-events: none; }
.topbar > * { pointer-events: auto; }
.round { width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; background: rgba(0, 0, 0, .4); color: #fff; backdrop-filter: blur(6px); }
.top-title { display: flex; flex-direction: column; line-height: 1.25; min-width: 0; }
.top-title b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.top-title span { font-size: .8rem; color: rgba(255, 255, 255, .75); }
.fill { position: absolute; inset: 0; }
.stage {
  position: relative; height: 100dvh; width: 100%; max-width: calc(100dvh * 9 / 16); background: #000; overflow: hidden;
  user-select: none; -webkit-user-select: none;
}
.fullscreen .stage { max-width: 100%; }
.video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #000; }
.video { -webkit-user-drag: none; user-select: none; }
.watermark {
  position: absolute; z-index: 2; pointer-events: none; user-select: none; white-space: nowrap;
  font-size: .72rem; font-weight: 600; letter-spacing: .02em; color: rgba(255, 255, 255, .16);
  text-shadow: 0 1px 2px rgba(0, 0, 0, .25); transition: top 1.2s ease, left 1.2s ease;
}
@media (max-aspect-ratio: 10/16) { .video { object-fit: cover; } }
.fullscreen .video { object-fit: contain; }
.tap { position: absolute; inset: 0; z-index: 2; }
.overlay-center { position: absolute; inset: 0; z-index: 3; pointer-events: none; }
.spinner { width: 46px; height: 46px; border-radius: 50%; border: 3px solid rgba(255, 255, 255, .25); border-top-color: #fff; animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.seek-hint { position: absolute; z-index: 6; top: 50%; left: 18%; transform: translateY(-50%); padding: 10px 16px; border-radius: 999px; background: rgba(0, 0, 0, .55); color: #fff; font-weight: 800; pointer-events: none; }
.seek-hint.right { left: auto; right: 18%; }
.big-play { position: absolute; z-index: 7; inset: 0; margin: auto; width: 86px; height: 86px; border-radius: 50%; border: 0; background: var(--brand-gradient); color: #fff; cursor: pointer; box-shadow: 0 12px 40px rgba(224, 38, 43, .5); }
.controls { position: absolute; inset: 0; z-index: 5; pointer-events: none; background: linear-gradient(to top, rgba(0, 0, 0, .6), transparent 35%, transparent 70%, rgba(0, 0, 0, .35)); }
.center-row { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 28px; }
.ctrl { pointer-events: auto; width: 56px; height: 56px; border-radius: 50%; border: 0; display: grid; place-items: center; background: rgba(0, 0, 0, .42); color: #fff; cursor: pointer; backdrop-filter: blur(4px); transition: transform .15s; }
.ctrl:active { transform: scale(.92); }
.ctrl.main { width: 76px; height: 76px; }
.bottom-row { pointer-events: auto; position: absolute; left: 0; right: 0; bottom: 0; display: flex; align-items: center; gap: 10px; padding: 12px 16px max(14px, env(safe-area-inset-bottom)); }
.time { color: #fff; font-size: .88rem; font-weight: 700; font-variant-numeric: tabular-nums; min-width: 38px; text-align: center; }
.scrub { flex: 1; appearance: none; -webkit-appearance: none; height: 4px; border-radius: 4px; background: linear-gradient(to right, var(--primary) var(--p), rgba(255, 255, 255, .3) var(--p)); cursor: pointer; }
.scrub::-webkit-slider-thumb { -webkit-appearance: none; width: 15px; height: 15px; border-radius: 50%; background: #fff; border: 0; }
.scrub::-moz-range-thumb { width: 15px; height: 15px; border-radius: 50%; background: #fff; border: 0; }
.thin-progress { position: absolute; z-index: 4; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(255, 255, 255, .2); pointer-events: none; }
.thin-progress i { display: block; height: 100%; background: var(--brand-gradient); }
.side { position: absolute; z-index: 8; right: 10px; bottom: 96px; display: flex; flex-direction: column; gap: 14px; }
.side-btn { width: 48px; height: 48px; border-radius: 50%; border: 0; display: grid; place-items: center; background: rgba(0, 0, 0, .42); color: #fff; cursor: pointer; backdrop-filter: blur(6px); }
.side-btn.on { color: var(--primary); }
.locked { position: absolute; inset: 0; z-index: 10; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 28px; text-align: center; color: #fff; background: linear-gradient(to bottom, rgba(42, 11, 24, .92), rgba(0, 0, 0, .96)); }
.locked p { color: rgba(255, 255, 255, .8); max-width: 34ch; }
.lock-icon { width: 82px; height: 82px; border-radius: 50%; display: grid; place-items: center; background: var(--brand-gradient); box-shadow: 0 0 40px rgba(224, 38, 43, .5); }
.ep-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); gap: 10px; }
.ep { position: relative; aspect-ratio: 1; border-radius: 12px; border: 1px solid var(--border); background: var(--surface-2); font-weight: 800; cursor: pointer; }
.ep.current { background: var(--brand-gradient); color: #fff; border-color: transparent; }
.ep.locked { color: var(--faint); }
.ep-lock { position: absolute; top: 4px; right: 4px; color: var(--gold); }
.fade-enter-active, .fade-leave-active { transition: opacity .2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

/* ================= Ordinateur ================= */
.desk-only { display: none; }
.watch { padding-top: calc(var(--header-h) + 18px); }
.crumbs { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 1rem; color: var(--muted); margin-bottom: 16px; }
.crumbs a:hover { color: var(--text); }
.crumbs [aria-current] { color: var(--text); font-weight: 650; }
.watch-grid { display: grid; grid-template-columns: minmax(0, 1fr) clamp(340px, 26vw, 420px); gap: 20px; height: clamp(500px, 76vh, 860px); }
.player-box { position: relative; border-radius: 18px; overflow: hidden; background: #0d0d12; display: grid; place-items: center; isolation: isolate; color: #fff; }
.player-box .ambient { inset: -60px; opacity: .45; }
.player-box .stage { height: 100%; max-width: 100%; width: 100%; background: transparent; }
.player-box .video { object-fit: contain; background: transparent; }
.player-box.fullscreen { border-radius: 0; }
.player-box .side { display: none; }
.player-box .desk-only { display: grid; }
.player-box .controls { background: linear-gradient(to top, rgba(0, 0, 0, .7), transparent 28%); }
.player-box .bottom-row { padding: 12px 18px 14px; }
.bar-btn { width: 44px; height: 44px; border-radius: 50%; border: 0; place-items: center; background: transparent; color: #fff; cursor: pointer; }
.bar-btn:hover { background: rgba(255, 255, 255, .14); }
.ep-panel { display: flex; flex-direction: column; min-height: 0; border-radius: 18px; background: var(--surface); border: 1px solid var(--border); overflow: hidden; }
.ep-head { padding: 16px 16px 10px; background: var(--surface-2); border-bottom: 1px solid var(--border); }
.ep-head h2 { font-size: 1.25rem; }
.ep-head h2 span { font-size: .8rem; font-weight: 600; }
.ranges { display: flex; gap: 4px; margin-top: 10px; flex-wrap: wrap; }
.ranges button { background: none; border: 0; padding: 3px 10px; border-radius: 6px; color: var(--muted); font-weight: 700; font-size: .92rem; cursor: pointer; }
.ranges button + button { border-left: 1px solid var(--border); border-radius: 0 6px 6px 0; }
.ranges button.on { color: var(--primary); }
.ep-grid-d { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; padding: 14px; overflow-y: auto; align-content: start; }
.ep-d {
  position: relative; width: 100%; min-width: 0; aspect-ratio: 1; padding: 0; border-radius: 10px; border: 1px solid var(--border); background: var(--bg-soft); color: var(--text);
  font-weight: 750; font-size: 1.05rem; cursor: pointer; transition: transform .15s var(--ease), border-color .15s;
}
.ep-d:hover { border-color: var(--primary); transform: translateY(-1px); }
.ep-d.current { background: var(--brand-gradient); color: #fff; border-color: transparent; }
.ep-d.locked { color: var(--faint); }
.ep-d.current.locked { color: #fff; }
.ep-lock-d { position: absolute; top: 4px; right: 4px; color: var(--gold); }
.eq { position: absolute; left: 6px; bottom: 6px; display: flex; align-items: flex-end; gap: 2px; height: 10px; }
.eq i { width: 2px; background: #fff; animation: eq 0.9s ease-in-out infinite; }
.eq i:nth-child(2) { animation-delay: .2s; }
.eq i:nth-child(3) { animation-delay: .4s; }
.eq.paused i { animation-play-state: paused; height: 4px; }
@keyframes eq { 0%, 100% { height: 3px; } 50% { height: 10px; } }
.info { margin-top: 26px; display: flex; flex-direction: column; gap: 12px; max-width: 980px; }
.info h1 { font-size: clamp(1.5rem, 1.2vw + 1rem, 2.1rem); }
.ep-label { color: var(--primary); }
.meta { font-weight: 600; }
.eye { display: inline; vertical-align: -2px; }
.synopsis { color: var(--muted); line-height: 1.65; }
.info-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.row-label { font-weight: 700; margin-right: 4px; }
.genre { display: inline-flex; align-items: center; gap: 2px; padding: 6px 12px 6px 14px; border-radius: 999px; background: var(--surface); border: 1px solid var(--border); font-size: .92rem; font-weight: 600; }
.genre:hover { border-color: var(--primary); }
.fav { color: var(--primary); border-color: rgba(224, 38, 43, .4); }
.share-row :deep(.share) { gap: 10px; }
.share-row :deep(.circle) { width: 48px; height: 48px; }
.share-row :deep(.label) { display: none; }
.thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 14px; }
.thumb-card {
  display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 14px; align-items: center; padding: 10px; text-align: left;
  border-radius: 12px; border: 1px solid var(--border); background: var(--surface); cursor: pointer; transition: border-color .15s, transform .15s var(--ease);
}
.thumb-card:hover { border-color: var(--primary); transform: translateY(-2px); }
.thumb-card.current { border-color: var(--primary); background: color-mix(in srgb, var(--primary) 10%, var(--surface)); }
.thumb-img { position: relative; aspect-ratio: 3 / 4; border-radius: 8px; overflow: hidden; background: var(--surface-2); display: block; }
.thumb-img img { width: 100%; height: 100%; object-fit: cover; }
.thumb-lock { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, .45); color: var(--primary); }
.thumb-now { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(224, 38, 43, .35); color: #fff; }
.thumb-text { display: flex; flex-direction: column; gap: 4px; min-width: 0; font-size: .98rem; }
.thumb-text b { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.show-all { margin-top: 16px; }
</style>
