/** Thème clair / sombre (sombre par défaut), mémorisé dans un cookie non sensible. */
export function useTheme() {
  const cookie = useCookie<'dark' | 'light'>('md_theme', {
    default: () => 'dark',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365,
    path: '/',
  })
  const isDark = computed(() => cookie.value !== 'light')
  function toggle() {
    cookie.value = isDark.value ? 'light' : 'dark'
  }
  return { theme: cookie, isDark, toggle }
}
