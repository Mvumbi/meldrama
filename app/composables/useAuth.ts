import type { User } from '~/utils/types'

/** Session de l'utilisateur. Les jetons restent côté serveur (cookies httpOnly). */
export function useAuth() {
  const user = useState<User | null>('md-user', () => null)
  const ready = useState<boolean>('md-auth-ready', () => false)
  const version = useState<number>('md-auth-version', () => 0)

  const isLoggedIn = computed(() => user.value !== null)
  const isSubscribed = computed(() => Boolean(user.value?.subscription?.is_active))

  function setUser(next: User | null) {
    const changed = JSON.stringify(next?.subscription ?? null) !== JSON.stringify(user.value?.subscription ?? null)
      || (next?.id ?? null) !== (user.value?.id ?? null)
    if ((next?.id ?? null) !== (user.value?.id ?? null)) {
      // Autre compte (ou déconnexion) : les droits du tableau de bord sont rechargés.
      useState('md-admin-me').value = null
    }
    user.value = next
    if (changed) version.value++ // les écrans rechargent les cadenas
  }

  async function refresh() {
    try {
      const data = await $fetch<{ user: User | null }>('/api/auth/session', { credentials: 'same-origin' })
      setUser(data.user)
    } catch {
      // Réseau : on garde l'état actuel.
    } finally {
      ready.value = true
    }
  }

  async function login(email: string, password: string) {
    const api = useApi()
    const data = await api<{ user: User }>('auth/login', { method: 'POST', body: { email, password } })
    setUser(data.user)
  }

  /** Connexion ou inscription avec Google (jeton d'identité vérifié par l'API). */
  async function loginWithGoogle(credential: string) {
    const api = useApi()
    const data = await api<{ user: User; created?: boolean }>('auth/google', { method: 'POST', body: { credential } })
    setUser(data.user)
    return { created: Boolean(data.created) }
  }

  /** Inscription. Renvoie l'adresse à confirmer quand un code a été envoyé par email. */
  async function register(email: string, password: string, fullName: string, website = '') {
    const api = useApi()
    const data = await api<{ user?: User; verification_required?: boolean; email?: string }>(
      'auth/register', { method: 'POST', body: { email, password, full_name: fullName, website } },
    )
    if (data.verification_required) return { verificationRequired: true, email: data.email || email }
    if (data.user) setUser(data.user)
    return { verificationRequired: false, email }
  }

  /** Confirme l'adresse avec le code reçu par email, puis connecte l'utilisateur. */
  async function verifyEmail(email: string, code: string) {
    const api = useApi()
    const data = await api<{ user: User }>('auth/verify', { method: 'POST', body: { email, code } })
    setUser(data.user)
  }

  async function resendCode(email: string) {
    const api = useApi()
    await api('auth/register/resend', { method: 'POST', body: { email } })
  }

  async function logout() {
    try {
      await $fetch('/api/auth/logout', { method: 'POST', body: {}, credentials: 'same-origin' })
    } finally {
      setUser(null)
    }
  }

  return { user, ready, version, isLoggedIn, isSubscribed, refresh, login, loginWithGoogle, register, verifyEmail, resendCode, logout, setUser }
}
