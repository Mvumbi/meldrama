<script setup lang="ts">
withDefaults(defineProps<{ count?: number }>(), { count: 6 })
</script>

<template>
  <div class="poster-grid" aria-hidden="true">
    <div v-for="i in count" :key="i">
      <div class="skeleton poster" />
      <div class="skeleton line" />
    </div>
  </div>
</template>

<style scoped>
.poster { aspect-ratio: 3 / 4; border-radius: 12px; }
.line { height: 14px; margin-top: 10px; width: 75%; }
</style>
