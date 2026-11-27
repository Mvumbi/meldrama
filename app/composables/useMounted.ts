/** Vrai une fois la page affichée dans le navigateur (évite les écarts entre rendu serveur et client). */
export function useMounted() {
  const mounted = ref(false)
  onMounted(() => { mounted.value = true })
  return mounted
}
