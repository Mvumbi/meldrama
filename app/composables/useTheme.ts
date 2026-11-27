/** Thème clair / sombre (clair par défaut), mémorisé dans un cookie non sensible. */
export function useTheme() {
  const cookie = useCookie<'dark' | 'light'>('md_theme', {
    default: () => 'light',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365,
    path: '/',
  })
  const isDark = computed(() => cookie.value === 'dark')
  function toggle() {
    cookie.value = isDark.value ? 'light' : 'dark'
  }
  return { theme: cookie, isDark, toggle }
}
