import type { AdminMe } from '~/utils/admin'

/** Accès de l'équipe au tableau de bord. Les permissions viennent toujours de Django. */
export function useAdmin() {
  const me = useState<AdminMe | null>('md-admin-me', () => null)
  const days = useState<number>('md-admin-days', () => 30)
  // Période personnalisée (dates précises) : prioritaire sur `days` quand elle est renseignée.
  const range = useState<{ start: string; end: string } | null>('md-admin-range', () => null)
  const periodQuery = computed(() => {
    const query: Record<string, string | number> = range.value
      ? { start: range.value.start, end: range.value.end }
      : { days: days.value }
    return query
  })

  async function load(force = false) {
    if (me.value && !force) return me.value
    const api = useApi()
    me.value = await api<AdminMe>('admin/me')
    return me.value
  }

  function can(code: string) {
    return Boolean(me.value?.permissions.includes(code))
  }

  return { me, days, range, periodQuery, load, can }
}

/** Pages du tableau de bord, dans l'ordre du menu, avec la permission requise. */
export const ADMIN_PAGES = [
  { to: '/admin', label: 'Tableau de bord', icon: 'grid', permission: 'dashboard.view' },
  { to: '/admin/audience', label: 'Audience', icon: 'globe', permission: 'analytics.view' },
  { to: '/admin/series', label: 'Séries', icon: 'film', permission: 'series.view' },
  { to: '/admin/categories', label: 'Catégories', icon: 'tag', permission: 'series.view' },
  { to: '/admin/bannieres', label: 'Bannières', icon: 'image', permission: 'series.view' },
  { to: '/admin/transactions', label: 'Transactions', icon: 'receipt', permission: 'transactions.view' },
  { to: '/admin/tarifs', label: 'Tarifs', icon: 'card', permission: 'pricing.manage' },
  { to: '/admin/paiements', label: 'Pays et opérateurs', icon: 'wallet', permission: 'payments.manage' },
  { to: '/admin/prestataires', label: 'Journaux paiement', icon: 'activity', permission: 'payments.manage' },
  { to: '/admin/utilisateurs', label: 'Utilisateurs', icon: 'users', permission: 'users.view' },
  { to: '/admin/abonnements', label: 'Abonnements', icon: 'crown', permission: 'users.view' },
  { to: '/admin/equipe', label: 'Équipe', icon: 'shield', permission: 'staff.manage' },
  { to: '/admin/roles', label: 'Rôles', icon: 'key', permission: 'staff.manage' },
  { to: '/admin/journal', label: 'Journal', icon: 'history', permission: 'audit.view' },
  { to: '/admin/parametres', label: 'Paramètres', icon: 'settings', permission: 'series.view' },
] as const
