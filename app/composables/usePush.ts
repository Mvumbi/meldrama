/**
 * Notifications push du site (Web Push) : prévenir le visiteur quand une nouvelle série sort.
 *
 * État :
 * - unsupported : navigateur sans notifications (ou iPhone hors application installée) ;
 * - disabled    : notifications pas encore activées côté serveur ;
 * - denied      : l'utilisateur les a bloquées dans le navigateur ;
 * - off / on    : non abonné / abonné.
 */
export type PushState = 'loading' | 'unsupported' | 'disabled' | 'denied' | 'off' | 'on'

function keyToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

export function usePush() {
  const api = useApi()
  const state = useState<PushState>('md-push-state', () => 'loading')
  const busy = useState('md-push-busy', () => false)
  const publicKey = useState('md-push-key', () => '')

  const supported = () =>
    import.meta.client && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

  /** Sur iPhone/iPad, les notifications web ne marchent que depuis le site ajouté à l'écran d'accueil. */
  const isIosBrowser = () =>
    import.meta.client && /iphone|ipad|ipod/i.test(navigator.userAgent)
    && !(window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone)

  async function registration() {
    return navigator.serviceWorker.register('/sw.js', { scope: '/' })
  }

  async function init() {
    if (!supported()) {
      state.value = 'unsupported'
      return
    }
    try {
      const info = await api<{ enabled: boolean; public_key: string }>('push/key')
      if (!info.enabled || !info.public_key) {
        state.value = 'disabled'
        return
      }
      publicKey.value = info.public_key
      if (Notification.permission === 'denied') {
        state.value = 'denied'
        return
      }
      const reg = await navigator.serviceWorker.getRegistration('/')
      const sub = await reg?.pushManager.getSubscription()
      state.value = sub ? 'on' : 'off'
      // Abonnement présent : on le renvoie au serveur (relie le compte connecté, réactive s'il avait expiré).
      if (sub) api('push/subscribe', { method: 'POST', body: sub.toJSON() }).catch(() => {})
    } catch {
      state.value = 'disabled'
    }
  }

  async function enable(): Promise<boolean> {
    if (busy.value || !supported()) return false
    busy.value = true
    try {
      if (!publicKey.value) await init()
      if (!publicKey.value) return false
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        state.value = permission === 'denied' ? 'denied' : 'off'
        return false
      }
      const reg = await registration()
      await navigator.serviceWorker.ready
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyToBytes(publicKey.value),
      })
      await api('push/subscribe', { method: 'POST', body: sub.toJSON() })
      state.value = 'on'
      return true
    } catch {
      return false
    } finally {
      busy.value = false
    }
  }

  async function disable(): Promise<void> {
    if (busy.value || !supported()) return
    busy.value = true
    try {
      const reg = await navigator.serviceWorker.getRegistration('/')
      const sub = await reg?.pushManager.getSubscription()
      if (sub) {
        await api('push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {})
        await sub.unsubscribe()
      }
      state.value = 'off'
    } finally {
      busy.value = false
    }
  }

  return { state, busy, init, enable, disable, isIosBrowser }
}
