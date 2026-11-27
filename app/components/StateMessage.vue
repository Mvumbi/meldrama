<script setup lang="ts">
defineProps<{ icon?: string; title: string; text?: string; action?: string; to?: string }>()
const emit = defineEmits<{ action: [] }>()
</script>

<template>
  <div class="state">
    <div class="icon"><AppIcon :name="icon || 'info'" :size="28" /></div>
    <h2>{{ title }}</h2>
    <p v-if="text" class="muted">{{ text }}</p>
    <NuxtLink v-if="action && to" :to="to" class="btn btn-primary">{{ action }}</NuxtLink>
    <button v-else-if="action" type="button" class="btn btn-ghost" @click="emit('action')">{{ action }}</button>
  </div>
</template>

<style scoped>
.state { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; padding: 56px 16px; max-width: 460px; margin: 0 auto; }
.icon { width: 64px; height: 64px; border-radius: 50%; display: grid; place-items: center; background: var(--surface); border: 1px solid var(--border); color: var(--primary); }
</style>
