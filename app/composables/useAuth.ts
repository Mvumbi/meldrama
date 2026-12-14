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

  async function register(email: string, password: string, fullName: string) {
    const api = useApi()
    const data = await api<{ user: User }>('auth/register', { method: 'POST', body: { email, password, full_name: fullName } })
    setUser(data.user)
  }

  async function logout() {
    try {
      await $fetch('/api/auth/logout', { method: 'POST', body: {}, credentials: 'same-origin' })
    } finally {
      setUser(null)
    }
  }

  return { user, ready, version, isLoggedIn, isSubscribed, refresh, login, register, logout, setUser }
}
