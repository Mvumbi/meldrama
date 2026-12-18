<!--
  Chargement entre deux pages : barre fine dégradée en haut, et si la page met plus de 350 ms à venir,
  le logo MelDrama animé au centre (plus de page figée sans retour visuel).
-->
<script setup lang="ts">
const nuxtApp = useNuxtApp()
const visible = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

nuxtApp.hook('page:loading:start', () => {
  clearTimeout(timer)
  timer = setTimeout(() => { visible.value = true }, 350)
})
nuxtApp.hook('page:loading:end', () => {
  clearTimeout(timer)
  visible.value = false
})
nuxtApp.hook('vue:error', () => {
  clearTimeout(timer)
  visible.value = false
})
</script>

<template>
  <NuxtLoadingIndicator :height="3" color="linear-gradient(90deg, #e0262b, #ff7a2f, #ffb347)" />
  <Transition name="route-loader">
    <div v-if="visible" class="route-loader" aria-live="polite">
      <BrandLoader :size="84" label="Chargement…" />
    </div>
  </Transition>
</template>

<style scoped>
.route-loader {
  position: fixed; inset: 0; z-index: 400; display: grid; place-items: center;
  background: color-mix(in srgb, var(--bg) 72%, transparent); backdrop-filter: blur(6px);
}
.route-loader-enter-active, .route-loader-leave-active { transition: opacity .2s ease; }
.route-loader-enter-from, .route-loader-leave-to { opacity: 0; }
</style>
