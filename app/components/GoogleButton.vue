<script setup lang="ts">
/**
 * Bouton officiel « Continuer avec Google » (Google Identity Services).
 * Google renvoie un jeton d'identité, vérifié par l'API MelDrama avant toute connexion.
 * Masqué tant que NUXT_PUBLIC_GOOGLE_CLIENT_ID n'est pas renseigné.
 */
const props = withDefaults(defineProps<{ context?: 'signin' | 'signup' }>(), { context: 'signin' })
const emit = defineEmits<{ success: [created: boolean]; error: [message: string] }>()

interface GoogleId {
  initialize: (options: Record<string, unknown>) => void
  renderButton: (el: HTMLElement, options: Record<string, unknown>) => void
  cancel: () => void
}
type GoogleWindow = Window & { google?: { accounts?: { id?: GoogleId } } }

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client'
const config = useRuntimeConfig()
const auth = useAuth()
const { isDark } = useTheme()
const clientId = computed(() => String(config.public.googleClientId || ''))
const box = ref<HTMLElement | null>(null)
const busy = ref(false)
const failed = ref(false)
let observer: ResizeObserver | null = null
let lastWidth = 0

function loadScript(): Promise<GoogleId> {
  const w = window as GoogleWindow
  if (w.google?.accounts?.id) return Promise.resolve(w.google.accounts.id)
  return new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`)
    if (!script) {
      script = document.createElement('script')
      script.src = SCRIPT_SRC
      script.async = true
      script.defer = true
      document.head.appendChild(script)
    }
    const done = () => (w.google?.accounts?.id ? resolve(w.google.accounts.id) : reject(new Error('gsi')))
    script.addEventListener('load', done, { once: true })
    script.addEventListener('error', () => reject(new Error('gsi')), { once: true })
    setTimeout(() => (w.google?.accounts?.id ? resolve(w.google.accounts.id) : reject(new Error('timeout'))), 12000)
  })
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
// Changement de thème clair/sombre : le bouton est redessiné aux bonnes couleurs.
watch(isDark, () => { if (gsiRef) { lastWidth = 0; render(gsiRef) } })

function render(gsi: GoogleId) {
  gsiRef = gsi
  const el = box.value
  if (!el) return
  // Google accepte une largeur entre 200 et 400 px.
  const width = Math.round(Math.min(400, Math.max(200, el.clientWidth || 320)))
  if (width === lastWidth) return
  lastWidth = width
  el.innerHTML = ''
  gsi.renderButton(el, {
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

onMounted(async () => {
  if (!clientId.value) return
  try {
    const gsi = await loadScript()
    gsi.initialize({
      client_id: clientId.value,
      callback: onCredential,
      context: props.context,
      ux_mode: 'popup',
      itp_support: true,
      use_fedcm_for_button: true,
      auto_select: false,
      cancel_on_tap_outside: true,
    })
    render(gsi)
    if (box.value && 'ResizeObserver' in window) {
      observer = new ResizeObserver(() => render(gsi))
      observer.observe(box.value)
    }
  } catch {
    failed.value = true
  }
})

onBeforeUnmount(() => {
  observer?.disconnect()
  ;(window as GoogleWindow).google?.accounts?.id?.cancel()
})
</script>

<template>
  <div v-if="clientId" class="google">
    <div class="divider" role="separator"><span>ou</span></div>
    <div v-show="!failed" class="slot" :class="{ busy }">
      <div ref="box" class="gsi" />
      <div v-if="busy" class="overlay"><BrandLoader :size="34" /></div>
    </div>
    <p v-if="failed" class="field-help center">La connexion avec Google est momentanément indisponible.</p>
  </div>
</template>

<style scoped>
.google { display: flex; flex-direction: column; gap: 14px; }
.divider { display: flex; align-items: center; gap: 12px; color: var(--faint); font-size: .8rem; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; }
.divider::before, .divider::after { content: ''; flex: 1; height: 1px; background: var(--border); }
.slot { position: relative; min-height: 44px; display: flex; justify-content: center; }
.gsi { width: 100%; max-width: 400px; display: flex; justify-content: center; color-scheme: normal; }
.slot.busy .gsi { opacity: .35; pointer-events: none; }
.overlay { position: absolute; inset: 0; display: grid; place-items: center; }
.center { text-align: center; }
</style>
