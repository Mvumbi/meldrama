<script setup lang="ts">
const { isDark } = useTheme()
useHead({
  htmlAttrs: { class: computed(() => (isDark.value ? 'theme-dark' : 'theme-light')) },
  meta: [{ name: 'theme-color', content: computed(() => (isDark.value ? '#0B0B10' : '#F6F6F9')) }],
})
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
