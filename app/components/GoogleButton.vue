<script setup lang="ts">
/**
 * Bouton officiel « Continuer avec Google » (Google Identity Services).
 * Google renvoie un jeton d'identité, vérifié par l'API MelDrama avant toute connexion.
 * Masqué tant que NUXT_PUBLIC_GOOGLE_CLIENT_ID n'est pas renseigné.
 *
 * Affichage sans « saut » : la place du bouton est réservée dès le départ et un bouton d'attente
 * identique est affiché ; le vrai bouton Google apparaît en fondu par-dessus quand il est prêt.
 */
const props = withDefaults(defineProps<{ context?: 'signin' | 'signup' }>(), { context: 'signin' })
const emit = defineEmits<{ success: [created: boolean]; error: [message: string] }>()

interface GoogleId {
  initialize: (options: Record<string, unknown>) => void
  renderButton: (el: HTMLElement, options: Record<string, unknown>) => void
  cancel: () => void
}
type GoogleWindow = Window & { google?: { accounts?: { id?: GoogleId } }; __mdGsi?: Promise<GoogleId> }

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client'
const config = useRuntimeConfig()
const auth = useAuth()
const { isDark } = useTheme()
const clientId = computed(() => String(config.public.googleClientId || ''))
const slot = ref<HTMLElement | null>(null)
const box = ref<HTMLElement | null>(null)
const busy = ref(false)
const failed = ref(false)
const ready = ref(false)

// Connexion anticipée aux serveurs de Google : le bouton arrive plus vite.
useHead(() => (clientId.value
  ? { link: [{ rel: 'preconnect', href: 'https://accounts.google.com' }, { rel: 'dns-prefetch', href: 'https://accounts.google.com' }] }
  : {}))

/** Chargement unique du script Google, partagé entre les pages (connexion ↔ inscription). */
function loadScript(): Promise<GoogleId> {
  const w = window as GoogleWindow
  if (w.google?.accounts?.id) return Promise.resolve(w.google.accounts.id)
  if (w.__mdGsi) return w.__mdGsi
  w.__mdGsi = new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_SRC
    script.async = true
    script.addEventListener('load', () => (w.google?.accounts?.id ? resolve(w.google.accounts.id) : reject(new Error('gsi'))), { once: true })
    script.addEventListener('error', () => { w.__mdGsi = undefined; reject(new Error('gsi')) }, { once: true })
    document.head.appendChild(script)
    setTimeout(() => (w.google?.accounts?.id ? resolve(w.google.accounts.id) : reject(new Error('timeout'))), 12000)
  })
  return w.__mdGsi
}

async function onCredential(response: { credential?: string }) {
  if (!response?.credential || busy.value) return
  busy.value = true
  try {
    const { created } = await auth.loginWithGoogle(response.credential)
    emit('success', created)
  } catch (e) {
    emit('error', (e as ApiError).message || 'La connexion avec Google n’a pas abouti. Réessaie.')
  } finally {
    busy.value = false
  }
}

let gsiRef: GoogleId | null = null
let renderedWidth = 0
let iframeWatcher: MutationObserver | null = null
let resizeObserver: ResizeObserver | null = null
let resizeTimer: ReturnType<typeof setTimeout> | undefined
let readyTimer: ReturnType<typeof setTimeout> | undefined

function buttonWidth() {
  // Google accepte une largeur entre 200 et 400 px.
  return Math.round(Math.min(400, Math.max(200, slot.value?.clientWidth || 320)))
}

/** Le vrai bouton n'est montré qu'une fois son cadre Google chargé (fondu, aucune secousse). */
function watchReady() {
  ready.value = false
  clearTimeout(readyTimer)
  iframeWatcher?.disconnect()
  const el = box.value
  if (!el) return
  const markReady = () => { clearTimeout(readyTimer); ready.value = true }
  iframeWatcher = new MutationObserver(() => {
    const frame = el.querySelector('iframe')
    if (frame) {
      iframeWatcher?.disconnect()
      frame.addEventListener('load', () => setTimeout(markReady, 120), { once: true })
    }
  })
  iframeWatcher.observe(el, { childList: true, subtree: true })
  readyTimer = setTimeout(markReady, 4000) // filet de sécurité
}

function render(force = false) {
  const el = box.value
  if (!el || !gsiRef) return
  const width = buttonWidth()
  // On ne redessine que si la largeur change vraiment (évite le clignotement).
  if (!force && Math.abs(width - renderedWidth) < 24) return
  renderedWidth = width
  watchReady()
  el.innerHTML = ''
  gsiRef.renderButton(el, {
    type: 'standard',
    theme: isDark.value ? 'filled_black' : 'outline',
    size: 'large',
    shape: 'pill',
    text: props.context === 'signup' ? 'signup_with' : 'continue_with',
    logo_alignment: 'center',
    width,
    locale: 'fr',
  })
}

watch(isDark, () => render(true))

onMounted(async () => {
  if (!clientId.value) return
  try {
    gsiRef = await loadScript()
    gsiRef.initialize({
      client_id: clientId.value,
      callback: onCredential,
      context: props.context,
      ux_mode: 'popup',
      itp_support: true,
      use_fedcm_for_button: true,
      auto_select: false,
      cancel_on_tap_outside: true,
    })
    render(true)
    if (slot.value && 'ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(() => {
        clearTimeout(resizeTimer)
        resizeTimer = setTimeout(() => render(), 250)
      })
      resizeObserver.observe(slot.value)
    }
  } catch {
    failed.value = true
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  iframeWatcher?.disconnect()
  clearTimeout(resizeTimer)
  clearTimeout(readyTimer)
  ;(window as GoogleWindow).google?.accounts?.id?.cancel()
})
</script>

<template>
  <div v-if="clientId" class="google">
    <div class="divider" role="separator"><span>ou</span></div>
    <div ref="slot" class="slot" :class="{ busy }">
      <!-- Bouton d'attente, même taille et même aspect : la page ne bouge pas pendant le chargement. -->
      <div class="placeholder" :class="{ hidden: ready && !failed, dark: isDark }" aria-hidden="true">
        <GoogleMark />
        <span>{{ context === 'signup' ? 'S’inscrire avec Google' : 'Continuer avec Google' }}</span>
      </div>
      <div ref="box" class="gsi" :class="{ shown: ready && !failed }" />
      <div v-if="busy" class="overlay"><BrandLoader :size="30" /></div>
    </div>
    <p v-if="failed" class="field-help center">La connexion avec Google est momentanément indisponible.</p>
  </div>
</template>

<style scoped>
.google { display: flex; flex-direction: column; gap: 14px; }
.divider { display: flex; align-items: center; gap: 12px; color: var(--faint); font-size: .78rem; font-weight: 600; text-transform: uppercase; letter-spacing: .08em; }
.divider::before, .divider::after { content: ''; flex: 1; height: 1px; background: var(--border); }
/* Hauteur fixe réservée : rien ne se décale quand le bouton Google arrive. */
.slot { position: relative; height: 44px; display: flex; justify-content: center; }
.placeholder {
  position: absolute; inset: 0; margin: 0 auto; max-width: 400px; display: flex; align-items: center; justify-content: center; gap: 10px;
  border-radius: 999px; border: 1px solid #dadce0; background: #fff; color: #3c4043; font-size: .9rem; font-weight: 500;
  transition: opacity .25s ease;
}
.placeholder.dark { background: #131314; border-color: #8e918f; color: #e3e3e3; }
.placeholder :deep(svg) { width: 18px; height: 18px; }
.placeholder.hidden { opacity: 0; pointer-events: none; }
.gsi {
  position: relative; width: 100%; max-width: 400px; height: 44px; display: flex; justify-content: center; align-items: center;
  overflow: hidden; color-scheme: normal; opacity: 0; transition: opacity .25s ease;
}
.gsi.shown { opacity: 1; }
.slot.busy .gsi { opacity: .35; pointer-events: none; }
.overlay { position: absolute; inset: 0; display: grid; place-items: center; }
.center { text-align: center; margin: 0; }
@media (prefers-reduced-motion: reduce) {
  .placeholder, .gsi { transition: none; }
}
</style>
