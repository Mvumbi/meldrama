/**
 * Accès au tableau de bord : compte connecté ET membre de l'équipe avec la bonne permission.
 * (Contrôle de confort : Django vérifie de toute façon chaque appel.)
 */
export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return
  const auth = useAuth()
  if (!auth.ready.value) await auth.refresh()
  if (!auth.isLoggedIn.value) {
    return navigateTo({ path: '/connexion', query: { redirect: to.fullPath } })
  }
  const admin = useAdmin()
  try {
    await admin.load()
  } catch {
    return abortNavigation(createError({ statusCode: 403, statusMessage: 'Accès réservé à l’équipe MelDrama.' }))
  }
  const needed = to.meta.permission as string | undefined
  if (needed && !admin.can(needed)) {
    const first = ADMIN_PAGES.find((p) => admin.can(p.permission))
    if (first && first.to !== to.path) return navigateTo(first.to, { replace: true })
    return abortNavigation(createError({ statusCode: 403, statusMessage: 'Vous n’avez pas accès à cette page.' }))
  }
})
