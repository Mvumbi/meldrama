<script setup lang="ts">
const { isDark, toggle } = useTheme()
</script>

<template>
  <button
    class="icon-btn"
    type="button"
    :aria-label="isDark ? 'Passer en mode clair' : 'Passer en mode sombre'"
    :title="isDark ? 'Mode clair' : 'Mode sombre'"
    @click="toggle"
  >
    <AppIcon :name="isDark ? 'sun' : 'moon'" :size="20" />
  </button>
</template>
